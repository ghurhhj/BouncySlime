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
const OBFUSCATE_KEY = 'SLIME_CORE_2026';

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
    projectilesEvadedOrDestroyed: 0,
    fallenKnightsDefeated: 0,
    totalKills: 0,
    totalRuns: 0,
  },
  muted: false,
  settings: {
    bgmVolume: 70,
    sfxVolume: 80,
    screenShake: true,
    showDamageNumbers: true,
    lowSpecMode: false,
  },
  unlockedShopSkills: [],
  skillDuplicates: {},
  deckActives: [...DEFAULT_DECK_ACTIVES],
  deckPassives: [...DEFAULT_DECK_PASSIVES],
};

function mergeWithDefault(raw: Partial<SaveData> | null): SaveData {
  if (!raw || typeof raw !== 'object') return structuredClone(DEFAULT_SAVE);
  return {
    version: 1,
    gold: typeof raw.gold === 'number' && Number.isFinite(raw.gold) ? Math.max(0, Math.floor(raw.gold)) : 0,
    unlockedSlimes: Array.isArray(raw.unlockedSlimes) && raw.unlockedSlimes.length > 0
      ? Array.from(new Set(['jelly' as SlimeId, ...raw.unlockedSlimes]))
      : ['jelly'],
    selectedSlime: raw.selectedSlime && SLIME_MAP[raw.selectedSlime] ? raw.selectedSlime : 'jelly',
    unlockedStages: Array.isArray(raw.unlockedStages) && raw.unlockedStages.length > 0
      ? Array.from(
          new Set([
            1 as StageId,
            ...raw.unlockedStages.filter((id): id is StageId => typeof id === 'number' && id >= 1 && id <= 8),
          ])
        ).sort((a, b) => a - b)
      : [1],
    selectedStage: raw.selectedStage && raw.selectedStage >= 1 && raw.selectedStage <= 8 ? raw.selectedStage : 1,
    selectedDifficulty: raw.selectedDifficulty && ['EASY', 'NORMAL', 'HARD', 'NIGHTMARE'].includes(raw.selectedDifficulty)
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
      projectilesEvadedOrDestroyed: Math.max(0, raw.stats?.projectilesEvadedOrDestroyed ?? 0),
      fallenKnightsDefeated: Math.max(0, raw.stats?.fallenKnightsDefeated ?? 0),
      totalKills: Math.max(0, raw.stats?.totalKills ?? 0),
      totalRuns: Math.max(0, raw.stats?.totalRuns ?? 0),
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
      lowSpecMode: raw.settings?.lowSpecMode !== undefined ? Boolean(raw.settings.lowSpecMode) : false,
    },
    unlockedShopSkills: Array.isArray(raw.unlockedShopSkills)
      ? Array.from(new Set(raw.unlockedShopSkills.filter((id): id is SkillId => typeof id === 'string')))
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
    // Trigger modular Firebase Cloud Sync hook (stub)
    void syncSaveToCloudStub(data);
  } catch {
    // Ignore storage quota errors gracefully
  }
}

function xorString(input: string, key: string): string {
  let out = '';
  for (let i = 0; i < input.length; i++) {
    out += String.fromCharCode(input.charCodeAt(i) ^ key.charCodeAt(i % key.length));
  }
  return out;
}

export function computeChecksum(payload: string): string {
  let hash = 2166136261;
  for (let i = 0; i < payload.length; i++) {
    hash ^= payload.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0).toString(16).padStart(8, '0');
}

export function exportSaveCode(data: SaveData): string {
  const json = JSON.stringify(data);
  const checksum = computeChecksum(json);
  const packed = `${checksum}|${json}`;
  const xored = xorString(packed, OBFUSCATE_KEY);
  const bytes = new TextEncoder().encode(xored);
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return `SS1:${btoa(binary)}`;
}

export function importSaveCode(code: string): { ok: true; data: SaveData } | { ok: false; error: string } {
  try {
    const trimmed = code.trim();
    if (!trimmed.startsWith('SS1:')) {
      return { ok: false, error: '올바른 세이브 코드 형식(SS1:...)이 아닙니다.' };
    }
    const b64 = trimmed.slice(4);
    const binary = atob(b64);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
      bytes[i] = binary.charCodeAt(i);
    }
    const xored = new TextDecoder().decode(bytes);
    const packed = xorString(xored, OBFUSCATE_KEY);
    const sep = packed.indexOf('|');
    if (sep === -1) return { ok: false, error: '손상된 세이브 코드입니다.' };
    const checksum = packed.slice(0, sep);
    const json = packed.slice(sep + 1);
    if (computeChecksum(json) !== checksum) {
      return { ok: false, error: '체크섬이 일치하지 않습니다. 코드가 변경되었거나 손상되었습니다.' };
    }
    const parsed = JSON.parse(json) as Partial<SaveData>;
    return { ok: true, data: mergeWithDefault(parsed) };
  } catch {
    return { ok: false, error: '세이브 코드를 해독할 수 없습니다.' };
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
  if (next.stats.stage2BossLowHitClear) add('golem');
  if (next.stats.projectilesEvadedOrDestroyed >= 30) add('mirror');
  if (next.stats.fallenKnightsDefeated >= 50) add('necro');
  return { nextSave: next, unlocked };
}

/**
 * Modular Firebase Cloud Sync Hook Stub.
 * Replace this body with Firestore setDoc/getDoc when cloud sync is enabled.
 */
export async function syncSaveToCloudStub(_data: SaveData): Promise<{ synced: boolean }> {
  return { synced: false };
}
