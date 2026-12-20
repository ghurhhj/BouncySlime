import { DifficultyConfig, DifficultyId, StageConfig, StageEnemySpec, StageId } from '../types/game';

export const DIFFICULTIES: DifficultyConfig[] = [
  {
    id: 'EASY',
    label: 'EASY',
    koreanLabel: '쉬움',
    color: '#22c55e',
    bgColor: '#052e16',
    borderColor: '#22c55e',
    enemyHpMult: 0.8,
    enemyDmgMult: 0.8,
    enemySpdMult: 1.0,
    spawnRateMult: 1.0,
    goldMult: 1.0,
    wraithOmenTime: 300,
    enhancedBossPatterns: false,
    desc: '적 HP 0.8x · DMG 0.8x · 골드 1.0x',
  },
  {
    id: 'NORMAL',
    label: 'NORMAL',
    koreanLabel: '보통',
    color: '#eab308',
    bgColor: '#422006',
    borderColor: '#eab308',
    enemyHpMult: 1.0,
    enemyDmgMult: 1.0,
    enemySpdMult: 1.0,
    spawnRateMult: 1.0,
    goldMult: 1.25,
    wraithOmenTime: 300,
    enhancedBossPatterns: false,
    desc: '적 HP 1.0x · DMG 1.0x · 골드 1.25x',
  },
  {
    id: 'HARD',
    label: 'HARD',
    koreanLabel: '어려움',
    color: '#ef4444',
    bgColor: '#450a0a',
    borderColor: '#ef4444',
    enemyHpMult: 1.5,
    enemyDmgMult: 1.4,
    enemySpdMult: 1.15,
    spawnRateMult: 1.3,
    goldMult: 1.7,
    wraithOmenTime: 300,
    enhancedBossPatterns: false,
    desc: '적 HP 1.5x · DMG 1.4x · SPD +15% · 스폰 1.3x · 골드 1.7x',
  },
  {
    id: 'NIGHTMARE',
    label: 'NIGHTMARE',
    koreanLabel: '악몽',
    color: '#e9d5ff',
    bgColor: '#09090b',
    borderColor: '#a855f7',
    enemyHpMult: 2.3,
    enemyDmgMult: 2.0,
    enemySpdMult: 1.2,
    spawnRateMult: 1.4,
    goldMult: 2.5,
    wraithOmenTime: 210, // 03:30 early wraith omen
    enhancedBossPatterns: true,
    desc: '적 HP 2.3x · DMG 2.0x · 보스 패턴 강화 · 03:30 원혼 전조 · 골드 2.5x',
  },
];

export const DIFFICULTY_MAP: Record<DifficultyId, DifficultyConfig> = DIFFICULTIES.reduce(
  (acc, d) => {
    acc[d.id] = d;
    return acc;
  },
  {} as Record<DifficultyId, DifficultyConfig>
);

export interface PartyScaling {
  partyCount: 1 | 2 | 3 | 4;
  enemyHpMult: number;
  enemyDmgMult: number;
  spawnCountMult: number;
}

export function getPartyScaling(partyCount: number): PartyScaling {
  const clamped = Math.max(1, Math.min(4, Math.round(partyCount))) as 1 | 2 | 3 | 4;
  return {
    partyCount: clamped,
    enemyHpMult: Number((1 + (clamped - 1) * 0.75).toFixed(2)),
    enemyDmgMult: Number((1 + (clamped - 1) * 0.15).toFixed(2)),
    spawnCountMult: Number((1 + (clamped - 1) * 0.4).toFixed(2)),
  };
}

export const FALLEN_KNIGHT_SPIRIT: StageEnemySpec = {
  type: 'fallenKnightSpirit',
  name: '죽은 기사의 원혼',
  hp: 115,
  speed: 165,
  damage: 22,
  radius: 15,
  xp: 22,
  gold: 18,
  color: '#38bdf8',
  accent: '#bae6fd',
};

export const HUNTING_HOUND_SPEC: StageEnemySpec = {
  type: 'hound',
  name: '사냥개',
  hp: 58,
  speed: 158,
  damage: 14,
  radius: 13,
  xp: 12,
  gold: 10,
  color: '#7c2d12',
  accent: '#f59e0b',
};

export const MINI_SHROOM_SPEC: StageEnemySpec = {
  type: 'miniShroom',
  name: '자폭 미니버섯',
  hp: 35,
  speed: 165,
  damage: 10,
  radius: 11,
  xp: 8,
  gold: 6,
  color: '#a855f7',
  accent: '#86efac',
};

export const ICE_CYCLONE_SPEC: StageEnemySpec = {
  type: 'iceCyclone',
  name: '서리 회오리',
  hp: 99999,
  speed: 130,
  damage: 30,
  radius: 22,
  xp: 0,
  gold: 0,
  color: '#38bdf8',
  accent: '#ecfeff',
};

export const SHADOW_CLONE_SPEC: StageEnemySpec = {
  type: 'shadowClone',
  name: '아자젤의 그림자 분신',
  hp: 600,
  speed: 145,
  damage: 42,
  radius: 28,
  xp: 40,
  gold: 0,
  color: '#581c87',
  accent: '#f43f5e',
};

export const STAGES: StageConfig[] = [
  // Stage 1 (Existing)
  {
    id: 1,
    name: '왕국 외곽 초원',
    subtitle: '평화로운 들판에 울려 퍼지는 반란의 나팔',
    tileA: '#234b32',
    tileB: '#1d402a',
    tileAccent: '#306644',
    gridColor: '#163321',
    ambientGlow: 'rgba(74, 222, 128, 0.08)',
    clearBonusGold: 800,
    enemies: [
      { type: 'peasant', name: '농민 민병대', hp: 34, speed: 62, damage: 9, radius: 13, xp: 10, gold: 8, color: '#a16207', accent: '#d6d3d1' },
      { type: 'squire', name: '목검 견습병', hp: 48, speed: 74, damage: 11, radius: 14, xp: 14, gold: 10, color: '#64748b', accent: '#92400e' },
      { type: 'torchbearer', name: '횃불 병사', hp: 42, speed: 68, damage: 12, radius: 13, xp: 15, gold: 12, ranged: true, fireRate: 2.8, projSpeed: 180, color: '#b45309', accent: '#fb923c' },
    ],
    boss: {
      type: 'boss1',
      name: '폭풍의 멧돼지 기수',
      hp: 1650,
      speed: 86,
      damage: 24,
      radius: 36,
      xp: 180,
      gold: 400,
      ranged: true,
      fireRate: 2.0,
      projSpeed: 235,
      color: '#7c2d12',
      accent: '#dc2626',
    },
  },
  // Stage 2 (NEW — 1.35x)
  {
    id: 2,
    name: '속삭이는 버섯 늪지',
    subtitle: '발광 포자와 독안개가 일렁이는 늪지대',
    tileA: '#1d4448',
    tileB: '#18373d',
    tileAccent: '#5b3b75',
    gridColor: '#122a2e',
    ambientGlow: 'rgba(134, 239, 172, 0.1)',
    clearBonusGold: 1200,
    enemies: [
      { type: 'sporeSoldier', name: '독포자 버섯병', hp: 58, speed: 115, damage: 12, radius: 14, xp: 16, gold: 12, color: '#7e22ce', accent: '#86efac' },
      { type: 'frogSpearman', name: '늪지 개구리 창병', hp: 48, speed: 95, damage: 14, radius: 14, xp: 16, gold: 13, color: '#15803d', accent: '#bef264' },
      { type: 'mudShaman', name: '진흙 주술사', hp: 52, speed: 80, damage: 13, radius: 14, xp: 17, gold: 14, ranged: true, fireRate: 2.2, projSpeed: 230, color: '#713f12', accent: '#4ade80' },
    ],
    boss: {
      type: 'bossSwamp',
      name: '맹독 포자 군주',
      hp: 2400,
      speed: 95,
      damage: 24,
      radius: 38,
      xp: 250,
      gold: 620,
      ranged: true,
      fireRate: 2.1,
      projSpeed: 230,
      color: '#6b21a8',
      accent: '#4ade80',
    },
  },
  // Stage 3 (Old Stage 2)
  {
    id: 3,
    name: '고대 석조 유적',
    subtitle: '잠들어 있던 룬 문양과 강철 수호자들',
    tileA: '#333d4b',
    tileB: '#2a3340',
    tileAccent: '#475569',
    gridColor: '#1e2530',
    ambientGlow: 'rgba(56, 189, 248, 0.09)',
    clearBonusGold: 1600,
    enemies: [
      { type: 'shieldGuard', name: '방패 경비병', hp: 92, speed: 60, damage: 15, radius: 15, xp: 18, gold: 16, color: '#64748b', accent: '#38bdf8' },
      { type: 'crossbowman', name: '석궁 사수', hp: 58, speed: 72, damage: 16, radius: 13, xp: 20, gold: 18, ranged: true, fireRate: 2.4, projSpeed: 240, color: '#334155', accent: '#cbd5e1' },
      { type: 'runeMage', name: '룬 마법사', hp: 66, speed: 68, damage: 19, radius: 14, xp: 22, gold: 20, ranged: true, fireRate: 2.7, projSpeed: 200, color: '#1d4ed8', accent: '#67e8f9' },
    ],
    boss: {
      type: 'boss2',
      name: '고대 거석 골렘',
      hp: 3450,
      speed: 72,
      damage: 32,
      radius: 38,
      xp: 300,
      gold: 850,
      ranged: true,
      fireRate: 1.9,
      projSpeed: 235,
      color: '#57534e',
      accent: '#22d3ee',
    },
  },
  // Stage 4 (NEW — 2.2x)
  {
    id: 4,
    name: '작열하는 용암 대장간',
    subtitle: '균열 사이로 용암이 솟구치는 거인의 모루',
    tileA: '#362323',
    tileB: '#281818',
    tileAccent: '#ea580c',
    gridColor: '#1b0f0f',
    ambientGlow: 'rgba(249, 115, 22, 0.12)',
    clearBonusGold: 2200,
    enemies: [
      { type: 'flameAxeman', name: '화염 도끼병', hp: 105, speed: 125, damage: 22, radius: 15, xp: 23, gold: 20, color: '#991b1b', accent: '#fb923c' },
      { type: 'magmaElemental', name: '용암 불정령', hp: 85, speed: 145, damage: 20, radius: 14, xp: 22, gold: 19, color: '#ea580c', accent: '#fde047' },
      { type: 'moltenThrower', name: '쇳물 투척공', hp: 92, speed: 85, damage: 21, radius: 14, xp: 24, gold: 21, ranged: true, fireRate: 2.0, projSpeed: 260, color: '#57534e', accent: '#f97316' },
    ],
    boss: {
      type: 'bossForge',
      name: '용광로 대장장이 볼칸',
      hp: 4500,
      speed: 90,
      damage: 36,
      radius: 40,
      xp: 380,
      gold: 1180,
      ranged: true,
      fireRate: 1.85,
      projSpeed: 290,
      color: '#7c2d12',
      accent: '#fb923c',
    },
  },
  // Stage 5 (Old Stage 3)
  {
    id: 5,
    name: '저주받은 묘지',
    subtitle: '안개 너머에서 되살아나는 해골과 망령의 행진',
    tileA: '#261e30',
    tileB: '#1f1828',
    tileAccent: '#3b2b4d',
    gridColor: '#16111d',
    ambientGlow: 'rgba(192, 132, 252, 0.1)',
    clearBonusGold: 2800,
    enemies: [
      { type: 'skeleton', name: '해골 전사', hp: 112, speed: 84, damage: 20, radius: 14, xp: 24, gold: 22, color: '#e2e8f0', accent: '#94a3b8' },
      { type: 'necromancer', name: '강령술사', hp: 96, speed: 70, damage: 23, radius: 14, xp: 28, gold: 25, ranged: true, fireRate: 2.3, projSpeed: 225, color: '#4c1d95', accent: '#22d3ee' },
      { type: 'crimsonWraith', name: '진홍 망령', hp: 105, speed: 108, damage: 24, radius: 14, xp: 28, gold: 26, color: '#9f1239', accent: '#fb7185' },
    ],
    boss: {
      type: 'boss3',
      name: '심연의 사령관 리치',
      hp: 6250,
      speed: 92,
      damage: 40,
      radius: 36,
      xp: 450,
      gold: 1500,
      ranged: true,
      fireRate: 1.6,
      projSpeed: 265,
      color: '#4c1d95',
      accent: '#c084fc',
    },
  },
  // Stage 6 (NEW — 3.6x)
  {
    id: 6,
    name: '얼어붙은 서리 협곡',
    subtitle: '살을 에는 빙하와 수정 기둥의 얼음 협곡',
    tileA: '#254361',
    tileB: '#1d3650',
    tileAccent: '#67e8f9',
    gridColor: '#15283d',
    ambientGlow: 'rgba(103, 232, 249, 0.12)',
    clearBonusGold: 3800,
    enemies: [
      { type: 'frostWolfRider', name: '서리 늑대기수', hp: 165, speed: 160, damage: 32, radius: 16, xp: 30, gold: 28, color: '#0284c7', accent: '#e0f2fe' },
      { type: 'iceArcher', name: '얼음 궁수', hp: 135, speed: 95, damage: 30, radius: 14, xp: 30, gold: 27, ranged: true, fireRate: 1.8, projSpeed: 340, color: '#0e7490', accent: '#a5f3fc' },
      { type: 'cryomancer', name: '빙결 마도사', hp: 145, speed: 85, damage: 34, radius: 14, xp: 32, gold: 30, ranged: true, fireRate: 2.8, projSpeed: 260, color: '#1e3a8a', accent: '#67e8f9' },
    ],
    boss: {
      type: 'bossFrost',
      name: '만년설의 빙결 여왕',
      hp: 7800,
      speed: 105,
      damage: 45,
      radius: 38,
      xp: 600,
      gold: 2150,
      ranged: true,
      fireRate: 1.55,
      projSpeed: 330,
      color: '#0369a1',
      accent: '#cffafe',
    },
  },
  // Stage 7 (Old Stage 4)
  {
    id: 7,
    name: '황금 왕성 최상층',
    subtitle: '태양빛 제단 위 최후의 심판이 기다린다',
    tileA: '#3f2e18',
    tileB: '#332512',
    tileAccent: '#6b4d22',
    gridColor: '#24190c',
    ambientGlow: 'rgba(250, 204, 21, 0.1)',
    clearBonusGold: 5000,
    enemies: [
      { type: 'royalKnight', name: '왕실 근위기사', hp: 195, speed: 92, damage: 28, radius: 16, xp: 34, gold: 32, color: '#fef08a', accent: '#b91c1c' },
      { type: 'lightCleric', name: '빛의 사제', hp: 140, speed: 78, damage: 28, radius: 14, xp: 32, gold: 30, ranged: true, fireRate: 2.1, projSpeed: 260, color: '#f8fafc', accent: '#facc15' },
      { type: 'archmage', name: '대마법사', hp: 155, speed: 82, damage: 34, radius: 15, xp: 38, gold: 36, ranged: true, fireRate: 1.9, projSpeed: 280, color: '#7e22ce', accent: '#fde047' },
    ],
    boss: {
      type: 'boss4',
      name: '태양의 심판관 세라핌',
      hp: 11200,
      speed: 102,
      damage: 48,
      radius: 40,
      xp: 800,
      gold: 3000,
      ranged: true,
      fireRate: 1.35,
      projSpeed: 300,
      color: '#eab308',
      accent: '#fef08a',
    },
  },
  // Stage 8 (NEW — Final Stage 6.0x)
  {
    id: 8,
    name: '심연의 차원 균열',
    subtitle: '부서진 대리석과 시계태엽이 떠다니는 공허의 끝',
    tileA: '#1d1633',
    tileB: '#120d22',
    tileAccent: '#f43f5e',
    gridColor: '#090612',
    ambientGlow: 'rgba(192, 132, 252, 0.14)',
    clearBonusGold: 8500,
    enemies: [
      { type: 'riftExecutioner', name: '차원 집행관', hp: 280, speed: 150, damage: 52, radius: 16, xp: 45, gold: 44, color: '#3b0764', accent: '#f43f5e' },
      { type: 'voidEye', name: '공허 눈알 괴물', hp: 230, speed: 100, damage: 48, radius: 15, xp: 42, gold: 40, ranged: true, fireRate: 2.1, projSpeed: 310, color: '#581c87', accent: '#f0abfc' },
      { type: 'fallenArchangel', name: '타락한 대천사', hp: 260, speed: 115, damage: 54, radius: 16, xp: 48, gold: 46, ranged: true, fireRate: 2.6, projSpeed: 320, color: '#1e1b4b', accent: '#ef4444' },
    ],
    boss: {
      type: 'bossVoid',
      name: '공허의 왕관 아자젤',
      hp: 14500,
      speed: 115,
      damage: 68,
      radius: 42,
      xp: 1200,
      gold: 5000,
      ranged: true,
      fireRate: 1.3,
      projSpeed: 310,
      color: '#1e1b4b',
      accent: '#f43f5e',
    },
  },
];

export const STAGE_MAP: Record<StageId, StageConfig> = STAGES.reduce(
  (acc, s) => {
    acc[s.id] = s;
    return acc;
  },
  {} as Record<StageId, StageConfig>
);
