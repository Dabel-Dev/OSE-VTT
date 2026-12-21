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

function makeMsgId(): string {
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

export class OSEP2PHost {
  private roomCode: string;
  private peer: Peer | null = null;
  private connections = new Map<string, DataConnection>();
  private localPeers = new Set<string>();
  private bc: BroadcastChannel | null = null;
  private seenIds = new Set<string>();
  private callbacks: P2PHostCallbacks;
  private destroyed = false;

  constructor(roomCode: string, callbacks: P2PHostCallbacks) {
    this.roomCode = roomCode.trim().toLowerCase();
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
    const fullPeerId = `ose-mesa-${this.roomCode}`;
    try {
      this.peer = new Peer(fullPeerId, { debug: 0 });
    } catch {
      this.callbacks.onStatusChange('local_only', 'Modo local activo (sin servidor WebRTC externo)');
      this.callbacks.onReady(this.roomCode);
      return;
    }

    this.peer.on('open', () => {
      if (this.destroyed) return;
      this.callbacks.onStatusChange('online', `Sala P2P activa: ${this.roomCode}`);
      this.callbacks.onReady(this.roomCode);
    });

    this.peer.on('connection', (conn) => {
      if (this.destroyed) return;
      const pid = conn.peer;

      conn.on('open', () => {
        this.connections.set(pid, conn);
        if (!this.localPeers.has(pid)) {
          this.callbacks.onPlayerConnect(pid);
        }
      });

      conn.on('data', (raw: any) => {
        if (this.destroyed) return;
        if (raw && typeof raw === 'object' && 'envelope' in raw && 'msgId' in raw) {
          const pkt = raw as WirePacket;
          if (this.markSeen(pkt.msgId)) return;
          this.callbacks.onMessage(pid, pkt.envelope);
        } else {
          this.callbacks.onMessage(pid, raw as P2PEnvelope);
        }
      });

      conn.on('close', () => {
        this.connections.delete(pid);
        if (!this.localPeers.has(pid)) {
          this.callbacks.onPlayerDisconnect(pid);
        }
      });

      conn.on('error', () => {
        this.connections.delete(pid);
      });
    });

    this.peer.on('error', (err: any) => {
      if (this.destroyed) return;
      const msg = err?.type === 'unavailable-id'
        ? `El código "${this.roomCode}" ya está en uso en PeerJS (modo local activo).`
        : 'Red P2P externa no disponible (modo local entre pestañas activo).';
      this.callbacks.onStatusChange('local_only', msg);
      this.callbacks.onReady(this.roomCode);
    });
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
    if (conn && conn.open) {
      try {
        conn.send(pkt);
      } catch {
        // fallback below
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
    for (const [, conn] of this.connections) {
      if (conn.open) {
        try {
          conn.send(pkt);
        } catch {
          // ignore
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
  private bc: BroadcastChannel | null = null;
  private seenIds = new Set<string>();
  private callbacks: P2PClientCallbacks;
  private destroyed = false;
  private openedEmitted = false;
  private pingTimer: number | null = null;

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

  private emitOpen(status: 'connected' | 'local_connected', detail: string) {
    if (this.destroyed) return;
    this.callbacks.onStatusChange(status, detail);
    if (!this.openedEmitted) {
      this.openedEmitted = true;
      this.callbacks.onOpen(this.clientId);
    }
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

      // Probe same-browser DM tab immediately
      this.sendRawLocal({ type: '__PING_HOST' });
      this.pingTimer = window.setInterval(() => {
        if (!this.openedEmitted && !this.destroyed) {
          this.sendRawLocal({ type: '__PING_HOST' });
        } else if (this.pingTimer) {
          clearInterval(this.pingTimer);
          this.pingTimer = null;
        }
      }, 1500);
    }

    try {
      this.peer = new Peer(this.clientId, { debug: 0 });
    } catch {
      return;
    }

    this.peer.on('open', () => {
      if (this.destroyed || !this.peer) return;
      const hostPeerId = `ose-mesa-${this.roomCode}`;
      const conn = this.peer.connect(hostPeerId, { reliable: true });
      this.conn = conn;

      conn.on('open', () => {
        this.emitOpen('connected', `Conectado P2P a sala ${this.roomCode}`);
      });

      conn.on('data', (raw: any) => {
        if (this.destroyed) return;
        if (raw && typeof raw === 'object' && 'envelope' in raw && 'msgId' in raw) {
          const pkt = raw as WirePacket;
          if (this.markSeen(pkt.msgId)) return;
          this.callbacks.onMessage(pkt.envelope);
        } else {
          this.callbacks.onMessage(raw as P2PEnvelope);
        }
      });

      conn.on('close', () => {
        if (this.destroyed) return;
        this.callbacks.onStatusChange('disconnected', 'Desconectado de la mesa');
        this.callbacks.onClose();
      });

      conn.on('error', () => {
        if (this.destroyed) return;
        if (!this.openedEmitted) {
          this.callbacks.onStatusChange('error', 'No se encontró la sala remota');
        }
      });
    });

    this.peer.on('error', () => {
      if (this.destroyed) return;
      if (!this.openedEmitted) {
        this.callbacks.onStatusChange('connecting', 'Buscando mesa local o remota...');
      }
    });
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
      try {
        this.conn.send(pkt);
      } catch {
        // fallback below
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
    if (this.pingTimer) {
      clearInterval(this.pingTimer);
      this.pingTimer = null;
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
