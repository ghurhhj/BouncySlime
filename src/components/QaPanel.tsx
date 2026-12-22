import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Volume2, VolumeX, X } from 'lucide-react';
import {
  ACTIVE_SKILLS,
  ACTIVE_SKILL_MAP,
  PASSIVE_SKILLS,
  PASSIVE_SKILL_MAP,
  getActiveSkillStats,
  getPassiveLevelDesc,
} from '../data/skills';
import { SLIMES, SLIME_MAP } from '../data/slimes';
import { FALLEN_KNIGHT_SPIRIT, STAGES } from '../data/stages';
import { BOSS_COMPENDIUM, SPECIAL_MOBS_COMPENDIUM } from '../data/bossPatterns';
import { ActiveSkillId, EnemyArchetype, PassiveSkillId, SlimeId, StageEnemySpec, StageId } from '../types/game';
import { drawPixelEnemy, drawSlimePreviewToCanvas } from '../utils/pixelArt';
import { SelectedSkillPreview, SkillLivePreviewCanvas } from './SkillLivePreviewCanvas';
import { BossLivePreviewCanvas } from './BossLivePreviewCanvas';
import { MobLivePreviewCanvas } from './MobLivePreviewCanvas';

interface LobbyQaActions {
  mode: 'lobby';
  unlockedSlimesCount: number;
  unlockedStagesCount: number;
  unlockedShopSkillsCount?: number;
  gold: number;
  onUnlockAll: () => void;
  onAddGold: () => void;
  onUnlockAllShopSkills?: () => void;
  remoteWipeEpoch?: number;
  onGlobalWipe?: () => Promise<{
    ok: boolean;
    oldEpoch: number;
    newEpoch: number;
    onlineSynced: boolean;
    error?: string;
  }>;
  onResetLocalData?: () => void;
}

interface GameQaActions {
  mode: 'game';
  level: number;
  evoStage: 1 | 2 | 3;
  signatureLevel: number;
  equippedCommonCount: number;
  bossSummoned: boolean;
  wraithSwarm: boolean;
  isGuest: boolean;
  goldCutoff?: boolean;
  timeSec?: number;
  onLevelUp: (count: number) => void;
  onForceEvo: (stage: 1 | 2 | 3) => void;
  onMaxEquippedSkills: () => void;
  onSummonBoss: () => void;
  onSummonSpecificBoss?: (bossType: EnemyArchetype) => void;
  onTriggerWraithSwarm: () => void;
  onUnlockAllShopSkills?: () => void;
  onEquipOrLevelSkill?: (kind: 'signature' | 'active' | 'passive', id: string) => void;
  onJumpToGoldCutoff?: () => void;
  onSummonMobPack?: (mobType: EnemyArchetype) => void;
}

export type QaPanelProps = (LobbyQaActions | GameQaActions) & {
  open: boolean;
  onClose: () => void;
};

type QaTab = 'cheats' | 'skills' | 'bosses' | 'mobs';
type SkillFilter = 'all' | 'signature' | 'active' | 'passive';
type PreviewTier = 1 | 10 | 50;

const MobSprite54: React.FC<{ type: EnemyArchetype; isSpirit?: boolean }> = ({ type, isSpirit }) => {
  const ref = useRef<HTMLCanvasElement | null>(null);
  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    let raf = 0;
    const draw = (now: number) => {
      ctx.imageSmoothingEnabled = false;
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      drawPixelEnemy(ctx, type, canvas.width / 2, canvas.height / 2 + 2, 16, now * 0.001, false, Boolean(isSpirit), false, now * 0.001);
      raf = requestAnimationFrame(draw);
    };
    raf = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(raf);
  }, [type, isSpirit]);
  return (
    <canvas
      ref={ref}
      width={54}
      height={54}
      className="pixel-canvas shrink-0 bg-[#0b0d17] border-2 border-[#11131a]"
      style={{ width: 54, height: 54 }}
    />
  );
};

const BossSprite96: React.FC<{ type: EnemyArchetype; radius: number }> = ({ type, radius }) => {
  const ref = useRef<HTMLCanvasElement | null>(null);
  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    let raf = 0;
    const draw = (now: number) => {
      ctx.imageSmoothingEnabled = false;
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      drawPixelEnemy(
        ctx,
        type,
        canvas.width / 2,
        canvas.height / 2 + 4,
        type.startsWith('boss') ? Math.min(28, radius * 0.72) : Math.min(20, radius * 1.3),
        now * 0.001,
        false,
        false,
        false,
        now * 0.001,
        0,
        false
      );
      raf = requestAnimationFrame(draw);
    };
    raf = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(raf);
  }, [type, radius]);

  return (
    <canvas
      ref={ref}
      width={96}
      height={96}
      className="pixel-canvas shrink-0 bg-[#0b0d17] border-2 border-[#11131a]"
      style={{ width: 96, height: 96 }}
    />
  );
};

const SlimeMiniPreview: React.FC<{ slimeId: SlimeId }> = ({ slimeId }) => {
  const ref = useRef<HTMLCanvasElement | null>(null);
  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    drawSlimePreviewToCanvas(canvas, slimeId, 1, 0);
  }, [slimeId]);

  return (
    <canvas
      ref={ref}
      width={28}
      height={28}
      className="pixel-canvas shrink-0 bg-[#0b0d17] border border-[#11131a]"
      style={{ width: 28, height: 28 }}
    />
  );
};

const formatActiveTierStats = (id: ActiveSkillId, level: number): string => {
  const s = getActiveSkillStats(id, level);
  const parts: string[] = [];
  if (s.damage > 0) parts.push(`DMG ${s.damage}`);
  parts.push(`CD ${s.cooldown.toFixed(2)}s`);
  if (s.radius) parts.push(`반경 ${s.radius}px`);
  if (s.beamWidth) parts.push(`폭 ${s.beamWidth}px`);
  if (s.count) parts.push(`${s.count}개`);
  if (s.bounces) parts.push(`바운스 ${s.bounces}`);
  return parts.join(' · ');
};

export const QaPanel: React.FC<QaPanelProps> = (props) => {
  const [tab, setTab] = useState<QaTab>('cheats');
  const [skillFilter, setSkillFilter] = useState<SkillFilter>('all');
  const [search, setSearch] = useState('');
  const [selectedSkill, setSelectedSkill] = useState<SelectedSkillPreview>({ kind: 'signature', id: 'jelly' });
  const [previewLevel, setPreviewLevel] = useState<PreviewTier>(10);
  const [selectedBossIdx, setSelectedBossIdx] = useState<number>(0);
  const [selectedMobIdx, setSelectedMobIdx] = useState<number>(0);
  const [patternIdx, setPatternIdx] = useState<0 | 1 | 2>(0);
  const [replayNonce, setReplayNonce] = useState<number>(0);
  const [previewSfx, setPreviewSfx] = useState<boolean>(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [wipeConfirmStep, setWipeConfirmStep] = useState<0 | 1>(0);
  const [wipeBusy, setWipeBusy] = useState(false);

  const mobRoster = useMemo(() => {
    const list: Array<{ stageId: StageId; stageName: string; spec: StageEnemySpec; isSpirit?: boolean }> = [];
    for (const st of STAGES) {
      for (const spec of st.enemies) {
        list.push({ stageId: st.id, stageName: `S${st.id}`, spec });
      }
    }
    list.push({ stageId: 5, stageName: '원혼', spec: FALLEN_KNIGHT_SPIRIT, isSpirit: true });
    return list;
  }, []);

  useEffect(() => {
    if (!notice) return;
    const t = window.setTimeout(() => setNotice(null), 2600);
    return () => window.clearTimeout(t);
  }, [notice]);

  useEffect(() => {
    if (wipeConfirmStep === 0) return;
    const t = window.setTimeout(() => setWipeConfirmStep(0), 6000);
    return () => window.clearTimeout(t);
  }, [wipeConfirmStep]);

  const query = search.trim().toLowerCase();

  const skillItems = useMemo(() => {
    const out: Array<{
      kind: 'signature' | 'active' | 'passive';
      id: string;
      name: string;
      badge: string;
      color: string;
      icon?: string;
      isShop?: boolean;
    }> = [];

    if (skillFilter === 'all' || skillFilter === 'signature') {
      for (const s of SLIMES) {
        if (
          !query ||
          s.signatureName.toLowerCase().includes(query) ||
          s.name.toLowerCase().includes(query) ||
          s.signatureDesc.toLowerCase().includes(query)
        ) {
          out.push({
            kind: 'signature',
            id: s.id,
            name: s.signatureName,
            badge: `전용 · ${s.name}`,
            color: s.bodyColor,
          });
        }
      }
    }
    if (skillFilter === 'all' || skillFilter === 'active') {
      for (const a of ACTIVE_SKILLS) {
        if (
          !query ||
          a.name.toLowerCase().includes(query) ||
          a.shortDesc.toLowerCase().includes(query) ||
          a.id.toLowerCase().includes(query)
        ) {
          out.push({
            kind: 'active',
            id: a.id,
            name: a.name,
            badge: a.isShopSkill ? '액티브 · 상점' : '공용 액티브',
            color: a.color,
            icon: a.icon,
            isShop: a.isShopSkill,
          });
        }
      }
    }
    if (skillFilter === 'all' || skillFilter === 'passive') {
      for (const p of PASSIVE_SKILLS) {
        if (
          !query ||
          p.name.toLowerCase().includes(query) ||
          p.descPerLevel.toLowerCase().includes(query) ||
          p.id.toLowerCase().includes(query)
        ) {
          out.push({
            kind: 'passive',
            id: p.id,
            name: p.name,
            badge: p.isShopSkill ? '패시브 · 상점' : '공용 패시브',
            color: p.color,
            icon: p.icon,
            isShop: p.isShopSkill,
          });
        }
      }
    }
    return out;
  }, [query, skillFilter]);

  if (!props.open) return null;

  const fire = (msg: string, fn: () => void) => {
    fn();
    setNotice(msg);
  };

  const isWide = tab !== 'cheats';

  // Selected skill detail metadata
  let selName = '';
  let selBadge = '';
  let selDesc = '';
  let selStatLine = '';
  if (selectedSkill.kind === 'signature') {
    const sl = SLIME_MAP[selectedSkill.id as SlimeId] ?? SLIMES[0];
    selName = sl.signatureName;
    selBadge = `전용 무기 · ${sl.name}`;
    selDesc = sl.signatureDesc;
    const dmgMap: Record<SlimeId, number> = {
      jelly: 18,
      goblin: 20,
      gambler: 16,
      alchemist: 45,
      golem: 50,
      mirror: 60,
      necro: 20,
      mecha: 16,
      vampire: 16,
      ninja: 12,
      thunder: 14,
      chrono: 15,
      majin: 32,
    };
    const cdMap: Record<SlimeId, number> = {
      jelly: 0.85,
      goblin: 1.8,
      gambler: 1.0,
      alchemist: 1.6,
      golem: 5.0,
      mirror: 3.0,
      necro: 0,
      mecha: 0.18,
      vampire: 1.1,
      ninja: 0.65,
      thunder: 2.0,
      chrono: 3.5,
      majin: 1.05,
    };
    const dmgBase = dmgMap[sl.id] ?? 16;
    const cdBase = cdMap[sl.id] ?? 1.0;
    const dmg = Math.round(dmgBase * (1 + (previewLevel - 1) * 0.14));
    const cd = cdBase === 0 ? '처치 시 발동' : `${(cdBase * Math.max(0.55, 1 - Math.min(9, previewLevel - 1) * 0.045)).toFixed(2)}s`;
    selStatLine = `Lv.${previewLevel}: DMG ${dmg} · CD ${cd}`;
  } else if (selectedSkill.kind === 'active') {
    const ac = ACTIVE_SKILL_MAP[selectedSkill.id as ActiveSkillId] ?? ACTIVE_SKILLS[0];
    selName = ac.name;
    selBadge = ac.isShopSkill ? '공용 액티브 (상점)' : '공용 액티브';
    selDesc = ac.shortDesc;
    selStatLine = `Lv.${previewLevel}: ${formatActiveTierStats(ac.id, previewLevel)}`;
  } else {
    const ps = PASSIVE_SKILL_MAP[selectedSkill.id as PassiveSkillId] ?? PASSIVE_SKILLS[0];
    selName = ps.name;
    selBadge = ps.isShopSkill ? '공용 패시브 (상점)' : '공용 패시브';
    selDesc = ps.descPerLevel;
    selStatLine = `Lv.${previewLevel}: ${getPassiveLevelDesc(ps.id, previewLevel)}`;
  }

  const activeBoss = BOSS_COMPENDIUM[selectedBossIdx] ?? BOSS_COMPENDIUM[0];
  const activeBossStage = STAGES.find((s) => s.id === activeBoss.stageId);
  const activePattern = activeBoss.patterns[patternIdx];
  const activeMob = mobRoster[selectedMobIdx] ?? mobRoster[0];

  return (
    <div
      className={`fixed top-12 right-4 z-[60] ${
        isWide ? 'w-[860px]' : 'w-[340px]'
      } max-w-[calc(100vw-2rem)] max-h-[calc(100vh-4.5rem)] pixel-panel bg-[#121626] p-3.5 flex flex-col gap-2.5 text-[#fefce8] pointer-events-auto`}
      style={{
        boxShadow:
          'inset 0 0 0 2px #c084fc, inset 0 0 0 4px #3b0764, inset 0 4px 0 4px rgba(255,255,255,0.1), 0 5px 0 0 #11131a',
      }}
      onClick={(e) => e.stopPropagation()}
    >
      {/* Header */}
      <div className="flex items-center justify-between border-b-[3px] border-[#11131a] pb-2 shrink-0">
        <div className="flex items-center gap-1.5">
          <span className="text-xs px-1.5 py-0.5 bg-[#3b0764] border-2 border-[#11131a] text-[#fde047]">
            👑 ADMIN
          </span>
          <h3 className="text-sm text-[#e9d5ff] tracking-wide pixel-text-outline-sm">
            관리자 패널 · 60fps 라이브 시연
          </h3>
        </div>
        <div className="flex items-center gap-2">
          {isWide && (
            <button
              type="button"
              onClick={() => setPreviewSfx((v) => !v)}
              className={`pixel-btn px-2 py-0.5 text-[10px] flex items-center gap-1 cursor-pointer ${
                previewSfx ? 'bg-[#0e7490] text-white' : 'bg-[#1a1f36] text-[#94a3b8]'
              }`}
            >
              {previewSfx ? <Volume2 size={12} /> : <VolumeX size={12} />}
              {previewSfx ? '시연 SFX ON' : '시연 SFX OFF'}
            </button>
          )}
          <button
            onClick={props.onClose}
            className="text-[#cbd5e1] hover:text-white p-0.5 cursor-pointer"
            aria-label="QA 패널 닫기"
          >
            <X size={16} />
          </button>
        </div>
      </div>

      {/* 4 Interactive Tabs */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5 shrink-0">
        <button
          type="button"
          onClick={() => setTab('cheats')}
          className={`pixel-btn py-1.5 px-2 text-[11px] cursor-pointer ${
            tab === 'cheats' ? 'bg-[#7e22ce] text-[#fefce8]' : 'bg-[#1a1f36] text-[#cbd5e1] hover:bg-[#252c4d]'
          }`}
        >
          🛠️ 치트/제어
        </button>
        <button
          type="button"
          onClick={() => setTab('skills')}
          className={`pixel-btn py-1.5 px-2 text-[11px] cursor-pointer ${
            tab === 'skills' ? 'bg-[#0e7490] text-[#fefce8]' : 'bg-[#1a1f36] text-[#cbd5e1] hover:bg-[#252c4d]'
          }`}
        >
          ⚔️ 스킬 시연
        </button>
        <button
          type="button"
          onClick={() => setTab('bosses')}
          className={`pixel-btn py-1.5 px-2 text-[11px] cursor-pointer ${
            tab === 'bosses' ? 'bg-[#991b1b] text-[#fefce8]' : 'bg-[#1a1f36] text-[#cbd5e1] hover:bg-[#252c4d]'
          }`}
        >
          👹 보스 시연 ({BOSS_COMPENDIUM.length})
        </button>
        <button
          type="button"
          onClick={() => setTab('mobs')}
          className={`pixel-btn py-1.5 px-2 text-[11px] cursor-pointer ${
            tab === 'mobs' ? 'bg-[#0f766e] text-[#fefce8]' : 'bg-[#1a1f36] text-[#cbd5e1] hover:bg-[#252c4d]'
          }`}
        >
          👾 잡몹 시연 ({mobRoster.length})
        </button>
      </div>

      {/* ── Tab 1: Cheats & Controls ── */}
      {tab === 'cheats' && (
        <div className="flex flex-col gap-2 overflow-y-auto pr-0.5">
          {props.mode === 'lobby' ? (
            <>
              <div className="text-[11px] text-[#cbd5e1] flex items-center justify-between bg-[#141a2d] border-2 border-[#2e3856] px-2.5 py-1.5 tabular-nums">
                <span>슬라임 {props.unlockedSlimesCount}/{SLIMES.length} · 스테이지 {props.unlockedStagesCount}/{STAGES.length}</span>
                <span className="text-[#fbbf24]">{props.gold.toLocaleString()}G</span>
              </div>
              <button
                onClick={() => fire('모든 슬라임 & 스테이지 해금 완료!', props.onUnlockAll)}
                className="pixel-btn w-full py-2 px-3 bg-[#1e3a5f] hover:bg-[#254b7a] text-[#e0f2fe] text-xs text-left cursor-pointer"
              >
                🔓 전 슬라임 &amp; 스테이지 해금
              </button>
              <button
                onClick={() => fire('+50,000G 지급 완료!', props.onAddGold)}
                className="pixel-btn w-full py-2 px-3 bg-[#422006] hover:bg-[#5c2c08] text-[#fde047] text-xs text-left cursor-pointer"
              >
                💰 +50,000 골드 지급
              </button>
              {props.onUnlockAllShopSkills && (
                <button
                  onClick={() => fire('상점 스킬 20종 전체 해금 완료!', props.onUnlockAllShopSkills!)}
                  className="pixel-btn w-full py-2 px-3 bg-[#0f4c5c] hover:bg-[#155e75] text-[#cffafe] text-xs text-left cursor-pointer"
                >
                  🔓 상점 스킬 20종 전체 해금 ({props.unlockedShopSkillsCount ?? 0}/20)
                </button>
              )}
              {(props.onGlobalWipe || props.onResetLocalData) && (
                <div className="pt-2 mt-1 border-t-2 border-[#7f1d1d]/80 flex flex-col gap-1.5">
                  <div className="flex items-center justify-between text-[10px] px-2 py-1 bg-[#0f172a] border border-[#334155] text-[#cbd5e1]">
                    <span>현재 글로벌 초기화 회차</span>
                    <span className="text-[#fde047] tabular-nums">
                      v{props.remoteWipeEpoch ?? 0}
                    </span>
                  </div>
                  {wipeConfirmStep === 1 && (
                    <div className="text-[10px] text-[#fecaca] bg-[#450a0a] border border-[#ef4444] px-2 py-1 leading-snug">
                      정말로 온라인 파티와 오프라인 유저를 포함한 모든 데이터를 초기화할까요? 되돌릴 수 없습니다. 6초 내 다시 클릭 시 실행됩니다.
                    </div>
                  )}
                  <button
                    disabled={wipeBusy}
                    onClick={async () => {
                      if (wipeConfirmStep === 0) {
                        setWipeConfirmStep(1);
                        return;
                      }
                      setWipeConfirmStep(0);
                      setWipeBusy(true);
                      try {
                        if (props.onGlobalWipe) {
                          const res = await props.onGlobalWipe();
                          if (res.ok && res.onlineSynced) {
                            setNotice(
                              `✅ 글로벌 초기화 성공! (v${res.oldEpoch} → v${res.newEpoch}) 오프라인 유저도 접속 시 자동 리셋됩니다.`
                            );
                          } else {
                            setNotice(
                              `❌ 글로벌 초기화 실패: ${res.error ?? '원격 서버에 연결할 수 없습니다.'}`
                            );
                          }
                        } else if (props.onResetLocalData) {
                          props.onResetLocalData();
                          setNotice('내 데이터 및 현재 파티 즉시 초기화 완료!');
                        }
                      } finally {
                        setWipeBusy(false);
                      }
                    }}
                    className={`pixel-btn w-full py-2 px-3 text-xs text-left cursor-pointer disabled:opacity-60 ${
                      wipeConfirmStep === 1
                        ? 'bg-[#dc2626] hover:bg-[#ef4444] text-[#fef2f2]'
                        : 'bg-[#7f1d1d] hover:bg-[#991b1b] text-[#fecaca]'
                    }`}
                  >
                    {wipeBusy
                      ? '⏳ 전체 초기화 서버 반영 중...'
                      : wipeConfirmStep === 1
                        ? '⚠️ 최종 확인: 지금 모든 유저 데이터 전체 초기화 실행'
                        : '⚠️ 모든 유저 데이터 전체 초기화 (오프라인 포함)'}
                  </button>
                  {wipeConfirmStep === 1 && !wipeBusy && (
                    <button
                      type="button"
                      onClick={() => setWipeConfirmStep(0)}
                      className="pixel-btn w-full py-1 px-2 bg-[#1e293b] text-[#cbd5e1] text-[10px] cursor-pointer"
                    >
                      취소
                    </button>
                  )}
                </div>
              )}
            </>
          ) : (
            <div className="flex flex-col gap-2.5">
              <div className="text-[11px] text-[#cbd5e1] flex items-center justify-between bg-[#141a2d] border-2 border-[#2e3856] px-2.5 py-1.5 tabular-nums">
                <span>Lv.{props.level} · {props.evoStage}단계</span>
                <span className="text-[#fde047]">전용 Lv.{props.signatureLevel} · 공용 {props.equippedCommonCount}/4</span>
              </div>

              <div className="flex flex-col gap-1">
                <span className="text-[11px] text-[#94a3b8]">⬆️ 즉시 레벨업 (+1 / +5)</span>
                <div className="grid grid-cols-2 gap-1.5">
                  <button
                    onClick={() => fire('레벨업 +1 발동!', () => props.onLevelUp(1))}
                    className="pixel-btn py-1.5 bg-[#0c4a6e] hover:bg-[#0369a1] text-[#e0f2fe] text-xs cursor-pointer"
                  >
                    +1 레벨업
                  </button>
                  <button
                    onClick={() => fire('연속 레벨업 +5 발동!', () => props.onLevelUp(5))}
                    className="pixel-btn py-1.5 bg-[#1d4ed8] hover:bg-[#2563eb] text-[#eff6ff] text-xs cursor-pointer"
                  >
                    +5 레벨업
                  </button>
                </div>
              </div>

              <div className="flex flex-col gap-1">
                <span className="text-[11px] text-[#94a3b8]">🧬 진화 단계 강제 변경</span>
                <div className="grid grid-cols-3 gap-1.5">
                  {([1, 2, 3] as const).map((stg) => (
                    <button
                      key={stg}
                      onClick={() => fire(`${stg}단계 진화 적용!`, () => props.onForceEvo(stg))}
                      className={`pixel-btn py-1.5 text-xs cursor-pointer ${
                        props.evoStage === stg
                          ? 'bg-[#7e22ce] text-[#faf5ff]'
                          : 'bg-[#1e1b4b] hover:bg-[#312e81] text-[#c7d2fe]'
                      }`}
                    >
                      {stg}단계
                    </button>
                  ))}
                </div>
              </div>

              <button
                onClick={() => fire('장착 스킬 전체 Lv.50 적용!', props.onMaxEquippedSkills)}
                className="pixel-btn w-full py-2 px-3 bg-[#713f12] hover:bg-[#854d0e] text-[#fef08a] text-xs text-left cursor-pointer"
              >
                ⚡ 전체 장착 스킬 Lv.50 맥스
              </button>

              <div className="flex flex-col gap-1.5 pt-1 border-t-2 border-[#2e3856]">
                <button
                  disabled={props.bossSummoned}
                  onClick={() => fire('스테이지 보스 즉시 소환!', props.onSummonBoss)}
                  className={`pixel-btn w-full py-2 px-3 text-xs text-left ${
                    props.bossSummoned
                      ? 'bg-[#1e293b] text-[#64748b] cursor-not-allowed'
                      : 'bg-[#7f1d1d] hover:bg-[#991b1b] text-[#fecaca] cursor-pointer'
                  }`}
                >
                  {props.bossSummoned ? '💀 보스 이미 소환됨' : '💀 보스 즉시 소환'}
                </button>
                <button
                  disabled={props.isGuest}
                  onClick={() => fire('05:00 원혼 러시 즉시 발동!', props.onTriggerWraithSwarm)}
                  className={`pixel-btn w-full py-2 px-3 text-xs text-left ${
                    props.isGuest
                      ? 'bg-[#1e293b] text-[#64748b] cursor-not-allowed'
                      : 'bg-[#1e1b4b] hover:bg-[#312e81] text-[#a5f3fc] cursor-pointer'
                  }`}
                >
                  {props.wraithSwarm ? '👻 원혼 러시 추가 웨이브 소환' : '👻 05:00 원혼 러시 즉시 발동'}
                </button>
                {props.onJumpToGoldCutoff && (
                  <button
                    disabled={props.isGuest}
                    onClick={() => fire('06:00 골드 차단 & 원혼 강화 테스트!', props.onJumpToGoldCutoff!)}
                    className={`pixel-btn w-full py-2 px-3 text-xs text-left ${
                      props.isGuest
                        ? 'bg-[#1e293b] text-[#64748b] cursor-not-allowed'
                        : 'bg-[#451a03] hover:bg-[#5c2305] text-[#fed7aa] cursor-pointer'
                    }`}
                  >
                    {props.goldCutoff ? '⏱️ +1분 경과 (원혼 스케일링 확인)' : '⏱️ 06:00 골드 차단 즉시 테스트'}
                  </button>
                )}
                {props.onUnlockAllShopSkills && (
                  <button
                    onClick={() => fire('상점 스킬 20종 전체 해금 완료!', props.onUnlockAllShopSkills!)}
                    className="pixel-btn w-full py-2 px-3 bg-[#0f4c5c] hover:bg-[#155e75] text-[#cffafe] text-xs text-left cursor-pointer"
                  >
                    🔓 상점 스킬 20종 전체 해금
                  </button>
                )}
              </div>
            </div>
          )}
        </div>
      )}

      {/* ── Tab 2: Live 60fps Skill Previewer (Split Left List / Right 300x220 Canvas) ── */}
      {tab === 'skills' && (
        <div className="grid grid-cols-1 md:grid-cols-[1fr_336px] gap-3 min-h-0 flex-1 overflow-y-auto md:overflow-hidden">
          {/* Left Side: Scrollable Skill List */}
          <div className="flex flex-col gap-2 min-h-0">
            <div className="flex flex-wrap items-center gap-1 shrink-0">
              {(
                [
                  ['all', `전체 (${SLIMES.length + ACTIVE_SKILLS.length + PASSIVE_SKILLS.length})`],
                  ['signature', `전용 (${SLIMES.length})`],
                  ['active', `액티브 (${ACTIVE_SKILLS.length})`],
                  ['passive', `패시브 (${PASSIVE_SKILLS.length})`],
                ] as Array<[SkillFilter, string]>
              ).map(([k, label]) => (
                <button
                  key={k}
                  type="button"
                  onClick={() => setSkillFilter(k)}
                  className={`pixel-btn px-2 py-1 text-[10px] cursor-pointer ${
                    skillFilter === k ? 'bg-[#0284c7] text-white' : 'bg-[#1a1f36] text-[#cbd5e1]'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="스킬 이름 검색..."
              className="w-full bg-[#0b0d17] border-2 border-[#334155] focus:border-[#38bdf8] outline-none px-2 py-1 text-[11px] text-[#fefce8] shrink-0"
            />
            <div className="flex-1 min-h-[200px] max-h-[380px] overflow-y-auto flex flex-col gap-1 pr-1">
              {skillItems.map((it) => {
                const active = selectedSkill.kind === it.kind && selectedSkill.id === it.id;
                return (
                  <button
                    key={`${it.kind}-${it.id}`}
                    type="button"
                    onClick={() => setSelectedSkill({ kind: it.kind, id: it.id })}
                    className={`w-full text-left px-2 py-1.5 border-2 flex items-center gap-2 cursor-pointer transition-colors ${
                      active
                        ? 'bg-[#1e3a5f] border-[#38bdf8] text-white'
                        : 'bg-[#171c30] border-[#11131a] hover:bg-[#202742] text-[#e2e8f0]'
                    }`}
                    style={{ boxShadow: `inset 3px 0 0 ${it.color}` }}
                  >
                    {it.kind === 'signature' ? (
                      <SlimeMiniPreview slimeId={it.id as SlimeId} />
                    ) : (
                      <span className="w-7 h-7 shrink-0 bg-[#0b0d17] border border-[#11131a] flex items-center justify-center text-base">
                        {it.icon}
                      </span>
                    )}
                    <div className="min-w-0 flex-1">
                      <div className="text-[11px] truncate">{it.name}</div>
                      <div className="text-[9px] text-[#94a3b8] truncate">{it.badge}</div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Right Side: Live 300x220 60fps Canvas & Tier Controls */}
          <div className="bg-[#0e1222] border-[3px] border-[#11131a] p-2.5 flex flex-col gap-2 shrink-0">
            <SkillLivePreviewCanvas selected={selectedSkill} level={previewLevel} playSfx={previewSfx} />

            {/* Tier Toggle: Lv.1 / Lv.10 / Lv.50 */}
            <div className="grid grid-cols-3 gap-1.5">
              {([1, 10, 50] as const).map((lv) => (
                <button
                  key={lv}
                  type="button"
                  onClick={() => setPreviewLevel(lv)}
                  className={`pixel-btn py-1 text-[11px] cursor-pointer ${
                    previewLevel === lv
                      ? lv === 50
                        ? 'bg-[#a16207] text-[#fef08a]'
                        : lv === 10
                          ? 'bg-[#0284c7] text-white'
                          : 'bg-[#475569] text-white'
                      : 'bg-[#1a1f36] text-[#cbd5e1]'
                  }`}
                >
                  [Lv.{lv}]
                </button>
              ))}
            </div>

            <div className="bg-[#171c30] border-2 border-[#2e3856] p-2 text-[10px] flex flex-col gap-1">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs text-[#fde047] truncate">{selName}</span>
                <span className="text-[9px] text-[#7dd3fc] shrink-0">{selBadge}</span>
              </div>
              <p className="text-[#cbd5e1] leading-snug">{selDesc}</p>
              <div className="text-[#fef08a] tabular-nums bg-[#0b0d17] border border-[#2e3856] px-1.5 py-1">
                {selStatLine}
              </div>
            </div>

            {props.mode === 'game' && props.onEquipOrLevelSkill ? (
              <button
                type="button"
                onClick={() =>
                  fire(`${selName} 장착/레벨업 완료!`, () =>
                    props.onEquipOrLevelSkill!(selectedSkill.kind, selectedSkill.id)
                  )
                }
                className="pixel-btn w-full py-2 bg-[#047857] hover:bg-[#059669] text-[#ecfdf5] text-xs cursor-pointer"
              >
                [전투 중 즉시 장착]
              </button>
            ) : (
              <div className="text-[10px] text-[#94a3b8] text-center py-1 bg-[#141a2d] border border-[#2e3856]">
                전투 중에 열면 즉시 장착 버튼이 활성화됩니다
              </div>
            )}
          </div>
        </div>
      )}

      {/* ── Tab 3: Live 60fps Boss Pattern Previewer (Split Left Boss List / Right 320x240 Canvas) ── */}
      {tab === 'bosses' && (
        <div className="grid grid-cols-1 md:grid-cols-[1fr_356px] gap-3 min-h-0 flex-1 overflow-y-auto md:overflow-hidden">
          {/* Left Side: Boss Selector Cards with 96x96 sprites */}
          <div className="flex flex-col gap-2 max-h-[450px] overflow-y-auto pr-1">
            {BOSS_COMPENDIUM.map((entry, idx) => {
              const st = STAGES.find((s) => s.id === entry.stageId);
              const bSpec = st?.boss;
              const isSel = selectedBossIdx === idx;
              return (
                <button
                  key={entry.type}
                  type="button"
                  onClick={() => {
                    setSelectedBossIdx(idx);
                    setPatternIdx(0);
                    setReplayNonce((n) => n + 1);
                  }}
                  className={`w-full text-left border-2 p-2 flex items-center gap-2.5 cursor-pointer ${
                    isSel
                      ? 'bg-[#2a1520] border-[#ef4444]'
                      : 'bg-[#171c30] border-[#11131a] hover:bg-[#202742]'
                  }`}
                  style={{ boxShadow: `inset 4px 0 0 ${entry.accentColor}` }}
                >
                  <BossSprite96 type={entry.type} radius={bSpec?.radius ?? 36} />
                  <div className="flex-1 min-w-0 text-[10px]">
                    <div className="text-xs text-[#fef08a]">{entry.name}</div>
                    <div className="text-[9px] text-[#94a3b8]">{entry.title}</div>
                    {bSpec && (
                      <div className="grid grid-cols-2 gap-x-2 gap-y-0.5 mt-1.5 tabular-nums text-[#cbd5e1]">
                        <span>HP <strong className="text-[#f87171] font-normal">{bSpec.hp.toLocaleString()}</strong></span>
                        <span>DMG <strong className="text-[#fb923c] font-normal">{bSpec.damage}</strong></span>
                        <span>SPD <strong className="text-[#38bdf8] font-normal">{bSpec.speed}</strong></span>
                        <span>보상 <strong className="text-[#fde047] font-normal">{bSpec.gold}G</strong></span>
                      </div>
                    )}
                  </div>
                </button>
              );
            })}

            {/* Compact Special Mobs info */}
            <div className="border-t-2 border-[#2e3856] pt-1.5 flex flex-col gap-1">
              <span className="text-[10px] text-[#a5f3fc]">특수 / 소환 몬스터 참고</span>
              {SPECIAL_MOBS_COMPENDIUM.map((mob) => (
                <div
                  key={mob.type}
                  className="bg-[#14192a] border border-[#2e3856] px-2 py-1 text-[9px] text-[#cbd5e1]"
                >
                  <strong className="text-[#f8fafc] font-normal">{mob.name}</strong> ({mob.badge}) — HP {mob.hp} · DMG {mob.dmg} · SPD {mob.speed}
                </div>
              ))}
            </div>
          </div>

          {/* Right Side: Live 320x240 60fps Boss Pattern Canvas */}
          <div className="bg-[#0e1222] border-[3px] border-[#11131a] p-2.5 flex flex-col gap-2 shrink-0">
            <BossLivePreviewCanvas
              stageId={activeBoss.stageId}
              bossType={activeBoss.type}
              patternIndex={patternIdx}
              replayNonce={replayNonce}
              playSfx={previewSfx}
            />

            {/* Pattern 1 / 2 / 3 Replay Buttons */}
            <div className="grid grid-cols-3 gap-1.5">
              {([0, 1, 2] as const).map((pi) => (
                <button
                  key={pi}
                  type="button"
                  onClick={() => {
                    setPatternIdx(pi);
                    setReplayNonce((n) => n + 1);
                  }}
                  className={`pixel-btn py-1.5 text-[10px] cursor-pointer ${
                    patternIdx === pi ? 'bg-[#b91c1c] text-white' : 'bg-[#1a1f36] text-[#cbd5e1]'
                  }`}
                >
                  [패턴 {pi + 1} 재생]
                </button>
              ))}
            </div>

            <div className="bg-[#171c30] border-2 border-[#2e3856] p-2 text-[10px] flex flex-col gap-1">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[#fef08a]">
                  패턴 {patternIdx + 1}. {activePattern.name}
                </span>
                <span className="text-[#fca5a5] tabular-nums shrink-0">{activePattern.cooldown}</span>
              </div>
              <p className="text-[#cbd5e1] leading-snug">{activePattern.desc}</p>
              <div className="flex flex-wrap gap-x-2.5 gap-y-0.5 text-[9px] text-[#e2e8f0] tabular-nums bg-[#0b0d17] border border-[#2e3856] px-1.5 py-1">
                <span>예고: {activePattern.telegraph}</span>
                <span>범위: {activePattern.area}</span>
                <span>피해: {activePattern.damageFormula}</span>
              </div>
            </div>

            {props.mode === 'game' ? (
              <button
                type="button"
                disabled={props.isGuest}
                onClick={() =>
                  fire(`${activeBoss.name} 즉시 소환!`, () => {
                    if (props.onSummonSpecificBoss) {
                      props.onSummonSpecificBoss(activeBoss.type);
                    } else {
                      props.onSummonBoss();
                    }
                  })
                }
                className={`pixel-btn w-full py-2 text-xs ${
                  props.isGuest
                    ? 'bg-[#1e293b] text-[#64748b] cursor-not-allowed'
                    : 'bg-[#991b1b] hover:bg-[#b91c1c] text-[#fef2f2] cursor-pointer'
                }`}
              >
                [이 보스 즉시 소환] ({activeBossStage?.name})
              </button>
            ) : (
              <div className="text-[10px] text-[#94a3b8] text-center py-1 bg-[#141a2d] border border-[#2e3856]">
                전투 중에 열면 즉시 소환 버튼이 활성화됩니다
              </div>
            )}
          </div>
        </div>
      )}

      {/* ── Tab 4: Live 60fps Regular Mob Animation & Attack Viewer (24 mobs + Wraith) ── */}
      {tab === 'mobs' && (
        <div className="grid grid-cols-1 md:grid-cols-[1fr_336px] gap-3 min-h-0 flex-1 overflow-y-auto md:overflow-hidden">
          <div className="flex flex-col gap-1.5 max-h-[450px] overflow-y-auto pr-1">
            {mobRoster.map((entry, idx) => {
              const isSel = selectedMobIdx === idx;
              const s = entry.spec;
              return (
                <button
                  key={`${entry.stageName}-${s.type}`}
                  type="button"
                  onClick={() => {
                    setSelectedMobIdx(idx);
                    setReplayNonce((n) => n + 1);
                  }}
                  className={`w-full text-left border-2 p-1.5 flex items-center gap-2 cursor-pointer ${
                    isSel
                      ? 'bg-[#134e4a] border-[#2dd4bf]'
                      : 'bg-[#171c30] border-[#11131a] hover:bg-[#202742]'
                  }`}
                >
                  <MobSprite54 type={s.type} isSpirit={entry.isSpirit} />
                  <div className="flex-1 min-w-0 text-[10px]">
                    <div className="flex items-center justify-between gap-1">
                      <span className="text-[11px] text-[#fef08a] truncate">{s.name}</span>
                      <span className="text-[9px] px-1 bg-[#0b0d17] border border-[#2e3856] text-[#5eead4] shrink-0">
                        {entry.stageName}
                      </span>
                    </div>
                    <div className="grid grid-cols-2 gap-x-2 gap-y-0.5 mt-1 tabular-nums text-[#cbd5e1] text-[9px]">
                      <span>HP <strong className="text-[#f87171] font-normal">{s.hp}</strong></span>
                      <span>DMG <strong className="text-[#fb923c] font-normal">{s.damage}</strong></span>
                      <span>SPD <strong className="text-[#38bdf8] font-normal">{s.speed}</strong></span>
                      <span>사거리 <strong className="text-[#a3e635] font-normal">{s.ranged ? '원거리' : '근접'}</strong></span>
                    </div>
                  </div>
                </button>
              );
            })}
          </div>

          <div className="bg-[#0e1222] border-[3px] border-[#11131a] p-2.5 flex flex-col gap-2 shrink-0">
            <MobLivePreviewCanvas
              stageId={activeMob.stageId}
              mobType={activeMob.spec.type}
              replayNonce={replayNonce}
              playSfx={previewSfx}
            />
            <button
              type="button"
              onClick={() => setReplayNonce((n) => n + 1)}
              className="pixel-btn py-1.5 bg-[#0f766e] hover:bg-[#115e59] text-white text-[10px] cursor-pointer"
            >
              [공격 패턴 다시 재생]
            </button>
            <div className="bg-[#171c30] border-2 border-[#2e3856] p-2 text-[10px] flex flex-col gap-1">
              <div className="flex items-center justify-between">
                <span className="text-xs text-[#fde047]">{activeMob.spec.name}</span>
                <span className="text-[9px] text-[#5eead4]">{activeMob.stageName} · {activeMob.spec.ranged ? '원거리' : '근접'}</span>
              </div>
              <div className="grid grid-cols-2 gap-x-2 gap-y-0.5 text-[9px] text-[#e2e8f0] tabular-nums bg-[#0b0d17] border border-[#2e3856] px-1.5 py-1">
                <span>HP: {activeMob.spec.hp}</span>
                <span>DMG: {activeMob.spec.damage}</span>
                <span>SPD: {activeMob.spec.speed}</span>
                <span>XP/Gold: {activeMob.spec.xp}/{activeMob.spec.gold}G</span>
              </div>
            </div>
            {props.mode === 'game' && props.onSummonMobPack ? (
              <button
                type="button"
                disabled={props.isGuest}
                onClick={() =>
                  fire(`${activeMob.spec.name} 5마리 즉시 소환!`, () =>
                    props.onSummonMobPack!(activeMob.spec.type)
                  )
                }
                className={`pixel-btn w-full py-2 text-xs ${
                  props.isGuest
                    ? 'bg-[#1e293b] text-[#64748b] cursor-not-allowed'
                    : 'bg-[#0f766e] hover:bg-[#115e59] text-[#ecfdf5] cursor-pointer'
                }`}
              >
                [이 몬스터 5마리 즉시 소환]
              </button>
            ) : (
              <div className="text-[10px] text-[#94a3b8] text-center py-1 bg-[#141a2d] border border-[#2e3856]">
                전투 중에 열면 5마리 소환 버튼이 활성화됩니다
              </div>
            )}
          </div>
        </div>
      )}

      {notice && (
        <div className="text-[11px] text-[#4ade80] bg-[#052e16]/90 border border-[#4ade80]/70 px-2 py-1 text-center shrink-0">
          {notice}
        </div>
      )}

      <div className="text-[10px] text-[#94a3b8] text-center shrink-0">
        상단 [👑 ADMIN] 버튼 또는 닫기(X)로 닫기
      </div>
    </div>
  );
};
