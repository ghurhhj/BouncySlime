import React, { useEffect, useState } from 'react';
import { Lock } from 'lucide-react';
import { SaveData, SkillId } from '../types/game';
import {
  ACTIVE_SKILLS,
  ACTIVE_SKILL_MAP,
  GACHA_MULTI_COST,
  GACHA_SINGLE_COST,
  MAX_SKILL_DUPLICATES,
  PASSIVE_SKILLS,
  PASSIVE_SKILL_MAP,
  SHOP_SKILL_IDS,
  getSkillDuplicateBonus,
} from '../data/skills';
import { soundEngine } from '../utils/soundEngine';

interface SkillShopTabProps {
  save: SaveData;
  onUpdateSave: (next: SaveData) => void;
}

interface PullResultItem {
  id: SkillId;
  name: string;
  icon: string;
  color: string;
  isActive: boolean;
  isNew: boolean;
  newDupes: number;
  bonusPct: number;
  capped: boolean;
}

function getSkillMeta(id: SkillId) {
  if (id in ACTIVE_SKILL_MAP) {
    const def = ACTIVE_SKILL_MAP[id as keyof typeof ACTIVE_SKILL_MAP];
    return {
      id,
      name: def.name,
      icon: def.icon,
      color: def.color,
      desc: def.shortDesc,
      isActive: true,
    };
  }
  const def = PASSIVE_SKILL_MAP[id as keyof typeof PASSIVE_SKILL_MAP];
  return {
    id,
    name: def.name,
    icon: def.icon,
    color: def.color,
    desc: def.descPerLevel,
    isActive: false,
  };
}

export const SkillShopTab: React.FC<SkillShopTabProps> = ({ save, onUpdateSave }) => {
  const [filter, setFilter] = useState<'all' | 'active' | 'passive'>('all');
  const [animStage, setAnimStage] = useState<'idle' | 'shake' | 'flash' | 'reveal'>('idle');
  const [results, setResults] = useState<PullResultItem[]>([]);
  const [pullLabel, setPullLabel] = useState('');

  useEffect(() => {
    if (animStage !== 'shake') return;
    const t1 = window.setTimeout(() => {
      soundEngine.playEvolution();
      setAnimStage('flash');
    }, 680);
    return () => window.clearTimeout(t1);
  }, [animStage]);

  useEffect(() => {
    if (animStage !== 'flash') return;
    const t2 = window.setTimeout(() => {
      setAnimStage('reveal');
    }, 220);
    return () => window.clearTimeout(t2);
  }, [animStage]);

  const unlockedCount = SHOP_SKILL_IDS.filter((id) => save.unlockedShopSkills.includes(id)).length;
  const shopActiveSkills = ACTIVE_SKILLS.filter((s) => s.isShopSkill);
  const shopPassiveSkills = PASSIVE_SKILLS.filter((s) => s.isShopSkill);

  const visibleSkills =
    filter === 'active'
      ? shopActiveSkills.map((s) => s.id)
      : filter === 'passive'
        ? shopPassiveSkills.map((s) => s.id)
        : SHOP_SKILL_IDS;

  const performPull = (count: 1 | 5) => {
    const cost = count === 1 ? GACHA_SINGLE_COST : GACHA_MULTI_COST;
    if (save.gold < cost || animStage !== 'idle') return;
    soundEngine.unlock();
    soundEngine.playClick();

    const nextUnlocked = [...save.unlockedShopSkills];
    const nextDupes: Partial<Record<SkillId, number>> = { ...save.skillDuplicates };
    const drawn: PullResultItem[] = [];

    for (let i = 0; i < count; i++) {
      // Slightly favor unowned skills (65% chance to roll an unowned if any exist)
      const unowned = SHOP_SKILL_IDS.filter((id) => !nextUnlocked.includes(id));
      let chosenId: SkillId;
      if (unowned.length > 0 && Math.random() < 0.65) {
        chosenId = unowned[Math.floor(Math.random() * unowned.length)];
      } else {
        chosenId = SHOP_SKILL_IDS[Math.floor(Math.random() * SHOP_SKILL_IDS.length)];
      }

      const meta = getSkillMeta(chosenId);
      const alreadyOwned = nextUnlocked.includes(chosenId);
      if (!alreadyOwned) {
        nextUnlocked.push(chosenId);
        drawn.push({
          id: chosenId,
          name: meta.name,
          icon: meta.icon,
          color: meta.color,
          isActive: meta.isActive,
          isNew: true,
          newDupes: nextDupes[chosenId] ?? 0,
          bonusPct: Math.round((nextDupes[chosenId] ?? 0) * 3),
          capped: false,
        });
      } else {
        const cur = nextDupes[chosenId] ?? 0;
        const capped = cur >= MAX_SKILL_DUPLICATES;
        const nextVal = Math.min(MAX_SKILL_DUPLICATES, cur + 1);
        nextDupes[chosenId] = nextVal;
        drawn.push({
          id: chosenId,
          name: meta.name,
          icon: meta.icon,
          color: meta.color,
          isActive: meta.isActive,
          isNew: false,
          newDupes: nextVal,
          bonusPct: nextVal * 3,
          capped,
        });
      }
    }

    onUpdateSave({
      ...save,
      gold: save.gold - cost,
      unlockedShopSkills: nextUnlocked,
      skillDuplicates: nextDupes,
    });

    setResults(drawn);
    setPullLabel(count === 1 ? '1회 캡슐 뽑기' : '5연속 캡슐 뽑기');
    setAnimStage('shake');
  };

  const closeModal = () => {
    soundEngine.playClick();
    setAnimStage('idle');
    setResults([]);
  };

  return (
    <div className="flex flex-col gap-5">
      {/* Top Gacha Machine Banner */}
      <section className="pixel-panel p-5 bg-[#1a1f2e] flex flex-col md:flex-row items-center justify-between gap-5">
        <div className="flex items-center gap-4">
          {/* 16-bit Pixel Capsule Machine Illustration */}
          <div className="w-20 h-20 bg-[#0e131b] border-[4px] border-[#11131a] shadow-[inset_0_0_0_2px_#fbbf24] flex flex-col items-center justify-center shrink-0 relative">
            <div className="w-12 h-7 bg-[#ef4444] border-[3px] border-[#11131a] border-b-0 flex items-center justify-center">
              <div className="w-3 h-2 bg-[#fecaca] -translate-x-2 -translate-y-1" />
            </div>
            <div className="w-12 h-2 bg-[#11131a]" />
            <div className="w-12 h-6 bg-[#fef3c7] border-[3px] border-[#11131a] border-t-0 flex items-center justify-center">
              <div className="w-3 h-3 bg-[#facc15] border-2 border-[#11131a]" />
            </div>
          </div>
          <div className="flex flex-col gap-1.5">
            <h2 className="text-xl text-[#fde047] pixel-text-outline-sm">
              🎰 슬라임 스킬 상점 (가챠 캡슐)
            </h2>
            <p className="text-xs text-[#cbd5e1] leading-relaxed">
              신규 액티브 12종 · 패시브 유물 8종을 해금해 레벨업 선택지에 추가합니다.
              <br />
              중복 획득 시 영구 기본 위력 <span className="text-[#4ade80]">+3%</span> 누적 (최대{' '}
              <span className="text-[#fde047]">+30%</span>)
            </p>
            <div className="text-xs text-[#93c5fd] tabular-nums">
              해금 진행도: <span className="text-[#fde047]">{unlockedCount}</span> / {SHOP_SKILL_IDS.length}종
              {' · '}보유 골드: <span className="text-[#fde047]">{save.gold.toLocaleString()} G</span>
            </div>
          </div>
        </div>

        <div className="flex flex-col sm:flex-row gap-3 shrink-0 w-full md:w-auto">
          <button
            disabled={save.gold < GACHA_SINGLE_COST || animStage !== 'idle'}
            onClick={() => performPull(1)}
            className={`pixel-btn px-5 py-3 text-sm flex flex-col items-center gap-0.5 cursor-pointer ${
              save.gold >= GACHA_SINGLE_COST
                ? 'bg-[#0284c7] text-[#fefce8]'
                : 'bg-[#1e293b] text-[#64748b] cursor-not-allowed'
            }`}
          >
            <span>🎲 1회 뽑기</span>
            <span className="text-xs text-[#fde047] tabular-nums">{GACHA_SINGLE_COST.toLocaleString()} G</span>
          </button>
          <button
            disabled={save.gold < GACHA_MULTI_COST || animStage !== 'idle'}
            onClick={() => performPull(5)}
            className={`pixel-btn px-6 py-3 text-sm flex flex-col items-center gap-0.5 cursor-pointer ${
              save.gold >= GACHA_MULTI_COST
                ? 'bg-[#d97706] text-[#fefce8]'
                : 'bg-[#1e293b] text-[#64748b] cursor-not-allowed'
            }`}
          >
            <span>🎁 5연속 뽑기</span>
            <span className="text-xs text-[#fef08a] tabular-nums">
              {GACHA_MULTI_COST.toLocaleString()} G (-10%)
            </span>
          </button>
        </div>
      </section>

      {/* Filter Tabs */}
      <div className="flex items-center gap-2">
        {(
          [
            { id: 'all', label: `전체 (${SHOP_SKILL_IDS.length})` },
            { id: 'active', label: `액티브 (${shopActiveSkills.length})` },
            { id: 'passive', label: `패시브 유물 (${shopPassiveSkills.length})` },
          ] as const
        ).map((f) => (
          <button
            key={f.id}
            onClick={() => {
              soundEngine.playClick();
              setFilter(f.id);
            }}
            className={`pixel-btn px-4 py-1.5 text-xs cursor-pointer ${
              filter === f.id ? 'bg-[#16a34a] text-[#fefce8]' : 'bg-[#1c2432] text-[#cbd5e1]'
            }`}
          >
            {f.label}
          </button>
        ))}
      </div>

      {/* Collection Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
        {visibleSkills.map((id) => {
          const meta = getSkillMeta(id);
          const unlocked = save.unlockedShopSkills.includes(id);
          const dupes = Math.min(MAX_SKILL_DUPLICATES, save.skillDuplicates[id] ?? 0);
          const bonusPct = Math.round(getSkillDuplicateBonus(save, id) * 100);
          return (
            <div
              key={id}
              className={`pixel-panel p-3.5 flex flex-col gap-2 relative ${
                unlocked ? 'bg-[#162033]' : 'bg-[#121622] opacity-80'
              }`}
              style={
                unlocked
                  ? {
                      boxShadow: `inset 0 0 0 2px ${meta.color}, inset 0 0 0 4px #11131a, 0 4px 0 0 #11131a`,
                    }
                  : undefined
              }
            >
              {!unlocked && (
                <div className="absolute top-2.5 right-2.5 text-[#64748b]">
                  <Lock size={14} />
                </div>
              )}

              <div className="flex items-center gap-2.5">
                <div
                  className={`w-10 h-10 bg-[#0e131b] border-[3px] border-[#11131a] flex items-center justify-center text-xl shrink-0 ${
                    unlocked ? '' : 'grayscale opacity-50'
                  }`}
                >
                  {meta.icon}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="text-[10px] text-[#94a3b8]">
                    {meta.isActive ? '액티브 스킬' : '패시브 유물'}
                  </div>
                  <div className="text-sm text-[#f8fafc] truncate">{meta.name}</div>
                </div>
              </div>

              <p className="text-[11px] text-[#cbd5e1] leading-snug min-h-[32px]">{meta.desc}</p>

              <div className="flex items-center justify-between pt-2 border-t-2 border-[#252f4a] text-[11px] tabular-nums">
                {unlocked ? (
                  <>
                    <span className="text-[#4ade80]">해금됨</span>
                    <span className="text-[#fde047]">
                      중복 {dupes}/{MAX_SKILL_DUPLICATES} (+{bonusPct}%)
                    </span>
                  </>
                ) : (
                  <span className="text-[#64748b]">미해금 · 상점 캡슐에서 획득</span>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {/* 16-bit Pixel Capsule Opening Animation Modal */}
      {animStage !== 'idle' && (
        <div
          className="fixed inset-0 z-[70] bg-black/80 flex items-center justify-center p-4"
          onClick={animStage === 'reveal' ? closeModal : undefined}
        >
          {animStage === 'shake' && (
            <div className="pixel-panel p-8 bg-[#121626] flex flex-col items-center gap-4">
              <div className="text-sm text-[#fde047] pixel-text-outline-sm">{pullLabel} 개봉 중...</div>
              <div className="animate-bounce flex flex-col items-center">
                <div className="w-24 h-12 bg-[#ef4444] border-[4px] border-[#11131a] border-b-0 flex items-center justify-center">
                  <div className="w-6 h-3 bg-[#fecaca] -translate-x-4 -translate-y-1" />
                </div>
                <div className="w-24 h-3 bg-[#11131a] flex items-center justify-center">
                  <div className="w-7 h-7 bg-[#fde047] border-[4px] border-[#11131a]" />
                </div>
                <div className="w-24 h-12 bg-[#fef3c7] border-[4px] border-[#11131a] border-t-0" />
              </div>
            </div>
          )}

          {animStage === 'flash' && (
            <div className="w-64 h-64 bg-[#fefce8] border-[6px] border-[#fde047]" />
          )}

          {animStage === 'reveal' && (
            <div
              className="pixel-panel p-6 bg-[#141a2b] max-w-3xl w-full flex flex-col gap-5"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center justify-between border-b-[3px] border-[#11131a] pb-3">
                <h3 className="text-lg text-[#fde047] pixel-text-outline-sm">
                  🎉 {pullLabel} 결과
                </h3>
                <span className="text-xs text-[#cbd5e1] tabular-nums">
                  잔여 골드: {save.gold.toLocaleString()} G
                </span>
              </div>

              <div
                className={`grid gap-3 ${
                  results.length === 1 ? 'grid-cols-1 max-w-xs mx-auto w-full' : 'grid-cols-2 sm:grid-cols-5'
                }`}
              >
                {results.map((item, idx) => (
                  <div
                    key={`${item.id}-${idx}`}
                    className="pixel-panel p-3 bg-[#0e131b] flex flex-col items-center text-center gap-2"
                    style={{
                      boxShadow: `inset 0 0 0 2px ${item.color}, inset 0 0 0 4px #11131a, 0 4px 0 0 #11131a`,
                    }}
                  >
                    <div
                      className={`text-[10px] px-1.5 py-0.5 border-2 border-[#11131a] ${
                        item.isNew
                          ? 'bg-[#ef4444] text-[#fefce8]'
                          : item.capped
                            ? 'bg-[#475569] text-[#cbd5e1]'
                            : 'bg-[#16a34a] text-[#fefce8]'
                      }`}
                    >
                      {item.isNew
                        ? 'NEW!'
                        : item.capped
                          ? 'MAX +30%'
                          : `중복 +3%`}
                    </div>
                    <div className="text-3xl py-1">{item.icon}</div>
                    <div className="text-xs text-[#f8fafc] leading-snug min-h-[30px] flex items-center">
                      {item.name}
                    </div>
                    <div className="text-[10px] text-[#94a3b8]">
                      {item.isActive ? '액티브' : '패시브 유물'}
                    </div>
                    <div className="text-[11px] text-[#fde047] tabular-nums">
                      {item.isNew ? '해금 완료!' : `위력 +${item.bonusPct}%`}
                    </div>
                  </div>
                ))}
              </div>

              <div className="flex items-center justify-center gap-3">
                <button
                  onClick={closeModal}
                  className="pixel-btn px-8 py-2.5 bg-[#16a34a] text-[#fefce8] text-sm cursor-pointer"
                >
                  확인
                </button>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
