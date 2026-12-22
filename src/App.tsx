import { useCallback, useEffect, useRef, useState } from 'react';
import { CoopRole, DifficultyId, GameResult, GameSettings, SaveData, SlimeId, StageId } from './types/game';
import {
  GLOBAL_WIPE_VERSION,
  createFreshStarterSave,
  fetchGlobalWipeEpoch,
  getCachedRemoteWipeEpoch,
  incrementGlobalWipeEpoch,
  loadSaveData,
  persistSaveData,
  setCachedRemoteWipeEpoch,
} from './utils/storage';
import { SHOP_SKILL_IDS } from './data/skills';
import { soundEngine } from './utils/soundEngine';
import { coopPeer } from './network/coopPeer';
import { TitleScreen } from './components/TitleScreen';
import { Lobby } from './components/Lobby';
import { GameCanvas } from './components/GameCanvas';

interface ActiveSession {
  mode: CoopRole;
  stageId: StageId;
  difficulty: DifficultyId;
  slimeId: SlimeId;
}

export default function App() {
  const [save, setSave] = useState<SaveData>(() => loadSaveData());
  const [screen, setScreen] = useState<'title' | 'lobby' | 'game'>('title');
  const [session, setSession] = useState<ActiveSession | null>(null);
  const [remoteWipeEpoch, setRemoteWipeEpoch] = useState<number>(() => getCachedRemoteWipeEpoch());
  const [wipeToast, setWipeToast] = useState<string | null>(null);

  const saveRef = useRef<SaveData>(save);
  useEffect(() => {
    saveRef.current = save;
  }, [save]);

  useEffect(() => {
    if (!wipeToast) return;
    const t = window.setTimeout(() => setWipeToast(null), 5500);
    return () => window.clearTimeout(t);
  }, [wipeToast]);

  const applyEpochSync = useCallback((epoch: number, forceWipeIfUnset = false) => {
    if (!Number.isFinite(epoch) || epoch < 0) return;
    const normalized = Math.floor(epoch);
    setCachedRemoteWipeEpoch(normalized);
    setRemoteWipeEpoch((prev) => Math.max(prev, normalized));

    const current = saveRef.current;

    // First-time epoch sync on pre-patch saves: stamp without accidentally wiping
    if (current.lastWipeEpoch === undefined && !forceWipeIfUnset) {
      const stamped: SaveData = {
        ...current,
        wipeVersion: GLOBAL_WIPE_VERSION,
        lastWipeEpoch: normalized,
      };
      saveRef.current = stamped;
      setSave(stamped);
      persistSaveData(stamped);
      return;
    }

    const localEpoch = current.lastWipeEpoch ?? 0;
    if (normalized > localEpoch) {
      const fresh = createFreshStarterSave(current, GLOBAL_WIPE_VERSION, normalized);
      saveRef.current = fresh;
      setSave(fresh);
      persistSaveData(fresh);
      setWipeToast(`🔄 관리자 전체 초기화가 적용되어 데이터가 리셋되었습니다. (v${normalized})`);
    }
  }, []);

  const checkGlobalWipeEpoch = useCallback(async () => {
    const epoch = await fetchGlobalWipeEpoch();
    if (epoch !== null) {
      applyEpochSync(epoch, false);
    }
  }, [applyEpochSync]);

  // Check remote global wipe epoch once on app startup
  useEffect(() => {
    void checkGlobalWipeEpoch();
  }, [checkGlobalWipeEpoch]);

  // Listen for live GLOBAL_WIPE_NOW broadcasts from connected Co-op Host/Admin
  useEffect(() => {
    const unsub = coopPeer.onMessage((msg) => {
      if (msg.type === 'GLOBAL_WIPE_NOW' && typeof msg.newEpoch === 'number') {
        applyEpochSync(msg.newEpoch, true);
      }
    });
    return () => {
      unsub();
    };
  }, [applyEpochSync]);

  useEffect(() => {
    soundEngine.setMuted(save.muted);
    soundEngine.setBgmVolume(save.settings.bgmVolume);
    soundEngine.setSfxVolume(save.settings.sfxVolume);
  }, [save.muted, save.settings.bgmVolume, save.settings.sfxVolume]);

  const handleUpdateSave = useCallback((next: SaveData) => {
    const preservedEpoch = next.lastWipeEpoch ?? saveRef.current.lastWipeEpoch;
    const stamped: SaveData = {
      ...next,
      wipeVersion: GLOBAL_WIPE_VERSION,
      ...(preservedEpoch !== undefined ? { lastWipeEpoch: preservedEpoch } : {}),
    };
    saveRef.current = stamped;
    setSave(stamped);
    persistSaveData(stamped);
  }, []);

  const handleGlobalWipe = useCallback(async () => {
    soundEngine.playClick();
    const res = await incrementGlobalWipeEpoch();

    if (!res.ok) {
      const errMsg = `❌ 글로벌 초기화 실패: ${res.error}`;
      setWipeToast(errMsg);
      return {
        ok: false,
        oldEpoch: Math.max(getCachedRemoteWipeEpoch(), saveRef.current.lastWipeEpoch ?? 1),
        newEpoch: Math.max(getCachedRemoteWipeEpoch(), saveRef.current.lastWipeEpoch ?? 1),
        onlineSynced: false,
        error: res.error,
      };
    }

    const { oldEpoch, newEpoch } = res;
    setCachedRemoteWipeEpoch(newEpoch);
    setRemoteWipeEpoch(newEpoch);

    // 1. Broadcast immediate wipe to all currently connected Co-op teammates
    coopPeer.send({ type: 'GLOBAL_WIPE_NOW', newEpoch });

    // 2. Reset Admin's own local save data cleanly without crashing or reloading
    const fresh = createFreshStarterSave(saveRef.current, GLOBAL_WIPE_VERSION, newEpoch);
    saveRef.current = fresh;
    setSave(fresh);
    persistSaveData(fresh);
    setWipeToast(
      `✅ 글로벌 초기화 성공! (v${oldEpoch} → v${newEpoch}) 오프라인 유저도 접속 시 자동 리셋됩니다.`
    );

    return {
      ok: true,
      oldEpoch,
      newEpoch,
      onlineSynced: true,
    };
  }, []);

  const handleResetLocalData = useCallback(() => {
    soundEngine.playClick();
    coopPeer.disconnect();
    setSave((prev) => {
      const fresh = createFreshStarterSave(
        prev,
        GLOBAL_WIPE_VERSION,
        prev.lastWipeEpoch ?? getCachedRemoteWipeEpoch()
      );
      saveRef.current = fresh;
      persistSaveData(fresh);
      return fresh;
    });
  }, []);

  const handleToggleMute = useCallback(() => {
    soundEngine.unlock();
    setSave((prev) => {
      const nextMuted = !prev.muted;
      const next: SaveData = { ...prev, muted: nextMuted, wipeVersion: GLOBAL_WIPE_VERSION };
      saveRef.current = next;
      soundEngine.setMuted(nextMuted);
      if (!nextMuted && screen !== 'game') soundEngine.startBgm('lobby');
      if (!nextMuted && screen === 'game') soundEngine.startBgm('battle');
      persistSaveData(next);
      return next;
    });
  }, [screen]);

  const handleUpdateSettings = useCallback((nextSettings: GameSettings) => {
    soundEngine.setBgmVolume(nextSettings.bgmVolume);
    soundEngine.setSfxVolume(nextSettings.sfxVolume);
    setSave((prev) => {
      const next: SaveData = { ...prev, settings: nextSettings, wipeVersion: GLOBAL_WIPE_VERSION };
      saveRef.current = next;
      persistSaveData(next);
      return next;
    });
  }, []);

  const handleStartGame = useCallback(
    (mode: CoopRole, stageId: StageId, difficulty: DifficultyId, slimeId: SlimeId) => {
      setSession({ mode, stageId, difficulty, slimeId });
      setScreen('game');
    },
    []
  );

  const handleFinishRun = useCallback(
    (nextSave: SaveData, _result: GameResult) => {
      handleUpdateSave(nextSave);
    },
    [handleUpdateSave]
  );

  const handleExitToLobby = useCallback(() => {
    setSession(null);
    setScreen('lobby');
  }, []);

  const handleUnlockAllShopSkills = useCallback(() => {
    soundEngine.playEvolution();
    setSave((prev) => {
      const next: SaveData = {
        ...prev,
        unlockedShopSkills: [...SHOP_SKILL_IDS],
        wipeVersion: GLOBAL_WIPE_VERSION,
      };
      saveRef.current = next;
      persistSaveData(next);
      return next;
    });
  }, []);

  const toastEl = wipeToast ? (
    <div
      role="status"
      className="fixed top-20 right-6 z-[95] max-w-sm px-4 py-2.5 bg-[#0f172a] border-[3px] border-[#fde047] shadow-[0_4px_0_#11131a] text-[#fefce8] text-xs leading-snug flex items-start gap-2"
    >
      <span className="flex-1">{wipeToast}</span>
      <button
        type="button"
        onClick={() => setWipeToast(null)}
        aria-label="알림 닫기"
        className="text-[#94a3b8] hover:text-white leading-none text-sm cursor-pointer"
      >
        ×
      </button>
    </div>
  ) : null;

  if (screen === 'game' && session) {
    return (
      <>
        <GameCanvas
          save={save}
          mode={session.mode}
          stageId={session.stageId}
          difficulty={session.difficulty}
          slimeId={session.slimeId}
          onToggleMute={handleToggleMute}
          onUpdateSettings={handleUpdateSettings}
          onFinishRun={handleFinishRun}
          onExitToLobby={handleExitToLobby}
          onUnlockAllShopSkills={handleUnlockAllShopSkills}
        />
        {toastEl}
      </>
    );
  }

  if (screen === 'title') {
    return (
      <>
        <TitleScreen
          muted={save.muted}
          settings={save.settings}
          onToggleMute={handleToggleMute}
          onUpdateSettings={handleUpdateSettings}
          onStart={() => setScreen('lobby')}
        />
        {toastEl}
      </>
    );
  }

  return (
    <>
      <Lobby
        save={save}
        remoteWipeEpoch={remoteWipeEpoch}
        onCheckWipeEpoch={checkGlobalWipeEpoch}
        onGlobalWipe={handleGlobalWipe}
        onResetLocalData={handleResetLocalData}
        onUpdateSave={handleUpdateSave}
        onToggleMute={handleToggleMute}
        onUpdateSettings={handleUpdateSettings}
        onStartGame={handleStartGame}
      />
      {toastEl}
    </>
  );
}
