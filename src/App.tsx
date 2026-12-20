import { useCallback, useEffect, useState } from 'react';
import { CoopRole, DifficultyId, GameResult, GameSettings, SaveData, SlimeId, StageId } from './types/game';
import { loadSaveData, persistSaveData } from './utils/storage';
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
  partyCount?: number;
}

export default function App() {
  const [save, setSave] = useState<SaveData>(() => loadSaveData());
  const [screen, setScreen] = useState<'title' | 'lobby' | 'game'>('title');
  const [session, setSession] = useState<ActiveSession | null>(null);
  const [lobbyNotice, setLobbyNotice] = useState<string | null>(null);

  useEffect(() => {
    soundEngine.setMuted(save.muted);
    soundEngine.setBgmVolume(save.settings.bgmVolume);
    soundEngine.setSfxVolume(save.settings.sfxVolume);
  }, [save.muted, save.settings.bgmVolume, save.settings.sfxVolume]);

  const handleUpdateSave = useCallback((next: SaveData) => {
    setSave(next);
    persistSaveData(next);
  }, []);

  const handleToggleMute = useCallback(() => {
    soundEngine.unlock();
    setSave((prev) => {
      const nextMuted = !prev.muted;
      const next = { ...prev, muted: nextMuted };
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
      const next = { ...prev, settings: nextSettings };
      persistSaveData(next);
      return next;
    });
  }, []);

  const handleStartGame = useCallback(
    (
      mode: CoopRole,
      stageId: StageId,
      difficulty: DifficultyId,
      slimeId: SlimeId,
      partyCount?: number
    ) => {
      if (mode === 'host' && !coopPeer.getStatus().allGuestsReady) return;
      const lockedPartyCount =
        mode === 'solo'
          ? 1
          : Math.max(2, Math.min(4, partyCount ?? coopPeer.getPartyMembers().length));
      setSession({ mode, stageId, difficulty, slimeId, partyCount: lockedPartyCount });
      setScreen('game');
    },
    []
  );

  const handleFinishRun = useCallback((nextSave: SaveData, _result: GameResult) => {
    setSave(nextSave);
    persistSaveData(nextSave);
  }, []);

  const handleExitToLobby = useCallback((notice?: string) => {
    setSession(null);
    setLobbyNotice(notice ?? null);
    setScreen('lobby');
  }, []);

  const handleUnlockAllShopSkills = useCallback(() => {
    soundEngine.playEvolution();
    setSave((prev) => {
      const next = { ...prev, unlockedShopSkills: [...SHOP_SKILL_IDS] };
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
        partyCount={session.partyCount}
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
      notice={lobbyNotice}
      onClearNotice={() => setLobbyNotice(null)}
      onUpdateSave={handleUpdateSave}
      onToggleMute={handleToggleMute}
      onUpdateSettings={handleUpdateSettings}
      onStartGame={handleStartGame}
    />
  );
}
