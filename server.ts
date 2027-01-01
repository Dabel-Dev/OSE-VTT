import 'dotenv/config';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express, { type Request, type Response } from 'express';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const isProduction = process.env.NODE_ENV === 'production';

const USERNAME_RE = /^[a-z0-9_]{3,32}$/;
const CHAT_ID_RE = /^-?\d{5,20}$/;
const MAX_SESSIONS = 100;
const SESSION_TTL_MS = 30 * 24 * 60 * 60 * 1000;
const MAX_INVITES_PER_SESSION = 30;
const MAX_PENDING_ACTIONS = 120;
const MAX_FEED_ENTRIES = 60;
const INIT_DATA_MAX_AGE_SEC = 24 * 60 * 60;
const DATA_DIR = path.resolve(__dirname, '.data');
const DATA_FILE = path.join(DATA_DIR, 'telegram-async.json');
const ALLOWED_ACTION_TYPES = new Set([
  'PLAYER_REGISTER',
  'PLAYER_UPDATE',
  'PLAYER_DECLARATION',
  'PLAYER_TURN_ACTION',
  'PLAYER_ACTION',
  'SUBMIT_ACTION',
  'DECLARE_ACTION',
  'SAVE_ROLL_RESULT',
  'PLAYER_ROLL',
  'FREE_DICE_ROLL',
  'ROLL_RESULT',
  'GROUND_PICKUP',
  'LIGHT_TOGGLE',
  'SPELL_CAST',
]);

interface VerifiedTelegramUser {
  id: number;
  username: string;
  firstName: string;
  lastName?: string;
  photoUrl?: string;
}

interface VerifiedInitDataResult {
  user: VerifiedTelegramUser;
  startParam?: string;
  authDate: number;
}

interface AsyncFeedEntry {
  id: string;
  ts: number;
  author: string;
  kind: 'system' | 'dm' | 'player' | 'roll';
  text: string;
}

interface AsyncQueuedAction {
  id: string;
  ts: number;
  peerId: string;
  telegramUsername?: string;
  playerName: string;
  envelope: {
    type: string;
    payload?: Record<string, unknown>;
  };
}

interface StoredTelegramSession {
  dmUsername: string;
  dmName: string;
  edition: 'basic' | '2026';
  roomCode: string;
  invitedUsernames: string[];
  inviteOnly: boolean;
  dmVerified: boolean;
  asyncEnabled: boolean;
  chatId?: string;
  sessionTokenHash: string;
  passcodeHash?: string;
  syncState?: Record<string, unknown> | null;
  snippet?: Record<string, unknown> | null;
  pendingActions: AsyncQueuedAction[];
  feed: AsyncFeedEntry[];
  updatedAt: number;
}

const activeSessions = new Map<string, StoredTelegramSession>();
let persistTimer: ReturnType<typeof setTimeout> | null = null;

function loadSessionsFromDisk() {
  try {
    if (!fs.existsSync(DATA_FILE)) return;
    const raw = fs.readFileSync(DATA_FILE, 'utf8');
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return;
    for (const item of parsed) {
      if (!item || typeof item !== 'object') continue;
      const rec = item as Partial<StoredTelegramSession>;
      const dmUsername = normalizeUsername(rec.dmUsername);
      if (!dmUsername || typeof rec.sessionTokenHash !== 'string') continue;
      activeSessions.set(dmUsername, {
        dmUsername,
        dmName: sanitizeDisplayName(rec.dmName, `@${dmUsername}`),
        edition: normalizeEdition(rec.edition),
        roomCode: `tg-${dmUsername}`,
        invitedUsernames: sanitizeInviteList(rec.invitedUsernames),
        inviteOnly: Boolean(rec.inviteOnly),
        dmVerified: Boolean(rec.dmVerified),
        asyncEnabled: rec.asyncEnabled !== false,
        chatId: sanitizeChatId(rec.chatId) || undefined,
        sessionTokenHash: rec.sessionTokenHash,
        passcodeHash: typeof rec.passcodeHash === 'string' ? rec.passcodeHash : undefined,
        syncState: rec.syncState && typeof rec.syncState === 'object' ? (rec.syncState as Record<string, unknown>) : null,
        snippet: rec.snippet && typeof rec.snippet === 'object' ? (rec.snippet as Record<string, unknown>) : null,
        pendingActions: Array.isArray(rec.pendingActions) ? rec.pendingActions.slice(-MAX_PENDING_ACTIONS) : [],
        feed: Array.isArray(rec.feed) ? rec.feed.slice(-MAX_FEED_ENTRIES) : [],
        updatedAt: typeof rec.updatedAt === 'number' ? rec.updatedAt : Date.now(),
      });
    }
    pruneSessions(false);
  } catch (err) {
    console.warn('Could not load saved async tables:', err);
  }
}

function flushSessionsToDisk() {
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    const payload = JSON.stringify(Array.from(activeSessions.values()));
    const tmpFile = `${DATA_FILE}.tmp`;
    fs.writeFileSync(tmpFile, payload, 'utf8');
    fs.renameSync(tmpFile, DATA_FILE);
  } catch (err) {
    console.warn('Could not persist async tables:', err);
  }
}

function schedulePersist() {
  if (persistTimer) return;
  persistTimer = setTimeout(() => {
    persistTimer = null;
    flushSessionsToDisk();
  }, 500);
}

function normalizeUsername(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  const cleaned = raw.trim().replace(/^@+/, '').toLowerCase();
  return USERNAME_RE.test(cleaned) ? cleaned : '';
}

function sanitizeChatId(raw: unknown): string {
  if (typeof raw !== 'string' && typeof raw !== 'number') return '';
  const trimmed = String(raw).trim();
  return CHAT_ID_RE.test(trimmed) ? trimmed : '';
}

function normalizeEdition(raw: unknown): 'basic' | '2026' {
  return raw === '2026' ? '2026' : 'basic';
}

function sanitizeDisplayName(raw: unknown, fallback: string): string {
  if (typeof raw !== 'string') return fallback;
  const trimmed = raw.trim().replace(/[\u0000-\u001f\u007f]/g, '').slice(0, 60);
  return trimmed || fallback;
}

function sanitizeFeedText(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  return raw.trim().replace(/[\u0000-\u001f\u007f]/g, ' ').slice(0, 500);
}

function sanitizeInviteList(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const entry of raw) {
    const u = normalizeUsername(entry);
    if (u && !seen.has(u)) {
      seen.add(u);
      out.push(u);
      if (out.length >= MAX_INVITES_PER_SESSION) break;
    }
  }
  return out;
}

function hashToken(token: string): string {
  return crypto.createHash('sha256').update(token, 'utf8').digest('hex');
}

function hashPasscode(passcode: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(passcode, salt, 32).toString('hex');
  return `${salt}:${derived}`;
}

function verifyPasscode(passcode: string, stored: string): boolean {
  const [salt, expectedHex] = stored.split(':');
  if (!salt || !expectedHex) return false;
  try {
    const actual = crypto.scryptSync(passcode, salt, 32);
    const expected = Buffer.from(expectedHex, 'hex');
    if (actual.length !== expected.length) return false;
    return crypto.timingSafeEqual(actual, expected);
  } catch {
    return false;
  }
}

function safeEqualHex(a: string, b: string): boolean {
  if (a.length !== b.length || a.length === 0) return false;
  try {
    return crypto.timingSafeEqual(Buffer.from(a, 'hex'), Buffer.from(b, 'hex'));
  } catch {
    return false;
  }
}

function getBearerToken(req: Request): string {
  const header = req.headers.authorization;
  if (typeof header !== 'string' || !header.startsWith('Bearer ')) return '';
  return header.slice(7).trim();
}

function pruneSessions(save = true) {
  const now = Date.now();
  let changed = false;
  for (const [key, session] of activeSessions) {
    if (now - session.updatedAt > SESSION_TTL_MS) {
      activeSessions.delete(key);
      changed = true;
    }
  }
  if (activeSessions.size > MAX_SESSIONS) {
    const sorted = Array.from(activeSessions.entries()).sort((a, b) => a[1].updatedAt - b[1].updatedAt);
    const removeCount = activeSessions.size - MAX_SESSIONS;
    for (let i = 0; i < removeCount; i++) {
      activeSessions.delete(sorted[i][0]);
      changed = true;
    }
  }
  if (changed && save) schedulePersist();
}

function appendFeed(session: StoredTelegramSession, entry: Omit<AsyncFeedEntry, 'id' | 'ts'>) {
  const cleanText = sanitizeFeedText(entry.text);
  if (!cleanText) return;
  session.feed.push({
    id: crypto.randomBytes(6).toString('hex'),
    ts: Date.now(),
    author: sanitizeDisplayName(entry.author, 'Mesa'),
    kind: entry.kind,
    text: cleanText,
  });
  if (session.feed.length > MAX_FEED_ENTRIES) {
    session.feed = session.feed.slice(-MAX_FEED_ENTRIES);
  }
}

function getTelegramBotToken(): string {
  return (process.env.TELEGRAM_BOT_TOKEN || '').trim();
}

function getTelegramBotUsername(): string | null {
  const raw = (process.env.TELEGRAM_BOT_USERNAME || '').trim().replace(/^@+/, '');
  return USERNAME_RE.test(raw.toLowerCase()) ? raw : null;
}

function getTelegramAppShortName(): string | null {
  const raw = (process.env.TELEGRAM_APP_SHORT_NAME || '').trim();
  return /^[a-zA-Z0-9_-]{2,48}$/.test(raw) ? raw : null;
}

function verifyTelegramInitData(initDataRaw: string, botToken: string): VerifiedInitDataResult | null {
  if (!initDataRaw || !botToken || initDataRaw.length > 8192) return null;

  const params = new URLSearchParams(initDataRaw);
  const receivedHash = (params.get('hash') || '').trim().toLowerCase();
  if (!/^[a-f0-9]{64}$/.test(receivedHash)) return null;

  const authDateNum = Number(params.get('auth_date') || '0');
  if (!Number.isFinite(authDateNum) || authDateNum <= 0) return null;
  const nowSec = Math.floor(Date.now() / 1000);
  if (Math.abs(nowSec - authDateNum) > INIT_DATA_MAX_AGE_SEC) return null;

  const pairs: string[] = [];
  for (const [k, v] of params.entries()) {
    if (k === 'hash') continue;
    pairs.push(`${k}=${v}`);
  }
  pairs.sort((a, b) => a.localeCompare(b));
  const dataCheckString = pairs.join('\n');

  const secretKey = crypto.createHmac('sha256', 'WebAppData').update(botToken, 'utf8').digest();
  const computedHash = crypto.createHmac('sha256', secretKey).update(dataCheckString, 'utf8').digest('hex');

  if (!safeEqualHex(computedHash, receivedHash)) return null;

  const userJson = params.get('user');
  if (!userJson) return null;
  try {
    const parsed = JSON.parse(userJson) as Record<string, unknown>;
    const id = Number(parsed.id);
    if (!Number.isSafeInteger(id) || id <= 0) return null;
    const rawUsername = typeof parsed.username === 'string' ? parsed.username.trim().replace(/^@+/, '').toLowerCase() : '';
    const photoCandidate = typeof parsed.photo_url === 'string' ? parsed.photo_url.trim() : '';
    let safePhotoUrl: string | undefined;
    if (photoCandidate) {
      try {
        const u = new URL(photoCandidate);
        if (u.protocol === 'https:') {
          safePhotoUrl = u.toString();
        }
      } catch {
        safePhotoUrl = undefined;
      }
    }
    const startParamRaw = params.get('start_param');
    const startParam =
      typeof startParamRaw === 'string' && /^[a-zA-Z0-9_-]{1,128}$/.test(startParamRaw)
        ? startParamRaw
        : undefined;

    return {
      user: {
        id,
        username: USERNAME_RE.test(rawUsername) ? rawUsername : '',
        firstName: sanitizeDisplayName(parsed.first_name, 'Aventurero'),
        lastName: typeof parsed.last_name === 'string' ? sanitizeDisplayName(parsed.last_name, '') || undefined : undefined,
        photoUrl: safePhotoUrl,
      },
      startParam,
      authDate: authDateNum,
    };
  } catch {
    return null;
  }
}

function verifyDmOwnership(req: Request, session: StoredTelegramSession): boolean {
  const bearer = getBearerToken(req);
  if (bearer && safeEqualHex(hashToken(bearer), session.sessionTokenHash)) return true;

  const botToken = getTelegramBotToken();
  const initData = typeof req.body?.initData === 'string' ? req.body.initData : '';
  if (initData && botToken) {
    const verified = verifyTelegramInitData(initData, botToken);
    if (verified && verified.user.username === session.dmUsername) return true;
  }

  const passcode = typeof req.body?.passcode === 'string' ? req.body.passcode : '';
  if (passcode && session.passcodeHash && verifyPasscode(passcode, session.passcodeHash)) {
    return true;
  }

  return false;
}

function buildPublicSessionCard(session: StoredTelegramSession) {
  return {
    dmUsername: session.dmUsername,
    dmName: session.dmName,
    edition: session.edition,
    roomCode: session.roomCode,
    inviteOnly: session.inviteOnly,
    dmVerified: session.dmVerified,
    asyncEnabled: session.asyncEnabled,
    hasSavedState: Boolean(session.syncState),
    pendingCount: session.pendingActions.length,
    updatedAt: session.updatedAt,
  };
}

function summarizePlayerAction(type: string, playerName: string, payload: Record<string, unknown>): { kind: AsyncFeedEntry['kind']; text: string } | null {
  switch (type) {
    case 'PLAYER_REGISTER':
      return { kind: 'player', text: `${playerName} se unió a la mesa asíncrona.` };
    case 'PLAYER_DECLARATION':
    case 'DECLARE_ACTION': {
      const decl = (payload.declaration || payload) as Record<string, unknown>;
      const dtype = String(decl.type || 'acción');
      return { kind: 'player', text: `${playerName} declaró: ${dtype}${decl.spellName ? ` (${String(decl.spellName)})` : ''}.` };
    }
    case 'PLAYER_TURN_ACTION':
    case 'SUBMIT_ACTION':
    case 'PLAYER_ACTION': {
      const act = (payload.action || payload) as Record<string, unknown>;
      const atype = String(act.type || 'acción');
      return { kind: 'player', text: `${playerName} envió acción: ${atype}${act.targetName ? ` → ${String(act.targetName)}` : ''}.` };
    }
    case 'SAVE_ROLL_RESULT': {
      const roll = Number(payload.roll ?? payload.total);
      const passed = Boolean(payload.passed ?? payload.success);
      return {
        kind: 'roll',
        text: `${playerName} tiró salvación (${Number.isFinite(roll) ? roll : '?'}): ${passed ? 'ÉXITO' : 'FALLO'}.`,
      };
    }
    case 'PLAYER_ROLL':
    case 'FREE_DICE_ROLL':
    case 'ROLL_RESULT': {
      const title = String(payload.title || payload.label || 'Tirada');
      const result = String(payload.finalResult ?? payload.total ?? payload.result ?? '');
      return { kind: 'roll', text: `${playerName} · ${title}${result ? `: ${result}` : ''}.` };
    }
    default:
      return null;
  }
}

async function sendTelegramBotMessage(chatId: string, text: string): Promise<{ ok: boolean; error?: string }> {
  const botToken = getTelegramBotToken();
  if (!botToken) {
    return { ok: false, error: 'TELEGRAM_BOT_TOKEN no está configurado en el servidor.' };
  }
  const cleanChatId = sanitizeChatId(chatId);
  if (!cleanChatId) {
    return { ok: false, error: 'Chat ID de Telegram inválido (debe ser un número, p. ej. -1001234567890).' };
  }
  const safeText = text.trim().slice(0, 3500);
  if (!safeText) {
    return { ok: false, error: 'Mensaje vacío.' };
  }
  try {
    const endpoint = `https://api.telegram.org/bot${encodeURIComponent(botToken)}/sendMessage`;
    const resp = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        chat_id: cleanChatId,
        text: safeText,
        disable_web_page_preview: true,
      }),
    });
    if (!resp.ok) {
      return { ok: false, error: `Telegram rechazó el mensaje (HTTP ${resp.status}). Verifica que el bot esté en el grupo.` };
    }
    return { ok: true };
  } catch {
    return { ok: false, error: 'No se pudo contactar con la API de Telegram.' };
  }
}

async function startServer() {
  loadSessionsFromDisk();

  const app = express();
  app.set('trust proxy', 1);
  const smallJson = express.json({ limit: '64kb' });
  const snapshotJson = express.json({ limit: '2mb' });

  app.get('/api/telegram/config', (_req: Request, res: Response) => {
    const botToken = getTelegramBotToken();
    res.json({
      botConfigured: Boolean(botToken),
      botUsername: getTelegramBotUsername(),
      appShortName: getTelegramAppShortName(),
      appUrl: (process.env.APP_URL || '').trim() || null,
    });
  });

  app.post('/api/telegram/verify', smallJson, (req: Request, res: Response) => {
    const botToken = getTelegramBotToken();
    if (!botToken) {
      res.status(503).json({
        verified: false,
        error: 'El servidor no tiene configurado TELEGRAM_BOT_TOKEN todavía.',
      });
      return;
    }

    const initData = typeof req.body?.initData === 'string' ? req.body.initData : '';
    if (!initData) {
      res.status(400).json({ verified: false, error: 'Falta initData de Telegram.' });
      return;
    }

    const result = verifyTelegramInitData(initData, botToken);
    if (!result) {
      res.status(401).json({
        verified: false,
        error: 'No se pudo verificar la firma de Telegram o la sesión ha caducado.',
      });
      return;
    }

    res.json({
      verified: true,
      user: result.user,
      startParam: result.startParam || null,
      authDate: result.authDate,
    });
  });

  app.post('/api/telegram/sessions', smallJson, (req: Request, res: Response) => {
    pruneSessions();
    const botToken = getTelegramBotToken();
    const initData = typeof req.body?.initData === 'string' ? req.body.initData : '';
    let dmUsername = normalizeUsername(req.body?.dmUsername);
    let dmVerified = false;

    if (initData && botToken) {
      const verified = verifyTelegramInitData(initData, botToken);
      if (verified && verified.user.username) {
        dmUsername = verified.user.username;
        dmVerified = true;
      }
    }

    if (!dmUsername) {
      res.status(400).json({
        error: 'Introduce un @usuario de Telegram válido (solo letras, números y _, entre 3 y 32 caracteres).',
      });
      return;
    }

    const dmName = sanitizeDisplayName(req.body?.dmName, `@${dmUsername}`);
    const edition = normalizeEdition(req.body?.edition);
    const invitedUsernames = sanitizeInviteList(req.body?.invitedUsernames);
    const inviteOnly = Boolean(req.body?.inviteOnly);
    const asyncEnabled = req.body?.asyncEnabled !== false;
    const chatId = sanitizeChatId(req.body?.chatId) || undefined;
    const rawPasscode = typeof req.body?.passcode === 'string' ? req.body.passcode.trim().slice(0, 128) : '';
    const roomCode = `tg-${dmUsername}`;

    const existing = activeSessions.get(dmUsername);
    const bearer = getBearerToken(req);

    if (existing) {
      const validBearer = Boolean(bearer && safeEqualHex(hashToken(bearer), existing.sessionTokenHash));
      const validPasscode = Boolean(rawPasscode && existing.passcodeHash && verifyPasscode(rawPasscode, existing.passcodeHash));
      if (!validBearer && !dmVerified && !validPasscode) {
        res.status(403).json({
          error: existing.passcodeHash
            ? 'Esa mesa ya está guardada. Introduce tu clave de Árbitro (o abre desde Telegram verificado) para retomarla.'
            : 'Esa mesa de @usuario ya está abierta por otra sesión activa.',
        });
        return;
      }
      const newToken = validBearer ? bearer : crypto.randomBytes(24).toString('hex');
      const updated: StoredTelegramSession = {
        ...existing,
        dmName,
        edition,
        invitedUsernames,
        inviteOnly,
        asyncEnabled,
        chatId: chatId ?? existing.chatId,
        dmVerified: existing.dmVerified || dmVerified,
        passcodeHash: existing.passcodeHash || (rawPasscode.length >= 4 ? hashPasscode(rawPasscode) : undefined),
        sessionTokenHash: validBearer ? existing.sessionTokenHash : hashToken(newToken),
        updatedAt: Date.now(),
      };
      activeSessions.set(dmUsername, updated);
      schedulePersist();
      res.json({
        session: buildPublicSessionCard(updated),
        invitedCount: updated.invitedUsernames.length,
        hasChatId: Boolean(updated.chatId),
        sessionToken: validBearer ? undefined : newToken,
      });
      return;
    }

    const sessionToken = crypto.randomBytes(24).toString('hex');
    const created: StoredTelegramSession = {
      dmUsername,
      dmName,
      edition,
      roomCode,
      invitedUsernames,
      inviteOnly,
      dmVerified,
      asyncEnabled,
      chatId,
      sessionTokenHash: hashToken(sessionToken),
      passcodeHash: rawPasscode.length >= 4 ? hashPasscode(rawPasscode) : undefined,
      syncState: null,
      snippet: null,
      pendingActions: [],
      feed: [],
      updatedAt: Date.now(),
    };
    appendFeed(created, { author: dmName, kind: 'system', text: `Mesa @${dmUsername} abierta en modo ${asyncEnabled ? 'asíncrono' : 'en directo'}.` });
    activeSessions.set(dmUsername, created);
    schedulePersist();

    res.status(201).json({
      session: buildPublicSessionCard(created),
      invitedCount: created.invitedUsernames.length,
      hasChatId: Boolean(created.chatId),
      sessionToken,
    });
  });

  app.delete('/api/telegram/sessions/:dmUsername', smallJson, (req: Request, res: Response) => {
    pruneSessions();
    const dmUsername = normalizeUsername(req.params.dmUsername);
    if (!dmUsername) {
      res.status(400).json({ error: 'Usuario inválido.' });
      return;
    }
    const existing = activeSessions.get(dmUsername);
    if (!existing) {
      res.json({ ok: true });
      return;
    }
    if (!verifyDmOwnership(req, existing)) {
      res.status(403).json({ error: 'No autorizado para cerrar esta mesa.' });
      return;
    }
    // Keep async tables alive on disk so players can keep reading/posting after the DM closes Telegram
    if (existing.asyncEnabled && !req.body?.forceDelete) {
      res.json({ ok: true, preserved: true });
      return;
    }
    activeSessions.delete(dmUsername);
    schedulePersist();
    res.json({ ok: true });
  });

  app.post('/api/telegram/resolve', smallJson, (req: Request, res: Response) => {
    pruneSessions();
    const dmUsername = normalizeUsername(req.body?.dmUsername);
    if (!dmUsername) {
      res.status(400).json({ error: 'Introduce un @usuario de Telegram del Árbitro válido.' });
      return;
    }

    const session = activeSessions.get(dmUsername);
    if (!session) {
      res.json({
        active: false,
        dmUsername,
        roomCode: `tg-${dmUsername}`,
      });
      return;
    }

    const botToken = getTelegramBotToken();
    const initData = typeof req.body?.initData === 'string' ? req.body.initData : '';
    let playerUsername = normalizeUsername(req.body?.playerUsername);
    if (initData && botToken) {
      const verified = verifyTelegramInitData(initData, botToken);
      if (verified && verified.user.username) {
        playerUsername = verified.user.username;
      }
    }

    const isInvited = playerUsername ? session.invitedUsernames.includes(playerUsername) : false;
    res.json({
      active: true,
      session: buildPublicSessionCard(session),
      isInvited,
    });
  });

  app.post('/api/telegram/invites', smallJson, (req: Request, res: Response) => {
    pruneSessions();
    const botToken = getTelegramBotToken();
    const initData = typeof req.body?.initData === 'string' ? req.body.initData : '';
    let playerUsername = normalizeUsername(req.body?.playerUsername);
    let verified = false;

    if (initData && botToken) {
      const result = verifyTelegramInitData(initData, botToken);
      if (result && result.user.username) {
        playerUsername = result.user.username;
        verified = true;
      }
    }

    if (!playerUsername) {
      res.json({ invites: [], verified });
      return;
    }

    const invites = Array.from(activeSessions.values())
      .filter((s) => s.invitedUsernames.includes(playerUsername))
      .sort((a, b) => b.updatedAt - a.updatedAt)
      .slice(0, 12)
      .map((s) => buildPublicSessionCard(s));

    res.json({ invites, verified });
  });

  // =========================================================================
  // ASYNCHRONOUS PLAY-BY-POST ENDPOINTS
  // =========================================================================
  app.post('/api/async/tables/:dmUsername/publish', snapshotJson, (req: Request, res: Response) => {
    pruneSessions();
    const dmUsername = normalizeUsername(req.params.dmUsername);
    if (!dmUsername) {
      res.status(400).json({ error: 'Usuario de Árbitro inválido.' });
      return;
    }
    const session = activeSessions.get(dmUsername);
    if (!session) {
      res.status(404).json({ error: 'Mesa no encontrada.' });
      return;
    }
    if (!verifyDmOwnership(req, session)) {
      res.status(403).json({ error: 'No autorizado para actualizar esta mesa.' });
      return;
    }

    if (req.body?.syncState && typeof req.body.syncState === 'object') {
      session.syncState = req.body.syncState as Record<string, unknown>;
      session.edition = normalizeEdition(req.body.syncState.edition ?? session.edition);
    }
    if (req.body?.snippet !== undefined) {
      session.snippet = req.body.snippet && typeof req.body.snippet === 'object' ? (req.body.snippet as Record<string, unknown>) : null;
    }
    const nextChatId = sanitizeChatId(req.body?.chatId);
    if (nextChatId) {
      session.chatId = nextChatId;
    }
    if (req.body?.feedEntry && typeof req.body.feedEntry === 'object') {
      const fe = req.body.feedEntry as Record<string, unknown>;
      appendFeed(session, {
        author: sanitizeDisplayName(fe.author, session.dmName),
        kind: fe.kind === 'roll' || fe.kind === 'dm' || fe.kind === 'player' ? fe.kind : 'system',
        text: typeof fe.text === 'string' ? fe.text : '',
      });
    }
    session.updatedAt = Date.now();
    schedulePersist();

    res.json({
      ok: true,
      pendingCount: session.pendingActions.length,
      updatedAt: session.updatedAt,
    });
  });

  app.post('/api/async/tables/:dmUsername/state', smallJson, (req: Request, res: Response) => {
    pruneSessions();
    const dmUsername = normalizeUsername(req.params.dmUsername);
    if (!dmUsername) {
      res.status(400).json({ error: 'Usuario de Árbitro inválido.' });
      return;
    }
    const session = activeSessions.get(dmUsername);
    if (!session) {
      res.status(404).json({ error: 'Esta mesa aún no tiene estado guardado en el servidor.' });
      return;
    }

    const botToken = getTelegramBotToken();
    const initData = typeof req.body?.initData === 'string' ? req.body.initData : '';
    let playerUsername = normalizeUsername(req.body?.playerUsername);
    if (initData && botToken) {
      const verified = verifyTelegramInitData(initData, botToken);
      if (verified && verified.user.username) {
        playerUsername = verified.user.username;
      }
    }

    if (session.inviteOnly && !verifyDmOwnership(req, session)) {
      if (!playerUsername || !session.invitedUsernames.includes(playerUsername)) {
        res.status(403).json({
          error: playerUsername
            ? `Tu usuario @${playerUsername} no está invitado en la mesa de @${dmUsername}.`
            : `La mesa de @${dmUsername} requiere un @usuario de Telegram invitado.`,
        });
        return;
      }
    }

    res.json({
      session: buildPublicSessionCard(session),
      syncState: session.syncState || null,
      snippet: session.snippet || null,
      feed: session.feed.slice(-30),
    });
  });

  app.post('/api/async/tables/:dmUsername/actions', snapshotJson, (req: Request, res: Response) => {
    pruneSessions();
    const dmUsername = normalizeUsername(req.params.dmUsername);
    if (!dmUsername) {
      res.status(400).json({ error: 'Usuario de Árbitro inválido.' });
      return;
    }
    const session = activeSessions.get(dmUsername);
    if (!session) {
      res.status(404).json({ error: 'No existe ninguna mesa guardada para ese @usuario.' });
      return;
    }

    const botToken = getTelegramBotToken();
    const initData = typeof req.body?.initData === 'string' ? req.body.initData : '';
    let tgUsername = normalizeUsername(req.body?.telegramUsername);
    if (initData && botToken) {
      const verified = verifyTelegramInitData(initData, botToken);
      if (verified && verified.user.username) {
        tgUsername = verified.user.username;
      }
    }

    if (session.inviteOnly && (!tgUsername || !session.invitedUsernames.includes(tgUsername))) {
      res.status(403).json({
        error: tgUsername
          ? `Tu usuario @${tgUsername} no está en la lista de invitados de @${dmUsername}.`
          : `Esta mesa requiere un @usuario de Telegram invitado.`,
      });
      return;
    }

    const envelope = req.body?.envelope as { type?: unknown; payload?: unknown } | undefined;
    const actionType = typeof envelope?.type === 'string' ? envelope.type.trim() : '';
    if (!actionType || !ALLOWED_ACTION_TYPES.has(actionType)) {
      res.status(400).json({ error: 'Tipo de acción no soportado para el buzón asíncrono.' });
      return;
    }

    const peerIdRaw = typeof req.body?.peerId === 'string' ? req.body.peerId.trim() : '';
    const safePeerId = /^[a-zA-Z0-9_-]{3,80}$/.test(peerIdRaw) ? peerIdRaw : `tg_${tgUsername || 'anon'}`;
    const playerName = sanitizeDisplayName(req.body?.playerName, tgUsername ? `@${tgUsername}` : 'Jugador');
    const payloadObj = envelope?.payload && typeof envelope.payload === 'object' ? (envelope.payload as Record<string, unknown>) : {};

    // Deduplicate consecutive PLAYER_UPDATE / PLAYER_REGISTER from same peer in the inbox to keep it compact
    if (actionType === 'PLAYER_UPDATE' || actionType === 'PLAYER_REGISTER') {
      const existingIdx = session.pendingActions.findIndex(
        (a) => a.peerId === safePeerId && (a.envelope.type === actionType || (actionType === 'PLAYER_UPDATE' && a.envelope.type === 'PLAYER_REGISTER'))
      );
      if (existingIdx >= 0) {
        session.pendingActions[existingIdx] = {
          ...session.pendingActions[existingIdx],
          ts: Date.now(),
          playerName,
          telegramUsername: tgUsername || undefined,
          envelope: { type: actionType, payload: payloadObj },
        };
        session.updatedAt = Date.now();
        schedulePersist();
        res.json({ ok: true, id: session.pendingActions[existingIdx].id, updated: true });
        return;
      }
    }

    const queued: AsyncQueuedAction = {
      id: crypto.randomBytes(6).toString('hex'),
      ts: Date.now(),
      peerId: safePeerId,
      telegramUsername: tgUsername || undefined,
      playerName,
      envelope: { type: actionType, payload: payloadObj },
    };
    session.pendingActions.push(queued);
    if (session.pendingActions.length > MAX_PENDING_ACTIONS) {
      session.pendingActions = session.pendingActions.slice(-MAX_PENDING_ACTIONS);
    }

    const summary = summarizePlayerAction(actionType, playerName, payloadObj);
    if (summary) {
      appendFeed(session, { author: playerName, kind: summary.kind, text: summary.text });
      // Fire-and-forget Telegram group notification if configured
      if (session.chatId && botToken) {
        void sendTelegramBotMessage(session.chatId, `[OSE · @${dmUsername}] ${summary.text}`);
      }
    }

    session.updatedAt = Date.now();
    schedulePersist();
    res.status(201).json({ ok: true, id: queued.id });
  });

  app.post('/api/async/tables/:dmUsername/inbox', smallJson, (req: Request, res: Response) => {
    pruneSessions();
    const dmUsername = normalizeUsername(req.params.dmUsername);
    if (!dmUsername) {
      res.status(400).json({ error: 'Usuario de Árbitro inválido.' });
      return;
    }
    const session = activeSessions.get(dmUsername);
    if (!session) {
      res.json({ actions: [], feed: [] });
      return;
    }
    if (!verifyDmOwnership(req, session)) {
      res.status(403).json({ error: 'No autorizado para leer el buzón de esta mesa.' });
      return;
    }
    res.json({
      actions: session.pendingActions,
      feed: session.feed.slice(-30),
    });
  });

  app.post('/api/async/tables/:dmUsername/inbox/ack', smallJson, (req: Request, res: Response) => {
    pruneSessions();
    const dmUsername = normalizeUsername(req.params.dmUsername);
    if (!dmUsername) {
      res.status(400).json({ error: 'Usuario de Árbitro inválido.' });
      return;
    }
    const session = activeSessions.get(dmUsername);
    if (!session) {
      res.json({ ok: true, remaining: 0 });
      return;
    }
    if (!verifyDmOwnership(req, session)) {
      res.status(403).json({ error: 'No autorizado para confirmar acciones de esta mesa.' });
      return;
    }
    const ids = Array.isArray(req.body?.ids) ? new Set(req.body.ids.map(String)) : null;
    if (ids && ids.size > 0) {
      session.pendingActions = session.pendingActions.filter((a) => !ids.has(a.id));
    } else if (req.body?.clearAll) {
      session.pendingActions = [];
    }
    session.updatedAt = Date.now();
    schedulePersist();
    res.json({ ok: true, remaining: session.pendingActions.length });
  });

  app.post('/api/telegram/notify', smallJson, async (req: Request, res: Response) => {
    pruneSessions();
    const dmUsername = normalizeUsername(req.body?.dmUsername);
    const session = dmUsername ? activeSessions.get(dmUsername) : undefined;
    if (!session || !verifyDmOwnership(req, session)) {
      res.status(403).json({ error: 'No autorizado para enviar notificaciones desde esta mesa.' });
      return;
    }
    const chatId = sanitizeChatId(req.body?.chatId) || session.chatId || '';
    if (chatId && chatId !== session.chatId) {
      session.chatId = chatId;
      schedulePersist();
    }
    const text = typeof req.body?.text === 'string' ? req.body.text : '';
    const result = await sendTelegramBotMessage(chatId, text);
    if (!result.ok) {
      res.status(400).json(result);
      return;
    }
    appendFeed(session, { author: session.dmName, kind: 'dm', text });
    schedulePersist();
    res.json({ ok: true });
  });

  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: process.env.DISABLE_HMR !== 'true',
        watch: process.env.DISABLE_HMR === 'true' ? null : {},
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    if (fs.existsSync(distDir)) {
      app.use(express.static(distDir));
      app.get('*', (req: Request, res: Response) => {
        if (req.path.startsWith('/api/')) {
          res.status(404).json({ error: 'Not found' });
          return;
        }
        res.sendFile(path.join(distDir, 'index.html'));
      });
    }
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`OSE Mesa Virtual server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
