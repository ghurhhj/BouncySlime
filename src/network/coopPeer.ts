import Peer, { DataConnection } from 'peerjs';
import { CoopMessage, CoopRole, DifficultyId, SlimeId, StageId } from '../types/game';

const ROOM_PREFIX = 'slime-srv-v1-';

export type CoopEventListener = (msg: CoopMessage, fromPeerId: string) => void;
export type CoopStatusListener = (status: CoopStatus) => void;

export interface CoopStatus {
  role: CoopRole;
  roomCode: string;
  connected: boolean;
  peerCount: number;
  error: string | null;
  partnerSlime: SlimeId | null;
}

function generateCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let out = '';
  for (let i = 0; i < 4; i++) {
    out += chars[Math.floor(Math.random() * chars.length)];
  }
  return out;
}

class CoopPeerManager {
  private peer: Peer | null = null;
  private connections: Map<string, DataConnection> = new Map();
  private role: CoopRole = 'solo';
  private roomCode = '';
  private error: string | null = null;
  private partnerSlime: SlimeId | null = null;
  private messageListeners: Set<CoopEventListener> = new Set();
  private statusListeners: Set<CoopStatusListener> = new Set();

  public getStatus(): CoopStatus {
    return {
      role: this.role,
      roomCode: this.roomCode,
      connected: this.connections.size > 0,
      peerCount: this.connections.size,
      error: this.error,
      partnerSlime: this.partnerSlime,
    };
  }

  public onMessage(listener: CoopEventListener): () => void {
    this.messageListeners.add(listener);
    return () => this.messageListeners.delete(listener);
  }

  public onStatus(listener: CoopStatusListener): () => void {
    this.statusListeners.add(listener);
    listener(this.getStatus());
    return () => this.statusListeners.delete(listener);
  }

  private emitStatus(): void {
    const snap = this.getStatus();
    this.statusListeners.forEach((fn) => fn(snap));
  }

  private emitMessage(msg: CoopMessage, fromPeerId: string): void {
    if (msg.type === 'join_info') {
      this.partnerSlime = msg.slimeId;
      this.emitStatus();
    }
    this.messageListeners.forEach((fn) => fn(msg, fromPeerId));
  }

  private bindConnection(conn: DataConnection): void {
    conn.on('open', () => {
      this.connections.set(conn.peer, conn);
      this.error = null;
      this.emitStatus();
    });
    conn.on('data', (raw) => {
      if (raw && typeof raw === 'object' && 'type' in raw) {
        this.emitMessage(raw as CoopMessage, conn.peer);
      }
    });
    conn.on('close', () => {
      this.connections.delete(conn.peer);
      this.emitStatus();
    });
    conn.on('error', () => {
      this.connections.delete(conn.peer);
      this.error = '피어 연결 중 오류가 발생했습니다.';
      this.emitStatus();
    });
  }

  public async hostRoom(slimeId: SlimeId): Promise<string> {
    this.disconnect();
    const code = generateCode();
    this.role = 'host';
    this.roomCode = code;
    this.error = null;
    this.emitStatus();

    return new Promise((resolve, reject) => {
      const peer = new Peer(`${ROOM_PREFIX}${code}`, {
        debug: 0,
      });
      this.peer = peer;

      const timeout = window.setTimeout(() => {
        if (!peer.id) {
          this.error = '방 생성 시간 초과 (네트워크 확인)';
          this.emitStatus();
          reject(new Error('timeout'));
        }
      }, 9000);

      peer.on('open', () => {
        window.clearTimeout(timeout);
        this.emitStatus();
        resolve(code);
      });

      peer.on('connection', (conn) => {
        this.bindConnection(conn);
        conn.on('open', () => {
          conn.send({ type: 'join_info', slimeId, name: 'HOST' } satisfies CoopMessage);
        });
      });

      peer.on('error', (err) => {
        window.clearTimeout(timeout);
        this.error = `방 생성 오류: ${err.type || '연결 실패'}`;
        this.emitStatus();
        reject(err);
      });
    });
  }

  public async joinRoom(codeRaw: string, slimeId: SlimeId): Promise<void> {
    this.disconnect();
    const code = codeRaw.trim().toUpperCase().slice(0, 4);
    if (code.length !== 4) {
      this.error = '4자리 방 코드를 입력하세요.';
      this.emitStatus();
      throw new Error('invalid_code');
    }
    this.role = 'guest';
    this.roomCode = code;
    this.error = null;
    this.emitStatus();

    return new Promise((resolve, reject) => {
      const peer = new Peer({ debug: 0 });
      this.peer = peer;

      const timeout = window.setTimeout(() => {
        this.error = '방 접속 시간 초과. 방 코드를 확인하세요.';
        this.emitStatus();
        reject(new Error('timeout'));
      }, 10000);

      peer.on('open', () => {
        const conn = peer.connect(`${ROOM_PREFIX}${code}`, { reliable: true });
        this.bindConnection(conn);
        conn.on('open', () => {
          window.clearTimeout(timeout);
          conn.send({ type: 'join_info', slimeId, name: 'GUEST' } satisfies CoopMessage);
          this.emitStatus();
          resolve();
        });
        conn.on('error', (err) => {
          window.clearTimeout(timeout);
          this.error = '호스트 연결에 실패했습니다.';
          this.emitStatus();
          reject(err);
        });
      });

      peer.on('error', (err) => {
        window.clearTimeout(timeout);
        this.error = `접속 오류: ${err.type || '방을 찾을 수 없습니다.'}`;
        this.emitStatus();
        reject(err);
      });
    });
  }

  public send(msg: CoopMessage): void {
    this.connections.forEach((conn) => {
      if (conn.open) {
        try {
          conn.send(msg);
        } catch {
          // Ignore dropped frame send
        }
      }
    });
  }

  public sendStartGame(stageId: StageId, difficulty: DifficultyId, hostSlime: SlimeId): void {
    this.send({ type: 'start_game', stageId, difficulty, hostSlime });
  }

  public disconnect(): void {
    this.connections.forEach((c) => {
      try {
        c.close();
      } catch {
        // ignore
      }
    });
    this.connections.clear();
    if (this.peer) {
      try {
        this.peer.destroy();
      } catch {
        // ignore
      }
      this.peer = null;
    }
    this.role = 'solo';
    this.roomCode = '';
    this.partnerSlime = null;
    this.error = null;
    this.emitStatus();
  }
}

export const coopPeer = new CoopPeerManager();
