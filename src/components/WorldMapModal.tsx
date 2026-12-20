import React, { useEffect, useRef } from 'react';
import { MapMagnetEntity, StageId, TeammateHudInfo, TreasureChestEntity } from '../types/game';
import { STAGE_MAP } from '../data/stages';

interface WorldMapModalProps {
  stageId: StageId;
  worldHalf: number;
  playerX: number;
  playerY: number;
  remoteX?: number | null;
  remoteY?: number | null;
  teammates?: TeammateHudInfo[];
  altarX: number;
  altarY: number;
  bossSummoned: boolean;
  chests: TreasureChestEntity[];
  chestsOpened: number;
  magnets?: MapMagnetEntity[];
  onClose: () => void;
}

export const WorldMapModal: React.FC<WorldMapModalProps> = ({
  stageId,
  worldHalf,
  playerX,
  playerY,
  remoteX,
  remoteY,
  teammates = [],
  altarX,
  altarY,
  bossSummoned,
  chests,
  chestsOpened,
  magnets = [],
  onClose,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const stage = STAGE_MAP[stageId];
  const unopenedCount = chests.filter((c) => !c.opened).length;
  const magnetCount = magnets.filter((m) => !m.collected).length;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.imageSmoothingEnabled = false;

    const W = canvas.width;
    const H = canvas.height;
    const toX = (wx: number) => ((wx + worldHalf) / (worldHalf * 2)) * (W - 24) + 12;
    const toY = (wy: number) => ((wy + worldHalf) / (worldHalf * 2)) * (H - 24) + 12;

    // Terrain backdrop matching stage palette
    ctx.fillStyle = stage.tileB;
    ctx.fillRect(0, 0, W, H);

    // Subtle stone path cross grid
    ctx.fillStyle = stage.tileA;
    for (let y = 12; y < H - 12; y += 18) {
      for (let x = 12; x < W - 12; x += 18) {
        if (((x * 7 + y * 13) % 5) < 2) {
          ctx.fillRect(x, y, 16, 16);
        }
      }
    }

    // Fine coordinate lines
    ctx.strokeStyle = 'rgba(251, 191, 36, 0.14)';
    ctx.lineWidth = 1;
    for (let i = 1; i < 4; i++) {
      const gx = 12 + ((W - 24) * i) / 4;
      const gy = 12 + ((H - 24) * i) / 4;
      ctx.beginPath();
      ctx.moveTo(gx, 12);
      ctx.lineTo(gx, H - 12);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(12, gy);
      ctx.lineTo(W - 12, gy);
      ctx.stroke();
    }

    // World boundary border
    ctx.strokeStyle = '#d97706';
    ctx.lineWidth = 4;
    ctx.strokeRect(10, 10, W - 20, H - 20);

    // Center spawn cross
    const cx = toX(0);
    const cy = toY(0);
    ctx.fillStyle = 'rgba(148, 163, 184, 0.5)';
    ctx.fillRect(cx - 4, cy - 1, 8, 2);
    ctx.fillRect(cx - 1, cy - 4, 2, 8);

    // Unopened Treasure Chests (gold icons)
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (const c of chests) {
      const mx = Math.round(toX(c.x));
      const my = Math.round(toY(c.y));
      if (c.opened) {
        ctx.fillStyle = 'rgba(100, 116, 139, 0.45)';
        ctx.fillRect(mx - 3, my - 3, 6, 6);
      } else {
        // Gold pixel chest icon
        ctx.fillStyle = '#14161f';
        ctx.fillRect(mx - 8, my - 7, 16, 14);
        ctx.fillStyle = '#b45309';
        ctx.fillRect(mx - 6, my - 5, 12, 10);
        ctx.fillStyle = '#fbbf24';
        ctx.fillRect(mx - 6, my - 1, 12, 2);
        ctx.fillRect(mx - 2, my - 3, 4, 5);
        ctx.fillStyle = '#fef08a';
        ctx.fillRect(mx - 1, my - 2, 2, 2);
      }
    }

    // Uncollected Map-Wide Golden Magnets
    for (const m of magnets) {
      if (m.collected) continue;
      const mx = Math.round(toX(m.x));
      const my = Math.round(toY(m.y));
      ctx.fillStyle = 'rgba(250, 204, 21, 0.34)';
      ctx.beginPath();
      ctx.arc(mx, my, 12, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#fde047';
      ctx.lineWidth = 2;
      ctx.stroke();
      // Crisp mini U-magnet pixel icon
      ctx.fillStyle = '#14161f';
      ctx.fillRect(mx - 6, my - 6, 12, 12);
      ctx.fillStyle = '#ef4444';
      ctx.fillRect(mx - 4, my - 4, 3, 6);
      ctx.fillRect(mx + 1, my - 4, 3, 6);
      ctx.fillRect(mx - 4, my + 2, 8, 3);
      ctx.fillStyle = '#fbbf24';
      ctx.fillRect(mx - 4, my - 4, 3, 2);
      ctx.fillRect(mx + 1, my - 4, 3, 2);
    }

    // Boss Summon Altar (Skull icon)
    const ax = Math.round(toX(altarX));
    const ay = Math.round(toY(altarY));
    ctx.fillStyle = bossSummoned ? 'rgba(100,116,139,0.5)' : 'rgba(239, 68, 68, 0.32)';
    ctx.beginPath();
    ctx.arc(ax, ay, 18, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = bossSummoned ? '#64748b' : '#ef4444';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.fillStyle = '#14161f';
    ctx.fillRect(ax - 9, ay - 9, 18, 16);
    ctx.fillStyle = bossSummoned ? '#64748b' : '#f8fafc';
    ctx.fillRect(ax - 7, ay - 7, 14, 11);
    ctx.fillRect(ax - 4, ay + 4, 8, 3);
    ctx.fillStyle = bossSummoned ? '#1e293b' : '#ef4444';
    ctx.fillRect(ax - 5, ay - 3, 3, 4);
    ctx.fillRect(ax + 2, ay - 3, 3, 4);

    // Co-op teammate markers (distinct cyan/green/pink dots + short nickname tags + pulsing downed ghost icon)
    if (teammates.length > 0) {
      ctx.font = 'bold 9px DungGeunMo, monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'bottom';
      for (const tm of teammates) {
        const rx = Math.round(toX(tm.x));
        const ry = Math.round(toY(tm.y));
        if (tm.isGhost) {
          ctx.fillStyle = 'rgba(239, 68, 68, 0.35)';
          ctx.beginPath();
          ctx.arc(rx, ry, 11, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = '#ef4444';
          ctx.lineWidth = 2;
          ctx.stroke();
          // Mini pixel ghost/skull beacon
          ctx.fillStyle = '#11131a';
          ctx.fillRect(rx - 6, ry - 6, 12, 11);
          ctx.fillStyle = '#f8fafc';
          ctx.fillRect(rx - 4, ry - 4, 8, 7);
          ctx.fillStyle = '#ef4444';
          ctx.fillRect(rx - 3, ry - 2, 2, 2);
          ctx.fillRect(rx + 1, ry - 2, 2, 2);
        } else {
          ctx.fillStyle = '#11131a';
          ctx.fillRect(rx - 6, ry - 6, 12, 12);
          ctx.fillStyle = tm.color;
          ctx.fillRect(rx - 4, ry - 4, 8, 8);
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(rx - 2, ry - 2, 2, 2);
        }
        const label = tm.isGhost ? `${tm.nickname}!` : tm.nickname;
        ctx.fillStyle = '#11131a';
        ctx.fillText(label, rx + 1, ry - 7);
        ctx.fillStyle = tm.isGhost ? '#fca5a5' : tm.color;
        ctx.fillText(label, rx, ry - 8);
      }
    } else if (remoteX !== null && remoteX !== undefined && remoteY !== null && remoteY !== undefined) {
      const rx = Math.round(toX(remoteX));
      const ry = Math.round(toY(remoteY));
      ctx.fillStyle = '#11131a';
      ctx.fillRect(rx - 6, ry - 6, 12, 12);
      ctx.fillStyle = '#4ade80';
      ctx.fillRect(rx - 4, ry - 4, 8, 8);
    }

    // Local Player marker (bright yellow #facc15 beacon!)
    const px = Math.round(toX(playerX));
    const py = Math.round(toY(playerY));
    ctx.strokeStyle = '#fef08a';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(px, py, 10, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = '#11131a';
    ctx.fillRect(px - 6, py - 6, 12, 12);
    ctx.fillStyle = '#facc15';
    ctx.fillRect(px - 4, py - 4, 8, 8);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(px - 2, py - 2, 3, 3);
  }, [altarX, altarY, bossSummoned, chests, magnets, playerX, playerY, remoteX, remoteY, stage, teammates, worldHalf]);

  return (
    <div className="pointer-events-none fixed right-6 top-1/2 -translate-y-1/2 z-30 opacity-[0.88]">
      <div className="pixel-panel p-3.5 flex flex-col gap-2 w-[264px] bg-[#141b28]">
        <div className="flex items-center justify-between border-b-[3px] border-[#11131a] pb-1.5">
          <div>
            <h2 className="text-sm text-[#fde047] leading-tight pixel-text-outline-sm">지도 · {stage.name}</h2>
            <p className="text-[10px] text-[#e2e8f0] mt-0.5 tabular-nums">
              상자 <span className="text-[#fde047]">{unopenedCount}/10</span>
              <span className="mx-1 text-[#d97706]">|</span>
              자석 <span className="text-[#facc15]">{magnetCount}/2</span>
              <span className="mx-1 text-[#d97706]">|</span>
              위험 <span className="text-[#f87171]">+{chestsOpened * 5}%</span>
            </p>
          </div>
          <button
            onClick={onClose}
            className="pointer-events-auto pixel-btn px-2 py-1 bg-[#1e243d] text-[#fef3c7] text-[10px] cursor-pointer"
          >
            [M]
          </button>
        </div>

        <canvas
          ref={canvasRef}
          width={236}
          height={236}
          className="pixel-canvas mx-auto border-[3px] border-[#11131a] bg-[#0b0d17]"
          style={{ width: 236, height: 236 }}
        />

        <div className="grid grid-cols-2 gap-1 text-[10px] text-[#e2e8f0] bg-[#0b0d17]/80 border border-[#d97706]/60 p-1.5">
          <div className="flex items-center gap-1.5">
            <span className="inline-block w-2.5 h-2.5 bg-[#facc15] border border-white" />
            <span>내 위치</span>
          </div>
          <div className="flex items-center gap-1">
            <span>💀</span>
            <span>{bossSummoned ? '소환 완료' : '보스 제단'}</span>
          </div>
          <div className="flex items-center gap-1">
            <span>🎁</span>
            <span>보물상자</span>
          </div>
          <div className="flex items-center gap-1">
            <span>🧲</span>
            <span>전체 자석 ({magnetCount}/2)</span>
          </div>
          <div className="flex items-center gap-1 col-span-2">
            <span className="inline-block w-2 h-2 bg-[#38bdf8] border border-[#14161f]" />
            <span className="inline-block w-2 h-2 bg-[#4ade80] border border-[#14161f]" />
            <span className="inline-block w-2 h-2 bg-[#f472b6] border border-[#14161f]" />
            <span className="ml-0.5">협동 동료</span>
          </div>
        </div>
        <div className="text-[10px] text-center text-[#94a3b8] tabular-nums">
          {worldHalf * 2}×{worldHalf * 2} 실시간 지도 (M으로 닫기)
        </div>
      </div>
    </div>
  );
};
