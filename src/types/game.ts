export type SlimeId =
  | 'jelly'
  | 'goblin'
  | 'gambler'
  | 'alchemist'
  | 'golem'
  | 'mirror'
  | 'necro'
  | 'mecha'
  | 'vampire'
  | 'ninja'
  | 'thunder'
  | 'chrono'
  | 'majin';

export type DifficultyId = 'EASY' | 'NORMAL' | 'HARD' | 'NIGHTMARE';

export type StageId = 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11 | 12;

export type ActiveSkillId =
  | 'slimeVortex'
  | 'boomerangSickle'
  | 'chainEmber'
  | 'ricochetOrb'
  | 'linearBeam'
  | 'jellyMine'
  | 'giantSnowball'
  | 'thornVines'
  | 'lightningRods'
  | 'flameRing'
  | 'iceShards'
  | 'gravityHammer'
  | 'venomWasps'
  | 'healingRing'
  | 'oilBarrel'
  | 'windCyclone'
  | 'acidCloud'
  | 'splittingBoulder';

export type PassiveSkillId =
  | 'absorptionSponge'
  | 'twinCrystal'
  | 'huntersEye'
  | 'clockworkWatch'
  | 'heavyPurse'
  | 'lightFootsteps'
  | 'thickShell'
  | 'thornBody'
  | 'precisionLens'
  | 'gemAppraiser'
  | 'crisisInstinct'
  | 'comboRhythm';

export type SkillId = ActiveSkillId | PassiveSkillId;

export type UpgradeKey = 'attack' | 'maxHp' | 'attackSpeed' | 'crit' | 'goldGain';

export type CoopRole = 'solo' | 'host' | 'guest';

export interface SaveStats {
  stage1BossHalfHpClear: boolean;
  stage2BossLowHitClear: boolean;
  stage3BossClear: boolean;
  golemBoss10sClear: boolean;
  vampireNoHealClear: boolean;
  ninjaStage4LowHitClear: boolean;
  frostQueenClear: boolean;
  voidBossClear: boolean;
  projectilesEvadedOrDestroyed: number;
  fallenKnightsDefeated: number;
  totalKills: number;
  totalRuns: number;
  maxRunKills: number;
}

export interface GameSettings {
  bgmVolume: number; // 0..100
  sfxVolume: number; // 0..100
  screenShake: boolean;
  showDamageNumbers: boolean;
}

export interface SaveData {
  version: number;
  gold: number;
  unlockedSlimes: SlimeId[];
  selectedSlime: SlimeId;
  unlockedStages: StageId[];
  selectedStage: StageId;
  selectedDifficulty: DifficultyId;
  upgrades: Record<UpgradeKey, number>;
  stats: SaveStats;
  muted: boolean;
  settings: GameSettings;
  unlockedShopSkills: SkillId[];
  skillDuplicates: Partial<Record<SkillId, number>>;
  deckActives: ActiveSkillId[];
  deckPassives: PassiveSkillId[];
  wipeVersion?: number;
  lastWipeEpoch?: number;
}

export interface SlimeEvolutionInfo {
  stage2Name: string;
  stage3Name: string;
  stage2Desc: string;
  stage3Desc: string;
  conditionLabel: string;
  stage2Target: number;
  stage3Target: number;
}

export interface SlimeDefinition {
  id: SlimeId;
  name: string;
  title: string;
  coreName: string;
  bodyColor: string;
  bodyDark: string;
  bodyLight: string;
  coreColor: string;
  unlockCost?: number;
  unlockDesc: string;
  baseHp: number;
  baseSpeed: number;
  cooldownMod: number; // e.g. -0.10 for -10%
  pickupMod: number; // e.g. +0.20 for +20%
  commonDmgMod: number; // e.g. -0.20 for -20%
  signatureName: string;
  signatureDesc: string;
  passiveDesc: string;
  difficultyRating: 'EASY' | 'NORMAL' | 'HARD';
  difficultyLabel: string;
  difficultyReason: string;
  evolution: SlimeEvolutionInfo;
}

export interface ActiveSkillLevelStats {
  level: number;
  damage: number;
  cooldown: number;
  count?: number;
  radius?: number;
  pierce?: number;
  slow?: number;
  knockback?: number;
  stun?: number;
  returnDamage?: number;
  pullOnReturn?: boolean;
  spread?: number;
  bounces?: number;
  critMult?: number;
  finalBurstRadius?: number;
  beamWidth?: number;
  crossed?: boolean;
  leaveFirePuddle?: boolean;
  destroysProjectiles?: boolean;
  desc: string;
}

export interface PassiveSkillDefinition {
  id: PassiveSkillId;
  name: string;
  descPerLevel: string;
  maxLevel: number;
  color: string;
  icon: string;
  isShopSkill?: boolean;
}

export interface ActiveSkillDefinition {
  id: ActiveSkillId;
  name: string;
  shortDesc: string;
  color: string;
  icon: string;
  levels: ActiveSkillLevelStats[];
  isShopSkill?: boolean;
}

export interface UpgradeDefinition {
  key: UpgradeKey;
  name: string;
  desc: string;
  baseCost: number;
  costStep: number;
  maxLevel: number;
  formatBonus: (level: number) => string;
}

export interface DifficultyConfig {
  id: DifficultyId;
  label: string;
  koreanLabel: string;
  color: string;
  bgColor: string;
  borderColor: string;
  enemyHpMult: number;
  enemyDmgMult: number;
  enemySpdMult: number;
  spawnRateMult: number;
  goldMult: number;
  wraithOmenTime: number; // seconds
  enhancedBossPatterns: boolean;
  desc: string;
}

export type EnemyArchetype =
  | 'peasant'
  | 'squire'
  | 'torchbearer'
  | 'sporeSoldier'
  | 'frogSpearman'
  | 'mudShaman'
  | 'miniShroom'
  | 'shieldGuard'
  | 'crossbowman'
  | 'runeMage'
  | 'flameAxeman'
  | 'magmaElemental'
  | 'moltenThrower'
  | 'skeleton'
  | 'necromancer'
  | 'crimsonWraith'
  | 'frostWolfRider'
  | 'iceArcher'
  | 'cryomancer'
  | 'iceCyclone'
  | 'royalKnight'
  | 'lightCleric'
  | 'archmage'
  | 'riftExecutioner'
  | 'voidEye'
  | 'fallenArchangel'
  | 'shadowClone'
  | 'fallenKnightSpirit'
  | 'hound'
  | 'boss1'
  | 'bossSwamp'
  | 'boss2'
  | 'bossForge'
  | 'boss3'
  | 'bossFrost'
  | 'boss4'
  | 'bossVoid'
  | 'clockGuard'
  | 'steamFlamer'
  | 'sawDrone'
  | 'abyssalSpearman'
  | 'electricJelly'
  | 'tentacleShaman'
  | 'vampireKnight'
  | 'gargoyle'
  | 'bloodMage'
  | 'nebulaGuardian'
  | 'starJudge'
  | 'primalChaos'
  | 'bloodCrystal'
  | 'astralAvatar'
  | 'bossClock'
  | 'bossAbyss'
  | 'bossBlood'
  | 'bossAstra';

export interface StageEnemySpec {
  type: EnemyArchetype;
  name: string;
  hp: number;
  speed: number;
  damage: number;
  radius: number;
  xp: number;
  gold: number;
  ranged?: boolean;
  fireRate?: number;
  projSpeed?: number;
  color: string;
  accent: string;
}

export interface StageConfig {
  id: StageId;
  name: string;
  subtitle: string;
  tileA: string;
  tileB: string;
  tileAccent: string;
  gridColor: string;
  ambientGlow: string;
  enemies: StageEnemySpec[];
  boss: StageEnemySpec;
  clearBonusGold: number;
}

export interface PlayerState {
  id: string;
  slimeId: SlimeId;
  x: number;
  y: number;
  vx: number;
  vy: number;
  facingX: number;
  facingY: number;
  hp: number;
  maxHp: number;
  speed: number;
  level: number;
  xp: number;
  xpToNext: number;
  kills: number;
  runGold: number;
  invulnTimer: number;
  barrierTimer: number; // 0.4s blue repulsion barrier
  barrierRadius: number;
  evoStage: 1 | 2 | 3;
  evoProgress: number;
  hitFlash: number;
  hitsTaken: number;
  isGhost: boolean;
  reviveProgress: number; // 0..2.0 seconds
  speedBoostTimer: number; // Absorption Sponge Lv.5 boost
  spongeKillCounter: number;
  activeSkills: Partial<Record<ActiveSkillId, number>>;
  passiveSkills: Partial<Record<PassiveSkillId, number>>;
  signatureLevel: number;
  // Slime-specific states
  diceValue: number; // Gambler 1..6
  sixRolls: number;
  rockArmor: number; // Golem 0..5
  rockArmorTimer: number;
  walkDistance: number;
  mirrorWards: number; // Mirror 0..4
  mirrorWardTimer: number;
  mechaHeat: number; // Mecha 0..100
  mechaOverheated: number; // seconds left
  mechaFrenzyTime: number;
  bountyKills: number;
  chainExplosions: number;
  rockBlasts: number;
  mirrorReflections: number;
  wraithsRaised: number;
  vampireLifesteal?: number;
  ninjaCrits?: number;
  thunderShocks?: number;
  chronoDistortKills?: number;
  absorptionStacks?: number;
  wobblePhase: number;
}

export interface EnemyEntity {
  id: number;
  type: EnemyArchetype;
  x: number;
  y: number;
  vx: number;
  vy: number;
  hp: number;
  maxHp: number;
  speed: number;
  damage: number;
  radius: number;
  xp: number;
  gold: number;
  isBoss: boolean;
  isSpirit: boolean;
  ranged: boolean;
  fireCooldown: number;
  fireRate: number;
  projSpeed: number;
  hitFlash: number;
  slowTimer: number;
  stunTimer: number;
  marked: boolean;
  markTimer: number;
  emberSeed?: {
    damage: number;
    radius: number;
    spread: number;
  };
  animPhase: number;
  bossPatternTimer: number;
  bossPhase: number;
  shieldTimer?: number;
  rootTimer?: number;
  comboStacks?: number;
  comboTimer?: number;
  specialTimer?: number;
  leapTargetX?: number;
  leapTargetY?: number;
  despawnTimer?: number;
  isShadowClone?: boolean;
  isMiniShroom?: boolean;
  targetPlayerId?: string;
}

export type ProjectileKind =
  | 'manaBolt'
  | 'dagger'
  | 'goldCoin'
  | 'diceOrb'
  | 'flask'
  | 'stoneShard'
  | 'ghostSkull'
  | 'boomerangSickle'
  | 'ricochetOrb'
  | 'laser'
  | 'mirrorLaser'
  | 'missile'
  | 'enemyBolt'
  | 'fireball'
  | 'crossbowBolt'
  | 'curseOrb'
  | 'lightRing'
  | 'crescentWave'
  | 'bossOrb'
  | 'snowball'
  | 'icicle'
  | 'wasp'
  | 'oilBarrel'
  | 'boulder'
  | 'pebble'
  | 'javelin'
  | 'lightSpear'
  | 'cursedSkull'
  | 'fallingBoulder'
  | 'sporeOrb'
  | 'moltenSlag'
  | 'iceArrow'
  | 'voidOrb'
  | 'magmaSpark'
  | 'bossIceLance'
  | 'bloodBat'
  | 'shuriken'
  | 'ballLightning'
  | 'sawblade'
  | 'waterBolt'
  | 'bloodOrb'
  | 'starShard';

export interface ProjectileEntity {
  id: number;
  kind: ProjectileKind;
  fromEnemy: boolean;
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  damage: number;
  returnDamage?: number;
  returning?: boolean;
  spinAngle?: number;
  pullOnReturn?: boolean;
  bouncesLeft?: number;
  bounceCritMult?: number;
  finalBurstRadius?: number;
  pierce: number;
  hitIds: number[];
  life: number;
  maxLife: number;
  color: string;
  accent?: string;
  element?: 'poison' | 'fire' | 'frost' | 'tri';
  aoeRadius?: number;
  crit?: boolean;
  homing?: boolean;
  targetId?: number;
  explodeImmediate?: boolean;
  isSatellite?: boolean;
  startX?: number;
  startY?: number;
  targetX?: number;
  targetY?: number;
  arcHeight?: number;
  splitsLeft?: number;
  snowballDist?: number;
  origRadius?: number;
  slowAmount?: number;
  rootDuration?: number;
  orbitAngle?: number;
  orbitRadius?: number;
  orbitSpeed?: number;
  reflected?: boolean;
}

export type HazardKind =
  | 'vortex'
  | 'jellyMine'
  | 'burningJelly'
  | 'poison'
  | 'fire'
  | 'frost'
  | 'shockwave'
  | 'rockBlast'
  | 'cleave'
  | 'thornVines'
  | 'lightningRod'
  | 'acidCloud'
  | 'boneHand'
  | 'lightSpearTelegraph'
  | 'earthquakeRing'
  | 'boarChargeLine'
  | 'fallingBoulderTelegraph'
  | 'gravityHammerSlam'
  | 'healingRingPulse'
  | 'solarCrossLaser'
  | 'radiantNova'
  | 'chronoField'
  | 'tidalWave'
  | 'whirlpool'
  | 'steamVent'
  | 'orbitalBeam'
  | 'supernovaSafe'
  | 'majinPunch';

export interface HazardZone {
  id: number;
  kind: HazardKind;
  x: number;
  y: number;
  radius: number;
  maxRadius: number;
  damage: number;
  life: number;
  maxLife: number;
  tickTimer: number;
  slow: number;
  color: string;
  stun?: number;
  knockback?: number;
  leaveFirePuddle?: boolean;
  exploded?: boolean;
  hitIds?: number[];
  dirX?: number;
  dirY?: number;
  length?: number;
  width?: number;
  angle?: number;
  rotSpeed?: number;
  rootSec?: number;
  healAmount?: number;
  groupId?: number;
  hitCooldowns?: Record<number, number>;
}

export interface PickupEntity {
  id: number;
  kind: 'xp' | 'gold' | 'bigGold' | 'heal';
  x: number;
  y: number;
  value: number;
  life: number;
  bobPhase: number;
  isMagnetized?: boolean;
}

export interface MapMagnetEntity {
  id: number;
  x: number;
  y: number;
  collected: boolean;
  bobPhase: number;
}

export interface AllyWraith {
  id: number;
  x: number;
  y: number;
  hp: number;
  maxHp: number;
  damage: number;
  giant: boolean;
  attackCd: number;
  animPhase: number;
  targetId?: number;
}

export interface FloatingText {
  id: number;
  x: number;
  y: number;
  vy: number;
  text: string;
  color: string;
  life: number;
  maxLife: number;
  scale: number;
}

export interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  color: string;
  life: number;
  maxLife: number;
  gravity?: number;
}

export interface LevelUpOption {
  kind: 'signature' | 'active' | 'passive' | 'heal' | 'gold';
  id: SkillId | 'signatureWeapon' | 'bonusHeal' | 'bonusGold';
  name: string;
  currentLevel: number;
  nextLevel: number;
  desc: string;
  color: string;
  isNew: boolean;
}

export interface EvolutionCutsceneData {
  slimeId: SlimeId;
  fromStage: 1 | 2;
  toStage: 2 | 3;
  title: string;
  desc: string;
}

export interface GameResult {
  victory: boolean;
  stageId: StageId;
  difficulty: DifficultyId;
  slimeId: SlimeId;
  timeElapsed: number;
  kills: number;
  goldCollected: number;
  bonusGold: number;
  level: number;
  evoStage: 1 | 2 | 3;
  hitsTaken: number;
  newlyUnlockedSlimes: SlimeId[];
  newlyUnlockedStage: boolean;
}

export interface LobbyMemberInfo {
  peerId: string;
  nickname: string;
  slimeId: SlimeId;
  isHost: boolean;
  isReady: boolean;
  color: string;
}

export interface TeammateHudInfo {
  id: string;
  nickname: string;
  slimeId: SlimeId;
  evoStage: 1 | 2 | 3;
  hp: number;
  maxHp: number;
  level: number;
  x: number;
  y: number;
  isGhost: boolean;
  reviveProgress: number;
  color: string;
}

export interface RemotePlayerState {
  id: string;
  slimeId: SlimeId;
  nickname?: string;
  color?: string;
  x: number;
  y: number;
  facingX: number;
  facingY: number;
  hp: number;
  maxHp: number;
  level: number;
  evoStage: 1 | 2 | 3;
  isGhost: boolean;
  reviveProgress: number;
  wobblePhase: number;
  barrierTimer: number;
  diceValue: number;
  rockArmor: number;
  mirrorWards: number;
}

export interface CoopEnemySnapshot {
  id: number;
  t: EnemyArchetype;
  x: number;
  y: number;
  hp: number;
  mhp: number;
  r: number;
  b: number; // 1 if boss
  s: number; // 1 if spirit
  m: number; // 1 if marked
  hf: number; // hit flash
  st: number; // stun
}

export interface CoopProjSnapshot {
  id: number;
  k: ProjectileKind;
  x: number;
  y: number;
  r: number;
  c: string;
  fe: number; // fromEnemy
}

export interface TreasureChestEntity {
  id: number;
  x: number;
  y: number;
  opened: boolean;
}

export interface BossAltarState {
  x: number;
  y: number;
  charge: number; // 0..1 when player stands inside
}

export type CoopMessage =
  | { type: 'join_info'; peerId?: string; slimeId: SlimeId; name: string; isReady?: boolean }
  | { type: 'JOIN_ACK'; partyMembers: LobbyMemberInfo[] }
  | { type: 'lobby_update'; peerId: string; slimeId: SlimeId; isReady: boolean; nickname: string }
  | { type: 'lobby_roster'; members: LobbyMemberInfo[] }
  | { type: 'start_game'; stageId: StageId; difficulty: DifficultyId; hostSlime: SlimeId }
  | {
      type: 'world_snap';
      time: number;
      bossSummoned: boolean;
      wraithSwarm: boolean;
      altarX?: number;
      altarY?: number;
      altarCharge?: number;
      chests?: TreasureChestEntity[];
      chestsOpened?: number;
      magnets?: MapMagnetEntity[];
      enemies: CoopEnemySnapshot[];
      projs: CoopProjSnapshot[];
      hostPlayer: RemotePlayerState;
      players?: RemotePlayerState[];
    }
  | { type: 'guest_state'; player: RemotePlayerState }
  | { type: 'guest_damage_enemy'; enemyId: number; amount: number; crit: boolean; mark?: boolean }
  | { type: 'guest_summon_boss' }
  | { type: 'guest_open_chest'; chestId: number; nickname: string }
  | { type: 'chest_opened'; chestId: number; nickname: string; totalOpened: number; goldReward: number }
  | { type: 'revive_tick'; targetId: string; dt: number }
  | { type: 'stage_end'; victory: boolean }
  | { type: 'GLOBAL_WIPE_NOW'; newEpoch: number }
  | { type: 'ping'; t: number }
  | { type: 'pong'; t: number };
