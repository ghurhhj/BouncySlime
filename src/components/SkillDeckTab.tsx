import React, { useState } from 'react';
import { Lock, X } from 'lucide-react';
import { ActiveSkillId, PassiveSkillId, SaveData } from '../types/game';
import {
  ACTIVE_SKILLS,
  ACTIVE_SKILL_MAP,
  DECK_ACTIVE_LIMIT,
  DECK_PASSIVE_LIMIT,
  DEFAULT_DECK_ACTIVES,
  DEFAULT_DECK_PASSIVES,
  PASSIVE_SKILLS,
  PASSIVE_SKILL_MAP,
  getSkillDuplicateBonus,
  isSkillShopLocked,
} from '../data/skills';
import { soundEngine } from '../utils/soundEngine';

interface SkillDeckTabProps {
  save: SaveData;
  onUpdateSave: (next: SaveData) => void;
  onGoToShop: () => void;
}

export const SkillDeckTab: React.FC<SkillDeckTabProps> = ({ save, onUpdateSave, onGoToShop }) => {
  const [notice, setNotice] = useState<string | null>(null);

  const deckActives = save.deckActives;
  const deckPassives = save.deckPassives;
  const isComplete =
    deckActives.length === DECK_ACTIVE_LIMIT && deckPassives.length === DECK_PASSIVE_LIMIT;

  const flashNotice = (msg: string) => {
    setNotice(msg);
    window.setTimeout(() => {
      setNotice((cur) => (cur === msg ? null : cur));
    }, 2200);
  };

  const toggleActive = (id: ActiveSkillId) => {
    if (isSkillShopLocked(id, save)) {
      soundEngine.playPlayerHurt();
      flashNotice('미해금 스킬입니다. 🎰 스킬 상점에서 먼저 해금하세요!');
      return;
    }
    soundEngine.playClick();
    if (deckActives.includes(id)) {
      onUpdateSave({
        ...save,
        deckActives: deckActives.filter((s) => s !== id),
      });
      return;
    }
    if (deckActives.length >= DECK_ACTIVE_LIMIT) {
      soundEngine.playPlayerHurt();
      flashNotice(`액티브 슬롯이 가득 찼습니다 (${DECK_ACTIVE_LIMIT}/${DECK_ACTIVE_LIMIT}). 기존 스킬을 먼저 해제하세요.`);
      return;
    }
    onUpdateSave({
      ...save,
      deckActives: [...deckActives, id],
    });
  };

  const togglePassive = (id: PassiveSkillId) => {
    if (isSkillShopLocked(id, save)) {
      soundEngine.playPlayerHurt();
      flashNotice('미해금 유물입니다. 🎰 스킬 상점에서 먼저 해금하세요!');
      return;
    }
    soundEngine.playClick();
    if (deckPassives.includes(id)) {
      onUpdateSave({
        ...save,
        deckPassives: deckPassives.filter((s) => s !== id),
      });
      return;
    }
    if (deckPassives.length >= DECK_PASSIVE_LIMIT) {
      soundEngine.playPlayerHurt();
      flashNotice(`패시브 슬롯이 가득 찼습니다 (${DECK_PASSIVE_LIMIT}/${DECK_PASSIVE_LIMIT}). 기존 유물을 먼저 해제하세요.`);
      return;
    }
    onUpdateSave({
      ...save,
      deckPassives: [...deckPassives, id],
    });
  };

  const handleResetDefault = () => {
    soundEngine.playClick();
    onUpdateSave({
      ...save,
      deckActives: [...DEFAULT_DECK_ACTIVES],
      deckPassives: [...DEFAULT_DECK_PASSIVES],
    });
    flashNotice('기본 출격 덱 (액티브 6 + 패시브 4)으로 복원했습니다.');
  };

  const handleAutoFill = () => {
    soundEngine.playClick();
    const nextActives = [...deckActives];
    for (const sk of ACTIVE_SKILLS) {
      if (nextActives.length >= DECK_ACTIVE_LIMIT) break;
      if (!isSkillShopLocked(sk.id, save) && !nextActives.includes(sk.id)) {
        nextActives.push(sk.id);
      }
    }
    const nextPassives = [...deckPassives];
    for (const ps of PASSIVE_SKILLS) {
      if (nextPassives.length >= DECK_PASSIVE_LIMIT) break;
      if (!isSkillShopLocked(ps.id, save) && !nextPassives.includes(ps.id)) {
        nextPassives.push(ps.id);
      }
    }
    onUpdateSave({
      ...save,
      deckActives: nextActives,
      deckPassives: nextPassives,
    });
    flashNotice('해금된 스킬로 빈 슬롯을 자동으로 채웠습니다.');
  };

  const unlockedActiveCount = ACTIVE_SKILLS.filter((s) => !isSkillShopLocked(s.id, save)).length;
  const unlockedPassiveCount = PASSIVE_SKILLS.filter((s) => !isSkillShopLocked(s.id, save)).length;

  return (
    <div className="flex flex-col gap-5">
      {/* Header Summary & Equipped Deck Slots */}
      <section className="pixel-panel p-5 bg-[#151b2a] flex flex-col gap-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 border-b-[3px] border-[#11131a] pb-3">
          <div>
            <h2 className="text-xl text-[#fde047] pixel-text-outline-sm">
              🎒 스킬 편성 (출격 덱: 액티브 6 + 패시브 4)
            </h2>
            <p className="text-xs text-[#cbd5e1] mt-1 leading-relaxed">
              전투 중 레벨업 선택지에는 <span className="text-[#fde047]">전용 무기 1종</span>과{' '}
              <span className="text-[#38bdf8]">편성한 액티브 6종 · 패시브 4종</span>만 등장합니다. (실전 장착은 공용 4슬롯 제한 유지)
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0 flex-wrap">
            <button
              type="button"
              onClick={handleAutoFill}
              className="pixel-btn px-3 py-1.5 bg-[#0284c7] text-[#fefce8] text-xs cursor-pointer"
            >
              빈 슬롯 자동 채우기
            </button>
            <button
              type="button"
              onClick={handleResetDefault}
              className="pixel-btn px-3 py-1.5 bg-[#1c2432] text-[#fef3c7] text-xs cursor-pointer"
            >
              기본 편성 초기화
            </button>
            <button
              type="button"
              onClick={() => {
                soundEngine.playClick();
                onGoToShop();
              }}
              className="pixel-btn px-3 py-1.5 bg-[#d97706] text-[#fefce8] text-xs cursor-pointer"
            >
              🎰 스킬 상점
            </button>
          </div>
        </div>

        {/* Status / Warning Bar */}
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <div
            className={`px-3 py-1.5 border-2 border-[#11131a] ${
              isComplete
                ? 'bg-[#14532d] text-[#bbf7d0]'
                : 'bg-[#7f1d1d] text-[#fecaca]'
            }`}
          >
            {isComplete
              ? '✔ 출격 덱 편성 완료! (전투 출격 가능)'
              : `⚠️ 액티브 ${deckActives.length}/${DECK_ACTIVE_LIMIT} · 패시브 ${deckPassives.length}/${DECK_PASSIVE_LIMIT} — 모든 슬롯을 채워야 출격할 수 있습니다.`}
          </div>
          {notice && (
            <div className="px-3 py-1.5 bg-[#451a03] border-2 border-[#fbbf24] text-[#fef08a]">
              {notice}
            </div>
          )}
        </div>

        {/* Equipped Active 6 Slots */}
        <div className="flex flex-col gap-2">
          <div className="flex items-center justify-between text-xs">
            <span className="text-[#38bdf8]">
              [출격 액티브 {deckActives.length}/{DECK_ACTIVE_LIMIT}]
            </span>
            <span className="text-[11px] text-[#94a3b8]">슬롯 클릭 시 해제</span>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
            {Array.from({ length: DECK_ACTIVE_LIMIT }).map((_, idx) => {
              const id = deckActives[idx];
              const def = id ? ACTIVE_SKILL_MAP[id] : null;
              return (
                <button
                  key={`active-slot-${idx}`}
                  type="button"
                  disabled={!def}
                  onClick={() => def && toggleActive(def.id)}
                  className={`relative p-2.5 min-h-[76px] flex flex-col items-center justify-center gap-1 text-center ${
                    def
                      ? 'bg-[#162033] pixel-selected-gold cursor-pointer hover:bg-[#1e2c44]'
                      : 'bg-[#0e131b] border-[3px] border-dashed border-[#475569] text-[#64748b] cursor-default'
                  }`}
                >
                  {def ? (
                    <>
                      <span className="absolute top-1 right-1 text-[#fca5a5]">
                        <X size={11} />
                      </span>
                      <span className="text-xl leading-none">{def.icon}</span>
                      <span className="text-[11px] text-[#fef08a] leading-tight truncate w-full">
                        {def.name}
                      </span>
                    </>
                  ) : (
                    <>
                      <span className="text-[10px]">빈 액티브</span>
                      <span className="text-[10px] tabular-nums">#{idx + 1}</span>
                    </>
                  )}
                </button>
              );
            })}
          </div>
        </div>

        {/* Equipped Passive 4 Slots */}
        <div className="flex flex-col gap-2">
          <div className="flex items-center justify-between text-xs">
            <span className="text-[#4ade80]">
              [출격 패시브 {deckPassives.length}/{DECK_PASSIVE_LIMIT}]
            </span>
            <span className="text-[11px] text-[#94a3b8]">슬롯 클릭 시 해제</span>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            {Array.from({ length: DECK_PASSIVE_LIMIT }).map((_, idx) => {
              const id = deckPassives[idx];
              const def = id ? PASSIVE_SKILL_MAP[id] : null;
              return (
                <button
                  key={`passive-slot-${idx}`}
                  type="button"
                  disabled={!def}
                  onClick={() => def && togglePassive(def.id)}
                  className={`relative p-2.5 min-h-[72px] flex flex-col items-center justify-center gap-1 text-center ${
                    def
                      ? 'bg-[#142a22] pixel-selected-gold cursor-pointer hover:bg-[#1a382c]'
                      : 'bg-[#0e131b] border-[3px] border-dashed border-[#475569] text-[#64748b] cursor-default'
                  }`}
                >
                  {def ? (
                    <>
                      <span className="absolute top-1 right-1 text-[#fca5a5]">
                        <X size={11} />
                      </span>
                      <span className="text-xl leading-none">{def.icon}</span>
                      <span className="text-[11px] text-[#fef08a] leading-tight truncate w-full">
                        {def.name}
                      </span>
                    </>
                  ) : (
                    <>
                      <span className="text-[10px]">빈 패시브</span>
                      <span className="text-[10px] tabular-nums">#{idx + 1}</span>
                    </>
                  )}
                </button>
              );
            })}
          </div>
        </div>
      </section>

      {/* Active Skills Pool */}
      <section className="flex flex-col gap-3">
        <div className="flex items-center justify-between border-b-2 border-[#252f4a] pb-2">
          <h3 className="text-lg text-[#38bdf8]">
            ⚔️ 공용 액티브 스킬 보관함 ({unlockedActiveCount}/{ACTIVE_SKILLS.length} 해금)
          </h3>
          <span className="text-xs text-[#fde047] tabular-nums">
            편성됨 {deckActives.length}/{DECK_ACTIVE_LIMIT}
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {ACTIVE_SKILLS.map((sk) => {
            const locked = isSkillShopLocked(sk.id, save);
            const equipped = deckActives.includes(sk.id);
            const bonusPct = Math.round(getSkillDuplicateBonus(save, sk.id) * 100);
            return (
              <button
                key={sk.id}
                type="button"
                onClick={() => toggleActive(sk.id)}
                className={`relative p-3.5 text-left flex flex-col gap-2 transition-transform ${
                  locked
                    ? 'bg-[#121622] pixel-unselected-slate opacity-55 cursor-not-allowed'
                    : equipped
                      ? 'bg-[#26291a] pixel-selected-gold -translate-y-0.5 cursor-pointer'
                      : 'bg-[#162033] pixel-unselected-slate opacity-85 hover:opacity-100 cursor-pointer'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div
                      className={`w-9 h-9 bg-[#0e131b] border-[3px] border-[#11131a] flex items-center justify-center text-lg shrink-0 ${
                        locked ? 'grayscale opacity-50' : ''
                      }`}
                      style={locked ? undefined : { borderColor: sk.color }}
                    >
                      {sk.icon}
                    </div>
                    <div className="min-w-0">
                      <div className={`text-sm truncate ${equipped ? 'text-[#fef08a]' : 'text-[#f8fafc]'}`}>
                        {sk.name}
                      </div>
                      <div className="text-[10px] text-[#94a3b8]">
                        {sk.isShopSkill ? '상점 해금 스킬' : '기본 스킬'}
                        {bonusPct > 0 && <span className="text-[#4ade80]"> · 위력 +{bonusPct}%</span>}
                      </div>
                    </div>
                  </div>
                  {locked ? (
                    <Lock size={14} className="text-[#64748b] shrink-0" />
                  ) : equipped ? (
                    <span className="px-1.5 py-0.5 bg-[#facc15] border-2 border-[#11131a] text-[#11131a] text-[10px] leading-none whitespace-nowrap shrink-0">
                      ✔ 편성됨
                    </span>
                  ) : (
                    <span className="px-1.5 py-0.5 bg-[#0e131b] border-2 border-[#334155] text-[#94a3b8] text-[10px] leading-none whitespace-nowrap shrink-0">
                      선택
                    </span>
                  )}
                </div>
                <p className="text-[11px] text-[#cbd5e1] leading-snug line-clamp-2">
                  {sk.shortDesc}
                </p>
              </button>
            );
          })}
        </div>
      </section>

      {/* Passive Relics Pool */}
      <section className="flex flex-col gap-3">
        <div className="flex items-center justify-between border-b-2 border-[#252f4a] pb-2">
          <h3 className="text-lg text-[#4ade80]">
            🔮 공용 패시브 유물 보관함 ({unlockedPassiveCount}/{PASSIVE_SKILLS.length} 해금)
          </h3>
          <span className="text-xs text-[#fde047] tabular-nums">
            편성됨 {deckPassives.length}/{DECK_PASSIVE_LIMIT}
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {PASSIVE_SKILLS.map((ps) => {
            const locked = isSkillShopLocked(ps.id, save);
            const equipped = deckPassives.includes(ps.id);
            const bonusPct = Math.round(getSkillDuplicateBonus(save, ps.id) * 100);
            return (
              <button
                key={ps.id}
                type="button"
                onClick={() => togglePassive(ps.id)}
                className={`relative p-3.5 text-left flex flex-col gap-2 transition-transform ${
                  locked
                    ? 'bg-[#121622] pixel-unselected-slate opacity-55 cursor-not-allowed'
                    : equipped
                      ? 'bg-[#26291a] pixel-selected-gold -translate-y-0.5 cursor-pointer'
                      : 'bg-[#142320] pixel-unselected-slate opacity-85 hover:opacity-100 cursor-pointer'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div
                      className={`w-9 h-9 bg-[#0e131b] border-[3px] border-[#11131a] flex items-center justify-center text-lg shrink-0 ${
                        locked ? 'grayscale opacity-50' : ''
                      }`}
                      style={locked ? undefined : { borderColor: ps.color }}
                    >
                      {ps.icon}
                    </div>
                    <div className="min-w-0">
                      <div className={`text-sm truncate ${equipped ? 'text-[#fef08a]' : 'text-[#f8fafc]'}`}>
                        {ps.name}
                      </div>
                      <div className="text-[10px] text-[#94a3b8]">
                        {ps.isShopSkill ? '상점 해금 유물' : '기본 유물'}
                        {bonusPct > 0 && <span className="text-[#4ade80]"> · 효과 +{bonusPct}%</span>}
                      </div>
                    </div>
                  </div>
                  {locked ? (
                    <Lock size={14} className="text-[#64748b] shrink-0" />
                  ) : equipped ? (
                    <span className="px-1.5 py-0.5 bg-[#facc15] border-2 border-[#11131a] text-[#11131a] text-[10px] leading-none whitespace-nowrap shrink-0">
                      ✔ 편성됨
                    </span>
                  ) : (
                    <span className="px-1.5 py-0.5 bg-[#0e131b] border-2 border-[#334155] text-[#94a3b8] text-[10px] leading-none whitespace-nowrap shrink-0">
                      선택
                    </span>
                  )}
                </div>
                <p className="text-[11px] text-[#cbd5e1] leading-snug line-clamp-2">
                  {ps.descPerLevel}
                </p>
              </button>
            );
          })}
        </div>
      </section>
    </div>
  );
};
