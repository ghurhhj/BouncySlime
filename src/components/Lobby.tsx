import React, { useEffect, useRef, useState } from 'react';
import {
  CoopRole,
  DifficultyId,
  GameSettings,
  SaveData,
  SlimeId,
  StageId,
  UpgradeKey,
} from '../types/game';
import { SLIMES, SLIME_MAP } from '../data/slimes';
import {
  DECK_ACTIVE_LIMIT,
  DECK_PASSIVE_LIMIT,
  GOLD_UPGRADES,
  SHOP_SKILL_IDS,
  getUpgradeCost,
} from '../data/skills';
import { DIFFICULTIES, STAGES, getPartyScaling } from '../data/stages';
import { drawSlimePreviewToCanvas } from '../utils/pixelArt';
import { exportSaveCode, importSaveCode } from '../utils/storage';
import { soundEngine } from '../utils/soundEngine';
import { coopPeer, CoopStatus } from '../network/coopPeer';
import { Volume2, VolumeX, Copy, Check, X, Lock, Users, Shield, Swords, Settings } from 'lucide-react';
import { QaPanel } from './QaPanel';
import { AdminAuthModal } from './AdminAuthModal';
import { isAdminSessionActive } from '../utils/adminGate';
import { SettingsModal } from './PixelControls';
import { SkillShopTab } from './SkillShopTab';
import { SkillDeckTab } from './SkillDeckTab';
import { DeploymentDioramaCanvas } from './DeploymentDioramaCanvas';

interface LobbyProps {
  save: SaveData;
  notice?: string | null;
  onClearNotice?: () => void;
  onUpdateSave: (next: SaveData) => void;
  onToggleMute: () => void;
  onUpdateSettings: (next: GameSettings) => void;
  onStartGame: (
    mode: CoopRole,
    stageId: StageId,
    difficulty: DifficultyId,
    slimeId: SlimeId,
    partyCount?: number
  ) => void;
}

type LobbyTab = 'slimes' | 'forge' | 'deck' | 'shop' | 'deploy';

const SlimePortrait: React.FC<{ slimeId: SlimeId; evoStage: 1 | 2 | 3; size?: number }> = ({
  slimeId,
  evoStage,
  size = 96,
}) => {
  const ref = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    let raf = 0;
    const render = (t: number) => {
      if (ref.current) {
        drawSlimePreviewToCanvas(ref.current, slimeId, evoStage, t / 1000);
      }
      raf = requestAnimationFrame(render);
    };
    raf = requestAnimationFrame(render);
    return () => cancelAnimationFrame(raf);
  }, [slimeId, evoStage]);

  return (
    <canvas
      ref={ref}
      width={size}
      height={size}
      className="pixel-canvas block mx-auto"
      style={{ width: size, height: size }}
    />
  );
};

export const Lobby: React.FC<LobbyProps> = ({
  save,
  notice,
  onClearNotice,
  onUpdateSave,
  onToggleMute,
  onUpdateSettings,
  onStartGame,
}) => {
  const [tab, setTab] = useState<LobbyTab>('slimes');
  const [previewEvo, setPreviewEvo] = useState<1 | 2 | 3>(1);
  const [focusedSlime, setFocusedSlime] = useState<SlimeId>(save.selectedSlime);
  const [backupOpen, setBackupOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [exportCode, setExportCode] = useState('');
  const [importInput, setImportInput] = useState('');
  const [backupMsg, setBackupMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [copied, setCopied] = useState(false);
  const [joinCode, setJoinCode] = useState('');
  const [coopStatus, setCoopStatus] = useState<CoopStatus>(() => coopPeer.getStatus());
  const [coopBusy, setCoopBusy] = useState(false);
  const [qaOpen, setQaOpen] = useState(false);
  const [adminUnlocked, setAdminUnlocked] = useState<boolean>(() => isAdminSessionActive());
  const [adminAuthOpen, setAdminAuthOpen] = useState(false);
  const logoClickCountRef = useRef(0);
  const logoLastClickRef = useRef(0);
  const [playModeChoice, setPlayModeChoice] = useState<'solo' | 'coop'>(() =>
    coopPeer.getStatus().role !== 'solo' ? 'coop' : 'solo'
  );
  const [deckWarning, setDeckWarning] = useState<string | null>(null);
  const [disbandBanner, setDisbandBanner] = useState<string | null>(notice ?? null);

  useEffect(() => {
    if (notice) {
      setDisbandBanner(notice);
      onClearNotice?.();
      const t = window.setTimeout(() => setDisbandBanner(null), 5500);
      return () => window.clearTimeout(t);
    }
  }, [notice, onClearNotice]);

  const deckComplete =
    save.deckActives.length === DECK_ACTIVE_LIMIT &&
    save.deckPassives.length === DECK_PASSIVE_LIMIT;

  const partyMembers = coopStatus.partyMembers ?? coopStatus.members;
  const connectedGuests = partyMembers.filter((m) => !m.isHost);
  const allGuestsReady = connectedGuests.length >= 1 && connectedGuests.every((g) => g.isReady);
  const inCoopRoom = coopStatus.role !== 'solo';
  const partyScaling = getPartyScaling(inCoopRoom ? partyMembers.length : 1);

  const handleTitleLogoClick = () => {
    const now = Date.now();
    if (now - logoLastClickRef.current > 1500) {
      logoClickCountRef.current = 1;
    } else {
      logoClickCountRef.current += 1;
    }
    logoLastClickRef.current = now;

    if (logoClickCountRef.current >= 5) {
      logoClickCountRef.current = 0;
      logoLastClickRef.current = 0;
      if (isAdminSessionActive()) {
        setAdminUnlocked(true);
        setQaOpen(true);
        soundEngine.playClick();
      } else {
        setAdminAuthOpen(true);
      }
    }
  };

  useEffect(() => {
    soundEngine.setMuted(save.muted);
    soundEngine.startBgm('lobby');
    const unsubStatus = coopPeer.onStatus(setCoopStatus);
    const unsubMsg = coopPeer.onMessage((msg) => {
      if (msg.type === 'start_game') {
        soundEngine.playClick();
        onStartGame('guest', msg.stageId, msg.difficulty, save.selectedSlime, msg.partyCount);
      } else if (msg.type === 'RETURN_TO_LOBBY_KEEP_PARTY') {
        setPlayModeChoice('coop');
        setDisbandBanner('파티를 유지한 채 모두 로비로 이동했습니다! (준비 상태를 다시 확인하세요)');
        window.setTimeout(() => setDisbandBanner(null), 5500);
      } else if (msg.type === 'disband_room') {
        soundEngine.playPlayerHurt();
        coopPeer.disconnect();
        setDisbandBanner('방장이 파티를 해산하여 모두 로비로 이동했습니다.');
        window.setTimeout(() => setDisbandBanner(null), 5500);
      }
    });
    return () => {
      unsubStatus();
      unsubMsg();
    };
  }, [save.muted, save.selectedSlime, onStartGame]);

  const activeSlimeDef = SLIME_MAP[focusedSlime];
  const isFocusedUnlocked = save.unlockedSlimes.includes(focusedSlime);

  const canUnlockSlime = (id: SlimeId): boolean => {
    const def = SLIME_MAP[id];
    if (save.unlockedSlimes.includes(id)) return false;
    if (id === 'goblin') return save.gold >= (def.unlockCost ?? 5000);
    if (id === 'gambler') return save.gold >= (def.unlockCost ?? 12000);
    if (id === 'mecha') return save.gold >= (def.unlockCost ?? 30000) && save.stats.stage3BossClear;
    if (id === 'alchemist') return save.stats.stage1BossHalfHpClear;
    if (id === 'golem') return save.stats.stage2BossLowHitClear;
    if (id === 'mirror') return save.stats.projectilesEvadedOrDestroyed >= 30;
    if (id === 'necro') return save.stats.fallenKnightsDefeated >= 50;
    return false;
  };

  const handleUnlockSlime = (id: SlimeId) => {
    const def = SLIME_MAP[id];
    if (!canUnlockSlime(id)) return;
    soundEngine.playEvolution();
    const cost = def.unlockCost ?? 0;
    onUpdateSave({
      ...save,
      gold: Math.max(0, save.gold - cost),
      unlockedSlimes: [...save.unlockedSlimes, id],
      selectedSlime: id,
    });
    coopPeer.updateMySlime(id);
  };

  const handleSelectSlime = (id: SlimeId) => {
    soundEngine.playClick();
    setFocusedSlime(id);
    if (save.unlockedSlimes.includes(id)) {
      onUpdateSave({ ...save, selectedSlime: id });
      coopPeer.updateMySlime(id);
    }
  };

  const handleBuyUpgrade = (key: UpgradeKey) => {
    const def = GOLD_UPGRADES.find((u) => u.key === key)!;
    const lv = save.upgrades[key];
    if (lv >= def.maxLevel) return;
    const cost = getUpgradeCost(key, lv);
    if (save.gold < cost) return;
    soundEngine.playCoin();
    onUpdateSave({
      ...save,
      gold: save.gold - cost,
      upgrades: {
        ...save.upgrades,
        [key]: lv + 1,
      },
    });
  };

  const handleToggleMute = () => {
    onToggleMute();
  };

  const handleQaUnlockAll = () => {
    soundEngine.playEvolution();
    onUpdateSave({
      ...save,
      unlockedSlimes: SLIMES.map((s) => s.id),
      unlockedStages: [1, 2, 3, 4, 5, 6, 7, 8],
    });
  };

  const handleQaAddGold = () => {
    soundEngine.playCoin();
    onUpdateSave({
      ...save,
      gold: save.gold + 50000,
    });
  };

  const handleQaUnlockAllShopSkills = () => {
    soundEngine.playEvolution();
    onUpdateSave({
      ...save,
      unlockedShopSkills: [...SHOP_SKILL_IDS],
    });
  };

  const openBackupModal = () => {
    soundEngine.playClick();
    setExportCode(exportSaveCode(save));
    setImportInput('');
    setBackupMsg(null);
    setCopied(false);
    setBackupOpen(true);
  };

  const handleCopyCode = async () => {
    try {
      await navigator.clipboard.writeText(exportCode);
      setCopied(true);
      soundEngine.playCoin();
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      setBackupMsg({ ok: false, text: '클립보드 복사에 실패했습니다. 직접 드래그해 복사하세요.' });
    }
  };

  const handleImportCode = () => {
    const result = importSaveCode(importInput);
    if (!result.ok) {
      soundEngine.playPlayerHurt();
      setBackupMsg({ ok: false, text: result.error });
      return;
    }
    soundEngine.playEvolution();
    onUpdateSave(result.data);
    setFocusedSlime(result.data.selectedSlime);
    setExportCode(exportSaveCode(result.data));
    setBackupMsg({ ok: true, text: '세이브 데이터를 성공적으로 불러왔습니다!' });
  };

  const handleHostRoom = async () => {
    soundEngine.unlock();
    soundEngine.playClick();
    setCoopBusy(true);
    try {
      await coopPeer.hostRoom(save.selectedSlime);
    } catch {
      // status shows error
    } finally {
      setCoopBusy(false);
    }
  };

  const handleJoinRoom = async () => {
    soundEngine.unlock();
    soundEngine.playClick();
    setCoopBusy(true);
    try {
      await coopPeer.joinRoom(joinCode, save.selectedSlime);
    } catch {
      // status shows error
    } finally {
      setCoopBusy(false);
    }
  };

  const handleStartGame = (launchMode: CoopRole) => {
    const mode = launchMode === 'solo' ? 'SOLO' : 'COOP';
    if (mode === 'COOP' && !allGuestsReady) return;
    if (launchMode === 'guest') return;
    if (launchMode === 'solo' && inCoopRoom) return;
    if (!deckComplete) {
      soundEngine.unlock();
      soundEngine.playPlayerHurt();
      setDeckWarning(
        `스킬 편성이 미완료입니다! (액티브 ${save.deckActives.length}/${DECK_ACTIVE_LIMIT}, 패시브 ${save.deckPassives.length}/${DECK_PASSIVE_LIMIT})`
      );
      setTab('deck');
      window.setTimeout(() => setDeckWarning(null), 3200);
      return;
    }
    soundEngine.unlock();
    soundEngine.playLevelUp();
    if (launchMode === 'host') {
      if (!coopStatus.connected || !allGuestsReady) return;
      const lockedPartyCount = Math.max(2, Math.min(4, partyMembers.length));
      coopPeer.sendStartGame(save.selectedStage, save.selectedDifficulty, save.selectedSlime, lockedPartyCount);
      onStartGame(launchMode, save.selectedStage, save.selectedDifficulty, save.selectedSlime, lockedPartyCount);
      return;
    }
    onStartGame(launchMode, save.selectedStage, save.selectedDifficulty, save.selectedSlime, 1);
  };
  const handleLaunch = handleStartGame;

  const currentStage = STAGES.find((s) => s.id === save.selectedStage) ?? STAGES[0];
  const currentDiff = DIFFICULTIES.find((d) => d.id === save.selectedDifficulty) ?? DIFFICULTIES[1];
  const selectedSlimeDef = SLIME_MAP[save.selectedSlime];

  const getProgressText = (id: SlimeId): string => {
    switch (id) {
      case 'alchemist':
        return save.stats.stage1BossHalfHpClear ? '달성 완료' : '미달성';
      case 'golem':
        return save.stats.stage2BossLowHitClear ? '달성 완료' : '미달성';
      case 'mirror':
        return `${save.stats.projectilesEvadedOrDestroyed} / 30`;
      case 'necro':
        return `${save.stats.fallenKnightsDefeated} / 50`;
      case 'mecha':
        return `보스3: ${save.stats.stage3BossClear ? 'O' : 'X'} · ${save.gold.toLocaleString()} / 30,000G`;
      default:
        return '';
    }
  };

  return (
    <div
      className="min-h-screen w-full pixel-meadow-bg text-[#fefce8] flex flex-col"
      onClick={() => soundEngine.unlock()}
    >
      {/* Ornate 16-bit Pixel Top Bar */}
      <header className="w-full border-b-[4px] border-[#11131a] bg-[#17231e] shadow-[inset_0_-3px_0_#d97706,0_4px_0_#11131a] px-6 py-3 flex items-center justify-between gap-4">
        <div
          onClick={handleTitleLogoClick}
          className="flex items-center gap-3 shrink-0 select-none cursor-default"
        >
          <div className="w-10 h-10 bg-[#0e1513] border-[3px] border-[#11131a] shadow-[inset_0_0_0_2px_#fbbf24] flex items-center justify-center">
            <SlimePortrait slimeId={save.selectedSlime} evoStage={1} size={32} />
          </div>
          <h1 className="text-xl md:text-2xl tracking-wider text-[#fde047] whitespace-nowrap pixel-text-outline">
            슬라임 서바이버
          </h1>
        </div>

        <nav className="flex items-center gap-1.5 shrink-0">
          {(
            [
              { id: 'slimes', label: '슬라임 연구소' },
              { id: 'forge', label: '코어 제련소' },
              { id: 'deck', label: '🎒 스킬 편성' },
              { id: 'shop', label: '🎰 스킬 상점' },
              { id: 'deploy', label: '출격 설정' },
            ] as const
          ).map((item) => (
            <button
              key={item.id}
              onClick={() => {
                soundEngine.playClick();
                setTab(item.id);
              }}
              className={`relative pixel-btn px-3 py-2 text-xs xl:text-sm whitespace-nowrap shrink-0 cursor-pointer ${
                tab === item.id
                  ? 'text-[#fefce8] bg-[#16a34a]'
                  : 'text-[#cbd5e1] bg-[#1c2432]'
              }`}
            >
              {item.label}
              {item.id === 'deck' && !deckComplete && (
                <span className="ml-1 px-1 py-0 bg-[#ef4444] border border-[#11131a] text-[#fefce8] text-[9px] tabular-nums">
                  {save.deckActives.length + save.deckPassives.length}/10
                </span>
              )}
            </button>
          ))}
        </nav>

        <div className="flex items-center gap-2 shrink-0">
          <div className="px-3 py-1.5 bg-[#0e131b] border-[3px] border-[#11131a] shadow-[inset_0_0_0_2px_#d97706] text-[#fde047] text-sm tabular-nums whitespace-nowrap pixel-text-outline-sm">
            {save.gold.toLocaleString()} G
          </div>
          <button
            onClick={openBackupModal}
            className="pixel-btn bg-[#1c2432] text-[#fef3c7] px-2.5 py-1.5 text-xs whitespace-nowrap cursor-pointer"
          >
            💾 백업
          </button>
          <button
            onClick={() => {
              soundEngine.playClick();
              setSettingsOpen(true);
            }}
            aria-label="설정"
            className="pixel-btn bg-[#1c2432] text-[#fde047] px-2.5 py-1.5 text-xs whitespace-nowrap flex items-center gap-1 cursor-pointer"
          >
            <Settings size={14} />
            설정
          </button>
          <button
            onClick={handleToggleMute}
            aria-label={save.muted ? '소리 켜기' : '음소거'}
            className="pixel-btn bg-[#1c2432] text-[#fef3c7] p-2 cursor-pointer"
          >
            {save.muted ? <VolumeX size={16} /> : <Volume2 size={16} />}
          </button>
          {adminUnlocked && (
            <button
              onClick={() => {
                soundEngine.playClick();
                setQaOpen((prev) => !prev);
              }}
              aria-label="관리자 패널"
              className={`pixel-btn px-2.5 py-1.5 text-xs whitespace-nowrap cursor-pointer ${
                qaOpen
                  ? 'bg-[#6b21a8] text-[#fde047]'
                  : 'bg-[#1e1b4b] text-[#fde047]'
              }`}
            >
              👑 ADMIN
            </button>
          )}
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 max-w-[1360px] w-full mx-auto px-6 py-6 flex flex-col gap-6">
        {/* TAB 1: SLIME LAB */}
        {tab === 'slimes' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* Left: 8 Slimes Grid */}
            <div className="lg:col-span-7 grid grid-cols-2 sm:grid-cols-4 gap-3.5">
              {SLIMES.map((s) => {
                const unlocked = save.unlockedSlimes.includes(s.id);
                const selected = save.selectedSlime === s.id;
                const focused = focusedSlime === s.id;
                const unlockable = canUnlockSlime(s.id);
                return (
                  <button
                    key={s.id}
                    onClick={() => handleSelectSlime(s.id)}
                    className={`p-3 flex flex-col items-center gap-2 cursor-pointer transition-transform hover:-translate-y-0.5 text-center relative bg-[#1c2432] ${
                      selected
                        ? 'pixel-selected-gold bg-[#26291a] -translate-y-0.5'
                        : focused
                          ? 'pixel-unselected-slate bg-[#1a243d] opacity-95'
                          : 'pixel-unselected-slate opacity-75 hover:opacity-100'
                    }`}
                  >
                    {selected && (
                      <span className="absolute top-1.5 left-1.5 px-1.5 py-0.5 bg-[#facc15] border-2 border-[#11131a] text-[#11131a] text-[9px] leading-none whitespace-nowrap">
                        ✔ 선택됨
                      </span>
                    )}
                    {!unlocked && (
                      <div className="absolute top-2 right-2 text-[#94a3b8]">
                        <Lock size={14} />
                      </div>
                    )}
                    <div className={unlocked ? 'mt-2' : 'opacity-45 grayscale mt-2'}>
                      <SlimePortrait slimeId={s.id} evoStage={1} size={68} />
                    </div>
                    <div className={`text-sm whitespace-nowrap truncate w-full ${selected ? 'text-[#fef08a]' : 'text-[#f8fafc]'}`}>
                      {s.name}
                    </div>
                    <div
                      className={`text-[10px] px-1.5 py-0.5 border whitespace-nowrap ${
                        s.difficultyRating === 'EASY'
                          ? 'text-[#22c55e] border-[#22c55e]/80 bg-[#052e16]/80'
                          : s.difficultyRating === 'NORMAL'
                            ? 'text-[#eab308] border-[#eab308]/80 bg-[#422006]/80'
                            : 'text-[#ef4444] border-[#ef4444]/80 bg-[#450a0a]/80'
                      }`}
                    >
                      {s.difficultyLabel}
                    </div>
                    <p className="text-[10px] text-[#cbd5e1] leading-snug line-clamp-2 min-h-[28px]">
                      {s.difficultyReason}
                    </p>
                    <div className={`text-[10px] whitespace-nowrap ${selected ? 'text-[#facc15]' : 'text-[#94a3b8]'}`}>
                      {selected
                        ? '출격 선택됨'
                        : unlocked
                          ? s.coreName
                          : unlockable
                            ? '해금 가능!'
                            : s.unlockCost
                              ? `${s.unlockCost.toLocaleString()}G`
                              : '조건 잠김'}
                    </div>
                  </button>
                );
              })}
            </div>

            {/* Right: Focused Slime Details & 3-Stage Evolution Preview */}
            <section className="lg:col-span-5 pixel-panel p-6 flex flex-col gap-5">
              <div className="flex items-start justify-between gap-4 border-b-2 border-[#252f4a] pb-4">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="text-2xl text-[#f8fafc]">{activeSlimeDef.name}</h2>
                    <span
                      className={`text-[11px] px-2 py-0.5 border whitespace-nowrap ${
                        activeSlimeDef.difficultyRating === 'EASY'
                          ? 'text-[#22c55e] border-[#22c55e] bg-[#052e16]/80'
                          : activeSlimeDef.difficultyRating === 'NORMAL'
                            ? 'text-[#eab308] border-[#eab308] bg-[#422006]/80'
                            : 'text-[#ef4444] border-[#ef4444] bg-[#450a0a]/80'
                      }`}
                    >
                      조작 난이도 {activeSlimeDef.difficultyLabel}
                    </span>
                  </div>
                  <p className="text-xs text-[#94a3b8] mt-1">
                    {activeSlimeDef.title} · 코어: {activeSlimeDef.coreName}
                  </p>
                  <p className="text-xs text-[#cbd5e1] mt-1">{activeSlimeDef.difficultyReason}</p>
                </div>
                <div className="text-right text-xs tabular-nums text-[#cbd5e1] shrink-0">
                  <div>HP {activeSlimeDef.baseHp + save.upgrades.maxHp * 15}</div>
                  <div>SPD {activeSlimeDef.baseSpeed}</div>
                </div>
              </div>

              {/* 3-Stage Evolution Interactive Preview */}
              <div className="bg-[#0e1320] border-2 border-[#242f4b] p-4 flex flex-col items-center gap-3">
                <div className="flex items-center gap-2">
                  {([1, 2, 3] as const).map((stg) => (
                    <button
                      key={stg}
                      onClick={() => {
                        soundEngine.playClick();
                        setPreviewEvo(stg);
                      }}
                      className={`px-3 py-1 text-xs cursor-pointer border-2 ${
                        previewEvo === stg
                          ? 'bg-[#1e3a5f] border-[#38bdf8] text-[#e0f2fe]'
                          : 'bg-[#141a2b] border-[#2e3856] text-[#94a3b8]'
                      }`}
                    >
                      {stg}단계 진화
                    </button>
                  ))}
                </div>
                <div className="py-1">
                  <SlimePortrait slimeId={activeSlimeDef.id} evoStage={previewEvo} size={116} />
                </div>
                <div className="text-center text-xs leading-relaxed">
                  <div className="text-[#facc15] mb-1">
                    {previewEvo === 1
                      ? `${activeSlimeDef.name} (기본)`
                      : previewEvo === 2
                        ? activeSlimeDef.evolution.stage2Name
                        : activeSlimeDef.evolution.stage3Name}
                  </div>
                  <div className="text-[#cbd5e1]">
                    {previewEvo === 1
                      ? activeSlimeDef.signatureDesc
                      : previewEvo === 2
                        ? activeSlimeDef.evolution.stage2Desc
                        : activeSlimeDef.evolution.stage3Desc}
                  </div>
                  <div className="text-[#38bdf8] mt-1.5">
                    진화 조건 ({activeSlimeDef.evolution.conditionLabel}): {activeSlimeDef.evolution.stage2Target} → {activeSlimeDef.evolution.stage3Target}
                  </div>
                </div>
              </div>

              <div className="space-y-2 text-xs leading-relaxed">
                <div>
                  <span className="text-[#facc15]">고유 무기: </span>
                  <span className="text-[#f1f5f9]">{activeSlimeDef.signatureName}</span>
                </div>
                <div className="text-[#94a3b8]">{activeSlimeDef.passiveDesc}</div>
                {!isFocusedUnlocked && (
                  <div className="pt-2 border-t-2 border-[#252f4a] text-[#fbbf24]">
                    해금 조건: {activeSlimeDef.unlockDesc}
                    {getProgressText(activeSlimeDef.id) && (
                      <span className="text-[#94a3b8] ml-2">({getProgressText(activeSlimeDef.id)})</span>
                    )}
                  </div>
                )}
              </div>

              <div className="flex gap-3 pt-1">
                {isFocusedUnlocked ? (
                  <>
                    <button
                      onClick={() => {
                        soundEngine.playClick();
                        onUpdateSave({ ...save, selectedSlime: activeSlimeDef.id });
                        coopPeer.updateMySlime(activeSlimeDef.id);
                      }}
                      className={`pixel-btn flex-1 py-3 text-sm cursor-pointer ${
                        save.selectedSlime === activeSlimeDef.id
                          ? 'bg-[#0284c7] text-white'
                          : 'bg-[#1e293b] text-[#e2e8f0]'
                      }`}
                    >
                      {save.selectedSlime === activeSlimeDef.id ? '선택 완료' : '이 슬라임 선택'}
                    </button>
                    <button
                      onClick={() => {
                        soundEngine.playClick();
                        setTab('deploy');
                      }}
                      className="pixel-btn flex-1 py-3 text-sm bg-[#22c55e] text-[#052e16] cursor-pointer"
                    >
                      출격 설정 →
                    </button>
                  </>
                ) : (
                  <button
                    disabled={!canUnlockSlime(activeSlimeDef.id)}
                    onClick={() => handleUnlockSlime(activeSlimeDef.id)}
                    className={`pixel-btn w-full py-3 text-sm ${
                      canUnlockSlime(activeSlimeDef.id)
                        ? 'bg-[#eab308] text-[#1c1917] cursor-pointer'
                        : 'bg-[#1e293b] text-[#64748b] cursor-not-allowed'
                    }`}
                  >
                    {canUnlockSlime(activeSlimeDef.id)
                      ? activeSlimeDef.unlockCost
                        ? `${activeSlimeDef.unlockCost.toLocaleString()}G로 해금하기`
                        : '업적 해금 수령!'
                      : '해금 조건 미달성'}
                  </button>
                )}
              </div>
            </section>
          </div>
        )}

        {/* TAB 2: CORE FORGE (GOLD UPGRADES ONLY IN LOBBY) */}
        {tab === 'forge' && (
          <section className="flex flex-col gap-5">
            <div className="flex items-end justify-between border-b-2 border-[#252f4a] pb-3">
              <div>
                <h2 className="text-2xl text-[#facc15]">코어 제련소 (영구 강화)</h2>
                <p className="text-xs text-[#94a3b8] mt-1">
                  전투 중 획득한 골드는 오직 로비의 제련소에서만 사용할 수 있으며 자동 저장됩니다.
                </p>
              </div>
              <div className="text-sm text-[#facc15] tabular-nums">
                보유 골드: {save.gold.toLocaleString()} G
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {GOLD_UPGRADES.map((up) => {
                const lv = save.upgrades[up.key];
                const isMax = lv >= up.maxLevel;
                const cost = getUpgradeCost(up.key, lv);
                const affordable = save.gold >= cost && !isMax;
                const pct = Math.min(100, (lv / up.maxLevel) * 100);
                return (
                  <div key={up.key} className="pixel-panel p-5 flex flex-col justify-between gap-4">
                    <div>
                      <div className="flex items-center justify-between gap-2">
                        <h3 className="text-lg text-[#f8fafc]">{up.name}</h3>
                        <span className="text-xs text-[#38bdf8] tabular-nums">
                          Lv.{lv} / {up.maxLevel}
                        </span>
                      </div>
                      <p className="text-xs text-[#94a3b8] mt-1.5">{up.desc}</p>
                      <div className="text-sm text-[#4ade80] mt-2 tabular-nums">
                        현재 효과: {up.formatBonus(lv)}
                      </div>
                      {/* Pixel progress bar */}
                      <div className="w-full h-3 bg-[#0b0e17] border-2 border-[#2e3856] mt-3">
                        <div
                          className="h-full bg-[#38bdf8] transition-all duration-150"
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </div>
                    <button
                      disabled={!affordable}
                      onClick={() => handleBuyUpgrade(up.key)}
                      className={`pixel-btn w-full py-2.5 text-sm tabular-nums ${
                        isMax
                          ? 'bg-[#1e293b] text-[#4ade80] cursor-default'
                          : affordable
                            ? 'bg-[#eab308] text-[#1c1917] cursor-pointer'
                            : 'bg-[#1e293b] text-[#64748b] cursor-not-allowed'
                      }`}
                    >
                      {isMax ? '최대 강화 완료' : `강화하기 (${cost.toLocaleString()}G)`}
                    </button>
                  </div>
                );
              })}
            </div>
          </section>
        )}

        {/* TAB 3: STAGE, DIFFICULTY & CO-OP DEPLOY */}
        {tab === 'deploy' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* Left: Stages & Difficulty */}
            <div className="lg:col-span-8 flex flex-col gap-6">
              {/* Stage Selector */}
              <section className="flex flex-col gap-3">
                <h2 className="text-xl text-[#f8fafc]">1. 스테이지 선택</h2>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  {STAGES.map((stg) => {
                    const unlocked = save.unlockedStages.includes(stg.id);
                    const selected = save.selectedStage === stg.id;
                    return (
                      <button
                        key={stg.id}
                        disabled={!unlocked}
                        onClick={() => {
                          soundEngine.playClick();
                          onUpdateSave({ ...save, selectedStage: stg.id });
                        }}
                        className={`relative p-4 text-left flex flex-col gap-2 transition-transform bg-[#171d29] ${
                          !unlocked
                            ? 'pixel-unselected-slate opacity-40 cursor-not-allowed'
                            : selected
                              ? 'pixel-selected-gold bg-[#26291a] -translate-y-0.5 cursor-pointer'
                              : 'pixel-unselected-slate opacity-75 hover:opacity-100 cursor-pointer'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className={`text-base ${selected ? 'text-[#fef08a]' : 'text-[#f8fafc]'}`}>
                            STAGE {stg.id} · {stg.name}
                          </span>
                          {selected ? (
                            <span className="px-1.5 py-0.5 bg-[#facc15] border-2 border-[#11131a] text-[#11131a] text-[10px] leading-none whitespace-nowrap shrink-0">
                              ✔ 선택됨
                            </span>
                          ) : (
                            !unlocked && <Lock size={14} className="text-[#94a3b8] shrink-0" />
                          )}
                        </div>
                        <div className="flex items-center gap-2">
                          <span className="w-4 h-4 border-2 border-[#11131a] shrink-0" style={{ background: stg.tileA }} />
                          <span className="text-xs text-[#94a3b8] truncate">
                            보스: {stg.boss.name} · 클리어 +{stg.clearBonusGold.toLocaleString()}G
                          </span>
                        </div>
                        <div className="text-[11px] text-[#cbd5e1]">
                          출현: {stg.enemies.map((e) => e.name).join(' / ')}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </section>

              {/* 4-Tier Difficulty Selector */}
              <section className="flex flex-col gap-3">
                <h2 className="text-xl text-[#f8fafc]">2. 난이도 선택</h2>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3.5">
                  {DIFFICULTIES.map((diff) => {
                    const selected = save.selectedDifficulty === diff.id;
                    return (
                      <button
                        key={diff.id}
                        onClick={() => {
                          soundEngine.playClick();
                          onUpdateSave({ ...save, selectedDifficulty: diff.id });
                        }}
                        style={{
                          backgroundColor: diff.bgColor,
                          color: diff.color,
                        }}
                        className={`relative p-3.5 text-left cursor-pointer flex flex-col gap-1.5 ${
                          selected
                            ? 'pixel-selected-gold -translate-y-0.5 opacity-100'
                            : 'pixel-unselected-slate opacity-65 hover:opacity-95'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-1">
                          <span className="text-sm font-bold tracking-wide pixel-text-outline-sm">{diff.label}</span>
                          {selected ? (
                            <span className="px-1 py-0.5 bg-[#facc15] border-2 border-[#11131a] text-[#11131a] text-[9px] leading-none whitespace-nowrap">
                              ✔ 선택됨
                            </span>
                          ) : (
                            <span className="text-[11px] opacity-90 pixel-text-outline-sm">{diff.koreanLabel}</span>
                          )}
                        </div>
                        <div className="text-[11px] text-[#fefce8] leading-snug">
                          {diff.desc}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </section>
            </div>

            {/* Right: Live 60fps Diorama Preview + SOLO / CO-OP */}
            <aside className="lg:col-span-4 pixel-panel p-5 flex flex-col gap-4">
              {/* Dynamic Difficulty Framed Animated Stage Diorama */}
              <div
                className={`relative overflow-hidden bg-[#0b0d17] ${
                  currentDiff.id === 'NIGHTMARE' ? 'nightmare-diorama-border' : ''
                }`}
                style={
                  currentDiff.id === 'NIGHTMARE'
                    ? undefined
                    : {
                        border: `4px solid ${
                          currentDiff.id === 'EASY'
                            ? '#22c55e'
                            : currentDiff.id === 'NORMAL'
                              ? '#eab308'
                              : '#ef4444'
                        }`,
                        boxShadow:
                          currentDiff.id === 'HARD'
                            ? 'inset 0 0 0 2px #fca5a5, 0 0 12px rgba(239, 68, 68, 0.5), 0 5px 0 0 #11131a'
                            : currentDiff.id === 'EASY'
                              ? 'inset 0 0 0 2px #bbf7d0, 0 5px 0 0 #11131a'
                              : 'inset 0 0 0 2px #fef08a, 0 5px 0 0 #11131a',
                      }
                }
              >
                <DeploymentDioramaCanvas
                  stageId={currentStage.id}
                  difficulty={currentDiff.id}
                  slimeId={selectedSlimeDef.id}
                  partyMembers={inCoopRoom ? partyMembers : undefined}
                  lowSpec={save.settings.lowSpecMode}
                />
                {/* Crisp top corner stage & difficulty chips */}
                <div className="absolute top-2 left-2 px-1.5 py-0.5 bg-[#11131a]/85 border-2 border-[#facc15] text-[#fef08a] text-[10px]">
                  STAGE {currentStage.id} · {currentStage.name}
                </div>
                <div
                  className="absolute top-2 right-2 px-1.5 py-0.5 bg-[#11131a]/90 border-2 text-[10px]"
                  style={{ borderColor: currentDiff.color, color: currentDiff.color }}
                >
                  {currentDiff.label}
                </div>
                <div className="absolute bottom-2 left-2 right-2 flex items-center justify-between text-[10px] px-1.5 py-0.5 bg-[#11131a]/80 border border-[#334155]">
                  <span className="text-[#f8fafc]">
                    {inCoopRoom ? `${partyMembers.length}인 파티 대기 중` : selectedSlimeDef.name}
                  </span>
                  <span className="text-[#facc15] tabular-nums">골드 {currentDiff.goldMult}x</span>
                </div>
              </div>

              {/* Play Mode Selector with unmistakable Bright Yellow Selection Border */}
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => {
                    soundEngine.playClick();
                    setPlayModeChoice('solo');
                  }}
                  className={`relative py-2 px-2 text-xs flex flex-col items-center justify-center gap-0.5 cursor-pointer bg-[#142a1e] ${
                    playModeChoice === 'solo' && coopStatus.role === 'solo'
                      ? 'pixel-selected-gold text-[#fef08a]'
                      : 'pixel-unselected-slate text-[#cbd5e1] opacity-70 hover:opacity-100'
                  }`}
                >
                  <span className="flex items-center gap-1">
                    <Swords size={13} />
                    솔로
                  </span>
                  {playModeChoice === 'solo' && coopStatus.role === 'solo' && (
                    <span className="text-[9px] text-[#facc15]">✔ 선택됨</span>
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    soundEngine.playClick();
                    setPlayModeChoice('coop');
                  }}
                  className={`relative py-2 px-2 text-xs flex flex-col items-center justify-center gap-0.5 cursor-pointer bg-[#14223a] ${
                    playModeChoice === 'coop' || coopStatus.role !== 'solo'
                      ? 'pixel-selected-gold text-[#fef08a]'
                      : 'pixel-unselected-slate text-[#cbd5e1] opacity-70 hover:opacity-100'
                  }`}
                >
                  <span className="flex items-center gap-1">
                    <Users size={13} />
                    멀티 협동
                  </span>
                  {(playModeChoice === 'coop' || coopStatus.role !== 'solo') && (
                    <span className="text-[9px] text-[#facc15]">✔ 선택됨</span>
                  )}
                </button>
              </div>

              {!deckComplete && (
                <div className="px-3 py-2 bg-[#450a0a] border-2 border-[#ef4444] text-[11px] text-[#fecaca] leading-snug">
                  ⚠️ 출격 덱 미완료: 액티브 {save.deckActives.length}/{DECK_ACTIVE_LIMIT} · 패시브{' '}
                  {save.deckPassives.length}/{DECK_PASSIVE_LIMIT}
                  <button
                    type="button"
                    onClick={() => {
                      soundEngine.playClick();
                      setTab('deck');
                    }}
                    className="block mt-1 underline text-[#fde047] cursor-pointer"
                  >
                    🎒 스킬 편성으로 이동하기
                  </button>
                </div>
              )}

              {!inCoopRoom && (
                <button
                  onClick={() => handleLaunch('solo')}
                  className={`pixel-btn w-full py-3.5 text-base flex items-center justify-center gap-2 cursor-pointer ${
                    deckComplete ? 'bg-[#22c55e] text-[#052e16]' : 'bg-[#334155] text-[#cbd5e1]'
                  }`}
                >
                  <Swords size={18} />
                  {deckComplete ? '솔로 출격 (SOLO)' : '스킬 편성 필요 (출격 불가)'}
                </button>
              )}

              {/* Co-op Multiplayer Section */}
              <div
                className={`border-t-2 pt-3 flex flex-col gap-3 ${
                  playModeChoice === 'coop' || coopStatus.role !== 'solo'
                    ? 'border-[#facc15]'
                    : 'border-[#252f4a] opacity-85'
                }`}
              >
                <div className="flex items-center gap-2 text-sm text-[#38bdf8]">
                  <Users size={16} />
                  <span>멀티 협동 (WebRTC P2P)</span>
                </div>
                <p className="text-[11px] text-[#94a3b8] leading-relaxed">
                  같은 적·보스를 실시간으로 공유합니다. 쓰러진 동료는 유령 슬라임이 되며 70px 내에서 2초 대기 시 부활합니다.
                </p>

                {coopStatus.role === 'solo' ? (
                  <>
                    <button
                      disabled={coopBusy}
                      onClick={handleHostRoom}
                      className="pixel-btn w-full py-2.5 bg-[#0284c7] text-white text-sm cursor-pointer disabled:opacity-50"
                    >
                      {coopBusy ? '생성 중...' : '방 만들기 (4자리 코드)'}
                    </button>
                    <div className="flex gap-2">
                      <input
                        type="text"
                        maxLength={4}
                        value={joinCode}
                        onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
                        placeholder="코드 4자리"
                        className="flex-1 bg-[#0b0e17] border-2 border-[#334066] px-3 py-2 text-sm text-center tracking-widest uppercase text-[#f8fafc] focus:outline-none focus:border-[#38bdf8]"
                      />
                      <button
                        disabled={coopBusy || joinCode.length !== 4}
                        onClick={handleJoinRoom}
                        className="pixel-btn px-4 py-2 bg-[#7c3aed] text-white text-sm cursor-pointer disabled:opacity-50"
                      >
                        입장
                      </button>
                    </div>
                  </>
                ) : (
                  <div className="bg-[#0e1320] border-2 border-[#38bdf8] p-3 flex flex-col gap-2.5 text-xs">
                    <div className="flex items-center justify-between">
                      <span className="text-[#94a3b8]">
                        {coopStatus.role === 'host' ? '방장(HOST)' : '참가자(GUEST)'}
                      </span>
                      <span className="text-[#facc15] text-base tracking-widest tabular-nums">
                        {coopStatus.roomCode}
                      </span>
                    </div>
                    <div className="flex flex-col gap-1.5 border-t border-b border-[#252f4a] py-2">
                      <div className="text-[#e2e8f0] flex items-center justify-between text-[11px] tabular-nums">
                        <span>파티원 ({partyMembers.length}/4)</span>
                        {connectedGuests.length > 0 && (
                          <span className={allGuestsReady ? 'text-[#4ade80]' : 'text-[#fbbf24]'}>
                            준비 {connectedGuests.filter((g) => g.isReady).length}/{connectedGuests.length}
                          </span>
                        )}
                      </div>
                      <div className="px-2 py-1 bg-[#1e1b4b] border border-[#6366f1] text-[10px] text-[#e0e7ff] flex flex-wrap items-center justify-between gap-1 tabular-nums">
                        <span className="text-[#fde047]">
                          👥 {partyScaling.partyCount}인 협동 보정: 적 HP {partyScaling.enemyHpMult.toFixed(2)}x
                        </span>
                        <span className="text-[#a5b4fc]">
                          DMG {partyScaling.enemyDmgMult.toFixed(2)}x · 스폰 {partyScaling.spawnCountMult.toFixed(1)}x
                        </span>
                      </div>
                      {partyMembers.map((m) => (
                        <div
                          key={m.id ?? m.peerId}
                          className="flex items-center justify-between gap-2 px-2 py-1 bg-[#141a29] border border-[#252f4a] text-[11px]"
                        >
                          <div className="flex items-center gap-1.5 min-w-0">
                            <span
                              className="w-2 h-2 border border-[#11131a] shrink-0"
                              style={{ backgroundColor: m.color }}
                            />
                            <span className="truncate" style={{ color: m.color }}>
                              {m.nickname}
                            </span>
                            <span className="text-[#94a3b8] truncate">
                              ({SLIME_MAP[m.slimeId].name.replace(' 슬라임', '')})
                            </span>
                          </div>
                          <span
                            className={`px-1 py-0.5 text-[9px] border border-[#11131a] whitespace-nowrap shrink-0 ${
                              m.isHost
                                ? 'bg-[#facc15] text-[#11131a]'
                                : m.isReady
                                  ? 'bg-[#16a34a] text-[#fefce8]'
                                  : 'bg-[#334155] text-[#cbd5e1]'
                            }`}
                          >
                            {m.isHost ? '방장' : m.isReady ? '✔ 준비 완료' : '⏳ 대기 중'}
                          </span>
                        </div>
                      ))}
                    </div>

                    {coopStatus.role === 'host' && (
                      <button
                        disabled={!coopStatus.connected || !allGuestsReady || !deckComplete}
                        onClick={() => handleStartGame('host')}
                        className={`pixel-btn w-full py-2.5 text-sm ${
                          coopStatus.connected && allGuestsReady && deckComplete
                            ? 'bg-[#facc15] text-[#11131a] pixel-selected-gold cursor-pointer'
                            : 'bg-[#334155] text-[#94a3b8] opacity-60 cursor-not-allowed'
                        }`}
                      >
                        {!deckComplete
                          ? '스킬 편성 완료 필요'
                          : !coopStatus.connected || connectedGuests.length < 1
                            ? '동료 접속 대기 중...'
                            : !allGuestsReady
                              ? `팀원 준비 대기 중... (${connectedGuests.filter((g) => g.isReady).length}/${connectedGuests.length})`
                              : '⚔️ 멀티 출격 시작'}
                      </button>
                    )}
                    {coopStatus.role === 'guest' && (
                      <div className="flex flex-col gap-2">
                        <button
                          type="button"
                          disabled={!deckComplete}
                          onClick={() => {
                            soundEngine.playClick();
                            coopPeer.setMyReady(!coopStatus.myReady);
                          }}
                          className={`pixel-btn w-full py-2.5 text-sm cursor-pointer disabled:opacity-50 ${
                            coopStatus.myReady
                              ? 'bg-[#7f1d1d] text-[#fecaca]'
                              : 'bg-[#16a34a] text-[#fefce8]'
                          }`}
                        >
                          {!deckComplete
                            ? '스킬 편성 완료 필요'
                            : coopStatus.myReady
                              ? '✖ 준비 취소'
                              : '✔ 준비 완료'}
                        </button>
                        <div className="text-[#38bdf8] text-center text-[11px]">
                          {coopStatus.myReady
                            ? '방장이 출격을 시작하면 자동으로 진입합니다!'
                            : '준비 완료를 눌러 주세요.'}
                        </div>
                      </div>
                    )}
                    <div className={`grid gap-2 ${coopStatus.role === 'host' ? 'grid-cols-2' : 'grid-cols-1'}`}>
                      <button
                        type="button"
                        onClick={() => {
                          soundEngine.playClick();
                          coopPeer.disconnect();
                        }}
                        className="pixel-btn w-full py-1.5 bg-[#334155] text-[#f1f5f9] text-xs cursor-pointer"
                      >
                        🚪 나만 나가기
                      </button>
                      {coopStatus.role === 'host' && (
                        <button
                          type="button"
                          onClick={() => {
                            soundEngine.playPlayerHurt();
                            coopPeer.disbandAndDisconnect('방장', () => {
                              setDisbandBanner('방장이 파티를 해산하여 모두 로비로 이동했습니다.');
                              window.setTimeout(() => setDisbandBanner(null), 5500);
                            });
                          }}
                          className="pixel-btn w-full py-1.5 bg-[#b91c1c] text-[#fefce8] text-xs cursor-pointer"
                        >
                          💥 함께 나가기
                        </button>
                      )}
                    </div>
                  </div>
                )}

                {coopStatus.error && (
                  <div className="text-xs text-[#fb7185]">{coopStatus.error}</div>
                )}
              </div>

              {/* Quick Controls Note */}
              <div className="border-t-2 border-[#252f4a] pt-3 text-[11px] text-[#94a3b8] flex items-center gap-2">
                <Shield size={14} className="text-[#38bdf8] shrink-0" />
                <span>이동: WASD / 방향키 · 대시 없음 · 레벨업·진화 시 완전 무적</span>
              </div>
            </aside>
          </div>
        )}

        {/* TAB: SKILL LOADOUT DECK (6 ACTIVE + 4 PASSIVE) */}
        {tab === 'deck' && (
          <SkillDeckTab
            save={save}
            onUpdateSave={onUpdateSave}
            onGoToShop={() => setTab('shop')}
          />
        )}

        {/* TAB 3: SKILL GACHA SHOP */}
        {tab === 'shop' && (
          <SkillShopTab save={save} onUpdateSave={onUpdateSave} />
        )}
      </main>

      {disbandBanner && (
        <div className="fixed top-20 left-1/2 -translate-x-1/2 z-[65] px-5 py-2.5 bg-[#7f1d1d] border-[4px] border-[#fde047] text-[#fefce8] text-sm pixel-text-outline-sm flex items-center gap-3">
          <span>💥 {disbandBanner}</span>
          <button
            type="button"
            onClick={() => setDisbandBanner(null)}
            className="text-[#fde047] cursor-pointer text-xs"
            aria-label="닫기"
          >
            ✕
          </button>
        </div>
      )}

      {deckWarning && (
        <div className="fixed top-20 left-1/2 -translate-x-1/2 z-[60] px-5 py-2.5 bg-[#7f1d1d] border-[4px] border-[#fde047] text-[#fefce8] text-sm pixel-text-outline-sm">
          ⚠️ {deckWarning}
        </div>
      )}

      {/* Bottom Compact Quick Launch Strip on non-deploy tabs */}
      {tab !== 'deploy' && (
        <footer className="border-t-[3px] border-[#d97706] bg-[#121524] px-6 py-3 flex items-center justify-between gap-4">
          <div className="text-xs text-[#fef3c7] flex items-center gap-3 flex-wrap">
            <span>선택: {selectedSlimeDef.name}</span>
            <span aria-hidden="true" className="text-[#d97706]">·</span>
            <span>STAGE {currentStage.id} {currentStage.name}</span>
            <span aria-hidden="true" className="text-[#d97706]">·</span>
            <span style={{ color: currentDiff.color }}>{currentDiff.label}</span>
            <span aria-hidden="true" className="text-[#d97706]">·</span>
            <span className={deckComplete ? 'text-[#4ade80]' : 'text-[#fca5a5]'}>
              덱: 액티브 {save.deckActives.length}/{DECK_ACTIVE_LIMIT} · 패시브 {save.deckPassives.length}/{DECK_PASSIVE_LIMIT}
            </span>
          </div>
          {inCoopRoom ? (
            <button
              onClick={() => {
                soundEngine.playClick();
                setTab('deploy');
              }}
              className="pixel-btn px-6 py-2 text-sm cursor-pointer whitespace-nowrap bg-[#0284c7] text-[#fefce8]"
            >
              출격 대기실 ({partyMembers.length}/4) →
            </button>
          ) : (
            <button
              onClick={() => handleStartGame('solo')}
              className={`pixel-btn px-6 py-2 text-sm cursor-pointer whitespace-nowrap ${
                deckComplete ? 'bg-[#16a34a] text-[#fefce8]' : 'bg-[#7f1d1d] text-[#fecaca]'
              }`}
            >
              {deckComplete ? '바로 솔로 출격' : '스킬 편성 미완료'}
            </button>
          )}
        </footer>
      )}

      {/* Save Backup / Restore Modal */}
      {backupOpen && (
        <div className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4">
          <div className="pixel-panel w-full max-w-xl p-6 flex flex-col gap-4">
            <div className="flex items-center justify-between border-b-2 border-[#252f4a] pb-3">
              <h2 className="text-lg text-[#facc15]">💾 세이브 코드 백업 / 불러오기</h2>
              <button
                onClick={() => setBackupOpen(false)}
                className="text-[#94a3b8] hover:text-white cursor-pointer"
                aria-label="닫기"
              >
                <X size={20} />
              </button>
            </div>

            <div className="flex flex-col gap-2">
              <div className="flex items-center justify-between">
                <span className="text-xs text-[#cbd5e1]">현재 내 세이브 코드 (다른 PC에 붙여넣어 이어하기)</span>
                <button
                  onClick={handleCopyCode}
                  className="pixel-btn px-3 py-1 bg-[#0284c7] text-white text-xs flex items-center gap-1 cursor-pointer"
                >
                  {copied ? <Check size={13} /> : <Copy size={13} />}
                  {copied ? '복사됨!' : '코드 복사'}
                </button>
              </div>
              <textarea
                readOnly
                value={exportCode}
                rows={3}
                className="w-full pixel-input p-2.5 text-xs text-[#93c5fd] break-all"
              />
            </div>

            <div className="flex flex-col gap-2">
              <span className="text-xs text-[#cbd5e1]">세이브 코드 불러오기 (SS1:... 붙여넣기)</span>
              <textarea
                value={importInput}
                onChange={(e) => setImportInput(e.target.value)}
                rows={3}
                placeholder="여기에 백업한 세이브 코드를 붙여넣으세요..."
                className="w-full pixel-input p-2.5 text-xs text-[#f8fafc] break-all"
              />
              <button
                onClick={handleImportCode}
                className="pixel-btn py-2.5 bg-[#eab308] text-[#11131a] text-sm cursor-pointer"
              >
                코드 검증 및 덮어쓰기 불러오기
              </button>
            </div>

            {backupMsg && (
              <div className={`text-xs ${backupMsg.ok ? 'text-[#4ade80]' : 'text-[#fb7185]'}`}>
                {backupMsg.text}
              </div>
            )}
          </div>
        </div>
      )}
      <SettingsModal
        open={settingsOpen}
        muted={save.muted}
        settings={save.settings}
        onToggleMute={onToggleMute}
        onUpdateSettings={onUpdateSettings}
        onClose={() => setSettingsOpen(false)}
      />
      <AdminAuthModal
        open={adminAuthOpen}
        onSuccess={() => {
          setAdminAuthOpen(false);
          setAdminUnlocked(true);
          setQaOpen(true);
        }}
        onClose={() => setAdminAuthOpen(false)}
      />
      {adminUnlocked && (
        <QaPanel
          mode="lobby"
          open={qaOpen}
          onClose={() => setQaOpen(false)}
          unlockedSlimesCount={save.unlockedSlimes.length}
          unlockedStagesCount={save.unlockedStages.length}
          unlockedShopSkillsCount={save.unlockedShopSkills.length}
          gold={save.gold}
          onUnlockAll={handleQaUnlockAll}
          onAddGold={handleQaAddGold}
          onUnlockAllShopSkills={handleQaUnlockAllShopSkills}
        />
      )}
    </div>
  );
};
