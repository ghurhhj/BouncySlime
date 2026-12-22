import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActiveSkillId,
  AllyWraith,
  BossAltarState,
  CoopRole,
  DifficultyId,
  EnemyArchetype,
  EnemyEntity,
  EvolutionCutsceneData,
  FloatingText,
  GameResult,
  GameSettings,
  HazardZone,
  LevelUpOption,
  MapMagnetEntity,
  Particle,
  PassiveSkillId,
  PickupEntity,
  PlayerState,
  ProjectileEntity,
  RemotePlayerState,
  SaveData,
  SlimeId,
  StageEnemySpec,
  StageId,
  TeammateHudInfo,
  TreasureChestEntity,
} from '../types/game';
import { GAMBLER_DICE_LABELS, SLIME_MAP } from '../data/slimes';
import {
  ACTIVE_SKILLS,
  MAX_COMBINED_COMMON_SLOTS,
  MAX_COMMON_SKILL_LEVEL,
  PASSIVE_SKILLS,
  getAbsorptionSpongeStats,
  getActiveSkillStats,
  getClockworkStats,
  getComboRhythmStats,
  getCrisisInstinctStats,
  getGemAppraiserStats,
  getHealingRingHeal,
  getHeavyPurseStats,
  getHuntersEyeStats,
  getLightFootstepsStats,
  getPassiveLevelDesc,
  getPrecisionLensStats,
  getSkillDuplicateMult,
  getThickShellStats,
  getThornBodyStats,
  getTwinCrystalChance,
  isSkillShopLocked,
} from '../data/skills';
import {
  ASTRAL_AVATAR_SPEC,
  BLOOD_CRYSTAL_SPEC,
  DIFFICULTY_MAP,
  FALLEN_KNIGHT_SPIRIT,
  HUNTING_HOUND_SPEC,
  ICE_CYCLONE_SPEC,
  MINI_SHROOM_SPEC,
  SHADOW_CLONE_SPEC,
  STAGES,
  STAGE_MAP,
} from '../data/stages';
import {
  drawBossAltar,
  drawPixelEnemy,
  drawPixelMagnet,
  drawPixelSlime,
  drawPixelSparkle,
  drawSlimePreviewToCanvas,
  drawTiledArena,
  drawTreasureChest,
  drawWorldBorder,
} from '../utils/pixelArt';
import { soundEngine } from '../utils/soundEngine';
import { coopPeer } from '../network/coopPeer';
import { checkAutoUnlocks } from '../utils/storage';
import { WorldMapModal } from './WorldMapModal';
import { QaPanel } from './QaPanel';
import { isAdminSessionActive } from '../utils/adminGate';
import { SettingsModal } from './PixelControls';
import { Volume2, VolumeX, ArrowLeft, Map as MapIcon, Pause } from 'lucide-react';

interface GameCanvasProps {
  save: SaveData;
  mode: CoopRole;
  stageId: StageId;
  difficulty: DifficultyId;
  slimeId: SlimeId;
  onToggleMute: () => void;
  onUpdateSettings: (next: GameSettings) => void;
  onFinishRun: (nextSave: SaveData, result: GameResult) => void;
  onExitToLobby: () => void;
  onUnlockAllShopSkills?: () => void;
}

interface LightBeamEntity {
  id: number;
  x: number;
  y: number;
  angle: number;
  width: number;
  length: number;
  damage: number;
  aimTimer: number; // 0.4s red telegraph line
  fireTimer: number; // active white-core / cyan-edged beam
  fired: boolean;
  crossed: boolean;
  color: string;
}

interface TrailPoint {
  x: number;
  y: number;
  angle?: number;
}

interface HudSnapshot {
  hp: number;
  maxHp: number;
  level: number;
  xp: number;
  xpToNext: number;
  time: number;
  kills: number;
  runGold: number;
  evoStage: 1 | 2 | 3;
  evoProgress: number;
  evoTarget: number;
  evoLabel: string;
  bossSummoned: boolean;
  bossName: string;
  bossHp: number;
  bossMaxHp: number;
  wraithSwarm: boolean;
  warningText: string | null;
  activeSkills: Partial<Record<ActiveSkillId, number>>;
  passiveSkills: Partial<Record<PassiveSkillId, number>>;
  signatureLevel: number;
  diceValue: number;
  rockArmor: number;
  mirrorWards: number;
  mechaHeat: number;
  mechaOverheated: number;
  isGhost: boolean;
  reviveProgress: number;
  allyCount: number;
  speedBoostActive: boolean;
  spawnPhaseLabel: string;
  coopConnected: boolean;
  chestsOpened: number;
  chestBanner: string | null;
  playerX: number;
  playerY: number;
  remoteX: number | null;
  remoteY: number | null;
  teammates: TeammateHudInfo[];
  altarX: number;
  altarY: number;
  chests: TreasureChestEntity[];
  magnets: MapMagnetEntity[];
  goldCutoff: boolean;
}

const TeammateMiniPortrait: React.FC<{ slimeId: SlimeId; evoStage: 1 | 2 | 3; isGhost: boolean }> = ({
  slimeId,
  evoStage,
  isGhost,
}) => {
  const ref = useRef<HTMLCanvasElement | null>(null);
  useEffect(() => {
    if (ref.current) {
      drawSlimePreviewToCanvas(ref.current, slimeId, evoStage, 0);
    }
  }, [slimeId, evoStage]);
  return (
    <canvas
      ref={ref}
      width={36}
      height={36}
      className={`pixel-canvas block shrink-0 bg-[#0b0d17] border-2 border-[#11131a] ${
        isGhost ? 'grayscale opacity-60' : ''
      }`}
      style={{ width: 36, height: 36 }}
    />
  );
};

const WORLD_HALF = 2250; // 4500 x 4500 playable arena
const WORLD_CLAMP = WORLD_HALF - 38;
const LEVEL_UP_TIME_LIMIT = 15.0;

const formatTime = (sec: number): string => {
  const s = Math.max(0, Math.floor(sec));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}`;
};

interface BossHazardTelegraph {
  id: number;
  kind:
    | 'dashLine'
    | 'slamCircle'
    | 'pillarDrop'
    | 'solarBeam'
    | 'earthquakeRing'
    | 'boneHand'
    | 'lightSpear'
    | 'radiantNova'
    | 'vineSnare'
    | 'lavaPillar'
    | 'frostRing'
    | 'riftSlash'
    | 'iceSpike';
  bossId?: number;
  x: number;
  y: number;
  x2?: number;
  y2?: number;
  angle: number;
  radius: number;
  width: number;
  timer: number;
  maxTimer: number;
  damage: number;
  color: string;
  stageId: StageId;
}

interface EnemyGroundZone {
  id: number;
  kind: 'poison' | 'lava' | 'singularity';
  x: number;
  y: number;
  radius: number;
  damage: number;
  life: number;
  maxLife: number;
  tickTimer: number;
  color: string;
}

const getSpawnPhaseLabel = (time: number): string => {
  if (time < 60) return '1단계 · 초입';
  if (time < 180) return '2단계 · 혼성군';
  if (time < 300) return '3단계 · 정예병';
  if (time < 360) return '4단계 · 원혼 습격';
  const extraMin = Math.floor((time - 300) / 60);
  return `5단계 · 저주받은 원혼 (+${extraMin}분)`;
};

const distPointToSegment = (
  px: number,
  py: number,
  x1: number,
  y1: number,
  x2: number,
  y2: number
): number => {
  const vx = x2 - x1;
  const vy = y2 - y1;
  const wx = px - x1;
  const wy = py - y1;
  const c1 = wx * vx + wy * vy;
  if (c1 <= 0) return Math.hypot(px - x1, py - y1);
  const c2 = vx * vx + vy * vy;
  if (c2 <= c1) return Math.hypot(px - x2, py - y2);
  const b = c1 / c2;
  return Math.hypot(px - (x1 + b * vx), py - (y1 + b * vy));
};

const CutsceneSlimePreview: React.FC<{ slimeId: SlimeId; evoStage: 1 | 2 | 3 }> = ({ slimeId, evoStage }) => {
  const ref = useRef<HTMLCanvasElement | null>(null);
  useEffect(() => {
    let raf = 0;
    const render = (t: number) => {
      if (ref.current) drawSlimePreviewToCanvas(ref.current, slimeId, evoStage, t / 1000);
      raf = requestAnimationFrame(render);
    };
    raf = requestAnimationFrame(render);
    return () => cancelAnimationFrame(raf);
  }, [slimeId, evoStage]);
  return <canvas ref={ref} width={140} height={140} className="pixel-canvas mx-auto" style={{ width: 140, height: 140 }} />;
};

export const GameCanvas: React.FC<GameCanvasProps> = ({
  save,
  mode,
  stageId,
  difficulty,
  slimeId,
  onToggleMute,
  onUpdateSettings,
  onFinishRun,
  onExitToLobby,
  onUnlockAllShopSkills,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const saveRef = useRef<SaveData>(save);
  saveRef.current = save;
  const orbitHitCdRef = useRef<Map<number, number>>(new Map());
  const windBlockCdRef = useRef(0);
  const isMovingRef = useRef(false);
  const stage = STAGE_MAP[stageId];
  const diff = DIFFICULTY_MAP[difficulty];
  const slimeDef = SLIME_MAP[slimeId];

  const [levelUpOptions, setLevelUpOptions] = useState<LevelUpOption[] | null>(null);
  const [rerollsLeft, setRerollsLeft] = useState(5);
  const [skipsLeft, setSkipsLeft] = useState(2);
  const [evoCutscene, setEvoCutscene] = useState<EvolutionCutsceneData | null>(null);
  const [gameResult, setGameResult] = useState<GameResult | null>(null);
  const [showMap, setShowMap] = useState(false);
  const [qaOpen, setQaOpen] = useState(false);
  const adminUnlocked = isAdminSessionActive();
  const [pauseOpen, setPauseOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [roomCodeCopied, setRoomCodeCopied] = useState(false);
  const [levelUpTimer, setLevelUpTimer] = useState<number>(LEVEL_UP_TIME_LIMIT);
  const screenShakeEnabledRef = useRef(save.settings.screenShake);
  const showDamageNumbersRef = useRef(save.settings.showDamageNumbers);
  const pauseOpenRef = useRef(false);
  const modalBlockingPauseRef = useRef(false);
  const levelUpOptionsRef = useRef<LevelUpOption[] | null>(null);
  const levelUpAutoPickedRef = useRef(false);
  const isSoloMode = mode === 'solo';

  useEffect(() => {
    screenShakeEnabledRef.current = save.settings.screenShake;
  }, [save.settings.screenShake]);

  useEffect(() => {
    showDamageNumbersRef.current = save.settings.showDamageNumbers;
  }, [save.settings.showDamageNumbers]);

  useEffect(() => {
    modalBlockingPauseRef.current = Boolean(levelUpOptions || evoCutscene || gameResult);
  }, [levelUpOptions, evoCutscene, gameResult]);

  const muted = save.muted;
  const [hud, setHud] = useState<HudSnapshot>({
    hp: slimeDef.baseHp + save.upgrades.maxHp * 15,
    maxHp: slimeDef.baseHp + save.upgrades.maxHp * 15,
    level: 1,
    xp: 0,
    xpToNext: 50,
    time: 0,
    kills: 0,
    runGold: 0,
    evoStage: 1,
    evoProgress: 0,
    evoTarget: slimeDef.evolution.stage2Target,
    evoLabel: slimeDef.evolution.conditionLabel,
    bossSummoned: false,
    bossName: stage.boss.name,
    bossHp: 0,
    bossMaxHp: 0,
    wraithSwarm: false,
    warningText: null,
    activeSkills: {},
    passiveSkills: {},
    signatureLevel: 1,
    diceValue: 3,
    rockArmor: 0,
    mirrorWards: 0,
    mechaHeat: 0,
    mechaOverheated: 0,
    isGhost: false,
    reviveProgress: 0,
    allyCount: 0,
    speedBoostActive: false,
    spawnPhaseLabel: '1단계 · 초입',
    coopConnected: mode !== 'solo',
    chestsOpened: 0,
    chestBanner: null,
    playerX: 0,
    playerY: 0,
    remoteX: null,
    remoteY: null,
    teammates: [],
    altarX: 0,
    altarY: -1550,
    chests: [],
    magnets: [],
    goldCutoff: false,
  });

  const keysRef = useRef<Set<string>>(new Set());
  const pausedByModalRef = useRef<boolean>(false);
  const mapOpenRef = useRef<boolean>(false);
  const gameOverRef = useRef<boolean>(false);
  const nextIdRef = useRef<number>(1);
  const lightBeamsRef = useRef<LightBeamEntity[]>([]);
  const projTrailsRef = useRef<Map<number, TrailPoint[]>>(new Map());
  const bossTelegraphsRef = useRef<Map<number, number>>(new Map());
  const bossHazardsRef = useRef<BossHazardTelegraph[]>([]);
  const enemyZonesRef = useRef<EnemyGroundZone[]>([]);
  const playerDebuffRef = useRef<{ slowTimer: number; rootTimer: number; stunTimer: number }>({
    slowTimer: 0,
    rootTimer: 0,
    stunTimer: 0,
  });
  const enemySfxCdRef = useRef<number>(0);
  const pendingQaLevelUpsRef = useRef<number>(0);

  const worldRef = useRef<{
    time: number;
    spawnTimer: number;
    wraithWarned: boolean;
    wraithSwarm: boolean;
    goldCutoffWarned: boolean;
    warningText: string | null;
    warningTimer: number;
    chestBanner: string | null;
    chestBannerTimer: number;
    bossSummoned: boolean;
    bossDefeated: boolean;
    bossId: number | null;
    bossSpawnTime: number | null;
    usedHealingSkillThisRun: boolean;
    vampireHealBucket: number;
    thunderCastCount: number;
    majinOrbs: Array<{ x: number; y: number; life: number }>;
    altar: BossAltarState;
    chests: TreasureChestEntity[];
    chestsOpened: number;
    magnets: MapMagnetEntity[];
    slimeTrail: Array<{ x: number; y: number; life: number; maxLife: number; radius: number }>;
    screenShake: number;
    snapshotTimer: number;
    hudTimer: number;
    attackFlashTimer: number;
    dustTimer: number;
    lastHopLandingIdx: number;
    evadedCountRun: number;
    fallenKillsRun: number;
    sigTimer: number;
    bountyTimer: number;
    missileTimer: number;
    activeTimers: Record<ActiveSkillId, number>;
    player: PlayerState;
    remotePlayer: RemotePlayerState | null;
    remotePlayers: Map<string, RemotePlayerState>;
    enemies: EnemyEntity[];
    projectiles: ProjectileEntity[];
    hazards: HazardZone[];
    pickups: PickupEntity[];
    allies: AllyWraith[];
    texts: FloatingText[];
    particles: Particle[];
  } | null>(null);

  // Trigger 0.4s glowing blue repulsion barrier when closing Level-Up or Evolution modal
  const activateRepulsionBarrier = useCallback(() => {
    const w = worldRef.current;
    if (!w) return;
    w.player.barrierTimer = 0.4;
    w.player.barrierRadius = 120;
    w.player.invulnTimer = Math.max(w.player.invulnTimer, 0.45);
    soundEngine.playBarrier();
    for (const e of w.enemies) {
      const dx = e.x - w.player.x;
      const dy = e.y - w.player.y;
      const dist = Math.hypot(dx, dy) || 1;
      if (dist < 120 + e.radius) {
        const nx = dx / dist;
        const ny = dy / dist;
        const targetDist = 128 + e.radius;
        e.x = w.player.x + nx * targetDist;
        e.y = w.player.y + ny * targetDist;
        e.vx += nx * 160;
        e.vy += ny * 160;
      }
    }
    w.projectiles = w.projectiles.filter((pr) => {
      if (!pr.fromEnemy) return true;
      const d = Math.hypot(pr.x - w.player.x, pr.y - w.player.y);
      if (d <= 125) {
        w.evadedCountRun++;
        return false;
      }
      return true;
    });
    for (let i = 0; i < 20; i++) {
      const a = (i / 20) * Math.PI * 2;
      w.particles.push({
        x: w.player.x + Math.cos(a) * 18,
        y: w.player.y + Math.sin(a) * 18,
        vx: Math.cos(a) * 260,
        vy: Math.sin(a) * 260,
        size: 6,
        color: i % 2 === 0 ? '#38bdf8' : '#e0f2fe',
        life: 0.35,
        maxLife: 0.35,
      });
    }
  }, []);

  const addFloatingText = useCallback(
    (x: number, y: number, text: string, color: string, scale = 1) => {
      const w = worldRef.current;
      if (!w) return;
      if (w.texts.length > 90) w.texts.shift();
      w.texts.push({
        id: nextIdRef.current++,
        x,
        y,
        vy: -48,
        text,
        color,
        life: 0.72,
        maxLife: 0.72,
        scale,
      });
    },
    []
  );

  const spawnParticles = useCallback(
    (x: number, y: number, color: string, count: number, speed = 130, size = 4) => {
      const w = worldRef.current;
      if (!w) return;
      for (let i = 0; i < count; i++) {
        if (w.particles.length > 320) break;
        const a = Math.random() * Math.PI * 2;
        const spd = (0.35 + Math.random() * 0.75) * speed;
        w.particles.push({
          x,
          y,
          vx: Math.cos(a) * spd,
          vy: Math.sin(a) * spd,
          size,
          color,
          life: 0.25 + Math.random() * 0.28,
          maxLife: 0.5,
        });
      }
    },
    []
  );

  const getPlayerMods = useCallback(
    (p: PlayerState) => {
      const forgeDmg = 1 + save.upgrades.attack * 0.04;
      // Balanced Goblin Slime gold scaling: +1% per 1,000G held, strict cap +35%
      const goblinBonus =
        p.slimeId === 'goblin' ? Math.min(0.35, Math.floor(p.runGold / 1000) * 0.01) : 0;
      const absStacks = p.absorptionStacks ?? 0;
      const majinBonus =
        p.slimeId === 'majin'
          ? absStacks >= 600
            ? 0.6
            : absStacks >= 300
              ? 0.35
              : absStacks >= 100
                ? 0.15
                : 0
          : 0;
      const finalDmgMult = forgeDmg * (1 + goblinBonus) * (1 + majinBonus);

      const forgeCd = Math.min(0.3, save.upgrades.attackSpeed * 0.02);
      const watchLv = p.passiveSkills.clockworkWatch ?? 0;
      const clockwork = watchLv > 0 ? getClockworkStats(watchLv) : { cdr: 0, pickupBonus: 0 };

      // Shop Passive: lightFootsteps (move speed & CDR while moving)
      const footLv = p.passiveSkills.lightFootsteps ?? 0;
      const footStats = footLv > 0 ? getLightFootstepsStats(footLv) : { moveSpdBonus: 0, cdrWhileMoving: 0 };
      const footMult = footLv > 0 ? getSkillDuplicateMult(saveRef.current, 'lightFootsteps') : 1;
      const movingCdr = isMovingRef.current ? footStats.cdrWhileMoving * footMult : 0;

      // Shop Passive: crisisInstinct (<35% HP gives atk spd & move spd)
      const crisisLv = p.passiveSkills.crisisInstinct ?? 0;
      const crisisActive = crisisLv > 0 && p.hp / Math.max(1, p.maxHp) < 0.35;
      const crisisBonus = crisisActive
        ? getCrisisInstinctStats(crisisLv).bonus * getSkillDuplicateMult(saveRef.current, 'crisisInstinct')
        : 0;

      const jellyEvoCd = p.slimeId === 'jelly' && p.evoStage === 3 ? 0.25 : 0;
      const cdMult = Math.max(0.25, 1 + slimeDef.cooldownMod - forgeCd - clockwork.cdr - movingCdr - crisisBonus * 0.5 - jellyEvoCd);

      // Shop Passive: heavyPurse (+crit per 1,000G held)
      const purseLv = p.passiveSkills.heavyPurse ?? 0;
      const purseCrit =
        purseLv > 0
          ? (() => {
              const ps = getHeavyPurseStats(purseLv);
              const mult = getSkillDuplicateMult(saveRef.current, 'heavyPurse');
              return Math.min(ps.critCap * mult, Math.floor(p.runGold / 1000) * ps.perThousand * mult);
            })()
          : 0;

      const sigCritBonus = Math.min(0.45, Math.max(0, p.signatureLevel - 10) * 0.012);
      const ninjaSpdBonus =
        p.slimeId === 'ninja'
          ? Math.min(0.3, Math.max(0, Math.floor((p.speed - 150) / 10)) * 0.01)
          : 0;
      const critChance = Math.min(0.85, save.upgrades.crit * 0.02 + sigCritBonus + purseCrit + ninjaSpdBonus);

      // Shop Passive: gemAppraiser (+XP/Gold & +Chest Gold)
      const gemLv = p.passiveSkills.gemAppraiser ?? 0;
      const gemMult = gemLv > 0 ? getSkillDuplicateMult(saveRef.current, 'gemAppraiser') : 1;
      const gemStats = gemLv > 0 ? getGemAppraiserStats(gemLv) : { xpGoldBonus: 0, chestGoldBonus: 0 };

      const goldMult = (1 + save.upgrades.goldGain * 0.08 + gemStats.xpGoldBonus * gemMult) * diff.goldMult;
      const xpMult = 1 + gemStats.xpGoldBonus * gemMult;
      const chestGoldMult = 1 + gemStats.chestGoldBonus * gemMult;

      const pickupRadius = 95 * (1 + slimeDef.pickupMod + clockwork.pickupBonus);

      const twinLv = p.passiveSkills.twinCrystal ?? 0;
      const doubleCastChance = twinLv > 0 ? getTwinCrystalChance(twinLv) : 0;

      // Shop Passive: precisionLens (proj speed & range)
      const lensLv = p.passiveSkills.precisionLens ?? 0;
      const lensBonus = lensLv > 0 ? getPrecisionLensStats(lensLv).bonus * getSkillDuplicateMult(saveRef.current, 'precisionLens') : 0;

      // Shop Passive: thickShell (damage reduction)
      const shellLv = p.passiveSkills.thickShell ?? 0;
      const dmgReduce = shellLv > 0 ? Math.min(0.5, getThickShellStats(shellLv).dmgReduce * getSkillDuplicateMult(saveRef.current, 'thickShell')) : 0;

      const moveSpdBonus = (isMovingRef.current ? footStats.moveSpdBonus * footMult : 0) + crisisBonus;

      return {
        finalDmgMult,
        cdMult,
        critChance,
        goldMult,
        xpMult,
        chestGoldMult,
        pickupRadius,
        doubleCastChance,
        projSpeedMult: 1 + lensBonus,
        dmgReduce,
        moveSpdBonus,
      };
    },
    [save.upgrades, slimeDef.cooldownMod, slimeDef.pickupMod, diff.goldMult]
  );

  // Strict Combined 4-Slot Cap + Lv.50 Max Level!
  const buildLevelUpOptions = useCallback((p: PlayerState, excludeIds?: Set<string>): LevelUpOption[] => {
    const candidates: LevelUpOption[] = [];
    const totalOwned = Object.keys(p.activeSkills).length + Object.keys(p.passiveSkills).length;
    const slotsFull = totalOwned >= MAX_COMBINED_COMMON_SLOTS;

    // Dedicated [전용 1] Signature Weapon card (Lv.1 -> Lv.50, never consumes [공용 4/4] slots!)
    if (p.signatureLevel < MAX_COMMON_SKILL_LEVEL) {
      const nextLv = p.signatureLevel + 1;
      const extraHint =
        nextLv <= 10
          ? p.slimeId === 'goblin' && (nextLv === 5 || nextLv === 10)
            ? ` · 단검 +1개 (최대 3개)`
            : nextLv === 4 || nextLv === 7 || nextLv === 10
              ? ` · 발사 수 증가 / 공속 강화`
              : ` · 피해량 +14% · 공속 +4.5%`
          : ` · 피해량 +14% · 치명타 +1.2%`;
      candidates.push({
        kind: 'signature',
        id: 'signatureWeapon',
        name: slimeDef.signatureName,
        currentLevel: p.signatureLevel,
        nextLevel: nextLv,
        desc: `★ 전용 무기 강화 (Lv.${p.signatureLevel} → Lv.${nextLv})${extraHint}`,
        color: '#fbbf24',
        isNew: false,
      });
    }

    const allowedActives = new Set(saveRef.current.deckActives);
    const allowedPassives = new Set(saveRef.current.deckPassives);

    for (const sk of ACTIVE_SKILLS) {
      if (allowedActives.size > 0 && !allowedActives.has(sk.id)) continue;
      if (isSkillShopLocked(sk.id, saveRef.current)) continue;
      const cur = p.activeSkills[sk.id] ?? 0;
      if (cur >= MAX_COMMON_SKILL_LEVEL) continue;
      if (cur === 0 && slotsFull) continue;
      const nextStats = getActiveSkillStats(sk.id, cur + 1);
      candidates.push({
        kind: 'active',
        id: sk.id,
        name: sk.name,
        currentLevel: cur,
        nextLevel: cur + 1,
        desc: nextStats.desc,
        color: sk.color,
        isNew: cur === 0,
      });
    }

    for (const ps of PASSIVE_SKILLS) {
      if (allowedPassives.size > 0 && !allowedPassives.has(ps.id)) continue;
      if (isSkillShopLocked(ps.id, saveRef.current)) continue;
      const cur = p.passiveSkills[ps.id] ?? 0;
      if (cur >= MAX_COMMON_SKILL_LEVEL) continue;
      if (cur === 0 && slotsFull) continue;
      candidates.push({
        kind: 'passive',
        id: ps.id,
        name: ps.name,
        currentLevel: cur,
        nextLevel: cur + 1,
        desc: getPassiveLevelDesc(ps.id, cur + 1),
        color: ps.color,
        isNew: cur === 0,
      });
    }

    // Prefer fresh options on Reroll when enough alternatives exist
    const freshPool =
      excludeIds && excludeIds.size > 0
        ? candidates.filter((c) => !excludeIds.has(`${c.kind}-${c.id}`))
        : candidates;
    const pool = freshPool.length >= Math.min(3, candidates.length) ? freshPool : candidates;

    for (let i = pool.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [pool[i], pool[j]] = [pool[j], pool[i]];
    }

    const chosen = pool.slice(0, 3);
    if (chosen.length === 0) {
      return [
        {
          kind: 'heal',
          id: 'bonusHeal',
          name: '응급 젤리 회복',
          currentLevel: 0,
          nextLevel: 0,
          desc: '즉시 체력 +20 HP 회복',
          color: '#4ade80',
          isNew: false,
        },
        {
          kind: 'gold',
          id: 'bonusGold',
          name: '보너스 골드 주머니',
          currentLevel: 0,
          nextLevel: 0,
          desc: '즉시 +50G 획득 (로비 강화용)',
          color: '#fbbf24',
          isNew: false,
        },
      ];
    }
    return chosen;
  }, []);

  const openLevelUpModal = useCallback(
    (p: PlayerState) => {
      if (p.slimeId === 'gambler') {
        const minRoll = p.evoStage === 3 ? 3 : 1;
        const rolled = minRoll + Math.floor(Math.random() * (7 - minRoll));
        p.diceValue = rolled;
        if (rolled === 6) {
          p.sixRolls++;
          soundEngine.playJackpot();
          addFloatingText(p.x, p.y - 38, 'JACKPOT! 6!', '#f43f5e', 1.45);
        } else {
          addFloatingText(p.x, p.y - 34, `🎲 ${rolled}!`, GAMBLER_DICE_LABELS[rolled].color, 1.2);
        }
      }

      const opts = buildLevelUpOptions(p);
      soundEngine.playLevelUp();
      pausedByModalRef.current = true;
      p.invulnTimer = 999;
      setLevelUpOptions(opts);
    },
    [buildLevelUpOptions, addFloatingText]
  );

  const checkEvolution = useCallback(
    (p: PlayerState) => {
      if (p.evoStage === 3) return;
      let progress = 0;
      const totalCommon =
        Object.values(p.activeSkills).reduce((a, b) => a + (b ?? 0), 0) +
        Object.values(p.passiveSkills).reduce((a, b) => a + (b ?? 0), 0);

      switch (p.slimeId) {
        case 'jelly': progress = totalCommon; break;
        case 'goblin': progress = p.runGold; break;
        case 'gambler': progress = p.sixRolls; break;
        case 'alchemist': progress = p.chainExplosions; break;
        case 'golem': progress = p.rockBlasts; break;
        case 'mirror': progress = p.mirrorReflections; break;
        case 'necro': progress = p.wraithsRaised; break;
        case 'mecha': progress = Math.floor(p.mechaFrenzyTime); break;
        case 'vampire': progress = Math.floor(p.vampireLifesteal ?? 0); break;
        case 'ninja': progress = p.ninjaCrits ?? 0; break;
        case 'thunder': progress = p.thunderShocks ?? 0; break;
        case 'chrono': progress = p.chronoDistortKills ?? 0; break;
        case 'majin': progress = p.absorptionStacks ?? 0; break;
      }
      p.evoProgress = progress;

      const target = p.evoStage === 1 ? slimeDef.evolution.stage2Target : slimeDef.evolution.stage3Target;
      if (progress >= target && !pausedByModalRef.current && !gameOverRef.current) {
        const fromStage = p.evoStage;
        const toStage = (fromStage + 1) as 2 | 3;
        p.evoStage = toStage;
        p.hp = Math.min(p.maxHp, p.hp + Math.round(p.maxHp * 0.35));
        if (p.slimeId === 'mecha' && toStage === 3) p.mechaOverheated = 0;
        soundEngine.playEvolution();
        pausedByModalRef.current = true;
        p.invulnTimer = 999;
        setEvoCutscene({
          slimeId: p.slimeId,
          fromStage,
          toStage,
          title: toStage === 2 ? slimeDef.evolution.stage2Name : slimeDef.evolution.stage3Name,
          desc: toStage === 2 ? slimeDef.evolution.stage2Desc : slimeDef.evolution.stage3Desc,
        });
      }
    },
    [slimeDef]
  );

  const handleSelectSkill = useCallback(
    (opt: LevelUpOption) => {
      const w = worldRef.current;
      if (!w) return;
      const p = w.player;
      soundEngine.playClick();
      if (opt.kind === 'signature') {
        p.signatureLevel = opt.nextLevel;
        addFloatingText(p.x, p.y - 30, `★ ${slimeDef.signatureName} Lv.${opt.nextLevel}!`, '#fde047', 1.2);
      } else if (opt.kind === 'active') {
        p.activeSkills[opt.id as ActiveSkillId] = opt.nextLevel;
        if (opt.id === 'healingRing') w.usedHealingSkillThisRun = true;
      } else if (opt.kind === 'passive') {
        const pid = opt.id as PassiveSkillId;
        const prevLv = p.passiveSkills[pid] ?? 0;
        p.passiveSkills[pid] = opt.nextLevel;
        if (pid === 'absorptionSponge') w.usedHealingSkillThisRun = true;
        if (pid === 'thickShell') {
          const gainedHp = (opt.nextLevel - prevLv) * 20;
          p.maxHp += gainedHp;
          p.hp = Math.min(p.maxHp, p.hp + gainedHp);
        }
      } else if (opt.kind === 'heal') {
        w.usedHealingSkillThisRun = true;
        const healAmt = p.slimeId === 'vampire' ? Math.max(1, Math.round(20 * 0.3)) : 20;
        p.hp = Math.min(p.maxHp, p.hp + healAmt);
        addFloatingText(p.x, p.y - 26, `+${healAmt} HP 회복!`, '#4ade80', 1.15);
      } else if (opt.kind === 'gold') {
        p.runGold += 50;
        soundEngine.playCoin();
        addFloatingText(p.x, p.y - 26, '+50G 보너스!', '#fbbf24', 1.15);
      }
      if (pendingQaLevelUpsRef.current > 0) {
        pendingQaLevelUpsRef.current -= 1;
        openLevelUpModal(p);
        return;
      }
      setLevelUpOptions(null);
      pausedByModalRef.current = false;
      p.invulnTimer = 0;
      activateRepulsionBarrier();
      checkEvolution(p);
    },
    [activateRepulsionBarrier, addFloatingText, checkEvolution, openLevelUpModal, slimeDef.signatureName]
  );

  const handleRerollLevelUp = useCallback(() => {
    const w = worldRef.current;
    if (!w || rerollsLeft <= 0 || !levelUpOptions) return;
    soundEngine.playClick();
    const excludeIds = new Set(levelUpOptions.map((o) => `${o.kind}-${o.id}`));
    setRerollsLeft((n) => Math.max(0, n - 1));
    setLevelUpOptions(buildLevelUpOptions(w.player, excludeIds));
  }, [buildLevelUpOptions, levelUpOptions, rerollsLeft]);

  const handleSkipLevelUp = useCallback(() => {
    const w = worldRef.current;
    if (!w || skipsLeft <= 0) return;
    const p = w.player;
    soundEngine.playClick();
    setSkipsLeft((n) => Math.max(0, n - 1));
    // Grant +15 HP heal and +25% XP head-start toward the next level
    p.hp = Math.min(p.maxHp, p.hp + 15);
    const bonusXp = Math.max(1, Math.round(p.xpToNext * 0.25));
    p.xp = Math.min(p.xpToNext - 1, p.xp + bonusXp);
    addFloatingText(p.x, p.y - 30, '+15 HP · +25% XP 스킵!', '#38bdf8', 1.15);
    if (pendingQaLevelUpsRef.current > 0) {
      pendingQaLevelUpsRef.current -= 1;
      openLevelUpModal(p);
      return;
    }
    setLevelUpOptions(null);
    pausedByModalRef.current = false;
    p.invulnTimer = 0;
    activateRepulsionBarrier();
    checkEvolution(p);
  }, [activateRepulsionBarrier, addFloatingText, checkEvolution, openLevelUpModal, skipsLeft]);

  // 15.0s real-time countdown timer for the 3-Choice Level-Up Modal
  useEffect(() => {
    levelUpOptionsRef.current = levelUpOptions;
    if (!levelUpOptions || levelUpOptions.length === 0) {
      levelUpAutoPickedRef.current = false;
      setLevelUpTimer(LEVEL_UP_TIME_LIMIT);
      return;
    }
    levelUpAutoPickedRef.current = false;
    const deadline = Date.now() + LEVEL_UP_TIME_LIMIT * 1000;
    setLevelUpTimer(LEVEL_UP_TIME_LIMIT);

    const interval = window.setInterval(() => {
      const rem = Math.max(0, (deadline - Date.now()) / 1000);
      setLevelUpTimer(rem);
      if (rem <= 0 && !levelUpAutoPickedRef.current) {
        levelUpAutoPickedRef.current = true;
        window.clearInterval(interval);
        const currentOpts = levelUpOptionsRef.current;
        if (currentOpts && currentOpts.length > 0) {
          const picked = currentOpts[Math.floor(Math.random() * currentOpts.length)];
          handleSelectSkill(picked);
        }
      }
    }, 50);

    return () => window.clearInterval(interval);
  }, [levelUpOptions, handleSelectSkill]);

  const handleCloseEvolution = useCallback(() => {
    const w = worldRef.current;
    if (!w) return;
    soundEngine.playClick();
    setEvoCutscene(null);
    pausedByModalRef.current = false;
    w.player.invulnTimer = 0;
    activateRepulsionBarrier();
  }, [activateRepulsionBarrier]);

  const spawnEnemyFromSpec = useCallback(
    (
      spec: StageEnemySpec,
      isBoss: boolean,
      isSpirit: boolean,
      angleOffset?: number,
      eliteBoost = false,
      explicitPos?: { x: number; y: number },
      targetPlayerId?: string,
      anchorPos?: { x: number; y: number }
    ) => {
      const w = worldRef.current;
      if (!w) return;
      const ang = angleOffset ?? Math.random() * Math.PI * 2;
      const dist = isBoss ? 340 : 620 + Math.random() * 160;
      const originX = anchorPos ? anchorPos.x : w.player.x;
      const originY = anchorPos ? anchorPos.y : w.player.y;
      const x = explicitPos ? explicitPos.x : originX + Math.cos(ang) * dist;
      const y = explicitPos ? explicitPos.y : originY + Math.sin(ang) * dist;
      const isScaledWraith = spec.type === 'fallenKnightSpirit' && w.time >= 300;
      const wraithExtraMin = isScaledWraith ? Math.max(0, Math.floor((w.time - 300) / 60)) : 0;
      const wraithHpMult = isScaledWraith ? Math.pow(1.45, wraithExtraMin) : 1;
      const wraithDmgMult = isScaledWraith ? Math.pow(1.3, wraithExtraMin) : 1;
      const timeScale = isBoss
        ? 1 + Math.min(0.6, w.time / 480)
        : isScaledWraith
          ? 1
          : 1 + w.time / 280;
      const eliteMult = eliteBoost ? 1.35 : 1.0;
      const chestMult = 1 + w.chestsOpened * 0.05;
      const maxHp = Math.round(spec.hp * diff.enemyHpMult * timeScale * eliteMult * chestMult * wraithHpMult);
      const speedVal = isScaledWraith
        ? Math.min(320, 165 + wraithExtraMin * 12)
        : spec.speed * diff.enemySpdMult * (eliteBoost ? 1.1 : 1);
      const id = nextIdRef.current++;
      w.enemies.push({
        id,
        type: spec.type,
        x: Math.max(-WORLD_CLAMP, Math.min(WORLD_CLAMP, x)),
        y: Math.max(-WORLD_CLAMP, Math.min(WORLD_CLAMP, y)),
        vx: 0,
        vy: 0,
        hp: maxHp,
        maxHp,
        speed: speedVal,
        damage: Math.round(
          spec.damage * diff.enemyDmgMult * (eliteBoost ? 1.15 : 1) * chestMult * wraithDmgMult
        ),
        radius: eliteBoost ? spec.radius + 2 : spec.radius,
        xp: Math.round(spec.xp * (eliteBoost ? 1.3 : 1)),
        gold: w.time >= 360 ? 0 : Math.round(spec.gold * (eliteBoost ? 1.3 : 1)),
        isBoss,
        isSpirit,
        ranged: Boolean(spec.ranged),
        fireCooldown: 1 + Math.random() * 1.4,
        fireRate: spec.fireRate ?? 2.4,
        projSpeed: spec.projSpeed ?? 210,
        hitFlash: 0,
        slowTimer: 0,
        stunTimer: 0,
        marked: false,
        markTimer: 0,
        animPhase: Math.random() * 6,
        bossPatternTimer: 2.5,
        bossPhase: 0,
        targetPlayerId: targetPlayerId ?? w.player.id,
      });
      return id;
    },
    [diff]
  );

  const handleSummonBoss = useCallback(() => {
    const w = worldRef.current;
    if (!w || w.bossSummoned || gameOverRef.current) return;
    if (mode === 'guest') {
      coopPeer.send({ type: 'guest_summon_boss' });
      soundEngine.playBossWarning();
      return;
    }
    w.bossSummoned = true;
    w.bossSpawnTime = w.time;
    w.enemies = w.enemies.filter((e) => e.isBoss);
    w.projectiles = w.projectiles.filter((pr) => !pr.fromEnemy);
    const id = spawnEnemyFromSpec(stage.boss, true, false, -Math.PI / 2);
    w.bossId = id ?? null;
    w.warningText = `⚔️ 보스 출현: ${stage.boss.name}!`;
    w.warningTimer = 3.2;
    w.screenShake = 12;
    soundEngine.playBossWarning();
  }, [mode, spawnEnemyFromSpec, stage.boss]);

  const handleQaLevelUp = useCallback(
    (count: number) => {
      const w = worldRef.current;
      if (!w || gameOverRef.current) return;
      const p = w.player;
      p.level += count;
      p.xp = 0;
      p.xpToNext = Math.round(50 + p.level * 28 + Math.pow(p.level, 1.35) * 8);
      setEvoCutscene(null);
      if (pausedByModalRef.current && levelUpOptions) {
        pendingQaLevelUpsRef.current += count;
      } else {
        pendingQaLevelUpsRef.current += Math.max(0, count - 1);
        openLevelUpModal(p);
      }
      setHud((prev) => ({ ...prev, level: p.level, xp: 0, xpToNext: p.xpToNext }));
    },
    [levelUpOptions, openLevelUpModal]
  );

  const handleQaForceEvo = useCallback(
    (targetStage: 1 | 2 | 3) => {
      const w = worldRef.current;
      if (!w || gameOverRef.current) return;
      const p = w.player;
      const prevStage = p.evoStage;
      p.evoStage = targetStage;
      p.evoProgress =
        targetStage === 1
          ? 0
          : targetStage === 2
            ? slimeDef.evolution.stage2Target
            : slimeDef.evolution.stage3Target;
      if (p.slimeId === 'mecha' && targetStage === 3) p.mechaOverheated = 0;
      if (p.slimeId === 'golem') p.rockArmor = targetStage === 1 ? 0 : targetStage === 2 ? 3 : 5;
      if (p.slimeId === 'mirror') p.mirrorWards = targetStage === 3 ? 4 : 2;
      setLevelUpOptions(null);
      pendingQaLevelUpsRef.current = 0;

      if (targetStage === 1) {
        setEvoCutscene(null);
        pausedByModalRef.current = false;
        p.invulnTimer = 0;
        soundEngine.playClick();
        activateRepulsionBarrier();
        addFloatingText(p.x, p.y - 30, '1단계 기본 형태로 변경!', '#e2e8f0', 1.2);
      } else {
        p.hp = Math.min(p.maxHp, p.hp + Math.round(p.maxHp * 0.35));
        soundEngine.playEvolution();
        pausedByModalRef.current = true;
        p.invulnTimer = 999;
        setEvoCutscene({
          slimeId: p.slimeId,
          fromStage: targetStage === 2 ? 1 : prevStage === 1 ? 1 : 2,
          toStage: targetStage,
          title: targetStage === 2 ? slimeDef.evolution.stage2Name : slimeDef.evolution.stage3Name,
          desc: targetStage === 2 ? slimeDef.evolution.stage2Desc : slimeDef.evolution.stage3Desc,
        });
      }

      setHud((prev) => ({
        ...prev,
        evoStage: targetStage,
        evoProgress: p.evoProgress,
        evoTarget: targetStage === 1 ? slimeDef.evolution.stage2Target : slimeDef.evolution.stage3Target,
        rockArmor: p.rockArmor,
        mirrorWards: p.mirrorWards,
        mechaOverheated: p.mechaOverheated,
      }));
    },
    [activateRepulsionBarrier, addFloatingText, slimeDef]
  );

  const handleQaMaxEquippedSkills = useCallback(() => {
    const w = worldRef.current;
    if (!w || gameOverRef.current) return;
    const p = w.player;
    p.signatureLevel = MAX_COMMON_SKILL_LEVEL;
    for (const k of Object.keys(p.activeSkills) as ActiveSkillId[]) {
      if ((p.activeSkills[k] ?? 0) > 0) p.activeSkills[k] = MAX_COMMON_SKILL_LEVEL;
    }
    for (const k of Object.keys(p.passiveSkills) as PassiveSkillId[]) {
      if ((p.passiveSkills[k] ?? 0) > 0) p.passiveSkills[k] = MAX_COMMON_SKILL_LEVEL;
    }
    w.sigTimer = 0;
    w.bountyTimer = 0;
    w.missileTimer = 0;
    for (const k of Object.keys(w.activeTimers) as ActiveSkillId[]) {
      w.activeTimers[k] = 0;
    }
    soundEngine.playEvolution();
    addFloatingText(p.x, p.y - 34, '⚡ 장착 스킬 전체 Lv.50 맥스!', '#fef08a', 1.25);
    setHud((prev) => ({
      ...prev,
      signatureLevel: p.signatureLevel,
      activeSkills: { ...p.activeSkills },
      passiveSkills: { ...p.passiveSkills },
    }));
    if (!pausedByModalRef.current) checkEvolution(p);
  }, [addFloatingText, checkEvolution]);

  const handleQaTriggerWraithSwarm = useCallback(() => {
    const w = worldRef.current;
    if (!w || gameOverRef.current || mode === 'guest') return;
    w.time = Math.max(w.time, 300);
    w.wraithSwarm = true;
    w.wraithWarned = true;
    w.warningText = '⚠️ 5분 경과: 죽은 기사들의 원혼이 몰려옵니다!';
    w.warningTimer = 5.0;
    w.screenShake = 10;
    w.spawnTimer = 0;
    soundEngine.playBossWarning();
    const count = 14;
    for (let i = 0; i < count; i++) {
      const ang = (Math.PI * 2 * i) / count + Math.random() * 0.15;
      spawnEnemyFromSpec(FALLEN_KNIGHT_SPIRIT, false, true, ang, false);
    }
    setHud((prev) => ({
      ...prev,
      time: w.time,
      wraithSwarm: true,
      warningText: w.warningText,
      spawnPhaseLabel: getSpawnPhaseLabel(w.time),
    }));
  }, [mode, spawnEnemyFromSpec]);

  const handleQaSummonSpecificBoss = useCallback(
    (bossType: EnemyArchetype) => {
      const w = worldRef.current;
      if (!w || gameOverRef.current || mode === 'guest') return;
      const foundStage = STAGES.find((st) => st.boss.type === bossType);
      if (!foundStage) return;
      w.enemies = w.enemies.filter((e) => !e.isBoss);
      w.projectiles = w.projectiles.filter((pr) => !pr.fromEnemy);
      bossHazardsRef.current = [];
      enemyZonesRef.current = [];
      w.bossSummoned = true;
      w.bossSpawnTime = w.time;
      const id = spawnEnemyFromSpec(foundStage.boss, true, false, -Math.PI / 2);
      w.bossId = id ?? null;
      w.warningText = `⚔️ [QA] 보스 출현: ${foundStage.boss.name}!`;
      w.warningTimer = 3.2;
      w.screenShake = 12;
      soundEngine.playBossWarning();
      setHud((prev) => ({
        ...prev,
        bossSummoned: true,
        bossName: foundStage.boss.name,
        warningText: w.warningText,
      }));
    },
    [mode, spawnEnemyFromSpec]
  );

  const handleQaSummonMobPack = useCallback(
    (mobType: EnemyArchetype) => {
      const w = worldRef.current;
      if (!w || gameOverRef.current || mode === 'guest') return;
      let spec =
        mobType === 'fallenKnightSpirit'
          ? FALLEN_KNIGHT_SPIRIT
          : mobType === 'hound'
            ? HUNTING_HOUND_SPEC
            : mobType === 'miniShroom'
              ? MINI_SHROOM_SPEC
              : mobType === 'iceCyclone'
                ? ICE_CYCLONE_SPEC
                : mobType === 'shadowClone'
                  ? SHADOW_CLONE_SPEC
                  : undefined;
      if (!spec) {
        for (const st of STAGES) {
          const hit = st.enemies.find((e) => e.type === mobType);
          if (hit) {
            spec = hit;
            break;
          }
        }
      }
      if (!spec) return;
      for (let i = 0; i < 5; i++) {
        const ang = (Math.PI * 2 * i) / 5 + Math.random() * 0.25;
        const dist = 210 + (i % 2) * 35;
        const sx = w.player.x + Math.cos(ang) * dist;
        const sy = w.player.y + Math.sin(ang) * dist;
        spawnEnemyFromSpec(spec, false, mobType === 'fallenKnightSpirit', ang, false, { x: sx, y: sy });
        spawnParticles(sx, sy, '#c084fc', 6, 95, 3);
      }
      addFloatingText(w.player.x, w.player.y - 42, `👾 [QA] ${spec.name} 5마리 소환!`, '#a5f3fc', 1.15);
    },
    [addFloatingText, mode, spawnEnemyFromSpec, spawnParticles]
  );

  const handleQaEquipOrLevelSkill = useCallback(
    (kind: 'signature' | 'active' | 'passive', id: string) => {
      const w = worldRef.current;
      if (!w || gameOverRef.current) return;
      const p = w.player;
      if (kind === 'signature') {
        p.signatureLevel = Math.min(MAX_COMMON_SKILL_LEVEL, p.signatureLevel + 1);
        addFloatingText(p.x, p.y - 30, `★ ${slimeDef.signatureName} Lv.${p.signatureLevel}`, '#fde047', 1.15);
      } else if (kind === 'active') {
        const aid = id as ActiveSkillId;
        const nextLv = Math.min(MAX_COMMON_SKILL_LEVEL, (p.activeSkills[aid] ?? 0) + 1);
        p.activeSkills[aid] = nextLv;
        w.activeTimers[aid] = 0;
        addFloatingText(p.x, p.y - 30, `⚔️ ${id} Lv.${nextLv}`, '#38bdf8', 1.15);
      } else {
        const pid = id as PassiveSkillId;
        const prevLv = p.passiveSkills[pid] ?? 0;
        const nextLv = Math.min(MAX_COMMON_SKILL_LEVEL, prevLv + 1);
        p.passiveSkills[pid] = nextLv;
        if (pid === 'thickShell') {
          p.maxHp += 20;
          p.hp = Math.min(p.maxHp, p.hp + 20);
        }
        addFloatingText(p.x, p.y - 30, `🛡️ ${id} Lv.${nextLv}`, '#4ade80', 1.15);
      }
      soundEngine.playLevelUp();
      setHud((prev) => ({
        ...prev,
        signatureLevel: p.signatureLevel,
        activeSkills: { ...p.activeSkills },
        passiveSkills: { ...p.passiveSkills },
        maxHp: p.maxHp,
        hp: Math.ceil(p.hp),
      }));
      if (!pausedByModalRef.current) checkEvolution(p);
    },
    [addFloatingText, checkEvolution, slimeDef.signatureName]
  );

  const handleQaJumpToGoldCutoff = useCallback(() => {
    const w = worldRef.current;
    if (!w || gameOverRef.current || mode === 'guest') return;
    if (w.time < 360) {
      w.time = 360;
    } else {
      w.time += 60;
    }
    w.wraithSwarm = true;
    w.wraithWarned = true;
    w.goldCutoffWarned = true;
    w.warningText = '⚠️ 6분 경과: 망령의 저주로 더 이상 골드가 드롭되지 않습니다! (경험치만 획득)';
    w.warningTimer = 5.5;
    w.screenShake = 10;
    w.spawnTimer = 0;
    soundEngine.playBossWarning();
    for (let i = 0; i < 14; i++) {
      const ang = (Math.PI * 2 * i) / 14;
      spawnEnemyFromSpec(FALLEN_KNIGHT_SPIRIT, false, true, ang, false);
    }
    setHud((prev) => ({
      ...prev,
      time: w.time,
      wraithSwarm: true,
      goldCutoff: true,
      warningText: w.warningText,
      spawnPhaseLabel: getSpawnPhaseLabel(w.time),
    }));
  }, [mode, spawnEnemyFromSpec]);

  const finishStage = useCallback(
    (victory: boolean) => {
      if (gameOverRef.current) return;
      gameOverRef.current = true;
      const w = worldRef.current;
      if (!w) return;
      soundEngine.stopBgm();
      if (victory) soundEngine.playVictory();
      else soundEngine.playPlayerHurt();

      if (mode === 'host') coopPeer.send({ type: 'stage_end', victory });

      const bonusGold = victory ? Math.round(stage.clearBonusGold * diff.goldMult) : 0;
      const totalEarned = w.player.runGold + bonusGold;

      const nextSave: SaveData = structuredClone(save);
      nextSave.gold += totalEarned;
      nextSave.stats.totalKills += w.player.kills;
      nextSave.stats.totalRuns += 1;
      nextSave.stats.maxRunKills = Math.max(nextSave.stats.maxRunKills ?? 0, w.player.kills);
      nextSave.stats.projectilesEvadedOrDestroyed += w.evadedCountRun;
      nextSave.stats.fallenKnightsDefeated += w.fallenKillsRun;

      let newlyUnlockedStage = false;
      if (victory) {
        if (stageId === 1 && w.player.hp >= w.player.maxHp * 0.5) nextSave.stats.stage1BossHalfHpClear = true;
        if (stageId === 3 && w.bossSpawnTime !== null && w.time - w.bossSpawnTime <= 10.0) {
          nextSave.stats.golemBoss10sClear = true;
        }
        if (stageId === 4 && w.player.hitsTaken <= 10) {
          nextSave.stats.ninjaStage4LowHitClear = true;
        }
        if (stageId === 5) {
          nextSave.stats.stage3BossClear = true;
          const equippedHeal =
            (w.player.activeSkills.healingRing ?? 0) > 0 ||
            (w.player.passiveSkills.absorptionSponge ?? 0) > 0;
          if (!w.usedHealingSkillThisRun && !equippedHeal) {
            nextSave.stats.vampireNoHealClear = true;
          }
        }
        if (stageId === 6) nextSave.stats.frostQueenClear = true;
        if (stageId === 8) nextSave.stats.voidBossClear = true;
        const nextStg = (stageId + 1) as StageId;
        if (nextStg <= 12 && !nextSave.unlockedStages.includes(nextStg)) {
          nextSave.unlockedStages.push(nextStg);
          newlyUnlockedStage = true;
        }
      }

      const { nextSave: unlockedSave, unlocked } = checkAutoUnlocks(nextSave);

      const res: GameResult = {
        victory,
        stageId,
        difficulty,
        slimeId,
        timeElapsed: w.time,
        kills: w.player.kills,
        goldCollected: w.player.runGold,
        bonusGold,
        level: w.player.level,
        evoStage: w.player.evoStage,
        hitsTaken: w.player.hitsTaken,
        newlyUnlockedSlimes: unlocked,
        newlyUnlockedStage,
      };
      setGameResult(res);
      onFinishRun(unlockedSave, res);
    },
    [diff.goldMult, difficulty, mode, onFinishRun, save, slimeId, stage.clearBonusGold, stageId]
  );

  const damageEnemy = useCallback(
    (enemy: EnemyEntity, baseAmount: number, options?: { isCommon?: boolean; forceCrit?: boolean; critMult?: number; mark?: boolean }) => {
      const w = worldRef.current;
      if (!w || enemy.hp <= 0) return;
      const p = w.player;
      const mods = getPlayerMods(p);
      let dmg = baseAmount * mods.finalDmgMult;
      if (options?.isCommon) dmg *= 1 + slimeDef.commonDmgMod;
      if ((p.slimeId === 'necro' || p.slimeId === 'chrono') && !options?.isCommon) {
        dmg *= 1 + slimeDef.commonDmgMod;
      }

      const eyeLv = p.passiveSkills.huntersEye ?? 0;
      if (eyeLv > 0) {
        const eye = getHuntersEyeStats(eyeLv);
        if (enemy.hp / Math.max(1, enemy.maxHp) < eye.threshold) dmg *= 1 + eye.bonus;
      }

      // Shop Passive: comboRhythm (+2% stacked DMG per consecutive hit on same enemy)
      const comboLv = p.passiveSkills.comboRhythm ?? 0;
      if (comboLv > 0) {
        const cs = getComboRhythmStats(comboLv);
        const mult = getSkillDuplicateMult(saveRef.current, 'comboRhythm');
        const curStacks = enemy.comboTimer && enemy.comboTimer > 0 ? enemy.comboStacks ?? 0 : 0;
        const nextStacks = Math.min(cs.maxStacks, curStacks + 1);
        enemy.comboStacks = nextStacks;
        enemy.comboTimer = 3.0;
        dmg *= 1 + nextStacks * cs.perStack * mult;
      }

      const isCrit = options?.forceCrit || Math.random() < mods.critChance;
      if (isCrit) dmg *= options?.critMult ?? 2;
      const finalDmg = Math.max(1, Math.round(dmg));

      if (options?.mark) {
        enemy.marked = true;
        enemy.markTimer = 10;
      }

      if (mode === 'guest') {
        coopPeer.send({
          type: 'guest_damage_enemy',
          enemyId: enemy.id,
          amount: finalDmg,
          crit: isCrit,
          mark: options?.mark,
        });
        enemy.hp -= finalDmg;
        enemy.hitFlash = 0.1;
        if (showDamageNumbersRef.current) {
          addFloatingText(enemy.x, enemy.y - enemy.radius - 6, `${finalDmg}`, isCrit ? '#fbbf24' : '#f8fafc', isCrit ? 1.25 : 0.95);
        }
        soundEngine.playHit(isCrit);
        return;
      }

      enemy.hp -= finalDmg;
      enemy.hitFlash = 0.1; // Crisp 0.1s white hit-flash
      soundEngine.playHit(isCrit);
      if (showDamageNumbersRef.current) {
        addFloatingText(
          enemy.x + (Math.random() - 0.5) * 14,
          enemy.y - enemy.radius - 6,
          isCrit ? `${finalDmg}!` : `${finalDmg}`,
          isCrit ? '#fbbf24' : '#f8fafc',
          isCrit ? 1.25 : 0.95
        );
      }
      if (isCrit) {
        spawnParticles(enemy.x, enemy.y, '#fbbf24', 6, 155, 4);
        spawnParticles(enemy.x, enemy.y, '#fef9c3', 4, 180, 3);
      } else {
        // Subtle crisp hit debris spark on every strike
        spawnParticles(enemy.x, enemy.y, '#e0f2fe', 2, 105, 3);
      }

      if (isCrit && p.slimeId === 'ninja') {
        p.ninjaCrits = (p.ninjaCrits ?? 0) + 1;
        checkEvolution(p);
      }

      if (enemy.hp <= 0) {
        w.player.kills += 1;
        if (enemy.isSpirit) w.fallenKillsRun += 1;
        // Chrono Slime: killing enemies inside distortion zone reduces all active skill CDs by 0.3s
        if (p.slimeId === 'chrono') {
          const inDistort = w.hazards.some(
            (hz) => hz.kind === 'chronoField' && Math.hypot(enemy.x - hz.x, enemy.y - hz.y) <= hz.radius + enemy.radius
          );
          if (inDistort) {
            p.chronoDistortKills = (p.chronoDistortKills ?? 0) + 1;
            for (const k of Object.keys(w.activeTimers) as ActiveSkillId[]) {
              w.activeTimers[k] = Math.max(0, w.activeTimers[k] - 0.3);
            }
            checkEvolution(p);
          }
        }
        // Majin Slime: Biotic Absorption (+1 stack per kill, pink energy orb pulled into body)
        if (p.slimeId === 'majin') {
          const prevStacks = p.absorptionStacks ?? 0;
          const nextStacks = prevStacks + 1;
          p.absorptionStacks = nextStacks;
          if (w.majinOrbs.length < 28) {
            w.majinOrbs.push({ x: enemy.x, y: enemy.y, life: 0.55 });
          }
          if (prevStacks < 100 && nextStacks >= 100) {
            p.maxHp += 40;
            p.hp = Math.min(p.maxHp, p.hp + 40);
            addFloatingText(p.x, p.y - 44, '흡수 100! 크기 1.25x · HP+40', '#f472b6', 1.25);
            soundEngine.playEvolution();
          } else if (prevStacks < 300 && nextStacks >= 300) {
            addFloatingText(p.x, p.y - 44, '흡수 300! 크기 1.55x · 충격파 각성!', '#f472b6', 1.3);
            soundEngine.playEvolution();
          } else if (prevStacks < 600 && nextStacks >= 600) {
            p.maxHp += 80;
            p.hp = Math.min(p.maxHp, p.hp + 80);
            addFloatingText(p.x, p.y - 44, '흡수 600! 크기 1.85x · HP+120', '#ec4899', 1.35);
            soundEngine.playEvolution();
          }
          checkEvolution(p);
        }
        // White flash + pixel fragment explosion on death!
        spawnParticles(enemy.x, enemy.y, '#ffffff', enemy.isBoss ? 18 : 5, enemy.isBoss ? 260 : 125, enemy.isBoss ? 6 : 4);
        spawnParticles(enemy.x, enemy.y, enemy.isBoss ? '#fbbf24' : enemy.isSpirit ? '#38bdf8' : '#fb7185', enemy.isBoss ? 30 : 9, enemy.isBoss ? 240 : 145, enemy.isBoss ? 6 : 4);
        if (enemy.isBoss) {
          spawnParticles(enemy.x, enemy.y, '#c084fc', 18, 220, 5);
        }

        // Absorption Sponge passive (Lv.1 -> Lv.50!)
        const spongeLv = p.passiveSkills.absorptionSponge ?? 0;
        if (spongeLv > 0 && !p.isGhost) {
          p.spongeKillCounter += 1;
          const sp = getAbsorptionSpongeStats(spongeLv);
          if (p.spongeKillCounter >= sp.reqKills) {
            p.spongeKillCounter = 0;
            const rawHeal = Math.max(2, Math.round(p.maxHp * sp.healPct));
            const healAmt = p.slimeId === 'vampire' ? Math.max(1, Math.round(rawHeal * 0.3)) : rawHeal;
            p.hp = Math.min(p.maxHp, p.hp + healAmt);
            addFloatingText(p.x, p.y - 30, `+${healAmt} HP`, '#4ade80', 1.0);
            if (sp.boostSec > 0) {
              p.speedBoostTimer = sp.boostSec;
              addFloatingText(p.x, p.y - 46, '이속 +25%!', '#38bdf8', 0.95);
            }
          }
        }

        // Chain Ember domino explosion on kill with scattering pixel sparks!
        if (enemy.emberSeed) {
          const seed = enemy.emberSeed;
          enemy.emberSeed = undefined;
          soundEngine.playExplosion();
          spawnParticles(enemy.x, enemy.y, '#fb923c', 12, 185, 5);
          spawnParticles(enemy.x, enemy.y, '#fef08a', 8, 220, 3);
          w.hazards.push({
            id: nextIdRef.current++,
            kind: 'shockwave',
            x: enemy.x,
            y: enemy.y,
            radius: 14,
            maxRadius: seed.radius,
            damage: seed.damage,
            life: 0.28,
            maxLife: 0.28,
            tickTimer: 0,
            slow: 0,
            color: '#fb923c',
            hitIds: [],
          });
          if (seed.spread > 0) {
            const nearby = w.enemies
              .filter((o) => o.id !== enemy.id && o.hp > 0 && !o.emberSeed)
              .map((o) => ({ o, d: Math.hypot(o.x - enemy.x, o.y - enemy.y) }))
              .filter((it) => it.d <= seed.radius + 95)
              .sort((a, b) => a.d - b.d)
              .slice(0, seed.spread);
            for (const it of nearby) {
              it.o.emberSeed = {
                damage: seed.damage,
                radius: seed.radius,
                spread: Math.max(0, seed.spread - 1),
              };
            }
          }
        }

        if (enemy.marked && p.slimeId === 'goblin') {
          p.bountyKills++;
          const isEvo3 = p.evoStage === 3;
          const baseBonus = isEvo3 ? 35 : 20;
          const extraGold = w.time >= 360 ? 0 : Math.round(baseBonus * mods.goldMult);
          if (extraGold > 0) {
            p.runGold += extraGold;
            addFloatingText(enemy.x, enemy.y - 24, `+${extraGold}G 표식!`, '#fbbf24', 1.15);
            soundEngine.playCoin();
          } else {
            addFloatingText(enemy.x, enemy.y - 24, `표식 처치 (골드 0G)`, '#94a3b8', 1.0);
          }
          // Modest Stage 1 burst (50px, 16 DMG) upgrading to 85px (20 DMG) at Stage 3 Evolution
          const burstRadius = isEvo3 ? 85 : 50;
          const burstDmg = isEvo3 ? 20 : 16;
          const coinCount = isEvo3 ? 8 : 5;
          const coinSpd = isEvo3 ? 230 : 175;
          w.hazards.push({
            id: nextIdRef.current++,
            kind: 'shockwave',
            x: enemy.x,
            y: enemy.y,
            radius: 10,
            maxRadius: burstRadius,
            damage: burstDmg,
            life: 0.24,
            maxLife: 0.24,
            tickTimer: 0,
            slow: 0,
            color: '#fbbf24',
            hitIds: [],
          });
          for (let i = 0; i < coinCount; i++) {
            const a = (i / coinCount) * Math.PI * 2;
            w.projectiles.push({
              id: nextIdRef.current++,
              kind: 'goldCoin',
              fromEnemy: false,
              x: enemy.x,
              y: enemy.y,
              vx: Math.cos(a) * coinSpd,
              vy: Math.sin(a) * coinSpd,
              radius: 6,
              damage: burstDmg,
              pierce: 1,
              hitIds: [],
              life: burstRadius / coinSpd,
              maxLife: burstRadius / coinSpd,
              color: '#fbbf24',
            });
          }
        }

        if (p.slimeId === 'necro') {
          const cap = p.evoStage === 3 ? 15 : 8;
          const chance = p.evoStage >= 2 ? 0.32 : 0.25;
          if (Math.random() < chance && w.allies.length < cap) {
            const isGiant = p.evoStage === 3;
            w.allies.push({
              id: nextIdRef.current++,
              x: enemy.x,
              y: enemy.y,
              hp: isGiant ? 90 : 40,
              maxHp: isGiant ? 90 : 40,
              damage: isGiant ? 40 : 20,
              giant: isGiant,
              attackCd: 0,
              animPhase: Math.random() * 6,
            });
            p.wraithsRaised++;
            addFloatingText(enemy.x, enemy.y - 18, isGiant ? '거대 망령!' : '망령 소환', '#22d3ee', 0.9);
            checkEvolution(p);
          }
        }

        w.pickups.push({
          id: nextIdRef.current++,
          kind: 'xp',
          x: enemy.x + (Math.random() - 0.5) * 14,
          y: enemy.y + (Math.random() - 0.5) * 14,
          value: enemy.xp,
          life: 25,
          bobPhase: Math.random() * 6,
        });
        if (w.time < 360 && (enemy.isBoss || Math.random() < 0.55) && enemy.gold > 0) {
          w.pickups.push({
            id: nextIdRef.current++,
            kind: enemy.isBoss ? 'bigGold' : 'gold',
            x: enemy.x + (Math.random() - 0.5) * 18,
            y: enemy.y + (Math.random() - 0.5) * 18,
            value: enemy.gold,
            life: 25,
            bobPhase: Math.random() * 6,
          });
        }
        // Disable ground heal-pack drops completely on HARD & NIGHTMARE (EASY/NORMAL = 4.5% for +20 HP)
        if ((difficulty === 'EASY' || difficulty === 'NORMAL') && Math.random() < 0.045) {
          w.pickups.push({
            id: nextIdRef.current++,
            kind: 'heal',
            x: enemy.x,
            y: enemy.y,
            value: 20,
            life: 25,
            bobPhase: 0,
          });
        }

        if (enemy.type === 'sporeSoldier' || enemy.type === 'miniShroom') {
          enemyZonesRef.current.push({
            id: nextIdRef.current++,
            kind: 'poison',
            x: enemy.x,
            y: enemy.y,
            radius: 40,
            damage: 6,
            life: 1.5,
            maxLife: 1.5,
            tickTimer: 0.25,
            color: '#4ade80',
          });
          spawnParticles(enemy.x, enemy.y, '#84cc16', 10, 110, 4);
        }

        if (enemy.isBoss) {
          w.bossDefeated = true;
          finishStage(true);
        }
      }
    },
    [addFloatingText, checkEvolution, difficulty, finishStage, getPlayerMods, mode, slimeDef.commonDmgMod, spawnParticles]
  );

  const hurtPlayer = useCallback(
    (amount: number, attacker?: { x: number; y: number }) => {
      const w = worldRef.current;
      if (!w) return;
      const p = w.player;
      if (p.isGhost || p.invulnTimer > 0 || p.barrierTimer > 0 || pausedByModalRef.current || gameOverRef.current) {
        return;
      }

      if (p.slimeId === 'mirror' && p.mirrorWards > 0) {
        p.mirrorWards--;
        p.mirrorReflections++;
        p.invulnTimer = 0.25;
        w.evadedCountRun++;
        soundEngine.playMirror();
        const dirAngle = attacker
          ? Math.atan2(attacker.y - p.y, attacker.x - p.x)
          : Math.atan2(p.facingY, p.facingX);
        const spreads = p.evoStage === 3 ? [-0.22, 0, 0.22] : [0];
        for (const off of spreads) {
          w.projectiles.push({
            id: nextIdRef.current++,
            kind: 'mirrorLaser',
            fromEnemy: false,
            x: p.x,
            y: p.y,
            vx: Math.cos(dirAngle + off) * 560,
            vy: Math.sin(dirAngle + off) * 560,
            radius: 9,
            damage: p.evoStage >= 2 ? 78 : 60,
            pierce: 99,
            hitIds: [],
            life: 0.75,
            maxLife: 0.75,
            color: p.evoStage === 3 ? '#f472b6' : '#e0f2fe',
          });
        }
        addFloatingText(p.x, p.y - 30, '거울 반사!', '#38bdf8', 1.1);
        checkEvolution(p);
        return;
      }

      if (p.slimeId === 'golem' && p.rockArmor > 0) {
        p.rockArmor--;
        p.rockBlasts++;
        p.invulnTimer = 0.35;
        w.screenShake = 8;
        soundEngine.playExplosion();
        w.hazards.push({
          id: nextIdRef.current++,
          kind: 'rockBlast',
          x: p.x,
          y: p.y,
          radius: 18,
          maxRadius: 110,
          damage: p.evoStage >= 2 ? 68 : 50,
          life: 0.32,
          maxLife: 0.32,
          tickTimer: 0,
          slow: 0,
          color: '#f59e0b',
          hitIds: [],
        });
        for (const e of w.enemies) {
          if (Math.hypot(e.x - p.x, e.y - p.y) <= 110 + e.radius) {
            e.stunTimer = Math.max(e.stunTimer, 1.0);
          }
        }
        addFloatingText(p.x, p.y - 30, '바위 갑옷 폭발!', '#f59e0b', 1.15);
        checkEvolution(p);
        return;
      }

      // Shop Passive: thickShell damage reduction & thornBody contact reflect
      const shellLv = p.passiveSkills.thickShell ?? 0;
      const dmgReduce = shellLv > 0 ? Math.min(0.5, getThickShellStats(shellLv).dmgReduce * getSkillDuplicateMult(saveRef.current, 'thickShell')) : 0;
      const finalAmount = Math.max(1, Math.round(amount * (1 - dmgReduce)));

      if (attacker) {
        const thornLv = p.passiveSkills.thornBody ?? 0;
        if (thornLv > 0) {
          const ts = getThornBodyStats(thornLv);
          const mult = getSkillDuplicateMult(saveRef.current, 'thornBody');
          const enemyAttacker = w.enemies.find((en) => en.x === attacker.x && en.y === attacker.y && en.hp > 0);
          if (enemyAttacker) {
            damageEnemy(enemyAttacker, Math.max(1, Math.round(amount * ts.reflectMult * mult)), { isCommon: true });
            const dx = enemyAttacker.x - p.x;
            const dy = enemyAttacker.y - p.y;
            const d = Math.hypot(dx, dy) || 1;
            enemyAttacker.x += (dx / d) * ts.knockback;
            enemyAttacker.y += (dy / d) * ts.knockback;
          }
        }
      }

      p.hp = Math.max(0, p.hp - finalAmount);
      p.hitsTaken += 1;
      p.hitFlash = 0.1; // crisp 0.1s white hit-flash
      p.invulnTimer = 0.5;
      w.screenShake = 6;
      soundEngine.playPlayerHurt();
      addFloatingText(p.x, p.y - 26, `-${finalAmount}`, '#ef4444', 1.1);

      if (p.hp <= 0) {
        if (mode !== 'solo' && Array.from(w.remotePlayers.values()).some((rp) => !rp.isGhost)) {
          p.isGhost = true;
          p.reviveProgress = 0;
          addFloatingText(p.x, p.y - 34, '유령화! 동료가 가까이 오면 부활', '#e2e8f0', 1.1);
        } else {
          finishStage(false);
        }
      }
    },
    [addFloatingText, checkEvolution, finishStage, mode]
  );

  useEffect(() => {
    soundEngine.setMuted(save.muted);
    soundEngine.startBgm('battle');
    lightBeamsRef.current = [];
    projTrailsRef.current.clear();
    bossTelegraphsRef.current.clear();
    bossHazardsRef.current = [];
    enemyZonesRef.current = [];
    playerDebuffRef.current = { slowTimer: 0, rootTimer: 0, stunTimer: 0 };
    setRerollsLeft(5);
    setSkipsLeft(2);

    const startHp = slimeDef.baseHp + save.upgrades.maxHp * 15;
    // Random landmark position for Boss Summon Altar (>= 1,400px away from spawn across 4500x4500)
    const altarAng = Math.random() * Math.PI * 2;
    const altarDist = 1450 + Math.random() * 450;
    const altarX = Math.round(Math.cos(altarAng) * altarDist);
    const altarY = Math.round(Math.sin(altarAng) * altarDist);

    // Spawn 10 wooden & gold-trimmed Treasure Chests across the 4500x4500 world (>= 600px apart)
    const initialChests: TreasureChestEntity[] = [];
    let guard = 0;
    while (initialChests.length < 10 && guard < 1600) {
      guard++;
      const minChestGap = guard < 1100 ? 600 : 420;
      const cx = Math.round((Math.random() * 2 - 1) * (WORLD_HALF - 220));
      const cy = Math.round((Math.random() * 2 - 1) * (WORLD_HALF - 220));
      if (Math.hypot(cx, cy) < 320) continue;
      if (Math.hypot(cx - altarX, cy - altarY) < 260) continue;
      if (initialChests.some((c) => Math.hypot(c.x - cx, c.y - cy) < minChestGap)) continue;
      initialChests.push({ id: initialChests.length + 1, x: cx, y: cy, opened: false });
    }

    // Spawn 2 Map-Wide Golden Magnet Items (>= 700px from player spawn, >= 600px apart)
    const initialMagnets: MapMagnetEntity[] = [];
    let magGuard = 0;
    while (initialMagnets.length < 2 && magGuard < 800) {
      magGuard++;
      const minMagGap = magGuard < 500 ? 1000 : 600;
      const mx = Math.round((Math.random() * 2 - 1) * (WORLD_HALF - 250));
      const my = Math.round((Math.random() * 2 - 1) * (WORLD_HALF - 250));
      if (Math.hypot(mx, my) < 700) continue;
      if (Math.hypot(mx - altarX, my - altarY) < 320) continue;
      if (initialChests.some((c) => Math.hypot(c.x - mx, c.y - my) < 200)) continue;
      if (initialMagnets.some((m) => Math.hypot(m.x - mx, m.y - my) < minMagGap)) continue;
      initialMagnets.push({
        id: initialMagnets.length + 1,
        x: mx,
        y: my,
        collected: false,
        bobPhase: Math.random() * Math.PI * 2,
      });
    }

    worldRef.current = {
      time: 0,
      spawnTimer: 0.8,
      wraithWarned: false,
      wraithSwarm: false,
      goldCutoffWarned: false,
      warningText: null,
      warningTimer: 0,
      chestBanner: null,
      chestBannerTimer: 0,
      bossSummoned: false,
      bossDefeated: false,
      bossId: null,
      bossSpawnTime: null,
      usedHealingSkillThisRun: false,
      vampireHealBucket: 0,
      thunderCastCount: 0,
      majinOrbs: [],
      altar: { x: altarX, y: altarY, charge: 0 },
      chests: initialChests,
      chestsOpened: 0,
      magnets: initialMagnets,
      slimeTrail: [],
      screenShake: 0,
      snapshotTimer: 0,
      hudTimer: 0,
      attackFlashTimer: 0,
      dustTimer: 0,
      lastHopLandingIdx: -1,
      evadedCountRun: 0,
      fallenKillsRun: 0,
      sigTimer: 0.25,
      bountyTimer: 1.5,
      missileTimer: 1.2,
      activeTimers: {
        slimeVortex: 1.8,
        boomerangSickle: 1.0,
        chainEmber: 1.4,
        ricochetOrb: 1.1,
        linearBeam: 2.0,
        jellyMine: 1.2,
        giantSnowball: 1.2,
        thornVines: 1.5,
        lightningRods: 1.6,
        flameRing: 0.5,
        iceShards: 1.0,
        gravityHammer: 1.4,
        venomWasps: 1.3,
        healingRing: 2.0,
        oilBarrel: 1.3,
        windCyclone: 0.5,
        acidCloud: 1.5,
        splittingBoulder: 1.1,
      },
      player: {
        id: coopPeer.getStatus().myPeerId || (mode === 'host' ? 'host' : mode === 'guest' ? 'guest' : 'solo'),
        slimeId,
        x: 0,
        y: 0,
        vx: 0,
        vy: 0,
        facingX: 1,
        facingY: 0,
        hp: startHp,
        maxHp: startHp,
        speed: slimeDef.baseSpeed,
        level: 1,
        xp: 0,
        xpToNext: 50,
        kills: 0,
        runGold: 0,
        invulnTimer: 0.6,
        barrierTimer: 0,
        barrierRadius: 120,
        evoStage: 1,
        evoProgress: 0,
        hitFlash: 0,
        hitsTaken: 0,
        isGhost: false,
        reviveProgress: 0,
        speedBoostTimer: 0,
        spongeKillCounter: 0,
        activeSkills: {},
        passiveSkills: {},
        signatureLevel: 1,
        diceValue: 3,
        sixRolls: 0,
        rockArmor: slimeId === 'golem' ? 1 : 0,
        rockArmorTimer: 5,
        walkDistance: 0,
        mirrorWards: slimeId === 'mirror' ? 1 : 0,
        mirrorWardTimer: 3,
        mechaHeat: 0,
        mechaOverheated: 0,
        mechaFrenzyTime: 0,
        bountyKills: 0,
        chainExplosions: 0,
        rockBlasts: 0,
        mirrorReflections: 0,
        wraithsRaised: 0,
        vampireLifesteal: 0,
        ninjaCrits: 0,
        thunderShocks: 0,
        chronoDistortKills: 0,
        absorptionStacks: 0,
        wobblePhase: 0,
      },
      remotePlayer: null,
      remotePlayers: new Map(),
      enemies: [],
      projectiles: [],
      hazards: [],
      pickups: [],
      allies: [],
      texts: [],
      particles: [],
    };

    const unsubCoop = coopPeer.onMessage((msg, fromPeerId) => {
      const w = worldRef.current;
      if (!w) return;
      if (msg.type === 'guest_state' && mode === 'host') {
        const member = coopPeer.getMemberById(fromPeerId);
        const enriched: RemotePlayerState = {
          ...msg.player,
          nickname: msg.player.nickname ?? member?.nickname ?? '동료',
          color: msg.player.color ?? member?.color ?? '#38bdf8',
        };
        w.remotePlayers.set(enriched.id || fromPeerId, enriched);
        w.remotePlayer = enriched;
      } else if (msg.type === 'guest_damage_enemy' && mode === 'host') {
        const target = w.enemies.find((e) => e.id === msg.enemyId);
        if (target && target.hp > 0) {
          target.hp -= msg.amount;
          target.hitFlash = 0.1;
          if (msg.mark) target.marked = true;
          if (target.hp <= 0) {
            w.enemies = w.enemies.filter((e) => e.id !== target.id);
            w.pickups.push({ id: nextIdRef.current++, kind: 'xp', x: target.x, y: target.y, value: target.xp, life: 25, bobPhase: 0 });
            if (target.isBoss) finishStage(true);
          }
        }
      } else if (msg.type === 'guest_summon_boss' && mode === 'host') {
        handleSummonBoss();
      } else if (msg.type === 'guest_open_chest' && mode === 'host') {
        const chest = w.chests.find((c) => c.id === msg.chestId);
        if (chest && !chest.opened) {
          const prevMult = 1 + w.chestsOpened * 0.05;
          chest.opened = true;
          w.chestsOpened += 1;
          const nextMult = 1 + w.chestsOpened * 0.05;
          const scaleFactor = nextMult / prevMult;
          for (const en of w.enemies) {
            en.maxHp = Math.round(en.maxHp * scaleFactor);
            en.hp = Math.round(en.hp * scaleFactor);
            en.damage = Math.round(en.damage * scaleFactor);
          }
          const goldReward = Math.round(250 * (1 + (stageId - 1) * 0.25) * diff.goldMult);
          const pct = w.chestsOpened * 5;
          w.chestBanner = `⚠️ ${msg.nickname}님이 보물상자를 열어 난이도가 5% 상승했습니다! (누적 +${pct}%)`;
          w.chestBannerTimer = 4.2;
          soundEngine.playLevelUp();
          coopPeer.send({
            type: 'chest_opened',
            chestId: chest.id,
            nickname: msg.nickname,
            totalOpened: w.chestsOpened,
            goldReward,
          });
        }
      } else if (msg.type === 'chest_opened' && mode === 'guest') {
        const chest = w.chests.find((c) => c.id === msg.chestId);
        if (chest) chest.opened = true;
        w.chestsOpened = msg.totalOpened;
        const pct = msg.totalOpened * 5;
        w.chestBanner = `⚠️ ${msg.nickname}님이 보물상자를 열어 난이도가 5% 상승했습니다! (누적 +${pct}%)`;
        w.chestBannerTimer = 4.2;
        soundEngine.playLevelUp();
      } else if (msg.type === 'world_snap' && mode === 'guest') {
        w.time = msg.time;
        w.bossSummoned = msg.bossSummoned;
        w.wraithSwarm = msg.wraithSwarm;
        if (msg.altarX !== undefined && msg.altarY !== undefined) {
          w.altar.x = msg.altarX;
          w.altar.y = msg.altarY;
          w.altar.charge = msg.altarCharge ?? 0;
        }
        if (msg.chests) w.chests = msg.chests;
        if (msg.chestsOpened !== undefined) w.chestsOpened = msg.chestsOpened;
        if (msg.magnets) w.magnets = msg.magnets;
        if (msg.players && Array.isArray(msg.players)) {
          const nextMap = new Map<string, RemotePlayerState>();
          for (const pl of msg.players) {
            if (pl.id !== w.player.id) {
              nextMap.set(pl.id, pl);
            }
          }
          w.remotePlayers = nextMap;
          w.remotePlayer = msg.hostPlayer;
        } else {
          w.remotePlayers.set(msg.hostPlayer.id, msg.hostPlayer);
          w.remotePlayer = msg.hostPlayer;
        }
        w.enemies = msg.enemies.map((se) => ({
          id: se.id,
          type: se.t,
          x: se.x,
          y: se.y,
          vx: 0,
          vy: 0,
          hp: se.hp,
          maxHp: se.mhp,
          speed: 0,
          damage: 14,
          radius: se.r,
          xp: 16,
          gold: 12,
          isBoss: se.b === 1,
          isSpirit: se.s === 1,
          ranged: false,
          fireCooldown: 99,
          fireRate: 99,
          projSpeed: 0,
          hitFlash: se.hf,
          slowTimer: 0,
          stunTimer: se.st,
          marked: se.m === 1,
          markTimer: se.m === 1 ? 5 : 0,
          animPhase: w.time,
          bossPatternTimer: 99,
          bossPhase: 0,
        }));
      } else if (msg.type === 'revive_tick') {
        if (w.player.isGhost && msg.targetId === w.player.id) {
          w.player.reviveProgress += msg.dt;
          if (w.player.reviveProgress >= 2.0) {
            w.player.isGhost = false;
            w.player.reviveProgress = 0;
            w.player.hp = Math.round(w.player.maxHp * 0.6);
            activateRepulsionBarrier();
            addFloatingText(w.player.x, w.player.y - 30, '부활 완료!', '#4ade80', 1.25);
          }
        }
      } else if (msg.type === 'stage_end' && mode === 'guest') {
        finishStage(msg.victory);
      }
    });

    const onKeyDown = (e: KeyboardEvent) => {
      const k = e.key.toLowerCase();
      if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(k)) e.preventDefault();
      if (k === 'm' && !e.repeat && !pausedByModalRef.current && !gameOverRef.current) {
        mapOpenRef.current = !mapOpenRef.current;
        setShowMap(mapOpenRef.current);
        return;
      }
      if (k === 'escape' && !e.repeat) {
        if (mapOpenRef.current) {
          mapOpenRef.current = false;
          setShowMap(false);
          return;
        }
        if (!gameOverRef.current && !modalBlockingPauseRef.current) {
          const next = !pauseOpenRef.current;
          pauseOpenRef.current = next;
          // ONLY pause game loop in SOLO mode; COOP keeps running in real time!
          if (isSoloMode) {
            pausedByModalRef.current = next;
            if (!next) {
              activateRepulsionBarrier();
            }
          }
          setPauseOpen(next);
          if (!next) setSettingsOpen(false);
          soundEngine.playClick();
          return;
        }
      }
      keysRef.current.add(k);
    };
    const onKeyUp = (e: KeyboardEvent) => {
      keysRef.current.delete(e.key.toLowerCase());
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);

    const resize = () => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      canvas.width = window.innerWidth;
      canvas.height = window.innerHeight;
      const ctx = canvas.getContext('2d');
      if (ctx) ctx.imageSmoothingEnabled = false;
    };
    resize();
    window.addEventListener('resize', resize);

    const findNearestEnemies = (x: number, y: number, count: number, maxDist = 720): EnemyEntity[] => {
      const w = worldRef.current!;
      return w.enemies
        .filter((e) => e.hp > 0)
        .map((e) => ({ e, d: Math.hypot(e.x - x, e.y - y) }))
        .filter((it) => it.d <= maxDist)
        .sort((a, b) => a.d - b.d)
        .slice(0, count)
        .map((it) => it.e);
    };

    const castActiveSkill = (skillId: ActiveSkillId, lv: number) => {
      const w = worldRef.current!;
      const p = w.player;
      w.attackFlashTimer = 0.14;
      const st = getActiveSkillStats(skillId, lv);

      switch (skillId) {
        case 'slimeVortex': {
          const count = st.count ?? 1;
          const targets = findNearestEnemies(p.x, p.y, count, 560);
          for (let i = 0; i < count; i++) {
            const t = targets[i];
            const tx = t ? t.x : p.x + Math.cos(Math.random() * Math.PI * 2) * 160;
            const ty = t ? t.y : p.y + Math.sin(Math.random() * Math.PI * 2) * 160;
            w.hazards.push({
              id: nextIdRef.current++,
              kind: 'vortex',
              x: tx,
              y: ty,
              radius: st.radius ?? 55,
              maxRadius: st.radius ?? 55,
              damage: st.damage,
              life: 1.0,
              maxLife: 1.0,
              tickTimer: 0.1,
              slow: 0.2,
              stun: st.stun ?? 0,
              color: '#818cf8',
            });
          }
          break;
        }
        case 'boomerangSickle': {
          const count = st.count ?? 1;
          const targets = findNearestEnemies(p.x, p.y, 1, 680);
          const baseAngle = targets[0]
            ? Math.atan2(targets[0].y - p.y, targets[0].x - p.x)
            : Math.atan2(p.facingY, p.facingX);
          const spread =
            count === 4
              ? [-0.42, -0.14, 0.14, 0.42]
              : count === 3
                ? [-0.32, 0, 0.32]
                : count === 2
                  ? [-0.18, 0.18]
                  : [0];
          for (const off of spread) {
            const a = baseAngle + off;
            const id = nextIdRef.current++;
            w.projectiles.push({
              id,
              kind: 'boomerangSickle',
              fromEnemy: false,
              x: p.x,
              y: p.y,
              vx: Math.cos(a) * 395,
              vy: Math.sin(a) * 395,
              radius: lv >= 5 ? 14 : lv >= 3 ? 11 : 9,
              damage: st.damage,
              returnDamage: st.returnDamage ?? st.damage,
              returning: false,
              spinAngle: 0,
              pullOnReturn: st.pullOnReturn,
              pierce: 99,
              hitIds: [],
              life: 1.65,
              maxLife: 1.65,
              color: lv >= 5 ? '#22d3ee' : '#fbbf24',
            });
            projTrailsRef.current.set(id, []);
          }
          break;
        }
        case 'chainEmber': {
          const count = st.count ?? 1;
          const targets = findNearestEnemies(p.x, p.y, count, 620).filter((e) => !e.emberSeed);
          const pool = targets.length > 0 ? targets : findNearestEnemies(p.x, p.y, count, 620);
          for (const t of pool) {
            t.emberSeed = {
              damage: st.damage,
              radius: st.radius ?? 50,
              spread: st.spread ?? 0,
            };
          }
          break;
        }
        case 'ricochetOrb': {
          const count = st.count ?? 1;
          const targets = findNearestEnemies(p.x, p.y, count, 660);
          for (let i = 0; i < count; i++) {
            const t = targets[i % Math.max(1, targets.length)];
            const a = t
              ? Math.atan2(t.y - p.y, t.x - p.x)
              : Math.atan2(p.facingY, p.facingX) + (i - 0.5) * 0.2;
            const id = nextIdRef.current++;
            w.projectiles.push({
              id,
              kind: 'ricochetOrb',
              fromEnemy: false,
              x: p.x,
              y: p.y,
              vx: Math.cos(a) * 435,
              vy: Math.sin(a) * 435,
              radius: lv >= 4 ? 10 : 8,
              damage: st.damage,
              bouncesLeft: st.bounces ?? 1,
              bounceCritMult: st.critMult ?? 1,
              finalBurstRadius: st.finalBurstRadius ?? 0,
              pierce: 1,
              hitIds: [],
              life: 2.8,
              maxLife: 2.8,
              color: '#facc15',
            });
            projTrailsRef.current.set(id, []);
          }
          break;
        }
        case 'linearBeam': {
          const targets = findNearestEnemies(p.x, p.y, 1, 700);
          const a = targets[0]
            ? Math.atan2(targets[0].y - p.y, targets[0].x - p.x)
            : Math.atan2(p.facingY, p.facingX);
          lightBeamsRef.current.push({
            id: nextIdRef.current++,
            x: p.x,
            y: p.y,
            angle: a,
            width: st.beamWidth ?? 12,
            length: 580,
            damage: st.damage,
            aimTimer: 0.4,
            fireTimer: 0.25,
            fired: false,
            crossed: Boolean(st.crossed),
            color: '#22d3ee',
          });
          break;
        }
        case 'jellyMine': {
          w.hazards.push({
            id: nextIdRef.current++,
            kind: 'jellyMine',
            x: p.x - p.facingX * 16,
            y: p.y - p.facingY * 16,
            radius: st.radius ?? 45,
            maxRadius: st.radius ?? 45,
            damage: st.damage,
            life: 2.5,
            maxLife: 2.5,
            tickTimer: 0,
            slow: 0,
            knockback: st.knockback ?? 0,
            leaveFirePuddle: Boolean(st.leaveFirePuddle),
            color: '#fb7185',
          });
          break;
        }
        // ── 12 New Unlockable Shop Active Skills ──
        case 'giantSnowball': {
          const dupMult = getSkillDuplicateMult(saveRef.current, 'giantSnowball');
          const count = st.count ?? 1;
          const targets = findNearestEnemies(p.x, p.y, count, 640);
          for (let i = 0; i < count; i++) {
            const t = targets[i];
            const ang = t
              ? Math.atan2(t.y - p.y, t.x - p.x)
              : Math.atan2(p.facingY, p.facingX) + (i - (count - 1) / 2) * 0.45;
            const r0 = st.radius ?? 18;
            const lensMult = getPlayerMods(p).projSpeedMult;
            w.projectiles.push({
              id: nextIdRef.current++,
              kind: 'snowball',
              fromEnemy: false,
              x: p.x,
              y: p.y,
              vx: Math.cos(ang) * 230 * lensMult,
              vy: Math.sin(ang) * 230 * lensMult,
              radius: r0,
              origRadius: r0,
              snowballDist: 0,
              damage: Math.round(st.damage * dupMult),
              pierce: 99,
              hitIds: [],
              life: 2.2 * lensMult,
              maxLife: 2.2 * lensMult,
              color: '#e0f2fe',
              accent: '#7dd3fc',
              spinAngle: 0,
            });
          }
          break;
        }
        case 'thornVines': {
          const dupMult = getSkillDuplicateMult(saveRef.current, 'thornVines');
          const count = st.count ?? 1;
          const targets = findNearestEnemies(p.x, p.y, count, 560);
          for (let i = 0; i < count; i++) {
            const t = targets[i];
            const ang = Math.random() * Math.PI * 2;
            const tx = t ? t.x : p.x + Math.cos(ang) * 140;
            const ty = t ? t.y : p.y + Math.sin(ang) * 140;
            w.hazards.push({
              id: nextIdRef.current++,
              kind: 'thornVines',
              x: tx,
              y: ty,
              radius: st.radius ?? 55,
              maxRadius: st.radius ?? 55,
              damage: Math.round(st.damage * dupMult),
              life: 3.5,
              maxLife: 3.5,
              tickTimer: 0.1,
              slow: 0.35,
              rootSec: lv >= 5 ? 1.4 : lv >= 3 ? 1.2 : 1.0,
              color: '#16a34a',
              hitIds: [],
            });
          }
          break;
        }
        case 'lightningRods': {
          const dupMult = getSkillDuplicateMult(saveRef.current, 'lightningRods');
          const count = st.count ?? 2;
          const duration = lv >= 5 ? 4.0 : lv === 4 ? 3.6 : lv === 3 ? 3.2 : lv === 2 ? 2.9 : 2.5;
          const t = findNearestEnemies(p.x, p.y, 1, 520)[0];
          const cx = t ? t.x : p.x + p.facingX * 130;
          const cy = t ? t.y : p.y + p.facingY * 130;
          const gid = nextIdRef.current++;
          const spreadR = 78;
          for (let i = 0; i < count; i++) {
            const ang = (i * Math.PI * 2) / count + w.time * 0.5;
            w.hazards.push({
              id: nextIdRef.current++,
              kind: 'lightningRod',
              groupId: gid,
              x: cx + Math.cos(ang) * spreadR,
              y: cy + Math.sin(ang) * spreadR,
              radius: st.radius ?? 14,
              maxRadius: st.radius ?? 14,
              damage: Math.round(st.damage * dupMult),
              life: duration,
              maxLife: duration,
              tickTimer: 0.15,
              slow: 0,
              color: '#38bdf8',
            });
          }
          soundEngine.playLaser();
          break;
        }
        case 'flameRing':
        case 'windCyclone': {
          // Orbiting skills are simulated continuously every tick in the orbital loop!
          break;
        }
        case 'iceShards': {
          const dupMult = getSkillDuplicateMult(saveRef.current, 'iceShards');
          const count = st.count ?? 3;
          const t = findNearestEnemies(p.x, p.y, 1, 680)[0];
          const baseAng = t ? Math.atan2(t.y - p.y, t.x - p.x) : Math.atan2(p.facingY, p.facingX);
          const fanSpread = 0.18;
          const lensMult = getPlayerMods(p).projSpeedMult;
          for (let i = 0; i < count; i++) {
            const ang = baseAng + (i - (count - 1) / 2) * fanSpread;
            w.projectiles.push({
              id: nextIdRef.current++,
              kind: 'icicle',
              fromEnemy: false,
              x: p.x,
              y: p.y,
              vx: Math.cos(ang) * 440 * lensMult,
              vy: Math.sin(ang) * 440 * lensMult,
              radius: 7,
              damage: Math.round(st.damage * dupMult),
              slowAmount: st.slow ?? 0.3,
              pierce: 2,
              hitIds: [],
              life: 0.85 * lensMult,
              maxLife: 0.85 * lensMult,
              color: '#67e8f9',
              spinAngle: ang,
            });
          }
          soundEngine.playCrossbowTwang();
          break;
        }
        case 'gravityHammer': {
          const dupMult = getSkillDuplicateMult(saveRef.current, 'gravityHammer');
          // Pick densest enemy cluster near player
          let bestX = p.x + p.facingX * 120;
          let bestY = p.y + p.facingY * 120;
          let bestScore = -1;
          for (const e of w.enemies) {
            if (e.hp <= 0 || Math.hypot(e.x - p.x, e.y - p.y) > 460) continue;
            let countNear = 0;
            for (const o of w.enemies) {
              if (o.hp > 0 && Math.hypot(o.x - e.x, o.y - e.y) <= (st.radius ?? 60)) countNear++;
            }
            if (countNear > bestScore) {
              bestScore = countNear;
              bestX = e.x;
              bestY = e.y;
            }
          }
          const r = st.radius ?? 60;
          const dmg = Math.round(st.damage * dupMult);
          soundEngine.playGolemQuake();
          w.screenShake = Math.max(w.screenShake, 7);
          spawnParticles(bestX, bestY, '#a78bfa', 14, 195, 5);
          spawnParticles(bestX, bestY, '#e9d5ff', 8, 160, 4);
          for (const e of w.enemies) {
            if (e.hp > 0 && Math.hypot(e.x - bestX, e.y - bestY) <= r + e.radius) {
              damageEnemy(e, dmg, { isCommon: true });
              e.stunTimer = Math.max(e.stunTimer, st.stun ?? 0.7);
            }
          }
          w.hazards.push({
            id: nextIdRef.current++,
            kind: 'gravityHammerSlam',
            x: bestX,
            y: bestY,
            radius: r,
            maxRadius: r,
            damage: 0,
            life: 0.42,
            maxLife: 0.42,
            tickTimer: 0,
            slow: 0,
            color: '#a78bfa',
          });
          break;
        }
        case 'venomWasps': {
          const dupMult = getSkillDuplicateMult(saveRef.current, 'venomWasps');
          const count = st.count ?? 2;
          const dur = lv >= 5 ? 4.5 : lv === 4 ? 4.1 : lv === 3 ? 3.8 : lv === 2 ? 3.4 : 3.0;
          for (let i = 0; i < count; i++) {
            const ang = (i / count) * Math.PI * 2;
            w.projectiles.push({
              id: nextIdRef.current++,
              kind: 'wasp',
              fromEnemy: false,
              homing: true,
              x: p.x + Math.cos(ang) * 20,
              y: p.y + Math.sin(ang) * 20,
              vx: Math.cos(ang) * 260,
              vy: Math.sin(ang) * 260,
              radius: 7,
              damage: Math.round(st.damage * dupMult),
              pierce: 99,
              hitIds: [],
              life: dur,
              maxLife: dur,
              color: '#a3e635',
              accent: '#14161f',
            });
          }
          break;
        }
        case 'healingRing': {
          const dupMult = getSkillDuplicateMult(saveRef.current, 'healingRing');
          const r = st.radius ?? 85;
          let hitCount = 0;
          for (const e of w.enemies) {
            if (e.hp <= 0) continue;
            const dx = e.x - p.x;
            const dy = e.y - p.y;
            const d = Math.hypot(dx, dy) || 1;
            if (d <= r + e.radius) {
              hitCount++;
              damageEnemy(e, Math.round(st.damage * dupMult), { isCommon: true });
              e.x += (dx / d) * 26;
              e.y += (dy / d) * 26;
            }
          }
          if (hitCount >= 3) {
            const rawHeal = getHealingRingHeal(lv);
            const healAmt = p.slimeId === 'vampire' ? Math.max(1, Math.round(rawHeal * 0.3)) : rawHeal;
            p.hp = Math.min(p.maxHp, p.hp + healAmt);
            addFloatingText(p.x, p.y - 30, `+${healAmt} HP (${hitCount}적중)`, '#fde047', 1.05);
            soundEngine.playCoin();
          } else {
            addFloatingText(p.x, p.y - 30, `치유 실패 (${hitCount}/3)`, '#94a3b8', 0.9);
          }
          w.hazards.push({
            id: nextIdRef.current++,
            kind: 'healingRingPulse',
            x: p.x,
            y: p.y,
            radius: 16,
            maxRadius: r,
            damage: 0,
            life: 0.38,
            maxLife: 0.38,
            tickTimer: 0,
            slow: 0,
            color: hitCount >= 3 ? '#fde047' : '#94a3b8',
          });
          break;
        }
        case 'oilBarrel': {
          const dupMult = getSkillDuplicateMult(saveRef.current, 'oilBarrel');
          const count = st.count ?? 1;
          const targets = findNearestEnemies(p.x, p.y, count, 480);
          for (let i = 0; i < count; i++) {
            const t = targets[i];
            const tx = t ? t.x : p.x + p.facingX * 150 + (i - 0.5) * 60;
            const ty = t ? t.y : p.y + p.facingY * 150;
            const a = Math.atan2(ty - p.y, tx - p.x);
            const dist = Math.hypot(tx - p.x, ty - p.y);
            const flightTime = Math.max(0.45, Math.min(0.95, dist / 260));
            w.projectiles.push({
              id: nextIdRef.current++,
              kind: 'oilBarrel',
              fromEnemy: false,
              x: p.x,
              y: p.y,
              startX: p.x,
              startY: p.y,
              targetX: tx,
              targetY: ty,
              arcHeight: 46,
              vx: Math.cos(a) * 220,
              vy: Math.sin(a) * 220,
              radius: 11,
              aoeRadius: st.radius ?? 65,
              damage: Math.round(st.damage * dupMult),
              pierce: 1,
              hitIds: [],
              life: flightTime,
              maxLife: flightTime,
              color: '#f59e0b',
              spinAngle: 0,
            });
          }
          break;
        }
        case 'acidCloud': {
          const dupMult = getSkillDuplicateMult(saveRef.current, 'acidCloud');
          const count = st.count ?? 1;
          const dur = lv >= 5 ? 3.6 : lv === 4 ? 3.3 : lv === 3 ? 3.0 : lv === 2 ? 2.7 : 2.4;
          const targets = findNearestEnemies(p.x, p.y, count, 560);
          for (let i = 0; i < count; i++) {
            const t = targets[i];
            const cx = t ? t.x : p.x + (Math.random() - 0.5) * 240;
            const cy = t ? t.y : p.y + (Math.random() - 0.5) * 240;
            w.hazards.push({
              id: nextIdRef.current++,
              kind: 'acidCloud',
              x: cx,
              y: cy,
              radius: st.radius ?? 48,
              maxRadius: st.radius ?? 48,
              damage: Math.round(st.damage * dupMult),
              life: dur,
              maxLife: dur,
              tickTimer: 0.1,
              slow: 0.15,
              color: '#84cc16',
            });
          }
          break;
        }
        case 'splittingBoulder': {
          const dupMult = getSkillDuplicateMult(saveRef.current, 'splittingBoulder');
          const count = st.count ?? 1;
          const targets = findNearestEnemies(p.x, p.y, count, 640);
          const lensMult = getPlayerMods(p).projSpeedMult;
          for (let i = 0; i < count; i++) {
            const t = targets[i];
            const ang = t
              ? Math.atan2(t.y - p.y, t.x - p.x)
              : Math.atan2(p.facingY, p.facingX) + (i - (count - 1) / 2) * 0.35;
            w.projectiles.push({
              id: nextIdRef.current++,
              kind: 'boulder',
              fromEnemy: false,
              x: p.x,
              y: p.y,
              vx: Math.cos(ang) * 320 * lensMult,
              vy: Math.sin(ang) * 320 * lensMult,
              radius: 13,
              damage: Math.round(st.damage * dupMult),
              splitsLeft: st.spread ?? 3,
              pierce: 1,
              hitIds: [],
              life: 1.5 * lensMult,
              maxLife: 1.5 * lensMult,
              color: '#a8a29e',
              spinAngle: 0,
            });
          }
          soundEngine.playGolemQuake();
          break;
        }
      }
    };

    const triggerMineDetonation = (hz: HazardZone) => {
      const w = worldRef.current!;
      soundEngine.playExplosion();
      // Pixel smoke clouds + splashing jelly droplets!
      spawnParticles(hz.x, hz.y, '#94a3b8', 10, 120, 8);
      spawnParticles(hz.x, hz.y, '#fb7185', 14, 195, 5);
      spawnParticles(hz.x, hz.y, '#fef08a', 6, 220, 4);
      w.hazards.push({
        id: nextIdRef.current++,
        kind: 'shockwave',
        x: hz.x,
        y: hz.y,
        radius: 14,
        maxRadius: hz.maxRadius,
        damage: hz.damage,
        life: 0.28,
        maxLife: 0.28,
        tickTimer: 0,
        slow: 0,
        color: '#fb7185',
        hitIds: [],
      });
      if (hz.knockback && hz.knockback > 0) {
        for (const e of w.enemies) {
          const dx = e.x - hz.x;
          const dy = e.y - hz.y;
          const d = Math.hypot(dx, dy) || 1;
          if (d <= hz.maxRadius + e.radius) {
            e.x += (dx / d) * hz.knockback;
            e.y += (dy / d) * hz.knockback;
          }
        }
      }
      if (hz.leaveFirePuddle) {
        w.hazards.push({
          id: nextIdRef.current++,
          kind: 'burningJelly',
          x: hz.x,
          y: hz.y,
          radius: Math.round(hz.maxRadius * 0.72),
          maxRadius: Math.round(hz.maxRadius * 0.72),
          damage: 18,
          life: 2.5,
          maxLife: 2.5,
          tickTimer: 0.2,
          slow: 0.15,
          color: '#f97316',
        });
      }
    };

    let lastMoveX = 0;
    let isCurrentlyMoving = false;

    const updateSimulation = (dt: number) => {
      const w = worldRef.current;
      if (!w) return;

      const p = w.player;
      // M world map runs in REAL TIME without pausing player or enemies!
      const paused = pausedByModalRef.current || gameOverRef.current;

      if (!paused) {
        w.time += dt;
        p.wobblePhase += dt;
        if (p.invulnTimer > 0) p.invulnTimer -= dt;
        if (p.barrierTimer > 0) p.barrierTimer -= dt;
        if (p.hitFlash > 0) p.hitFlash -= dt;
        if (p.speedBoostTimer > 0) p.speedBoostTimer -= dt;
        if (w.attackFlashTimer > 0) w.attackFlashTimer -= dt;
        if (w.screenShake > 0) w.screenShake = Math.max(0, w.screenShake - dt * 28);
        if (w.warningTimer > 0) {
          w.warningTimer -= dt;
          if (w.warningTimer <= 0) w.warningText = null;
        }
        if (w.chestBannerTimer > 0) {
          w.chestBannerTimer -= dt;
          if (w.chestBannerTimer <= 0) w.chestBanner = null;
        }

        const mods = getPlayerMods(p);

        // Movement (WASD / Arrow Keys ONLY — no attack button, no dash button!)
        let ix = 0;
        let iy = 0;
        if (keysRef.current.has('w') || keysRef.current.has('arrowup')) iy -= 1;
        if (keysRef.current.has('s') || keysRef.current.has('arrowdown')) iy += 1;
        if (keysRef.current.has('a') || keysRef.current.has('arrowleft')) ix -= 1;
        if (keysRef.current.has('d') || keysRef.current.has('arrowright')) ix += 1;
        isCurrentlyMoving = ix !== 0 || iy !== 0;
        if (isCurrentlyMoving) {
          const len = Math.hypot(ix, iy);
          ix /= len;
          iy /= len;
          p.facingX = ix;
          p.facingY = iy;
        }
        lastMoveX = ix;
        isMovingRef.current = isCurrentlyMoving;

        const debuff = playerDebuffRef.current;
        if (debuff.slowTimer > 0) debuff.slowTimer -= dt;
        if (debuff.rootTimer > 0) debuff.rootTimer -= dt;
        if (debuff.stunTimer > 0) debuff.stunTimer -= dt;

        const spongeBoost = p.speedBoostTimer > 0 ? 1.25 : 1.0;
        const debuffMult = debuff.rootTimer > 0 || debuff.stunTimer > 0 ? 0 : debuff.slowTimer > 0 ? 0.8 : 1;
        const moveMult =
          (p.slimeId === 'mecha' && p.mechaOverheated > 0 ? 0.35 : p.isGhost ? 0.75 : 1) *
          spongeBoost *
          debuffMult *
          (1 + mods.moveSpdBonus);
        const dxMove = ix * p.speed * moveMult * dt;
        const dyMove = iy * p.speed * moveMult * dt;
        p.x = Math.max(-WORLD_CLAMP, Math.min(WORLD_CLAMP, p.x + dxMove));
        p.y = Math.max(-WORLD_CLAMP, Math.min(WORLD_CLAMP, p.y + dyMove));

        // Update enemy ground zones (toxic spore puffs, magma trails, singularity vortex)
        for (let zi = enemyZonesRef.current.length - 1; zi >= 0; zi--) {
          const z = enemyZonesRef.current[zi];
          z.life -= dt;
          if (z.life <= 0) {
            enemyZonesRef.current.splice(zi, 1);
            continue;
          }
          const zd = Math.hypot(p.x - z.x, p.y - z.y);
          if (z.kind === 'singularity' && zd <= z.radius && zd > 18 && !p.isGhost) {
            const pull = 75 * dt;
            p.x = Math.max(-WORLD_CLAMP, Math.min(WORLD_CLAMP, p.x + ((z.x - p.x) / zd) * pull));
            p.y = Math.max(-WORLD_CLAMP, Math.min(WORLD_CLAMP, p.y + ((z.y - p.y) / zd) * pull));
          }
          z.tickTimer -= dt;
          if (z.tickTimer <= 0 && zd <= z.radius + 10) {
            z.tickTimer = 0.5;
            if (z.damage > 0) hurtPlayer(z.damage, z);
          }
        }

        // Synchronize pixel droplet splash, wet trail & soft landing SFX to the calm 2.6 hops/sec landing impact (phase 0.78)!
        if (isCurrentlyMoving && !p.isGhost) {
          const landingIdx = Math.floor(w.time * 2.6 - 0.78);
          if (landingIdx !== w.lastHopLandingIdx) {
            w.lastHopLandingIdx = landingIdx;
            w.slimeTrail.push({
              x: p.x - ix * 4 + (Math.random() - 0.5) * 4,
              y: p.y + 15,
              life: 0.75,
              maxLife: 0.75,
              radius: 9 + Math.random() * 3,
            });
            if (w.slimeTrail.length > 44) w.slimeTrail.shift();

            for (const side of [-1, 1]) {
              w.particles.push({
                x: p.x + side * 12,
                y: p.y + 13,
                vx: side * (46 + Math.random() * 28) - ix * 12,
                vy: -56 - Math.random() * 26,
                size: 4,
                color: Math.random() < 0.55 ? slimeDef.bodyLight : slimeDef.bodyColor,
                life: 0.3,
                maxLife: 0.3,
                gravity: 270,
              });
            }
            soundEngine.playSlimeHop();
          }
        } else {
          w.lastHopLandingIdx = Math.floor(w.time * 2.6 - 0.78);
        }
        for (let i = w.slimeTrail.length - 1; i >= 0; i--) {
          w.slimeTrail[i].life -= dt;
          if (w.slimeTrail[i].life <= 0) w.slimeTrail.splice(i, 1);
        }

        // Boss Summon Altar rune-circle activation (walk onto circle to summon!)
        if (!w.bossSummoned && !p.isGhost) {
          const distAltar = Math.hypot(p.x - w.altar.x, p.y - w.altar.y);
          if (distAltar <= 78) {
            w.altar.charge = Math.min(1, w.altar.charge + dt / 0.85);
            if (w.altar.charge >= 1) {
              handleSummonBoss();
            }
          } else if (w.altar.charge > 0) {
            w.altar.charge = Math.max(0, w.altar.charge - dt * 1.3);
          }
        }

        // 10 Cursed Treasure Chests (+250G scaled vs +5% difficulty & co-op broadcast!)
        if (!p.isGhost) {
          for (const chest of w.chests) {
            if (chest.opened) continue;
            if (Math.hypot(p.x - chest.x, p.y - chest.y) <= 46) {
              const goldReward =
                w.time >= 360
                  ? 0
                  : Math.round(250 * (1 + (stageId - 1) * 0.25) * mods.goldMult * mods.chestGoldMult);
              const nickname =
                mode === 'host'
                  ? `${slimeDef.name}(방장)`
                  : mode === 'guest'
                    ? `${slimeDef.name}(참가자)`
                    : slimeDef.name;
              chest.opened = true;
              if (goldReward > 0) {
                p.runGold += goldReward;
                spawnParticles(chest.x, chest.y, '#fbbf24', 18, 210, 5);
                spawnParticles(chest.x, chest.y, '#fef08a', 10, 175, 4);
                addFloatingText(chest.x, chest.y - 26, `+${goldReward.toLocaleString()}G!`, '#fde047', 1.3);
              } else {
                // After 06:00 Gold Cutoff: drop ONLY XP gems
                spawnParticles(chest.x, chest.y, '#38bdf8', 16, 190, 4);
                for (let g = 0; g < 6; g++) {
                  const ga = (Math.PI * 2 * g) / 6;
                  w.pickups.push({
                    id: nextIdRef.current++,
                    kind: 'xp',
                    x: chest.x + Math.cos(ga) * 26,
                    y: chest.y + Math.sin(ga) * 26,
                    value: 35,
                    life: 25,
                    bobPhase: Math.random() * 6,
                  });
                }
                addFloatingText(chest.x, chest.y - 26, '저주로 골드 0G! (XP 획득)', '#7dd3fc', 1.2);
              }
              soundEngine.playLevelUp();

              if (mode === 'guest') {
                coopPeer.send({ type: 'guest_open_chest', chestId: chest.id, nickname });
              } else {
                const prevMult = 1 + w.chestsOpened * 0.05;
                w.chestsOpened += 1;
                const nextMult = 1 + w.chestsOpened * 0.05;
                const scaleFactor = nextMult / prevMult;
                for (const en of w.enemies) {
                  en.maxHp = Math.round(en.maxHp * scaleFactor);
                  en.hp = Math.round(en.hp * scaleFactor);
                  en.damage = Math.round(en.damage * scaleFactor);
                }
                const pct = w.chestsOpened * 5;
                w.chestBanner = `⚠️ ${nickname}님이 보물상자를 열어 난이도가 5% 상승했습니다! (누적 +${pct}%)`;
                w.chestBannerTimer = 4.2;
                if (mode === 'host') {
                  coopPeer.send({
                    type: 'chest_opened',
                    chestId: chest.id,
                    nickname,
                    totalOpened: w.chestsOpened,
                    goldReward,
                  });
                }
              }
            }
          }

          // 2 Map-Wide Golden Magnet Items (pull 100% of dropped XP & Gold at 950px/s)
          for (const mag of w.magnets) {
            if (mag.collected) continue;
            mag.bobPhase += dt;
            if (Math.hypot(p.x - mag.x, p.y - mag.y) <= 36) {
              mag.collected = true;
              soundEngine.playMagnet();
              spawnParticles(mag.x, mag.y, '#fde047', 22, 240, 5);
              spawnParticles(mag.x, mag.y, '#ef4444', 14, 190, 4);
              addFloatingText(mag.x, mag.y - 26, '🧲 전체 자석 발동!', '#fef08a', 1.35);
              w.warningText = '🧲 자석 발동! 맵 전체의 모든 경험치와 골드를 흡수합니다!';
              w.warningTimer = 4.2;
              for (const pk of w.pickups) {
                if (pk.kind === 'xp' || pk.kind === 'gold' || pk.kind === 'bigGold') {
                  pk.isMagnetized = true;
                  pk.life = Math.max(pk.life, 12);
                }
              }
            }
          }
        }

        if (p.slimeId === 'golem' && p.evoStage === 3 && !p.isGhost) {
          p.walkDistance += Math.hypot(dxMove, dyMove);
          if (p.walkDistance >= 180) {
            p.walkDistance -= 180;
            w.screenShake = 5;
            w.hazards.push({
              id: nextIdRef.current++,
              kind: 'shockwave',
              x: p.x,
              y: p.y,
              radius: 14,
              maxRadius: 90,
              damage: 35,
              life: 0.32,
              maxLife: 0.32,
              tickTimer: 0,
              slow: 0,
              color: '#a8a29e',
              hitIds: [],
            });
          }
        }

        if (p.slimeId === 'golem' && !p.isGhost && p.rockArmor < 5) {
          p.rockArmorTimer -= dt;
          if (p.rockArmorTimer <= 0) {
            p.rockArmor++;
            p.rockArmorTimer = 5;
          }
        }

        if (p.slimeId === 'mirror' && !p.isGhost) {
          const maxWards = p.evoStage === 3 ? 4 : 2;
          const chargeTime = p.evoStage === 3 ? 1.5 : 3.0;
          if (p.mirrorWards < maxWards) {
            p.mirrorWardTimer -= dt;
            if (p.mirrorWardTimer <= 0) {
              p.mirrorWards++;
              p.mirrorWardTimer = chargeTime;
            }
          }
        }

        if (p.barrierTimer > 0) {
          for (const e of w.enemies) {
            const d = Math.hypot(e.x - p.x, e.y - p.y) || 1;
            if (d < 120 + e.radius) {
              e.x = p.x + ((e.x - p.x) / d) * (124 + e.radius);
              e.y = p.y + ((e.y - p.y) / d) * (124 + e.radius);
            }
          }
        }

        if (mode !== 'solo' && !p.isGhost) {
          w.remotePlayers.forEach((rp) => {
            if (rp.isGhost && Math.hypot(rp.x - p.x, rp.y - p.y) <= 70) {
              coopPeer.send({ type: 'revive_tick', targetId: rp.id, dt });
            }
          });
        }

        // 4-Phase Enemy Spawn Curve
        if (mode !== 'guest') {
          if (!w.wraithWarned && difficulty === 'NIGHTMARE' && w.time >= diff.wraithOmenTime && w.time < 300) {
            w.wraithWarned = true;
            w.warningText = '⚠️ 03:30 악몽 전조: 원혼의 기운이 다가옵니다!';
            w.warningTimer = 4.0;
            soundEngine.playBossWarning();
          }
          if (!w.wraithSwarm && w.time >= 300) {
            w.wraithSwarm = true;
            w.warningText = '⚠️ 5분 경과: 죽은 기사들의 원혼이 몰려옵니다!';
            w.warningTimer = 5.0;
            soundEngine.playBossWarning();
          }
          if (!w.goldCutoffWarned && w.time >= 360) {
            w.goldCutoffWarned = true;
            w.warningText = '⚠️ 6분 경과: 망령의 저주로 더 이상 골드가 드롭되지 않습니다! (경험치만 획득)';
            w.warningTimer = 6.0;
            w.screenShake = 10;
            soundEngine.playBossWarning();
          }

          w.spawnTimer -= dt;
          // Build living players list so EVERY living player receives a full independent wave
          const livingPlayers: Array<{ id: string; x: number; y: number }> = [];
          if (!p.isGhost && p.hp > 0) {
            livingPlayers.push({ id: p.id, x: p.x, y: p.y });
          }
          w.remotePlayers.forEach((rp) => {
            if (!rp.isGhost && rp.hp > 0) {
              livingPlayers.push({ id: rp.id, x: rp.x, y: rp.y });
            }
          });
          const capBase = w.time >= 300 ? 120 : w.time >= 180 ? 90 : 65;
          const cap = capBase * Math.max(1, livingPlayers.length);
          if (w.spawnTimer <= 0 && livingPlayers.length > 0 && w.enemies.length < cap) {
            const meleePool = stage.enemies.filter((e) => !e.ranged);
            const safeMeleePool = meleePool.length > 0 ? meleePool : stage.enemies;

            if (w.time < 60) {
              w.spawnTimer = 1.6 / diff.spawnRateMult;
              const baseWaveCount = 2 + Math.floor(Math.random() * 2);
              for (const lp of livingPlayers) {
                for (let i = 0; i < baseWaveCount; i++) {
                  const spec = safeMeleePool[Math.floor(Math.random() * safeMeleePool.length)];
                  spawnEnemyFromSpec(spec, false, false, undefined, false, undefined, lp.id, lp);
                }
              }
            } else if (w.time < 180) {
              w.spawnTimer = 1.1 / diff.spawnRateMult;
              const baseWaveCount = 4 + Math.floor(Math.random() * 3);
              for (const lp of livingPlayers) {
                for (let i = 0; i < baseWaveCount; i++) {
                  const spec = stage.enemies[Math.floor(Math.random() * stage.enemies.length)];
                  spawnEnemyFromSpec(spec, false, false, undefined, false, undefined, lp.id, lp);
                }
              }
            } else if (w.time < 300) {
              w.spawnTimer = 0.7 / diff.spawnRateMult;
              const baseWaveCount = 7 + Math.floor(Math.random() * 4);
              for (const lp of livingPlayers) {
                for (let i = 0; i < baseWaveCount; i++) {
                  const isSpectral = Math.random() < 0.35;
                  const spec = isSpectral
                    ? FALLEN_KNIGHT_SPIRIT
                    : stage.enemies[Math.floor(Math.random() * stage.enemies.length)];
                  spawnEnemyFromSpec(spec, false, isSpectral, undefined, true, undefined, lp.id, lp);
                }
              }
            } else {
              const extraMin = Math.max(0, Math.floor((w.time - 300) / 60));
              w.spawnTimer = Math.max(0.2, 0.45 - extraMin * 0.04);
              const baseWaveCount = 14;
              for (const lp of livingPlayers) {
                for (let i = 0; i < baseWaveCount; i++) {
                  spawnEnemyFromSpec(FALLEN_KNIGHT_SPIRIT, false, true, undefined, false, undefined, lp.id, lp);
                }
              }
            }
          }
        }

        // Signature Weapons (All 8 Core Slimes — Lv.1-Lv.50 scaling, causal origins & unique SFX!)
        if (!p.isGhost) {
          w.sigTimer -= dt;
          if (enemySfxCdRef.current > 0) enemySfxCdRef.current -= dt;
          const sigLv = Math.max(1, p.signatureLevel);
          const sigDmgMult = 1 + (sigLv - 1) * 0.14;
          const sigCdMult = Math.max(0.55, 1 - Math.min(9, sigLv - 1) * 0.045);

          // 1. 젤리 슬라임: body swells & spits glossy teardrop water-mana globules + bloop-pop chime
          if (p.slimeId === 'jelly' && w.sigTimer <= 0) {
            const shotCount = sigLv >= 10 ? 4 : sigLv >= 7 ? 3 : sigLv >= 4 ? 2 : 1;
            const targets = findNearestEnemies(p.x, p.y, 1, 680);
            if (targets.length > 0) {
              w.sigTimer = 0.85 * sigCdMult * mods.cdMult;
              w.attackFlashTimer = 0.16;
              soundEngine.playJellyShot();
              const t = targets[0];
              const a = Math.atan2(t.y - p.y, t.x - p.x);
              const ox = p.x + Math.cos(a) * 18;
              const oy = p.y - 2 + Math.sin(a) * 10;
              const dmg = Math.round((p.evoStage >= 2 ? 23 : 18) * sigDmgMult);
              spawnParticles(ox, oy, '#bae6fd', 4, 95, 3);
              for (let s = 0; s < shotCount; s++) {
                const spread = (s - (shotCount - 1) / 2) * 0.18;
                w.projectiles.push({
                  id: nextIdRef.current++,
                  kind: 'manaBolt',
                  fromEnemy: false,
                  x: ox,
                  y: oy,
                  vx: Math.cos(a + spread) * 380,
                  vy: Math.sin(a + spread) * 380,
                  radius: 7,
                  damage: dmg,
                  pierce: 1,
                  hitIds: [],
                  life: 1.8,
                  maxLife: 1.8,
                  color: '#38bdf8',
                  homing: true,
                  targetId: t.id,
                });
              }
              if (p.evoStage === 3) {
                for (let i = 0; i < 3; i++) {
                  const sa = a + (i - 1) * 0.28;
                  w.projectiles.push({
                    id: nextIdRef.current++,
                    kind: 'manaBolt',
                    fromEnemy: false,
                    x: ox + Math.cos(sa) * 12,
                    y: oy + Math.sin(sa) * 10,
                    vx: Math.cos(sa) * 390,
                    vy: Math.sin(sa) * 390,
                    radius: 5,
                    damage: Math.round(14 * sigDmgMult),
                    pierce: 1,
                    hitIds: [],
                    life: 1.5,
                    maxLife: 1.5,
                    color: '#7dd3fc',
                    homing: true,
                    targetId: t.id,
                  });
                }
              }
            } else w.sigTimer = 0.2;
          }

          // 2. 고블린 슬라임: 2.6s bounty marks + 1.8s CD spinning daggers prioritizing MARKED enemies (1->3 cap!)
          if (p.slimeId === 'goblin') {
            w.bountyTimer -= dt;
            if (w.bountyTimer <= 0) {
              const markCap = p.evoStage === 3 ? 2 : 1;
              const activeMarks = w.enemies.filter((e) => e.hp > 0 && e.marked).length;
              if (activeMarks < markCap) {
                const need = markCap - activeMarks;
                const unmarked = w.enemies
                  .filter((e) => e.hp > 0 && !e.marked && Math.hypot(e.x - p.x, e.y - p.y) <= 660)
                  .sort((a, b) => Math.hypot(a.x - p.x, a.y - p.y) - Math.hypot(b.x - p.x, b.y - p.y))
                  .slice(0, need);
                if (unmarked.length > 0) {
                  w.bountyTimer = 2.6 * mods.cdMult;
                  for (const mt of unmarked) {
                    mt.marked = true;
                    mt.markTimer = 10;
                    spawnParticles(mt.x, mt.y - 16, '#fde047', 6, 95, 3);
                  }
                } else w.bountyTimer = 0.3;
              } else w.bountyTimer = 0.4;
            }

            if (w.sigTimer <= 0) {
              // ALWAYS prioritize Bounty-Marked enemy first!
              const markedTargets = w.enemies
                .filter((e) => e.hp > 0 && e.marked && Math.hypot(e.x - p.x, e.y - p.y) <= 680)
                .sort((a, b) => Math.hypot(a.x - p.x, a.y - p.y) - Math.hypot(b.x - p.x, b.y - p.y));
              const fallback = markedTargets.length === 0 ? findNearestEnemies(p.x, p.y, 1, 650) : [];
              const target = markedTargets[0] ?? fallback[0];
              if (target) {
                w.sigTimer = 1.8 * sigCdMult * mods.cdMult;
                w.attackFlashTimer = 0.14;
                soundEngine.playGoblinDagger();
                // Strict dagger cap: Lv.1 = 1, Lv.5 = 2, Lv.10+ = 3 max!
                const daggerCount = sigLv >= 10 ? 3 : sigLv >= 5 ? 2 : 1;
                const side = target.x >= p.x ? 1 : -1;
                const ox = p.x + side * 20;
                const oy = p.y - 2;
                const baseAng = Math.atan2(target.y - oy, target.x - ox);
                const daggerDmg = Math.round((p.evoStage >= 2 ? 25 : 20) * sigDmgMult);
                spawnParticles(ox, oy, '#fef08a', 4, 110, 3);
                for (let k = 0; k < daggerCount; k++) {
                  const spread = (k - (daggerCount - 1) / 2) * 0.14;
                  w.projectiles.push({
                    id: nextIdRef.current++,
                    kind: 'dagger',
                    fromEnemy: false,
                    x: ox,
                    y: oy,
                    vx: Math.cos(baseAng + spread) * 440,
                    vy: Math.sin(baseAng + spread) * 440,
                    radius: 8,
                    damage: daggerDmg,
                    pierce: 1,
                    hitIds: [],
                    life: 1.6,
                    maxLife: 1.6,
                    color: '#e2e8f0',
                    spinAngle: baseAng + spread,
                  });
                }
              } else w.sigTimer = 0.25;
            }
          }

          // 3. 도박사 슬라임: shoots spinning red/white playing cards & mini dice + card flutter SFX
          if (p.slimeId === 'gambler' && w.sigTimer <= 0) {
            const targets = findNearestEnemies(p.x, p.y, 1, 680);
            if (targets.length > 0) {
              const dv = p.diceValue;
              w.sigTimer = (dv === 6 ? 0.42 : 0.85) * sigCdMult * mods.cdMult;
              w.attackFlashTimer = 0.12;
              soundEngine.playGamblerShot();
              const ox = p.x;
              const oy = p.y - 28;
              const a = Math.atan2(targets[0].y - oy, targets[0].x - ox);
              const baseShots = dv === 4 ? [-0.22, 0, 0.22] : dv === 1 ? [-0.35, 0, 0.35] : [0];
              const extraCards = sigLv >= 10 ? 2 : sigLv >= 6 ? 1 : 0;
              const allOffsets = [...baseShots];
              for (let ex = 1; ex <= extraCards; ex++) {
                allOffsets.push(ex % 2 === 1 ? 0.16 * Math.ceil(ex / 2) : -0.16 * Math.ceil(ex / 2));
              }
              spawnParticles(ox, oy, '#fef08a', 4, 90, 3);
              for (const off of allOffsets) {
                w.projectiles.push({
                  id: nextIdRef.current++,
                  kind: 'diceOrb',
                  fromEnemy: false,
                  x: ox,
                  y: oy,
                  vx: Math.cos(a + off) * (dv === 2 ? 230 : 385),
                  vy: Math.sin(a + off) * (dv === 2 ? 230 : 385),
                  radius: dv === 2 ? 11 : 8,
                  damage: Math.round((dv === 3 ? 28 : 22) * sigDmgMult),
                  pierce: dv === 5 ? 3 : 1,
                  hitIds: [],
                  life: dv === 1 ? 0.7 : 1.5,
                  maxLife: dv === 1 ? 0.7 : 1.5,
                  color: GAMBLER_DICE_LABELS[dv]?.color ?? '#e879f9',
                  crit: dv === 6,
                  spinAngle: Math.random() * Math.PI * 2,
                });
              }
            } else w.sigTimer = 0.2;
          }

          // 4. 연금술사 슬라임: lobs tumbling glass potion flasks along parabolic arc to target landing coordinates!
          if (p.slimeId === 'alchemist' && w.sigTimer <= 0) {
            const flaskCount = sigLv >= 6 ? 2 : 1;
            const targets = findNearestEnemies(p.x, p.y, flaskCount, 580);
            if (targets.length > 0) {
              w.sigTimer = 1.55 * sigCdMult * mods.cdMult;
              w.attackFlashTimer = 0.14;
              const elems: Array<'poison' | 'fire' | 'frost'> = ['poison', 'fire', 'frost'];
              for (const t of targets) {
                const side = t.x >= p.x ? 1 : -1;
                const ox = p.x + side * 18;
                const oy = p.y - 8;
                // Clamp landing distance for crisp visible parabolic arc
                const rawDx = t.x - ox;
                const rawDy = t.y - oy;
                const rawDist = Math.hypot(rawDx, rawDy) || 1;
                const flyDist = Math.min(360, Math.max(60, rawDist));
                const tx = ox + (rawDx / rawDist) * flyDist;
                const ty = oy + (rawDy / rawDist) * flyDist;
                const flightTime = Math.max(0.32, Math.min(0.68, flyDist / 420));
                const elem = p.evoStage === 3 ? 'tri' : elems[Math.floor(Math.random() * 3)];
                const elemCol = elem === 'poison' ? '#4ade80' : elem === 'fire' ? '#fb7185' : elem === 'frost' ? '#38bdf8' : '#f43f5e';
                w.projectiles.push({
                  id: nextIdRef.current++,
                  kind: 'flask',
                  fromEnemy: false,
                  x: ox,
                  y: oy,
                  startX: ox,
                  startY: oy,
                  targetX: tx,
                  targetY: ty,
                  arcHeight: 38 + Math.min(28, flyDist * 0.08),
                  vx: (tx - ox) / flightTime,
                  vy: (ty - oy) / flightTime,
                  radius: 10,
                  damage: Math.round((p.evoStage === 3 ? 65 : 16) * sigDmgMult),
                  pierce: 1,
                  hitIds: [],
                  life: flightTime,
                  maxLife: flightTime,
                  color: elemCol,
                  element: elem,
                  explodeImmediate: p.evoStage === 3,
                  spinAngle: 0,
                });
              }
            } else w.sigTimer = 0.25;
          }

          // 5. 골렘 슬라임: launches jagged spinning stone shards + boulder thud-rumble SFX
          if (p.slimeId === 'golem' && w.sigTimer <= 0) {
            const shardCount = sigLv >= 10 ? 4 : sigLv >= 5 ? 3 : 2;
            const targets = findNearestEnemies(p.x, p.y, shardCount, 560);
            if (targets.length > 0) {
              w.sigTimer = (p.evoStage === 3 ? 1.1 : 1.4) * sigCdMult * mods.cdMult;
              w.attackFlashTimer = 0.14;
              soundEngine.playGolemQuake();
              const ox = p.x;
              const oy = p.y - 24;
              for (const t of targets) {
                const a = Math.atan2(t.y - oy, t.x - ox);
                w.projectiles.push({
                  id: nextIdRef.current++,
                  kind: 'stoneShard',
                  fromEnemy: false,
                  x: ox,
                  y: oy,
                  vx: Math.cos(a) * 350,
                  vy: Math.sin(a) * 350,
                  radius: 8,
                  damage: Math.round((p.evoStage >= 2 ? 26 : 19) * sigDmgMult),
                  pierce: p.evoStage === 3 ? 3 : 2,
                  hitIds: [],
                  life: 1.15,
                  maxLife: 1.15,
                  color: '#a8a29e',
                  accent: '#f59e0b',
                  spinAngle: Math.random() * Math.PI * 2,
                });
              }
              spawnParticles(ox, oy, '#d6d3d1', 5, 110, 3);
              w.hazards.push({
                id: nextIdRef.current++,
                kind: 'shockwave',
                x: p.x,
                y: p.y + 8,
                radius: 14,
                maxRadius: p.evoStage >= 2 ? 84 : 66,
                damage: Math.round((p.evoStage >= 2 ? 22 : 15) * sigDmgMult),
                life: 0.28,
                maxLife: 0.28,
                tickTimer: 0,
                slow: 0.2,
                color: '#d97706',
                hitIds: [],
              });
            } else w.sigTimer = 0.25;
          }

          // 6. 거울 슬라임: refracts sharp prismatic light beams + crystalline shimmer-zap SFX
          if (p.slimeId === 'mirror' && w.sigTimer <= 0) {
            const targets = findNearestEnemies(p.x, p.y, 1, 660);
            if (targets.length > 0) {
              w.sigTimer = (p.evoStage === 3 ? 0.85 : 1.15) * sigCdMult * mods.cdMult;
              w.attackFlashTimer = 0.14;
              soundEngine.playMirrorBeam();
              const ox = p.x;
              const oy = p.y - 26;
              const a = Math.atan2(targets[0].y - oy, targets[0].x - ox);
              const baseSpreads = p.evoStage === 3 ? [-0.18, 0, 0.18] : p.evoStage === 2 ? [-0.1, 0.1] : [0];
              const extraBeams = sigLv >= 10 ? 2 : sigLv >= 5 ? 1 : 0;
              const spreads = [...baseSpreads];
              for (let ex = 1; ex <= extraBeams; ex++) {
                spreads.push(ex % 2 === 1 ? 0.26 * Math.ceil(ex / 2) : -0.26 * Math.ceil(ex / 2));
              }
              spawnParticles(ox, oy, '#e0f2fe', 5, 120, 3);
              for (const off of spreads) {
                w.projectiles.push({
                  id: nextIdRef.current++,
                  kind: 'mirrorLaser',
                  fromEnemy: false,
                  x: ox,
                  y: oy,
                  vx: Math.cos(a + off) * 580,
                  vy: Math.sin(a + off) * 580,
                  radius: 7,
                  damage: Math.round((p.evoStage >= 2 ? 24 : 18) * sigDmgMult),
                  pierce: p.evoStage === 3 ? 4 : 2,
                  hitIds: [],
                  life: 0.9,
                  maxLife: 0.9,
                  color: p.evoStage === 3 ? '#f472b6' : '#67e8f9',
                  accent: '#ffffff',
                });
              }
            } else w.sigTimer = 0.2;
          }

          // 7. 네크로 슬라임: exhales flickering cyan ghost-flame skulls + hollow spectral whoosh SFX
          if (p.slimeId === 'necro' && w.sigTimer <= 0) {
            const skullCount = sigLv >= 10 ? 3 : sigLv >= 5 ? 2 : 1;
            const targets = findNearestEnemies(p.x, p.y, skullCount + (p.evoStage === 3 ? 1 : 0), 640);
            if (targets.length > 0) {
              w.sigTimer = (p.evoStage === 3 ? 0.95 : 1.25) * sigCdMult * mods.cdMult;
              w.attackFlashTimer = 0.14;
              soundEngine.playNecroSkull();
              for (const t of targets) {
                const a = Math.atan2(t.y - (p.y - 14), t.x - p.x);
                const ox = p.x + Math.cos(a) * 14;
                const oy = p.y - 14;
                spawnParticles(ox, oy, '#38bdf8', 5, 95, 3);
                w.projectiles.push({
                  id: nextIdRef.current++,
                  kind: 'ghostSkull',
                  fromEnemy: false,
                  x: ox,
                  y: oy,
                  vx: Math.cos(a) * 290,
                  vy: Math.sin(a) * 290,
                  radius: 9,
                  damage: Math.round((p.evoStage >= 2 ? 26 : 19) * sigDmgMult),
                  pierce: 2,
                  hitIds: [],
                  life: 1.9,
                  maxLife: 1.9,
                  color: '#22d3ee',
                  homing: true,
                  targetId: t.id,
                });
              }
            } else w.sigTimer = 0.2;
          }

          // 8. 메카 슬라임: plasma bolts from visible side gun barrels + Heat-scaled pew-pew SFX!
          if (p.slimeId === 'mecha') {
            if (p.mechaOverheated > 0) {
              p.mechaOverheated -= dt;
              p.mechaHeat = Math.max(0, p.mechaHeat - 25 * dt);
            } else {
              const targets = findNearestEnemies(p.x, p.y, 1, 680);
              if (targets.length > 0) {
                const frenzy = p.mechaHeat >= 80;
                if (frenzy) {
                  p.mechaFrenzyTime += dt;
                  checkEvolution(p);
                }
                if (w.sigTimer <= 0) {
                  w.sigTimer = (frenzy ? 0.09 : 0.18) * sigCdMult * mods.cdMult;
                  w.attackFlashTimer = 0.08;
                  const a = Math.atan2(targets[0].y - p.y, targets[0].x - p.x);
                  const barrelOffsets = p.evoStage === 3 ? [-24, 0, 24] : [-20, 20];
                  const perpX = -Math.sin(a);
                  const perpY = Math.cos(a);
                  for (const o of barrelOffsets) {
                    const mx = p.x + perpX * o + Math.cos(a) * 10;
                    const my = p.y - 6 + perpY * o + Math.sin(a) * 6;
                    spawnParticles(mx, my, frenzy ? '#fde047' : '#38bdf8', 3, 120, 3);
                    w.projectiles.push({
                      id: nextIdRef.current++,
                      kind: 'laser',
                      fromEnemy: false,
                      x: mx,
                      y: my,
                      vx: Math.cos(a) * 620,
                      vy: Math.sin(a) * 620,
                      radius: 5,
                      damage: Math.round((p.evoStage === 3 ? 20 : 16) * sigDmgMult),
                      pierce: p.evoStage === 3 ? 2 : 1,
                      hitIds: [],
                      life: 1.0,
                      maxLife: 1.0,
                      color: frenzy ? '#fbbf24' : '#38bdf8',
                    });
                  }
                  soundEngine.playMechaLaser(p.mechaHeat);
                  if (p.evoStage < 3) {
                    p.mechaHeat = Math.min(100, p.mechaHeat + 2);
                    if (p.mechaHeat >= 100) {
                      p.mechaOverheated = 2.5;
                      addFloatingText(p.x, p.y - 34, '과열! 2.5s 정지', '#ef4444', 1.25);
                    }
                  } else p.mechaHeat = Math.min(95, p.mechaHeat + 1.5);
                }
              } else p.mechaHeat = Math.max(0, p.mechaHeat - 15 * dt);
            }
            if (p.evoStage === 3) {
              w.missileTimer -= dt;
              if (w.missileTimer <= 0) {
                const targets = findNearestEnemies(p.x, p.y, 2, 720);
                if (targets.length > 0) {
                  w.missileTimer = 1.1;
                  targets.forEach((t, idx) => {
                    const mx = p.x + (idx === 0 ? -24 : 24);
                    const my = p.y - 12;
                    const a = Math.atan2(t.y - my, t.x - mx);
                    w.projectiles.push({
                      id: nextIdRef.current++,
                      kind: 'missile',
                      fromEnemy: false,
                      x: mx,
                      y: my,
                      vx: Math.cos(a) * 320,
                      vy: Math.sin(a) * 320,
                      radius: 7,
                      damage: 34,
                      pierce: 1,
                      hitIds: [],
                      life: 2.0,
                      maxLife: 2.0,
                      color: '#38bdf8',
                      homing: true,
                      aoeRadius: 48,
                      targetId: t.id,
                    });
                  });
                }
              }
            }
          }

          // Decay vampire lifesteal cap bucket (max 5% Max HP/s)
          if (w.vampireHealBucket > 0) {
            w.vampireHealBucket = Math.max(0, w.vampireHealBucket - p.maxHp * 0.05 * dt);
          }

          // 9. 뱀파이어 슬라임: homing blood bats + 6% lifesteal (capped at 5% Max HP/s)
          if (p.slimeId === 'vampire' && w.sigTimer <= 0) {
            const targets = findNearestEnemies(p.x, p.y, 1, 680);
            if (targets.length > 0) {
              w.sigTimer = 1.1 * sigCdMult * mods.cdMult;
              const baseCount = Math.min(5, 2 + Math.floor((sigLv - 1) / 3));
              const totalBats = p.evoStage === 3 ? baseCount * 2 : baseCount;
              const baseAng = Math.atan2(targets[0].y - p.y, targets[0].x - p.x);
              for (let i = 0; i < totalBats; i++) {
                const sp = (i - (totalBats - 1) / 2) * 0.22;
                w.projectiles.push({
                  id: nextIdRef.current++,
                  kind: 'bloodBat',
                  fromEnemy: false,
                  x: p.x,
                  y: p.y - 6,
                  vx: Math.cos(baseAng + sp) * 320,
                  vy: Math.sin(baseAng + sp) * 320,
                  radius: 8,
                  damage: Math.round((p.evoStage >= 2 ? 20 : 16) * sigDmgMult),
                  pierce: 1,
                  hitIds: [],
                  life: 1.9,
                  maxLife: 1.9,
                  color: '#f43f5e',
                  homing: true,
                  targetId: targets[0].id,
                });
              }
              soundEngine.playNecroSkull();
            } else w.sigTimer = 0.2;
          }

          // 10. 닌자 슬라임: piercing steel shurikens + Stage 3 twin shadow clones
          if (p.slimeId === 'ninja' && w.sigTimer <= 0) {
            const targets = findNearestEnemies(p.x, p.y, 1, 680);
            if (targets.length > 0) {
              w.sigTimer = 0.65 * sigCdMult * mods.cdMult;
              const cnt = Math.min(6, 3 + Math.floor((sigLv - 1) / 3));
              const baseAng = Math.atan2(targets[0].y - p.y, targets[0].x - p.x);
              const origins: Array<{ x: number; y: number }> = [{ x: p.x, y: p.y - 4 }];
              if (p.evoStage === 3) {
                origins.push({ x: p.x - 28, y: p.y - 10 }, { x: p.x + 28, y: p.y - 10 });
              }
              for (const org of origins) {
                for (let i = 0; i < cnt; i++) {
                  const sp = (i - (cnt - 1) / 2) * 0.14;
                  w.projectiles.push({
                    id: nextIdRef.current++,
                    kind: 'shuriken',
                    fromEnemy: false,
                    x: org.x,
                    y: org.y,
                    vx: Math.cos(baseAng + sp) * 520,
                    vy: Math.sin(baseAng + sp) * 520,
                    radius: 7,
                    damage: Math.round((p.evoStage >= 2 ? 15 : 12) * sigDmgMult),
                    pierce: p.evoStage >= 2 ? 4 : 3,
                    hitIds: [],
                    life: 1.0,
                    maxLife: 1.0,
                    color: '#e2e8f0',
                  });
                }
              }
              soundEngine.playGoblinDagger();
            } else w.sigTimer = 0.2;
          }

          // 11. 천둥 슬라임: ball lightning + every 5th (Stage 3: 3rd) cast triggers chain lightning
          if (p.slimeId === 'thunder' && w.sigTimer <= 0) {
            const targets = findNearestEnemies(p.x, p.y, 1, 700);
            if (targets.length > 0) {
              w.sigTimer = 2.0 * sigCdMult * mods.cdMult;
              w.thunderCastCount += 1;
              const ang = Math.atan2(targets[0].y - p.y, targets[0].x - p.x);
              w.projectiles.push({
                id: nextIdRef.current++,
                kind: 'ballLightning',
                fromEnemy: false,
                x: p.x,
                y: p.y - 6,
                vx: Math.cos(ang) * 210,
                vy: Math.sin(ang) * 210,
                radius: 16,
                damage: Math.round((p.evoStage >= 2 ? 18 : 14) * sigDmgMult),
                aoeRadius: 95,
                pierce: 99,
                hitIds: [],
                life: 2.2,
                maxLife: 2.2,
                color: '#facc15',
              });
              const chainInterval = p.evoStage === 3 ? 3 : 5;
              if (w.thunderCastCount % chainInterval === 0) {
                const chainTargets = findNearestEnemies(p.x, p.y, 8, 760);
                for (const ct of chainTargets) {
                  damageEnemy(ct, Math.round(35 * sigDmgMult));
                  ct.stunTimer = Math.max(ct.stunTimer, 0.5);
                  spawnParticles(ct.x, ct.y, '#38bdf8', 6, 130, 3);
                  p.thunderShocks = (p.thunderShocks ?? 0) + 1;
                }
                checkEvolution(p);
                addFloatingText(p.x, p.y - 34, '⚡ 연쇄 번개!', '#fde047', 1.2);
                soundEngine.playExplosion();
              } else {
                soundEngine.playJellyShot();
              }
            } else w.sigTimer = 0.2;
          }

          // 12. 시간 슬라임: time distortion field slowing enemies & projectiles by -60%
          if (p.slimeId === 'chrono' && w.sigTimer <= 0) {
            w.sigTimer = 3.5 * sigCdMult * mods.cdMult;
            const fieldR = p.evoStage === 3 ? 250 : 180;
            w.hazards.push({
              id: nextIdRef.current++,
              kind: 'chronoField',
              x: p.x,
              y: p.y,
              radius: fieldR,
              maxRadius: fieldR,
              damage: Math.round((p.evoStage >= 2 ? 19 : 15) * sigDmgMult),
              life: 2.5,
              maxLife: 2.5,
              tickTimer: 0.1,
              slow: 0.6,
              color: '#14b8a6',
            });
            if (p.evoStage === 3) {
              for (const en of w.enemies) {
                if (Math.hypot(en.x - p.x, en.y - p.y) <= fieldR + en.radius) {
                  en.stunTimer = Math.max(en.stunTimer, 0.65);
                }
              }
              addFloatingText(p.x, p.y - 36, '시공 정지!', '#fde047', 1.15);
            }
            spawnParticles(p.x, p.y, '#5eead4', 10, 140, 4);
            soundEngine.playBarrier();
          }

          // 13. 마인부우 슬라임: 젤리 신축 펀치 (strictly single-target elastic pink jelly punch + 35px knockback + 300+ stack shockwave)
          if (p.slimeId === 'majin' && w.sigTimer <= 0) {
            const sigLv = p.signatureLevel;
            const range = sigLv <= 10 ? 210 + (sigLv - 1) * 10 : 300;
            const nearest = findNearestEnemies(p.x, p.y, 1, range)[0];
            if (nearest) {
              const cd =
                sigLv <= 10
                  ? 1.05 - (sigLv - 1) * ((1.05 - 0.65) / 9)
                  : 0.65;
              w.sigTimer = Math.max(0.28, cd * mods.cdMult);
              const punchDmg =
                sigLv <= 10
                  ? Math.round(32 + (sigLv - 1) * ((95 - 32) / 9))
                  : Math.round(95 * Math.pow(1.12, sigLv - 10));
              const ang = Math.atan2(nearest.y - p.y, nearest.x - p.x);
              const dist = Math.hypot(nearest.x - p.x, nearest.y - p.y);
              const absStacks = p.absorptionStacks ?? 0;

              // Visual elastic arm & oversized fist (+ Stage 3 pink afterimages)
              w.hazards.push({
                id: nextIdRef.current++,
                kind: 'majinPunch',
                x: p.x,
                y: p.y - 4,
                radius: 0,
                maxRadius: dist,
                damage: 0,
                life: 0.24,
                maxLife: 0.24,
                tickTimer: 0,
                slow: 0,
                color: p.evoStage === 3 ? '#f9a8d4' : '#f472b6',
                angle: ang,
                width: absStacks >= 600 ? 22 : absStacks >= 300 ? 19 : absStacks >= 100 ? 16 : 14,
              });
              if (p.evoStage === 3) {
                spawnParticles(nearest.x, nearest.y, '#fbcfe8', 8, 150, 5);
                spawnParticles(p.x + Math.cos(ang) * dist * 0.5, p.y + Math.sin(ang) * dist * 0.5, '#f472b6', 5, 80, 5);
              }

              // Single-target damage + 35px knockback
              damageEnemy(nearest, punchDmg);
              const kbDist = nearest.isBoss ? 12 : 35;
              nearest.x = Math.max(-WORLD_CLAMP, Math.min(WORLD_CLAMP, nearest.x + Math.cos(ang) * kbDist));
              nearest.y = Math.max(-WORLD_CLAMP, Math.min(WORLD_CLAMP, nearest.y + Math.sin(ang) * kbDist));
              soundEngine.playPunchImpact();
              w.attackFlashTimer = 0.14;
              if (saveRef.current.settings.screenShake) w.screenShake = Math.max(w.screenShake, 3);

              // 300+ Absorption Stacks: emit 45px shockwave dealing 40% punch DMG!
              if (absStacks >= 300) {
                const swDmg = Math.round(punchDmg * 0.4);
                w.hazards.push({
                  id: nextIdRef.current++,
                  kind: 'shockwave',
                  x: nearest.x,
                  y: nearest.y,
                  radius: 10,
                  maxRadius: 45,
                  damage: 0,
                  life: 0.26,
                  maxLife: 0.26,
                  tickTimer: 0,
                  slow: 0,
                  color: '#f472b6',
                });
                for (const other of w.enemies) {
                  if (other.id === nearest.id || other.hp <= 0) continue;
                  if (Math.hypot(other.x - nearest.x, other.y - nearest.y) <= 45 + other.radius) {
                    damageEnemy(other, swDmg);
                  }
                }
              }
            } else {
              w.sigTimer = 0.15;
            }
          }
        }

        // Common Active Skills (Lv.1 -> Lv.50 smart scaling + Twin Crystal!)
        if (!p.isGhost) {
          for (const sk of ACTIVE_SKILLS) {
            if (sk.id === 'flameRing' || sk.id === 'windCyclone') continue; // continuous orbitals below
            const lv = p.activeSkills[sk.id] ?? 0;
            if (lv <= 0) continue;
            w.activeTimers[sk.id] = (w.activeTimers[sk.id] ?? 0) - dt;
            if (w.activeTimers[sk.id] <= 0) {
              const st = getActiveSkillStats(sk.id, lv);
              w.activeTimers[sk.id] =
                sk.id === 'healingRing'
                  ? Math.max(2.5, st.cooldown * mods.cdMult)
                  : st.cooldown * mods.cdMult;
              castActiveSkill(sk.id, lv);
              if (mods.doubleCastChance > 0 && Math.random() < mods.doubleCastChance) {
                castActiveSkill(sk.id, lv);
                addFloatingText(p.x, p.y - 34, '쌍둥이 2연발!', '#c084fc', 0.9);
              }
            }
          }

          // Tick orbital hit cooldowns
          for (const [eid, tLeft] of orbitHitCdRef.current.entries()) {
            const nextT = tLeft - dt;
            if (nextT <= 0) orbitHitCdRef.current.delete(eid);
            else orbitHitCdRef.current.set(eid, nextT);
          }
          if (windBlockCdRef.current > 0) windBlockCdRef.current -= dt;

          // Continuous Orbital Skill 1: 화염 회전 고리 (flameRing)
          const flameLv = p.activeSkills.flameRing ?? 0;
          if (flameLv > 0) {
            const st = getActiveSkillStats('flameRing', flameLv);
            const dupMult = getSkillDuplicateMult(saveRef.current, 'flameRing');
            const count = st.count ?? 2;
            const orbitR = flameLv >= 5 ? 90 + Math.sin(w.time * 2.2) * 25 : st.radius ?? 65;
            const dmg = Math.round(st.damage * dupMult);
            for (let k = 0; k < count; k++) {
              const ang = w.time * 3.1 + (k * Math.PI * 2) / count;
              const fx = p.x + Math.cos(ang) * orbitR;
              const fy = p.y + Math.sin(ang) * orbitR;
              for (const e of w.enemies) {
                if (e.hp <= 0 || orbitHitCdRef.current.has(e.id)) continue;
                if (Math.hypot(e.x - fx, e.y - fy) <= 14 + e.radius) {
                  damageEnemy(e, dmg, { isCommon: true });
                  orbitHitCdRef.current.set(e.id, 0.35);
                  spawnParticles(fx, fy, '#f97316', 4, 95, 3);
                }
              }
            }
          }

          // Continuous Orbital Skill 2: 바람 칼날 회오리 (windCyclone) — damages enemies & blocks enemy projectiles!
          const windLv = p.activeSkills.windCyclone ?? 0;
          if (windLv > 0) {
            const st = getActiveSkillStats('windCyclone', windLv);
            const dupMult = getSkillDuplicateMult(saveRef.current, 'windCyclone');
            const count = st.count ?? 1;
            const orbitR = st.radius ?? 72;
            const dmg = Math.round(st.damage * dupMult);
            for (let k = 0; k < count; k++) {
              const ang = -w.time * 2.8 + (k * Math.PI * 2) / count;
              const wx = p.x + Math.cos(ang) * orbitR;
              const wy = p.y + Math.sin(ang) * orbitR;
              for (const e of w.enemies) {
                if (e.hp <= 0 || orbitHitCdRef.current.has(-e.id)) continue;
                if (Math.hypot(e.x - wx, e.y - wy) <= 18 + e.radius) {
                  damageEnemy(e, dmg, { isCommon: true });
                  orbitHitCdRef.current.set(-e.id, 0.42);
                  spawnParticles(wx, wy, '#5eead4', 4, 110, 3);
                }
              }
              // Block incoming enemy projectiles!
              if (windBlockCdRef.current <= 0 || windLv >= 5) {
                for (let pi = w.projectiles.length - 1; pi >= 0; pi--) {
                  const epr = w.projectiles[pi];
                  if (!epr.fromEnemy) continue;
                  if (Math.hypot(epr.x - wx, epr.y - wy) <= 22 + epr.radius) {
                    w.projectiles.splice(pi, 1);
                    w.evadedCountRun++;
                    windBlockCdRef.current = windLv >= 5 ? 0.45 : Math.max(0.8, 2.0 - windLv * 0.25);
                    spawnParticles(wx, wy, '#99f6e4', 6, 130, 3);
                    addFloatingText(wx, wy - 14, '차단!', '#5eead4', 0.8);
                    soundEngine.playCrossbowTwang();
                    break;
                  }
                }
              }
            }
          }
        }

        // Telegraphed Linear Light Beams
        for (let i = lightBeamsRef.current.length - 1; i >= 0; i--) {
          const bm = lightBeamsRef.current[i];
          bm.x = p.x;
          bm.y = p.y;
          if (!bm.fired) {
            bm.aimTimer -= dt;
            if (bm.aimTimer <= 0) {
              bm.fired = true;
              soundEngine.playLaser();
              w.screenShake = Math.max(w.screenShake, 5);
              // Expanding muzzle shockwave ring
              w.hazards.push({
                id: nextIdRef.current++,
                kind: 'shockwave',
                x: bm.x,
                y: bm.y,
                radius: 12,
                maxRadius: 56,
                damage: 0,
                life: 0.2,
                maxLife: 0.2,
                tickTimer: 0,
                slow: 0,
                color: '#22d3ee',
              });
              const angles = bm.crossed ? [bm.angle, bm.angle + Math.PI / 2] : [bm.angle];
              for (const ang of angles) {
                const x1 = bm.x - (bm.crossed ? Math.cos(ang) * bm.length : 0);
                const y1 = bm.y - (bm.crossed ? Math.sin(ang) * bm.length : 0);
                const x2 = bm.x + Math.cos(ang) * bm.length;
                const y2 = bm.y + Math.sin(ang) * bm.length;
                for (const e of w.enemies) {
                  if (e.hp <= 0) continue;
                  if (distPointToSegment(e.x, e.y, x1, y1, x2, y2) <= bm.width / 2 + e.radius) {
                    damageEnemy(e, bm.damage, { isCommon: true });
                  }
                }
              }
            }
          } else {
            bm.fireTimer -= dt;
            if (bm.fireTimer <= 0) lightBeamsRef.current.splice(i, 1);
          }
        }

        // Allied Wraiths
        for (let i = w.allies.length - 1; i >= 0; i--) {
          const al = w.allies[i];
          al.animPhase += dt;
          if (al.attackCd > 0) al.attackCd -= dt;
          const t = findNearestEnemies(al.x, al.y, 1, 520)[0];
          if (t) {
            const dx = t.x - al.x;
            const dy = t.y - al.y;
            const d = Math.hypot(dx, dy) || 1;
            const spd = al.giant ? 155 : 185;
            al.x += (dx / d) * spd * dt;
            al.y += (dy / d) * spd * dt;
            if (d <= t.radius + (al.giant ? 20 : 12) && al.attackCd <= 0) {
              al.attackCd = 0.65;
              if (al.giant) {
                w.hazards.push({
                  id: nextIdRef.current++,
                  kind: 'cleave',
                  x: t.x,
                  y: t.y,
                  radius: 52,
                  maxRadius: 52,
                  damage: al.damage,
                  life: 0.2,
                  maxLife: 0.2,
                  tickTimer: 0,
                  slow: 0,
                  color: '#22d3ee',
                  hitIds: [],
                });
              } else damageEnemy(t, al.damage);
              al.hp -= 5;
              if (al.hp <= 0) w.allies.splice(i, 1);
            }
          } else {
            const dx = p.x - al.x;
            const dy = p.y - al.y;
            const d = Math.hypot(dx, dy) || 1;
            if (d > 75) {
              al.x += (dx / d) * 140 * dt;
              al.y += (dy / d) * 140 * dt;
            }
          }
        }

        // Enemies + Boss 0.5s Red Weapon-Raise Telegraph!
        for (let i = w.enemies.length - 1; i >= 0; i--) {
          const e = w.enemies[i];
          if (e.hp <= 0) {
            bossTelegraphsRef.current.delete(e.id);
            w.enemies.splice(i, 1);
            continue;
          }
          if (e.hitFlash > 0) e.hitFlash -= dt;
          if (e.slowTimer > 0) e.slowTimer -= dt;
          if (e.stunTimer > 0) e.stunTimer -= dt;
          if (e.rootTimer && e.rootTimer > 0) e.rootTimer -= dt;
          if (e.shieldTimer && e.shieldTimer > 0) e.shieldTimer -= dt;
          if (e.comboTimer && e.comboTimer > 0) {
            e.comboTimer -= dt;
            if (e.comboTimer <= 0) e.comboStacks = 0;
          }
          if (e.markTimer > 0) {
            e.markTimer -= dt;
            if (e.markTimer <= 0) e.marked = false;
          }
          if (e.despawnTimer !== undefined) {
            e.despawnTimer -= dt;
            if (e.despawnTimer <= 0) {
              w.enemies.splice(i, 1);
              continue;
            }
          }
          e.animPhase += dt;

          if (mode !== 'guest' && e.stunTimer <= 0) {
            // Blood Crystal heals active boss 40 HP/s while alive
            if (e.type === 'bloodCrystal') {
              const boss = w.enemies.find((b) => b.isBoss && b.hp > 0);
              if (boss) {
                boss.hp = Math.min(boss.maxHp, boss.hp + 40 * dt);
              }
            }

            // Resolve living target player; reassign immediately if target died/ghosted
            let tx = p.x;
            let ty = p.y;
            let validTarget = false;
            if (e.targetPlayerId === p.id && !p.isGhost && p.hp > 0) {
              validTarget = true;
            } else if (e.targetPlayerId) {
              const rp = w.remotePlayers.get(e.targetPlayerId);
              if (rp && !rp.isGhost && rp.hp > 0) {
                tx = rp.x;
                ty = rp.y;
                validTarget = true;
              }
            }
            if (!validTarget) {
              let bestDist = !p.isGhost && p.hp > 0 ? Math.hypot(p.x - e.x, p.y - e.y) : Infinity;
              let bestId = !p.isGhost && p.hp > 0 ? p.id : '';
              tx = p.x;
              ty = p.y;
              w.remotePlayers.forEach((rp) => {
                if (rp.isGhost || rp.hp <= 0) return;
                const rd = Math.hypot(rp.x - e.x, rp.y - e.y);
                if (rd < bestDist) {
                  bestDist = rd;
                  bestId = rp.id;
                  tx = rp.x;
                  ty = rp.y;
                }
              });
              if (bestId) e.targetPlayerId = bestId;
            }

            const dx = tx - e.x;
            const dy = ty - e.y;
            const d = Math.hypot(dx, dy) || 1;
            const isRooted = Boolean(e.rootTimer && e.rootTimer > 0);
            const inChrono = w.hazards.some(
              (hz) => hz.kind === 'chronoField' && Math.hypot(e.x - hz.x, e.y - hz.y) <= hz.radius + e.radius
            );
            const slowMult = inChrono ? 0.4 : e.slowTimer > 0 ? 0.65 : 1;
            const spd = isRooted || e.type === 'bloodCrystal' ? 0 : e.speed * slowMult;
            e.x = Math.max(-WORLD_CLAMP, Math.min(WORLD_CLAMP, e.x + (dx / d) * spd * dt + e.vx * dt));
            e.y = Math.max(-WORLD_CLAMP, Math.min(WORLD_CLAMP, e.y + (dy / d) * spd * dt + e.vy * dt));
            e.vx *= 0.88;
            e.vy *= 0.88;

            // Stage-specific melee/special mob behaviors
            if (!e.isBoss && !e.ranged) {
              e.specialTimer = (e.specialTimer ?? 1.8) - dt;
              if (e.type === 'frogSpearman' && e.specialTimer <= 0 && d <= 185 && d > 42) {
                e.specialTimer = 2.6;
                const ang = Math.atan2(dy, dx);
                e.vx = Math.cos(ang) * 420;
                e.vy = Math.sin(ang) * 420;
                spawnParticles(e.x, e.y + 8, '#2dd4bf', 5, 80, 3);
              } else if (e.type === 'flameAxeman' && e.specialTimer <= 0 && d <= 72) {
                e.specialTimer = 1.3;
                w.hazards.push({
                  id: nextIdRef.current++,
                  kind: 'shockwave',
                  x: e.x,
                  y: e.y,
                  radius: 16,
                  maxRadius: 65,
                  damage: 0,
                  life: 0.22,
                  maxLife: 0.22,
                  tickTimer: 0,
                  slow: 0,
                  color: '#fb923c',
                });
                if (d <= 65) hurtPlayer(Math.round(e.damage * 1.1), e);
              } else if (e.type === 'magmaElemental' && e.specialTimer <= 0) {
                e.specialTimer = 0.9;
                enemyZonesRef.current.push({
                  id: nextIdRef.current++,
                  kind: 'lava',
                  x: e.x,
                  y: e.y + 8,
                  radius: 28,
                  damage: Math.max(6, Math.round(e.damage * 0.35)),
                  life: 1.6,
                  maxLife: 1.6,
                  tickTimer: 0.35,
                  color: '#f97316',
                });
              } else if (e.type === 'frostWolfRider' && Math.random() < dt * 6) {
                spawnParticles(e.x, e.y + 8, '#7dd3fc', 1, 35, 2);
              } else if (e.type === 'riftExecutioner' && e.specialTimer <= 0 && d <= 360) {
                e.specialTimer = 3.5;
                const ang = Math.atan2(dy, dx);
                spawnParticles(e.x, e.y, '#a855f7', 8, 110, 3);
                e.x = Math.max(-WORLD_CLAMP, Math.min(WORLD_CLAMP, e.x + Math.cos(ang) * 110));
                e.y = Math.max(-WORLD_CLAMP, Math.min(WORLD_CLAMP, e.y + Math.sin(ang) * 110));
                spawnParticles(e.x, e.y, '#f43f5e', 8, 110, 3);
                w.hazards.push({
                  id: nextIdRef.current++,
                  kind: 'shockwave',
                  x: e.x,
                  y: e.y,
                  radius: 16,
                  maxRadius: 72,
                  damage: 0,
                  life: 0.24,
                  maxLife: 0.24,
                  tickTimer: 0,
                  slow: 0,
                  color: '#c084fc',
                });
                if (Math.hypot(p.x - e.x, p.y - e.y) <= 70) hurtPlayer(Math.round(e.damage * 1.15), e);
              }
            }

            if (e.ranged || e.isBoss) {
              e.fireCooldown -= dt;
              if (e.isBoss && e.fireCooldown <= 0.6 && e.fireCooldown > 0 && d < 720) {
                bossTelegraphsRef.current.set(e.id, e.fireCooldown);
              } else if (e.isBoss) {
                bossTelegraphsRef.current.delete(e.id);
              }

              if (e.fireCooldown <= 0 && d < 700) {
                e.fireCooldown = e.isBoss ? (diff.enhancedBossPatterns ? 2.5 : 3.1) : e.fireRate;
                const baseAngle = Math.atan2(dy, dx);
                if (e.isBoss) {
                  bossTelegraphsRef.current.delete(e.id);
                  const pattern = e.bossPhase % 3;
                  e.bossPhase++;

                  if (e.type === 'boss1') {
                    // ── Stage 1 Boss: 폭풍의 멧돼지 기수 ──
                    if (pattern === 0) {
                      // Pattern 1: Red-line Boar Charge + dust shockwaves
                      const dashDist = diff.enhancedBossPatterns ? 340 : 280;
                      const tx = Math.max(-WORLD_CLAMP, Math.min(WORLD_CLAMP, e.x + Math.cos(baseAngle) * dashDist));
                      const ty = Math.max(-WORLD_CLAMP, Math.min(WORLD_CLAMP, e.y + Math.sin(baseAngle) * dashDist));
                      bossHazardsRef.current.push({
                        id: nextIdRef.current++,
                        kind: 'dashLine',
                        bossId: e.id,
                        x: e.x,
                        y: e.y,
                        x2: tx,
                        y2: ty,
                        angle: baseAngle,
                        radius: 48,
                        width: 62,
                        timer: 0.65,
                        maxTimer: 0.65,
                        damage: Math.round(e.damage * 1.15),
                        color: '#dc2626',
                        stageId,
                      });
                    } else if (pattern === 1) {
                      // Pattern 2: 3-Way Javelin Volley
                      const count = diff.enhancedBossPatterns ? 5 : 3;
                      soundEngine.playCrossbowTwang();
                      for (let k = 0; k < count; k++) {
                        const ang = baseAngle + (k - (count - 1) / 2) * 0.22;
                        w.projectiles.push({
                          id: nextIdRef.current++,
                          kind: 'javelin',
                          fromEnemy: true,
                          x: e.x + Math.cos(ang) * 32,
                          y: e.y + Math.sin(ang) * 32,
                          vx: Math.cos(ang) * (e.projSpeed * 1.35),
                          vy: Math.sin(ang) * (e.projSpeed * 1.35),
                          radius: 10,
                          damage: Math.round(e.damage * 0.9),
                          pierce: 1,
                          hitIds: [],
                          life: 2.8,
                          maxLife: 2.8,
                          color: '#e2e8f0',
                          spinAngle: ang,
                        });
                      }
                    } else {
                      // Pattern 3: Summon 3 Hunting Hounds
                      for (let k = 0; k < 3; k++) {
                        const sa = baseAngle + (k - 1) * 0.95;
                        const sx = Math.max(-WORLD_CLAMP, Math.min(WORLD_CLAMP, e.x + Math.cos(sa) * 95));
                        const sy = Math.max(-WORLD_CLAMP, Math.min(WORLD_CLAMP, e.y + Math.sin(sa) * 95));
                        spawnEnemyFromSpec(HUNTING_HOUND_SPEC, false, false, undefined, false, { x: sx, y: sy });
                        spawnParticles(sx, sy, '#f59e0b', 8, 120, 4);
                      }
                      addFloatingText(e.x, e.y - e.radius - 20, '사냥개 소환!', '#fbbf24', 1.15);
                    }
                  } else if (e.type === 'bossSwamp') {
                    // ── Stage 2 Boss: 맹독 포자 군주 ──
                    if (pattern === 0) {
                      const clouds = diff.enhancedBossPatterns ? 4 : 3;
                      for (let k = 0; k < clouds; k++) {
                        const ca = Math.random() * Math.PI * 2;
                        const cd = k === 0 ? 0 : 75 + Math.random() * 140;
                        bossHazardsRef.current.push({
                          id: nextIdRef.current++,
                          kind: 'slamCircle',
                          x: Math.max(-WORLD_CLAMP, Math.min(WORLD_CLAMP, p.x + Math.cos(ca) * cd)),
                          y: Math.max(-WORLD_CLAMP, Math.min(WORLD_CLAMP, p.y + Math.sin(ca) * cd)),
                          angle: 0,
                          radius: 85,
                          width: 0,
                          timer: 0.72,
                          maxTimer: 0.72,
                          damage: Math.round(e.damage * 0.9),
                          color: '#4ade80',
                          stageId,
                        });
                      }
                    } else if (pattern === 1) {
                      bossHazardsRef.current.push({
                        id: nextIdRef.current++,
                        kind: 'vineSnare',
                        x: e.x,
                        y: e.y,
                        x2: Math.max(-WORLD_CLAMP, Math.min(WORLD_CLAMP, e.x + Math.cos(baseAngle) * 280)),
                        y2: Math.max(-WORLD_CLAMP, Math.min(WORLD_CLAMP, e.y + Math.sin(baseAngle) * 280)),
                        angle: baseAngle,
                        radius: 280,
                        width: 36,
                        timer: 0.65,
                        maxTimer: 0.65,
                        damage: Math.round(e.damage * 0.85),
                        color: '#22c55e',
                        stageId,
                      });
                    } else {
                      for (let k = 0; k < 4; k++) {
                        const sa = (k * Math.PI) / 2 + baseAngle;
                        const sx = Math.max(-WORLD_CLAMP, Math.min(WORLD_CLAMP, e.x + Math.cos(sa) * 90));
                        const sy = Math.max(-WORLD_CLAMP, Math.min(WORLD_CLAMP, e.y + Math.sin(sa) * 90));
                        spawnEnemyFromSpec(MINI_SHROOM_SPEC, false, false, undefined, false, { x: sx, y: sy });
                        spawnParticles(sx, sy, '#84cc16', 8, 120, 4);
                      }
                      addFloatingText(e.x, e.y - e.radius - 20, '미니 버섯 폭탄 4기!', '#a3e635', 1.15);
                    }
                  } else if (e.type === 'boss2') {
                    // ── Stage 3 Boss: 고대 거석 골렘 ──
                    if (pattern === 0) {
                      bossHazardsRef.current.push({
                        id: nextIdRef.current++,
                        kind: 'earthquakeRing',
                        bossId: e.id,
                        x: e.x,
                        y: e.y,
                        angle: 0,
                        radius: diff.enhancedBossPatterns ? 165 : 135,
                        width: 0,
                        timer: 0.7,
                        maxTimer: 0.7,
                        damage: Math.round(e.damage * 1.15),
                        color: '#22d3ee',
                        stageId,
                      });
                    } else if (pattern === 1) {
                      const boulders = diff.enhancedBossPatterns ? 7 : 5;
                      for (let k = 0; k < boulders; k++) {
                        const pa = Math.random() * Math.PI * 2;
                        const pr = k === 0 ? 0 : 70 + Math.random() * 170;
                        bossHazardsRef.current.push({
                          id: nextIdRef.current++,
                          kind: 'pillarDrop',
                          x: Math.max(-WORLD_CLAMP, Math.min(WORLD_CLAMP, p.x + Math.cos(pa) * pr)),
                          y: Math.max(-WORLD_CLAMP, Math.min(WORLD_CLAMP, p.y + Math.sin(pa) * pr)),
                          angle: 0,
                          radius: 56,
                          width: 0,
                          timer: 0.72,
                          maxTimer: 0.72,
                          damage: Math.round(e.damage * 0.95),
                          color: '#a8a29e',
                          stageId,
                        });
                      }
                    } else {
                      e.shieldTimer = 4.0;
                      soundEngine.playMirror();
                      addFloatingText(e.x, e.y - e.radius - 22, '룬 석갑 방어막! (4초)', '#22d3ee', 1.2);
                      spawnParticles(e.x, e.y, '#22d3ee', 16, 175, 5);
                    }
                  } else if (e.type === 'bossForge') {
                    // ── Stage 4 Boss: 용광로 대장장이 볼칸 ──
                    if (pattern === 0) {
                      bossHazardsRef.current.push({
                        id: nextIdRef.current++,
                        kind: 'slamCircle',
                        bossId: e.id,
                        x: e.x,
                        y: e.y,
                        angle: 0,
                        radius: 140,
                        width: 0,
                        timer: 0.7,
                        maxTimer: 0.7,
                        damage: Math.round(e.damage * 1.05),
                        color: '#f97316',
                        stageId,
                      });
                      for (let rk = 0; rk < 8; rk++) {
                        const ra = (rk * Math.PI * 2) / 8;
                        w.projectiles.push({
                          id: nextIdRef.current++,
                          kind: 'magmaSpark',
                          fromEnemy: true,
                          x: e.x + Math.cos(ra) * 32,
                          y: e.y + Math.sin(ra) * 32,
                          vx: Math.cos(ra) * 260,
                          vy: Math.sin(ra) * 260,
                          radius: 8,
                          damage: Math.round(e.damage * 0.8),
                          pierce: 1,
                          hitIds: [],
                          life: 2.5,
                          maxLife: 2.5,
                          color: '#fb923c',
                          spinAngle: ra,
                        });
                      }
                    } else if (pattern === 1) {
                      soundEngine.playFireballCast();
                      for (let k = -2; k <= 2; k++) {
                        const ang = baseAngle + k * 0.26;
                        w.projectiles.push({
                          id: nextIdRef.current++,
                          kind: 'moltenSlag',
                          fromEnemy: true,
                          x: e.x + Math.cos(ang) * 32,
                          y: e.y + Math.sin(ang) * 32,
                          vx: Math.cos(ang) * 290,
                          vy: Math.sin(ang) * 290,
                          radius: 9,
                          damage: Math.round(e.damage * 0.85),
                          pierce: 1,
                          hitIds: [],
                          life: 2.6,
                          maxLife: 2.6,
                          color: '#ea580c',
                          spinAngle: ang,
                        });
                      }
                    } else {
                      for (let k = 0; k < 4; k++) {
                        const pa = (k * Math.PI) / 2 + Math.random() * 0.5;
                        const pr = 55 + k * 34;
                        bossHazardsRef.current.push({
                          id: nextIdRef.current++,
                          kind: 'lavaPillar',
                          x: Math.max(-WORLD_CLAMP, Math.min(WORLD_CLAMP, p.x + Math.cos(pa) * pr)),
                          y: Math.max(-WORLD_CLAMP, Math.min(WORLD_CLAMP, p.y + Math.sin(pa) * pr)),
                          angle: 0,
                          radius: 65,
                          width: 0,
                          timer: 0.65 + k * 0.14,
                          maxTimer: 0.65 + k * 0.14,
                          damage: Math.round(e.damage * 0.95),
                          color: '#ef4444',
                          stageId,
                        });
                      }
                    }
                  } else if (e.type === 'boss3') {
                    // ── Stage 5 Boss: 심연의 사령관 리치 ──
                    if (pattern === 0) {
                      const skullCount = diff.enhancedBossPatterns ? 12 : 8;
                      soundEngine.playBossWarning();
                      for (let k = 0; k < skullCount; k++) {
                        const ang = baseAngle + (k * Math.PI * 2) / skullCount;
                        w.projectiles.push({
                          id: nextIdRef.current++,
                          kind: 'cursedSkull',
                          fromEnemy: true,
                          x: e.x + Math.cos(ang) * 24,
                          y: e.y + Math.sin(ang) * 24,
                          vx: Math.cos(ang) * (e.projSpeed * 0.95),
                          vy: Math.sin(ang) * (e.projSpeed * 0.95),
                          radius: 10,
                          damage: Math.round(e.damage * 0.8),
                          pierce: 1,
                          hitIds: [],
                          life: 3.4,
                          maxLife: 3.4,
                          color: '#c084fc',
                          spinAngle: ang,
                        });
                      }
                    } else if (pattern === 1) {
                      const hands = diff.enhancedBossPatterns ? 5 : 3;
                      for (let k = 0; k < hands; k++) {
                        const ang = Math.random() * Math.PI * 2;
                        const dist = k === 0 ? 0 : 75 + Math.random() * 120;
                        bossHazardsRef.current.push({
                          id: nextIdRef.current++,
                          kind: 'boneHand',
                          x: Math.max(-WORLD_CLAMP, Math.min(WORLD_CLAMP, p.x + Math.cos(ang) * dist)),
                          y: Math.max(-WORLD_CLAMP, Math.min(WORLD_CLAMP, p.y + Math.sin(ang) * dist)),
                          angle: 0,
                          radius: 52,
                          width: 0,
                          timer: 0.65,
                          maxTimer: 0.65,
                          damage: Math.round(e.damage * 0.95),
                          color: '#c084fc',
                          stageId,
                        });
                      }
                    } else {
                      const skelSpec = STAGE_MAP[5].enemies.find((s) => s.type === 'skeleton') ?? stage.enemies[0];
                      for (let k = 0; k < 4; k++) {
                        const sa = (k * Math.PI) / 2 + baseAngle;
                        const sx = Math.max(-WORLD_CLAMP, Math.min(WORLD_CLAMP, e.x + Math.cos(sa) * 95));
                        const sy = Math.max(-WORLD_CLAMP, Math.min(WORLD_CLAMP, e.y + Math.sin(sa) * 95));
                        spawnEnemyFromSpec(skelSpec, false, false, undefined, false, { x: sx, y: sy });
                        spawnParticles(sx, sy, '#c084fc', 10, 140, 4);
                      }
                      addFloatingText(e.x, e.y - e.radius - 20, '해골 근위병 4기 소환!', '#c084fc', 1.15);
                    }
                  } else if (e.type === 'bossFrost') {
                    // ── Stage 6 Boss: 만년설의 빙결 여왕 ──
                    if (pattern === 0) {
                      for (let wave = 0; wave < 2; wave++) {
                        const offset = wave * (Math.PI / 8);
                        for (let k = 0; k < 8; k++) {
                          const ang = baseAngle + offset + (k * Math.PI * 2) / 8;
                          w.projectiles.push({
                            id: nextIdRef.current++,
                            kind: 'bossIceLance',
                            fromEnemy: true,
                            x: e.x + Math.cos(ang) * 28,
                            y: e.y + Math.sin(ang) * 28,
                            vx: Math.cos(ang) * 330,
                            vy: Math.sin(ang) * 330,
                            radius: 9,
                            damage: Math.round(e.damage * 0.9),
                            pierce: 1,
                            hitIds: [],
                            life: 2.8,
                            maxLife: 2.8,
                            color: '#38bdf8',
                            spinAngle: ang,
                          });
                        }
                      }
                    } else if (pattern === 1) {
                      bossHazardsRef.current.push({
                        id: nextIdRef.current++,
                        kind: 'frostRing',
                        x: e.x,
                        y: e.y,
                        angle: 0,
                        radius: 200,
                        width: 0,
                        timer: 0.72,
                        maxTimer: 0.72,
                        damage: Math.round(e.damage * 1.0),
                        color: '#67e8f9',
                        stageId,
                      });
                    } else {
                      for (let k = 0; k < 3; k++) {
                        const sa = (k * Math.PI * 2) / 3 + baseAngle;
                        const sx = Math.max(-WORLD_CLAMP, Math.min(WORLD_CLAMP, e.x + Math.cos(sa) * 110));
                        const sy = Math.max(-WORLD_CLAMP, Math.min(WORLD_CLAMP, e.y + Math.sin(sa) * 110));
                        const cid = spawnEnemyFromSpec(ICE_CYCLONE_SPEC, false, false, undefined, false, { x: sx, y: sy });
                        const cyc = w.enemies.find((en) => en.id === cid);
                        if (cyc) cyc.despawnTimer = 5.0;
                        spawnParticles(sx, sy, '#bae6fd', 10, 120, 4);
                      }
                      addFloatingText(e.x, e.y - e.radius - 20, '눈보라 회오리 3기!', '#bae6fd', 1.15);
                    }
                  } else if (e.type === 'bossVoid') {
                    // ── Stage 8 Boss: 공허의 왕관 아자젤 ──
                    if (pattern === 0) {
                      for (let k = 0; k < 3; k++) {
                        const ang = baseAngle + (k - 1) * (Math.PI / 3);
                        bossHazardsRef.current.push({
                          id: nextIdRef.current++,
                          kind: 'riftSlash',
                          x: p.x,
                          y: p.y,
                          angle: ang,
                          radius: 210,
                          width: 32,
                          timer: 0.62,
                          maxTimer: 0.62,
                          damage: Math.round(e.damage * 1.1),
                          color: '#f43f5e',
                          stageId,
                        });
                      }
                    } else if (pattern === 1) {
                      enemyZonesRef.current.push({
                        id: nextIdRef.current++,
                        kind: 'singularity',
                        x: e.x,
                        y: e.y,
                        radius: 150,
                        damage: 10,
                        life: 2.5,
                        maxLife: 2.5,
                        tickTimer: 0.4,
                        color: '#a855f7',
                      });
                      for (let k = 0; k < 12; k++) {
                        const ang = baseAngle + (k * Math.PI * 2) / 12;
                        w.projectiles.push({
                          id: nextIdRef.current++,
                          kind: 'voidOrb',
                          fromEnemy: true,
                          x: e.x + Math.cos(ang) * 32,
                          y: e.y + Math.sin(ang) * 32,
                          vx: Math.cos(ang) * 310,
                          vy: Math.sin(ang) * 310,
                          radius: 9,
                          damage: Math.round(e.damage * 0.85),
                          pierce: 1,
                          hitIds: [],
                          life: 3.0,
                          maxLife: 3.0,
                          color: '#c084fc',
                          spinAngle: ang,
                        });
                      }
                    } else {
                      for (let k = 0; k < 2; k++) {
                        const sa = baseAngle + (k === 0 ? -0.8 : 0.8);
                        const sx = Math.max(-WORLD_CLAMP, Math.min(WORLD_CLAMP, e.x + Math.cos(sa) * 110));
                        const sy = Math.max(-WORLD_CLAMP, Math.min(WORLD_CLAMP, e.y + Math.sin(sa) * 110));
                        const sid = spawnEnemyFromSpec(SHADOW_CLONE_SPEC, false, false, undefined, false, { x: sx, y: sy });
                        const sc = w.enemies.find((en) => en.id === sid);
                        if (sc) {
                          sc.isShadowClone = true;
                          sc.despawnTimer = 6.0;
                        }
                        spawnParticles(sx, sy, '#f43f5e', 10, 140, 4);
                      }
                      addFloatingText(e.x, e.y - e.radius - 20, '그림자 분신 2기!', '#fb7185', 1.2);
                    }
                  } else if (e.type === 'bossClock') {
                    // ── Stage 9 Boss: 거대 시계장치 파수꾼 크로노스 ──
                    if (pattern === 0) {
                      for (const ang of [baseAngle, baseAngle + Math.PI / 2]) {
                        bossHazardsRef.current.push({
                          id: nextIdRef.current++,
                          kind: 'solarBeam',
                          x: e.x,
                          y: e.y,
                          angle: ang,
                          radius: 420,
                          width: 28,
                          timer: 0.7,
                          maxTimer: 0.7,
                          damage: 82,
                          color: '#fde047',
                          stageId,
                        });
                      }
                      addFloatingText(e.x, e.y - e.radius - 20, '시계바늘 레이저!', '#fde047', 1.2);
                    } else if (pattern === 1) {
                      for (let k = 0; k < 8; k++) {
                        const ang = baseAngle + (k * Math.PI * 2) / 8;
                        w.projectiles.push({
                          id: nextIdRef.current++,
                          kind: 'sawblade',
                          fromEnemy: true,
                          x: e.x + Math.cos(ang) * 28,
                          y: e.y + Math.sin(ang) * 28,
                          vx: Math.cos(ang) * 320,
                          vy: Math.sin(ang) * 320,
                          radius: 10,
                          damage: 68,
                          pierce: 1,
                          bouncesLeft: 1,
                          hitIds: [],
                          life: 3.2,
                          maxLife: 3.2,
                          color: '#fbbf24',
                        });
                      }
                      addFloatingText(e.x, e.y - e.radius - 20, '8방향 톱니 버스트!', '#fde047', 1.15);
                    } else {
                      e.vx = Math.cos(baseAngle) * 440;
                      e.vy = Math.sin(baseAngle) * 440;
                      for (let k = 0; k < 3; k++) {
                        enemyZonesRef.current.push({
                          id: nextIdRef.current++,
                          kind: 'lava',
                          x: e.x + Math.cos(baseAngle) * (k * 65),
                          y: e.y + Math.sin(baseAngle) * (k * 65),
                          radius: 52,
                          damage: 55,
                          life: 3.0,
                          maxLife: 3.0,
                          tickTimer: 0.5,
                          color: '#cbd5e1',
                        });
                      }
                      addFloatingText(e.x, e.y - e.radius - 20, '증기 과부하 돌진!', '#e2e8f0', 1.15);
                    }
                  } else if (e.type === 'bossAbyss') {
                    // ── Stage 10 Boss: 심해의 군주 레비아탄 ──
                    if (pattern === 0) {
                      bossHazardsRef.current.push({
                        id: nextIdRef.current++,
                        kind: 'solarBeam',
                        x: e.x,
                        y: e.y,
                        angle: baseAngle,
                        radius: 500,
                        width: 110,
                        timer: 0.7,
                        maxTimer: 0.7,
                        damage: 98,
                        color: '#2dd4bf',
                        stageId,
                      });
                      addFloatingText(e.x, e.y - e.radius - 20, '해일 쓸기!', '#5eead4', 1.2);
                    } else if (pattern === 1) {
                      enemyZonesRef.current.push({
                        id: nextIdRef.current++,
                        kind: 'lava',
                        x: p.x,
                        y: p.y,
                        radius: 170,
                        damage: 45,
                        life: 2.2,
                        maxLife: 2.2,
                        tickTimer: 0.5,
                        color: '#14b8a6',
                      });
                      addFloatingText(p.x, p.y - 36, '심해 소용돌이!', '#5eead4', 1.2);
                    } else {
                      for (let k = 0; k < 5; k++) {
                        const tx = p.x + (Math.random() - 0.5) * 220;
                        const ty = p.y + (Math.random() - 0.5) * 220;
                        bossHazardsRef.current.push({
                          id: nextIdRef.current++,
                          kind: 'lightSpear',
                          x: tx,
                          y: ty,
                          radius: 70,
                          angle: 0,
                          width: 0,
                          timer: 0.6 + k * 0.14,
                          maxTimer: 0.6 + k * 0.14,
                          damage: 85,
                          color: '#38bdf8',
                          stageId,
                        });
                      }
                      addFloatingText(p.x, p.y - 36, '심해 낙뢰 폭격!', '#7dd3fc', 1.15);
                    }
                  } else if (e.type === 'bossBlood') {
                    // ── Stage 11 Boss: 진홍빛 밤의 여왕 카밀라 ──
                    if (pattern === 0) {
                      for (let k = 0; k < 3; k++) {
                        const ang = baseAngle + (k - 1) * 0.35;
                        bossHazardsRef.current.push({
                          id: nextIdRef.current++,
                          kind: 'dashLine',
                          x: e.x,
                          y: e.y,
                          x2: e.x + Math.cos(ang) * 340,
                          y2: e.y + Math.sin(ang) * 340,
                          radius: 30,
                          angle: ang,
                          width: 48,
                          timer: 0.5 + k * 0.12,
                          maxTimer: 0.5 + k * 0.12,
                          damage: 115,
                          color: '#f43f5e',
                          stageId,
                        });
                      }
                      e.vx = Math.cos(baseAngle) * 460;
                      e.vy = Math.sin(baseAngle) * 460;
                      addFloatingText(e.x, e.y - e.radius - 20, '진홍 박쥐 회오리!', '#fda4af', 1.2);
                    } else if (pattern === 1) {
                      const bAng = baseAngle + (e.bossPhase % 2 === 0 ? 0 : Math.PI / 4);
                      for (const ang of [bAng, bAng + Math.PI / 2]) {
                        bossHazardsRef.current.push({
                          id: nextIdRef.current++,
                          kind: 'solarBeam',
                          x: e.x,
                          y: e.y,
                          angle: ang,
                          radius: 440,
                          width: 32,
                          timer: 0.6,
                          maxTimer: 0.6,
                          damage: 120,
                          color: '#f43f5e',
                          stageId,
                        });
                      }
                      addFloatingText(e.x, e.y - e.radius - 20, '십자 핏빛 창!', '#fb7185', 1.2);
                    } else {
                      const existing = w.enemies.filter((en) => en.type === 'bloodCrystal').length;
                      if (existing < 4) {
                        for (let k = 0; k < 4 - existing; k++) {
                          const sa = (k * Math.PI) / 2;
                          spawnEnemyFromSpec(BLOOD_CRYSTAL_SPEC, false, false, undefined, false, {
                            x: Math.max(-WORLD_CLAMP, Math.min(WORLD_CLAMP, e.x + Math.cos(sa) * 140)),
                            y: Math.max(-WORLD_CLAMP, Math.min(WORLD_CLAMP, e.y + Math.sin(sa) * 140)),
                          });
                        }
                      }
                      addFloatingText(e.x, e.y - e.radius - 20, '혈월 결속 수정!', '#fda4af', 1.2);
                    }
                  } else if (e.type === 'bossAstra') {
                    // ── Stage 12 FINAL Boss: 태초의 별빛 신 아스트라 ──
                    if (pattern === 0) {
                      for (let k = 0; k < 5; k++) {
                        const ang = baseAngle + (k * Math.PI * 2) / 5;
                        bossHazardsRef.current.push({
                          id: nextIdRef.current++,
                          kind: 'solarBeam',
                          x: e.x,
                          y: e.y,
                          angle: ang,
                          radius: 460,
                          width: 28,
                          timer: 0.7,
                          maxTimer: 0.7,
                          damage: 155,
                          color: '#fef08a',
                          stageId,
                        });
                      }
                      addFloatingText(e.x, e.y - e.radius - 20, '별자리 궤도 광선!', '#fef08a', 1.25);
                    } else if (pattern === 1) {
                      bossHazardsRef.current.push({
                        id: nextIdRef.current++,
                        kind: 'radiantNova',
                        x: e.x,
                        y: e.y,
                        radius: 260,
                        angle: 0,
                        width: 0,
                        timer: 2.0,
                        maxTimer: 2.0,
                        damage: 240,
                        color: '#f0abfc',
                        stageId,
                      });
                      addFloatingText(e.x, e.y - e.radius - 20, '초신성 붕괴!', '#fef08a', 1.3);
                    } else {
                      for (let k = 0; k < 3; k++) {
                        const sa = baseAngle + (k * Math.PI * 2) / 3;
                        const sid = spawnEnemyFromSpec(ASTRAL_AVATAR_SPEC, false, false, undefined, false, {
                          x: Math.max(-WORLD_CLAMP, Math.min(WORLD_CLAMP, e.x + Math.cos(sa) * 130)),
                          y: Math.max(-WORLD_CLAMP, Math.min(WORLD_CLAMP, e.y + Math.sin(sa) * 130)),
                        });
                        const av = w.enemies.find((en) => en.id === sid);
                        if (av) av.despawnTimer = 10.0;
                      }
                      addFloatingText(e.x, e.y - e.radius - 20, '별빛 화신 3기!', '#fde047', 1.25);
                    }
                  } else {
                    // ── Stage 7 Boss: 태양의 심판관 세라핌 ──
                    if (pattern === 0) {
                      const beamAngle = baseAngle + (e.bossPhase % 2 === 0 ? 0 : Math.PI / 4);
                      for (const ang of [beamAngle, beamAngle + Math.PI / 2]) {
                        bossHazardsRef.current.push({
                          id: nextIdRef.current++,
                          kind: 'solarBeam',
                          x: e.x,
                          y: e.y,
                          angle: ang,
                          radius: 420,
                          width: 32,
                          timer: 0.65,
                          maxTimer: 0.65,
                          damage: Math.round(e.damage * 1.1),
                          color: '#fde047',
                          stageId,
                        });
                      }
                    } else if (pattern === 1) {
                      const spears = diff.enhancedBossPatterns ? 8 : 5;
                      for (let k = 0; k < spears; k++) {
                        const ang = Math.random() * Math.PI * 2;
                        const dist = k === 0 ? 0 : 75 + Math.random() * 190;
                        bossHazardsRef.current.push({
                          id: nextIdRef.current++,
                          kind: 'lightSpear',
                          x: Math.max(-WORLD_CLAMP, Math.min(WORLD_CLAMP, p.x + Math.cos(ang) * dist)),
                          y: Math.max(-WORLD_CLAMP, Math.min(WORLD_CLAMP, p.y + Math.sin(ang) * dist)),
                          angle: 0,
                          radius: 48,
                          width: 0,
                          timer: 0.6,
                          maxTimer: 0.6,
                          damage: Math.round(e.damage * 0.95),
                          color: '#fde047',
                          stageId,
                        });
                      }
                    } else {
                      bossHazardsRef.current.push({
                        id: nextIdRef.current++,
                        kind: 'radiantNova',
                        x: e.x,
                        y: e.y,
                        angle: 0,
                        radius: 145,
                        width: 0,
                        timer: 0.55,
                        maxTimer: 0.55,
                        damage: Math.round(e.damage * 1.0),
                        color: '#fef08a',
                        stageId,
                      });
                      bossHazardsRef.current.push({
                        id: nextIdRef.current++,
                        kind: 'radiantNova',
                        x: e.x,
                        y: e.y,
                        angle: 0,
                        radius: 230,
                        width: 0,
                        timer: 1.05,
                        maxTimer: 1.05,
                        damage: Math.round(e.damage * 1.0),
                        color: '#f59e0b',
                        stageId,
                      });
                    }
                  }
                } else if (e.type === 'cryomancer') {
                  bossHazardsRef.current.push({
                    id: nextIdRef.current++,
                    kind: 'iceSpike',
                    x: p.x,
                    y: p.y,
                    angle: 0,
                    radius: 60,
                    width: 0,
                    timer: 0.6,
                    maxTimer: 0.6,
                    damage: e.damage,
                    color: '#38bdf8',
                    stageId,
                  });
                } else if (e.type === 'fallenArchangel') {
                  bossHazardsRef.current.push({
                    id: nextIdRef.current++,
                    kind: 'riftSlash',
                    x: e.x + Math.cos(baseAngle) * 160,
                    y: e.y + Math.sin(baseAngle) * 160,
                    angle: baseAngle,
                    radius: 160,
                    width: 22,
                    timer: 0.55,
                    maxTimer: 0.55,
                    damage: e.damage,
                    color: '#f43f5e',
                    stageId,
                  });
                } else if (e.type === 'voidEye') {
                  for (let k = -1; k <= 1; k++) {
                    const ang = baseAngle + k * 0.22;
                    w.projectiles.push({
                      id: nextIdRef.current++,
                      kind: 'voidOrb',
                      fromEnemy: true,
                      x: e.x + Math.cos(ang) * 18,
                      y: e.y + Math.sin(ang) * 18,
                      vx: Math.cos(ang) * 310,
                      vy: Math.sin(ang) * 310,
                      radius: 8,
                      damage: e.damage,
                      pierce: 1,
                      hitIds: [],
                      life: 2.8,
                      maxLife: 2.8,
                      color: '#c084fc',
                      spinAngle: ang,
                    });
                  }
                } else {
                  // Themed Enemy Projectiles (zero plain square pellets!)
                  const projKind =
                    e.type === 'torchbearer'
                      ? 'fireball'
                      : e.type === 'crossbowman'
                        ? 'crossbowBolt'
                        : e.type === 'lightCleric'
                          ? 'lightRing'
                          : e.type === 'mudShaman'
                            ? 'sporeOrb'
                            : e.type === 'moltenThrower'
                              ? 'moltenSlag'
                              : e.type === 'iceArcher'
                                ? 'iceArrow'
                                : e.type === 'necromancer' || e.type === 'runeMage' || e.type === 'archmage'
                                  ? 'curseOrb'
                                  : 'enemyBolt';
                  const projCol =
                    projKind === 'fireball'
                      ? '#f97316'
                      : projKind === 'crossbowBolt'
                        ? '#cbd5e1'
                        : projKind === 'lightRing'
                          ? '#fde047'
                          : projKind === 'sporeOrb'
                            ? '#84cc16'
                            : projKind === 'moltenSlag'
                              ? '#ea580c'
                              : projKind === 'iceArrow'
                                ? '#38bdf8'
                                : projKind === 'curseOrb'
                                  ? '#c084fc'
                                  : '#fb7185';
                  w.projectiles.push({
                    id: nextIdRef.current++,
                    kind: projKind,
                    fromEnemy: true,
                    x: e.x + Math.cos(baseAngle) * (e.radius * 0.6),
                    y: e.y - 4 + Math.sin(baseAngle) * (e.radius * 0.4),
                    vx: Math.cos(baseAngle) * e.projSpeed,
                    vy: Math.sin(baseAngle) * e.projSpeed,
                    radius: projKind === 'lightRing' ? 10 : projKind === 'fireball' || projKind === 'moltenSlag' ? 8 : 7,
                    damage: e.damage,
                    pierce: 1,
                    hitIds: [],
                    life: 3.0,
                    maxLife: 3.0,
                    color: projCol,
                    spinAngle: baseAngle,
                  });
                  if (enemySfxCdRef.current <= 0) {
                    if (projKind === 'fireball' || projKind === 'moltenSlag') {
                      soundEngine.playFireballCast();
                      enemySfxCdRef.current = 0.14;
                    } else if (projKind === 'crossbowBolt' || projKind === 'iceArrow') {
                      soundEngine.playCrossbowTwang();
                      enemySfxCdRef.current = 0.14;
                    }
                  }
                }
              }
            }
          }

          const pHitR =
            p.slimeId === 'majin' && (p.absorptionStacks ?? 0) >= 600 ? 14 * 1.35 : 14;
          if (Math.hypot(e.x - p.x, e.y - p.y) <= e.radius + pHitR) hurtPlayer(e.damage, e);
        }

        // Update 0.6s Boss Red Ground Warning Zones & Execute Impacts
        for (let i = bossHazardsRef.current.length - 1; i >= 0; i--) {
          const bh = bossHazardsRef.current[i];
          bh.timer -= dt;
          if (bh.timer <= 0) {
            soundEngine.playBossImpact();
            w.screenShake = Math.max(w.screenShake, 8);
            if (bh.kind === 'dashLine' && bh.x2 !== undefined && bh.y2 !== undefined) {
              const boss = w.enemies.find((en) => en.id === bh.bossId);
              if (boss) {
                boss.x = bh.x2;
                boss.y = bh.y2;
                spawnParticles(bh.x2, bh.y2, bh.color, 18, 220, 5);
              }
              // Check distance from player to dash line segment
              const lx = bh.x2 - bh.x;
              const ly = bh.y2 - bh.y;
              const lenSq = lx * lx + ly * ly || 1;
              const t = Math.max(0, Math.min(1, ((p.x - bh.x) * lx + (p.y - bh.y) * ly) / lenSq));
              const cx = bh.x + t * lx;
              const cy = bh.y + t * ly;
              if (Math.hypot(p.x - cx, p.y - cy) <= bh.width * 0.55 + 14) {
                hurtPlayer(bh.damage, { x: cx, y: cy });
              }
              w.hazards.push({
                id: nextIdRef.current++,
                kind: 'shockwave',
                x: bh.x2,
                y: bh.y2,
                radius: 16,
                maxRadius: 96,
                damage: 0,
                life: 0.3,
                maxLife: 0.3,
                tickTimer: 0,
                slow: 0,
                color: bh.color,
              });
            } else if (
              bh.kind === 'slamCircle' ||
              bh.kind === 'pillarDrop' ||
              bh.kind === 'earthquakeRing' ||
              bh.kind === 'boneHand' ||
              bh.kind === 'lightSpear' ||
              bh.kind === 'radiantNova' ||
              bh.kind === 'lavaPillar' ||
              bh.kind === 'frostRing' ||
              bh.kind === 'iceSpike'
            ) {
              spawnParticles(bh.x, bh.y, bh.color, 16, 200, 5);
              if (bh.kind === 'pillarDrop') {
                spawnParticles(bh.x, bh.y - 24, '#e7e5e4', 10, 160, 6);
              }
              if (bh.kind === 'slamCircle' && bh.color === '#4ade80') {
                enemyZonesRef.current.push({
                  id: nextIdRef.current++,
                  kind: 'poison',
                  x: bh.x,
                  y: bh.y,
                  radius: bh.radius,
                  damage: 8,
                  life: 3.0,
                  maxLife: 3.0,
                  tickTimer: 0.35,
                  color: '#4ade80',
                });
              }
              if (bh.kind === 'earthquakeRing') {
                for (let rk = 0; rk < 12; rk++) {
                  const ra = (rk * Math.PI * 2) / 12;
                  w.projectiles.push({
                    id: nextIdRef.current++,
                    kind: 'bossOrb',
                    fromEnemy: true,
                    x: bh.x + Math.cos(ra) * 28,
                    y: bh.y + Math.sin(ra) * 28,
                    vx: Math.cos(ra) * 210,
                    vy: Math.sin(ra) * 210,
                    radius: 8,
                    damage: Math.round(bh.damage * 0.7),
                    pierce: 1,
                    hitIds: [],
                    life: 2.2,
                    maxLife: 2.2,
                    color: '#a8a29e',
                  });
                }
              }
              if (bh.kind === 'radiantNova' || bh.kind === 'frostRing') {
                const dist = Math.hypot(p.x - bh.x, p.y - bh.y);
                const inner = bh.kind === 'frostRing' ? 80 : bh.radius - 68;
                if (dist <= bh.radius + 12 && dist >= inner) {
                  hurtPlayer(bh.damage, bh);
                  if (bh.kind === 'frostRing') playerDebuffRef.current.stunTimer = Math.max(playerDebuffRef.current.stunTimer, 1.0);
                }
              } else if (Math.hypot(p.x - bh.x, p.y - bh.y) <= bh.radius + 12) {
                hurtPlayer(bh.damage, bh);
                if (bh.kind === 'iceSpike') playerDebuffRef.current.slowTimer = Math.max(playerDebuffRef.current.slowTimer, 1.0);
              }
              w.hazards.push({
                id: nextIdRef.current++,
                kind: 'shockwave',
                x: bh.x,
                y: bh.y,
                radius: 16,
                maxRadius: bh.radius,
                damage: 0,
                life: 0.34,
                maxLife: 0.34,
                tickTimer: 0,
                slow: 0,
                color: bh.color,
              });
            } else if (bh.kind === 'vineSnare' && bh.x2 !== undefined && bh.y2 !== undefined) {
              const lx = bh.x2 - bh.x;
              const ly = bh.y2 - bh.y;
              const lenSq = lx * lx + ly * ly || 1;
              const t = Math.max(0, Math.min(1, ((p.x - bh.x) * lx + (p.y - bh.y) * ly) / lenSq));
              const cx = bh.x + t * lx;
              const cy = bh.y + t * ly;
              if (Math.hypot(p.x - cx, p.y - cy) <= bh.width * 0.55 + 12) {
                hurtPlayer(bh.damage, { x: cx, y: cy });
                playerDebuffRef.current.rootTimer = Math.max(playerDebuffRef.current.rootTimer, 1.0);
                addFloatingText(p.x, p.y - 26, '속박!', '#4ade80', 1.0);
              }
              for (let s = 0; s <= 5; s++) {
                spawnParticles(bh.x + (lx * s) / 5, bh.y + (ly * s) / 5, '#22c55e', 4, 90, 4);
              }
            } else if (bh.kind === 'solarBeam' || bh.kind === 'riftSlash') {
              const bx1 = bh.x - Math.cos(bh.angle) * bh.radius;
              const by1 = bh.y - Math.sin(bh.angle) * bh.radius;
              const bx2 = bh.x + Math.cos(bh.angle) * bh.radius;
              const by2 = bh.y + Math.sin(bh.angle) * bh.radius;
              const lx = bx2 - bx1;
              const ly = by2 - by1;
              const lenSq = lx * lx + ly * ly || 1;
              const t = Math.max(0, Math.min(1, ((p.x - bx1) * lx + (p.y - by1) * ly) / lenSq));
              const cx = bx1 + t * lx;
              const cy = by1 + t * ly;
              if (Math.hypot(p.x - cx, p.y - cy) <= bh.width * 0.6 + 12) {
                hurtPlayer(bh.damage, { x: cx, y: cy });
              }
              for (let s = -4; s <= 4; s++) {
                spawnParticles(bh.x + Math.cos(bh.angle) * s * 65, bh.y + Math.sin(bh.angle) * s * 65, bh.color, 4, 140, 4);
              }
              lightBeamsRef.current.push({
                id: nextIdRef.current++,
                x: bx1,
                y: by1,
                angle: bh.angle,
                length: bh.radius * 2,
                width: bh.width,
                damage: 0,
                aimTimer: 0,
                fireTimer: 0.24,
                fired: true,
                crossed: false,
                color: bh.color,
              });
            }
            bossHazardsRef.current.splice(i, 1);
          }
        }

        // Helper: Guarantee Alchemist flask ALWAYS shatters + splashes + spawns elemental puddle (or burst+puddle on Evo 3!)
        const shatterFlask = (pr: ProjectileEntity) => {
          if (!pr.element) return;
          soundEngine.playFlaskShatter();
          const elemCol =
            pr.element === 'poison'
              ? '#4ade80'
              : pr.element === 'fire'
                ? '#fb7185'
                : pr.element === 'frost'
                  ? '#38bdf8'
                  : '#f43f5e';
          spawnParticles(pr.x, pr.y, elemCol, 12, 165, 4);
          spawnParticles(pr.x, pr.y, '#e2e8f0', 6, 130, 3);
          if (pr.explodeImmediate) {
            soundEngine.playExplosion();
            w.hazards.push({
              id: nextIdRef.current++,
              kind: 'shockwave',
              x: pr.x,
              y: pr.y,
              radius: 18,
              maxRadius: 92,
              damage: pr.damage,
              life: 0.3,
              maxLife: 0.3,
              tickTimer: 0,
              slow: 0.25,
              color: '#f43f5e',
              hitIds: [],
            });
            // Also spawn a random elemental puddle so Stage 3 still triggers 85px chain explosions!
            const triPool: Array<'poison' | 'fire' | 'frost'> = ['poison', 'fire', 'frost'];
            const pElem = triPool[Math.floor(Math.random() * 3)];
            w.hazards.push({
              id: nextIdRef.current++,
              kind: pElem,
              x: pr.x,
              y: pr.y,
              radius: 62,
              maxRadius: 62,
              damage: 18,
              life: 4.5,
              maxLife: 4.5,
              tickTimer: 0.15,
              slow: pElem === 'frost' ? 0.35 : 0,
              color: pElem === 'poison' ? '#4ade80' : pElem === 'fire' ? '#fb7185' : '#38bdf8',
            });
          } else {
            w.hazards.push({
              id: nextIdRef.current++,
              kind: pr.element as 'poison' | 'fire' | 'frost',
              x: pr.x,
              y: pr.y,
              radius: 62,
              maxRadius: 62,
              damage: 15,
              life: 4.8,
              maxLife: 4.8,
              tickTimer: 0.12,
              slow: pr.element === 'frost' ? 0.35 : 0,
              color: elemCol,
            });
          }
        };

        const explodeOilBarrel = (pr: ProjectileEntity) => {
          const r = pr.aoeRadius ?? 65;
          soundEngine.playExplosion();
          spawnParticles(pr.x, pr.y, '#f59e0b', 14, 195, 5);
          spawnParticles(pr.x, pr.y, '#fef08a', 8, 170, 4);
          for (const other of w.enemies) {
            if (other.hp > 0 && Math.hypot(other.x - pr.x, other.y - pr.y) <= r + other.radius) {
              damageEnemy(other, pr.damage, { isCommon: true });
            }
          }
          w.hazards.push({
            id: nextIdRef.current++,
            kind: 'fire',
            x: pr.x,
            y: pr.y,
            radius: Math.round(r * 0.85),
            maxRadius: Math.round(r * 0.85),
            damage: Math.max(10, Math.round(pr.damage * 0.35)),
            life: 2.5,
            maxLife: 2.5,
            tickTimer: 0.2,
            slow: 0,
            color: '#f97316',
          });
        };

        // Projectiles & Motion Trails
        for (let i = w.projectiles.length - 1; i >= 0; i--) {
          const pr = w.projectiles[i];
          pr.life -= dt;

          // Record motion-blur trail for Boomerang Sickle & Ricochet Orb
          if (pr.kind === 'boomerangSickle' || pr.kind === 'ricochetOrb') {
            let tr = projTrailsRef.current.get(pr.id);
            if (!tr) {
              tr = [];
              projTrailsRef.current.set(pr.id, tr);
            }
            tr.push({ x: pr.x, y: pr.y, angle: pr.spinAngle });
            if (tr.length > 7) tr.shift();
          }

          if (pr.life <= 0) {
            projTrailsRef.current.delete(pr.id);
            if (pr.kind === 'flask') {
              shatterFlask(pr);
            } else if (pr.kind === 'oilBarrel') {
              explodeOilBarrel(pr);
            }
            w.projectiles.splice(i, 1);
            continue;
          }

          if (
            pr.kind === 'dagger' ||
            pr.kind === 'diceOrb' ||
            pr.kind === 'flask' ||
            pr.kind === 'stoneShard' ||
            pr.kind === 'snowball' ||
            pr.kind === 'oilBarrel' ||
            pr.kind === 'boulder'
          ) {
            pr.spinAngle =
              (pr.spinAngle ?? 0) +
              dt * (pr.kind === 'dagger' ? 16 : pr.kind === 'stoneShard' ? 11 : pr.kind === 'snowball' ? 8 : 10);
          }

          if (pr.kind === 'boomerangSickle') {
            pr.spinAngle = (pr.spinAngle ?? 0) + dt * 18;
            if (!pr.returning && pr.life < pr.maxLife - 0.45) {
              pr.returning = true;
              pr.hitIds = [];
            }
            if (pr.returning) {
              const dx = p.x - pr.x;
              const dy = p.y - pr.y;
              const d = Math.hypot(dx, dy) || 1;
              pr.vx = (dx / d) * 450;
              pr.vy = (dy / d) * 450;
              if (d <= 22) {
                projTrailsRef.current.delete(pr.id);
                w.projectiles.splice(i, 1);
                continue;
              }
            }
          }

          if (pr.homing && !pr.fromEnemy) {
            const target =
              w.enemies.find((e) => e.id === pr.targetId && e.hp > 0) ??
              findNearestEnemies(pr.x, pr.y, 1, 560)[0];
            if (target) {
              const curSpd = Math.hypot(pr.vx, pr.vy) || 320;
              const desired = Math.atan2(target.y - pr.y, target.x - pr.x);
              pr.vx = pr.vx * 0.86 + Math.cos(desired) * curSpd * 0.14;
              pr.vy = pr.vy * 0.86 + Math.sin(desired) * curSpd * 0.14;
            }
          }

          // Parabolic target interpolation for Alchemist flasks & Oil Barrels so they land reliably on targetX, targetY!
          if (
            (pr.kind === 'flask' || pr.kind === 'oilBarrel') &&
            pr.startX !== undefined &&
            pr.startY !== undefined &&
            pr.targetX !== undefined &&
            pr.targetY !== undefined
          ) {
            const prog = Math.max(0, Math.min(1, 1 - pr.life / pr.maxLife));
            pr.x = pr.startX + (pr.targetX - pr.startX) * prog;
            pr.y = pr.startY + (pr.targetY - pr.startY) * prog;
            if (prog >= 1) {
              if (pr.kind === 'flask') {
                shatterFlask(pr);
              } else {
                explodeOilBarrel(pr);
              }
              w.projectiles.splice(i, 1);
              continue;
            }
          } else {
            const projSlow =
              pr.fromEnemy &&
              w.hazards.some(
                (hz) => hz.kind === 'chronoField' && Math.hypot(pr.x - hz.x, pr.y - hz.y) <= hz.radius + pr.radius
              )
                ? 0.4
                : 1;
            pr.x += pr.vx * dt * projSlow;
            pr.y += pr.vy * dt * projSlow;
            if (pr.bouncesLeft && pr.bouncesLeft > 0) {
              if (pr.x < -WORLD_CLAMP || pr.x > WORLD_CLAMP) {
                pr.vx *= -1;
                pr.bouncesLeft -= 1;
              }
              if (pr.y < -WORLD_CLAMP || pr.y > WORLD_CLAMP) {
                pr.vy *= -1;
                pr.bouncesLeft -= 1;
              }
            }
          }

          // Giant Snowball grows up to 1.8x size over rolled distance!
          if (pr.kind === 'snowball' && pr.origRadius) {
            pr.snowballDist = (pr.snowballDist ?? 0) + Math.hypot(pr.vx, pr.vy) * dt;
            const grow = Math.min(0.8, (pr.snowballDist / 380) * 0.8);
            pr.radius = pr.origRadius * (1 + grow);
          }

          if (pr.fromEnemy) {
            const pHitR =
              p.slimeId === 'majin' && (p.absorptionStacks ?? 0) >= 600 ? 14 * 1.35 : 14;
            if (Math.hypot(pr.x - p.x, pr.y - p.y) <= pr.radius + pHitR) {
              hurtPlayer(pr.damage, pr);
              if (pr.kind === 'sporeOrb' || pr.kind === 'iceArrow') {
                playerDebuffRef.current.slowTimer = Math.max(playerDebuffRef.current.slowTimer, 1.2);
              } else if (pr.kind === 'moltenSlag') {
                enemyZonesRef.current.push({
                  id: nextIdRef.current++,
                  kind: 'lava',
                  x: pr.x,
                  y: pr.y,
                  radius: 45,
                  damage: Math.max(6, Math.round(pr.damage * 0.35)),
                  life: 1.2,
                  maxLife: 1.2,
                  tickTimer: 0.3,
                  color: '#f97316',
                });
                spawnParticles(pr.x, pr.y, '#fb923c', 10, 120, 4);
              }
              w.projectiles.splice(i, 1);
            }
            continue;
          }

          let consumed = false;
          for (const e of w.enemies) {
            if (e.hp <= 0 || pr.hitIds.includes(e.id)) continue;
            if (Math.hypot(pr.x - e.x, pr.y - e.y) <= pr.radius + e.radius) {
              // Boss 2 Runic Stone Shield reflects player projectiles back at the player!
              if (e.shieldTimer && e.shieldTimer > 0 && !pr.reflected) {
                pr.fromEnemy = true;
                pr.reflected = true;
                const ang = Math.atan2(p.y - pr.y, p.x - pr.x);
                const spd = Math.hypot(pr.vx, pr.vy) || 300;
                pr.vx = Math.cos(ang) * spd * 0.9;
                pr.vy = Math.sin(ang) * spd * 0.9;
                pr.damage = Math.max(8, Math.round(e.damage * 0.75));
                pr.life = 1.8;
                pr.hitIds = [];
                spawnParticles(pr.x, pr.y, '#22d3ee', 6, 130, 3);
                soundEngine.playMirror();
                break;
              }

              pr.hitIds.push(e.id);

              if (pr.kind === 'flask' && pr.element) {
                shatterFlask(pr);
                consumed = true;
                break;
              }

              if (pr.kind === 'oilBarrel') {
                explodeOilBarrel(pr);
                consumed = true;
                break;
              }

              if (pr.kind === 'boulder' && pr.splitsLeft && pr.splitsLeft > 0) {
                damageEnemy(e, pr.damage, { isCommon: true });
                const pebbles = pr.splitsLeft;
                for (let pk = 0; pk < pebbles; pk++) {
                  const pa = (pk * Math.PI * 2) / pebbles + Math.random() * 0.4;
                  w.projectiles.push({
                    id: nextIdRef.current++,
                    kind: 'pebble',
                    fromEnemy: false,
                    x: pr.x,
                    y: pr.y,
                    vx: Math.cos(pa) * 340,
                    vy: Math.sin(pa) * 340,
                    radius: 6,
                    damage: Math.max(4, Math.round(pr.damage * 0.45)),
                    pierce: 1,
                    hitIds: [e.id],
                    life: 0.55,
                    maxLife: 0.55,
                    color: '#d6d3d1',
                  });
                }
                spawnParticles(pr.x, pr.y, '#a8a29e', 8, 150, 4);
                consumed = true;
                break;
              }

              if (pr.kind === 'snowball') {
                const growRatio = pr.origRadius ? Math.min(1, (pr.radius / pr.origRadius - 1) / 0.8) : 0;
                const scaledDmg = Math.round(pr.damage * (1 + growRatio * 1.2)); // up to 2.2x DMG!
                damageEnemy(e, scaledDmg, { isCommon: true });
                e.slowTimer = Math.max(e.slowTimer, 1.0);
                continue;
              }

              if (pr.kind === 'icicle') {
                damageEnemy(e, pr.damage, { isCommon: true });
                e.slowTimer = Math.max(e.slowTimer, 1.8);
                pr.pierce--;
                if (pr.pierce <= 0) {
                  consumed = true;
                  break;
                }
                continue;
              }

              if (pr.kind === 'wasp') {
                damageEnemy(e, pr.damage, { isCommon: true });
                // Retarget next enemy after brief bite cooldown (clear hitIds when only one enemy)
                if (pr.hitIds.length > 4) pr.hitIds = [e.id];
                const nextT = w.enemies.find((o) => o.hp > 0 && o.id !== e.id);
                if (nextT) pr.targetId = nextT.id;
                continue;
              }

              if (pr.kind === 'boomerangSickle') {
                const dmg = pr.returning ? pr.returnDamage ?? pr.damage : pr.damage;
                damageEnemy(e, dmg, { isCommon: true });
                if (pr.returning && pr.pullOnReturn) {
                  const dx = p.x - e.x;
                  const dy = p.y - e.y;
                  const d = Math.hypot(dx, dy) || 1;
                  e.x += (dx / d) * 14;
                  e.y += (dy / d) * 14;
                }
                continue;
              }

              if (pr.kind === 'ricochetOrb') {
                const bounces = pr.bouncesLeft ?? 0;
                const isFinal = bounces <= 0;
                const critMult = isFinal ? pr.bounceCritMult ?? 1 : 1;
                // Electric sparks on every bounce!
                spawnParticles(pr.x, pr.y, '#fef08a', 6, 150, 3);
                spawnParticles(pr.x, pr.y, '#38bdf8', 4, 130, 3);
                if (isFinal && pr.finalBurstRadius && pr.finalBurstRadius > 0) {
                  soundEngine.playExplosion();
                  w.hazards.push({
                    id: nextIdRef.current++,
                    kind: 'shockwave',
                    x: pr.x,
                    y: pr.y,
                    radius: 12,
                    maxRadius: pr.finalBurstRadius,
                    damage: Math.round(pr.damage * critMult),
                    life: 0.25,
                    maxLife: 0.25,
                    tickTimer: 0,
                    slow: 0,
                    color: '#fbbf24',
                    hitIds: [],
                  });
                  consumed = true;
                  break;
                }
                damageEnemy(e, pr.damage, {
                  isCommon: true,
                  forceCrit: isFinal && critMult > 1,
                  critMult,
                });
                if (bounces > 0) {
                  pr.bouncesLeft = bounces - 1;
                  const nextTarget = w.enemies
                    .filter((o) => o.id !== e.id && o.hp > 0 && !pr.hitIds.includes(o.id))
                    .map((o) => ({ o, d: Math.hypot(o.x - pr.x, o.y - pr.y) }))
                    .filter((it) => it.d <= 280)
                    .sort((a, b) => a.d - b.d)[0];
                  if (nextTarget) {
                    const na = Math.atan2(nextTarget.o.y - pr.y, nextTarget.o.x - pr.x);
                    pr.vx = Math.cos(na) * 465;
                    pr.vy = Math.sin(na) * 465;
                    pr.life = Math.max(pr.life, 0.9);
                    break;
                  }
                }
                consumed = true;
                break;
              }

              if (pr.aoeRadius) {
                soundEngine.playExplosion();
                spawnParticles(pr.x, pr.y, pr.color, 10, 150, 4);
                for (const other of w.enemies) {
                  if (Math.hypot(other.x - pr.x, other.y - pr.y) <= pr.aoeRadius + other.radius) {
                    damageEnemy(other, pr.damage);
                  }
                }
              } else {
                damageEnemy(e, pr.damage, { forceCrit: pr.crit });
                if (pr.kind === 'bloodBat' && p.slimeId === 'vampire') {
                  const maxPerSec = p.maxHp * 0.05;
                  const room = Math.max(0, maxPerSec - w.vampireHealBucket);
                  const rawHeal = Math.max(1, Math.round(pr.damage * 0.06));
                  const actualHeal = Math.min(rawHeal, room);
                  if (actualHeal > 0) {
                    w.vampireHealBucket += actualHeal;
                    p.hp = Math.min(p.maxHp, p.hp + actualHeal);
                    p.vampireLifesteal = (p.vampireLifesteal ?? 0) + actualHeal;
                    checkEvolution(p);
                  }
                } else if (pr.kind === 'ballLightning' && p.slimeId === 'thunder') {
                  p.thunderShocks = (p.thunderShocks ?? 0) + 1;
                  checkEvolution(p);
                }
              }

              pr.pierce--;
              if (pr.pierce <= 0) {
                consumed = true;
                break;
              }
            }
          }
          if (consumed) {
            projTrailsRef.current.delete(pr.id);
            w.projectiles.splice(i, 1);
          }
        }

        // Hazards
        for (let i = w.hazards.length - 1; i >= 0; i--) {
          const hz = w.hazards[i];
          hz.life -= dt;

          if (hz.kind === 'vortex') {
            // Pull enemies & emit inward debris specks!
            if (Math.random() < 0.35) {
              const ang = Math.random() * Math.PI * 2;
              const dist = hz.radius * (0.7 + Math.random() * 0.35);
              w.particles.push({
                x: hz.x + Math.cos(ang) * dist,
                y: hz.y + Math.sin(ang) * dist,
                vx: -Math.cos(ang) * 140,
                vy: -Math.sin(ang) * 140,
                size: 4,
                color: Math.random() < 0.5 ? '#c084fc' : '#38bdf8',
                life: 0.35,
                maxLife: 0.35,
              });
            }
            for (const e of w.enemies) {
              const dx = hz.x - e.x;
              const dy = hz.y - e.y;
              const d = Math.hypot(dx, dy) || 1;
              if (d <= hz.radius + e.radius) {
                e.x += (dx / d) * 105 * dt;
                e.y += (dy / d) * 105 * dt;
              }
            }
            if (hz.life <= 0) {
              soundEngine.playExplosion();
              spawnParticles(hz.x, hz.y, '#c084fc', 12, 185, 5);
              spawnParticles(hz.x, hz.y, '#38bdf8', 12, 160, 4);
              for (const e of w.enemies) {
                if (Math.hypot(e.x - hz.x, e.y - hz.y) <= hz.radius + e.radius) {
                  damageEnemy(e, hz.damage, { isCommon: true });
                  if (hz.stun && hz.stun > 0) e.stunTimer = Math.max(e.stunTimer, hz.stun);
                }
              }
              w.hazards.push({
                id: nextIdRef.current++,
                kind: 'shockwave',
                x: hz.x,
                y: hz.y,
                radius: 16,
                maxRadius: hz.radius,
                damage: 0,
                life: 0.24,
                maxLife: 0.24,
                tickTimer: 0,
                slow: 0,
                color: '#c084fc',
                hitIds: [],
              });
              w.hazards.splice(i, 1);
            }
            continue;
          }

          if (hz.kind === 'jellyMine') {
            const triggered = w.enemies.some((e) => e.hp > 0 && Math.hypot(e.x - hz.x, e.y - hz.y) <= 22 + e.radius);
            if (triggered || hz.life <= 0) {
              triggerMineDetonation(hz);
              w.hazards.splice(i, 1);
            }
            continue;
          }

          if (hz.life <= 0) {
            w.hazards.splice(i, 1);
            continue;
          }

          if (hz.kind === 'shockwave' || hz.kind === 'rockBlast' || hz.kind === 'cleave') {
            if (hz.kind !== 'cleave') hz.radius = hz.maxRadius * (1 - hz.life / hz.maxLife);
            if (hz.damage > 0) {
              hz.hitIds = hz.hitIds ?? [];
              for (const e of w.enemies) {
                if (e.hp <= 0 || hz.hitIds.includes(e.id)) continue;
                if (Math.hypot(e.x - hz.x, e.y - hz.y) <= hz.radius + e.radius) {
                  hz.hitIds.push(e.id);
                  damageEnemy(e, hz.damage, { isCommon: hz.kind === 'shockwave' });
                }
              }
            }
            continue;
          }

          if ((hz.kind === 'poison' || hz.kind === 'fire' || hz.kind === 'frost') && !hz.exploded) {
            for (const other of w.hazards) {
              if (other.id === hz.id || other.exploded) continue;
              if (
                (other.kind === 'poison' || other.kind === 'fire' || other.kind === 'frost') &&
                other.kind !== hz.kind
              ) {
                if (Math.hypot(other.x - hz.x, other.y - hz.y) <= hz.radius + other.radius) {
                  hz.exploded = true;
                  other.exploded = true;
                  hz.life = 0;
                  other.life = 0;
                  const mx = (hz.x + other.x) / 2;
                  const my = (hz.y + other.y) / 2;
                  p.chainExplosions++;
                  soundEngine.playExplosion();
                  spawnParticles(mx, my, '#fbbf24', 18, 220, 6);
                  addFloatingText(mx, my - 20, '원소 연쇄 폭발!', '#fbbf24', 1.15);
                  w.hazards.push({
                    id: nextIdRef.current++,
                    kind: 'shockwave',
                    x: mx,
                    y: my,
                    radius: 16,
                    maxRadius: p.evoStage >= 2 ? 105 : 85,
                    damage: p.evoStage >= 2 ? 60 : 45,
                    life: 0.3,
                    maxLife: 0.3,
                    tickTimer: 0,
                    slow: 0,
                    color: '#fb923c',
                    hitIds: [],
                  });
                  checkEvolution(p);
                  break;
                }
              }
            }
          }

          if (hz.kind === 'lightningRod') {
            hz.tickTimer -= dt;
            if (hz.tickTimer <= 0) {
              hz.tickTimer = 0.4;
              const peers = w.hazards.filter((o) => o.kind === 'lightningRod' && o.groupId === hz.groupId && o.id > hz.id);
              for (const peer of peers) {
                for (const e of w.enemies) {
                  if (e.hp <= 0) continue;
                  if (distPointToSegment(e.x, e.y, hz.x, hz.y, peer.x, peer.y) <= 18 + e.radius) {
                    damageEnemy(e, hz.damage, { isCommon: true });
                    spawnParticles(e.x, e.y, '#38bdf8', 3, 100, 3);
                  }
                }
              }
            }
            continue;
          }

          if (hz.kind === 'healingRingPulse' || hz.kind === 'gravityHammerSlam' || hz.kind === 'majinPunch') {
            if (hz.kind === 'healingRingPulse') {
              hz.radius = hz.maxRadius * (1 - hz.life / hz.maxLife);
            }
            continue;
          }

          if (hz.kind === 'chronoField') {
            hz.tickTimer -= dt;
            if (hz.tickTimer <= 0) {
              hz.tickTimer = 0.5;
              for (const e of w.enemies) {
                if (e.hp > 0 && Math.hypot(e.x - hz.x, e.y - hz.y) <= hz.radius + e.radius) {
                  damageEnemy(e, hz.damage);
                }
              }
            }
            continue;
          }

          if (hz.kind === 'thornVines') {
            hz.hitIds = hz.hitIds ?? [];
            for (const e of w.enemies) {
              if (e.hp <= 0 || hz.hitIds.includes(e.id)) continue;
              if (Math.hypot(e.x - hz.x, e.y - hz.y) <= hz.radius + e.radius) {
                hz.hitIds.push(e.id);
                e.rootTimer = Math.max(e.rootTimer ?? 0, hz.rootSec ?? 1.0);
              }
            }
            hz.tickTimer -= dt;
            if (hz.tickTimer <= 0) {
              hz.tickTimer = 0.5;
              for (const e of w.enemies) {
                if (e.hp > 0 && Math.hypot(e.x - hz.x, e.y - hz.y) <= hz.radius + e.radius) {
                  damageEnemy(e, hz.damage, { isCommon: true });
                }
              }
            }
            continue;
          }

          if (hz.kind === 'acidCloud') {
            hz.tickTimer -= dt;
            if (hz.tickTimer <= 0) {
              hz.tickTimer = 0.4;
              spawnParticles(hz.x + (Math.random() - 0.5) * hz.radius * 0.9, hz.y + 6, '#a3e635', 2, 70, 3);
              for (const e of w.enemies) {
                if (e.hp > 0 && Math.hypot(e.x - hz.x, e.y - hz.y) <= hz.radius + e.radius) {
                  damageEnemy(e, hz.damage, { isCommon: true });
                  e.slowTimer = Math.max(e.slowTimer, 0.5);
                }
              }
            }
            continue;
          }

          hz.tickTimer -= dt;
          if (hz.tickTimer <= 0) {
            hz.tickTimer = 0.5;
            for (const e of w.enemies) {
              if (Math.hypot(e.x - hz.x, e.y - hz.y) <= hz.radius + e.radius) {
                damageEnemy(e, hz.damage, { isCommon: hz.kind === 'burningJelly' });
                if (hz.slow > 0) e.slowTimer = Math.max(e.slowTimer, 0.7);
              }
            }
          }
        }

        // Pickups
        for (let i = w.pickups.length - 1; i >= 0; i--) {
          const pk = w.pickups[i];
          if (!pk.isMagnetized) {
            pk.life -= dt;
          }
          pk.bobPhase += dt;
          if (pk.life <= 0) {
            w.pickups.splice(i, 1);
            continue;
          }
          const dx = p.x - pk.x;
          const dy = p.y - pk.y;
          const d = Math.hypot(dx, dy) || 1;
          if (pk.isMagnetized && !p.isGhost) {
            const step = Math.min(d, 950 * dt);
            pk.x += (dx / d) * step;
            pk.y += (dy / d) * step;
          } else if (d <= mods.pickupRadius && !p.isGhost) {
            pk.x += (dx / d) * 360 * dt;
            pk.y += (dy / d) * 360 * dt;
          }
          if (d <= (pk.isMagnetized ? 28 : 22) && !p.isGhost) {
            if (pk.kind === 'xp') {
              p.xp += Math.round(pk.value * mods.xpMult);
              soundEngine.playXp();
              if (p.xp >= p.xpToNext) {
                p.xp -= p.xpToNext;
                p.level += 1;
                p.xpToNext = Math.round(50 + p.level * 28 + Math.pow(p.level, 1.35) * 8);
                openLevelUpModal(p);
              }
            } else if (pk.kind === 'gold' || pk.kind === 'bigGold') {
              if (w.time < 360) {
                const gained = Math.round(pk.value * mods.goldMult);
                p.runGold += gained;
                soundEngine.playCoin();
                addFloatingText(p.x, p.y - 22, `+${gained}G`, '#fbbf24', 0.9);
                if (p.slimeId === 'goblin') checkEvolution(p);
              }
            } else if (pk.kind === 'heal') {
              const healAmt = p.slimeId === 'vampire' ? Math.max(1, Math.round(pk.value * 0.3)) : pk.value;
              p.hp = Math.min(p.maxHp, p.hp + healAmt);
              addFloatingText(p.x, p.y - 22, `+${healAmt} HP`, '#4ade80', 1.0);
              soundEngine.playCoin();
            }
            w.pickups.splice(i, 1);
          }
        }

        for (let i = w.texts.length - 1; i >= 0; i--) {
          const ft = w.texts[i];
          ft.life -= dt;
          ft.y += ft.vy * dt;
          ft.vy *= 0.94;
          if (ft.life <= 0) w.texts.splice(i, 1);
        }
        for (let i = w.particles.length - 1; i >= 0; i--) {
          const pt = w.particles[i];
          pt.life -= dt;
          pt.x += pt.vx * dt;
          pt.y += pt.vy * dt;
          if (pt.life <= 0) w.particles.splice(i, 1);
        }

        if (mode !== 'solo') {
          w.snapshotTimer -= dt;
          if (w.snapshotTimer <= 0) {
            w.snapshotTimer = 0.066;
            const statusSnap = coopPeer.getStatus();
            const myMember = coopPeer.getMemberById(p.id);
            const localRemote: RemotePlayerState = {
              id: p.id,
              slimeId: p.slimeId,
              nickname: myMember?.nickname ?? statusSnap.myNickname ?? (mode === 'host' ? '방장' : '동료'),
              color: myMember?.color ?? (mode === 'host' ? '#facc15' : '#38bdf8'),
              x: Math.round(p.x),
              y: Math.round(p.y),
              facingX: p.facingX,
              facingY: p.facingY,
              hp: Math.round(p.hp),
              maxHp: p.maxHp,
              level: p.level,
              evoStage: p.evoStage,
              isGhost: p.isGhost,
              reviveProgress: p.reviveProgress,
              wobblePhase: p.wobblePhase,
              barrierTimer: p.barrierTimer,
              diceValue: p.diceValue,
              rockArmor: p.rockArmor,
              mirrorWards: p.mirrorWards,
            };
            if (mode === 'host') {
              const allPlayers: RemotePlayerState[] = [
                localRemote,
                ...Array.from(w.remotePlayers.values()),
              ];
              coopPeer.send({
                type: 'world_snap',
                time: w.time,
                bossSummoned: w.bossSummoned,
                wraithSwarm: w.wraithSwarm,
                altarX: w.altar.x,
                altarY: w.altar.y,
                altarCharge: w.altar.charge,
                chests: w.chests,
                chestsOpened: w.chestsOpened,
                magnets: w.magnets,
                enemies: w.enemies.slice(0, 75).map((e) => ({
                  id: e.id,
                  t: e.type,
                  x: Math.round(e.x),
                  y: Math.round(e.y),
                  hp: Math.round(e.hp),
                  mhp: e.maxHp,
                  r: e.radius,
                  b: e.isBoss ? 1 : 0,
                  s: e.isSpirit ? 1 : 0,
                  m: e.marked ? 1 : 0,
                  hf: e.hitFlash > 0 ? 1 : 0,
                  st: e.stunTimer > 0 ? 1 : 0,
                })),
                projs: [],
                hostPlayer: localRemote,
                players: allPlayers,
              });
            } else coopPeer.send({ type: 'guest_state', player: localRemote });
          }
        }
      }
    };

    const drawFrame = (dt: number) => {
      const w = worldRef.current;
      const canvas = canvasRef.current;
      if (!w || !canvas) return;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      ctx.imageSmoothingEnabled = false;
      const p = w.player;

      // ===== RENDER 16-BIT PIXEL ARENA =====
      const cw = canvas.width;
      const ch = canvas.height;
      const activeShake = screenShakeEnabledRef.current ? w.screenShake : 0;
      const shakeX = activeShake > 0 ? Math.round((Math.random() - 0.5) * activeShake) : 0;
      const shakeY = activeShake > 0 ? Math.round((Math.random() - 0.5) * activeShake) : 0;
      const camX = Math.round(p.x - cw / 2 + shakeX);
      const camY = Math.round(p.y - ch / 2 + shakeY);

      drawTiledArena(ctx, stage, camX, camY, cw, ch);

      ctx.save();
      ctx.translate(-camX, -camY);

      // Lush 16-bit layered forest / stone arena perimeter (viewport-culled for 4500x4500)
      drawWorldBorder(ctx, WORLD_HALF, stageId, camX, camY, cw, ch);

      // Fading pixel slime trail anchored flush to the ground
      for (const tr of w.slimeTrail) {
        const a = Math.max(0, tr.life / tr.maxLife) * 0.34;
        ctx.save();
        ctx.globalAlpha = a;
        ctx.fillStyle = slimeDef.bodyLight;
        ctx.beginPath();
        ctx.ellipse(Math.round(tr.x), Math.round(tr.y), tr.radius * 1.15, tr.radius * 0.52, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      // Ancient Boss Summon Altar landmark
      drawBossAltar(ctx, w.altar.x, w.altar.y, w.time, w.bossSummoned, w.altar.charge);

      // 10 Cursed Treasure Chests
      for (const chest of w.chests) {
        drawTreasureChest(ctx, chest.x, chest.y, chest.opened, w.time, chest.id);
      }

      // 2 Map-Wide Golden Magnet Items
      for (const mag of w.magnets) {
        if (!mag.collected) {
          drawPixelMagnet(ctx, mag.x, mag.y, w.time, mag.id);
        }
      }

      // Hazards with high-craft pixel VFX
      for (const hz of w.hazards) {
        ctx.save();
        if (hz.kind === 'vortex') {
          // Spinning multi-ring violet/blue vortex ribbons!
          ctx.globalAlpha = 0.25;
          ctx.fillStyle = '#4c1d95';
          ctx.beginPath();
          ctx.arc(hz.x, hz.y, hz.radius, 0, Math.PI * 2);
          ctx.fill();
          ctx.globalAlpha = 0.9;
          const rot = w.time * 10;
          ctx.strokeStyle = '#c084fc';
          ctx.lineWidth = 4;
          ctx.beginPath();
          ctx.arc(hz.x, hz.y, hz.radius * (0.3 + (hz.life / hz.maxLife) * 0.65), rot, rot + Math.PI * 1.35);
          ctx.stroke();
          ctx.strokeStyle = '#38bdf8';
          ctx.lineWidth = 3;
          ctx.beginPath();
          ctx.arc(hz.x, hz.y, hz.radius * 0.58, -rot * 1.3, -rot * 1.3 + Math.PI * 1.25);
          ctx.stroke();
          ctx.strokeStyle = '#e0f2fe';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.arc(hz.x, hz.y, hz.radius * 0.26, rot * 1.8, rot * 1.8 + Math.PI);
          ctx.stroke();
          // Orbiting arcane pixel sparkles around vortex rim
          for (let s = 0; s < 3; s++) {
            const ang = rot * 0.9 + (s * Math.PI * 2) / 3;
            const sr = hz.radius * 0.72;
            drawPixelSparkle(
              ctx,
              hz.x + Math.cos(ang) * sr,
              hz.y + Math.sin(ang) * sr,
              s === 0 ? 5 : 4,
              s % 2 === 0 ? '#c084fc' : '#38bdf8'
            );
          }
        } else if (hz.kind === 'jellyMine') {
          // Blinking fuse pixel bomb!
          const blink = hz.life < 0.8 && Math.floor(w.time * 16) % 2 === 0;
          const pulse = Math.sin(w.time * 12) * 1.5;
          ctx.fillStyle = '#181a24';
          ctx.fillRect(hz.x - 11 - pulse, hz.y - 11 - pulse, 22 + pulse * 2, 22 + pulse * 2);
          ctx.fillStyle = blink ? '#fef08a' : '#fb7185';
          ctx.fillRect(hz.x - 8, hz.y - 8, 16, 16);
          ctx.fillStyle = blink ? '#ef4444' : '#be123c';
          ctx.fillRect(hz.x - 8, hz.y + 3, 16, 5);
          // Fuse spark on top
          ctx.fillStyle = '#78350f';
          ctx.fillRect(hz.x - 1, hz.y - 15, 2, 5);
          ctx.fillStyle = Math.floor(w.time * 20) % 2 === 0 ? '#fde047' : '#fb923c';
          ctx.fillRect(hz.x - 3, hz.y - 19, 6, 5);
        } else if (hz.kind === 'chronoField') {
          ctx.globalAlpha = 0.22;
          ctx.fillStyle = '#14b8a6';
          ctx.beginPath();
          ctx.arc(hz.x, hz.y, hz.radius, 0, Math.PI * 2);
          ctx.fill();
          ctx.globalAlpha = 0.85;
          ctx.strokeStyle = '#fde047';
          ctx.lineWidth = 4;
          ctx.setLineDash([12, 8]);
          ctx.beginPath();
          ctx.arc(hz.x, hz.y, hz.radius, w.time * 1.5, w.time * 1.5 + Math.PI * 2);
          ctx.stroke();
          ctx.setLineDash([]);
          ctx.strokeStyle = '#5eead4';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.moveTo(hz.x, hz.y);
          ctx.lineTo(hz.x + Math.cos(w.time * 2.2) * hz.radius * 0.65, hz.y + Math.sin(w.time * 2.2) * hz.radius * 0.65);
          ctx.stroke();
        } else if (hz.kind === 'majinPunch') {
          const alpha = Math.max(0, Math.min(1, hz.life / Math.max(0.01, hz.maxLife)));
          const a = hz.angle ?? 0;
          const extend = Math.sin(alpha * Math.PI);
          const len = hz.maxRadius * Math.min(1, extend * 1.15);
          const x2 = hz.x + Math.cos(a) * len;
          const y2 = hz.y + Math.sin(a) * len;
          const fr = hz.width ?? 14;
          // Stage 3 translucent pink afterimage arm
          if (p.evoStage === 3) {
            ctx.save();
            ctx.globalAlpha = 0.38 * alpha;
            ctx.strokeStyle = '#fbcfe8';
            ctx.lineWidth = 14;
            ctx.beginPath();
            ctx.moveTo(hz.x, hz.y);
            ctx.lineTo(hz.x + Math.cos(a) * (len * 0.9), hz.y + Math.sin(a) * (len * 0.9));
            ctx.stroke();
            ctx.restore();
          }
          // Main elastic pink arm & dark magenta outline
          ctx.globalAlpha = Math.min(1, alpha * 1.4);
          ctx.strokeStyle = '#831843';
          ctx.lineWidth = 12;
          ctx.beginPath();
          ctx.moveTo(hz.x, hz.y);
          ctx.lineTo(x2, y2);
          ctx.stroke();
          ctx.strokeStyle = '#f472b6';
          ctx.lineWidth = 7;
          ctx.beginPath();
          ctx.moveTo(hz.x, hz.y);
          ctx.lineTo(x2, y2);
          ctx.stroke();
          // Oversized pink jelly fist
          ctx.fillStyle = '#831843';
          ctx.beginPath();
          ctx.arc(x2, y2, fr + 3, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = '#f472b6';
          ctx.beginPath();
          ctx.arc(x2, y2, fr, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = '#fbcfe8';
          ctx.beginPath();
          ctx.arc(x2 - 4, y2 - 4, Math.max(3, fr * 0.38), 0, Math.PI * 2);
          ctx.fill();
        } else if (hz.kind === 'shockwave' || hz.kind === 'rockBlast' || hz.kind === 'cleave' || hz.kind === 'healingRingPulse') {
          ctx.globalAlpha = Math.min(0.9, hz.life / Math.max(0.24, hz.maxLife));
          ctx.strokeStyle = hz.color;
          ctx.lineWidth = hz.kind === 'rockBlast' ? 10 : hz.kind === 'healingRingPulse' ? 8 : 6;
          ctx.beginPath();
          ctx.arc(hz.x, hz.y, hz.radius, 0, Math.PI * 2);
          ctx.stroke();
          if (hz.kind === 'healingRingPulse') {
            ctx.strokeStyle = '#ffffff';
            ctx.lineWidth = 3;
            ctx.stroke();
          }
        } else if (hz.kind === 'thornVines') {
          ctx.globalAlpha = 0.45;
          ctx.fillStyle = '#14532d';
          ctx.beginPath();
          ctx.arc(hz.x, hz.y, hz.radius, 0, Math.PI * 2);
          ctx.fill();
          ctx.globalAlpha = 0.9;
          ctx.strokeStyle = '#4ade80';
          ctx.lineWidth = 3;
          ctx.beginPath();
          ctx.arc(hz.x, hz.y, hz.radius, 0, Math.PI * 2);
          ctx.stroke();
          for (let ti = 0; ti < 6; ti++) {
            const ang = (ti * Math.PI) / 3;
            drawPixelSparkle(ctx, hz.x + Math.cos(ang) * hz.radius * 0.6, hz.y + Math.sin(ang) * hz.radius * 0.6, 4, '#22c55e', '#bbf7d0');
          }
        } else if (hz.kind === 'lightningRod') {
          // Draw glowing electric arc lines to peer rods in the same group
          const peers = w.hazards.filter((o) => o.kind === 'lightningRod' && o.groupId === hz.groupId && o.id > hz.id);
          for (const peer of peers) {
            ctx.strokeStyle = '#38bdf8';
            ctx.lineWidth = 4;
            ctx.beginPath();
            ctx.moveTo(hz.x, hz.y - 6);
            ctx.lineTo((hz.x + peer.x) / 2 + (Math.random() - 0.5) * 12, (hz.y + peer.y) / 2 - 6 + (Math.random() - 0.5) * 12);
            ctx.lineTo(peer.x, peer.y - 6);
            ctx.stroke();
            ctx.strokeStyle = '#ecfeff';
            ctx.lineWidth = 2;
            ctx.stroke();
          }
          // Iron/cyan rod sprite
          ctx.fillStyle = '#14161f';
          ctx.fillRect(hz.x - 5, hz.y - 20, 10, 26);
          ctx.fillStyle = '#64748b';
          ctx.fillRect(hz.x - 3, hz.y - 16, 6, 20);
          ctx.fillStyle = '#22d3ee';
          ctx.fillRect(hz.x - 4, hz.y - 22, 8, 6);
        } else if (hz.kind === 'gravityHammerSlam') {
          const prog = 1 - hz.life / hz.maxLife;
          ctx.globalAlpha = Math.max(0, 1 - prog);
          ctx.fillStyle = 'rgba(167, 139, 250, 0.32)';
          ctx.beginPath();
          ctx.arc(hz.x, hz.y, hz.radius, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = '#c4b5fd';
          ctx.lineWidth = 5;
          ctx.stroke();
          // Pixel jelly hammer descending impact
          const dropY = hz.y - 16 - Math.max(0, (0.25 - prog) * 140);
          ctx.fillStyle = '#14161f';
          ctx.fillRect(hz.x - 20, dropY - 12, 40, 24);
          ctx.fillStyle = '#a78bfa';
          ctx.fillRect(hz.x - 18, dropY - 10, 36, 20);
          ctx.fillStyle = '#e9d5ff';
          ctx.fillRect(hz.x - 14, dropY - 8, 12, 6);
        } else if (hz.kind === 'acidCloud') {
          const bob = Math.sin(w.time * 6 + hz.id) * 4;
          ctx.globalAlpha = 0.25;
          ctx.fillStyle = '#84cc16';
          ctx.beginPath();
          ctx.arc(hz.x, hz.y, hz.radius, 0, Math.PI * 2);
          ctx.fill();
          ctx.globalAlpha = 0.92;
          ctx.fillStyle = '#4d7c0f';
          ctx.beginPath();
          ctx.arc(hz.x - 12, hz.y - 28 + bob, 16, 0, Math.PI * 2);
          ctx.arc(hz.x + 12, hz.y - 28 + bob, 15, 0, Math.PI * 2);
          ctx.arc(hz.x, hz.y - 36 + bob, 18, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = '#a3e635';
          ctx.beginPath();
          ctx.arc(hz.x - 10, hz.y - 32 + bob, 11, 0, Math.PI * 2);
          ctx.arc(hz.x + 10, hz.y - 30 + bob, 10, 0, Math.PI * 2);
          ctx.fill();
        } else {
          ctx.globalAlpha = Math.min(0.6, hz.life / Math.max(0.25, hz.maxLife) + 0.15);
          ctx.fillStyle = hz.color;
          ctx.beginPath();
          ctx.arc(hz.x, hz.y, hz.radius, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }

      // Render active continuous Orbital Skills: flameRing & windCyclone!
      if (!p.isGhost) {
        const flameLv = p.activeSkills.flameRing ?? 0;
        if (flameLv > 0) {
          const st = getActiveSkillStats('flameRing', flameLv);
          const count = st.count ?? 2;
          const orbitR = flameLv >= 5 ? 90 + Math.sin(w.time * 2.2) * 25 : st.radius ?? 65;
          for (let k = 0; k < count; k++) {
            const ang = w.time * 3.1 + (k * Math.PI * 2) / count;
            const fx = Math.round(p.x + Math.cos(ang) * orbitR);
            const fy = Math.round(p.y + Math.sin(ang) * orbitR);
            ctx.save();
            ctx.fillStyle = '#14161f';
            ctx.beginPath();
            ctx.arc(fx, fy, 12, 0, Math.PI * 2);
            ctx.fill();
            ctx.fillStyle = '#ea580c';
            ctx.beginPath();
            ctx.arc(fx, fy, 10, 0, Math.PI * 2);
            ctx.fill();
            ctx.fillStyle = '#fde047';
            ctx.beginPath();
            ctx.arc(fx - 2, fy - 2, 6, 0, Math.PI * 2);
            ctx.fill();
            ctx.restore();
          }
        }
        const windLv = p.activeSkills.windCyclone ?? 0;
        if (windLv > 0) {
          const st = getActiveSkillStats('windCyclone', windLv);
          const count = st.count ?? 1;
          const orbitR = st.radius ?? 72;
          for (let k = 0; k < count; k++) {
            const ang = -w.time * 2.8 + (k * Math.PI * 2) / count;
            const wx = Math.round(p.x + Math.cos(ang) * orbitR);
            const wy = Math.round(p.y + Math.sin(ang) * orbitR);
            ctx.save();
            ctx.strokeStyle = '#14161f';
            ctx.lineWidth = 7;
            ctx.beginPath();
            ctx.arc(wx, wy, 14, w.time * 12, w.time * 12 + Math.PI * 1.4);
            ctx.stroke();
            ctx.strokeStyle = '#5eead4';
            ctx.lineWidth = 4;
            ctx.stroke();
            ctx.strokeStyle = '#ecfeff';
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.arc(wx, wy, 8, -w.time * 14, -w.time * 14 + Math.PI * 1.2);
            ctx.stroke();
            ctx.restore();
          }
        }
      }

      // Enemy Ground Zones (poison puffs, magma trails, singularity vortex)
      for (const z of enemyZonesRef.current) {
        const a = Math.min(1, z.life / Math.max(0.1, z.maxLife * 0.35));
        ctx.save();
        ctx.globalAlpha = a * (z.kind === 'singularity' ? 0.55 : 0.42);
        ctx.fillStyle = z.kind === 'poison' ? '#22c55e' : z.kind === 'lava' ? '#ea580c' : '#581c87';
        ctx.beginPath();
        ctx.arc(z.x, z.y, z.radius, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = z.color;
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(z.x, z.y, z.radius * (z.kind === 'singularity' ? 0.55 + Math.sin(w.time * 8) * 0.15 : 1), 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }

      // 0.6s Boss Red Ground Warning Zones (Dash Slash, Slam Circle, Pillar Drop, Solar Beam, etc.)
      for (const bh of bossHazardsRef.current) {
        const progress = Math.max(0, Math.min(1, 1 - bh.timer / bh.maxTimer));
        ctx.save();
        if ((bh.kind === 'dashLine' || bh.kind === 'vineSnare') && bh.x2 !== undefined && bh.y2 !== undefined) {
          ctx.strokeStyle = bh.kind === 'vineSnare' ? 'rgba(34, 197, 94, 0.35)' : 'rgba(239, 68, 68, 0.35)';
          ctx.lineWidth = bh.width;
          ctx.lineCap = 'butt';
          ctx.beginPath();
          ctx.moveTo(bh.x, bh.y);
          ctx.lineTo(bh.x2, bh.y2);
          ctx.stroke();

          ctx.strokeStyle = '#ef4444';
          ctx.lineWidth = 3;
          ctx.setLineDash([10, 6]);
          ctx.beginPath();
          ctx.moveTo(bh.x, bh.y);
          ctx.lineTo(bh.x2, bh.y2);
          ctx.stroke();
          ctx.setLineDash([]);

          ctx.strokeStyle = `rgba(254, 202, 202, ${0.4 + progress * 0.5})`;
          ctx.lineWidth = Math.max(4, bh.width * progress);
          ctx.beginPath();
          ctx.moveTo(bh.x, bh.y);
          ctx.lineTo(bh.x2, bh.y2);
          ctx.stroke();
        } else if (bh.kind === 'solarBeam' || bh.kind === 'riftSlash') {
          const x1 = bh.x - Math.cos(bh.angle) * bh.radius;
          const y1 = bh.y - Math.sin(bh.angle) * bh.radius;
          const x2 = bh.x + Math.cos(bh.angle) * bh.radius;
          const y2 = bh.y + Math.sin(bh.angle) * bh.radius;
          ctx.strokeStyle = bh.kind === 'riftSlash' ? `rgba(244, 63, 94, ${0.32 + progress * 0.45})` : `rgba(239, 68, 68, ${0.28 + progress * 0.45})`;
          ctx.lineWidth = bh.width * (0.4 + progress * 0.6);
          ctx.beginPath();
          ctx.moveTo(x1, y1);
          ctx.lineTo(x2, y2);
          ctx.stroke();
          ctx.strokeStyle = bh.kind === 'riftSlash' ? '#fda4af' : '#fef08a';
          ctx.lineWidth = 3;
          ctx.setLineDash([8, 6]);
          ctx.beginPath();
          ctx.moveTo(x1, y1);
          ctx.lineTo(x2, y2);
          ctx.stroke();
        } else if (bh.kind === 'boneHand') {
          ctx.fillStyle = `rgba(147, 51, 234, ${0.16 + progress * 0.3})`;
          ctx.beginPath();
          ctx.arc(bh.x, bh.y, bh.radius, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = '#a855f7';
          ctx.lineWidth = 3;
          ctx.beginPath();
          ctx.arc(bh.x, bh.y, bh.radius, 0, Math.PI * 2);
          ctx.stroke();
          ctx.strokeStyle = '#e9d5ff';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.arc(bh.x, bh.y, bh.radius * progress, 0, Math.PI * 2);
          ctx.stroke();
        } else if (bh.kind === 'lightSpear') {
          ctx.fillStyle = `rgba(250, 204, 21, ${0.15 + progress * 0.28})`;
          ctx.beginPath();
          ctx.arc(bh.x, bh.y, bh.radius, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = '#facc15';
          ctx.lineWidth = 3;
          ctx.beginPath();
          ctx.arc(bh.x, bh.y, bh.radius, 0, Math.PI * 2);
          ctx.stroke();
          ctx.strokeStyle = '#fef9c3';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.arc(bh.x, bh.y, bh.radius * progress, 0, Math.PI * 2);
          ctx.stroke();
        } else if (bh.kind === 'radiantNova' || bh.kind === 'frostRing') {
          ctx.strokeStyle = bh.kind === 'frostRing' ? `rgba(103, 232, 249, ${0.5 + progress * 0.4})` : `rgba(253, 224, 71, ${0.45 + progress * 0.45})`;
          ctx.lineWidth = 8;
          ctx.beginPath();
          ctx.arc(bh.x, bh.y, Math.max(12, bh.radius * progress), 0, Math.PI * 2);
          ctx.stroke();
          ctx.strokeStyle = '#ffffff';
          ctx.lineWidth = 3;
          ctx.beginPath();
          ctx.arc(bh.x, bh.y, Math.max(12, bh.radius * progress), 0, Math.PI * 2);
          ctx.stroke();
          ctx.strokeStyle = bh.kind === 'frostRing' ? 'rgba(56, 189, 248, 0.55)' : 'rgba(251, 191, 36, 0.55)';
          ctx.lineWidth = 3;
          ctx.setLineDash([8, 6]);
          ctx.beginPath();
          ctx.arc(bh.x, bh.y, bh.radius, 0, Math.PI * 2);
          ctx.stroke();
          ctx.setLineDash([]);
        } else if (bh.kind === 'iceSpike') {
          ctx.fillStyle = `rgba(56, 189, 248, ${0.18 + progress * 0.3})`;
          ctx.beginPath();
          ctx.arc(bh.x, bh.y, bh.radius, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = '#38bdf8';
          ctx.lineWidth = 3;
          ctx.beginPath();
          ctx.arc(bh.x, bh.y, bh.radius, 0, Math.PI * 2);
          ctx.stroke();
        } else {
          ctx.fillStyle = `rgba(239, 68, 68, ${0.14 + progress * 0.28})`;
          ctx.beginPath();
          ctx.arc(bh.x, bh.y, bh.radius, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = '#ef4444';
          ctx.lineWidth = 3;
          ctx.beginPath();
          ctx.arc(bh.x, bh.y, bh.radius, 0, Math.PI * 2);
          ctx.stroke();
          ctx.strokeStyle = '#fecaca';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.arc(bh.x, bh.y, bh.radius * progress, 0, Math.PI * 2);
          ctx.stroke();
        }
        ctx.restore();
      }

      // Linear Light Beams: Thin red target line telegraph -> blinding white-core / cyan-edged beam!
      for (const bm of lightBeamsRef.current) {
        ctx.save();
        const angles = bm.crossed ? [bm.angle, bm.angle + Math.PI / 2] : [bm.angle];
        for (const ang of angles) {
          const x1 = bm.x - (bm.crossed ? Math.cos(ang) * bm.length : 0);
          const y1 = bm.y - (bm.crossed ? Math.sin(ang) * bm.length : 0);
          const x2 = bm.x + Math.cos(ang) * bm.length;
          const y2 = bm.y + Math.sin(ang) * bm.length;
          if (!bm.fired) {
            ctx.strokeStyle = '#ef4444';
            ctx.lineWidth = 3;
            ctx.setLineDash([8, 6]);
            ctx.beginPath();
            ctx.moveTo(x1, y1);
            ctx.lineTo(x2, y2);
            ctx.stroke();
          } else {
            ctx.globalAlpha = Math.min(1, bm.fireTimer / 0.15);
            ctx.strokeStyle = '#06b6d4';
            ctx.lineWidth = bm.width + 6;
            ctx.beginPath();
            ctx.moveTo(x1, y1);
            ctx.lineTo(x2, y2);
            ctx.stroke();
            ctx.strokeStyle = '#67e8f9';
            ctx.lineWidth = bm.width;
            ctx.beginPath();
            ctx.moveTo(x1, y1);
            ctx.lineTo(x2, y2);
            ctx.stroke();
            ctx.strokeStyle = '#ffffff';
            ctx.lineWidth = Math.max(4, bm.width * 0.45);
            ctx.beginPath();
            ctx.moveTo(x1, y1);
            ctx.lineTo(x2, y2);
            ctx.stroke();
          }
        }
        ctx.restore();
      }

      // Pickups with soft glints & pixel sparkles
      for (const pk of w.pickups) {
        const bob = Math.sin(pk.bobPhase * 6) * 3;
        const px = Math.round(pk.x);
        const py = Math.round(pk.y + bob);
        if (pk.kind === 'xp') {
          ctx.save();
          ctx.globalAlpha = 0.24;
          ctx.fillStyle = '#38bdf8';
          ctx.beginPath();
          ctx.arc(px, py, 8, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
          ctx.fillStyle = '#181a24';
          ctx.fillRect(px - 5, py - 5, 10, 10);
          ctx.fillStyle = '#0ea5e9';
          ctx.fillRect(px - 3, py - 3, 6, 6);
          ctx.fillStyle = '#e0f2fe';
          ctx.fillRect(px - 2, py - 2, 3, 3);
          if (Math.sin(w.time * 6 + pk.id) > 0.72) {
            drawPixelSparkle(ctx, px + 3, py - 4, 3, '#7dd3fc');
          }
        } else if (pk.kind === 'gold' || pk.kind === 'bigGold') {
          const r = pk.kind === 'bigGold' ? 8 : 5;
          ctx.save();
          ctx.globalAlpha = pk.kind === 'bigGold' ? 0.28 : 0.18;
          ctx.fillStyle = '#fbbf24';
          ctx.beginPath();
          ctx.arc(px, py, r + 5, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
          ctx.fillStyle = '#181a24';
          ctx.fillRect(px - r - 1, py - r - 1, (r + 1) * 2, (r + 1) * 2);
          ctx.fillStyle = '#d97706';
          ctx.fillRect(px - r, py - r, r * 2, r * 2);
          ctx.fillStyle = '#fbbf24';
          ctx.fillRect(px - r + 2, py - r + 2, r * 2 - 4, r * 2 - 4);
          if (pk.kind === 'bigGold' || Math.sin(w.time * 7 + pk.id) > 0.65) {
            drawPixelSparkle(ctx, px - r + 1, py - r + 1, pk.kind === 'bigGold' ? 5 : 3, '#fde047');
          }
        } else {
          ctx.save();
          ctx.globalAlpha = 0.22;
          ctx.fillStyle = '#4ade80';
          ctx.beginPath();
          ctx.arc(px, py, 10, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
          ctx.fillStyle = '#181a24';
          ctx.fillRect(px - 7, py - 3, 14, 6);
          ctx.fillRect(px - 3, py - 7, 6, 14);
          ctx.fillStyle = '#22c55e';
          ctx.fillRect(px - 5, py - 2, 10, 4);
          ctx.fillRect(px - 2, py - 5, 4, 10);
          drawPixelSparkle(ctx, px + 5, py - 5, 3, '#bbf7d0');
        }
      }

      // Allied Wraiths
      for (const al of w.allies) {
        ctx.save();
        ctx.globalAlpha = 0.8;
        const sz = al.giant ? 14 : 9;
        ctx.fillStyle = '#181a24';
        ctx.fillRect(al.x - sz, al.y - sz, sz * 2, sz * 2);
        ctx.fillStyle = al.giant ? '#38bdf8' : '#22d3ee';
        ctx.fillRect(al.x - sz + 2, al.y - sz + 2, sz * 2 - 4, sz * 2 - 4);
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(al.x - 4, al.y - 3, 2, 2);
        ctx.fillRect(al.x + 2, al.y - 3, 2, 2);
        ctx.restore();
      }

      // Enemies with 2-4 frame walk legs, boss 0.5s telegraph & flickering ember flame seeds!
      for (const e of w.enemies) {
        drawPixelEnemy(
          ctx,
          e.type,
          e.x,
          e.y,
          e.radius,
          w.time,
          e.hitFlash > 0,
          e.marked,
          e.stunTimer > 0,
          e.animPhase,
          bossTelegraphsRef.current.get(e.id) ?? 0,
          Boolean(e.shieldTimer && e.shieldTimer > 0)
        );
        if (e.type === 'torchbearer') {
          // Purely visual warm orange flickering torch glow & rising embers
          const tx = e.x + 12;
          const ty = e.y - 11;
          const pulse = 0.22 + Math.sin(w.time * 18 + e.id) * 0.06;
          ctx.save();
          ctx.globalAlpha = pulse;
          ctx.fillStyle = '#fb923c';
          ctx.beginPath();
          ctx.arc(tx, ty, 15, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
          for (let sp = 0; sp < 2; sp++) {
            const ph = (w.time * 1.9 + e.id * 0.37 + sp * 0.5) % 1;
            ctx.save();
            ctx.globalAlpha = 1 - ph;
            ctx.fillStyle = sp === 0 ? '#fde047' : '#fb923c';
            ctx.fillRect(
              Math.round(tx + Math.sin(w.time * 10 + sp * 3 + e.id) * 3 - 1),
              Math.round(ty - ph * 16),
              2,
              2
            );
            ctx.restore();
          }
        }
        if (e.isSpirit) {
          // Purely visual ghostly cyan wisp sparkles orbiting fallen knights
          for (let sp = 0; sp < 2; sp++) {
            const ph = (w.time * 1.3 + e.id * 0.53 + sp * 0.5) % 1;
            const wx = e.x + Math.sin(w.time * 4 + sp * 3.1 + e.id) * (e.radius + 5);
            const wy = e.y + 8 - ph * (e.radius * 2 + 12);
            ctx.save();
            ctx.globalAlpha = (1 - ph) * 0.85;
            drawPixelSparkle(ctx, wx, wy, 3, '#38bdf8', '#e0f2fe');
            ctx.restore();
          }
        }
        if (e.emberSeed) {
          const flicker = Math.sin(w.time * 22 + e.id) * 2;
          ctx.fillStyle = '#181a24';
          ctx.fillRect(e.x - 6, e.y - e.radius - 19 + flicker, 12, 12);
          ctx.fillStyle = '#ea580c';
          ctx.fillRect(e.x - 4, e.y - e.radius - 17 + flicker, 8, 8);
          ctx.fillStyle = '#fde047';
          ctx.fillRect(e.x - 2, e.y - e.radius - 15 + flicker, 4, 5);
        }
        if (!e.isBoss && e.hp < e.maxHp) {
          const bw = e.radius * 2;
          const pct = Math.max(0, e.hp / e.maxHp);
          ctx.fillStyle = '#181a24';
          ctx.fillRect(e.x - bw / 2, e.y - e.radius - 10, bw, 5);
          ctx.fillStyle = '#ef4444';
          ctx.fillRect(e.x - bw / 2 + 1, e.y - e.radius - 9, (bw - 2) * pct, 3);
        }
      }

      if (w.remotePlayers.size > 0) {
        w.remotePlayers.forEach((rp) => {
          drawPixelSlime(ctx, {
            x: rp.x,
            y: rp.y,
            slimeId: rp.slimeId,
            evoStage: rp.evoStage,
            scale: 2,
            time: w.time,
            facingX: rp.facingX,
            isGhost: rp.isGhost,
            diceValue: rp.diceValue,
            rockArmor: rp.rockArmor,
            mirrorWards: rp.mirrorWards,
          });
          // Crisp floating teammate nickname tag
          ctx.save();
          ctx.font = 'bold 11px DungGeunMo, monospace';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'bottom';
          const tag = rp.nickname ?? '동료';
          ctx.fillStyle = '#11131a';
          ctx.fillText(tag, Math.round(rp.x) + 1, Math.round(rp.y) - 34);
          ctx.fillStyle = rp.isGhost ? '#fca5a5' : (rp.color ?? '#38bdf8');
          ctx.fillText(tag, Math.round(rp.x), Math.round(rp.y) - 35);
          ctx.restore();
          if (rp.isGhost) {
            ctx.save();
            ctx.strokeStyle = '#ef4444';
            ctx.lineWidth = 3;
            ctx.setLineDash([6, 6]);
            ctx.beginPath();
            ctx.arc(rp.x, rp.y, 70, 0, Math.PI * 2);
            ctx.stroke();
            ctx.restore();
          }
        });
      }

      // Majin Slime: pulling pink absorption energy orbs into body
      if (w.majinOrbs.length > 0) {
        for (let i = w.majinOrbs.length - 1; i >= 0; i--) {
          const orb = w.majinOrbs[i];
          orb.life -= 1 / 60;
          orb.x += (p.x - orb.x) * 0.16;
          orb.y += (p.y - orb.y) * 0.16;
          const d = Math.hypot(p.x - orb.x, p.y - orb.y);
          ctx.save();
          ctx.fillStyle = '#fbcfe8';
          ctx.fillRect(Math.round(orb.x) - 3, Math.round(orb.y) - 3, 6, 6);
          ctx.fillStyle = '#f472b6';
          ctx.fillRect(Math.round(orb.x) - 5, Math.round(orb.y) - 5, 10, 10);
          ctx.restore();
          if (orb.life <= 0 || d < 14) {
            w.majinOrbs.splice(i, 1);
          }
        }
      }

      // Ninja Stage 3: 2 translucent black shadow-clone mini-slimes trailing behind movement path!
      if (p.slimeId === 'ninja' && p.evoStage === 3 && !p.isGhost && w.slimeTrail.length >= 2) {
        const cloneIdxs = [Math.max(0, w.slimeTrail.length - 2), Math.max(0, w.slimeTrail.length - 4)];
        cloneIdxs.forEach((ci, idx) => {
          const tr = w.slimeTrail[ci];
          if (!tr) return;
          ctx.save();
          ctx.globalAlpha = 0.45;
          drawPixelSlime(ctx, {
            x: tr.x + (idx === 0 ? -12 : 12),
            y: tr.y,
            slimeId: 'ninja',
            evoStage: 1,
            scale: 1.2,
            time: w.time,
            facingX: p.facingX,
            isGhost: false,
          });
          ctx.restore();
        });
      }

      // Local Player Slime with bounce, lean, attack flash & Majin absorption scale growth!
      const majinVisualScale = (() => {
        if (p.slimeId !== 'majin') return 1;
        const st = p.absorptionStacks ?? 0;
        if (st >= 600) return 1.85;
        if (st >= 300) return 1.55;
        if (st >= 100) return 1.25;
        return 1 + Math.floor(st / 10) * 0.015;
      })();

      drawPixelSlime(ctx, {
        x: p.x,
        y: p.y,
        slimeId: p.slimeId,
        evoStage: p.evoStage,
        scale: 2 * majinVisualScale,
        time: w.time,
        facingX: p.facingX,
        moveX: lastMoveX,
        isMoving: isCurrentlyMoving,
        hitFlash: p.hitFlash > 0,
        attackFlash: w.attackFlashTimer > 0,
        isGhost: p.isGhost,
        diceValue: p.diceValue,
        rockArmor: p.rockArmor,
        mirrorWards: p.mirrorWards,
        mechaHeat: p.mechaHeat,
        overheated: p.mechaOverheated > 0,
      });

      // 0.4s Blue Repulsion Barrier (radius 120px)
      if (p.barrierTimer > 0) {
        const ratio = p.barrierTimer / 0.4;
        ctx.save();
        ctx.fillStyle = `rgba(56, 189, 248, ${0.18 * ratio})`;
        ctx.beginPath();
        ctx.arc(p.x, p.y, 120, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = `rgba(186, 230, 253, ${0.95 * ratio})`;
        ctx.lineWidth = 6;
        ctx.beginPath();
        ctx.arc(p.x, p.y, 120, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }

      // Projectiles + Soft Bloom Halos, Motion-Blur Afterimages & 4-Point Pixel Sparkles!
      for (const pr of w.projectiles) {
        const tr = projTrailsRef.current.get(pr.id);
        if (pr.kind === 'boomerangSickle') {
          if (tr) {
            tr.forEach((pt, idx) => {
              ctx.save();
              ctx.globalAlpha = ((idx + 1) / (tr.length + 1)) * 0.35;
              ctx.translate(Math.round(pt.x), Math.round(pt.y));
              ctx.rotate(pt.angle ?? 0);
              const s = pr.radius;
              ctx.fillStyle = pr.color;
              ctx.fillRect(-s, -s / 2, s * 2, s / 2);
              ctx.fillRect(-s, 0, s / 2, s / 2);
              ctx.restore();
            });
          }
          ctx.save();
          ctx.globalAlpha = 0.24;
          ctx.fillStyle = pr.color;
          ctx.beginPath();
          ctx.arc(pr.x, pr.y, pr.radius * 1.55, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
          ctx.save();
          ctx.translate(Math.round(pr.x), Math.round(pr.y));
          ctx.rotate(pr.spinAngle ?? 0);
          const s = pr.radius;
          ctx.fillStyle = '#181a24';
          ctx.fillRect(-s - 2, -s / 2 - 2, s * 2 + 4, s + 4);
          ctx.fillStyle = pr.color;
          ctx.fillRect(-s, -s / 2, s * 2, s / 2);
          ctx.fillRect(-s, 0, s / 2, s / 2);
          ctx.fillRect(s / 2, 0, s / 2, s / 2);
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(-s + 2, -s / 2 + 1, s * 1.4, 2);
          ctx.restore();
          if (Math.floor(w.time * 16 + pr.id) % 2 === 0) {
            drawPixelSparkle(ctx, pr.x, pr.y, 4, pr.color, '#ffffff');
          }
          continue;
        }
        if (pr.kind === 'ricochetOrb' && tr) {
          tr.forEach((pt, idx) => {
            ctx.save();
            ctx.globalAlpha = ((idx + 1) / (tr.length + 1)) * 0.5;
            ctx.fillStyle = idx % 2 === 0 ? '#fef08a' : '#38bdf8';
            ctx.beginPath();
            ctx.arc(pt.x, pt.y, 5, 0, Math.PI * 2);
            ctx.fill();
            ctx.fillRect(Math.round(pt.x - 3), Math.round(pt.y - 3), 6, 6);
            ctx.restore();
          });
        }
        const r = Math.round(pr.radius);
        const angle = Math.atan2(pr.vy, pr.vx);

        // 1. 젤리 슬라임: Glossy teardrop water-mana globule with trailing droplets
        if (pr.kind === 'manaBolt') {
          ctx.save();
          ctx.translate(Math.round(pr.x), Math.round(pr.y));
          ctx.rotate(angle);
          ctx.fillStyle = '#0284c7';
          ctx.fillRect(-r - 5, -2, 4, 4);
          ctx.fillRect(-r - 9, -1, 3, 2);
          ctx.fillStyle = '#14161f';
          ctx.beginPath();
          ctx.ellipse(0, 0, r + 3, r + 1, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = pr.color;
          ctx.beginPath();
          ctx.ellipse(0, 0, r + 1, r - 1, 0, 0, Math.PI * 2);
          ctx.fill();
          // Tapered tail point
          ctx.beginPath();
          ctx.moveTo(-r + 1, -r + 2);
          ctx.lineTo(-r - 7, 0);
          ctx.lineTo(-r + 1, r - 2);
          ctx.fill();
          ctx.fillStyle = '#e0f2fe';
          ctx.fillRect(1, -Math.max(2, Math.floor(r * 0.5)), 4, 2);
          ctx.restore();
          continue;
        }

        // 2. 고블린 슬라임: Spinning steel throwing dagger
        if (pr.kind === 'dagger') {
          ctx.save();
          ctx.translate(Math.round(pr.x), Math.round(pr.y));
          ctx.rotate(pr.spinAngle ?? angle);
          ctx.fillStyle = '#14161f';
          ctx.fillRect(-10, -4, 21, 8);
          ctx.fillStyle = '#78350f'; // hilt
          ctx.fillRect(-9, -2, 5, 4);
          ctx.fillStyle = '#fbbf24'; // crossguard
          ctx.fillRect(-4, -5, 3, 10);
          ctx.fillStyle = '#e2e8f0'; // steel blade
          ctx.fillRect(-1, -2, 11, 4);
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(1, -2, 8, 2);
          ctx.restore();
          continue;
        }

        // 3. 도박사 슬라임: Alternating spinning red/white playing card & mini 6-sided dice
        if (pr.kind === 'diceOrb') {
          ctx.save();
          ctx.translate(Math.round(pr.x), Math.round(pr.y));
          ctx.rotate(pr.spinAngle ?? angle);
          if (pr.id % 2 === 0) {
            // Ace playing card
            ctx.fillStyle = '#14161f';
            ctx.fillRect(-6, -8, 12, 16);
            ctx.fillStyle = '#f8fafc';
            ctx.fillRect(-5, -7, 10, 14);
            ctx.fillStyle = pr.crit ? '#fbbf24' : '#ef4444';
            ctx.fillRect(-2, -3, 4, 6);
            ctx.fillRect(-4, -5, 2, 2);
            ctx.fillRect(2, 3, 2, 2);
          } else {
            // Mini white die with pips
            ctx.fillStyle = '#14161f';
            ctx.fillRect(-7, -7, 14, 14);
            ctx.fillStyle = pr.crit ? '#fef08a' : '#f8fafc';
            ctx.fillRect(-6, -6, 12, 12);
            ctx.fillStyle = pr.crit ? '#dc2626' : '#0f172a';
            ctx.fillRect(-1, -1, 2, 2);
            ctx.fillRect(-4, -4, 2, 2);
            ctx.fillRect(2, 2, 2, 2);
          }
          ctx.restore();
          continue;
        }

        // 4. 연금술사 슬라임: Tumbling glass potion flask with ground shadow + parabolic arc
        if (pr.kind === 'flask') {
          const prog = Math.max(0, Math.min(1, 1 - pr.life / pr.maxLife));
          const peak = pr.arcHeight ?? 42;
          const arcY = -4 * peak * prog * (1 - prog);
          // Ground landing shadow
          ctx.save();
          ctx.fillStyle = 'rgba(10, 12, 20, 0.35)';
          ctx.fillRect(Math.round(pr.x - 6), Math.round(pr.y + 4), 12, 4);
          ctx.restore();
          ctx.save();
          ctx.translate(Math.round(pr.x), Math.round(pr.y + arcY));
          ctx.rotate(pr.spinAngle ?? 0);
          ctx.fillStyle = '#14161f';
          ctx.fillRect(-6, -7, 12, 14);
          ctx.fillRect(-3, -10, 6, 4);
          ctx.fillStyle = '#b45309'; // cork
          ctx.fillRect(-2, -9, 4, 3);
          ctx.fillStyle = '#cbd5e1'; // glass neck
          ctx.fillRect(-4, -5, 8, 3);
          ctx.fillStyle = pr.color; // glowing liquid
          ctx.fillRect(-5, -2, 10, 8);
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(-3, 0, 2, 4);
          ctx.restore();
          continue;
        }

        // 5. 골렘 슬라임: Jagged spinning granite stone shard
        if (pr.kind === 'stoneShard') {
          ctx.save();
          ctx.translate(Math.round(pr.x), Math.round(pr.y));
          ctx.rotate(pr.spinAngle ?? angle);
          ctx.fillStyle = '#14161f';
          ctx.fillRect(-8, -6, 16, 12);
          ctx.fillStyle = '#57534e';
          ctx.fillRect(-7, -5, 14, 10);
          ctx.fillStyle = '#a8a29e';
          ctx.fillRect(-5, -4, 9, 5);
          ctx.fillStyle = '#f59e0b';
          ctx.fillRect(2, -1, 4, 3);
          ctx.restore();
          continue;
        }

        // 6. 거울 슬라임: Sharp prismatic light beam streak
        if (pr.kind === 'mirrorLaser') {
          ctx.save();
          ctx.translate(Math.round(pr.x), Math.round(pr.y));
          ctx.rotate(angle);
          ctx.globalAlpha = 0.35;
          ctx.fillStyle = pr.color;
          ctx.fillRect(-18, -6, 32, 12);
          ctx.globalAlpha = 1;
          ctx.fillStyle = pr.color;
          ctx.fillRect(-14, -3, 28, 6);
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(-10, -1, 22, 2);
          drawPixelSparkle(ctx, 10, 0, 4, '#f472b6', '#ffffff');
          ctx.restore();
          continue;
        }

        // 7. 네크로 슬라임: Flickering cyan ghost-flame skull
        if (pr.kind === 'ghostSkull') {
          ctx.save();
          ctx.translate(Math.round(pr.x), Math.round(pr.y));
          const bob = Math.sin(w.time * 18 + pr.id) * 2;
          ctx.fillStyle = '#0284c7';
          ctx.globalAlpha = 0.45;
          ctx.fillRect(-Math.cos(angle) * 10 - 5, -Math.sin(angle) * 10 - 5 + bob, 10, 10);
          ctx.globalAlpha = 1;
          ctx.fillStyle = '#14161f';
          ctx.fillRect(-7, -7 + bob, 14, 13);
          ctx.fillStyle = '#e0f2fe';
          ctx.fillRect(-6, -6 + bob, 12, 9);
          ctx.fillRect(-4, 3 + bob, 8, 2);
          ctx.fillStyle = '#0f172a'; // hollow eyes
          ctx.fillRect(-4, -3 + bob, 3, 3);
          ctx.fillRect(1, -3 + bob, 3, 3);
          ctx.fillStyle = '#22d3ee'; // flame crest
          ctx.fillRect(-3, -10 + bob, 6, 4);
          ctx.restore();
          continue;
        }

        // 8. 메카 슬라임: Oriented glowing plasma bolt
        if (pr.kind === 'laser') {
          ctx.save();
          ctx.translate(Math.round(pr.x), Math.round(pr.y));
          ctx.rotate(angle);
          ctx.globalAlpha = 0.32;
          ctx.fillStyle = pr.color;
          ctx.fillRect(-16, -5, 28, 10);
          ctx.globalAlpha = 1;
          ctx.fillStyle = '#14161f';
          ctx.fillRect(-12, -3, 24, 6);
          ctx.fillStyle = pr.color;
          ctx.fillRect(-10, -2, 20, 4);
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(-4, -1, 13, 2);
          ctx.restore();
          continue;
        }

        // Enemy: Animated blazing pixel fireball (Torchbearer)
        if (pr.kind === 'fireball') {
          ctx.save();
          ctx.translate(Math.round(pr.x), Math.round(pr.y));
          ctx.rotate(angle);
          const flick = Math.floor(w.time * 22 + pr.id) % 2 === 0 ? 1 : -1;
          ctx.fillStyle = '#ea580c';
          ctx.fillRect(-14, -4 + flick, 9, 7);
          ctx.fillStyle = '#facc15';
          ctx.fillRect(-10, -2, 6, 4);
          ctx.fillStyle = '#14161f';
          ctx.beginPath();
          ctx.arc(0, 0, r + 2, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = '#f97316';
          ctx.beginPath();
          ctx.arc(0, 0, r, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = '#fef08a';
          ctx.beginPath();
          ctx.arc(2, 0, Math.max(3, r * 0.55), 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
          continue;
        }

        // Enemy: Feathered wooden/iron crossbow bolt
        if (pr.kind === 'crossbowBolt') {
          ctx.save();
          ctx.translate(Math.round(pr.x), Math.round(pr.y));
          ctx.rotate(angle);
          ctx.fillStyle = '#14161f';
          ctx.fillRect(-11, -3, 22, 6);
          ctx.fillStyle = '#e2e8f0'; // feather fletching
          ctx.fillRect(-10, -3, 4, 6);
          ctx.fillStyle = '#92400e'; // wooden shaft
          ctx.fillRect(-7, -1, 12, 2);
          ctx.fillStyle = '#cbd5e1'; // iron tip
          ctx.fillRect(5, -2, 5, 4);
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(9, -1, 2, 2);
          ctx.restore();
          continue;
        }

        // Enemy: Pulsing purple curse orb
        if (pr.kind === 'curseOrb') {
          const pulse = 1 + Math.sin(w.time * 14 + pr.id) * 0.16;
          ctx.save();
          ctx.translate(Math.round(pr.x), Math.round(pr.y));
          ctx.fillStyle = '#581c87';
          ctx.globalAlpha = 0.4;
          ctx.beginPath();
          ctx.arc(0, 0, r * 1.9 * pulse, 0, Math.PI * 2);
          ctx.fill();
          ctx.globalAlpha = 1;
          ctx.fillStyle = '#14161f';
          ctx.beginPath();
          ctx.arc(0, 0, r + 2, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = '#a855f7';
          ctx.beginPath();
          ctx.arc(0, 0, r, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = '#2e1065';
          ctx.beginPath();
          ctx.arc(0, 0, Math.max(2, r * 0.45), 0, Math.PI * 2);
          ctx.fill();
          drawPixelSparkle(ctx, Math.cos(w.time * 9 + pr.id) * (r + 3), Math.sin(w.time * 9 + pr.id) * (r + 3), 2, '#f0abfc');
          ctx.restore();
          continue;
        }

        // Enemy: Golden hollow light ring (Light Cleric)
        if (pr.kind === 'lightRing') {
          const pulse = 1 + Math.sin(w.time * 12 + pr.id) * 0.14;
          ctx.save();
          ctx.translate(Math.round(pr.x), Math.round(pr.y));
          ctx.strokeStyle = '#14161f';
          ctx.lineWidth = 7;
          ctx.beginPath();
          ctx.arc(0, 0, r * pulse, 0, Math.PI * 2);
          ctx.stroke();
          ctx.strokeStyle = '#fde047';
          ctx.lineWidth = 4;
          ctx.beginPath();
          ctx.arc(0, 0, r * pulse, 0, Math.PI * 2);
          ctx.stroke();
          ctx.restore();
          continue;
        }

        // Boss: Wide curved Crescent Sword Wave!
        if (pr.kind === 'crescentWave') {
          ctx.save();
          ctx.translate(Math.round(pr.x), Math.round(pr.y));
          ctx.rotate(pr.spinAngle ?? angle);
          ctx.strokeStyle = '#14161f';
          ctx.lineWidth = 14;
          ctx.beginPath();
          ctx.arc(-8, 0, r + 8, -0.95, 0.95);
          ctx.stroke();
          ctx.strokeStyle = pr.color;
          ctx.lineWidth = 9;
          ctx.beginPath();
          ctx.arc(-8, 0, r + 8, -0.92, 0.92);
          ctx.stroke();
          ctx.strokeStyle = '#ffffff';
          ctx.lineWidth = 4;
          ctx.beginPath();
          ctx.arc(-7, 0, r + 9, -0.78, 0.78);
          ctx.stroke();
          ctx.restore();
          continue;
        }

        // New Shop Skills & Boss Projectiles crisp pixel art (MUST run before fallback orb!)
        if (pr.kind === 'snowball') {
          ctx.save();
          ctx.translate(Math.round(pr.x), Math.round(pr.y));
          ctx.fillStyle = '#14161f';
          ctx.beginPath();
          ctx.arc(0, 0, r + 2, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = '#bae6fd';
          ctx.beginPath();
          ctx.arc(0, 0, r, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = '#f0f9ff';
          ctx.beginPath();
          ctx.arc(-r * 0.2, -r * 0.2, r * 0.72, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
          continue;
        }
        if (pr.kind === 'icicle' || pr.kind === 'javelin') {
          ctx.save();
          ctx.translate(Math.round(pr.x), Math.round(pr.y));
          ctx.rotate(angle);
          const len = pr.kind === 'javelin' ? 28 : 18;
          ctx.fillStyle = '#14161f';
          ctx.fillRect(-len / 2 - 1, -4, len + 2, 8);
          ctx.fillStyle = pr.kind === 'javelin' ? '#92400e' : '#06b6d4';
          ctx.fillRect(-len / 2, -2, len - 6, 4);
          ctx.fillStyle = pr.kind === 'javelin' ? '#e2e8f0' : '#cffafe';
          ctx.fillRect(len / 2 - 8, -3, 8, 6);
          ctx.restore();
          continue;
        }
        if (pr.kind === 'wasp') {
          ctx.save();
          ctx.translate(Math.round(pr.x), Math.round(pr.y));
          ctx.rotate(angle);
          const wing = Math.sin(w.time * 40 + pr.id) * 4;
          ctx.fillStyle = '#ecfeff';
          ctx.fillRect(-4, -8 + wing * 0.5, 6, 5);
          ctx.fillStyle = '#14161f';
          ctx.fillRect(-7, -4, 14, 8);
          ctx.fillStyle = '#a3e635';
          ctx.fillRect(-5, -2, 10, 4);
          ctx.fillStyle = '#14161f';
          ctx.fillRect(-1, -3, 2, 6);
          ctx.restore();
          continue;
        }
        if (pr.kind === 'oilBarrel') {
          const prog = pr.maxLife > 0 ? Math.max(0, Math.min(1, 1 - pr.life / pr.maxLife)) : 0;
          const arcY = pr.arcHeight ? Math.sin(prog * Math.PI) * pr.arcHeight : 0;
          ctx.save();
          ctx.fillStyle = 'rgba(15, 23, 42, 0.35)';
          ctx.beginPath();
          ctx.ellipse(Math.round(pr.x), Math.round(pr.y + 4), 10, 5, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.translate(Math.round(pr.x), Math.round(pr.y - arcY));
          ctx.rotate(pr.spinAngle ?? 0);
          ctx.fillStyle = '#14161f';
          ctx.fillRect(-9, -11, 18, 22);
          ctx.fillStyle = '#b45309';
          ctx.fillRect(-7, -9, 14, 18);
          ctx.fillStyle = '#1e293b';
          ctx.fillRect(-7, -4, 14, 3);
          ctx.fillRect(-7, 4, 14, 3);
          ctx.fillStyle = '#facc15';
          ctx.fillRect(-2, -1, 4, 4);
          ctx.restore();
          continue;
        }
        if (pr.kind === 'boulder' || pr.kind === 'pebble') {
          ctx.save();
          ctx.translate(Math.round(pr.x), Math.round(pr.y));
          ctx.rotate(pr.spinAngle ?? 0);
          ctx.fillStyle = '#14161f';
          ctx.beginPath();
          ctx.arc(0, 0, r + 2, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = '#78716c';
          ctx.beginPath();
          ctx.arc(0, 0, r, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = '#d6d3d1';
          ctx.fillRect(-r * 0.5, -r * 0.5, r * 0.6, r * 0.4);
          ctx.restore();
          continue;
        }
        if (pr.kind === 'cursedSkull') {
          ctx.save();
          ctx.translate(Math.round(pr.x), Math.round(pr.y));
          ctx.fillStyle = '#14161f';
          ctx.fillRect(-8, -8, 16, 15);
          ctx.fillStyle = '#f1f5f9';
          ctx.fillRect(-6, -6, 12, 10);
          ctx.fillRect(-4, 3, 8, 2);
          ctx.fillStyle = '#a855f7';
          ctx.fillRect(-4, -3, 3, 3);
          ctx.fillRect(1, -3, 3, 3);
          ctx.restore();
          continue;
        }
        if (pr.kind === 'sporeOrb' || pr.kind === 'moltenSlag' || pr.kind === 'magmaSpark') {
          ctx.save();
          ctx.translate(Math.round(pr.x), Math.round(pr.y));
          ctx.fillStyle = '#14161f';
          ctx.beginPath();
          ctx.arc(0, 0, r + 2, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = pr.kind === 'sporeOrb' ? '#65a30d' : pr.kind === 'moltenSlag' ? '#c2410c' : '#ea580c';
          ctx.beginPath();
          ctx.arc(0, 0, r, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = pr.kind === 'sporeOrb' ? '#d9f99d' : '#fef08a';
          ctx.fillRect(-2, -2, 4, 4);
          ctx.restore();
          continue;
        }
        if (pr.kind === 'iceArrow' || pr.kind === 'bossIceLance') {
          ctx.save();
          ctx.translate(Math.round(pr.x), Math.round(pr.y));
          ctx.rotate(angle);
          const len = pr.kind === 'bossIceLance' ? 28 : 20;
          ctx.fillStyle = '#14161f';
          ctx.fillRect(-len / 2 - 1, -4, len + 2, 8);
          ctx.fillStyle = '#0284c7';
          ctx.fillRect(-len / 2, -2, len - 5, 4);
          ctx.fillStyle = '#e0f2fe';
          ctx.fillRect(len / 2 - 7, -3, 7, 6);
          ctx.restore();
          continue;
        }
        if (pr.kind === 'voidOrb') {
          ctx.save();
          ctx.translate(Math.round(pr.x), Math.round(pr.y));
          ctx.fillStyle = '#14161f';
          ctx.beginPath();
          ctx.arc(0, 0, r + 2, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = '#581c87';
          ctx.beginPath();
          ctx.arc(0, 0, r, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = '#f43f5e';
          ctx.fillRect(-3, -3, 6, 6);
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(-1, -1, 2, 2);
          ctx.restore();
          continue;
        }

        // Fallback crisp circular orb (ricochetOrb, missile, goldCoin, enemyBolt, bossOrb — NO plain squares!)
        ctx.save();
        ctx.globalAlpha = pr.fromEnemy ? 0.24 : 0.28;
        ctx.fillStyle = pr.color;
        ctx.beginPath();
        ctx.arc(pr.x, pr.y, r * 2.0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
        ctx.fillStyle = '#14161f';
        ctx.beginPath();
        ctx.arc(pr.x, pr.y, r + 2, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = pr.color;
        ctx.beginPath();
        ctx.arc(pr.x, pr.y, r, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(pr.x - r * 0.25, pr.y - r * 0.25, Math.max(2, r * 0.35), 0, Math.PI * 2);
        ctx.fill();

        if (pr.kind === 'goldCoin' || pr.kind === 'ricochetOrb' || pr.kind === 'bossOrb' || pr.crit) {
          drawPixelSparkle(ctx, pr.x, pr.y, pr.crit || pr.kind === 'bossOrb' ? Math.max(5, r) : Math.max(3, r - 1), pr.crit ? '#fbbf24' : pr.color, '#ffffff');
        }
      }

      // Floating ambient 4-point gold/cyan/violet star sparkles around the arena view
      const sparkleColors = ['#fbbf24', '#38bdf8', '#c084fc'];
      for (let i = 0; i < 14; i++) {
        const seedX = ((i * 197.3) % 900) - 450;
        const seedY = ((i * 131.7) % 520) - 260;
        const driftX = Math.sin(w.time * 0.65 + i * 1.4) * 18;
        const driftY = Math.cos(w.time * 0.8 + i * 2.1) * 14 - ((w.time * 10 + i * 29) % 40);
        const twinkle = 0.25 + 0.75 * Math.max(0, Math.sin(w.time * 3.8 + i * 2.7));
        if (twinkle > 0.45) {
          ctx.save();
          ctx.globalAlpha = twinkle * 0.68;
          drawPixelSparkle(
            ctx,
            p.x + seedX + driftX,
            p.y + seedY + driftY,
            twinkle > 0.85 ? 5 : 3,
            sparkleColors[i % sparkleColors.length],
            '#ffffff'
          );
          ctx.restore();
        }
      }

      for (const pt of w.particles) {
        ctx.save();
        ctx.globalAlpha = Math.max(0, pt.life / pt.maxLife);
        ctx.fillStyle = pt.color;
        ctx.fillRect(Math.round(pt.x), Math.round(pt.y), pt.size, pt.size);
        ctx.restore();
      }

      ctx.textAlign = 'center';
      for (const ft of w.texts) {
        ctx.save();
        ctx.globalAlpha = Math.min(1, (ft.life / ft.maxLife) * 1.4);
        ctx.font = `${Math.round(16 * ft.scale)}px DungGeunMo, monospace`;
        ctx.fillStyle = '#181a24';
        ctx.fillText(ft.text, ft.x + 2, ft.y + 2);
        ctx.fillStyle = ft.color;
        ctx.fillText(ft.text, ft.x, ft.y);
        ctx.restore();
      }

      ctx.restore();

      w.hudTimer -= dt;
      if (w.hudTimer <= 0) {
        w.hudTimer = mapOpenRef.current ? 0.05 : 0.1;
        const boss = w.enemies.find((e) => e.isBoss);
        const target =
          p.evoStage === 1
            ? slimeDef.evolution.stage2Target
            : slimeDef.evolution.stage3Target;
        setHud({
          hp: Math.ceil(p.hp),
          maxHp: p.maxHp,
          level: p.level,
          xp: p.xp,
          xpToNext: p.xpToNext,
          time: w.time,
          kills: p.kills,
          runGold: p.runGold,
          evoStage: p.evoStage,
          evoProgress: p.evoProgress,
          evoTarget: target,
          evoLabel: slimeDef.evolution.conditionLabel,
          bossSummoned: w.bossSummoned,
          bossName: stage.boss.name,
          bossHp: boss ? Math.max(0, Math.ceil(boss.hp)) : 0,
          bossMaxHp: boss ? boss.maxHp : 0,
          wraithSwarm: w.wraithSwarm,
          warningText: w.warningText,
          activeSkills: { ...p.activeSkills },
          passiveSkills: { ...p.passiveSkills },
          signatureLevel: p.signatureLevel,
          diceValue: p.diceValue,
          rockArmor: p.rockArmor,
          mirrorWards: p.mirrorWards,
          mechaHeat: Math.round(p.mechaHeat),
          mechaOverheated: p.mechaOverheated,
          isGhost: p.isGhost,
          reviveProgress: p.reviveProgress,
          allyCount: w.allies.length,
          speedBoostActive: p.speedBoostTimer > 0,
          spawnPhaseLabel: getSpawnPhaseLabel(w.time),
          coopConnected: mode !== 'solo' && coopPeer.getStatus().connected,
          chestsOpened: w.chestsOpened,
          chestBanner: w.chestBanner,
          playerX: p.x,
          playerY: p.y,
          remoteX: w.remotePlayer ? w.remotePlayer.x : null,
          remoteY: w.remotePlayer ? w.remotePlayer.y : null,
          teammates: Array.from(w.remotePlayers.values()).map((rp) => {
            const member = coopPeer.getMemberById(rp.id);
            return {
              id: rp.id,
              nickname: rp.nickname ?? member?.nickname ?? '동료',
              slimeId: rp.slimeId,
              evoStage: rp.evoStage,
              hp: Math.max(0, Math.round(rp.hp)),
              maxHp: Math.max(1, rp.maxHp),
              level: rp.level,
              x: rp.x,
              y: rp.y,
              isGhost: rp.isGhost,
              reviveProgress: rp.reviveProgress,
              color: rp.color ?? member?.color ?? '#38bdf8',
            };
          }),
          altarX: w.altar.x,
          altarY: w.altar.y,
          chests: w.chests.map((c) => ({ ...c })),
          magnets: w.magnets.map((m) => ({ ...m })),
          goldCutoff: w.time >= 360,
        });
      }
    };

    // Never auto-pause in Co-op mode on window blur/visibilitychange;
    // only clear stuck movement keys so the player stops cleanly when Alt+Tabbing out.
    const onWindowBlur = () => {
      keysRef.current.clear();
    };
    window.addEventListener('blur', onWindowBlur);

    let raf = 0;
    let rafLast = performance.now();
    let tickWorker: Worker | null = null;
    let tickWorkerUrl: string | null = null;
    let fallbackInterval: number | null = null;

    const isCoopHost = mode === 'host';

    if (isCoopHost) {
      // Inline Blob Web Worker (60Hz / 16.67ms) keeps Host simulation, AI, projectiles,
      // timers, and PeerJS world_snap broadcasts running even in background/minimized tabs.
      let simLast = performance.now();
      const runHostSimStep = () => {
        const now = performance.now();
        const rawDt = (now - simLast) / 1000;
        simLast = now;
        const dt = Math.min(rawDt, 0.05);
        updateSimulation(Math.max(0.001, dt));
      };

      const TICK_WORKER_SRC = `
        let timer = null;
        self.onmessage = (e) => {
          if (e.data === 'start') {
            if (timer !== null) clearInterval(timer);
            timer = setInterval(() => self.postMessage('tick'), 1000 / 60);
          } else if (e.data === 'stop') {
            if (timer !== null) {
              clearInterval(timer);
              timer = null;
            }
          }
        };
      `;

      try {
        const blob = new Blob([TICK_WORKER_SRC], { type: 'application/javascript' });
        tickWorkerUrl = URL.createObjectURL(blob);
        tickWorker = new Worker(tickWorkerUrl);
        tickWorker.onmessage = () => runHostSimStep();
        tickWorker.postMessage('start');
      } catch {
        fallbackInterval = window.setInterval(runHostSimStep, 1000 / 60);
      }

      const renderOnlyLoop = (now: number) => {
        raf = requestAnimationFrame(renderOnlyLoop);
        const rawDt = (now - rafLast) / 1000;
        rafLast = now;
        const dt = Math.min(0.05, Math.max(0.001, rawDt));
        drawFrame(dt);
      };
      raf = requestAnimationFrame(renderOnlyLoop);
    } else {
      const tick = (now: number) => {
        raf = requestAnimationFrame(tick);
        const rawDt = (now - rafLast) / 1000;
        rafLast = now;
        const dt = Math.min(0.05, Math.max(0.001, rawDt));
        updateSimulation(dt);
        drawFrame(dt);
      };
      raf = requestAnimationFrame(tick);
    }

    return () => {
      cancelAnimationFrame(raf);
      if (tickWorker) {
        try {
          tickWorker.postMessage('stop');
          tickWorker.terminate();
        } catch {
          // ignore
        }
        tickWorker = null;
      }
      if (tickWorkerUrl) {
        URL.revokeObjectURL(tickWorkerUrl);
        tickWorkerUrl = null;
      }
      if (fallbackInterval !== null) {
        window.clearInterval(fallbackInterval);
        fallbackInterval = null;
      }
      window.removeEventListener('blur', onWindowBlur);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('resize', resize);
      unsubCoop();
      soundEngine.stopBgm();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleToggleMute = () => {
    onToggleMute();
  };

  const handleTogglePause = () => {
    if (gameOverRef.current || modalBlockingPauseRef.current) return;
    const next = !pauseOpenRef.current;
    pauseOpenRef.current = next;
    // ONLY pause game simulation in SOLO mode; COOP keeps running at 60fps!
    if (isSoloMode) {
      pausedByModalRef.current = next;
      if (!next) {
        activateRepulsionBarrier();
      }
    }
    setPauseOpen(next);
    if (!next) setSettingsOpen(false);
    soundEngine.playClick();
  };

  const handleCopyRoomCode = async () => {
    const code = coopPeer.getStatus().roomCode;
    if (!code) return;
    try {
      await navigator.clipboard.writeText(code);
      setRoomCodeCopied(true);
      soundEngine.playCoin();
      window.setTimeout(() => setRoomCodeCopied(false), 1800);
    } catch {
      // Fallback ignored gracefully
    }
  };

  const hpPct = hud.maxHp > 0 ? Math.max(0, Math.min(100, (hud.hp / hud.maxHp) * 100)) : 0;
  const xpPct = hud.xpToNext > 0 ? Math.max(0, Math.min(100, (hud.xp / hud.xpToNext) * 100)) : 0;
  const bossPct = hud.bossMaxHp > 0 ? Math.max(0, Math.min(100, (hud.bossHp / hud.bossMaxHp) * 100)) : 0;
  const equippedCommonCount =
    Object.keys(hud.activeSkills).length + Object.keys(hud.passiveSkills).length;

  return (
    <div className="fixed inset-0 w-screen h-screen overflow-hidden bg-[#0b0d17] select-none">
      <canvas ref={canvasRef} className="pixel-canvas block w-full h-full" />

      {/* Top HUD Bar (NO attack button, NO dash button!) */}
      <div className="pointer-events-none fixed top-0 left-0 right-0 z-20 flex flex-col">
        <div className="w-full h-3 bg-[#121524] border-b-2 border-[#d97706]">
          <div className="h-full bg-[#38bdf8] transition-all duration-100" style={{ width: `${xpPct}%` }} />
        </div>

        <div className="px-4 py-3 flex items-start justify-between gap-4">
          {/* Top-Left: Ornate Gold-Trim HP, Level & Evo Status */}
          <div className="pixel-panel px-3.5 py-2.5 flex flex-col gap-1.5 min-w-[240px] pointer-events-auto">
            <div className="flex items-center justify-between gap-3 text-xs">
              <span className="text-[#fde047] pixel-text-outline-sm">Lv.{hud.level} {slimeDef.name}</span>
              <span className="text-[#38bdf8] tabular-nums pixel-text-outline-sm">{hud.evoStage}단계</span>
            </div>
            <div className="w-full h-4 bg-[#0b0d17] border-[3px] border-[#11131a] relative">
              <div
                className="h-full transition-none"
                style={{
                  width: `${hpPct}%`,
                  backgroundColor: hud.isGhost ? '#94a3b8' : hpPct > 45 ? '#22c55e' : hpPct > 22 ? '#eab308' : '#ef4444',
                }}
              />
              <span className="absolute inset-0 flex items-center justify-center text-[11px] text-[#fefce8] tabular-nums pixel-text-outline-sm">
                {hud.isGhost ? `유령화 (${hud.reviveProgress.toFixed(1)}s / 2.0s)` : `${hud.hp} / ${hud.maxHp}`}
              </span>
            </div>
            <div className="flex items-center justify-between text-[11px] text-[#fef3c7] tabular-nums">
              <span>{hud.evoStage === 3 ? '최종 진화 달성!' : `진화: ${hud.evoProgress}/${hud.evoTarget}`}</span>
              {hud.speedBoostActive && <span className="text-[#4ade80]">이속+25%</span>}
              {slimeId === 'gambler' && (
                <span style={{ color: GAMBLER_DICE_LABELS[hud.diceValue]?.color }}>
                  🎲 {hud.diceValue}
                </span>
              )}
              {slimeId === 'golem' && <span className="text-[#fbbf24]">갑옷 {hud.rockArmor}/5</span>}
              {slimeId === 'mirror' && (
                <span className="text-[#38bdf8]">거울 {hud.mirrorWards}/{hud.evoStage === 3 ? 4 : 2}</span>
              )}
              {slimeId === 'necro' && (
                <span className="text-[#22d3ee]">망령 {hud.allyCount}/{hud.evoStage === 3 ? 15 : 8}</span>
              )}
              {slimeId === 'mecha' && (
                <span className={hud.mechaOverheated > 0 ? 'text-[#ef4444]' : hud.mechaHeat >= 80 ? 'text-[#fbbf24]' : 'text-[#fb923c]'}>
                  {hud.mechaOverheated > 0 ? `과열 ${hud.mechaOverheated.toFixed(1)}s` : `열기 ${hud.mechaHeat}%`}
                </span>
              )}
            </div>
          </div>

          {/* Top-Center: Timer, Spawn Phase, Boss Summon Button & Boss HP */}
          <div className="flex flex-col items-center gap-2 pointer-events-auto">
            <div className="flex items-center gap-3">
              <div
                className="px-3.5 py-1.5 bg-[#121524] border-[3px] text-sm tabular-nums shadow-[0_0_0_2px_#181a24]"
                style={{ borderColor: diff.borderColor, color: diff.color }}
              >
                {diff.label} · {formatTime(hud.time)} · {hud.spawnPhaseLabel}
              </div>
              {!hud.bossSummoned ? (
                <div className="px-3 py-1.5 bg-[#121524] border-2 border-[#d97706] text-xs text-[#fde047] whitespace-nowrap">
                  💀 제단에서 보스 소환 ([M] 지도)
                </div>
              ) : (
                <div className="px-3 py-1.5 bg-[#450a0a] border-2 border-[#fbbf24] text-xs text-[#fecaca]">
                  보스전 진행 중!
                </div>
              )}
            </div>

            {hud.bossSummoned && hud.bossMaxHp > 0 && (
              <div className="w-[340px] max-w-[80vw] bg-[#121524] border-[3px] border-[#d97706] p-1 shadow-[0_0_0_2px_#181a24]">
                <div className="flex justify-between text-[11px] text-[#fef08a] px-1 mb-0.5">
                  <span>{hud.bossName}</span>
                  <span className="tabular-nums">{hud.bossHp.toLocaleString()} / {hud.bossMaxHp.toLocaleString()}</span>
                </div>
                <div className="w-full h-3 bg-[#1f0a0a]">
                  <div className="h-full bg-[#ef4444] transition-all duration-100" style={{ width: `${bossPct}%` }} />
                </div>
              </div>
            )}

            {hud.warningText && (
              <div className="animate-warning-flash px-4 py-1.5 bg-[#450a0a]/95 border-[3px] border-[#fbbf24] text-sm text-[#fde047]">
                {hud.warningText}
              </div>
            )}

            {hud.chestBanner && (
              <div className="px-4 py-2 bg-[#451a03]/95 border-[3px] border-[#fbbf24] text-sm text-[#fef08a] shadow-[0_0_0_2px_#181a24]">
                {hud.chestBanner}
              </div>
            )}
          </div>

          {/* Top-Right: Gold, Kills, Chest Diff, Map, Mute, Lobby Exit */}
          <div className="flex items-center gap-2 pointer-events-auto">
            <div className="pixel-panel px-3 py-2 text-xs tabular-nums flex items-center gap-2.5">
              <span className="text-[#fbbf24]">{hud.runGold.toLocaleString()}G</span>
              {hud.goldCutoff && (
                <>
                  <span aria-hidden="true" className="text-[#ef4444]">·</span>
                  <span className="text-[#fca5a5]">골드 0%</span>
                </>
              )}
              <span aria-hidden="true" className="text-[#d97706]">·</span>
              <span className="text-[#f8fafc]">{hud.kills} 처치</span>
              {hud.chestsOpened > 0 && (
                <>
                  <span aria-hidden="true" className="text-[#d97706]">·</span>
                  <span className="text-[#f87171]">상자+{hud.chestsOpened * 5}%</span>
                </>
              )}
            </div>
            <button
              onClick={() => {
                if (!pausedByModalRef.current && !gameOverRef.current) {
                  mapOpenRef.current = !mapOpenRef.current;
                  setShowMap(mapOpenRef.current);
                  soundEngine.playClick();
                }
              }}
              className="pixel-btn bg-[#1e243d] text-[#fbbf24] px-2.5 py-2 text-xs flex items-center gap-1 cursor-pointer"
              aria-label="지도 열기"
            >
              <MapIcon size={14} />
              지도 [M]
            </button>
            <button
              onClick={handleToggleMute}
              className="pixel-btn bg-[#1c2432] text-[#fef3c7] p-2 cursor-pointer"
              aria-label={muted ? '소리 켜기' : '음소거'}
            >
              {muted ? <VolumeX size={16} /> : <Volume2 size={16} />}
            </button>
            <button
              onClick={handleTogglePause}
              className="pixel-btn bg-[#1c2432] text-[#fde047] px-2.5 py-2 text-xs flex items-center gap-1 cursor-pointer"
              aria-label={isSoloMode ? '일시정지' : '멀티 메뉴'}
            >
              <Pause size={14} />
              {isSoloMode ? '일시정지' : '멀티 메뉴'}
            </button>
            {adminUnlocked && (
              <button
                onClick={() => {
                  soundEngine.playClick();
                  setQaOpen((prev) => !prev);
                }}
                aria-label="관리자 패널"
                className={`pixel-btn px-2.5 py-2 text-xs whitespace-nowrap cursor-pointer ${
                  qaOpen
                    ? 'bg-[#6b21a8] text-[#fde047]'
                    : 'bg-[#1e1b4b] text-[#fde047]'
                }`}
              >
                👑 ADMIN
              </button>
            )}
            <button
              onClick={() => {
                soundEngine.playClick();
                onExitToLobby();
              }}
              className="pixel-btn bg-[#1c2432] text-[#fef3c7] px-3 py-2 text-xs flex items-center gap-1 cursor-pointer"
            >
              <ArrowLeft size={14} />
              로비
            </button>
          </div>
        </div>
      </div>

      {/* Bottom Display-Only Status Strip ([전용 1] + [공용 X/4] — STRICTLY NOT CLICKABLE!) */}
      <div className="pointer-events-none fixed bottom-3 left-1/2 -translate-x-1/2 z-20 flex items-center gap-2 pixel-panel-subtle px-3 py-1.5">
        <div className="px-2.5 py-1 bg-[#1e243d] border-2 border-[#fbbf24] text-xs text-[#fbbf24] whitespace-nowrap">
          ★ 전용: {slimeDef.signatureName} <span className="text-[#fef08a] tabular-nums">Lv.{hud.signatureLevel}</span>
        </div>
        <span className="text-xs text-[#fef3c7] px-1 tabular-nums">
          공용 {equippedCommonCount}/{MAX_COMBINED_COMMON_SLOTS}
        </span>
        {ACTIVE_SKILLS.map((sk) => {
          const lv = hud.activeSkills[sk.id] ?? 0;
          if (lv === 0) return null;
          return (
            <div
              key={sk.id}
              className="px-2.5 py-1 bg-[#0b0d17] border-2 text-xs flex items-center gap-1.5 whitespace-nowrap"
              style={{ borderColor: sk.color }}
            >
              <span>{sk.icon}</span>
              <span className="text-[#f8fafc]">{sk.name}</span>
              <span className="text-[#fbbf24] tabular-nums">Lv.{lv}</span>
            </div>
          );
        })}
        {PASSIVE_SKILLS.map((ps) => {
          const lv = hud.passiveSkills[ps.id] ?? 0;
          if (lv === 0) return null;
          return (
            <div
              key={ps.id}
              className="px-2.5 py-1 bg-[#181c30] border-2 text-xs flex items-center gap-1.5 whitespace-nowrap"
              style={{ borderColor: ps.color }}
            >
              <span>{ps.icon}</span>
              <span className="text-[#cbd5e1]">{ps.name}</span>
              <span className="text-[#4ade80] tabular-nums">Lv.{lv}</span>
            </div>
          );
        })}
      </div>

      {/* Invulnerable 3-Choice Level-Up Modal (Ornate Gold Frame + 15s Countdown) */}
      {levelUpOptions && (
        <div className="fixed inset-0 z-40 bg-black/75 flex items-center justify-center p-4">
          <div className="pixel-panel w-full max-w-3xl p-6 flex flex-col gap-4">
            {/* 15-Second Real-Time Countdown Bar */}
            <div className="flex flex-col gap-1.5">
              <div className="flex items-center justify-between text-xs tabular-nums">
                <span
                  className={
                    levelUpTimer <= 5
                      ? 'text-[#f87171] animate-pulse pixel-text-outline-sm'
                      : 'text-[#fde047] pixel-text-outline-sm'
                  }
                >
                  ⏱️ 남은 선택 시간: {Math.ceil(levelUpTimer)}초
                </span>
                <span className="text-[11px] text-[#94a3b8]">
                  시간 초과 시 무작위 자동 선택
                </span>
              </div>
              <div className="w-full h-3 bg-[#0b0d17] border-[3px] border-[#11131a]">
                <div
                  className={`h-full transition-none ${
                    levelUpTimer <= 5 ? 'bg-[#ef4444] animate-pulse' : 'bg-[#facc15]'
                  }`}
                  style={{ width: `${Math.max(0, Math.min(100, (levelUpTimer / LEVEL_UP_TIME_LIMIT) * 100))}%` }}
                />
              </div>
            </div>

            <div className="text-center border-b-2 border-[#d97706] pb-3">
              <div className="text-xs text-[#38bdf8] mb-1">
                완전 무적 상태 · 슬롯 [전용 1] + [공용 {equippedCommonCount}/{MAX_COMBINED_COMMON_SLOTS}] · 최대 Lv.{MAX_COMMON_SKILL_LEVEL}
              </div>
              <h2 className="text-2xl text-[#fde047] pixel-text-outline">레벨 업! (Lv.{hud.level})</h2>
              {slimeId === 'gambler' && (
                <div className="text-sm mt-1" style={{ color: GAMBLER_DICE_LABELS[hud.diceValue]?.color }}>
                  🎲 주사위 결과 — {GAMBLER_DICE_LABELS[hud.diceValue]?.title} ({GAMBLER_DICE_LABELS[hud.diceValue]?.desc})
                </div>
              )}
            </div>

            <div className={`grid grid-cols-1 gap-4 ${levelUpOptions.length === 2 ? 'md:grid-cols-2' : 'md:grid-cols-3'}`}>
              {levelUpOptions.map((opt) => (
                <button
                  key={`${opt.kind}-${opt.id}`}
                  onClick={() => handleSelectSkill(opt)}
                  style={{ borderColor: opt.color }}
                  className={`border-[3px] p-4 flex flex-col justify-between gap-3 text-left cursor-pointer transition-transform hover:-translate-y-1 shadow-[0_0_0_2px_#181a24] ${
                    opt.kind === 'signature'
                      ? 'bg-[#1c1608] hover:bg-[#2b220c]'
                      : 'bg-[#0b0d17] hover:bg-[#1e243d]'
                  }`}
                >
                  <div>
                    <div className="flex items-center justify-between text-xs mb-2">
                      <span style={{ color: opt.color }}>
                        {opt.kind === 'signature'
                          ? '★ [전용 무기]'
                          : opt.kind === 'active'
                            ? '공용 액티브'
                            : opt.kind === 'passive'
                              ? '공용 패시브'
                              : '보너스'}
                      </span>
                      <span className="text-[#fbbf24] tabular-nums">
                        {opt.kind === 'heal' || opt.kind === 'gold'
                          ? '즉시 효과'
                          : opt.isNew
                            ? 'NEW Lv.1'
                            : `Lv.${opt.currentLevel} → Lv.${opt.nextLevel}`}
                      </span>
                    </div>
                    <h3 className="text-lg text-[#f8fafc]">{opt.name}</h3>
                    <p className="text-xs text-[#cbd5e1] mt-2 leading-relaxed">{opt.desc}</p>
                  </div>
                  <div className="text-center text-xs py-1.5 bg-[#121524] border-2 border-[#d97706] text-[#fef3c7]">
                    선택하기
                  </div>
                </button>
              ))}
            </div>

            <div className="flex flex-wrap items-center justify-center gap-3 pt-2 border-t-2 border-[#d97706]/60">
              <button
                onClick={handleRerollLevelUp}
                disabled={rerollsLeft <= 0}
                className="pixel-btn px-4 py-2 bg-[#1e243d] text-[#fde047] text-xs cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed tabular-nums"
              >
                🔄 리롤: {rerollsLeft}/5
              </button>
              <button
                onClick={handleSkipLevelUp}
                disabled={skipsLeft <= 0}
                className="pixel-btn px-4 py-2 bg-[#182233] text-[#38bdf8] text-xs cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed tabular-nums"
              >
                ⏭️ 스킵: {skipsLeft}/2 (+15 HP · +25% XP)
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Invulnerable Core Evolution Cutscene Modal */}
      {evoCutscene && (
        <div className="fixed inset-0 z-50 bg-black/85 flex items-center justify-center p-4">
          <div className="pixel-panel w-full max-w-lg p-7 flex flex-col items-center gap-4 text-center animate-evo-pop">
            <div className="text-xs text-[#38bdf8]">
              코어 진화 완료! · 완전 무적 · 종료 시 0.4초 파란 반발 결계 발동
            </div>
            <h2 className="text-3xl text-[#fde047] pixel-text-outline">
              {evoCutscene.fromStage}단계 → {evoCutscene.toStage}단계 진화!
            </h2>
            <div className="py-2">
              <CutsceneSlimePreview slimeId={evoCutscene.slimeId} evoStage={evoCutscene.toStage} />
            </div>
            <div className="text-xl text-[#f8fafc]">{evoCutscene.title}</div>
            <p className="text-sm text-[#cbd5e1] leading-relaxed">{evoCutscene.desc}</p>
            <button
              onClick={handleCloseEvolution}
              className="pixel-btn mt-2 px-8 py-3 bg-[#d97706] text-[#fef3c7] text-base cursor-pointer"
            >
              전투 계속하기
            </button>
          </div>
        </div>
      )}

      {/* Victory / Defeat Summary Modal */}
      {gameResult && (
        <div className="fixed inset-0 z-50 bg-black/85 flex items-center justify-center p-4">
          <div className="pixel-panel w-full max-w-md p-6 flex flex-col gap-4 text-center">
            <h2 className={`text-3xl pixel-text-outline ${gameResult.victory ? 'text-[#fde047]' : 'text-[#f87171]'}`}>
              {gameResult.victory ? '스테이지 클리어!' : '전투 패배...'}
            </h2>
            <div className="text-xs text-[#94a3b8]">
              STAGE {gameResult.stageId} {stage.name} · {gameResult.difficulty} · {SLIME_MAP[gameResult.slimeId].name}
            </div>
            <div className="bg-[#0b0d17] border-2 border-[#d97706] p-4 grid grid-cols-2 gap-y-2.5 text-sm tabular-nums">
              <div className="text-left text-[#94a3b8]">생존 시간</div>
              <div className="text-right text-[#f8fafc]">{formatTime(gameResult.timeElapsed)}</div>
              <div className="text-left text-[#94a3b8]">처치 수</div>
              <div className="text-right text-[#f8fafc]">{gameResult.kills}</div>
              <div className="text-left text-[#94a3b8]">도달 레벨 / 진화</div>
              <div className="text-right text-[#38bdf8]">Lv.{gameResult.level} · {gameResult.evoStage}단계</div>
              <div className="text-left text-[#94a3b8]">수집 골드</div>
              <div className="text-right text-[#fbbf24]">+{gameResult.goldCollected.toLocaleString()}G</div>
              {gameResult.bonusGold > 0 && (
                <>
                  <div className="text-left text-[#94a3b8]">클리어 보너스</div>
                  <div className="text-right text-[#4ade80]">+{gameResult.bonusGold.toLocaleString()}G</div>
                </>
              )}
            </div>

            {gameResult.newlyUnlockedStage && (
              <div className="text-xs text-[#4ade80]">새 스테이지가 해금되었습니다!</div>
            )}
            {gameResult.newlyUnlockedSlimes.length > 0 && (
              <div className="text-xs text-[#fbbf24]">
                새 슬라임 해금: {gameResult.newlyUnlockedSlimes.map((id) => SLIME_MAP[id].name).join(', ')}
              </div>
            )}

            <p className="text-[11px] text-[#94a3b8]">
              골드는 로비의 코어 제련소에서 영구 강화에 사용할 수 있습니다.
            </p>

            <button
              onClick={onExitToLobby}
              className="pixel-btn w-full py-3 bg-[#1e243d] text-[#fbbf24] text-base cursor-pointer"
            >
              로비로 돌아가기
            </button>
          </div>
        </div>
      )}

      {/* Interactive 'M' Key 16-bit World Map Overlay */}
      {showMap && !levelUpOptions && !evoCutscene && !gameResult && (
        <WorldMapModal
          stageId={stageId}
          worldHalf={WORLD_HALF}
          playerX={hud.playerX}
          playerY={hud.playerY}
          remoteX={hud.remoteX}
          remoteY={hud.remoteY}
          teammates={hud.teammates}
          altarX={hud.altarX}
          altarY={hud.altarY}
          bossSummoned={hud.bossSummoned}
          chests={hud.chests}
          chestsOpened={hud.chestsOpened}
          magnets={hud.magnets}
          onClose={() => {
            mapOpenRef.current = false;
            setShowMap(false);
          }}
        />
      )}

      {/* Right-Side Teammate Party Status HUD (Co-op Multiplayer Only) */}
      {!isSoloMode && hud.teammates.length > 0 && !gameResult && (
        <aside
          className={`pointer-events-none fixed top-1/2 -translate-y-1/2 z-20 flex flex-col gap-2 w-[204px] transition-all ${
            showMap ? 'right-[300px]' : 'right-4'
          }`}
        >
          <div className="pixel-panel p-2.5 bg-[#121826]/90 flex flex-col gap-2">
            <div className="text-[11px] text-[#fde047] border-b-2 border-[#11131a] pb-1 flex items-center justify-between pixel-text-outline-sm">
              <span>👥 파티원 현황</span>
              <span className="text-[#94a3b8] tabular-nums">{hud.teammates.length}명</span>
            </div>
            {hud.teammates.map((tm) => {
              const tmHpPct = tm.maxHp > 0 ? Math.max(0, Math.min(100, (tm.hp / tm.maxHp) * 100)) : 0;
              const downed = tm.isGhost || tm.hp <= 0;
              return (
                <div
                  key={tm.id}
                  className={`p-1.5 border-2 border-[#11131a] flex items-center gap-2 ${
                    downed ? 'bg-[#450a0a]/90 border-[#ef4444]' : 'bg-[#0b0d17]/90'
                  }`}
                >
                  <TeammateMiniPortrait slimeId={tm.slimeId} evoStage={tm.evoStage} isGhost={downed} />
                  <div className="min-w-0 flex-1 flex flex-col gap-1">
                    <div className="flex items-center justify-between gap-1 text-[10px]">
                      <span className="flex items-center gap-1 min-w-0">
                        <span
                          className="w-2 h-2 border border-[#11131a] shrink-0"
                          style={{ backgroundColor: tm.color }}
                        />
                        <span className="truncate text-[#f8fafc]">{tm.nickname}</span>
                      </span>
                      <span className="text-[#38bdf8] tabular-nums shrink-0">Lv.{tm.level}</span>
                    </div>
                    {downed ? (
                      <div className="text-[10px] text-[#fca5a5] animate-pulse text-center bg-[#7f1d1d] border border-[#ef4444] py-0.5 leading-none">
                        👻 부활 필요!
                      </div>
                    ) : (
                      <div className="w-full h-3 bg-[#11131a] border border-[#334155] relative">
                        <div
                          className="h-full transition-none"
                          style={{
                            width: `${tmHpPct}%`,
                            backgroundColor:
                              tmHpPct > 45 ? '#22c55e' : tmHpPct > 22 ? '#eab308' : '#ef4444',
                          }}
                        />
                        <span className="absolute inset-0 flex items-center justify-center text-[8px] text-[#fefce8] tabular-nums leading-none pixel-text-outline-sm">
                          {tm.hp}/{tm.maxHp}
                        </span>
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </aside>
      )}
      {/* Solo-Only 16-bit Pixel PAUSED Modal (freezes game loop) */}
      {isSoloMode && pauseOpen && !levelUpOptions && !evoCutscene && !gameResult && (
        <div className="fixed inset-0 z-40 bg-[#11131a]/80 flex items-center justify-center p-4">
          <div className="pixel-panel w-full max-w-sm p-6 flex flex-col gap-3.5 text-center">
            <h2 className="text-2xl text-[#fde047] pixel-text-outline border-b-[3px] border-[#11131a] pb-3">
              일시정지 (PAUSED)
            </h2>
            <p className="text-xs text-[#cbd5e1] tabular-nums">
              STAGE {stageId} {stage.name} · {formatTime(hud.time)}
            </p>
            <button
              type="button"
              onClick={handleTogglePause}
              className="pixel-btn w-full py-3 bg-[#16a34a] text-[#fefce8] text-base cursor-pointer"
            >
              ▶ 계속하기 (ESC)
            </button>
            <button
              type="button"
              onClick={() => {
                soundEngine.playClick();
                setSettingsOpen(true);
              }}
              className="pixel-btn w-full py-3 bg-[#1c2432] text-[#fde047] text-base cursor-pointer"
            >
              ⚙️ 설정
            </button>
            <button
              type="button"
              onClick={() => {
                soundEngine.playClick();
                onExitToLobby();
              }}
              className="pixel-btn w-full py-3 bg-[#7f1d1d] text-[#fefce8] text-base cursor-pointer"
            >
              🏠 로비로 돌아가기
            </button>
          </div>
        </div>
      )}

      {/* Non-Pausing Floating Co-op Multiplayer Menu (simulation keeps running!) */}
      {!isSoloMode && pauseOpen && !levelUpOptions && !evoCutscene && !gameResult && (
        <div className="fixed top-20 right-4 z-40 w-[264px]">
          <div className="pixel-panel p-4 flex flex-col gap-2.5 bg-[#121826]/95">
            <div className="flex items-center justify-between border-b-[3px] border-[#11131a] pb-2">
              <h2 className="text-base text-[#38bdf8] pixel-text-outline-sm">멀티 메뉴</h2>
              <span className="text-[10px] text-[#4ade80]">실시간 진행 중</span>
            </div>
            <div className="text-[11px] text-[#cbd5e1] flex items-center justify-between bg-[#0b0d17] border-2 border-[#252f4a] px-2.5 py-1.5 tabular-nums">
              <span>방 코드</span>
              <span className="text-[#fde047] tracking-widest">
                {coopPeer.getStatus().roomCode || '----'}
              </span>
            </div>
            <button
              type="button"
              onClick={handleCopyRoomCode}
              className="pixel-btn w-full py-2 bg-[#0284c7] text-[#fefce8] text-xs cursor-pointer"
            >
              {roomCodeCopied ? '✔ 복사 완료!' : '📋 방 코드 복사'}
            </button>
            <button
              type="button"
              onClick={() => {
                soundEngine.playClick();
                setSettingsOpen(true);
              }}
              className="pixel-btn w-full py-2 bg-[#1c2432] text-[#fde047] text-xs cursor-pointer"
            >
              ⚙️ 설정
            </button>
            <button
              type="button"
              onClick={() => {
                soundEngine.playClick();
                coopPeer.disconnect();
                onExitToLobby();
              }}
              className="pixel-btn w-full py-2 bg-[#7f1d1d] text-[#fefce8] text-xs cursor-pointer"
            >
              🚪 방 나가기
            </button>
            <button
              type="button"
              onClick={handleTogglePause}
              className="pixel-btn w-full py-1.5 bg-[#1e243d] text-[#cbd5e1] text-[11px] cursor-pointer"
            >
              닫기 (ESC)
            </button>
          </div>
        </div>
      )}

      <SettingsModal
        open={settingsOpen}
        muted={muted}
        settings={save.settings}
        onToggleMute={onToggleMute}
        onUpdateSettings={onUpdateSettings}
        onClose={() => setSettingsOpen(false)}
      />

      {/* Authenticated Admin Compendium & QA Panel (active tab session only) */}
      {adminUnlocked && (
        <QaPanel
          mode="game"
          open={qaOpen}
          onClose={() => setQaOpen(false)}
          level={hud.level}
          evoStage={hud.evoStage}
          signatureLevel={hud.signatureLevel}
          equippedCommonCount={equippedCommonCount}
          bossSummoned={hud.bossSummoned}
          wraithSwarm={hud.wraithSwarm}
          isGuest={mode === 'guest'}
          goldCutoff={hud.goldCutoff}
          timeSec={hud.time}
          onLevelUp={handleQaLevelUp}
          onForceEvo={handleQaForceEvo}
          onMaxEquippedSkills={handleQaMaxEquippedSkills}
          onSummonBoss={handleSummonBoss}
          onSummonSpecificBoss={handleQaSummonSpecificBoss}
          onTriggerWraithSwarm={handleQaTriggerWraithSwarm}
          onUnlockAllShopSkills={onUnlockAllShopSkills}
          onEquipOrLevelSkill={handleQaEquipOrLevelSkill}
          onJumpToGoldCutoff={handleQaJumpToGoldCutoff}
          onSummonMobPack={handleQaSummonMobPack}
        />
      )}
    </div>
  );
};
