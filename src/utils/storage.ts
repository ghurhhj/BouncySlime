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

// 모든 오프라인 유저까지 강제 초기화하려면 이 숫자를 1씩 올려서 배포하세요
export const GLOBAL_WIPE_VERSION = 1;

const STORAGE_KEY = 'slime_survivor_save_v1';
const SAVE_CODE_KEY = 'slime_survivor_save_code_v1';
const SAVE_CODE_PREFIX = 'SLIME1:';

const KEYVAL_APP_KEY = 'bouncyslime2026dh';
const KEYVAL_KEY = 'wipeEpoch';
const KEYVAL_GET_URL = `https://keyvalue.immanuel.co/api/KeyVal/GetValue/${KEYVAL_APP_KEY}/${KEYVAL_KEY}`;
const KEYVAL_UPDATE_URL = `https://keyvalue.immanuel.co/api/KeyVal/UpdateValue/${KEYVAL_APP_KEY}/${KEYVAL_KEY}`;
const WIPE_FETCH_TIMEOUT_MS = 4500;

let cachedRemoteWipeEpoch = 0;

export function getCachedRemoteWipeEpoch(): number {
  return cachedRemoteWipeEpoch;
}

export function setCachedRemoteWipeEpoch(epoch: number): void {
  if (typeof epoch === 'number' && Number.isFinite(epoch) && epoch >= 1) {
    cachedRemoteWipeEpoch = Math.max(cachedRemoteWipeEpoch, Math.floor(epoch));
  }
}

function parseEpochValue(rawText: string): number {
  const trimmed = rawText.trim();
  if (!trimmed || trimmed === 'null' || trimmed === '""') return 1;
  try {
    const parsed = JSON.parse(trimmed) as unknown;
    if (typeof parsed === 'number' && Number.isFinite(parsed) && parsed >= 1) {
      return Math.floor(parsed);
    }
    if (typeof parsed === 'string') {
      const inner = parsed.trim();
      if (!inner) return 1;
      const num = Number(inner);
      if (Number.isFinite(num) && num >= 1) return Math.floor(num);
      const innerObj = JSON.parse(inner) as { epoch?: unknown } | null;
      if (typeof innerObj?.epoch === 'number' && Number.isFinite(innerObj.epoch) && innerObj.epoch >= 1) {
        return Math.floor(innerObj.epoch);
      }
    }
    if (parsed && typeof parsed === 'object' && 'epoch' in parsed) {
      const epoch = (parsed as { epoch?: unknown }).epoch;
      if (typeof epoch === 'number' && Number.isFinite(epoch) && epoch >= 1) {
        return Math.floor(epoch);
      }
    }
  } catch {
    const num = Number(trimmed.replace(/^"|"$/g, ''));
    if (Number.isFinite(num) && num >= 1) return Math.floor(num);
  }
  return 1;
}

async function fetchWithTimeout(
  url: string,
  init?: RequestInit,
  timeoutMs = WIPE_FETCH_TIMEOUT_MS
): Promise<Response> {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, {
      ...init,
      cache: 'no-store',
      signal: controller.signal,
    });
  } finally {
    window.clearTimeout(timer);
  }
}

async function tryReadApiWipe(): Promise<number | null> {
  try {
    const res = await fetchWithTimeout(`/api/wipe?t=${Date.now()}`, { method: 'GET' });
    if (res.status === 404 || !res.ok) return null;
    const ct = res.headers.get('content-type') ?? '';
    if (!ct.includes('application/json')) return null;
    const data = (await res.json()) as { ok?: boolean; epoch?: unknown } | null;
    if (!data?.ok || typeof data.epoch !== 'number' || !Number.isFinite(data.epoch)) return null;
    return Math.max(1, Math.floor(data.epoch));
  } catch {
    return null;
  }
}

async function readKeyValFallback(): Promise<number | null> {
  try {
    const res = await fetchWithTimeout(`${KEYVAL_GET_URL}?t=${Date.now()}`, { method: 'GET' });
    if (!res.ok) return null;
    const text = await res.text();
    if (text.trim().startsWith('<')) return null;
    return parseEpochValue(text);
  } catch {
    return null;
  }
}

export async function fetchGlobalWipeEpoch(): Promise<number | null> {
  // Primary: same-origin Vercel serverless endpoint (/api/wipe)
  const apiEpoch = await tryReadApiWipe();
  if (apiEpoch !== null) {
    setCachedRemoteWipeEpoch(apiEpoch);
    return apiEpoch;
  }
  // Automatic fallback: direct persistent KeyVal store (for AI Studio preview where /api isn't mounted)
  const fallbackEpoch = await readKeyValFallback();
  if (fallbackEpoch !== null) {
    setCachedRemoteWipeEpoch(fallbackEpoch);
    return fallbackEpoch;
  }
  return null;
}

export async function incrementGlobalWipeEpoch(): Promise<
  | { ok: true; newEpoch: number; oldEpoch: number; via: 'api' | 'fallback' }
  | { ok: false; error: string }
> {
  const knownOld = Math.max(cachedRemoteWipeEpoch, 1);

  // Primary: same-origin POST /api/wipe
  try {
    const res = await fetchWithTimeout(`/api/wipe?t=${Date.now()}`, { method: 'POST' });
    const ct = res.headers.get('content-type') ?? '';
    if (res.ok && ct.includes('application/json')) {
      const data = (await res.json()) as {
        ok?: boolean;
        epoch?: unknown;
        previousEpoch?: unknown;
        error?: string;
      } | null;
      if (data?.ok && typeof data.epoch === 'number' && Number.isFinite(data.epoch)) {
        const newEpoch = Math.max(1, Math.floor(data.epoch));
        const oldEpoch =
          typeof data.previousEpoch === 'number' && Number.isFinite(data.previousEpoch)
            ? Math.max(1, Math.floor(data.previousEpoch))
            : Math.max(1, newEpoch - 1);
        setCachedRemoteWipeEpoch(newEpoch);
        return { ok: true, newEpoch, oldEpoch, via: 'api' };
      }
      if (data?.ok === false && data.error) {
        return { ok: false, error: `초기화 서버 오류: ${data.error}` };
      }
    }
    // Only fall back on 404 or non-JSON HTML (e.g. SPA fallback in AI Studio preview)
    const shouldFallback =
      res.status === 404 || res.status === 405 || !ct.includes('application/json');
    if (!shouldFallback) {
      return {
        ok: false,
        error: `초기화 서버 응답 오류 (HTTP ${res.status}). 네트워크 상태를 확인해 주세요.`,
      };
    }
  } catch {
    // Fall through to KeyVal fallback check
  }

  // Fallback: direct persistent KeyVal store with read-after-write verification
  try {
    const current = await readKeyValFallback();
    if (current === null) {
      return {
        ok: false,
        error: '글로벌 초기화 서버에 연결할 수 없습니다. 네트워크 상태를 확인 후 다시 시도하세요.',
      };
    }
    const nextEpoch = Math.max(current, knownOld) + 1;
    const writeRes = await fetchWithTimeout(
      `${KEYVAL_UPDATE_URL}/${encodeURIComponent(String(nextEpoch))}`,
      { method: 'POST' }
    );
    if (!writeRes.ok) {
      return {
        ok: false,
        error: `원격 초기화 저장 실패 (HTTP ${writeRes.status})`,
      };
    }
    const verified = await readKeyValFallback();
    if (verified === null || verified < nextEpoch) {
      return {
        ok: false,
        error: '원격 초기화 반영 검증에 실패했습니다. 잠시 후 다시 시도하세요.',
      };
    }
    setCachedRemoteWipeEpoch(verified);
    return { ok: true, newEpoch: verified, oldEpoch: current, via: 'fallback' };
  } catch {
    return {
      ok: false,
      error: '네트워크 오류 또는 시간 초과로 글로벌 초기화가 반영되지 않았습니다.',
    };
  }
}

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
  wipeVersion: GLOBAL_WIPE_VERSION,
};

export function createFreshStarterSave(
  prev?: Pick<SaveData, 'muted' | 'settings'>,
  wipeVersion = GLOBAL_WIPE_VERSION,
  lastWipeEpoch?: number
): SaveData {
  const fresh = structuredClone(DEFAULT_SAVE);
  if (prev) {
    fresh.muted = prev.muted;
    fresh.settings = { ...prev.settings };
  }
  fresh.wipeVersion = wipeVersion;
  if (typeof lastWipeEpoch === 'number' && Number.isFinite(lastWipeEpoch) && lastWipeEpoch >= 0) {
    fresh.lastWipeEpoch = Math.floor(lastWipeEpoch);
  }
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
    wipeVersion:
      typeof raw.wipeVersion === 'number' && Number.isFinite(raw.wipeVersion)
        ? raw.wipeVersion
        : 0,
    ...(typeof raw.lastWipeEpoch === 'number' &&
    Number.isFinite(raw.lastWipeEpoch) &&
    raw.lastWipeEpoch >= 0
      ? { lastWipeEpoch: Math.floor(raw.lastWipeEpoch) }
      : {}),
  };
}

export function sanitizeSaveData<T>(data: T): T {
  return JSON.parse(JSON.stringify(data)) as T;
}

function utf8ToBase64(text: string): string {
  const bytes = new TextEncoder().encode(text);
  let binary = '';
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

function base64ToUtf8(b64: string): string {
  const binary = atob(b64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new TextDecoder().decode(bytes);
}

export function encodeSaveCode(data: SaveData): string {
  const clean = sanitizeSaveData({
    ...data,
    wipeVersion: GLOBAL_WIPE_VERSION,
  });
  return SAVE_CODE_PREFIX + utf8ToBase64(JSON.stringify(clean));
}

export function decodeSaveCode(
  input: string,
  minEpoch?: number
): { ok: true; data: SaveData } | { ok: false; error: string } {
  const trimmed = input.replace(/\s+/g, '');
  if (!trimmed) {
    return { ok: false, error: '세이브 코드를 입력해 주세요.' };
  }
  const payload = trimmed.startsWith(SAVE_CODE_PREFIX)
    ? trimmed.slice(SAVE_CODE_PREFIX.length)
    : trimmed;
  try {
    const json = base64ToUtf8(payload);
    const parsed = JSON.parse(json) as unknown;
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return { ok: false, error: '올바른 세이브 데이터 형식이 아닙니다.' };
    }
    const rawObj = parsed as Partial<SaveData>;
    const requiredEpoch =
      typeof minEpoch === 'number' && Number.isFinite(minEpoch)
        ? Math.max(0, Math.floor(minEpoch))
        : cachedRemoteWipeEpoch;
    const codeEpoch =
      typeof rawObj.lastWipeEpoch === 'number' &&
      Number.isFinite(rawObj.lastWipeEpoch) &&
      rawObj.lastWipeEpoch >= 0
        ? Math.floor(rawObj.lastWipeEpoch)
        : 0;
    if (requiredEpoch > 0 && codeEpoch < requiredEpoch) {
      return {
        ok: false,
        error: '❌ 이전 초기화 회차의 구버전 세이브 코드는 사용할 수 없습니다.',
      };
    }
    const merged = mergeWithDefault(rawObj);
    merged.wipeVersion = GLOBAL_WIPE_VERSION;
    if (requiredEpoch > 0 || codeEpoch > 0) {
      merged.lastWipeEpoch = Math.max(codeEpoch, requiredEpoch);
    }
    return { ok: true, data: merged };
  } catch {
    return { ok: false, error: '손상되었거나 올바르지 않은 세이브 코드입니다.' };
  }
}

export function loadStoredSaveCode(): string {
  try {
    return localStorage.getItem(SAVE_CODE_KEY) ?? '';
  } catch {
    return '';
  }
}

export function loadSaveData(): SaveData {
  try {
    const str = localStorage.getItem(STORAGE_KEY);
    if (!str) {
      const fresh = createFreshStarterSave(undefined, GLOBAL_WIPE_VERSION);
      persistSaveData(fresh);
      return fresh;
    }
    const raw = JSON.parse(str) as Partial<SaveData> | null;
    if (!raw || typeof raw !== 'object' || raw.wipeVersion !== GLOBAL_WIPE_VERSION) {
      const fresh = createFreshStarterSave(undefined, GLOBAL_WIPE_VERSION);
      persistSaveData(fresh);
      return fresh;
    }
    const merged = mergeWithDefault(raw);
    merged.wipeVersion = GLOBAL_WIPE_VERSION;
    return merged;
  } catch {
    const fresh = createFreshStarterSave(undefined, GLOBAL_WIPE_VERSION);
    persistSaveData(fresh);
    return fresh;
  }
}

export function persistSaveData(data: SaveData): string {
  const clean = sanitizeSaveData({
    ...data,
    wipeVersion: GLOBAL_WIPE_VERSION,
  });
  let code = '';
  try {
    code = encodeSaveCode(clean);
    localStorage.setItem(STORAGE_KEY, JSON.stringify(clean));
    localStorage.setItem(SAVE_CODE_KEY, code);
  } catch {
    // Ignore storage quota errors gracefully
  }
  return code;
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
