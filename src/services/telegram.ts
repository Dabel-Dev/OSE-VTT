import type { RuleEdition } from '../types/ose';

export interface TelegramWebAppUser {
  id: number;
  username?: string;
  first_name: string;
  last_name?: string;
  photo_url?: string;
  language_code?: string;
}

export interface TelegramWebAppInstance {
  initData: string;
  initDataUnsafe?: {
    user?: TelegramWebAppUser;
    start_param?: string;
    auth_date?: number;
  };
  platform?: string;
  colorScheme?: 'light' | 'dark';
  ready: () => void;
  expand: () => void;
  close?: () => void;
  setHeaderColor?: (color: string) => void;
  setBackgroundColor?: (color: string) => void;
  openTelegramLink?: (url: string) => void;
  openLink?: (url: string) => void;
  HapticFeedback?: {
    impactOccurred: (style: 'light' | 'medium' | 'heavy' | 'rigid' | 'soft') => void;
    notificationOccurred: (type: 'error' | 'success' | 'warning') => void;
  };
  BackButton?: {
    show: () => void;
    hide: () => void;
    onClick: (cb: () => void) => void;
    offClick: (cb: () => void) => void;
  };
}

declare global {
  interface Window {
    Telegram?: {
      WebApp?: TelegramWebAppInstance;
    };
  }
}

export interface TelegramConfig {
  botConfigured: boolean;
  botUsername: string | null;
  appShortName: string | null;
  appUrl: string | null;
}

export interface TelegramIdentity {
  inTelegram: boolean;
  verified: boolean;
  id?: number;
  username: string;
  firstName: string;
  lastName?: string;
  photoUrl?: string;
  initData: string;
  startParam?: string;
  isManualAlias: boolean;
}

export interface TelegramSessionCard {
  dmUsername: string;
  dmName: string;
  edition: RuleEdition;
  roomCode: string;
  inviteOnly: boolean;
  dmVerified: boolean;
  asyncEnabled?: boolean;
  hasSavedState?: boolean;
  pendingCount?: number;
  updatedAt: number;
}

export interface AsyncFeedEntry {
  id: string;
  ts: number;
  author: string;
  kind: 'system' | 'dm' | 'player' | 'roll';
  text: string;
}

export interface AsyncQueuedAction {
  id: string;
  ts: number;
  peerId: string;
  telegramUsername?: string;
  playerName: string;
  envelope: {
    type: string;
    payload?: any;
  };
}

const USERNAME_RE = /^[a-z0-9_]{3,32}$/;
const CHAT_ID_RE = /^-?\d{5,20}$/;

export function sanitizeTelegramChatIdInput(raw: string): string {
  return raw.replace(/[^0-9-]/g, '').slice(0, 20);
}

export function normalizeTelegramChatId(raw: string | undefined | null): string {
  if (!raw) return '';
  const cleaned = raw.trim();
  return CHAT_ID_RE.test(cleaned) ? cleaned : '';
}

export function normalizeTelegramUsername(raw: string | undefined | null): string {
  if (!raw) return '';
  const cleaned = raw.trim().replace(/^@+/, '').toLowerCase();
  return USERNAME_RE.test(cleaned) ? cleaned : '';
}

export function sanitizeTelegramUsernameInput(raw: string): string {
  return raw.replace(/^@+/, '').replace(/[^a-zA-Z0-9_]/g, '').toLowerCase().slice(0, 32);
}

export function formatTelegramHandle(username: string | undefined | null): string {
  const clean = normalizeTelegramUsername(username);
  return clean ? `@${clean}` : '';
}

export function buildTelegramRoomCode(dmUsername: string): string {
  const clean = normalizeTelegramUsername(dmUsername);
  return clean ? `tg-${clean}` : '';
}

export function isTelegramRoomCode(roomCode: string | undefined | null): boolean {
  if (!roomCode) return false;
  return /^tg-[a-z0-9_]{3,32}$/.test(roomCode.trim().toLowerCase());
}

export function extractDmFromRoomCode(roomCode: string | undefined | null): string {
  if (!roomCode) return '';
  const trimmed = roomCode.trim().toLowerCase();
  if (!trimmed.startsWith('tg-')) return '';
  return normalizeTelegramUsername(trimmed.slice(3));
}

export function getTelegramWebApp(): TelegramWebAppInstance | null {
  if (typeof window === 'undefined') return null;
  const tg = window.Telegram?.WebApp;
  if (!tg) return null;
  return tg;
}

export function isInsideTelegramWebApp(): boolean {
  const tg = getTelegramWebApp();
  if (!tg) return false;
  return Boolean(tg.initData && tg.initData.length > 0) || Boolean(tg.initDataUnsafe?.user?.id);
}

export function initTelegramWebApp(): TelegramWebAppInstance | null {
  const tg = getTelegramWebApp();
  if (!tg) return null;
  if (isInsideTelegramWebApp()) {
    try {
      tg.ready();
      tg.expand();
      tg.setHeaderColor?.('#000000');
      tg.setBackgroundColor?.('#e0e0e0');
    } catch {
      // Ignore unsupported methods on older Telegram clients
    }
  }
  return tg;
}

export function readInitialTelegramIdentity(): TelegramIdentity {
  const tg = getTelegramWebApp();
  const inTg = isInsideTelegramWebApp();
  const tgUser = tg?.initDataUnsafe?.user;
  if (inTg && tg && tgUser) {
    return {
      inTelegram: true,
      verified: false,
      id: tgUser.id,
      username: normalizeTelegramUsername(tgUser.username),
      firstName: tgUser.first_name || 'Aventurero',
      lastName: tgUser.last_name,
      photoUrl: tgUser.photo_url,
      initData: tg.initData || '',
      startParam: tg.initDataUnsafe?.start_param,
      isManualAlias: false,
    };
  }
  return {
    inTelegram: false,
    verified: false,
    username: '',
    firstName: '',
    initData: '',
    isManualAlias: true,
  };
}

export interface ParsedTelegramStartTarget {
  isTelegramMode: boolean;
  dmUsername: string;
  edition?: RuleEdition;
  role?: 'player' | 'dm';
}

export function parseTelegramStartParam(rawParam?: string | null): ParsedTelegramStartTarget {
  let dmUsername = '';
  let edition: RuleEdition | undefined;
  let isTelegramMode = false;
  let role: 'player' | 'dm' | undefined;

  const parseToken = (raw: string) => {
    const clean = raw.trim();
    if (!clean) return;
    const matchEdDm = clean.match(/^ed_(basic|2026)_dm_([a-zA-Z0-9_]{3,32})$/i);
    if (matchEdDm) {
      edition = matchEdDm[1].toLowerCase() === '2026' ? '2026' : 'basic';
      dmUsername = normalizeTelegramUsername(matchEdDm[2]);
      isTelegramMode = Boolean(dmUsername);
      role = 'player';
      return;
    }
    const matchDm = clean.match(/^dm_([a-zA-Z0-9_]{3,32})$/i);
    if (matchDm) {
      dmUsername = normalizeTelegramUsername(matchDm[1]);
      isTelegramMode = Boolean(dmUsername);
      role = 'player';
      return;
    }
  };

  if (rawParam) {
    parseToken(rawParam);
  }

  if (typeof window !== 'undefined') {
    const params = new URLSearchParams(window.location.search);
    const startApp = params.get('tgWebAppStartParam') || params.get('startapp');
    if (startApp && !dmUsername) {
      parseToken(startApp);
    }
    const modeParam = params.get('mode');
    if (modeParam === 'telegram') {
      isTelegramMode = true;
    }
    const dmParam = params.get('dm') || params.get('tg_dm');
    if (dmParam) {
      const norm = normalizeTelegramUsername(dmParam);
      if (norm) {
        dmUsername = norm;
        isTelegramMode = true;
      }
    }
    const edParam = params.get('ed');
    if (edParam === 'basic' || edParam === '2026') {
      edition = edParam;
    }
    const roleParam = params.get('role');
    if (roleParam === 'player' || roleParam === 'dm') {
      role = roleParam;
    }
  }

  return { isTelegramMode, dmUsername, edition, role };
}

export function buildTelegramInviteLinks(params: {
  config: TelegramConfig;
  dmUsername: string;
  edition: RuleEdition;
}): { miniAppUrl: string | null; webUrl: string; shareUrl: string; startParam: string } {
  const cleanDm = normalizeTelegramUsername(params.dmUsername);
  const startParam = `ed_${params.edition}_dm_${cleanDm}`;
  const baseOrigin =
    (typeof window !== 'undefined' ? window.location.origin : '') ||
    params.config.appUrl ||
    '';
  const webUrlObj = new URL(baseOrigin || 'https://example.com');
  webUrlObj.searchParams.set('mode', 'telegram');
  webUrlObj.searchParams.set('role', 'player');
  webUrlObj.searchParams.set('ed', params.edition);
  if (cleanDm) {
    webUrlObj.searchParams.set('dm', cleanDm);
  }
  const webUrl = baseOrigin ? webUrlObj.toString() : `/?mode=telegram&role=player&ed=${params.edition}&dm=${cleanDm}`;

  const miniAppUrl =
    params.config.botUsername && cleanDm
      ? params.config.appShortName
        ? `https://t.me/${params.config.botUsername}/${params.config.appShortName}?startapp=${encodeURIComponent(startParam)}`
        : `https://t.me/${params.config.botUsername}?startapp=${encodeURIComponent(startParam)}`
      : null;

  const targetLink = miniAppUrl || webUrl;
  const shareText = `Únete a mi mesa de Old-School Essentials (${params.edition === '2026' ? 'Edición 2026' : 'Basic'}) con @${cleanDm}:`;
  const shareUrl = `https://t.me/share/url?url=${encodeURIComponent(targetLink)}&text=${encodeURIComponent(shareText)}`;

  return { miniAppUrl, webUrl, shareUrl, startParam };
}

export function hapticImpact(style: 'light' | 'medium' | 'heavy' = 'light') {
  try {
    getTelegramWebApp()?.HapticFeedback?.impactOccurred(style);
  } catch {
    // ignore outside Telegram
  }
}

export function openTelegramUrl(url: string) {
  try {
    const parsed = new URL(url);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return;
    const tg = getTelegramWebApp();
    if (isInsideTelegramWebApp() && tg && parsed.hostname === 't.me' && tg.openTelegramLink) {
      tg.openTelegramLink(parsed.toString());
      return;
    }
    if (isInsideTelegramWebApp() && tg?.openLink) {
      tg.openLink(parsed.toString());
      return;
    }
    if (typeof window !== 'undefined') {
      const a = document.createElement('a');
      a.href = parsed.toString();
      a.target = '_blank';
      a.rel = 'noopener noreferrer';
      a.click();
    }
  } catch {
    // invalid URL
  }
}

export async function fetchTelegramConfig(): Promise<TelegramConfig> {
  try {
    const res = await fetch('/api/telegram/config');
    if (!res.ok) {
      return { botConfigured: false, botUsername: null, appShortName: null, appUrl: null };
    }
    const data = await res.json();
    return {
      botConfigured: Boolean(data?.botConfigured),
      botUsername: typeof data?.botUsername === 'string' ? data.botUsername : null,
      appShortName: typeof data?.appShortName === 'string' ? data.appShortName : null,
      appUrl: typeof data?.appUrl === 'string' ? data.appUrl : null,
    };
  } catch {
    return { botConfigured: false, botUsername: null, appShortName: null, appUrl: null };
  }
}

export async function verifyTelegramInitDataRemote(initData: string): Promise<{
  verified: boolean;
  user?: { id: number; username: string; firstName: string; lastName?: string; photoUrl?: string };
  startParam?: string | null;
  error?: string;
}> {
  if (!initData) return { verified: false, error: 'Sin initData' };
  try {
    const res = await fetch('/api/telegram/verify', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ initData }),
    });
    const data = await res.json();
    if (!res.ok || !data?.verified) {
      return { verified: false, error: data?.error || 'No verificado' };
    }
    return {
      verified: true,
      user: data.user,
      startParam: data.startParam ?? null,
    };
  } catch {
    return { verified: false, error: 'Sin conexión con el servidor de verificación' };
  }
}

export async function registerTelegramSession(params: {
  dmUsername: string;
  dmName: string;
  edition: RuleEdition;
  invitedUsernames: string[];
  inviteOnly: boolean;
  asyncEnabled?: boolean;
  chatId?: string;
  passcode?: string;
  initData?: string;
  sessionToken?: string | null;
}): Promise<{ ok: boolean; sessionToken?: string; session?: TelegramSessionCard; hasChatId?: boolean; error?: string }> {
  try {
    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    if (params.sessionToken) {
      headers.Authorization = `Bearer ${params.sessionToken}`;
    }
    const res = await fetch('/api/telegram/sessions', {
      method: 'POST',
      headers,
      body: JSON.stringify({
        dmUsername: params.dmUsername,
        dmName: params.dmName,
        edition: params.edition,
        invitedUsernames: params.invitedUsernames,
        inviteOnly: params.inviteOnly,
        asyncEnabled: params.asyncEnabled !== false,
        chatId: params.chatId || '',
        passcode: params.passcode || '',
        initData: params.initData || '',
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      return { ok: false, error: data?.error || 'No se pudo registrar la mesa en Telegram.' };
    }
    return {
      ok: true,
      sessionToken: typeof data?.sessionToken === 'string' ? data.sessionToken : params.sessionToken || undefined,
      session: data?.session,
      hasChatId: Boolean(data?.hasChatId),
    };
  } catch {
    return { ok: false, error: 'Servidor local no disponible (la sala P2P sigue funcionando).' };
  }
}

export async function publishAsyncTableSnapshot(params: {
  dmUsername: string;
  sessionToken?: string | null;
  initData?: string;
  passcode?: string;
  syncState?: Record<string, unknown>;
  snippet?: Record<string, unknown> | null;
  chatId?: string;
  feedEntry?: { author: string; kind: 'system' | 'dm' | 'player' | 'roll'; text: string };
}): Promise<{ ok: boolean; pendingCount?: number; updatedAt?: number; error?: string }> {
  const clean = normalizeTelegramUsername(params.dmUsername);
  if (!clean) return { ok: false, error: 'Usuario de Árbitro inválido.' };
  try {
    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    if (params.sessionToken) {
      headers.Authorization = `Bearer ${params.sessionToken}`;
    }
    const res = await fetch(`/api/async/tables/${encodeURIComponent(clean)}/publish`, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        initData: params.initData || '',
        passcode: params.passcode || '',
        syncState: params.syncState,
        snippet: params.snippet,
        chatId: params.chatId || '',
        feedEntry: params.feedEntry,
      }),
    });
    const data = await res.json();
    if (!res.ok) return { ok: false, error: data?.error || 'No se pudo guardar el estado.' };
    return { ok: true, pendingCount: Number(data?.pendingCount ?? 0), updatedAt: Number(data?.updatedAt ?? Date.now()) };
  } catch {
    return { ok: false, error: 'No se pudo conectar con el servidor.' };
  }
}

export async function fetchAsyncTableState(params: {
  dmUsername: string;
  playerUsername?: string;
  initData?: string;
  sessionToken?: string | null;
}): Promise<{
  ok: boolean;
  session?: TelegramSessionCard;
  syncState?: Record<string, unknown> | null;
  snippet?: Record<string, unknown> | null;
  feed?: AsyncFeedEntry[];
  error?: string;
}> {
  const clean = normalizeTelegramUsername(params.dmUsername);
  if (!clean) return { ok: false, error: 'Usuario inválido.' };
  try {
    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    if (params.sessionToken) {
      headers.Authorization = `Bearer ${params.sessionToken}`;
    }
    const res = await fetch(`/api/async/tables/${encodeURIComponent(clean)}/state`, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        playerUsername: params.playerUsername || '',
        initData: params.initData || '',
      }),
    });
    const data = await res.json();
    if (!res.ok) return { ok: false, error: data?.error || 'Mesa no disponible.' };
    return {
      ok: true,
      session: data?.session,
      syncState: data?.syncState || null,
      snippet: data?.snippet || null,
      feed: Array.isArray(data?.feed) ? data.feed : [],
    };
  } catch {
    return { ok: false, error: 'Sin conexión con el servidor.' };
  }
}

export async function submitAsyncPlayerAction(params: {
  dmUsername: string;
  peerId: string;
  playerName: string;
  telegramUsername?: string;
  initData?: string;
  envelope: { type: string; payload?: any };
}): Promise<{ ok: boolean; id?: string; error?: string }> {
  const clean = normalizeTelegramUsername(params.dmUsername);
  if (!clean) return { ok: false, error: 'Usuario inválido.' };
  try {
    const res = await fetch(`/api/async/tables/${encodeURIComponent(clean)}/actions`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        peerId: params.peerId,
        playerName: params.playerName,
        telegramUsername: params.telegramUsername || '',
        initData: params.initData || '',
        envelope: params.envelope,
      }),
    });
    const data = await res.json();
    if (!res.ok) return { ok: false, error: data?.error || 'No se pudo enviar la acción.' };
    return { ok: true, id: data?.id };
  } catch {
    return { ok: false, error: 'Sin conexión con el servidor.' };
  }
}

export async function fetchAsyncInbox(params: {
  dmUsername: string;
  sessionToken?: string | null;
  initData?: string;
  passcode?: string;
}): Promise<{ ok: boolean; actions: AsyncQueuedAction[]; feed: AsyncFeedEntry[]; error?: string }> {
  const clean = normalizeTelegramUsername(params.dmUsername);
  if (!clean) return { ok: false, actions: [], feed: [] };
  try {
    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    if (params.sessionToken) {
      headers.Authorization = `Bearer ${params.sessionToken}`;
    }
    const res = await fetch(`/api/async/tables/${encodeURIComponent(clean)}/inbox`, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        initData: params.initData || '',
        passcode: params.passcode || '',
      }),
    });
    const data = await res.json();
    if (!res.ok) return { ok: false, actions: [], feed: [], error: data?.error };
    return {
      ok: true,
      actions: Array.isArray(data?.actions) ? data.actions : [],
      feed: Array.isArray(data?.feed) ? data.feed : [],
    };
  } catch {
    return { ok: false, actions: [], feed: [] };
  }
}

export async function ackAsyncInbox(params: {
  dmUsername: string;
  sessionToken?: string | null;
  initData?: string;
  passcode?: string;
  ids?: string[];
  clearAll?: boolean;
}): Promise<void> {
  const clean = normalizeTelegramUsername(params.dmUsername);
  if (!clean) return;
  try {
    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    if (params.sessionToken) {
      headers.Authorization = `Bearer ${params.sessionToken}`;
    }
    await fetch(`/api/async/tables/${encodeURIComponent(clean)}/inbox/ack`, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        initData: params.initData || '',
        passcode: params.passcode || '',
        ids: params.ids,
        clearAll: params.clearAll,
      }),
    });
  } catch {
    // ignore
  }
}

export async function sendTelegramGroupNotification(params: {
  dmUsername: string;
  sessionToken?: string | null;
  initData?: string;
  passcode?: string;
  chatId?: string;
  text: string;
}): Promise<{ ok: boolean; error?: string }> {
  const clean = normalizeTelegramUsername(params.dmUsername);
  if (!clean) return { ok: false, error: 'Usuario inválido.' };
  try {
    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    if (params.sessionToken) {
      headers.Authorization = `Bearer ${params.sessionToken}`;
    }
    const res = await fetch('/api/telegram/notify', {
      method: 'POST',
      headers,
      body: JSON.stringify({
        dmUsername: clean,
        chatId: params.chatId || '',
        text: params.text,
        initData: params.initData || '',
        passcode: params.passcode || '',
      }),
    });
    const data = await res.json();
    if (!res.ok || !data?.ok) {
      return { ok: false, error: data?.error || 'No se pudo enviar el aviso al grupo.' };
    }
    return { ok: true };
  } catch {
    return { ok: false, error: 'Sin conexión con el servidor.' };
  }
}

export async function deleteTelegramSession(dmUsername: string, sessionToken: string | null): Promise<void> {
  const clean = normalizeTelegramUsername(dmUsername);
  if (!clean || !sessionToken) return;
  try {
    await fetch(`/api/telegram/sessions/${encodeURIComponent(clean)}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${sessionToken}` },
    });
  } catch {
    // ignore cleanup error
  }
}

export async function resolveTelegramTable(params: {
  dmUsername: string;
  playerUsername?: string;
  initData?: string;
}): Promise<{ active: boolean; session?: TelegramSessionCard; isInvited?: boolean; roomCode: string }> {
  const clean = normalizeTelegramUsername(params.dmUsername);
  const fallbackRoom = buildTelegramRoomCode(clean);
  if (!clean) return { active: false, roomCode: '' };
  try {
    const res = await fetch('/api/telegram/resolve', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        dmUsername: clean,
        playerUsername: params.playerUsername || '',
        initData: params.initData || '',
      }),
    });
    if (!res.ok) return { active: false, roomCode: fallbackRoom };
    const data = await res.json();
    return {
      active: Boolean(data?.active),
      session: data?.session,
      isInvited: Boolean(data?.isInvited),
      roomCode: data?.session?.roomCode || data?.roomCode || fallbackRoom,
    };
  } catch {
    return { active: false, roomCode: fallbackRoom };
  }
}

export async function fetchTelegramInvites(params: {
  playerUsername?: string;
  initData?: string;
}): Promise<TelegramSessionCard[]> {
  try {
    const res = await fetch('/api/telegram/invites', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        playerUsername: params.playerUsername || '',
        initData: params.initData || '',
      }),
    });
    if (!res.ok) return [];
    const data = await res.json();
    return Array.isArray(data?.invites) ? data.invites : [];
  } catch {
    return [];
  }
}
