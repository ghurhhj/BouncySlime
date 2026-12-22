import { useCallback, useEffect, useState } from 'react';
import { CoopRole, DifficultyId, GameResult, GameSettings, SaveData, SlimeId, StageId } from './types/game';
import {
  GLOBAL_WIPE_VERSION,
  createFreshStarterSave,
  loadSaveData,
  persistSaveData,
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

  useEffect(() => {
    soundEngine.setMuted(save.muted);
    soundEngine.setBgmVolume(save.settings.bgmVolume);
    soundEngine.setSfxVolume(save.settings.sfxVolume);
  }, [save.muted, save.settings.bgmVolume, save.settings.sfxVolume]);

  const handleUpdateSave = useCallback((next: SaveData) => {
    const stamped: SaveData = { ...next, wipeVersion: GLOBAL_WIPE_VERSION };
    setSave(stamped);
    persistSaveData(stamped);
  }, []);

  const handleResetLocalData = useCallback(() => {
    soundEngine.playClick();
    coopPeer.disconnect();
    setSave((prev) => {
      const fresh = createFreshStarterSave(prev, GLOBAL_WIPE_VERSION);
      persistSaveData(fresh);
      return fresh;
    });
  }, []);

  const handleToggleMute = useCallback(() => {
    soundEngine.unlock();
    setSave((prev) => {
      const nextMuted = !prev.muted;
      const next: SaveData = { ...prev, muted: nextMuted, wipeVersion: GLOBAL_WIPE_VERSION };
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
      persistSaveData(next);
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
      onResetLocalData={handleResetLocalData}
      onUpdateSave={handleUpdateSave}
      onToggleMute={handleToggleMute}
      onUpdateSettings={handleUpdateSettings}
      onStartGame={handleStartGame}
    />
  );
}
