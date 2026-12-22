import { useCallback, useEffect, useRef, useState } from 'react';
import { CoopRole, DifficultyId, GameResult, GameSettings, SaveData, SlimeId, StageId } from './types/game';
import { createFreshStarterSave, loadSaveData, mergeWithDefault, persistSaveData } from './utils/storage';
import {
  CloudUser,
  loadUserSaveFromCloud,
  performAdminGlobalWipe,
  saveUserSaveToCloud,
  signInWithGoogle,
  signOutGoogle,
  subscribeAuthState,
  subscribeGlobalWipeEpoch,
} from './config/firebase';
import { SHOP_SKILL_IDS } from './data/skills';
import { soundEngine } from './utils/soundEngine';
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
  const [cloudUser, setCloudUser] = useState<CloudUser | null>(null);
  const [authBusy, setAuthBusy] = useState(false);
  const [authNotice, setAuthNotice] = useState<string | null>(null);

  const saveRef = useRef(save);
  const cloudUserRef = useRef<CloudUser | null>(null);
  useEffect(() => {
    saveRef.current = save;
  }, [save]);
  useEffect(() => {
    cloudUserRef.current = cloudUser;
  }, [cloudUser]);

  useEffect(() => {
    if (!authNotice) return;
    const t = window.setTimeout(() => setAuthNotice(null), 4500);
    return () => window.clearTimeout(t);
  }, [authNotice]);

  useEffect(() => {
    soundEngine.setMuted(save.muted);
    soundEngine.setBgmVolume(save.settings.bgmVolume);
    soundEngine.setSfxVolume(save.settings.sfxVolume);
  }, [save.muted, save.settings.bgmVolume, save.settings.sfxVolume]);

  const applyAndSyncSave = useCallback((next: SaveData) => {
    setSave(next);
    saveRef.current = next;
    persistSaveData(next);
    const activeUser = cloudUserRef.current;
    if (activeUser) {
      void saveUserSaveToCloud(activeUser.uid, next);
    }
  }, []);

  useEffect(() => {
    const unsubAuth = subscribeAuthState(async (user) => {
      setCloudUser(user);
      cloudUserRef.current = user;
      if (!user) return;

      const { data, globalWipeEpoch } = await loadUserSaveFromCloud(user.uid);
      const now = Date.now();
      const base = data ? mergeWithDefault(data) : saveRef.current;

      if (globalWipeEpoch > 0 && (!base.lastResetAck || base.lastResetAck < globalWipeEpoch)) {
        const fresh = createFreshStarterSave(saveRef.current, Math.max(now, globalWipeEpoch));
        setSave(fresh);
        saveRef.current = fresh;
        persistSaveData(fresh);
        void saveUserSaveToCloud(user.uid, fresh);
        setAuthNotice('관리자 전역 초기화가 적용되어 계정이 초기화되었습니다.');
        return;
      }

      if (data) {
        setSave(base);
        saveRef.current = base;
        persistSaveData(base);
        setAuthNotice(`${user.displayName} 클라우드 세이브 동기화 완료!`);
      } else {
        const initial: SaveData = { ...saveRef.current, lastResetAck: Math.max(now, globalWipeEpoch) };
        setSave(initial);
        saveRef.current = initial;
        persistSaveData(initial);
        void saveUserSaveToCloud(user.uid, initial);
        setAuthNotice(`${user.displayName} 계정 연결 및 자동 저장 활성화!`);
      }
    });

    const unsubWipe = subscribeGlobalWipeEpoch((epochMs) => {
      const current = saveRef.current;
      if (epochMs > 0 && (!current.lastResetAck || current.lastResetAck < epochMs)) {
        const fresh = createFreshStarterSave(current, Math.max(Date.now(), epochMs));
        setSave(fresh);
        saveRef.current = fresh;
        persistSaveData(fresh);
        const activeUser = cloudUserRef.current;
        if (activeUser) {
          void saveUserSaveToCloud(activeUser.uid, fresh);
        }
        setAuthNotice('관리자 전역 초기화가 적용되어 모든 데이터가 초기화되었습니다.');
      }
    });

    return () => {
      unsubAuth();
      unsubWipe();
    };
  }, []);

  const handleGoogleSignIn = useCallback(async () => {
    soundEngine.unlock();
    soundEngine.playClick();
    setAuthBusy(true);
    try {
      const res = await signInWithGoogle();
      if (!res.ok) {
        setAuthNotice(res.error);
      }
    } finally {
      setAuthBusy(false);
    }
  }, []);

  const handleGoogleSignOut = useCallback(async () => {
    soundEngine.playClick();
    await signOutGoogle();
    setCloudUser(null);
    cloudUserRef.current = null;
    setAuthNotice('로그아웃되었습니다. (로컬 게스트 모드)');
  }, []);

  const handleGlobalWipe = useCallback(async () => {
    const res = await performAdminGlobalWipe();
    if (res.ok) {
      const fresh = createFreshStarterSave(saveRef.current, res.wipeEpochMs);
      setSave(fresh);
      saveRef.current = fresh;
      persistSaveData(fresh);
      const activeUser = cloudUserRef.current;
      if (activeUser && res.cloudConnected) {
        void saveUserSaveToCloud(activeUser.uid, fresh);
      }
      setAuthNotice(
        res.cloudConnected
          ? `전역 초기화 완료! (${res.wipedDocs}개 클라우드 계정 초기화)`
          : '로컬 데이터가 초기화되었습니다. (Firebase 미설정 상태)'
      );
    }
    return {
      ok: res.ok,
      wipedDocs: res.wipedDocs,
      cloudConnected: res.cloudConnected,
      error: res.error,
    };
  }, []);

  const handleUpdateSave = useCallback(
    (next: SaveData) => {
      applyAndSyncSave(next);
    },
    [applyAndSyncSave]
  );

  const handleToggleMute = useCallback(() => {
    soundEngine.unlock();
    setSave((prev) => {
      const nextMuted = !prev.muted;
      const next = { ...prev, muted: nextMuted };
      soundEngine.setMuted(nextMuted);
      if (!nextMuted && screen !== 'game') soundEngine.startBgm('lobby');
      if (!nextMuted && screen === 'game') soundEngine.startBgm('battle');
      persistSaveData(next);
      const activeUser = cloudUserRef.current;
      if (activeUser) void saveUserSaveToCloud(activeUser.uid, next);
      return next;
    });
  }, [screen]);

  const handleUpdateSettings = useCallback((nextSettings: GameSettings) => {
    soundEngine.setBgmVolume(nextSettings.bgmVolume);
    soundEngine.setSfxVolume(nextSettings.sfxVolume);
    setSave((prev) => {
      const next = { ...prev, settings: nextSettings };
      persistSaveData(next);
      const activeUser = cloudUserRef.current;
      if (activeUser) void saveUserSaveToCloud(activeUser.uid, next);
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
      applyAndSyncSave(nextSave);
    },
    [applyAndSyncSave]
  );

  const handleExitToLobby = useCallback(() => {
    setSession(null);
    setScreen('lobby');
  }, []);

  const handleUnlockAllShopSkills = useCallback(() => {
    soundEngine.playEvolution();
    setSave((prev) => {
      const next = { ...prev, unlockedShopSkills: [...SHOP_SKILL_IDS] };
      persistSaveData(next);
      const activeUser = cloudUserRef.current;
      if (activeUser) void saveUserSaveToCloud(activeUser.uid, next);
      return next;
    });
  }, []);

  if (screen === 'game' && session) {
    return (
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
    );
  }

  if (screen === 'title') {
    return (
      <TitleScreen
        muted={save.muted}
        settings={save.settings}
        onToggleMute={handleToggleMute}
        onUpdateSettings={handleUpdateSettings}
        onStart={() => setScreen('lobby')}
      />
    );
  }

  return (
    <Lobby
      save={save}
      cloudUser={cloudUser}
      authBusy={authBusy}
      authNotice={authNotice}
      onGoogleSignIn={handleGoogleSignIn}
      onGoogleSignOut={handleGoogleSignOut}
      onGlobalWipe={handleGlobalWipe}
      onUpdateSave={handleUpdateSave}
      onToggleMute={handleToggleMute}
      onUpdateSettings={handleUpdateSettings}
      onStartGame={handleStartGame}
    />
  );
}
