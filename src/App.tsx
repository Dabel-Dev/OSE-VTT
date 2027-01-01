import React, { useEffect, useMemo, useRef, useState } from 'react';
import { PlayerView } from './components/player/PlayerView';
import { DMView } from './components/dm/DMView';
import { createDefaultCharacter, OSE } from './data/oseRules';
import { getPregenGroups, hydratePregenCharacter, type PregenCharacterEntry } from './data/pregents';
import type { CharacterState, ConnectionMode, RuleEdition } from './types/ose';
import { useThemePrefs } from './utils/themePrefs';
import {
  buildTelegramRoomCode,
  fetchTelegramConfig,
  initTelegramWebApp,
  normalizeTelegramUsername,
  parseTelegramStartParam,
  readInitialTelegramIdentity,
  sanitizeTelegramUsernameInput,
  verifyTelegramInitDataRemote,
  type TelegramConfig,
  type TelegramIdentity,
} from './services/telegram';

type AppRole = 'hub' | 'player_mode' | 'player_pregens' | 'player' | 'dm';

const TELEGRAM_MODE_STORAGE_KEY = 'ose_connection_mode_v1';
const TELEGRAM_MANUAL_USER_KEY = 'ose_tg_manual_username_v1';

const PLAYER_STORAGE_KEY = 'ose_player_char_v2';
const PLAYER_STORAGE_KEY_2026 = 'ose_player_char_2026_v1';

export default function App() {
  const [role, setRole] = useState<AppRole>(() => {
    if (typeof window === 'undefined') return 'hub';
    const params = new URLSearchParams(window.location.search);
    const r = params.get('role');
    if (r === 'player' || r === 'dm') return r;
    return 'hub';
  });

  const [edition, setEdition] = useState<RuleEdition>(() => {
    if (typeof window === 'undefined') return 'basic';
    const params = new URLSearchParams(window.location.search);
    const edParam = params.get('ed');
    if (edParam === 'basic' || edParam === '2026') return edParam;
    const saved = localStorage.getItem('ose_rule_edition');
    return saved === '2026' ? '2026' : 'basic';
  });

  useThemePrefs();

  const [devMode, setDevMode] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    return localStorage.getItem('ose_dev_mode') === '1';
  });
  const [devToast, setDevToast] = useState<string | null>(null);
  const [playerLoadKey, setPlayerLoadKey] = useState<number>(0);
  const [inspectedPregen, setInspectedPregen] = useState<PregenCharacterEntry | null>(null);
  const [takenPregenIds, setTakenPregenIds] = useState<string[]>([]);
  const [pregenConflictBanner, setPregenConflictBanner] = useState<string | null>(null);
  const [pendingReconnectRoom, setPendingReconnectRoom] = useState<string | null>(null);
  const tapTimesRef = useRef<number[]>([]);

  const toggleDevMode = () => {
    setDevMode((prev) => {
      const next = !prev;
      if (typeof window !== 'undefined') {
        localStorage.setItem('ose_dev_mode', next ? '1' : '0');
      }
      setDevToast(next ? 'Modo Dev activado' : 'Modo Dev desactivado');
      window.setTimeout(() => setDevToast(null), 2200);
      return next;
    });
  };

  const handleTitleSecretTap = () => {
    const now = Date.now();
    tapTimesRef.current = [...tapTimesRef.current.filter((t) => now - t < 3000), now];
    if (tapTimesRef.current.length >= 7) {
      tapTimesRef.current = [];
      toggleDevMode();
    }
  };

  const initialStartTarget = useMemo(() => {
    const bootId = readInitialTelegramIdentity();
    return parseTelegramStartParam(bootId.startParam);
  }, []);

  const [telegramIdentity, setTelegramIdentity] = useState<TelegramIdentity>(() => {
    const boot = readInitialTelegramIdentity();
    if (boot.inTelegram) return boot;
    if (typeof window !== 'undefined') {
      const savedAlias = normalizeTelegramUsername(localStorage.getItem(TELEGRAM_MANUAL_USER_KEY));
      if (savedAlias) {
        return { ...boot, username: savedAlias };
      }
    }
    return boot;
  });

  const [telegramConfig, setTelegramConfig] = useState<TelegramConfig>({
    botConfigured: false,
    botUsername: null,
    appShortName: null,
    appUrl: null,
  });

  const [connectionMode, setConnectionMode] = useState<ConnectionMode>(() => {
    if (typeof window === 'undefined') return 'room';
    const boot = readInitialTelegramIdentity();
    const target = parseTelegramStartParam(boot.startParam);
    if (boot.inTelegram || target.isTelegramMode) return 'telegram';
    return localStorage.getItem(TELEGRAM_MODE_STORAGE_KEY) === 'telegram' ? 'telegram' : 'room';
  });

  const [pendingTelegramDm, setPendingTelegramDm] = useState<string>(() => initialStartTarget.dmUsername || '');

  const [initialRoom] = useState<string>(() => {
    if (typeof window === 'undefined') return 'MESA-OSE-01';
    const params = new URLSearchParams(window.location.search);
    if (initialStartTarget.dmUsername) {
      return buildTelegramRoomCode(initialStartTarget.dmUsername);
    }
    return params.get('room') || 'MESA-OSE-01';
  });

  const handleSetConnectionMode = (nextMode: ConnectionMode) => {
    setConnectionMode(nextMode);
    if (typeof window !== 'undefined') {
      localStorage.setItem(TELEGRAM_MODE_STORAGE_KEY, nextMode);
      const url = new URL(window.location.href);
      if (nextMode === 'telegram') {
        url.searchParams.set('mode', 'telegram');
      } else {
        url.searchParams.delete('mode');
      }
      window.history.replaceState({}, '', url.toString());
    }
  };

  const handleUpdateManualTelegramUsername = (raw: string) => {
    const cleaned = sanitizeTelegramUsernameInput(raw);
    setTelegramIdentity((prev) => {
      if (prev.inTelegram && prev.verified && prev.username) return prev;
      return { ...prev, username: cleaned, isManualAlias: true };
    });
    if (typeof window !== 'undefined') {
      try {
        localStorage.setItem(TELEGRAM_MANUAL_USER_KEY, cleaned);
      } catch {
        // ignore storage errors
      }
    }
  };

  useEffect(() => {
    const tg = initTelegramWebApp();
    let cancelled = false;

    fetchTelegramConfig().then((cfg) => {
      if (!cancelled) setTelegramConfig(cfg);
    });

    const boot = readInitialTelegramIdentity();
    if (boot.inTelegram && boot.initData) {
      verifyTelegramInitDataRemote(boot.initData).then((res) => {
        if (cancelled) return;
        if (res.verified && res.user) {
          setTelegramIdentity({
            inTelegram: true,
            verified: true,
            id: res.user.id,
            username: res.user.username || boot.username,
            firstName: res.user.firstName,
            lastName: res.user.lastName,
            photoUrl: res.user.photoUrl,
            initData: boot.initData,
            startParam: res.startParam || boot.startParam,
            isManualAlias: false,
          });
          const parsed = parseTelegramStartParam(res.startParam || boot.startParam);
          if (parsed.dmUsername) {
            setPendingTelegramDm(parsed.dmUsername);
            setConnectionMode('telegram');
          }
          if (parsed.edition) {
            setEdition(parsed.edition);
          }
        }
      });
    }

    if (initialStartTarget.edition) {
      setEdition(initialStartTarget.edition);
    }
    if (initialStartTarget.dmUsername && initialStartTarget.role === 'player' && !pendingReconnectRoom) {
      setPendingReconnectRoom(buildTelegramRoomCode(initialStartTarget.dmUsername));
    }

    return () => {
      cancelled = true;
      void tg;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleSetEdition = (nextEd: RuleEdition) => {
    setEdition(nextEd);
    if (typeof window !== 'undefined') {
      localStorage.setItem('ose_rule_edition', nextEd);
      const url = new URL(window.location.href);
      url.searchParams.set('ed', nextEd);
      window.history.replaceState({}, '', url.toString());
    }
  };

  const savedCharSummary = useMemo(() => {
    if (typeof window === 'undefined') return null;
    try {
      const key = edition === '2026' ? PLAYER_STORAGE_KEY_2026 : PLAYER_STORAGE_KEY;
      const raw = localStorage.getItem(key);
      if (!raw) return null;
      const parsed = JSON.parse(raw) as CharacterState;
      if (!parsed || (!parsed.wizardCompleted && !parsed.name)) return null;
      return {
        name: parsed.name || 'Sin nombre',
        charClass: parsed.charClass || 'guerrero',
        level: parsed.level || 1,
        hp: parsed.hp ?? 0,
        maxHp: parsed.maxHp ?? 0,
      };
    } catch {
      return null;
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [edition, role, playerLoadKey]);

  const pregenGroups = useMemo(() => getPregenGroups(edition), [edition]);

  useEffect(() => {
    document.body.classList.remove('player-mode', 'dm-mode', 'edition-2026', 'edition-basic');
    document.body.classList.add(edition === '2026' ? 'edition-2026' : 'edition-basic');
    const edLabel = edition === '2026' ? 'OSE 2026' : 'OSE Basic';
    if (role === 'player') {
      document.body.classList.add('player-mode');
      document.title = `Hoja de Personaje ${edLabel}`;
    } else if (role === 'dm') {
      document.body.classList.add('dm-mode');
      document.title = `${edLabel} — Consola del Árbitro`;
    } else {
      document.title = `Old-School Essentials (${edLabel}) — Mesa Virtual P2P`;
    }
  }, [role, edition]);

  const selectRole = (next: AppRole) => {
    setInspectedPregen(null);
    if (next === 'hub' || next === 'player_mode') {
      setPregenConflictBanner(null);
      setTakenPregenIds([]);
      setPendingReconnectRoom(null);
    }
    setRole(next);
    if (typeof window !== 'undefined') {
      const url = new URL(window.location.href);
      if (next === 'hub' || next === 'player_mode' || next === 'player_pregens') {
        url.searchParams.delete('role');
      } else {
        url.searchParams.set('role', next);
      }
      url.searchParams.set('ed', edition);
      window.history.replaceState({}, '', url.toString());
    }
  };

  const handleConfirmPregen = (entry: PregenCharacterEntry) => {
    if (takenPregenIds.includes(entry.id)) return;
    const key = edition === '2026' ? PLAYER_STORAGE_KEY_2026 : PLAYER_STORAGE_KEY;
    const built = entry.buildCharacter(edition);
    try {
      localStorage.setItem(key, JSON.stringify(built));
    } catch {
      // ignore storage errors
    }
    setPregenConflictBanner(null);
    setInspectedPregen(null);
    setPlayerLoadKey((k) => k + 1);
    selectRole('player');
  };

  const handleStartGuided = () => {
    const key = edition === '2026' ? PLAYER_STORAGE_KEY_2026 : PLAYER_STORAGE_KEY;
    const fresh: CharacterState = {
      ...createDefaultCharacter(edition),
      wizardCompleted: false,
      statsLocked: false,
    };
    try {
      localStorage.setItem(key, JSON.stringify(fresh));
    } catch {
      // ignore storage errors
    }
    setPlayerLoadKey((k) => k + 1);
    selectRole('player');
  };

  const handleStartDirect = () => {
    const key = edition === '2026' ? PLAYER_STORAGE_KEY_2026 : PLAYER_STORAGE_KEY;
    try {
      const raw = localStorage.getItem(key);
      if (raw) {
        const parsed = JSON.parse(raw) as CharacterState;
        if (parsed && (parsed.wizardCompleted || parsed.name)) {
          const hydrated = hydratePregenCharacter({ ...parsed, wizardCompleted: true });
          localStorage.setItem(key, JSON.stringify(hydrated));
          setPlayerLoadKey((k) => k + 1);
          selectRole('player');
          return;
        }
      }
      const directChar: CharacterState = {
        ...createDefaultCharacter(edition),
        wizardCompleted: true,
        statsLocked: false,
      };
      localStorage.setItem(key, JSON.stringify(directChar));
    } catch {
      // ignore storage errors
    }
    setPlayerLoadKey((k) => k + 1);
    selectRole('player');
  };

  useEffect(() => {
    const backBtn = typeof window !== 'undefined' ? window.Telegram?.WebApp?.BackButton : undefined;
    if (!backBtn || !telegramIdentity.inTelegram) return;
    if (role === 'player_mode' || role === 'player_pregens') {
      const handler = () => selectRole(role === 'player_pregens' ? 'player_mode' : 'hub');
      try {
        backBtn.show();
        backBtn.onClick(handler);
      } catch {
        // ignore
      }
      return () => {
        try {
          backBtn.offClick(handler);
          backBtn.hide();
        } catch {
          // ignore
        }
      };
    }
    try {
      backBtn.hide();
    } catch {
      // ignore
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [role, telegramIdentity.inTelegram]);

  if (role === 'player') {
    return (
      <PlayerView
        key={`pv_${edition}_${playerLoadKey}`}
        initialRoom={initialRoom}
        edition={edition}
        devMode={devMode}
        connectionMode={connectionMode}
        onChangeConnectionMode={handleSetConnectionMode}
        telegramIdentity={telegramIdentity}
        telegramConfig={telegramConfig}
        initialTelegramDm={pendingTelegramDm}
        onUpdateManualTelegramUsername={handleUpdateManualTelegramUsername}
        autoConnectRoom={pendingReconnectRoom}
        onAutoConnectConsumed={() => setPendingReconnectRoom(null)}
        onToggleDevMode={toggleDevMode}
        onChangeEdition={handleSetEdition}
        onOpenPregenSelector={(takenIds, activeRoom) => {
          setTakenPregenIds(Array.isArray(takenIds) ? takenIds : []);
          setPregenConflictBanner(null);
          setPendingReconnectRoom(activeRoom || null);
          selectRole('player_pregens');
        }}
        onPregenTakenConflict={(info) => {
          const merged = Array.from(
            new Set([...(info.takenPregenIds || []), ...(info.pregenId ? [info.pregenId] : [])].filter(Boolean))
          );
          setTakenPregenIds(merged);
          setPendingReconnectRoom(info.roomCode || initialRoom);
          setPregenConflictBanner(
            `Otro jugador ya ha sincronizado con ${info.charName} en la sala ${info.roomCode}. Ese personaje no puede repetirse: elige otro disponible y se reconectará automáticamente.`
          );
          selectRole('player_pregens');
        }}
        onExitToHub={() => selectRole('hub')}
      />
    );
  }

  if (role === 'dm') {
    return (
      <DMView
        initialRoom={initialRoom}
        edition={edition}
        devMode={devMode}
        connectionMode={connectionMode}
        onChangeConnectionMode={handleSetConnectionMode}
        telegramIdentity={telegramIdentity}
        telegramConfig={telegramConfig}
        onUpdateManualTelegramUsername={handleUpdateManualTelegramUsername}
        onToggleDevMode={toggleDevMode}
        onChangeEdition={handleSetEdition}
        onExitToHub={() => selectRole('hub')}
      />
    );
  }

  if (role === 'player_mode') {
    return (
      <div className="hub-wrapper">
        <div className={`hub-container ${edition === '2026' ? 'ose-book-page' : ''}`} style={{ maxWidth: '520px' }}>
          {edition === '2026' && <div className="ose-edge-tab" aria-hidden="true" />}
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px', gap: '8px' }}>
            <button
              type="button"
              className="btn-action clickable"
              style={{ padding: '5px 10px', fontSize: '0.8rem' }}
              onClick={() => selectRole('hub')}
            >
              ← Volver
            </button>
            <div style={{ fontFamily: 'var(--font-heading)', fontSize: '0.78rem', letterSpacing: '0.06em', color: '#555' }}>
              {edition === '2026' ? 'OSE 2026' : 'OSE BASIC'}
              {devMode ? ' · MODO DEV' : ''}
            </div>
          </div>

          <div className="title-logo" style={{ fontSize: '1.5rem', marginBottom: '4px' }}>
            MODO DE JUGADOR
          </div>
          <p className="prompt-text" style={{ marginTop: '4px', marginBottom: '16px' }}>
            Elige cómo quieres abrir tu hoja de personaje:
          </p>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
            {edition === '2026' && (
              <button
                type="button"
                className="role-card"
                style={{ textAlign: 'left', padding: '14px 16px', cursor: 'pointer', width: '100%' }}
                onClick={() => selectRole('player_pregens')}
              >
                <div className="role-info">
                  <h2 style={{ fontSize: '1.1rem', marginBottom: '3px' }}>PREGENERADO</h2>
                  <p style={{ fontSize: '0.82rem', margin: 0 }}>
                    Explora los retratos de los personajes listos para jugar, consulta sus estadísticas y elige uno.
                  </p>
                </div>
              </button>
            )}

            <button
              type="button"
              className="role-card"
              style={{ textAlign: 'left', padding: '14px 16px', cursor: 'pointer', width: '100%' }}
              onClick={handleStartGuided}
            >
              <div className="role-info">
                <h2 style={{ fontSize: '1.1rem', marginBottom: '3px' }}>MODO GUIADO</h2>
                <p style={{ fontSize: '0.82rem', margin: 0 }}>
                  Asistente paso a paso para crear un personaje nuevo desde cero.
                </p>
              </div>
            </button>

            <button
              type="button"
              className="role-card"
              style={{ textAlign: 'left', padding: '14px 16px', cursor: 'pointer', width: '100%' }}
              onClick={handleStartDirect}
            >
              <div className="role-info">
                <h2 style={{ fontSize: '1.1rem', marginBottom: '3px' }}>MODO DIRECTO</h2>
                <p style={{ fontSize: '0.82rem', margin: 0 }}>
                  {savedCharSummary
                    ? `Abrir directamente tu ficha guardada (${savedCharSummary.name} · ${savedCharSummary.charClass.toUpperCase()} Nv.${savedCharSummary.level}).`
                    : 'Ir directamente a la hoja editable sin asistente guiado.'}
                </p>
              </div>
            </button>
          </div>

          {devMode && (
            <div style={{ marginTop: '14px', fontSize: '0.74rem', color: '#1b5e20', fontWeight: 'bold' }}>
              Modo Dev activo: al entrar a la ficha se simulará un combate con aliados, enemigos y Árbitro bot.
            </div>
          )}

          {edition === '2026' && (
            <div className="ose-page-footer" aria-hidden="true">
              <span>OLD-SCHOOL ESSENTIALS · REGLAMENTO 2026</span>
              <span className="ose-page-num-badge">00</span>
            </div>
          )}
        </div>
      </div>
    );
  }

  if (role === 'player_pregens' && edition === '2026') {
    return (
      <div className="hub-wrapper">
        <div className={`hub-container ${edition === '2026' ? 'ose-book-page' : ''}`} style={{ maxWidth: '760px' }}>
          {edition === '2026' && <div className="ose-edge-tab" aria-hidden="true" />}
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px', gap: '8px' }}>
            <button
              type="button"
              className="btn-action clickable"
              style={{ padding: '5px 10px', fontSize: '0.8rem' }}
              onClick={() => selectRole('player_mode')}
            >
              ← Volver
            </button>
            <div style={{ fontFamily: 'var(--font-heading)', fontSize: '0.78rem', letterSpacing: '0.06em', color: '#555' }}>
              {edition === '2026' ? 'OSE 2026' : 'OSE BASIC'}
              {devMode ? ' · MODO DEV' : ''}
            </div>
          </div>

          <div className="title-logo" style={{ fontSize: '1.5rem', marginBottom: '2px' }}>
            PERSONAJES PREGENERADOS
          </div>
          <p className="prompt-text" style={{ marginTop: '4px', marginBottom: '14px' }}>
            Toca un retrato para ver su ficha completa y decidir si quieres jugarlo.
          </p>

          {pregenConflictBanner && (
            <div
              role="alert"
              style={{
                background: '#fff3cd',
                border: '2px solid #b45309',
                color: '#78350f',
                padding: '10px 12px',
                marginBottom: '12px',
                textAlign: 'left',
                fontSize: '0.85rem',
                lineHeight: 1.35,
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'flex-start',
                gap: '10px',
              }}
            >
              <div>
                <strong style={{ display: 'block', fontFamily: 'var(--font-heading)', fontSize: '0.86rem', color: '#92400e', marginBottom: '2px' }}>
                  PERSONAJE YA ELEGIDO EN LA PARTIDA
                </strong>
                {pregenConflictBanner}
              </div>
              <button
                type="button"
                aria-label="Cerrar aviso"
                onClick={() => setPregenConflictBanner(null)}
                style={{
                  background: '#92400e',
                  color: '#fff',
                  border: 'none',
                  padding: '2px 7px',
                  fontWeight: 'bold',
                  cursor: 'pointer',
                  flexShrink: 0,
                }}
              >
                ✕
              </button>
            </div>
          )}

          {pregenGroups.map((group) => (
            <div key={group.source} style={{ marginTop: '8px', textAlign: 'left' }}>
              <div
                style={{
                  fontFamily: 'var(--font-heading)',
                  fontSize: '0.82rem',
                  letterSpacing: '0.06em',
                  textTransform: 'uppercase',
                  background: '#111',
                  color: '#fff',
                  padding: '5px 10px',
                  marginBottom: '10px',
                }}
              >
                {group.source}
              </div>
              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(auto-fill, minmax(145px, 1fr))',
                  gap: '10px',
                }}
              >
                {group.items.map((p) => {
                  const isTaken = takenPregenIds.includes(p.id);
                  return (
                    <button
                      key={p.id}
                      type="button"
                      disabled={isTaken}
                      aria-disabled={isTaken}
                      className={isTaken ? undefined : 'clickable'}
                      onClick={() => {
                        if (!isTaken) setInspectedPregen(p);
                      }}
                      title={isTaken ? `${p.name} ya ha sido elegido por otro jugador` : `Ver ficha de ${p.name}`}
                      style={{
                        position: 'relative',
                        display: 'flex',
                        flexDirection: 'column',
                        alignItems: 'center',
                        background: isTaken ? '#f3f4f6' : '#fff',
                        border: isTaken ? '2px dashed #777' : '2px solid #111',
                        padding: '8px 8px 10px',
                        cursor: isTaken ? 'not-allowed' : 'pointer',
                        textAlign: 'center',
                        gap: '6px',
                        opacity: isTaken ? 0.42 : 1,
                        filter: isTaken ? 'grayscale(100%)' : 'none',
                        transition: 'transform 0.12s ease, box-shadow 0.12s ease, opacity 0.15s ease',
                      }}
                    >
                      <div
                        style={{
                          position: 'relative',
                          width: '100%',
                          aspectRatio: '1 / 1',
                          background: '#fff',
                          border: '1px solid #ccc',
                          overflow: 'hidden',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                        }}
                      >
                        <img
                          src={p.portraitUrl}
                          alt={`${p.name} — ${p.classLabel}`}
                          style={{ width: '100%', height: '100%', objectFit: 'contain' }}
                        />
                        {isTaken && (
                          <div
                            style={{
                              position: 'absolute',
                              inset: 0,
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                              background: 'rgba(255,255,255,0.45)',
                            }}
                          >
                            <span
                              style={{
                                background: '#7f1d1d',
                                color: '#fff',
                                fontFamily: 'var(--font-display)',
                                fontSize: '0.72rem',
                                letterSpacing: '0.07em',
                                padding: '3px 7px',
                                border: '1.5px solid #000',
                                transform: 'rotate(-8deg)',
                              }}
                            >
                              YA ELEGIDO
                            </span>
                          </div>
                        )}
                      </div>
                      <div style={{ fontFamily: 'var(--font-display)', fontSize: '1.1rem', color: '#000', lineHeight: 1.05, letterSpacing: '0.03em' }}>
                        {p.name.toUpperCase()}
                      </div>
                      <div
                        style={{
                          width: '100%',
                          background: isTaken ? '#555' : '#000',
                          color: '#fff',
                          fontFamily: 'var(--font-display)',
                          fontSize: '0.72rem',
                          letterSpacing: '0.06em',
                          textTransform: 'uppercase',
                          padding: '2px 4px',
                        }}
                      >
                        {isTaken ? `${p.classLabel} · EN USO` : p.classLabel}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          ))}

          {inspectedPregen && (() => {
            const pChar = inspectedPregen.buildCharacter(edition);
            const abilRows: { key: keyof typeof inspectedPregen.stats.abilities; label: string; note: (m: number) => string }[] = [
              { key: 'fue', label: 'Fuerza', note: (m) => (m === 0 ? 'Sin bonif. ni penaliz.' : `${m > 0 ? '+' : ''}${m} ataque y daño cuerpo a cuerpo`) },
              { key: 'int', label: 'Inteligencia', note: (m) => (m <= 0 ? 'Sin bonif. ni penaliz.' : `+${m} idioma${m > 1 ? 's' : ''} adicional${m > 1 ? 'es' : ''}`) },
              { key: 'sab', label: 'Sabiduría', note: (m) => (m === 0 ? 'Sin bonif. ni penaliz.' : `${m > 0 ? '+' : ''}${m} salvación contra magia`) },
              { key: 'des', label: 'Destreza', note: (m) => (m === 0 ? 'Sin bonif. ni penaliz.' : `${m > 0 ? '+' : ''}${m} ataque a distancia y CA`) },
              { key: 'con', label: 'Constitución', note: (m) => (m === 0 ? 'Sin bonif. ni penaliz.' : `${m > 0 ? '+' : ''}${m} tiradas de PG`) },
              { key: 'car', label: 'Carisma', note: (m) => (m === 0 ? 'Sin bonif. ni penaliz.' : `${m > 0 ? '+' : ''}${m} tiradas de reacción`) },
            ];
            const traitLines = (pChar.notes || '')
              .split('\n')
              .map((l) => l.trim())
              .filter((l) => l && !l.startsWith('RASGOS'))
              .map((l) => l.replace(/^[•\-]\s*/, ''));
            const gearArmor = pChar.equipment.filter((e) => /cota|armadura|escudo|espada|maza|lanza|hacha|arco|daga|garrote|báculo|bastón/i.test(e.name));
            const gearMisc = pChar.equipment.filter((e) => !gearArmor.includes(e));
            const skillPairs = inspectedPregen.stats.skills.split('·').map((s) => s.trim()).filter(Boolean).map((seg) => {
              const m = seg.match(/^(.*?)\s+(\d+-en-\d+|\d+%(?:\/\d+%)?|[\d’']+)$/i);
              return m ? { label: m[1].trim(), val: m[2].trim() } : { label: seg, val: '' };
            });

            const pdfBar = (label: string, value: string | number, sub?: string) => (
              <div key={label} style={{ marginBottom: sub ? '2px' : 0 }}>
                <div style={{ display: 'flex', alignItems: 'stretch', minHeight: '26px', border: '1.5px solid #000' }}>
                  <div
                    style={{
                      flex: 1,
                      background: '#000',
                      color: '#fff',
                      fontFamily: 'var(--font-heading)',
                      fontWeight: 700,
                      fontSize: '0.8rem',
                      lineHeight: 1.05,
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'flex-end',
                      textAlign: 'right',
                      padding: '2px 6px',
                      letterSpacing: '0.02em',
                    }}
                  >
                    {label}
                  </div>
                  <div
                    style={{
                      minWidth: value.toString().length > 5 ? '52px' : '36px',
                      background: '#fff',
                      color: '#000',
                      fontFamily: 'var(--font-body)',
                      fontWeight: 700,
                      fontSize: '0.9rem',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      padding: '0 4px',
                      borderLeft: '1.5px solid #000',
                      whiteSpace: 'nowrap',
                    }}
                  >
                    {value}
                  </div>
                </div>
                {sub && (
                  <div style={{ fontFamily: 'var(--font-body)', fontStyle: 'italic', fontSize: '0.67rem', color: '#111', textAlign: 'center', marginTop: '1px', lineHeight: 1.1 }}>
                    {sub}
                  </div>
                )}
              </div>
            );

            return (
              <div
                className="modal-overlay"
                style={{ zIndex: 100080, padding: '10px', background: 'rgba(0,0,0,0.72)' }}
                onClick={(e) => {
                  if (e.target === e.currentTarget) setInspectedPregen(null);
                }}
              >
                <div className="pregen-pdf-sheet">
                  {/* Close X button matching clean PDF corner */}
                  <button
                    type="button"
                    aria-label="Cerrar ficha"
                    onClick={() => setInspectedPregen(null)}
                    style={{
                      position: 'sticky',
                      top: '6px',
                      float: 'right',
                      margin: '6px 6px 0 0',
                      zIndex: 5,
                      width: '30px',
                      height: '30px',
                      background: '#000',
                      color: '#fff',
                      border: '1px solid #000',
                      fontSize: '0.95rem',
                      fontWeight: 'bold',
                      cursor: 'pointer',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                    }}
                  >
                    ✕
                  </button>

                  <div className="pregen-pdf-spread">
                    {/* PDF PAGE 1 (Left Page on Desktop/Landscape) */}
                    <div className="pregen-pdf-page">
                      <div className="pregen-pdf-hero-wrap">
                        <div className="pregen-pdf-hero-img">
                          <img
                            src={inspectedPregen.fullPortraitUrl || inspectedPregen.portraitUrl}
                            alt={inspectedPregen.name}
                          />
                        </div>
                        <h2
                          style={{
                            fontFamily: 'var(--font-display)',
                            fontSize: '1.85rem',
                            lineHeight: 0.98,
                            color: '#000',
                            background: 'transparent',
                            border: 'none',
                            padding: 0,
                            margin: '0 0 8px 0',
                            letterSpacing: '0.02em',
                            textTransform: 'uppercase',
                          }}
                        >
                          {inspectedPregen.name}—{inspectedPregen.classLabel}
                        </h2>
                        <div style={{ fontWeight: 700, fontSize: '0.94rem', lineHeight: 1.24, color: '#000', marginBottom: '6px' }}>
                          {inspectedPregen.tagline}
                        </div>
                        <p style={{ fontSize: '0.84rem', lineHeight: 1.38, color: '#111', margin: 0 }}>
                          {pChar.background || inspectedPregen.background}
                        </p>
                      </div>

                      <div className="pregen-pdf-boxes">
                        <div style={{ display: 'flex', flexDirection: 'column' }}>
                          <div
                            style={{
                              fontFamily: 'var(--font-display)',
                              fontSize: '1.1rem',
                              letterSpacing: '0.03em',
                              textTransform: 'uppercase',
                              marginBottom: '2px',
                              color: '#000',
                            }}
                          >
                            Rasgos de Clase
                          </div>
                          <div style={{ border: '1.5px solid #000', padding: '8px 9px', flex: 1, fontSize: '0.8rem', lineHeight: 1.34, color: '#000' }}>
                            {traitLines.map((line, i) => (
                              <div key={i} style={{ marginBottom: '4px' }}>
                                {line}
                              </div>
                            ))}
                            {inspectedPregen.stats.spells && (
                              <div style={{ borderTop: '1px solid #000', marginTop: '6px', paddingTop: '5px' }}>
                                <strong>Magia / Especial:</strong> {inspectedPregen.stats.spells}
                              </div>
                            )}
                            <div style={{ borderTop: '1px solid #000', marginTop: '6px', paddingTop: '5px' }}>
                              <strong>Idiomas:</strong> {inspectedPregen.stats.languages}
                            </div>
                          </div>
                        </div>

                        <div style={{ display: 'flex', flexDirection: 'column' }}>
                          <div
                            style={{
                              fontFamily: 'var(--font-display)',
                              fontSize: '1.1rem',
                              letterSpacing: '0.03em',
                              textTransform: 'uppercase',
                              marginBottom: '2px',
                              color: '#000',
                            }}
                          >
                            Equipo
                          </div>
                          <div style={{ border: '1.5px solid #000', padding: '8px 9px', flex: 1, fontSize: '0.8rem', lineHeight: 1.34, color: '#000' }}>
                            {gearArmor.map((item) => (
                              <div key={item.id} style={{ marginBottom: '3px' }}>
                                <strong>{item.name}</strong>
                                {item.notes ? `: ${item.notes}` : ''}
                              </div>
                            ))}
                            {gearMisc.length > 0 && (
                              <div style={{ borderTop: '1px solid #000', marginTop: '6px', paddingTop: '5px' }}>
                                {gearMisc.map((item) => (
                                  <div key={item.id} style={{ marginBottom: '2px' }}>
                                    <strong>{item.name}</strong>
                                    {item.notes ? `: ${item.notes}` : ''}
                                  </div>
                                ))}
                              </div>
                            )}
                            <div style={{ borderTop: '1px solid #000', marginTop: '6px', paddingTop: '5px' }}>
                              <strong>Bolsa:</strong> {pChar.coins.mo} mo
                            </div>
                          </div>
                        </div>
                      </div>
                    </div>

                    {/* PDF PAGE 2 (Right Page on Desktop/Landscape) */}
                    <div className="pregen-pdf-page pregen-pdf-page-right">
                      {/* COMBATE */}
                      <div>
                        <div style={{ display: 'flex', alignItems: 'baseline', gap: '8px', marginBottom: '4px', flexWrap: 'wrap' }}>
                          <span style={{ fontFamily: 'var(--font-display)', fontSize: '1.1rem', textTransform: 'uppercase' }}>Combate</span>
                          <span style={{ fontStyle: 'italic', fontSize: '0.7rem', color: '#222' }}>
                            0 PG = muerte · CA objetivo para impactar
                          </span>
                        </div>
                        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px' }}>
                          <div style={{ display: 'flex', border: '1.5px solid #000', height: '38px' }}>
                            <div style={{ background: '#000', color: '#fff', fontFamily: 'var(--font-display)', fontSize: '0.96rem', padding: '0 9px', display: 'flex', alignItems: 'center' }}>
                              PG
                            </div>
                            <div style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '0 8px', fontSize: '1.08rem', fontWeight: 700 }}>
                              <span>{inspectedPregen.stats.hp}</span>
                              <span style={{ fontStyle: 'italic', fontWeight: 400, fontSize: '0.68rem', color: '#444' }}>Puntos de Golpe</span>
                            </div>
                          </div>
                          <div style={{ display: 'flex', border: '1.5px solid #000', height: '38px' }}>
                            <div style={{ background: '#000', color: '#fff', fontFamily: 'var(--font-display)', fontSize: '0.96rem', padding: '0 9px', display: 'flex', alignItems: 'center' }}>
                              CA
                            </div>
                            <div style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '0 8px', fontSize: '1.08rem', fontWeight: 700 }}>
                              <span>{inspectedPregen.stats.acAsc} <span style={{ fontSize: '0.78rem', fontWeight: 400 }}>[{inspectedPregen.stats.acDesc}]</span></span>
                              <span style={{ fontStyle: 'italic', fontWeight: 400, fontSize: '0.68rem', color: '#444' }}>Armadura</span>
                            </div>
                          </div>
                        </div>
                      </div>

                      {/* CARACTERÍSTICAS | SALVACIONES (50/50 on mobile, stacked 2-col on desktop PDF spread) */}
                      <div className="pregen-pdf-pair">
                        <div>
                          <div style={{ fontFamily: 'var(--font-display)', fontSize: '1.05rem', textTransform: 'uppercase', marginBottom: '4px' }}>
                            Características
                          </div>
                          <div className="pregen-pdf-inner-grid">
                            {abilRows.map((row) => {
                              const val = inspectedPregen.stats.abilities[row.key];
                              const mod = OSE.gM(val);
                              return pdfBar(row.label, val, row.note(mod));
                            })}
                          </div>
                        </div>

                        <div>
                          <div style={{ fontFamily: 'var(--font-display)', fontSize: '1.05rem', textTransform: 'uppercase', marginBottom: '4px' }}>
                            Salvaciones
                          </div>
                          <div className="pregen-pdf-inner-grid">
                            {pdfBar('Muerte / Veneno (M)', inspectedPregen.stats.saves.d)}
                            {pdfBar('Varitas Mágicas (V)', inspectedPregen.stats.saves.w)}
                            {pdfBar('Petrificación / Parálisis (P)', inspectedPregen.stats.saves.p)}
                            {pdfBar('Ataques de Aliento (A)', inspectedPregen.stats.saves.b)}
                            {pdfBar('Conjuros (H)', inspectedPregen.stats.saves.s)}
                          </div>
                        </div>
                      </div>

                      {/* HABILIDADES | MOVIMIENTO (50/50 on mobile, stacked 2-col on desktop PDF spread) */}
                      <div className="pregen-pdf-pair">
                        <div>
                          <div style={{ fontFamily: 'var(--font-display)', fontSize: '1.05rem', textTransform: 'uppercase', marginBottom: '4px' }}>
                            Habilidades
                          </div>
                          <div className="pregen-pdf-inner-grid">
                            {skillPairs.map((sk) => pdfBar(sk.label, sk.val || '—'))}
                          </div>
                        </div>

                        <div>
                          <div style={{ fontFamily: 'var(--font-display)', fontSize: '1.05rem', textTransform: 'uppercase', marginBottom: '4px' }}>
                            Movimiento
                          </div>
                          <div className="pregen-pdf-inner-grid">
                            {pdfBar('Mazmorra', `${inspectedPregen.stats.mvDungeon}’`, 'Pies / turno (10 min)')}
                            {pdfBar('Combate', `${inspectedPregen.stats.mvCombat}’`, 'Pies / asalto (10 seg)')}
                          </div>
                        </div>
                      </div>

                      {/* EXPERIENCIA (Full width) */}
                      <div>
                        <div style={{ fontFamily: 'var(--font-display)', fontSize: '1.05rem', textTransform: 'uppercase', marginBottom: '4px' }}>
                          Experiencia
                        </div>
                        <div className="pregen-pdf-xp-grid">
                          {pdfBar('Puntos de Experiencia', 0)}
                          {pdfBar('PX Siguiente Nivel', inspectedPregen.stats.xpNext.toLocaleString('es-ES'))}
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Confirmation strip matching stark OSE B&W style */}
                  <div
                    style={{
                      position: 'sticky',
                      bottom: 0,
                      background: '#fff',
                      borderTop: '2.5px solid #000',
                      padding: '12px 18px',
                      textAlign: 'center',
                    }}
                  >
                    <div
                      style={{
                        fontFamily: 'var(--font-display)',
                        fontSize: '1.08rem',
                        letterSpacing: '0.04em',
                        color: '#000',
                        marginBottom: '8px',
                        textTransform: 'uppercase',
                      }}
                    >
                      ¿QUIERES ELEGIR A {inspectedPregen.name.toUpperCase()}?
                    </div>
                    <div style={{ display: 'flex', gap: '10px', justifyContent: 'center' }}>
                      <button
                        type="button"
                        disabled={takenPregenIds.includes(inspectedPregen.id)}
                        className={takenPregenIds.includes(inspectedPregen.id) ? undefined : 'clickable'}
                        style={{
                          flex: 1,
                          background: takenPregenIds.includes(inspectedPregen.id) ? '#666' : '#000',
                          color: '#fff',
                          border: '2px solid #000',
                          fontFamily: 'var(--font-display)',
                          fontSize: '1rem',
                          letterSpacing: '0.06em',
                          padding: '9px 18px',
                          cursor: takenPregenIds.includes(inspectedPregen.id) ? 'not-allowed' : 'pointer',
                          opacity: takenPregenIds.includes(inspectedPregen.id) ? 0.55 : 1,
                        }}
                        onClick={() => handleConfirmPregen(inspectedPregen)}
                      >
                        {takenPregenIds.includes(inspectedPregen.id) ? 'YA ELEGIDO' : 'SÍ'}
                      </button>
                      <button
                        type="button"
                        className="clickable"
                        style={{
                          flex: 1,
                          background: '#fff',
                          color: '#000',
                          border: '2px solid #000',
                          fontFamily: 'var(--font-display)',
                          fontSize: '1rem',
                          letterSpacing: '0.06em',
                          padding: '9px 18px',
                          cursor: 'pointer',
                        }}
                        onClick={() => setInspectedPregen(null)}
                      >
                        NO
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            );
          })()}

          {edition === '2026' && (
            <div className="ose-page-footer" aria-hidden="true">
              <span>OLD-SCHOOL ESSENTIALS · REGLAMENTO 2026</span>
              <span className="ose-page-num-badge">00</span>
            </div>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="hub-wrapper">
      <div className={`hub-container ${edition === '2026' ? 'ose-book-page' : ''}`}>
        {edition === '2026' && <div className="ose-edge-tab" aria-hidden="true" />}
        <div
          className="title-logo"
          onClick={handleTitleSecretTap}
          style={{ userSelect: 'none' }}
        >
          OLD-SCHOOL ESSENTIALS
        </div>
        {devToast && (
          <div
            style={{
              background: '#111',
              color: '#00ff88',
              border: '1px solid #00ff88',
              fontFamily: 'var(--font-heading)',
              fontSize: '0.78rem',
              padding: '4px 10px',
              margin: '6px auto 0',
              display: 'inline-block',
              borderRadius: '3px',
            }}
          >
            {devToast}
          </div>
        )}
        <div className="subtitle-logo">
          {edition === '2026' ? 'EDICIÓN COMPLETA 2026 · MESA VIRTUAL P2P' : 'MESA VIRTUAL P2P'}
        </div>

        <div className="edition-switch-box">
          <div className="edition-switch-label">REGLAMENTO DE LA PARTIDA</div>
          <div className="edition-switch-track" role="radiogroup" aria-label="Seleccionar reglamento OSE">
            <button
              type="button"
              role="radio"
              aria-checked={edition === 'basic'}
              className={`edition-switch-btn ${edition === 'basic' ? 'active' : ''}`}
              onClick={() => handleSetEdition('basic')}
            >
              <span className="edition-btn-title">OSE BASIC</span>
              <span className="edition-btn-sub">Fantasía Clásica</span>
            </button>
            <button
              type="button"
              role="radio"
              aria-checked={edition === '2026'}
              className={`edition-switch-btn ${edition === '2026' ? 'active' : ''}`}
              onClick={() => handleSetEdition('2026')}
            >
              <span className="edition-btn-title">OSE 2026</span>
              <span className="edition-btn-sub">Edición Completa</span>
            </button>
          </div>
          <div className="edition-summary-note">
            {edition === 'basic'
              ? 'Reglas clásicas B/X: 7 clases tradicionales, conjuros de Clérigo/Mago, equipo y tesoros SRD originales.'
              : 'Reglamento 2026 integrado: 10 razas, 13+ clases (Druida, Ilusionista, Bárbaro, Paladín…), reglas opcionales 2026, equipo y tesoros ampliados.'}
          </div>
        </div>

        <p className="prompt-text">Selecciona tu rol en la sesión:</p>

        <div className="role-grid">
          <button type="button" className="role-card" onClick={() => selectRole('player_mode')}>
            <div className="role-icon">
              <svg viewBox="0 0 24 24">
                <polygon points="12 2 21 7 21 17 12 22 3 17 3 7" />
                <polygon points="12 6.5 18.5 15 5.5 15" />
                <line x1="12" y1="2" x2="12" y2="6.5" />
                <line x1="21" y1="7" x2="18.5" y2="15" />
                <line x1="21" y1="17" x2="18.5" y2="15" />
                <line x1="12" y1="22" x2="18.5" y2="15" />
                <line x1="12" y1="22" x2="5.5" y2="15" />
                <line x1="3" y1="17" x2="5.5" y2="15" />
                <line x1="3" y1="7" x2="5.5" y2="15" />
              </svg>
            </div>
            <div className="role-info">
              <h2>JUGADOR</h2>
              <p>Ficha de personaje, pregenerados, grimorio, inventario, dados y conexión a la mesa.</p>
            </div>
          </button>

          <button type="button" className="role-card" onClick={() => selectRole('dm')}>
            <div className="role-icon">
              <svg viewBox="0 0 24 24">
                <rect x="2" y="3" width="20" height="14" rx="2" />
                <line x1="8" y1="21" x2="16" y2="21" />
                <line x1="12" y1="17" x2="12" y2="21" />
                <path d="M7 8l3 3 2-2 2 2 3-3" />
              </svg>
            </div>
            <div className="role-info">
              <h2>ÁRBITRO (DM)</h2>
              <p>Consola de mando, bestiario, selector de módulos, reloj y control de combate.</p>
            </div>
          </button>
        </div>

        <div className="footer-note">
          Sistema P2P Directo sin servidores externos. Conexión segura mediante PeerJS.
        </div>

        {edition === '2026' && (
          <div className="ose-page-footer" aria-hidden="true">
            <span>OLD-SCHOOL ESSENTIALS · REGLAMENTO 2026</span>
            <span className="ose-page-num-badge">00</span>
          </div>
        )}
      </div>
    </div>
  );
}
