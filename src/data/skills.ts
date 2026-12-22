import {
  ActiveSkillDefinition,
  ActiveSkillId,
  ActiveSkillLevelStats,
  PassiveSkillDefinition,
  PassiveSkillId,
  SaveData,
  SkillId,
  UpgradeDefinition,
  UpgradeKey,
} from '../types/game';

export const MAX_COMBINED_COMMON_SLOTS = 4;
export const MAX_COMMON_SKILL_LEVEL = 50;
export const GACHA_SINGLE_COST = 800;
export const GACHA_MULTI_COST = 3600;
export const MAX_SKILL_DUPLICATES = 10;

export const ACTIVE_SKILLS: ActiveSkillDefinition[] = [
  {
    id: 'slimeVortex',
    name: '점액 소용돌이',
    shortDesc: '주변 적을 끌어당긴 뒤 터뜨리는 보라/푸른 소용돌이 (최대 Lv.50)',
    color: '#818cf8',
    icon: '🌀',
    levels: [
      { level: 1, count: 1, radius: 55, damage: 12, cooldown: 3.6, stun: 0, desc: '1개(55px) · 1.0s 흡인 후 12 DMG · 3.6s CD' },
      { level: 2, count: 1, radius: 75, damage: 21, cooldown: 3.3, stun: 0, desc: '1개(75px) · 1.0s 흡인 후 21 DMG · 3.3s CD' },
      { level: 3, count: 1, radius: 95, damage: 32, cooldown: 3.0, stun: 0, desc: '1개(95px) · 1.0s 흡인 후 32 DMG · 3.0s CD' },
      { level: 4, count: 2, radius: 115, damage: 48, cooldown: 2.7, stun: 0.5, desc: '2개(115px) · 48 DMG + 0.5s 기절 · 2.7s CD' },
      { level: 5, count: 2, radius: 140, damage: 68, cooldown: 2.4, stun: 1.0, desc: '2개(140px) · 68 DMG + 1.0s 기절 · 2.4s CD' },
    ],
  },
  {
    id: 'boomerangSickle',
    name: '회전 부메랑 낫',
    shortDesc: '던진 뒤 슬라임 현재 위치로 돌아오는 황금/청록 초승달 낫 (최대 Lv.50)',
    color: '#fbbf24',
    icon: '🌙',
    levels: [
      { level: 1, count: 1, damage: 10, returnDamage: 12, cooldown: 2.1, desc: '1개 · 갈 때 10 / 올 때 12 DMG · 2.1s CD' },
      { level: 2, count: 1, damage: 18, returnDamage: 20, cooldown: 1.85, desc: '1개 · 갈 때 18 / 올 때 20 DMG · 1.85s CD' },
      { level: 3, count: 2, damage: 26, returnDamage: 26, cooldown: 1.6, desc: '2개 · 왕복 각 26 DMG · 1.6s CD' },
      { level: 4, count: 2, damage: 38, returnDamage: 38, cooldown: 1.4, desc: '2개 · 왕복 각 38 DMG · 1.4s CD' },
      { level: 5, count: 3, damage: 52, returnDamage: 52, cooldown: 1.2, pullOnReturn: true, desc: '대형 3개 · 각 52 DMG + 귀환 시 흡인 · 1.2s CD' },
    ],
  },
  {
    id: 'chainEmber',
    name: '연쇄 불씨',
    shortDesc: '적 처치 시 폭발하고 주변으로 번지는 픽셀 불씨 (최대 Lv.50)',
    color: '#fb923c',
    icon: '🔥',
    levels: [
      { level: 1, count: 1, radius: 50, damage: 14, spread: 0, cooldown: 2.5, desc: '1명 부착 · 사망 시 50px 14 DMG · 전이 없음' },
      { level: 2, count: 2, radius: 68, damage: 24, spread: 1, cooldown: 2.2, desc: '2명 부착 · 68px 24 DMG + 1명 전이 · 2.2s CD' },
      { level: 3, count: 3, radius: 85, damage: 36, spread: 1, cooldown: 1.95, desc: '3명 부착 · 85px 36 DMG + 1명 전이 · 1.95s CD' },
      { level: 4, count: 4, radius: 102, damage: 54, spread: 2, cooldown: 1.7, desc: '4명 부착 · 102px 54 DMG + 2명 전이 · 1.7s CD' },
      { level: 5, count: 5, radius: 120, damage: 75, spread: 3, cooldown: 1.4, desc: '5명 부착 · 120px 75 DMG + 3명 전이 · 1.4s CD' },
    ],
  },
  {
    id: 'ricochetOrb',
    name: '통통 튕기는 구슬',
    shortDesc: '적 사이를 연쇄 바운스하며 막타 치명타를 날리는 구슬 (최대 Lv.50)',
    color: '#facc15',
    icon: '🟡',
    levels: [
      { level: 1, count: 1, bounces: 1, damage: 11, critMult: 1, cooldown: 1.7, desc: '1구 · 1회 바운스 · 11 DMG · 1.7s CD' },
      { level: 2, count: 1, bounces: 2, damage: 17, critMult: 1.4, cooldown: 1.55, desc: '1구 · 2회 바운스 · 17 DMG · 막타 1.4x' },
      { level: 3, count: 1, bounces: 4, damage: 24, critMult: 1.8, cooldown: 1.4, desc: '1구 · 4회 바운스 · 24 DMG · 막타 1.8x 치명타' },
      { level: 4, count: 2, bounces: 5, damage: 31, critMult: 2.1, cooldown: 1.25, desc: '2구 · 5회 바운스 · 31 DMG · 막타 2.1x 치명타' },
      { level: 5, count: 2, bounces: 7, damage: 40, critMult: 2.5, finalBurstRadius: 60, cooldown: 1.1, desc: '2구 · 7회 바운스 · 40 DMG · 막타 60px 폭발 2.5x' },
    ],
  },
  {
    id: 'linearBeam',
    name: '직선 빛줄기',
    shortDesc: '0.4초 붉은 조준선 후 발사되는 청록/백색 관통 레이저 (최대 Lv.50)',
    color: '#22d3ee',
    icon: '✨',
    levels: [
      { level: 1, count: 1, beamWidth: 12, damage: 22, cooldown: 3.4, desc: '1줄기(폭 12px) · 22 DMG · 3.4s CD' },
      { level: 2, count: 1, beamWidth: 19, damage: 38, cooldown: 3.1, desc: '1줄기(폭 19px) · 38 DMG · 3.1s CD' },
      { level: 3, count: 1, beamWidth: 26, damage: 58, cooldown: 2.8, desc: '1줄기(폭 26px) · 58 DMG · 2.8s CD' },
      { level: 4, count: 1, beamWidth: 34, damage: 84, cooldown: 2.5, desc: '1줄기(폭 34px) · 84 DMG · 2.5s CD' },
      { level: 5, count: 2, beamWidth: 42, damage: 115, cooldown: 2.2, crossed: true, desc: '십자(+) 2줄기(폭 42px) · 115 DMG · 2.2s CD' },
    ],
  },
  {
    id: 'jellyMine',
    name: '통통 젤리 폭탄',
    shortDesc: '도화선이 깜빡이는 카이팅 폭탄 & 픽셀 연막 (최대 Lv.50)',
    color: '#fb7185',
    icon: '💣',
    levels: [
      { level: 1, radius: 45, damage: 15, knockback: 0, cooldown: 2.0, desc: '45px · 15 DMG · 2.0s 설치' },
      { level: 2, radius: 62, damage: 28, knockback: 15, cooldown: 1.65, desc: '62px · 28 DMG + 넉백 15px · 1.65s 설치' },
      { level: 3, radius: 80, damage: 42, knockback: 25, cooldown: 1.3, desc: '80px · 42 DMG + 넉백 25px · 1.3s 설치' },
      { level: 4, radius: 98, damage: 60, knockback: 30, cooldown: 1.05, desc: '98px · 60 DMG + 넉백 30px · 1.05s 설치' },
      { level: 5, radius: 115, damage: 80, knockback: 35, leaveFirePuddle: true, cooldown: 0.8, desc: '115px · 80 DMG + 2.5s 불장판 · 0.8s 설치' },
    ],
  },
  // ── 12 New Unlockable Shop Active Skills ──
  {
    id: 'giantSnowball',
    name: '거대 눈덩이 굴리기',
    shortDesc: '구를수록 최대 1.8배 커지고 피해가 2.2배 폭증하는 눈덩이 (상점)',
    color: '#bae6fd',
    icon: '⛄',
    isShopSkill: true,
    levels: [
      { level: 1, count: 1, radius: 18, damage: 14, cooldown: 2.6, desc: '1개 · 기본 14 DMG (최대 2.2x 성장) · 2.6s CD' },
      { level: 2, count: 1, radius: 20, damage: 22, cooldown: 2.45, desc: '1개 · 기본 22 DMG · 2.45s CD' },
      { level: 3, count: 1, radius: 22, damage: 32, cooldown: 2.3, desc: '1개 · 기본 32 DMG · 2.3s CD' },
      { level: 4, count: 2, radius: 24, damage: 42, cooldown: 2.15, desc: '2개 · 기본 42 DMG · 2.15s CD' },
      { level: 5, count: 2, radius: 26, damage: 54, cooldown: 2.0, desc: '2개 · 기본 54 DMG (1.8x 크기) · 2.0s CD' },
    ],
  },
  {
    id: 'thornVines',
    name: '가시 덩굴 장판',
    shortDesc: '적을 속박하고 출혈 피해를 입히는 가시 덩굴 (상점)',
    color: '#4ade80',
    icon: '🌿',
    isShopSkill: true,
    levels: [
      { level: 1, count: 1, radius: 55, damage: 10, cooldown: 3.0, desc: '1개(55px) · 1.0s 속박 + 10 출혈/0.5s · 3.0s CD' },
      { level: 2, count: 1, radius: 66, damage: 16, cooldown: 2.8, desc: '1개(66px) · 1.0s 속박 + 16 출혈/0.5s · 2.8s CD' },
      { level: 3, count: 2, radius: 76, damage: 24, cooldown: 2.6, desc: '2개(76px) · 1.2s 속박 + 24 출혈/0.5s · 2.6s CD' },
      { level: 4, count: 2, radius: 86, damage: 33, cooldown: 2.4, desc: '2개(86px) · 1.2s 속박 + 33 출혈/0.5s · 2.4s CD' },
      { level: 5, count: 3, radius: 95, damage: 44, cooldown: 2.2, desc: '3개(95px) · 1.4s 속박 + 44 출혈/0.5s · 2.2s CD' },
    ],
  },
  {
    id: 'lightningRods',
    name: '자석 번개 말뚝',
    shortDesc: '말뚝 사이 전류선으로 적을 지지는 전기 트랩 (상점)',
    color: '#38bdf8',
    icon: '⚡',
    isShopSkill: true,
    levels: [
      { level: 1, count: 2, radius: 12, damage: 11, cooldown: 3.2, desc: '2개 연결 · 11 DMG/0.4s (2.5s) · 3.2s CD' },
      { level: 2, count: 2, radius: 14, damage: 18, cooldown: 3.0, desc: '2개 연결 · 18 DMG/0.4s (2.9s) · 3.0s CD' },
      { level: 3, count: 3, radius: 15, damage: 25, cooldown: 2.8, desc: '3개 삼각 연결 · 25 DMG/0.4s (3.2s) · 2.8s CD' },
      { level: 4, count: 3, radius: 16, damage: 34, cooldown: 2.6, desc: '3개 삼각 연결 · 34 DMG/0.4s (3.6s) · 2.6s CD' },
      { level: 5, count: 3, radius: 18, damage: 45, cooldown: 2.4, desc: '3개 삼각 연결 · 45 DMG/0.4s (4.0s) · 2.4s CD' },
    ],
  },
  {
    id: 'flameRing',
    name: '화염 회전 고리',
    shortDesc: '슬라임 주위를 공전하며 적을 태우는 화염구 (상점)',
    color: '#f97316',
    icon: '🔆',
    isShopSkill: true,
    levels: [
      { level: 1, count: 2, radius: 65, damage: 12, cooldown: 0.4, desc: '2구(65px) · 12 DMG + 화상' },
      { level: 2, count: 3, radius: 72, damage: 18, cooldown: 0.4, desc: '3구(72px) · 18 DMG + 화상' },
      { level: 3, count: 3, radius: 80, damage: 26, cooldown: 0.35, desc: '3구(80px) · 26 DMG + 화상' },
      { level: 4, count: 4, radius: 88, damage: 36, cooldown: 0.35, desc: '4구(88px) · 36 DMG + 화상' },
      { level: 5, count: 5, radius: 95, damage: 48, cooldown: 0.32, desc: '5구(65~115px 확장) · 48 DMG + 화상' },
    ],
  },
  {
    id: 'iceShards',
    name: '얼음 파편 부채꼴',
    shortDesc: '부채꼴로 고드름을 쏘아 이동속도를 늦추는 스킬 (상점)',
    color: '#67e8f9',
    icon: '❄️',
    isShopSkill: true,
    levels: [
      { level: 1, count: 3, damage: 11, slow: 0.3, cooldown: 1.9, desc: '3개 · 11 DMG + 30% 감속 · 1.9s CD' },
      { level: 2, count: 4, damage: 17, slow: 0.34, cooldown: 1.75, desc: '4개 · 17 DMG + 34% 감속 · 1.75s CD' },
      { level: 3, count: 5, damage: 24, slow: 0.38, cooldown: 1.6, desc: '5개 · 24 DMG + 38% 감속 · 1.6s CD' },
      { level: 4, count: 6, damage: 32, slow: 0.42, cooldown: 1.45, desc: '6개 · 32 DMG + 42% 감속 · 1.45s CD' },
      { level: 5, count: 7, damage: 42, slow: 0.45, cooldown: 1.3, desc: '7개 · 42 DMG + 45% 감속 · 1.3s CD' },
    ],
  },
  {
    id: 'gravityHammer',
    name: '중력 파동 망치',
    shortDesc: '적 밀집 지역을 거대한 젤리 망치로 강타해 기절 (상점)',
    color: '#a78bfa',
    icon: '🔨',
    isShopSkill: true,
    levels: [
      { level: 1, radius: 60, damage: 22, stun: 0.7, cooldown: 3.0, desc: '60px · 22 DMG + 0.7s 기절 · 3.0s CD' },
      { level: 2, radius: 74, damage: 30, stun: 0.85, cooldown: 2.75, desc: '74px · 30 DMG + 0.85s 기절 · 2.75s CD' },
      { level: 3, radius: 88, damage: 38, stun: 1.0, cooldown: 2.5, desc: '88px · 38 DMG + 1.0s 기절 · 2.5s CD' },
      { level: 4, radius: 102, damage: 47, stun: 1.15, cooldown: 2.3, desc: '102px · 47 DMG + 1.15s 기절 · 2.3s CD' },
      { level: 5, radius: 115, damage: 55, stun: 1.3, cooldown: 2.1, desc: '115px · 55 DMG + 1.3s 기절 · 2.1s CD' },
    ],
  },
  {
    id: 'venomWasps',
    name: '독침 벌떼 소환',
    shortDesc: '적을 추적하고 처치 시 다음 목표로 이동하는 벌떼 (상점)',
    color: '#a3e635',
    icon: '🐝',
    isShopSkill: true,
    levels: [
      { level: 1, count: 2, damage: 10, cooldown: 2.8, desc: '2마리(3.0s) · 타격당 10 DMG · 2.8s CD' },
      { level: 2, count: 3, damage: 15, cooldown: 2.6, desc: '3마리(3.4s) · 타격당 15 DMG · 2.6s CD' },
      { level: 3, count: 3, damage: 21, cooldown: 2.4, desc: '3마리(3.8s) · 타격당 21 DMG · 2.4s CD' },
      { level: 4, count: 4, damage: 28, cooldown: 2.2, desc: '4마리(4.1s) · 타격당 28 DMG · 2.2s CD' },
      { level: 5, count: 5, damage: 36, cooldown: 2.0, desc: '5마리(4.5s) · 타격당 36 DMG · 2.0s CD' },
    ],
  },
  {
    id: 'healingRing',
    name: '빛의 치유 고리',
    shortDesc: '적 3명 이상 적중 시에만 고정 HP 회복 (5.5s CD / 최소 2.5s) (상점)',
    color: '#fde047',
    icon: '✨',
    isShopSkill: true,
    levels: [
      { level: 1, radius: 85, damage: 10, cooldown: 5.5, desc: '85px · 10 DMG · 3명+ 적중 시 +2 HP · 5.5s CD' },
      { level: 2, radius: 95, damage: 12, cooldown: 5.1, desc: '95px · 12 DMG · 3명+ 적중 시 +2 HP · 5.1s CD' },
      { level: 3, radius: 105, damage: 14, cooldown: 4.7, desc: '105px · 14 DMG · 3명+ 적중 시 +3 HP · 4.7s CD' },
      { level: 4, radius: 115, damage: 16, cooldown: 4.3, desc: '115px · 16 DMG · 3명+ 적중 시 +3 HP · 4.3s CD' },
      { level: 5, radius: 125, damage: 18, cooldown: 4.0, desc: '125px · 18 DMG · 3명+ 적중 시 +3 HP · 4.0s CD' },
    ],
  },
  {
    id: 'oilBarrel',
    name: '폭발 기름통 투척',
    shortDesc: '적 접촉 또는 2.5초 후 폭발하며 불장판을 남기는 기름통 (상점)',
    color: '#f59e0b',
    icon: '🛢️',
    isShopSkill: true,
    levels: [
      { level: 1, count: 1, radius: 65, damage: 24, leaveFirePuddle: true, cooldown: 2.7, desc: '1통(65px) · 24 DMG + 2s 불장판 · 2.7s CD' },
      { level: 2, count: 1, radius: 75, damage: 36, leaveFirePuddle: true, cooldown: 2.5, desc: '1통(75px) · 36 DMG + 2s 불장판 · 2.5s CD' },
      { level: 3, count: 1, radius: 85, damage: 48, leaveFirePuddle: true, cooldown: 2.3, desc: '1통(85px) · 48 DMG + 2.5s 불장판 · 2.3s CD' },
      { level: 4, count: 2, radius: 95, damage: 60, leaveFirePuddle: true, cooldown: 2.1, desc: '2통(95px) · 60 DMG + 2.5s 불장판 · 2.1s CD' },
      { level: 5, count: 2, radius: 105, damage: 72, leaveFirePuddle: true, cooldown: 1.9, desc: '2통(105px) · 72 DMG + 3s 불장판 · 1.9s CD' },
    ],
  },
  {
    id: 'windCyclone',
    name: '바람 칼날 회오리',
    shortDesc: '주위를 돌며 적을 베고 투사체를 막는 회오리 (상점)',
    color: '#5eead4',
    icon: '🌪️',
    isShopSkill: true,
    levels: [
      { level: 1, count: 1, radius: 72, damage: 12, destroysProjectiles: true, cooldown: 0.4, desc: '1개 · 12 DMG + 투사체 1개 차단/2s' },
      { level: 2, count: 1, radius: 78, damage: 19, destroysProjectiles: true, cooldown: 0.38, desc: '1개 · 19 DMG + 투사체 차단' },
      { level: 3, count: 2, radius: 82, damage: 26, destroysProjectiles: true, cooldown: 0.35, desc: '2개 · 26 DMG + 투사체 차단' },
      { level: 4, count: 2, radius: 88, damage: 35, destroysProjectiles: true, cooldown: 0.32, desc: '2개 · 35 DMG + 투사체 차단' },
      { level: 5, count: 3, radius: 92, damage: 45, destroysProjectiles: true, cooldown: 0.3, desc: '3개 · 45 DMG + 투사체 연속 차단' },
    ],
  },
  {
    id: 'acidCloud',
    name: '연쇄 산성 물방울',
    shortDesc: '적 머리 위에 산성 구름을 띄워 지속 피해를 입힘 (상점)',
    color: '#84cc16',
    icon: '☁️',
    isShopSkill: true,
    levels: [
      { level: 1, count: 1, radius: 48, damage: 8, cooldown: 2.9, desc: '1구름(2.4s) · 8 DMG/0.4s · 2.9s CD' },
      { level: 2, count: 1, radius: 56, damage: 14, cooldown: 2.7, desc: '1구름(2.7s) · 14 DMG/0.4s · 2.7s CD' },
      { level: 3, count: 2, radius: 62, damage: 20, cooldown: 2.5, desc: '2구름(3.0s) · 20 DMG/0.4s · 2.5s CD' },
      { level: 4, count: 2, radius: 68, damage: 27, cooldown: 2.3, desc: '2구름(3.3s) · 27 DMG/0.4s · 2.3s CD' },
      { level: 5, count: 3, radius: 74, damage: 35, cooldown: 2.1, desc: '3구름(3.6s) · 35 DMG/0.4s · 2.1s CD' },
    ],
  },
  {
    id: 'splittingBoulder',
    name: '분열하는 바위탄',
    shortDesc: '적중 시 여러 개의 조약돌로 산산이 분열하는 바위 (상점)',
    color: '#a8a29e',
    icon: '🪨',
    isShopSkill: true,
    levels: [
      { level: 1, count: 1, spread: 3, damage: 18, cooldown: 2.1, desc: '1개(18 DMG) → 조약돌 3개(8 DMG) · 2.1s CD' },
      { level: 2, count: 1, spread: 3, damage: 26, cooldown: 1.95, desc: '1개(26 DMG) → 조약돌 3개(12 DMG) · 1.95s CD' },
      { level: 3, count: 1, spread: 4, damage: 35, cooldown: 1.8, desc: '1개(35 DMG) → 조약돌 4개(16 DMG) · 1.8s CD' },
      { level: 4, count: 2, spread: 4, damage: 45, cooldown: 1.65, desc: '2개(45 DMG) → 조약돌 4개(20 DMG) · 1.65s CD' },
      { level: 5, count: 2, spread: 5, damage: 56, cooldown: 1.5, desc: '2개(56 DMG) → 조약돌 5개(25 DMG) · 1.5s CD' },
    ],
  },
];

export const ACTIVE_SKILL_MAP: Record<ActiveSkillId, ActiveSkillDefinition> = ACTIVE_SKILLS.reduce(
  (acc, s) => {
    acc[s.id] = s;
    return acc;
  },
  {} as Record<ActiveSkillId, ActiveSkillDefinition>
);

/**
 * Smart Lv.1 -> Lv.50 scaling:
 * - Lv.1..Lv.5: exact base table
 * - Lv.6..Lv.10: visual count/radius/bounces/width scale cleanly to safe screen caps
 * - Lv.11..Lv.50: visuals stay capped at Lv.10 while DMG (+12%/lv), CDR (-1.5%/lv, max -65%), and crit multiplier scale smoothly!
 */
export function getActiveSkillStats(id: ActiveSkillId, rawLevel: number): ActiveSkillLevelStats {
  const lv = Math.max(1, Math.min(MAX_COMMON_SKILL_LEVEL, Math.floor(rawLevel)));
  const def = ACTIVE_SKILL_MAP[id];
  if (lv <= 5) {
    return def.levels[lv - 1];
  }

  const base5 = def.levels[4];
  const t6to10 = Math.min(5, lv - 5); // 1..5
  const extraAbove10 = Math.max(0, lv - 10); // 0..40
  const dmgMultLv10 = 1 + t6to10 * 0.14;
  const dmgMultLv50 = 1 + extraAbove10 * 0.12; // +12% per level above Lv.10
  const totalDmgMult = dmgMultLv10 * dmgMultLv50;
  const cdRed = Math.min(0.65, t6to10 * 0.03 + extraAbove10 * 0.015); // max -65% CDR
  const scaledDmg = Math.round(base5.damage * totalDmgMult);
  const scaledCd = Number(Math.max(0.28, base5.cooldown * (1 - cdRed)).toFixed(2));

  switch (id) {
    case 'slimeVortex': {
      const count = lv >= 8 ? 3 : 2;
      const radius = Math.min(165, 140 + t6to10 * 5);
      const stun = Number((1.0 + Math.min(0.5, t6to10 * 0.1)).toFixed(1));
      return {
        level: lv,
        count,
        radius,
        damage: scaledDmg,
        cooldown: scaledCd,
        stun,
        desc: `${count}개(${radius}px) · ${scaledDmg} DMG + ${stun}s 기절 · ${scaledCd}s CD${extraAbove10 > 0 ? ` (피해 +${extraAbove10 * 12}%)` : ''}`,
      };
    }
    case 'boomerangSickle': {
      const count = lv >= 8 ? 4 : 3;
      const retDmg = Math.round((base5.returnDamage ?? base5.damage) * totalDmgMult);
      return {
        level: lv,
        count,
        damage: scaledDmg,
        returnDamage: retDmg,
        cooldown: scaledCd,
        pullOnReturn: true,
        desc: `대형 ${count}개 · 왕복 각 ${scaledDmg} DMG + 흡인 · ${scaledCd}s CD${extraAbove10 > 0 ? ` (피해 +${extraAbove10 * 12}%)` : ''}`,
      };
    }
    case 'chainEmber': {
      const radius = Math.min(160, 120 + t6to10 * 8);
      const spread = lv >= 9 ? 4 : 3;
      return {
        level: lv,
        count: 5,
        radius,
        damage: scaledDmg,
        spread,
        cooldown: scaledCd,
        desc: `5명 부착 · ${radius}px ${scaledDmg} DMG + ${spread}명 전이 · ${scaledCd}s CD`,
      };
    }
    case 'ricochetOrb': {
      const count = lv >= 8 ? 3 : 2;
      const bounces = Math.min(10, 7 + Math.floor((t6to10 + 1) / 2));
      const critMult = Number((2.5 + t6to10 * 0.15 + extraAbove10 * 0.08).toFixed(2));
      const burst = Math.min(85, 60 + t6to10 * 5);
      return {
        level: lv,
        count,
        bounces,
        damage: scaledDmg,
        critMult,
        finalBurstRadius: burst,
        cooldown: scaledCd,
        desc: `${count}구 · ${bounces}회 바운스 · ${scaledDmg} DMG · 막타 ${critMult}x 폭발(${burst}px)`,
      };
    }
    case 'linearBeam': {
      const width = Math.min(48, 42 + Math.floor(t6to10 * 1.2));
      return {
        level: lv,
        count: 2,
        beamWidth: width,
        damage: scaledDmg,
        cooldown: scaledCd,
        crossed: true,
        desc: `십자(+) 2줄기(폭 ${width}px) · ${scaledDmg} DMG · ${scaledCd}s CD`,
      };
    }
    case 'jellyMine': {
      const radius = Math.min(160, 115 + t6to10 * 9);
      return {
        level: lv,
        radius,
        damage: scaledDmg,
        knockback: 40,
        leaveFirePuddle: true,
        cooldown: scaledCd,
        desc: `${radius}px · ${scaledDmg} DMG + 불장판 · ${scaledCd}s 설치`,
      };
    }
    case 'giantSnowball': {
      const count = 2;
      const radius = Math.min(30, 26 + Math.floor(t6to10 * 0.8));
      return {
        level: lv,
        count,
        radius,
        damage: scaledDmg,
        cooldown: scaledCd,
        desc: `${count}개 · 기본 ${scaledDmg} DMG (1.8x 크기) · ${scaledCd}s CD`,
      };
    }
    case 'thornVines': {
      const count = 3;
      const radius = Math.min(108, 95 + t6to10 * 2.5);
      return {
        level: lv,
        count,
        radius,
        damage: scaledDmg,
        cooldown: scaledCd,
        desc: `${count}개(${Math.round(radius)}px) · 1.4s 속박 + ${scaledDmg} 출혈 · ${scaledCd}s CD`,
      };
    }
    case 'lightningRods': {
      return {
        level: lv,
        count: 3,
        radius: 18,
        damage: scaledDmg,
        cooldown: scaledCd,
        desc: `3개 삼각 연결 · ${scaledDmg} DMG/0.4s (4.0s) · ${scaledCd}s CD`,
      };
    }
    case 'flameRing': {
      return {
        level: lv,
        count: 5,
        radius: Math.min(115, 95 + t6to10 * 4),
        damage: scaledDmg,
        cooldown: 0.3,
        desc: `5구(65~115px 확장) · ${scaledDmg} DMG + 화상`,
      };
    }
    case 'iceShards': {
      return {
        level: lv,
        count: 7,
        damage: scaledDmg,
        slow: 0.45,
        cooldown: scaledCd,
        desc: `7개 · ${scaledDmg} DMG + 45% 감속 · ${scaledCd}s CD`,
      };
    }
    case 'gravityHammer': {
      const radius = Math.min(130, 115 + t6to10 * 3);
      return {
        level: lv,
        radius,
        damage: scaledDmg,
        stun: 1.3,
        cooldown: scaledCd,
        desc: `${radius}px · ${scaledDmg} DMG + 1.3s 기절 · ${scaledCd}s CD`,
      };
    }
    case 'venomWasps': {
      return {
        level: lv,
        count: 5,
        damage: scaledDmg,
        cooldown: scaledCd,
        desc: `5마리(4.5s) · 타격당 ${scaledDmg} DMG · ${scaledCd}s CD`,
      };
    }
    case 'healingRing': {
      const radius = Math.min(145, 125 + t6to10 * 3);
      const dmg = lv <= 10 ? Math.round(18 + t6to10 * 1.2) : 24 + Math.round((lv - 10) * 1.1);
      const cd = Math.max(
        2.5,
        Number((4.0 - t6to10 * 0.16 - Math.max(0, lv - 10) * 0.025).toFixed(2))
      );
      const healFlat = getHealingRingHeal(lv);
      return {
        level: lv,
        radius,
        damage: dmg,
        cooldown: cd,
        desc: `${radius}px · ${dmg} DMG · 3명+ 적중 시 +${healFlat} HP · ${cd}s CD (최소 2.5s)`,
      };
    }
    case 'oilBarrel': {
      const radius = Math.min(118, 105 + t6to10 * 2.5);
      return {
        level: lv,
        count: 2,
        radius,
        damage: scaledDmg,
        leaveFirePuddle: true,
        cooldown: scaledCd,
        desc: `2통(${Math.round(radius)}px) · ${scaledDmg} DMG + 불장판 · ${scaledCd}s CD`,
      };
    }
    case 'windCyclone': {
      return {
        level: lv,
        count: 3,
        radius: Math.min(104, 92 + t6to10 * 2.4),
        damage: scaledDmg,
        destroysProjectiles: true,
        cooldown: 0.28,
        desc: `3개 · ${scaledDmg} DMG + 투사체 차단`,
      };
    }
    case 'acidCloud': {
      return {
        level: lv,
        count: 3,
        radius: Math.min(82, 74 + t6to10 * 1.6),
        damage: scaledDmg,
        cooldown: scaledCd,
        desc: `3구름(3.6s) · ${scaledDmg} DMG/0.4s · ${scaledCd}s CD`,
      };
    }
    case 'splittingBoulder': {
      return {
        level: lv,
        count: 2,
        spread: 5,
        damage: scaledDmg,
        cooldown: scaledCd,
        desc: `2개(${scaledDmg} DMG) → 조약돌 5개(${Math.round(scaledDmg * 0.45)} DMG) · ${scaledCd}s CD`,
      };
    }
  }
}

export const PASSIVE_SKILLS: PassiveSkillDefinition[] = [
  {
    id: 'absorptionSponge',
    name: '흡수 스펀지',
    descPerLevel: '처치 누적 시 최대 HP 회복 (Lv.5+: 이속 +25% 버프 · 최대 Lv.50)',
    maxLevel: MAX_COMMON_SKILL_LEVEL,
    color: '#4ade80',
    icon: '🧽',
  },
  {
    id: 'twinCrystal',
    name: '쌍둥이 수정',
    descPerLevel: '액티브 스킬 즉시 2연발 확률 (Lv.1: 8% → Lv.50: 75%)',
    maxLevel: MAX_COMMON_SKILL_LEVEL,
    color: '#c084fc',
    icon: '💎',
  },
  {
    id: 'huntersEye',
    name: '사냥꾼의 눈',
    descPerLevel: '빈사 적 추가 피해 (최대 Lv.50 무한 성장)',
    maxLevel: MAX_COMMON_SKILL_LEVEL,
    color: '#ef4444',
    icon: '🎯',
  },
  {
    id: 'clockworkWatch',
    name: '태엽 시계',
    descPerLevel: '쿨타임 감소(최대 -65%) & 획득 반경 증가 (최대 Lv.50)',
    maxLevel: MAX_COMMON_SKILL_LEVEL,
    color: '#facc15',
    icon: '⌚',
  },
  // ── 8 New Unlockable Shop Passive Relics ──
  {
    id: 'heavyPurse',
    name: '무거운 주머니',
    descPerLevel: '보유 1,000G당 치명타 +1% (Lv.1 +10% → Lv.50 +35%)',
    maxLevel: MAX_COMMON_SKILL_LEVEL,
    color: '#facc15',
    icon: '💰',
    isShopSkill: true,
  },
  {
    id: 'lightFootsteps',
    name: '가벼운 발걸음',
    descPerLevel: '이동 중 이속 +4% & 쿨타임 -2% (Lv.50: +35%/-25%)',
    maxLevel: MAX_COMMON_SKILL_LEVEL,
    color: '#34d399',
    icon: '🪶',
    isShopSkill: true,
  },
  {
    id: 'thickShell',
    name: '두꺼운 점액 껍질',
    descPerLevel: '최대 HP +20 & 받는 피해 감소 (Lv.50: -35%)',
    maxLevel: MAX_COMMON_SKILL_LEVEL,
    color: '#60a5fa',
    icon: '🛡️',
    isShopSkill: true,
  },
  {
    id: 'thornBody',
    name: '날카로운 가시 몸통',
    descPerLevel: '접촉 피해 반사 & 넉백 (Lv.1 25% → Lv.50 180%)',
    maxLevel: MAX_COMMON_SKILL_LEVEL,
    color: '#fb7185',
    icon: '🌵',
    isShopSkill: true,
  },
  {
    id: 'precisionLens',
    name: '정밀 조준 렌즈',
    descPerLevel: '투사체 속도 & 사거리 증가 (Lv.50: +80%)',
    maxLevel: MAX_COMMON_SKILL_LEVEL,
    color: '#38bdf8',
    icon: '🔭',
    isShopSkill: true,
  },
  {
    id: 'gemAppraiser',
    name: '보석 감정사의 눈',
    descPerLevel: 'XP/골드 획득량 & 상자 골드 증가 (Lv.50: +75%)',
    maxLevel: MAX_COMMON_SKILL_LEVEL,
    color: '#c084fc',
    icon: '🔮',
    isShopSkill: true,
  },
  {
    id: 'crisisInstinct',
    name: '위기 극복 본능',
    descPerLevel: '체력 35% 미만 시 공속/이속 급증 (Lv.50: +65%)',
    maxLevel: MAX_COMMON_SKILL_LEVEL,
    color: '#f87171',
    icon: '❤️‍🔥',
    isShopSkill: true,
  },
  {
    id: 'comboRhythm',
    name: '연속 타격 리듬',
    descPerLevel: '같은 적 연속 타격당 +2% 피해 (Lv.1 5스택 → Lv.50 20스택)',
    maxLevel: MAX_COMMON_SKILL_LEVEL,
    color: '#fbbf24',
    icon: '🎵',
    isShopSkill: true,
  },
];

export function getHealingRingHeal(level: number): number {
  const lv = Math.max(1, Math.min(MAX_COMMON_SKILL_LEVEL, Math.floor(level)));
  if (lv <= 10) {
    return Math.min(5, Math.round(2 + (lv - 1) * (3 / 9)));
  }
  return Math.min(10, Math.round(5 + (lv - 10) * (5 / 40)));
}

export function getAbsorptionSpongeStats(level: number): { reqKills: number; healPct: number; boostSec: number } {
  const lv = Math.max(1, Math.min(MAX_COMMON_SKILL_LEVEL, level));
  if (lv <= 5) {
    return {
      reqKills: [20, 17, 14, 11, 8][lv - 1],
      healPct: [0.02, 0.03, 0.04, 0.05, 0.06][lv - 1],
      boostSec: lv === 5 ? 3 : 0,
    };
  }
  return {
    reqKills: Math.max(4, 8 - Math.floor((lv - 5) / 8)),
    healPct: Math.min(0.14, 0.06 + (lv - 5) * 0.002),
    boostSec: Math.min(5, 3 + (lv - 5) * 0.05),
  };
}

export function getTwinCrystalChance(level: number): number {
  const lv = Math.max(1, Math.min(MAX_COMMON_SKILL_LEVEL, level));
  if (lv <= 5) return [0.08, 0.14, 0.2, 0.26, 0.32][lv - 1];
  return Math.min(0.75, 0.32 + (lv - 5) * 0.01);
}

export function getHuntersEyeStats(level: number): { threshold: number; bonus: number } {
  const lv = Math.max(1, Math.min(MAX_COMMON_SKILL_LEVEL, level));
  if (lv <= 5) {
    return {
      threshold: [0.3, 0.35, 0.4, 0.45, 0.5][lv - 1],
      bonus: [0.12, 0.22, 0.33, 0.44, 0.55][lv - 1],
    };
  }
  return {
    threshold: Math.min(0.65, 0.5 + (lv - 5) * 0.004),
    bonus: 0.55 + (lv - 5) * 0.12, // +12% per level past Lv.5!
  };
}

export function getClockworkStats(level: number): { cdr: number; pickupBonus: number } {
  const lv = Math.max(1, Math.min(MAX_COMMON_SKILL_LEVEL, level));
  if (lv <= 5) {
    return { cdr: lv * 0.05, pickupBonus: lv * 0.15 };
  }
  return {
    cdr: Math.min(0.65, 0.25 + (lv - 5) * 0.012),
    pickupBonus: Math.min(2.2, 0.75 + (lv - 5) * 0.04),
  };
}

export function getHeavyPurseStats(level: number): { critCap: number; perThousand: number } {
  const lv = Math.max(1, Math.min(MAX_COMMON_SKILL_LEVEL, level));
  return {
    perThousand: 0.01 + (lv - 1) * 0.0005,
    critCap: Math.min(0.35, 0.10 + (lv - 1) * (0.25 / 49)),
  };
}

export function getLightFootstepsStats(level: number): { moveSpdBonus: number; cdrWhileMoving: number } {
  const lv = Math.max(1, Math.min(MAX_COMMON_SKILL_LEVEL, level));
  return {
    moveSpdBonus: Math.min(0.35, 0.04 + (lv - 1) * (0.31 / 49)),
    cdrWhileMoving: Math.min(0.25, 0.02 + (lv - 1) * (0.23 / 49)),
  };
}

export function getThickShellStats(level: number): { maxHpBonus: number; dmgReduce: number } {
  const lv = Math.max(1, Math.min(MAX_COMMON_SKILL_LEVEL, level));
  return {
    maxHpBonus: lv * 20,
    dmgReduce: Math.min(0.35, 0.02 + (lv - 1) * (0.33 / 49)),
  };
}

export function getThornBodyStats(level: number): { reflectMult: number; knockback: number } {
  const lv = Math.max(1, Math.min(MAX_COMMON_SKILL_LEVEL, level));
  return {
    reflectMult: Math.min(1.8, 0.25 + (lv - 1) * (1.55 / 49)),
    knockback: Math.min(48, 18 + lv * 0.6),
  };
}

export function getPrecisionLensStats(level: number): { bonus: number } {
  const lv = Math.max(1, Math.min(MAX_COMMON_SKILL_LEVEL, level));
  return {
    bonus: Math.min(0.8, 0.06 + (lv - 1) * (0.74 / 49)),
  };
}

export function getGemAppraiserStats(level: number): { xpGoldBonus: number; chestGoldBonus: number } {
  const lv = Math.max(1, Math.min(MAX_COMMON_SKILL_LEVEL, level));
  return {
    xpGoldBonus: Math.min(0.6, 0.05 + (lv - 1) * (0.55 / 49)),
    chestGoldBonus: Math.min(0.75, 0.08 + (lv - 1) * (0.67 / 49)),
  };
}

export function getCrisisInstinctStats(level: number): { bonus: number } {
  const lv = Math.max(1, Math.min(MAX_COMMON_SKILL_LEVEL, level));
  return {
    bonus: Math.min(0.65, 0.08 + (lv - 1) * (0.57 / 49)),
  };
}

export function getComboRhythmStats(level: number): { maxStacks: number; perStack: number } {
  const lv = Math.max(1, Math.min(MAX_COMMON_SKILL_LEVEL, level));
  return {
    maxStacks: Math.min(20, Math.round(5 + (lv - 1) * (15 / 49))),
    perStack: 0.02 + Math.min(0.015, (lv - 1) * 0.0003),
  };
}

export const getPassiveLevelDesc = (id: PassiveSkillId, level: number): string => {
  switch (id) {
    case 'absorptionSponge': {
      const s = getAbsorptionSpongeStats(level);
      const pct = Math.round(s.healPct * 100);
      return s.boostSec > 0
        ? `${s.reqKills}처치당 최대 HP ${pct}% 회복 + ${s.boostSec.toFixed(1)}s 이속 +25%`
        : `${s.reqKills}처치당 최대 HP ${pct}% 회복`;
    }
    case 'twinCrystal': {
      const pct = Math.round(getTwinCrystalChance(level) * 100);
      return `액티브 스킬 발동 시 ${pct}% 확률로 즉시 2연속 시전`;
    }
    case 'huntersEye': {
      const s = getHuntersEyeStats(level);
      return `체력 ${Math.round(s.threshold * 100)}% 미만 적에게 피해 +${Math.round(s.bonus * 100)}%`;
    }
    case 'clockworkWatch': {
      const s = getClockworkStats(level);
      return `전체 쿨타임 -${Math.round(s.cdr * 100)}% · 획득 반경 +${Math.round(s.pickupBonus * 100)}%`;
    }
    case 'heavyPurse': {
      const s = getHeavyPurseStats(level);
      return `1,000G당 치명타 +${(s.perThousand * 100).toFixed(1)}% (상한 +${Math.round(s.critCap * 100)}%)`;
    }
    case 'lightFootsteps': {
      const s = getLightFootstepsStats(level);
      return `이동 중 이속 +${Math.round(s.moveSpdBonus * 100)}% · 쿨타임 -${Math.round(s.cdrWhileMoving * 100)}%`;
    }
    case 'thickShell': {
      const s = getThickShellStats(level);
      return `최대 HP +${s.maxHpBonus} · 받는 피해 -${Math.round(s.dmgReduce * 100)}%`;
    }
    case 'thornBody': {
      const s = getThornBodyStats(level);
      return `접촉 피해 ${Math.round(s.reflectMult * 100)}% 반사 + 넉백`;
    }
    case 'precisionLens': {
      const s = getPrecisionLensStats(level);
      return `투사체 속도 & 사거리 +${Math.round(s.bonus * 100)}%`;
    }
    case 'gemAppraiser': {
      const s = getGemAppraiserStats(level);
      return `XP/골드 +${Math.round(s.xpGoldBonus * 100)}% · 상자 골드 +${Math.round(s.chestGoldBonus * 100)}%`;
    }
    case 'crisisInstinct': {
      const s = getCrisisInstinctStats(level);
      return `HP 35% 미만 시 공속/이속 +${Math.round(s.bonus * 100)}%`;
    }
    case 'comboRhythm': {
      const s = getComboRhythmStats(level);
      return `연속 타격당 +${(s.perStack * 100).toFixed(1)}% (최대 ${s.maxStacks}스택)`;
    }
  }
};

export const PASSIVE_SKILL_MAP: Record<PassiveSkillId, PassiveSkillDefinition> = PASSIVE_SKILLS.reduce(
  (acc, s) => {
    acc[s.id] = s;
    return acc;
  },
  {} as Record<PassiveSkillId, PassiveSkillDefinition>
);

export const DECK_ACTIVE_LIMIT = 6;
export const DECK_PASSIVE_LIMIT = 4;

export const DEFAULT_DECK_ACTIVES: ActiveSkillId[] = ACTIVE_SKILLS.filter((s) => !s.isShopSkill)
  .slice(0, DECK_ACTIVE_LIMIT)
  .map((s) => s.id);

export const DEFAULT_DECK_PASSIVES: PassiveSkillId[] = PASSIVE_SKILLS.filter((s) => !s.isShopSkill)
  .slice(0, DECK_PASSIVE_LIMIT)
  .map((s) => s.id);

export const SHOP_SKILL_IDS: SkillId[] = [
  ...ACTIVE_SKILLS.filter((s) => s.isShopSkill).map((s) => s.id),
  ...PASSIVE_SKILLS.filter((s) => s.isShopSkill).map((s) => s.id),
];

export function isSkillShopLocked(id: SkillId, save: SaveData): boolean {
  if (!SHOP_SKILL_IDS.includes(id)) return false;
  return !save.unlockedShopSkills.includes(id);
}

/**
 * Duplicate bonus: +3% permanent base potency per duplicate, up to +30% (10 dupes).
 */
export function getSkillDuplicateBonus(save: SaveData, id: SkillId): number {
  const dupes = Math.max(0, Math.min(MAX_SKILL_DUPLICATES, save.skillDuplicates[id] ?? 0));
  return dupes * 0.03;
}

export function getSkillDuplicateMult(save: SaveData, id: SkillId): number {
  return 1 + getSkillDuplicateBonus(save, id);
}

export const GOLD_UPGRADES: UpgradeDefinition[] = [
  {
    key: 'attack',
    name: '공격력 강화',
    desc: '레벨당 기본 피해량 +4%',
    baseCost: 300,
    costStep: 180,
    maxLevel: 30,
    formatBonus: (lv) => `+${lv * 4}%`,
  },
  {
    key: 'maxHp',
    name: '최대 체력 강화',
    desc: '레벨당 최대 체력 +15',
    baseCost: 300,
    costStep: 180,
    maxLevel: 30,
    formatBonus: (lv) => `+${lv * 15} HP`,
  },
  {
    key: 'attackSpeed',
    name: '공격 속도 강화',
    desc: '레벨당 쿨타임 -2% (최대 -30%)',
    baseCost: 450,
    costStep: 270,
    maxLevel: 15,
    formatBonus: (lv) => `-${Math.min(30, lv * 2)}% CD`,
  },
  {
    key: 'crit',
    name: '치명타 강화',
    desc: '레벨당 치명타 확률 +2% (최대 50%, 피해 200%)',
    baseCost: 450,
    costStep: 270,
    maxLevel: 25,
    formatBonus: (lv) => `${Math.min(50, lv * 2)}%`,
  },
  {
    key: 'goldGain',
    name: '골드 획득량 강화',
    desc: '레벨당 골드 획득량 +8%',
    baseCost: 400,
    costStep: 240,
    maxLevel: 25,
    formatBonus: (lv) => `+${lv * 8}%`,
  },
];

export const getUpgradeCost = (key: UpgradeKey, currentLevel: number): number => {
  const def = GOLD_UPGRADES.find((u) => u.key === key)!;
  return def.baseCost + currentLevel * def.costStep;
};
