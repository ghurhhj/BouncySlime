import Peer, { DataConnection } from 'peerjs';
import { CoopMessage, CoopRole, DifficultyId, LobbyMemberInfo, SlimeId, StageId } from '../types/game';

const ROOM_PREFIX = 'slime-srv-v1-';
const MAX_REMOTE_PEERS = 3; // 4 players total (1 host + 3 guests)
const HOST_COLOR = '#facc15';
const GUEST_COLORS = ['#38bdf8', '#4ade80', '#f472b6'];

export type CoopEventListener = (msg: CoopMessage, fromPeerId: string) => void;
export type CoopStatusListener = (status: CoopStatus) => void;

export interface CoopStatus {
  role: CoopRole;
  roomCode: string;
  myPeerId: string;
  myNickname: string;
  myReady: boolean;
  connected: boolean;
  peerCount: number;
  error: string | null;
  partnerSlime: SlimeId | null;
  members: LobbyMemberInfo[];
  partyMembers: LobbyMemberInfo[];
  readyGuestCount: number;
  totalGuestCount: number;
  allGuestsReady: boolean;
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
  private members: Map<string, LobbyMemberInfo> = new Map();
  private role: CoopRole = 'solo';
  private roomCode = '';
  private myPeerId = '';
  private myNickname = '방장';
  private mySlimeId: SlimeId = 'jelly';
  private myReady = false;
  private error: string | null = null;
  private partnerSlime: SlimeId | null = null;
  private messageListeners: Set<CoopEventListener> = new Set();
  private statusListeners: Set<CoopStatusListener> = new Set();

  private getOrderedMembers(): LobbyMemberInfo[] {
    const list = Array.from(this.members.values()).map((m) => ({
      ...m,
      id: m.id ?? m.peerId,
    }));
    list.sort((a, b) => {
      if (a.isHost && !b.isHost) return -1;
      if (!a.isHost && b.isHost) return 1;
      return a.nickname.localeCompare(b.nickname, 'ko');
    });
    return list;
  }

  private nextGuestSlot(): { nickname: string; color: string } {
    const usedNicks = new Set(Array.from(this.members.values()).map((m) => m.nickname));
    for (let i = 0; i < GUEST_COLORS.length; i++) {
      const nick = `동료 ${i + 1}`;
      if (!usedNicks.has(nick)) {
        return { nickname: nick, color: GUEST_COLORS[i] };
      }
    }
    return { nickname: '동료', color: GUEST_COLORS[0] };
  }

  private ensureSelfMember(): void {
    if (this.role === 'solo' || !this.myPeerId) return;
    if (!this.members.has(this.myPeerId)) {
      this.members.set(this.myPeerId, {
        id: this.myPeerId,
        peerId: this.myPeerId,
        nickname: this.myNickname || (this.role === 'host' ? '방장' : '동료'),
        slimeId: this.mySlimeId,
        isHost: this.role === 'host',
        isReady: this.role === 'host' ? true : this.myReady,
        color: this.role === 'host' ? HOST_COLOR : GUEST_COLORS[0],
      });
    }
  }

  private broadcastRoster(): void {
    if (this.role !== 'host') return;
    this.ensureSelfMember();
    const roster = this.getOrderedMembers();
    this.send({ type: 'lobby_roster', members: roster });
  }

  public getStatus(): CoopStatus {
    const ordered = this.getOrderedMembers();
    const guests = ordered.filter((m) => !m.isHost);
    const readyGuestCount = guests.filter((m) => m.isReady).length;
    const totalGuestCount = guests.length;
    const allGuestsReady = totalGuestCount >= 1 && guests.every((g) => g.isReady);

    return {
      role: this.role,
      roomCode: this.roomCode,
      myPeerId: this.myPeerId,
      myNickname: this.myNickname,
      myReady: this.myReady,
      connected: this.connections.size > 0,
      peerCount: this.connections.size,
      error: this.error,
      partnerSlime: this.partnerSlime,
      members: ordered,
      partyMembers: ordered,
      readyGuestCount,
      totalGuestCount,
      allGuestsReady,
    };
  }

  public getMembers(): LobbyMemberInfo[] {
    return this.getOrderedMembers();
  }

  public getPartyMembers(): LobbyMemberInfo[] {
    return this.getOrderedMembers();
  }

  public getMemberById(peerId: string): LobbyMemberInfo | undefined {
    return this.members.get(peerId);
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
      if (this.role === 'host') {
        const existing = this.members.get(fromPeerId);
        const slot = existing ?? this.nextGuestSlot();
        this.members.set(fromPeerId, {
          id: fromPeerId,
          peerId: fromPeerId,
          nickname: slot.nickname,
          slimeId: msg.slimeId,
          isHost: false,
          isReady: false,
          color: slot.color,
        });
        this.broadcastRoster();
      } else if (this.role === 'guest') {
        // Immediately reflect the Host in guest's partyMembers before roster arrives
        this.members.set(fromPeerId, {
          id: fromPeerId,
          peerId: fromPeerId,
          nickname: msg.name || '방장',
          slimeId: msg.slimeId,
          isHost: true,
          isReady: true,
          color: HOST_COLOR,
        });
        this.ensureSelfMember();
      }
      this.emitStatus();
    } else if (msg.type === 'lobby_update' && this.role === 'host') {
      const existing = this.members.get(fromPeerId);
      const slot = existing ?? this.nextGuestSlot();
      this.members.set(fromPeerId, {
        id: fromPeerId,
        peerId: fromPeerId,
        nickname: existing?.nickname ?? slot.nickname,
        slimeId: msg.slimeId,
        isHost: false,
        isReady: Boolean(msg.isReady),
        color: slot.color,
      });
      this.partnerSlime = msg.slimeId;
      this.broadcastRoster();
      this.emitStatus();
    } else if (msg.type === 'lobby_roster' && this.role === 'guest') {
      this.members.clear();
      for (const m of msg.members) {
        const entry: LobbyMemberInfo = { ...m, id: m.id ?? m.peerId };
        this.members.set(entry.peerId, entry);
        if (entry.peerId === this.myPeerId) {
          this.myNickname = entry.nickname;
          this.myReady = entry.isReady;
        } else if (entry.isHost) {
          this.partnerSlime = entry.slimeId;
        }
      }
      // Never wipe self if host broadcast arrived before guest's join_info processed
      this.ensureSelfMember();
      this.emitStatus();
    } else if (msg.type === 'RETURN_TO_LOBBY_KEEP_PARTY' && this.role === 'guest') {
      this.myReady = false;
      this.members.forEach((m) => {
        if (!m.isHost) {
          m.isReady = false;
        }
      });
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
      if (this.role === 'host') {
        this.members.delete(conn.peer);
        this.broadcastRoster();
      }
      this.emitStatus();
    });
    conn.on('error', () => {
      this.connections.delete(conn.peer);
      if (this.role === 'host') {
        this.members.delete(conn.peer);
        this.broadcastRoster();
      }
      this.error = '피어 연결 중 오류가 발생했습니다.';
      this.emitStatus();
    });
  }

  public updateMySlime(slimeId: SlimeId): void {
    const changed = this.mySlimeId !== slimeId;
    this.mySlimeId = slimeId;
    if (this.role === 'solo' || !changed) return;
    // Switching slime resets guest Ready state so no one gets caught off guard
    this.myReady = this.role === 'host';
    this.ensureSelfMember();
    const self = this.members.get(this.myPeerId);
    if (self) {
      self.slimeId = slimeId;
      self.isReady = this.role === 'host';
    }
    if (this.role === 'host') {
      this.broadcastRoster();
    } else if (this.role === 'guest') {
      this.send({
        type: 'lobby_update',
        peerId: this.myPeerId,
        slimeId,
        isReady: false,
        nickname: this.myNickname,
      });
    }
    this.emitStatus();
  }

  public setMyReady(ready: boolean): void {
    if (this.role !== 'guest') return;
    this.myReady = ready;
    this.ensureSelfMember();
    const self = this.members.get(this.myPeerId);
    if (self) {
      self.isReady = ready;
      self.slimeId = this.mySlimeId;
    }
    this.send({
      type: 'lobby_update',
      peerId: this.myPeerId,
      slimeId: this.mySlimeId,
      isReady: ready,
      nickname: this.myNickname,
    });
    this.emitStatus();
  }

  public async hostRoom(slimeId: SlimeId): Promise<string> {
    this.disconnect();
    const code = generateCode();
    this.role = 'host';
    this.roomCode = code;
    this.mySlimeId = slimeId;
    this.myNickname = '방장';
    this.myReady = true;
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

      peer.on('open', (id) => {
        window.clearTimeout(timeout);
        this.myPeerId = id;
        this.members.set(id, {
          id,
          peerId: id,
          nickname: '방장',
          slimeId: this.mySlimeId,
          isHost: true,
          isReady: true,
          color: HOST_COLOR,
        });
        this.emitStatus();
        resolve(code);
      });

      peer.on('connection', (conn) => {
        if (this.connections.size >= MAX_REMOTE_PEERS) {
          conn.on('open', () => {
            try {
              conn.close();
            } catch {
              // ignore
            }
          });
          return;
        }
        this.bindConnection(conn);
        conn.on('open', () => {
          if (!this.members.has(conn.peer)) {
            const slot = this.nextGuestSlot();
            this.members.set(conn.peer, {
              id: conn.peer,
              peerId: conn.peer,
              nickname: slot.nickname,
              slimeId: 'jelly',
              isHost: false,
              isReady: false,
              color: slot.color,
            });
          }
          conn.send({
            type: 'join_info',
            peerId: this.myPeerId,
            slimeId: this.mySlimeId,
            name: '방장',
            isReady: true,
          } satisfies CoopMessage);
          this.broadcastRoster();
          this.emitStatus();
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
    this.mySlimeId = slimeId;
    this.myNickname = '동료';
    this.myReady = false;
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

      peer.on('open', (id) => {
        this.myPeerId = id;
        this.members.set(id, {
          id,
          peerId: id,
          nickname: '동료',
          slimeId: this.mySlimeId,
          isHost: false,
          isReady: false,
          color: GUEST_COLORS[0],
        });
        const conn = peer.connect(`${ROOM_PREFIX}${code}`, { reliable: true });
        this.bindConnection(conn);
        conn.on('open', () => {
          window.clearTimeout(timeout);
          conn.send({
            type: 'join_info',
            peerId: id,
            slimeId: this.mySlimeId,
            name: '동료',
            isReady: false,
          } satisfies CoopMessage);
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

  public sendStartGame(
    stageId: StageId,
    difficulty: DifficultyId,
    hostSlime: SlimeId,
    partyCount?: number
  ): void {
    const status = this.getStatus();
    if (this.role === 'host' && !status.allGuestsReady) return;
    const count = Math.max(1, Math.min(4, partyCount ?? status.partyMembers.length));
    this.send({ type: 'start_game', stageId, difficulty, hostSlime, partyCount: count });
  }

  public resetAllGuestsReady(): void {
    this.members.forEach((m) => {
      if (!m.isHost) {
        m.isReady = false;
      }
    });
    if (this.role === 'guest') {
      this.myReady = false;
    }
    if (this.role === 'host') {
      this.broadcastRoster();
    }
    this.emitStatus();
  }

  public returnAllToLobbyKeepParty(hostNickname = '방장'): void {
    if (this.role !== 'host') return;
    this.resetAllGuestsReady();
    this.send({ type: 'RETURN_TO_LOBBY_KEEP_PARTY', hostNickname });
  }

  public disbandAndDisconnect(hostNickname: string, onDone?: () => void): void {
    if (this.role === 'host') {
      this.send({ type: 'disband_room', hostNickname });
      window.setTimeout(() => {
        this.disconnect();
        onDone?.();
      }, 120);
      return;
    }
    this.disconnect();
    onDone?.();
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
    this.members.clear();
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
    this.myPeerId = '';
    this.myNickname = '방장';
    this.myReady = false;
    this.partnerSlime = null;
    this.error = null;
    this.emitStatus();
  }
}

export const coopPeer = new CoopPeerManager();
