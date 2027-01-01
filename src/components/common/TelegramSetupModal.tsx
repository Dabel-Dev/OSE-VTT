import React, { useState } from 'react';
import { Check, Copy, Send, ShieldCheck, UserPlus, X } from 'lucide-react';
import type { RuleEdition } from '../../types/ose';
import {
  buildTelegramInviteLinks,
  formatTelegramHandle,
  hapticImpact,
  normalizeTelegramChatId,
  normalizeTelegramUsername,
  openTelegramUrl,
  sanitizeTelegramChatIdInput,
  sanitizeTelegramUsernameInput,
  type TelegramConfig,
  type TelegramIdentity,
} from '../../services/telegram';

interface TelegramSetupModalProps {
  open: boolean;
  onClose: () => void;
  config: TelegramConfig;
  identity: TelegramIdentity;
  edition: RuleEdition;
  mode?: 'guide' | 'dm_invites';
  dmUsername?: string;
  invitedUsernames?: string[];
  inviteOnly?: boolean;
  connectedUsernames?: string[];
  chatId?: string;
  onChangeChatId?: (next: string) => void;
  onSendTestNotify?: () => Promise<{ ok: boolean; error?: string }>;
  onAddInvite?: (username: string) => void;
  onRemoveInvite?: (username: string) => void;
  onToggleInviteOnly?: (next: boolean) => void;
}

export const TelegramSetupModal: React.FC<TelegramSetupModalProps> = ({
  open,
  onClose,
  config,
  identity,
  edition,
  mode = 'guide',
  dmUsername = '',
  invitedUsernames = [],
  inviteOnly = false,
  connectedUsernames = [],
  chatId = '',
  onChangeChatId,
  onSendTestNotify,
  onAddInvite,
  onRemoveInvite,
  onToggleInviteOnly,
}) => {
  const [inviteInput, setInviteInput] = useState('');
  const [inviteError, setInviteError] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [showGuideInDm, setShowGuideInDm] = useState(mode === 'guide');
  const [notifyStatus, setNotifyStatus] = useState<string | null>(null);
  const [notifySending, setNotifySending] = useState(false);

  if (!open) return null;

  const currentOrigin = typeof window !== 'undefined' ? window.location.origin : '';
  const appBaseUrl = config.appUrl || currentOrigin;
  const effectiveDm = normalizeTelegramUsername(dmUsername || identity.username);
  const links = buildTelegramInviteLinks({
    config,
    dmUsername: effectiveDm,
    edition,
  });

  const copyText = async (key: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      hapticImpact('light');
      window.setTimeout(() => setCopiedKey((k) => (k === key ? null : k)), 1800);
    } catch {
      setCopiedKey(null);
    }
  };

  const handleAddInvite = () => {
    const clean = normalizeTelegramUsername(inviteInput);
    if (!clean) {
      setInviteError('Introduce un @usuario válido (3-32 caracteres: letras, números o _).');
      return;
    }
    if (invitedUsernames.includes(clean)) {
      setInviteError(`@${clean} ya está en la lista de invitados.`);
      return;
    }
    setInviteError(null);
    setInviteInput('');
    onAddInvite?.(clean);
    hapticImpact('light');
  };

  const connectedSet = new Set(connectedUsernames.map((u) => normalizeTelegramUsername(u)).filter(Boolean));

  return (
    <div
      className="modal-overlay"
      style={{ zIndex: 100090, padding: '12px' }}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="modal-content" style={{ maxWidth: '470px', width: '100%' }}>
        <div className="modal-header">
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <Send size={16} color="#fff" />
            <h3 style={{ color: '#fff', margin: 0, fontSize: '0.98rem', letterSpacing: '0.04em' }}>
              {mode === 'dm_invites' ? 'INVITAR JUGADORES · TELEGRAM' : 'APP DE TELEGRAM (MINI APP)'}
            </h3>
          </div>
          <button type="button" className="btn-delete" onClick={onClose} aria-label="Cerrar">
            <X size={14} />
          </button>
        </div>

        <div className="modal-body" style={{ padding: '14px', gap: '12px', textAlign: 'left', maxHeight: '78vh', overflowY: 'auto' }}>
          {/* Estado de entorno Telegram */}
          <div
            style={{
              border: '1.5px solid #000',
              background: identity.inTelegram ? '#ecfdf5' : '#f4f4f5',
              padding: '8px 10px',
              display: 'flex',
              flexDirection: 'column',
              gap: '4px',
              fontSize: '0.78rem',
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
              <span style={{ fontFamily: 'var(--font-heading)', fontWeight: 700, textTransform: 'uppercase' }}>
                {identity.inTelegram ? 'ABIERTA DENTRO DE TELEGRAM' : 'MODO NAVEGADOR WEB'}
              </span>
              {identity.verified ? (
                <span
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '4px',
                    background: '#166534',
                    color: '#fff',
                    padding: '2px 6px',
                    fontSize: '0.68rem',
                    fontFamily: 'var(--font-heading)',
                  }}
                >
                  <ShieldCheck size={12} /> VERIFICADO
                </span>
              ) : (
                <span
                  style={{
                    background: '#3f3f46',
                    color: '#fff',
                    padding: '2px 6px',
                    fontSize: '0.68rem',
                    fontFamily: 'var(--font-heading)',
                  }}
                >
                  {config.botConfigured ? 'SERVIDOR LISTO' : 'SIN TOKEN DE BOT'}
                </span>
              )}
            </div>
            <div style={{ color: '#333', fontSize: '0.74rem' }}>
              {identity.username
                ? `Tu usuario activo: ${formatTelegramHandle(identity.username)}${identity.verified ? ' (firma verificada en servidor)' : ''}`
                : 'Añade tu @usuario para identificarte y conectar directamente.'}
            </div>
          </div>

          {mode === 'dm_invites' && effectiveDm && (
            <>
              {/* Enlace directo de invitación */}
              <div style={{ border: '1.5px solid #000', padding: '10px', background: '#fff' }}>
                <div style={{ fontFamily: 'var(--font-heading)', fontWeight: 700, fontSize: '0.8rem', marginBottom: '6px' }}>
                  ENLACE DIRECTO A LA MESA DE @{effectiveDm}
                </div>
                <div
                  style={{
                    fontFamily: 'monospace',
                    fontSize: '0.72rem',
                    background: '#f4f4f4',
                    border: '1px solid #999',
                    padding: '6px 8px',
                    wordBreak: 'break-all',
                    marginBottom: '8px',
                  }}
                >
                  {links.miniAppUrl || links.webUrl}
                </div>
                <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                  <button
                    type="button"
                    className="btn-action clickable"
                    style={{ flex: 1, justifyContent: 'center', display: 'inline-flex', alignItems: 'center', gap: '5px', padding: '7px 10px' }}
                    onClick={() => copyText('invite', links.miniAppUrl || links.webUrl)}
                  >
                    {copiedKey === 'invite' ? <Check size={14} /> : <Copy size={14} />}
                    {copiedKey === 'invite' ? 'COPIADO' : 'COPIAR ENLACE'}
                  </button>
                  <button
                    type="button"
                    className="btn-rest clickable"
                    style={{ flex: 1, justifyContent: 'center', display: 'inline-flex', alignItems: 'center', gap: '5px', padding: '7px 10px' }}
                    onClick={() => openTelegramUrl(links.shareUrl)}
                  >
                    <Send size={14} />
                    COMPARTIR EN TG
                  </button>
                </div>
                {!links.miniAppUrl && (
                  <div style={{ fontSize: '0.7rem', color: '#555', marginTop: '6px', fontStyle: 'italic' }}>
                    Cuando configures tu bot en @BotFather (variables TELEGRAM_BOT_USERNAME y opcionalmente TELEGRAM_APP_SHORT_NAME), este enlace abrirá directamente la Mini App dentro de Telegram.
                  </div>
                )}
              </div>

              {/* Lista de invitados por @usuario */}
              <div style={{ border: '1.5px solid #000', padding: '10px', background: '#fff' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px', marginBottom: '8px', flexWrap: 'wrap' }}>
                  <span style={{ fontFamily: 'var(--font-heading)', fontWeight: 700, fontSize: '0.8rem' }}>
                    JUGADORES INVITADOS ({invitedUsernames.length})
                  </span>
                  {onToggleInviteOnly && (
                    <label style={{ display: 'inline-flex', alignItems: 'center', gap: '5px', fontSize: '0.74rem', cursor: 'pointer', fontWeight: 700 }}>
                      <input
                        type="checkbox"
                        checked={inviteOnly}
                        onChange={(e) => onToggleInviteOnly(e.target.checked)}
                      />
                      Solo invitados
                    </label>
                  )}
                </div>

                {onAddInvite && (
                  <div style={{ display: 'flex', gap: '6px', marginBottom: '6px' }}>
                    <input
                      type="text"
                      className="dm-input"
                      placeholder="@usuario_jugador"
                      value={inviteInput}
                      onChange={(e) => {
                        setInviteInput(sanitizeTelegramUsernameInput(e.target.value));
                        if (inviteError) setInviteError(null);
                      }}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          handleAddInvite();
                        }
                      }}
                      style={{ flex: 1, textAlign: 'left', padding: '6px 8px' }}
                    />
                    <button
                      type="button"
                      className="btn-action clickable"
                      style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', padding: '6px 10px' }}
                      onClick={handleAddInvite}
                    >
                      <UserPlus size={14} /> Añadir
                    </button>
                  </div>
                )}

                {inviteError && (
                  <div style={{ color: '#b71c1c', fontSize: '0.72rem', marginBottom: '6px' }}>{inviteError}</div>
                )}

                {invitedUsernames.length === 0 ? (
                  <div style={{ fontSize: '0.74rem', color: '#666', fontStyle: 'italic', border: '1px dashed #ccc', padding: '8px', textAlign: 'center' }}>
                    Aún no has añadido usuarios. Cualquier jugador que conozca @{effectiveDm} podrá unirse{inviteOnly ? ' (desactiva "Solo invitados" o añade usuarios)' : ''}.
                  </div>
                ) : (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                    {invitedUsernames.map((u) => {
                      const online = connectedSet.has(u);
                      return (
                        <div
                          key={u}
                          style={{
                            display: 'flex',
                            justifyContent: 'space-between',
                            alignItems: 'center',
                            border: '1px solid #000',
                            padding: '5px 8px',
                            background: online ? '#ecfdf5' : '#fafafa',
                            fontSize: '0.78rem',
                          }}
                        >
                          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                            <strong style={{ fontFamily: 'var(--font-heading)', letterSpacing: '0.02em' }}>@{u}</strong>
                            <span
                              style={{
                                fontSize: '0.66rem',
                                fontFamily: 'var(--font-heading)',
                                padding: '1px 5px',
                                background: online ? '#166534' : '#71717a',
                                color: '#fff',
                              }}
                            >
                              {online ? 'CONECTADO' : 'EN ESPERA'}
                            </span>
                          </div>
                          {onRemoveInvite && (
                            <button
                              type="button"
                              aria-label={`Quitar a @${u}`}
                              onClick={() => onRemoveInvite(u)}
                              style={{
                                border: '1px solid #000',
                                background: '#fff',
                                color: '#000',
                                width: '22px',
                                height: '22px',
                                cursor: 'pointer',
                                fontSize: '0.75rem',
                                fontWeight: 700,
                              }}
                            >
                              ✕
                            </button>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {onChangeChatId && (
                <div style={{ border: '1.5px solid #000', padding: '10px', background: '#fff' }}>
                  <div style={{ fontFamily: 'var(--font-heading)', fontWeight: 700, fontSize: '0.8rem', marginBottom: '4px' }}>
                    AVISOS AL GRUPO DE TELEGRAM (OPCIONAL)
                  </div>
                  <div style={{ fontSize: '0.72rem', color: '#444', marginBottom: '6px' }}>
                    Pega el ID numérico del grupo (p. ej. <code>-1001234567890</code>) para publicar automáticamente acciones y tiradas usando tu bot.
                  </div>
                  <div style={{ display: 'flex', gap: '6px' }}>
                    <input
                      type="text"
                      className="dm-input"
                      placeholder="-1001234567890"
                      value={chatId}
                      onChange={(e) => {
                        onChangeChatId(sanitizeTelegramChatIdInput(e.target.value));
                        setNotifyStatus(null);
                      }}
                      style={{ flex: 1, textAlign: 'left', padding: '6px 8px' }}
                    />
                    {onSendTestNotify && (
                      <button
                        type="button"
                        className="btn-action clickable"
                        disabled={notifySending || !normalizeTelegramChatId(chatId)}
                        style={{ padding: '6px 10px', fontSize: '0.74rem' }}
                        onClick={async () => {
                          setNotifySending(true);
                          setNotifyStatus(null);
                          try {
                            const res = await onSendTestNotify();
                            setNotifyStatus(res.ok ? 'Mensaje enviado al grupo.' : res.error || 'No se pudo enviar.');
                          } finally {
                            setNotifySending(false);
                          }
                        }}
                      >
                        {notifySending ? 'Enviando...' : 'Probar'}
                      </button>
                    )}
                  </div>
                  {notifyStatus && (
                    <div style={{ fontSize: '0.72rem', marginTop: '5px', fontWeight: 700, color: notifyStatus.includes('enviado') ? '#166534' : '#b71c1c' }}>
                      {notifyStatus}
                    </div>
                  )}
                  {!config.botConfigured && (
                    <div style={{ fontSize: '0.68rem', color: '#666', marginTop: '5px', fontStyle: 'italic' }}>
                      Requiere configurar TELEGRAM_BOT_TOKEN en el servidor. El guardado asíncrono en la app funciona igual sin token.
                    </div>
                  )}
                </div>
              )}

              <button
                type="button"
                className="btn-action clickable"
                style={{ justifyContent: 'center', fontSize: '0.76rem', padding: '6px' }}
                onClick={() => setShowGuideInDm((v) => !v)}
              >
                {showGuideInDm ? 'Ocultar guía de @BotFather' : 'Ver guía para abrir como Mini App de Telegram'}
              </button>
            </>
          )}

          {(mode === 'guide' || showGuideInDm) && (
            <div style={{ border: '1.5px solid #000', padding: '10px', background: '#fafafa', fontSize: '0.78rem', lineHeight: 1.45 }}>
              <div style={{ fontFamily: 'var(--font-heading)', fontWeight: 700, fontSize: '0.82rem', marginBottom: '6px', textTransform: 'uppercase' }}>
                Cómo usarla como App dentro de Telegram
              </div>
              <ol style={{ margin: '0 0 8px 0', paddingLeft: '18px', display: 'flex', flexDirection: 'column', gap: '5px' }}>
                <li>Abre <strong>@BotFather</strong> en Telegram y crea un bot con <code>/newbot</code>.</li>
                <li>Ejecuta <code>/newapp</code> (o <code>/setmenubutton</code>), elige tu bot y pega esta URL:</li>
              </ol>
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '6px',
                  marginBottom: '8px',
                }}
              >
                <div
                  style={{
                    flex: 1,
                    fontFamily: 'monospace',
                    fontSize: '0.71rem',
                    background: '#fff',
                    border: '1px solid #000',
                    padding: '5px 7px',
                    wordBreak: 'break-all',
                  }}
                >
                  {appBaseUrl}
                </div>
                <button
                  type="button"
                  className="btn-action clickable"
                  style={{ padding: '5px 8px', flexShrink: 0 }}
                  onClick={() => copyText('url', appBaseUrl)}
                >
                  {copiedKey === 'url' ? <Check size={14} /> : <Copy size={14} />}
                </button>
              </div>
              <div style={{ fontSize: '0.74rem', color: '#333' }}>
                <strong>Opcional (verificación segura y enlaces t.me/):</strong> configura estas variables de entorno en el servidor (nunca en el navegador):
                <div style={{ fontFamily: 'monospace', fontSize: '0.7rem', background: '#fff', border: '1px solid #bbb', padding: '6px', marginTop: '4px' }}>
                  TELEGRAM_BOT_TOKEN=tu_token_del_bot<br />
                  TELEGRAM_BOT_USERNAME=tu_bot_sin_arroba<br />
                  TELEGRAM_APP_SHORT_NAME=ose_mesa
                </div>
              </div>
              <div style={{ fontSize: '0.72rem', color: '#555', marginTop: '6px', fontStyle: 'italic' }}>
                Sin el token también funciona: la mesa enlaza mediante los <strong>@usuarios</strong> usando P2P directo (PeerJS). Con el token, el servidor además verifica criptográficamente la identidad real de Telegram.
              </div>
            </div>
          )}

          <button type="button" className="btn-rest clickable" style={{ justifyContent: 'center', padding: '8px' }} onClick={onClose}>
            CERRAR
          </button>
        </div>
      </div>
    </div>
  );
};
