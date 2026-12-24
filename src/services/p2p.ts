import Peer, { DataConnection } from 'peerjs';
import type { P2PEnvelope } from '../types/ose';

export interface P2PHostCallbacks {
  onReady: (roomCode: string) => void;
  onPlayerConnect: (peerId: string) => void;
  onPlayerDisconnect: (peerId: string) => void;
  onMessage: (peerId: string, env: P2PEnvelope) => void;
  onStatusChange: (status: 'connecting' | 'online' | 'local_only' | 'error', detail?: string) => void;
}

export interface P2PClientCallbacks {
  onOpen: (myPeerId: string) => void;
  onClose: () => void;
  onMessage: (env: P2PEnvelope) => void;
  onStatusChange: (status: 'connecting' | 'connected' | 'local_connected' | 'disconnected' | 'error', detail?: string) => void;
}

interface WirePacket {
  msgId: string;
  senderId: string;
  targetId?: string;
  envelope: P2PEnvelope;
}

interface ChunkPacket {
  __oseChunk: true;
  chunkMsgId: string;
  index: number;
  total: number;
  data: string;
}

function makeMsgId(): string {
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

const MAX_WEBRTC_CHUNK_CHARS = 24000;
const CHUNK_TTL_MS = 30000;

function isChunkPacket(raw: unknown): raw is ChunkPacket {
  return (
    Boolean(raw) &&
    typeof raw === 'object' &&
    (raw as ChunkPacket).__oseChunk === true &&
    typeof (raw as ChunkPacket).chunkMsgId === 'string' &&
    typeof (raw as ChunkPacket).index === 'number' &&
    typeof (raw as ChunkPacket).total === 'number' &&
    typeof (raw as ChunkPacket).data === 'string'
  );
}

class ChunkAssembler {
  private pending = new Map<string, { total: number; parts: string[]; received: number; createdAt: number }>();

  public feed(raw: unknown): WirePacket | P2PEnvelope | null {
    if (!raw || typeof raw !== 'object') return null;
    if (!isChunkPacket(raw)) {
      return raw as WirePacket | P2PEnvelope;
    }

    const now = Date.now();
    for (const [key, entry] of this.pending) {
      if (now - entry.createdAt > CHUNK_TTL_MS) {
        this.pending.delete(key);
      }
    }

    if (raw.total <= 0 || raw.index < 0 || raw.index >= raw.total) return null;
    let bucket = this.pending.get(raw.chunkMsgId);
    if (!bucket) {
      bucket = {
        total: raw.total,
        parts: new Array<string>(raw.total),
        received: 0,
        createdAt: now,
      };
      this.pending.set(raw.chunkMsgId, bucket);
    }
    if (bucket.parts[raw.index] === undefined) {
      bucket.parts[raw.index] = raw.data;
      bucket.received += 1;
    }
    if (bucket.received < bucket.total) {
      return null;
    }
    this.pending.delete(raw.chunkMsgId);
    try {
      const joined = bucket.parts.join('');
      return JSON.parse(joined) as WirePacket;
    } catch {
      return null;
    }
  }

  public clear() {
    this.pending.clear();
  }
}

function sendWireOverDataConnection(conn: DataConnection, pkt: WirePacket): boolean {
  if (!conn.open) return false;
  try {
    const json = JSON.stringify(pkt);
    if (json.length <= MAX_WEBRTC_CHUNK_CHARS) {
      conn.send(pkt);
      return true;
    }
    const total = Math.ceil(json.length / MAX_WEBRTC_CHUNK_CHARS);
    for (let i = 0; i < total; i++) {
      const slice = json.slice(i * MAX_WEBRTC_CHUNK_CHARS, (i + 1) * MAX_WEBRTC_CHUNK_CHARS);
      const frame: ChunkPacket = {
        __oseChunk: true,
        chunkMsgId: pkt.msgId,
        index: i,
        total,
        data: slice,
      };
      conn.send(frame);
    }
    return true;
  } catch {
    return false;
  }
}

const PEER_OPTIONS = {
  debug: 0,
  config: {
    iceCandidatePoolSize: 2,
    iceServers: [
      { urls: 'stun:stun.l.google.com:19302' },
      { urls: 'stun:stun1.l.google.com:19302' },
      { urls: 'stun:stun2.l.google.com:19302' },
      { urls: 'stun:global.stun.twilio.com:3478' },
      {
        urls: 'turn:openrelay.metered.ca:80',
        username: 'openrelayproject',
        credential: 'openrelayproject',
      },
      {
        urls: 'turn:openrelay.metered.ca:443?transport=tcp',
        username: 'openrelayproject',
        credential: 'openrelayproject',
      },
    ],
  },
};

export class OSEP2PHost {
  private roomCode: string;
  private peer: Peer | null = null;
  private connections = new Map<string, DataConnection>();
  private pendingQueues = new Map<string, WirePacket[]>();
  private localPeers = new Set<string>();
  private bc: BroadcastChannel | null = null;
  private seenIds = new Set<string>();
  private callbacks: P2PHostCallbacks;
  private destroyed = false;
  private readyNotified = false;
  private hostRetryTimer: number | null = null;
  private hostRetryCount = 0;

  constructor(roomCode: string, callbacks: P2PHostCallbacks) {
    this.roomCode = roomCode.trim().toLowerCase();
    this.callbacks = callbacks;
    this.init();
  }

  private notifyReadyOnce() {
    if (this.readyNotified || this.destroyed) return;
    this.readyNotified = true;
    this.callbacks.onReady(this.roomCode);
  }

  private markSeen(msgId?: string): boolean {
    if (!msgId) return false;
    if (this.seenIds.has(msgId)) return true;
    this.seenIds.add(msgId);
    if (this.seenIds.size > 400) {
      const first = this.seenIds.values().next().value;
      if (first) this.seenIds.delete(first);
    }
    return false;
  }

  private flushPendingQueue(pid: string, conn: DataConnection) {
    const queue = this.pendingQueues.get(pid);
    if (!queue || queue.length === 0 || !conn.open) return;
    this.pendingQueues.delete(pid);
    for (const pkt of queue) {
      sendWireOverDataConnection(conn, pkt);
    }
  }

  private clearHostRetry() {
    if (this.hostRetryTimer !== null) {
      window.clearTimeout(this.hostRetryTimer);
      this.hostRetryTimer = null;
    }
  }

  private scheduleHostRetry() {
    if (this.destroyed || this.hostRetryTimer !== null || this.hostRetryCount >= 20) return;
    this.hostRetryCount += 1;
    this.hostRetryTimer = window.setTimeout(() => {
      this.hostRetryTimer = null;
      if (this.destroyed) return;
      this.initPeerHost();
    }, 4000);
  }

  private initPeerHost() {
    if (this.destroyed) return;
    if (this.peer) {
      try {
        this.peer.destroy();
      } catch {
        // ignore
      }
      this.peer = null;
    }

    const fullPeerId = `ose-mesa-${this.roomCode}`;
    let peer: Peer;
    try {
      peer = new Peer(fullPeerId, PEER_OPTIONS as any);
      this.peer = peer;
    } catch {
      this.callbacks.onStatusChange('local_only', 'Modo local activo (sin servidor WebRTC externo)');
      this.notifyReadyOnce();
      this.scheduleHostRetry();
      return;
    }

    peer.on('open', () => {
      if (this.destroyed || this.peer !== peer) return;
      this.clearHostRetry();
      this.hostRetryCount = 0;
      this.callbacks.onStatusChange('online', `Sala P2P activa: ${this.roomCode}`);
      this.notifyReadyOnce();
    });

    peer.on('disconnected', () => {
      if (this.destroyed || this.peer !== peer) return;
      try {
        peer.reconnect();
      } catch {
        this.scheduleHostRetry();
      }
    });

    peer.on('connection', (conn) => {
      if (this.destroyed || this.peer !== peer) return;
      const pid = conn.peer;
      const assembler = new ChunkAssembler();
      let connectNotified = false;

      const ensureRegistered = () => {
        const prev = this.connections.get(pid);
        if (prev && prev !== conn) {
          try {
            prev.close();
          } catch {
            // ignore
          }
        }
        this.connections.set(pid, conn);
        if (!connectNotified) {
          connectNotified = true;
          if (!this.localPeers.has(pid)) {
            this.callbacks.onPlayerConnect(pid);
          }
        }
        if (conn.open) {
          this.flushPendingQueue(pid, conn);
        }
      };

      // Track immediately so early replies can queue if conn.open lags by a tick
      if (!this.connections.has(pid)) {
        this.connections.set(pid, conn);
      }

      conn.on('open', () => {
        if (this.destroyed) return;
        ensureRegistered();
      });

      conn.on('data', (raw: any) => {
        if (this.destroyed) return;
        const current = this.connections.get(pid);
        if (current && current !== conn && current.open) return;
        ensureRegistered();

        const assembled = assembler.feed(raw);
        if (!assembled) return;

        if ('envelope' in assembled && 'msgId' in assembled) {
          const pkt = assembled as WirePacket;
          if (this.markSeen(pkt.msgId)) return;
          if (pkt.envelope?.type === '__KEEPALIVE') return;
          this.callbacks.onMessage(pid, pkt.envelope);
        } else {
          const env = assembled as P2PEnvelope;
          if (env?.type === '__KEEPALIVE') return;
          this.callbacks.onMessage(pid, env);
        }
      });

      conn.on('close', () => {
        assembler.clear();
        if (this.connections.get(pid) !== conn) return;
        this.connections.delete(pid);
        this.pendingQueues.delete(pid);
        if (!this.localPeers.has(pid)) {
          this.callbacks.onPlayerDisconnect(pid);
        }
      });

      conn.on('error', () => {
        assembler.clear();
        if (this.connections.get(pid) !== conn) return;
        this.connections.delete(pid);
        this.pendingQueues.delete(pid);
        if (!this.localPeers.has(pid)) {
          this.callbacks.onPlayerDisconnect(pid);
        }
      });
    });

    peer.on('error', (err: any) => {
      if (this.destroyed || this.peer !== peer) return;
      const msg =
        err?.type === 'unavailable-id'
          ? `El código "${this.roomCode}" sigue liberándose en PeerJS (reintentando enlace P2P...).`
          : 'Red P2P externa inestable (reintentando enlace P2P; modo local activo).';
      this.callbacks.onStatusChange('local_only', msg);
      this.notifyReadyOnce();
      this.scheduleHostRetry();
    });
  }

  private init() {
    this.callbacks.onStatusChange('connecting', 'Abriendo mesa P2P...');

    // 1. Always initialize BroadcastChannel for instant local-browser / same-device multi-tab sync
    if (typeof BroadcastChannel !== 'undefined') {
      this.bc = new BroadcastChannel(`ose-vtt-room-${this.roomCode}`);
      this.bc.onmessage = (ev: MessageEvent<WirePacket>) => {
        if (this.destroyed) return;
        const pkt = ev.data;
        if (!pkt || pkt.senderId === 'HOST') return;
        if (pkt.targetId && pkt.targetId !== 'HOST') return;
        if (this.markSeen(pkt.msgId)) return;

        if (!this.localPeers.has(pkt.senderId) && !this.connections.has(pkt.senderId)) {
          this.localPeers.add(pkt.senderId);
          this.callbacks.onPlayerConnect(pkt.senderId);
        }

        if (pkt.envelope?.type === '__PING_HOST') {
          this.sendTo(pkt.senderId, { type: '__PONG_HOST' });
          return;
        }
        if (pkt.envelope?.type === '__KEEPALIVE') {
          return;
        }
        if (pkt.envelope?.type === '__BYE_HOST') {
          this.localPeers.delete(pkt.senderId);
          if (!this.connections.has(pkt.senderId)) {
            this.callbacks.onPlayerDisconnect(pkt.senderId);
          }
          return;
        }

        this.callbacks.onMessage(pkt.senderId, pkt.envelope);
      };
    }

    // 2. Initialize PeerJS for cross-device internet P2P
    this.initPeerHost();
  }

  public sendTo(peerId: string, envelope: P2PEnvelope) {
    if (peerId.startsWith('bot_')) return;
    const pkt: WirePacket = {
      msgId: makeMsgId(),
      senderId: 'HOST',
      targetId: peerId,
      envelope,
    };
    const conn = this.connections.get(peerId);
    if (conn) {
      if (conn.open) {
        sendWireOverDataConnection(conn, pkt);
      } else {
        const q = this.pendingQueues.get(peerId) || [];
        if (q.length < 32) {
          q.push(pkt);
          this.pendingQueues.set(peerId, q);
        }
      }
    }
    if (this.bc) {
      try {
        this.bc.postMessage(pkt);
      } catch {
        // ignore serialization error
      }
    }
  }

  public broadcast(envelope: P2PEnvelope) {
    const pkt: WirePacket = {
      msgId: makeMsgId(),
      senderId: 'HOST',
      envelope,
    };
    for (const [pid, conn] of this.connections) {
      if (conn.open) {
        sendWireOverDataConnection(conn, pkt);
      } else {
        const q = this.pendingQueues.get(pid) || [];
        if (q.length < 32) {
          q.push(pkt);
          this.pendingQueues.set(pid, q);
        }
      }
    }
    if (this.bc) {
      try {
        this.bc.postMessage(pkt);
      } catch {
        // ignore
      }
    }
  }

  public destroy() {
    this.destroyed = true;
    this.clearHostRetry();
    this.pendingQueues.clear();
    for (const [, conn] of this.connections) {
      try {
        conn.close();
      } catch {
        // ignore
      }
    }
    this.connections.clear();
    this.localPeers.clear();
    if (this.peer) {
      try {
        this.peer.destroy();
      } catch {
        // ignore
      }
      this.peer = null;
    }
    if (this.bc) {
      try {
        this.bc.close();
      } catch {
        // ignore
      }
      this.bc = null;
    }
  }
}

export class OSEP2PClient {
  private roomCode: string;
  private clientId: string;
  private peer: Peer | null = null;
  private conn: DataConnection | null = null;
  private connConnecting = false;
  private bc: BroadcastChannel | null = null;
  private seenIds = new Set<string>();
  private callbacks: P2PClientCallbacks;
  private destroyed = false;
  private openedEmitted = false;
  private pingTimer: number | null = null;
  private keepaliveTimer: number | null = null;
  private reconnectTimer: number | null = null;
  private connectTimeoutTimer: number | null = null;
  private reconnectAttempts = 0;
  private fallbackAttempts = 0;
  private assembler = new ChunkAssembler();

  constructor(roomCode: string, persistedClientId: string, callbacks: P2PClientCallbacks) {
    this.roomCode = roomCode.trim().toLowerCase();
    this.clientId = persistedClientId;
    this.callbacks = callbacks;
    this.init();
  }

  private markSeen(msgId?: string): boolean {
    if (!msgId) return false;
    if (this.seenIds.has(msgId)) return true;
    this.seenIds.add(msgId);
    if (this.seenIds.size > 400) {
      const first = this.seenIds.values().next().value;
      if (first) this.seenIds.delete(first);
    }
    return false;
  }

  private clearConnectTimeout() {
    if (this.connectTimeoutTimer !== null) {
      window.clearTimeout(this.connectTimeoutTimer);
      this.connectTimeoutTimer = null;
    }
  }

  private clearReconnectTimer() {
    if (this.reconnectTimer !== null) {
      window.clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
  }

  private emitOpen(status: 'connected' | 'local_connected', detail: string) {
    if (this.destroyed) return;
    this.callbacks.onStatusChange(status, detail);
    if (!this.openedEmitted) {
      this.openedEmitted = true;
      this.callbacks.onOpen(this.clientId);
    }
  }

  private startLocalPingProbe() {
    if (!this.bc || this.pingTimer !== null || this.destroyed) return;
    this.sendRawLocal({ type: '__PING_HOST' });
    this.pingTimer = window.setInterval(() => {
      if (!this.openedEmitted && !this.destroyed) {
        this.sendRawLocal({ type: '__PING_HOST' });
      } else if (this.pingTimer !== null) {
        clearInterval(this.pingTimer);
        this.pingTimer = null;
      }
    }, 1500);
  }

  private init() {
    this.callbacks.onStatusChange('connecting', `Conectando con mesa ${this.roomCode}...`);

    if (typeof BroadcastChannel !== 'undefined') {
      this.bc = new BroadcastChannel(`ose-vtt-room-${this.roomCode}`);
      this.bc.onmessage = (ev: MessageEvent<WirePacket>) => {
        if (this.destroyed) return;
        const pkt = ev.data;
        if (!pkt || pkt.senderId !== 'HOST') return;
        if (pkt.targetId && pkt.targetId !== this.clientId) return;
        if (this.markSeen(pkt.msgId)) return;

        if (pkt.envelope?.type === '__PONG_HOST') {
          this.emitOpen('local_connected', `Conectado en este navegador (${this.roomCode})`);
          return;
        }
        this.emitOpen('local_connected', `Conectado (${this.roomCode})`);
        this.callbacks.onMessage(pkt.envelope);
      };

      this.startLocalPingProbe();
    }

    const scheduleReconnect = () => {
      if (this.destroyed || this.reconnectTimer !== null) return;
      const delay = Math.min(5000, 1500 + this.reconnectAttempts * 900);
      this.reconnectAttempts = Math.min(this.reconnectAttempts + 1, 8);
      this.reconnectTimer = window.setTimeout(() => {
        this.reconnectTimer = null;
        if (this.destroyed) return;
        if (!this.peer || this.peer.destroyed) {
          initClientPeer(this.clientId);
          return;
        }
        if (this.peer.disconnected) {
          try {
            this.peer.reconnect();
          } catch {
            initClientPeer(this.clientId);
          }
          return;
        }
        if (!this.conn || (!this.conn.open && !this.connConnecting)) {
          connectPeer();
        }
      }, delay);
    };

    const connectPeer = () => {
      if (this.destroyed || !this.peer || this.peer.destroyed) return;
      if (this.conn && (this.conn.open || this.connConnecting)) return;
      this.clearReconnectTimer();
      this.clearConnectTimeout();

      const oldConn = this.conn;
      if (oldConn && !oldConn.open) {
        try {
          oldConn.close();
        } catch {
          // ignore
        }
      }

      const hostPeerId = `ose-mesa-${this.roomCode}`;
      const conn = this.peer.connect(hostPeerId, { reliable: true });
      this.conn = conn;
      this.connConnecting = true;
      this.assembler.clear();

      // Guard against silent WebRTC ICE stalls on mobile/restrictive NATs
      this.connectTimeoutTimer = window.setTimeout(() => {
        this.connectTimeoutTimer = null;
        if (this.destroyed || this.conn !== conn || conn.open) return;
        this.connConnecting = false;
        this.conn = null;
        try {
          conn.close();
        } catch {
          // ignore
        }
        if (!this.openedEmitted && this.reconnectAttempts >= 3) {
          this.callbacks.onStatusChange('error', 'No se pudo completar el enlace P2P (reintentando...)');
        }
        scheduleReconnect();
      }, 8500);

      conn.on('open', () => {
        if (this.destroyed || this.conn !== conn) return;
        this.clearConnectTimeout();
        this.clearReconnectTimer();
        this.connConnecting = false;
        this.reconnectAttempts = 0;
        this.emitOpen('connected', `Conectado P2P a sala ${this.roomCode}`);
      });

      conn.on('data', (raw: any) => {
        if (this.destroyed || this.conn !== conn) return;
        const assembled = this.assembler.feed(raw);
        if (!assembled) return;
        if ('envelope' in assembled && 'msgId' in assembled) {
          const pkt = assembled as WirePacket;
          if (this.markSeen(pkt.msgId)) return;
          this.callbacks.onMessage(pkt.envelope);
        } else {
          this.callbacks.onMessage(assembled as P2PEnvelope);
        }
      });

      conn.on('close', () => {
        if (this.destroyed || this.conn !== conn) return;
        this.clearConnectTimeout();
        this.connConnecting = false;
        this.conn = null;
        this.assembler.clear();
        const wasOpened = this.openedEmitted;
        this.openedEmitted = false;
        if (wasOpened) {
          this.callbacks.onStatusChange('disconnected', 'Desconectado de la mesa (reintentando...)');
          this.callbacks.onClose();
        }
        this.startLocalPingProbe();
        scheduleReconnect();
      });

      conn.on('error', () => {
        if (this.destroyed || this.conn !== conn) return;
        this.clearConnectTimeout();
        this.connConnecting = false;
        if (!conn.open) {
          this.conn = null;
          try {
            conn.close();
          } catch {
            // ignore
          }
        }
        if (!this.openedEmitted) {
          if (this.reconnectAttempts >= 3) {
            this.callbacks.onStatusChange('error', 'No se encontró la sala remota (reintentando...)');
          } else {
            this.callbacks.onStatusChange('connecting', 'Buscando mesa del Árbitro...');
          }
        }
        scheduleReconnect();
      });
    };

    const attachPeerHandlers = (peer: Peer) => {
      peer.on('open', (id) => {
        if (this.destroyed || this.peer !== peer) return;
        this.clientId = id;
        connectPeer();
      });

      peer.on('disconnected', () => {
        if (this.destroyed || this.peer !== peer) return;
        try {
          peer.reconnect();
        } catch {
          scheduleReconnect();
        }
      });

      peer.on('error', (err: any) => {
        if (this.destroyed || this.peer !== peer) return;
        if (err?.type === 'unavailable-id' && this.fallbackAttempts < 5) {
          this.fallbackAttempts += 1;
          const base = this.clientId.replace(/_r\d+_[a-z0-9]+$/, '');
          const fallbackId = `${base}_r${this.fallbackAttempts}_${Date.now().toString(36).slice(-4)}`;
          this.clientId = fallbackId;
          try {
            peer.destroy();
          } catch {
            // ignore
          }
          initClientPeer(fallbackId);
          return;
        }
        if (err?.type === 'peer-unavailable') {
          this.clearConnectTimeout();
          this.connConnecting = false;
          if (this.conn && !this.conn.open) {
            try {
              this.conn.close();
            } catch {
              // ignore
            }
            this.conn = null;
          }
          if (!this.openedEmitted) {
            this.callbacks.onStatusChange(
              this.reconnectAttempts >= 4 ? 'error' : 'connecting',
              `Esperando a la sala "${this.roomCode}"...`
            );
          }
          scheduleReconnect();
          return;
        }
        if (err?.type === 'network' || err?.type === 'server-error') {
          if (!this.openedEmitted) {
            this.callbacks.onStatusChange('connecting', 'Reconectando con servidor de señalización...');
          }
          scheduleReconnect();
          return;
        }
        if (!this.openedEmitted) {
          this.callbacks.onStatusChange('connecting', 'Buscando mesa local o remota...');
        }
        scheduleReconnect();
      });
    };

    const initClientPeer = (desiredId: string) => {
      if (this.destroyed) return;
      try {
        const peer = new Peer(desiredId, PEER_OPTIONS as any);
        this.peer = peer;
        attachPeerHandlers(peer);
      } catch {
        try {
          const randomPeer = new Peer(PEER_OPTIONS as any);
          this.peer = randomPeer;
          attachPeerHandlers(randomPeer);
        } catch {
          scheduleReconnect();
        }
      }
    };

    initClientPeer(this.clientId);

    this.keepaliveTimer = window.setInterval(() => {
      if (this.destroyed) return;
      if (this.conn && this.conn.open) {
        sendWireOverDataConnection(this.conn, {
          msgId: makeMsgId(),
          senderId: this.clientId,
          targetId: 'HOST',
          envelope: { type: '__KEEPALIVE' },
        });
      }
    }, 15000);
  }

  private sendRawLocal(envelope: P2PEnvelope) {
    if (!this.bc) return;
    const pkt: WirePacket = {
      msgId: makeMsgId(),
      senderId: this.clientId,
      targetId: 'HOST',
      envelope,
    };
    try {
      this.bc.postMessage(pkt);
    } catch {
      // ignore
    }
  }

  public send(envelope: P2PEnvelope) {
    const pkt: WirePacket = {
      msgId: makeMsgId(),
      senderId: this.clientId,
      targetId: 'HOST',
      envelope,
    };
    if (this.conn && this.conn.open) {
      sendWireOverDataConnection(this.conn, pkt);
    }
    if (this.bc) {
      try {
        this.bc.postMessage(pkt);
      } catch {
        // ignore
      }
    }
  }

  public destroy() {
    this.destroyed = true;
    this.clearConnectTimeout();
    this.clearReconnectTimer();
    this.assembler.clear();
    if (this.pingTimer !== null) {
      clearInterval(this.pingTimer);
      this.pingTimer = null;
    }
    if (this.keepaliveTimer !== null) {
      clearInterval(this.keepaliveTimer);
      this.keepaliveTimer = null;
    }
    this.sendRawLocal({ type: '__BYE_HOST' });
    if (this.conn) {
      try {
        this.conn.close();
      } catch {
        // ignore
      }
      this.conn = null;
    }
    if (this.peer) {
      try {
        this.peer.destroy();
      } catch {
        // ignore
      }
      this.peer = null;
    }
    if (this.bc) {
      try {
        this.bc.close();
      } catch {
        // ignore
      }
      this.bc = null;
    }
  }
}
