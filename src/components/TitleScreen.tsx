import React, { useEffect, useRef, useState } from 'react';
import { GameSettings } from '../types/game';
import { drawTitleMeadowScene } from '../utils/pixelArt';
import { soundEngine } from '../utils/soundEngine';
import { SettingsModal } from './PixelControls';

interface TitleScreenProps {
  muted: boolean;
  settings: GameSettings;
  onToggleMute: () => void;
  onUpdateSettings: (next: GameSettings) => void;
  onStart: () => void;
}

export const TitleScreen: React.FC<TitleScreenProps> = ({
  muted,
  settings,
  onToggleMute,
  onUpdateSettings,
  onStart,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [settingsOpen, setSettingsOpen] = useState(false);

  useEffect(() => {
    let raf = 0;
    const render = (ts: number) => {
      const canvas = canvasRef.current;
      if (canvas) {
        const w = window.innerWidth;
        const h = window.innerHeight;
        if (canvas.width !== w || canvas.height !== h) {
          canvas.width = w;
          canvas.height = h;
        }
        const ctx = canvas.getContext('2d');
        if (ctx) {
          drawTitleMeadowScene(ctx, w, h, ts / 1000);
        }
      }
      raf = requestAnimationFrame(render);
    };
    raf = requestAnimationFrame(render);
    return () => cancelAnimationFrame(raf);
  }, []);

  return (
    <div
      className="fixed inset-0 w-screen h-screen overflow-hidden select-none bg-[#159938]"
      onClick={() => soundEngine.unlock()}
    >
      <canvas ref={canvasRef} className="pixel-canvas block w-full h-full" />

      {/* Center-focused 16-bit Pixel Title & Menu */}
      <div className="pointer-events-none fixed inset-0 flex flex-col items-center justify-between py-12 px-6">
        {/* Bold Outlined Korean Pixel Title (matching reference image typography!) */}
        <div className="flex flex-col items-center gap-3 mt-4 text-center">
          <h1
            className="text-4xl sm:text-6xl tracking-wider text-[#fefce8] pixel-text-outline"
            style={{
              textShadow:
                '-4px -4px 0 #11131a, 0 -4px 0 #11131a, 4px -4px 0 #11131a, -4px 0 0 #11131a, 4px 0 0 #11131a, -4px 4px 0 #11131a, 0 4px 0 #11131a, 4px 4px 0 #11131a, 0 8px 0 #11131a',
            }}
          >
            슬라임 서바이버
          </h1>
          <p className="text-sm sm:text-lg text-[#fde047] pixel-text-outline tracking-wide">
            코어를 진화시키고 왕국의 기사단을 물리쳐라
          </p>
        </div>

        {/* Action Buttons anchored cleanly in lower clearing */}
        <div className="pointer-events-auto flex flex-col sm:flex-row items-center gap-4 mb-6">
          <button
            type="button"
            onClick={() => {
              soundEngine.unlock();
              soundEngine.playLevelUp();
              onStart();
            }}
            className="pixel-btn min-w-[220px] px-8 py-4 bg-[#16a34a] text-[#fefce8] text-xl tracking-wide cursor-pointer"
          >
            게임 시작
          </button>
          <button
            type="button"
            onClick={() => {
              soundEngine.unlock();
              soundEngine.playClick();
              setSettingsOpen(true);
            }}
            className="pixel-btn min-w-[140px] px-6 py-4 bg-[#1e293b] text-[#fde047] text-lg tracking-wide cursor-pointer"
          >
            설정
          </button>
        </div>
      </div>

      {/* Bottom control caption */}
      <div className="pointer-events-none fixed bottom-3 left-1/2 -translate-x-1/2 text-xs text-[#fefce8] pixel-text-outline-sm whitespace-nowrap">
        이동: WASD / 방향키 · 지도: M · 일시정지: ESC
      </div>

      <SettingsModal
        open={settingsOpen}
        muted={muted}
        settings={settings}
        onToggleMute={onToggleMute}
        onUpdateSettings={onUpdateSettings}
        onClose={() => setSettingsOpen(false)}
      />
    </div>
  );
};
