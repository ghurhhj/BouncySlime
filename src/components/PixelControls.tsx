import React from 'react';
import { GameSettings } from '../types/game';
import { soundEngine } from '../utils/soundEngine';

interface PixelSliderProps {
  label: string;
  value: number; // 0..100 in steps of 10
  onChange: (next: number) => void;
  activeColor?: string;
}

/**
 * Chunky 10-block 16-bit pixel slider (zero native <input type="range">!)
 */
export const PixelSlider: React.FC<PixelSliderProps> = ({
  label,
  value,
  onChange,
  activeColor = '#4ade80',
}) => {
  const blocks = 10;
  const filled = Math.round(Math.max(0, Math.min(100, value)) / 10);

  const setFromBlock = (nextFilled: number) => {
    const clamped = Math.max(0, Math.min(blocks, nextFilled)) * 10;
    onChange(clamped);
    soundEngine.playClick();
  };

  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex items-center justify-between text-xs">
        <span className="text-[#fefce8] pixel-text-outline-sm">{label}</span>
        <span className="text-[#fde047] tabular-nums pixel-text-outline-sm">{filled * 10}%</span>
      </div>
      <div className="flex items-center gap-1.5">
        <button
          type="button"
          onClick={() => setFromBlock(filled - 1)}
          className="pixel-btn w-8 h-8 bg-[#2a3447] text-[#fefce8] text-sm cursor-pointer shrink-0 flex items-center justify-center"
          aria-label={`${label} 줄이기`}
        >
          -
        </button>
        <div
          className="flex-1 grid grid-cols-10 gap-1 p-1 bg-[#0e131b] border-[3px] border-[#11131a]"
          role="group"
          aria-label={label}
        >
          {Array.from({ length: blocks }).map((_, i) => {
            const isActive = i < filled;
            return (
              <button
                key={i}
                type="button"
                onClick={() => setFromBlock(i + 1 === filled ? i : i + 1)}
                aria-label={`${label} ${(i + 1) * 10}%`}
                className="h-5 border-2 border-[#11131a] cursor-pointer transition-none"
                style={{
                  backgroundColor: isActive ? activeColor : '#1f2937',
                  boxShadow: isActive
                    ? 'inset 0 2px 0 rgba(255,255,255,0.45), inset 0 -2px 0 rgba(17,19,26,0.45)'
                    : 'inset 0 2px 0 rgba(0,0,0,0.45)',
                }}
              />
            );
          })}
        </div>
        <button
          type="button"
          onClick={() => setFromBlock(filled + 1)}
          className="pixel-btn w-8 h-8 bg-[#2a3447] text-[#fefce8] text-sm cursor-pointer shrink-0 flex items-center justify-center"
          aria-label={`${label} 높이기`}
        >
          +
        </button>
      </div>
    </div>
  );
};

interface PixelCheckboxProps {
  label: string;
  desc?: string;
  checked: boolean;
  disabled?: boolean;
  badge?: string;
  onChange: (next: boolean) => void;
}

/**
 * Chunky 16-bit pixel checkbox ([■] / [ ])
 */
export const PixelCheckbox: React.FC<PixelCheckboxProps> = ({
  label,
  desc,
  checked,
  disabled = false,
  badge,
  onChange,
}) => {
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={() => {
        if (disabled) return;
        soundEngine.playClick();
        onChange(!checked);
      }}
      className={`w-full flex items-center justify-between gap-3 px-3 py-2.5 bg-[#121822] border-[3px] border-[#11131a] text-left ${
        disabled ? 'opacity-50 cursor-not-allowed' : 'hover:bg-[#1a2434] cursor-pointer'
      }`}
      style={{
        boxShadow: 'inset 0 0 0 2px #334155, inset 0 2px 0 2px rgba(255,255,255,0.06)',
      }}
      role="checkbox"
      aria-checked={checked}
      aria-disabled={disabled}
    >
      <div className="flex flex-col min-w-0">
        <div className="flex items-center gap-1.5 flex-wrap">
          <span className="text-sm text-[#fefce8] pixel-text-outline-sm">{label}</span>
          {badge && (
            <span className="px-1.5 py-0.5 text-[9px] bg-[#1e293b] border border-[#38bdf8] text-[#7dd3fc] leading-none">
              {badge}
            </span>
          )}
        </div>
        {desc && <span className="text-[11px] text-[#94a3b8] mt-0.5 leading-snug">{desc}</span>}
      </div>
      <div
        className="w-7 h-7 border-[3px] border-[#11131a] shrink-0 flex items-center justify-center"
        style={{
          backgroundColor: checked ? '#16a34a' : '#0b0e14',
          boxShadow: checked
            ? 'inset 0 2px 0 #86efac, inset 0 -2px 0 #14532d'
            : 'inset 0 2px 0 #000000',
        }}
      >
        {checked && (
          <div className="w-3 h-3 bg-[#fefce8] border border-[#11131a]" />
        )}
      </div>
    </button>
  );
};

interface SettingsModalProps {
  open: boolean;
  muted: boolean;
  settings: GameSettings;
  onToggleMute: () => void;
  onUpdateSettings: (next: GameSettings) => void;
  onClose: () => void;
}

export const SettingsModal: React.FC<SettingsModalProps> = ({
  open,
  muted,
  settings,
  onToggleMute,
  onUpdateSettings,
  onClose,
}) => {
  if (!open) return null;

  const effectiveShake = settings.lowSpecMode ? false : settings.screenShake;

  return (
    <div
      className="fixed inset-0 z-[70] bg-[#11131a]/80 flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="pixel-panel w-full max-w-md p-6 flex flex-col gap-4 max-h-[92vh] overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b-[3px] border-[#11131a] pb-3">
          <h2 className="text-xl text-[#fde047] pixel-text-outline">⚙️ 설정</h2>
          <button
            type="button"
            onClick={() => {
              soundEngine.playClick();
              onClose();
            }}
            className="pixel-btn px-3 py-1 bg-[#7f1d1d] text-[#fefce8] text-xs cursor-pointer"
          >
            닫기
          </button>
        </div>

        {/* 1. Low-Spec Performance Toggle */}
        <div className="flex flex-col gap-2">
          <div className="text-[11px] text-[#38bdf8] pixel-text-outline-sm">성능 최적화</div>
          <PixelCheckbox
            label="저사양 모드 (LOW-SPEC)"
            badge={settings.lowSpecMode ? 'ON' : 'OFF'}
            desc="배경 파티클 80% 감소 · 타격 스파크 30개 제한 · 슬라임 흔적/글로우/화면 흔들림 비활성화"
            checked={settings.lowSpecMode}
            onChange={(lowSpecMode) =>
              onUpdateSettings({
                ...settings,
                lowSpecMode,
                screenShake: lowSpecMode ? false : settings.screenShake,
              })
            }
          />
        </div>

        {/* 2. Audio Sliders & Mute */}
        <div className="border-t-[3px] border-[#11131a] pt-3 flex flex-col gap-3">
          <div className="text-[11px] text-[#4ade80] pixel-text-outline-sm">사운드 설정</div>
          <PixelSlider
            label="배경음 (BGM 볼륨)"
            value={settings.bgmVolume}
            activeColor="#38bdf8"
            onChange={(bgmVolume) => onUpdateSettings({ ...settings, bgmVolume })}
          />
          <PixelSlider
            label="효과음 (SFX 볼륨)"
            value={settings.sfxVolume}
            activeColor="#4ade80"
            onChange={(sfxVolume) => onUpdateSettings({ ...settings, sfxVolume })}
          />
          <PixelCheckbox
            label="🔇 전체 음소거"
            desc="모든 배경음과 효과음을 즉시 끕니다."
            checked={muted}
            onChange={() => onToggleMute()}
          />
        </div>

        {/* 3. Combat Visual Toggles */}
        <div className="border-t-[3px] border-[#11131a] pt-3 flex flex-col gap-2">
          <div className="text-[11px] text-[#fbbf24] pixel-text-outline-sm">전투 연출 옵션</div>
          <PixelCheckbox
            label="데미지 숫자 표시"
            badge={settings.showDamageNumbers ? 'ON' : 'OFF'}
            desc="적 타격 시 떠오르는 피해량 숫자 표시"
            checked={settings.showDamageNumbers}
            onChange={(showDamageNumbers) => onUpdateSettings({ ...settings, showDamageNumbers })}
          />
          <PixelCheckbox
            label="화면 흔들림"
            badge={settings.lowSpecMode ? '저사양 강제 OFF' : effectiveShake ? 'ON' : 'OFF'}
            desc={
              settings.lowSpecMode
                ? '저사양 모드 활성화 중에는 자동으로 꺼집니다.'
                : '보스 출현, 충격파, 피격 시 화면 진동'
            }
            checked={effectiveShake}
            disabled={settings.lowSpecMode}
            onChange={(screenShake) => onUpdateSettings({ ...settings, screenShake })}
          />
        </div>

        <button
          type="button"
          onClick={() => {
            soundEngine.playClick();
            onClose();
          }}
          className="pixel-btn w-full py-2.5 bg-[#16a34a] text-[#fefce8] text-sm cursor-pointer mt-1"
        >
          확인
        </button>
      </div>
    </div>
  );
};
