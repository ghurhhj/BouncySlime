import { ActiveSkillId, PassiveSkillId, SaveData, SkillId, SlimeId, StageId } from '../types/game';
import { SLIME_MAP } from '../data/slimes';
import {
  ACTIVE_SKILL_MAP,
  DECK_ACTIVE_LIMIT,
  DECK_PASSIVE_LIMIT,
  DEFAULT_DECK_ACTIVES,
  DEFAULT_DECK_PASSIVES,
  PASSIVE_SKILL_MAP,
  SHOP_SKILL_IDS,
} from '../data/skills';

const STORAGE_KEY = 'slime_survivor_save_v1';

export const DEFAULT_SAVE: SaveData = {
  version: 1,
  gold: 0,
  unlockedSlimes: ['jelly'],
  selectedSlime: 'jelly',
  unlockedStages: [1],
  selectedStage: 1,
  selectedDifficulty: 'NORMAL',
  upgrades: {
    attack: 0,
    maxHp: 0,
    attackSpeed: 0,
    crit: 0,
    goldGain: 0,
  },
  stats: {
    stage1BossHalfHpClear: false,
    stage2BossLowHitClear: false,
    stage3BossClear: false,
    golemBoss10sClear: false,
    vampireNoHealClear: false,
    ninjaStage4LowHitClear: false,
    frostQueenClear: false,
    voidBossClear: false,
    projectilesEvadedOrDestroyed: 0,
    fallenKnightsDefeated: 0,
    totalKills: 0,
    totalRuns: 0,
    maxRunKills: 0,
  },
  muted: false,
  settings: {
    bgmVolume: 70,
    sfxVolume: 80,
    screenShake: true,
    showDamageNumbers: true,
  },
  unlockedShopSkills: [],
  skillDuplicates: {},
  deckActives: [...DEFAULT_DECK_ACTIVES],
  deckPassives: [...DEFAULT_DECK_PASSIVES],
  lastResetAck: 0,
};

export function createFreshStarterSave(
  prev?: Pick<SaveData, 'muted' | 'settings'>,
  resetAckTimestamp = Date.now()
): SaveData {
  const fresh = structuredClone(DEFAULT_SAVE);
  if (prev) {
    fresh.muted = prev.muted;
    fresh.settings = { ...prev.settings };
  }
  fresh.lastResetAck = resetAckTimestamp;
  return fresh;
}

export function mergeWithDefault(raw: Partial<SaveData> | null): SaveData {
  if (!raw || typeof raw !== 'object') return structuredClone(DEFAULT_SAVE);

  const rawEvaded = Math.max(0, raw.stats?.projectilesEvadedOrDestroyed ?? 0);
  const unlockedSlimes = (() => {
    const base: SlimeId[] = ['jelly'];
    if (Array.isArray(raw.unlockedSlimes)) {
      for (const id of raw.unlockedSlimes) {
        if (typeof id !== 'string' || !(id in SLIME_MAP)) continue;
        if (!base.includes(id as SlimeId)) {
          base.push(id as SlimeId);
        }
      }
    }
    return base;
  })();

  const selectedSlime: SlimeId =
    raw.selectedSlime &&
    SLIME_MAP[raw.selectedSlime] &&
    unlockedSlimes.includes(raw.selectedSlime)
      ? raw.selectedSlime
      : 'jelly';

  const unlockedStages: StageId[] =
    Array.isArray(raw.unlockedStages) && raw.unlockedStages.length > 0
      ? Array.from(
          new Set([
            1 as StageId,
            ...raw.unlockedStages.filter(
              (id): id is StageId => typeof id === 'number' && id >= 1 && id <= 12
            ),
          ])
        ).sort((a, b) => a - b)
      : [1];

  const selectedStage: StageId =
    raw.selectedStage &&
    raw.selectedStage >= 1 &&
    raw.selectedStage <= 12 &&
    unlockedStages.includes(raw.selectedStage)
      ? raw.selectedStage
      : 1;

  return {
    version: 1,
    gold:
      typeof raw.gold === 'number' && Number.isFinite(raw.gold)
        ? Math.max(0, Math.floor(raw.gold))
        : 0,
    unlockedSlimes,
    selectedSlime,
    unlockedStages,
    selectedStage,
    selectedDifficulty:
      raw.selectedDifficulty &&
      ['EASY', 'NORMAL', 'HARD', 'NIGHTMARE'].includes(raw.selectedDifficulty)
        ? raw.selectedDifficulty
        : 'NORMAL',
    upgrades: {
      attack: Math.max(0, Math.min(30, raw.upgrades?.attack ?? 0)),
      maxHp: Math.max(0, Math.min(30, raw.upgrades?.maxHp ?? 0)),
      attackSpeed: Math.max(0, Math.min(15, raw.upgrades?.attackSpeed ?? 0)),
      crit: Math.max(0, Math.min(25, raw.upgrades?.crit ?? 0)),
      goldGain: Math.max(0, Math.min(25, raw.upgrades?.goldGain ?? 0)),
    },
    stats: {
      stage1BossHalfHpClear: Boolean(raw.stats?.stage1BossHalfHpClear),
      stage2BossLowHitClear: Boolean(raw.stats?.stage2BossLowHitClear),
      stage3BossClear: Boolean(raw.stats?.stage3BossClear),
      golemBoss10sClear: Boolean(raw.stats?.golemBoss10sClear),
      vampireNoHealClear: Boolean(raw.stats?.vampireNoHealClear),
      ninjaStage4LowHitClear: Boolean(raw.stats?.ninjaStage4LowHitClear),
      frostQueenClear: Boolean(raw.stats?.frostQueenClear),
      voidBossClear: Boolean(raw.stats?.voidBossClear),
      projectilesEvadedOrDestroyed: rawEvaded,
      fallenKnightsDefeated: Math.max(0, raw.stats?.fallenKnightsDefeated ?? 0),
      totalKills: Math.max(0, raw.stats?.totalKills ?? 0),
      totalRuns: Math.max(0, raw.stats?.totalRuns ?? 0),
      maxRunKills: Math.max(0, raw.stats?.maxRunKills ?? 0),
    },
    muted: Boolean(raw.muted),
    settings: {
      bgmVolume:
        typeof raw.settings?.bgmVolume === 'number' && Number.isFinite(raw.settings.bgmVolume)
          ? Math.max(0, Math.min(100, Math.round(raw.settings.bgmVolume / 10) * 10))
          : 70,
      sfxVolume:
        typeof raw.settings?.sfxVolume === 'number' && Number.isFinite(raw.settings.sfxVolume)
          ? Math.max(0, Math.min(100, Math.round(raw.settings.sfxVolume / 10) * 10))
          : 80,
      screenShake: raw.settings?.screenShake !== undefined ? Boolean(raw.settings.screenShake) : true,
      showDamageNumbers:
        raw.settings?.showDamageNumbers !== undefined ? Boolean(raw.settings.showDamageNumbers) : true,
    },
    unlockedShopSkills: Array.isArray(raw.unlockedShopSkills)
      ? Array.from(
          new Set(raw.unlockedShopSkills.filter((id): id is SkillId => typeof id === 'string'))
        )
      : [],
    skillDuplicates: (() => {
      const out: Partial<Record<SkillId, number>> = {};
      if (raw.skillDuplicates && typeof raw.skillDuplicates === 'object') {
        for (const [k, v] of Object.entries(raw.skillDuplicates)) {
          if (typeof v === 'number' && Number.isFinite(v) && v > 0) {
            out[k as SkillId] = Math.max(0, Math.min(10, Math.floor(v)));
          }
        }
      }
      return out;
    })(),
    deckActives: (() => {
      const unlockedSet = new Set(
        Array.isArray(raw.unlockedShopSkills)
          ? raw.unlockedShopSkills.filter((id): id is SkillId => typeof id === 'string')
          : []
      );
      if (!Array.isArray(raw.deckActives)) return [...DEFAULT_DECK_ACTIVES];
      return Array.from(
        new Set(
          raw.deckActives.filter(
            (id): id is ActiveSkillId =>
              typeof id === 'string' &&
              id in ACTIVE_SKILL_MAP &&
              (!SHOP_SKILL_IDS.includes(id as SkillId) || unlockedSet.has(id as SkillId))
          )
        )
      ).slice(0, DECK_ACTIVE_LIMIT);
    })(),
    deckPassives: (() => {
      const unlockedSet = new Set(
        Array.isArray(raw.unlockedShopSkills)
          ? raw.unlockedShopSkills.filter((id): id is SkillId => typeof id === 'string')
          : []
      );
      if (!Array.isArray(raw.deckPassives)) return [...DEFAULT_DECK_PASSIVES];
      return Array.from(
        new Set(
          raw.deckPassives.filter(
            (id): id is PassiveSkillId =>
              typeof id === 'string' &&
              id in PASSIVE_SKILL_MAP &&
              (!SHOP_SKILL_IDS.includes(id as SkillId) || unlockedSet.has(id as SkillId))
          )
        )
      ).slice(0, DECK_PASSIVE_LIMIT);
    })(),
    lastResetAck:
      typeof raw.lastResetAck === 'number' && Number.isFinite(raw.lastResetAck)
        ? raw.lastResetAck
        : 0,
  };
}

export function loadSaveData(): SaveData {
  try {
    const str = localStorage.getItem(STORAGE_KEY);
    if (!str) return structuredClone(DEFAULT_SAVE);
    return mergeWithDefault(JSON.parse(str));
  } catch {
    return structuredClone(DEFAULT_SAVE);
  }
}

export function persistSaveData(data: SaveData): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
  } catch {
    // Ignore storage quota errors gracefully
  }
}

export function checkAutoUnlocks(save: SaveData): { nextSave: SaveData; unlocked: SlimeId[] } {
  const next = structuredClone(save);
  const unlocked: SlimeId[] = [];
  const add = (id: SlimeId) => {
    if (!next.unlockedSlimes.includes(id)) {
      next.unlockedSlimes.push(id);
      unlocked.push(id);
    }
  };
  if (next.stats.stage1BossHalfHpClear) add('alchemist');
  if (next.stats.golemBoss10sClear) add('golem');
  if (next.stats.projectilesEvadedOrDestroyed >= 30) add('mirror');
  if (next.stats.fallenKnightsDefeated >= 50) add('necro');
  if (next.stats.vampireNoHealClear) add('vampire');
  if (next.stats.ninjaStage4LowHitClear) add('ninja');
  if (next.stats.frostQueenClear) add('thunder');
  if (next.stats.voidBossClear || next.gold >= 50000) add('chrono');
  return { nextSave: next, unlocked };
}
