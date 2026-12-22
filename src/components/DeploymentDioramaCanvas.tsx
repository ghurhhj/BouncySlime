import React, { useEffect, useRef } from 'react';
import { STAGE_MAP } from '../data/stages';
import { DifficultyId, EnemyArchetype, LobbyMemberInfo, SlimeId, StageId } from '../types/game';
import { drawPixelEnemy, drawPixelSlime, drawPixelSparkle } from '../utils/pixelArt';

interface DeploymentDioramaCanvasProps {
  stageId: StageId;
  difficulty: DifficultyId;
  slimeId: SlimeId;
  partyMembers?: LobbyMemberInfo[];
  width?: number;
  height?: number;
}

interface AmbientParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  color: string;
  phase: number;
}

const LOGICAL_W = 160;
const LOGICAL_H = 104;

export const DeploymentDioramaCanvas: React.FC<DeploymentDioramaCanvasProps> = ({
  stageId,
  difficulty,
  slimeId,
  partyMembers,
  width = 320,
  height = 208,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const showParty = Boolean(partyMembers && partyMembers.length > 1);
  const partySlots = showParty && partyMembers ? partyMembers.slice(0, 4) : [];
  const slotPositions = (count: number): number[] => {
    if (count === 1) return [LOGICAL_W / 2];
    if (count === 2) return [50, 110];
    if (count === 3) return [34, 80, 126];
    return [24, 61, 99, 136];
  };

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const stage = STAGE_MAP[stageId];
    const bossType: EnemyArchetype = stage.boss.type;

    // Pre-build a crisp offscreen silhouette buffer for the ominous background boss!
    const silCanvas = document.createElement('canvas');
    silCanvas.width = 96;
    silCanvas.height = 96;
    const silCtx = silCanvas.getContext('2d');

    const particles: AmbientParticle[] = [];
    const emberSparks: AmbientParticle[] = [];

    const seedParticles = () => {
      particles.length = 0;
      const count = stageId === 6 ? 28 : stageId === 8 ? 30 : 20;
      for (let i = 0; i < count; i++) {
        if (stageId === 1) {
          // Drifting petals / dandelion seeds
          particles.push({
            x: Math.random() * LOGICAL_W,
            y: Math.random() * (LOGICAL_H - 22),
            vx: 8 + Math.random() * 12,
            vy: 4 + Math.random() * 6,
            size: i % 3 === 0 ? 2 : 1,
            color: i % 3 === 0 ? '#fef08a' : i % 2 === 0 ? '#ffffff' : '#fda4af',
            phase: Math.random() * Math.PI * 2,
          });
        } else if (stageId === 2) {
          // Rising green spore bubbles
          particles.push({
            x: Math.random() * LOGICAL_W,
            y: Math.random() * LOGICAL_H,
            vx: (Math.random() - 0.5) * 6,
            vy: -(7 + Math.random() * 10),
            size: i % 4 === 0 ? 3 : 2,
            color: i % 2 === 0 ? '#a3e635' : '#2dd4bf',
            phase: Math.random() * Math.PI * 2,
          });
        } else if (stageId === 3) {
          // Floating cyan rune particles
          particles.push({
            x: Math.random() * LOGICAL_W,
            y: 12 + Math.random() * (LOGICAL_H - 34),
            vx: (Math.random() - 0.5) * 5,
            vy: -(4 + Math.random() * 6),
            size: 2,
            color: i % 2 === 0 ? '#22d3ee' : '#bae6fd',
            phase: Math.random() * Math.PI * 2,
          });
        } else if (stageId === 4) {
          // Rising orange embers
          particles.push({
            x: Math.random() * LOGICAL_W,
            y: Math.random() * LOGICAL_H,
            vx: (Math.random() - 0.5) * 10,
            vy: -(16 + Math.random() * 18),
            size: i % 3 === 0 ? 2 : 1,
            color: i % 3 === 0 ? '#fef08a' : i % 2 === 0 ? '#fb923c' : '#ef4444',
            phase: Math.random() * Math.PI * 2,
          });
        } else if (stageId === 5) {
          // Drifting cyan/purple will-o'-the-wisps
          particles.push({
            x: Math.random() * LOGICAL_W,
            y: 18 + Math.random() * (LOGICAL_H - 42),
            vx: (Math.random() - 0.5) * 8,
            vy: (Math.random() - 0.5) * 4,
            size: 3,
            color: i % 2 === 0 ? '#22d3ee' : '#c084fc',
            phase: Math.random() * Math.PI * 2,
          });
        } else if (stageId === 6) {
          // Falling pixel snowflakes
          particles.push({
            x: Math.random() * LOGICAL_W,
            y: Math.random() * LOGICAL_H,
            vx: -6 + Math.random() * 4,
            vy: 14 + Math.random() * 16,
            size: i % 3 === 0 ? 2 : 1,
            color: i % 2 === 0 ? '#ffffff' : '#bae6fd',
            phase: Math.random() * Math.PI * 2,
          });
        } else if (stageId === 7) {
          // Golden dust motes inside sunbeams
          particles.push({
            x: Math.random() * LOGICAL_W,
            y: Math.random() * LOGICAL_H,
            vx: 2 + Math.random() * 4,
            vy: 4 + Math.random() * 6,
            size: i % 4 === 0 ? 2 : 1,
            color: i % 2 === 0 ? '#fef08a' : '#fbbf24',
            phase: Math.random() * Math.PI * 2,
          });
        } else if (stageId === 8) {
          // Cosmic rift dust & distant stars
          particles.push({
            x: Math.random() * LOGICAL_W,
            y: Math.random() * LOGICAL_H,
            vx: (Math.random() - 0.5) * 7,
            vy: (Math.random() - 0.5) * 7,
            size: i % 5 === 0 ? 2 : 1,
            color: i % 3 === 0 ? '#f43f5e' : i % 2 === 0 ? '#c084fc' : '#f8fafc',
            phase: Math.random() * Math.PI * 2,
          });
        } else if (stageId === 9) {
          // Steam puffs & brass sparks
          particles.push({
            x: Math.random() * LOGICAL_W,
            y: Math.random() * LOGICAL_H,
            vx: (Math.random() - 0.5) * 8,
            vy: -(12 + Math.random() * 14),
            size: i % 3 === 0 ? 3 : 2,
            color: i % 3 === 0 ? '#fde047' : '#e2e8f0',
            phase: Math.random() * Math.PI * 2,
          });
        } else if (stageId === 10) {
          // Rising underwater teal bubbles
          particles.push({
            x: Math.random() * LOGICAL_W,
            y: Math.random() * LOGICAL_H,
            vx: (Math.random() - 0.5) * 6,
            vy: -(10 + Math.random() * 10),
            size: i % 4 === 0 ? 3 : 2,
            color: i % 2 === 0 ? '#5eead4' : '#e0f2fe',
            phase: Math.random() * Math.PI * 2,
          });
        } else if (stageId === 11) {
          // Crimson blood-moon petals
          particles.push({
            x: Math.random() * LOGICAL_W,
            y: Math.random() * LOGICAL_H,
            vx: 5 + Math.random() * 8,
            vy: 8 + Math.random() * 10,
            size: i % 3 === 0 ? 2 : 1,
            color: i % 2 === 0 ? '#fb7185' : '#e11d48',
            phase: Math.random() * Math.PI * 2,
          });
        } else {
          // Golden constellation stardust
          particles.push({
            x: Math.random() * LOGICAL_W,
            y: Math.random() * LOGICAL_H,
            vx: (Math.random() - 0.5) * 5,
            vy: -(4 + Math.random() * 6),
            size: i % 3 === 0 ? 2 : 1,
            color: i % 3 === 0 ? '#fef08a' : i % 2 === 0 ? '#f0abfc' : '#38bdf8',
            phase: Math.random() * Math.PI * 2,
          });
        }
      }

      emberSparks.length = 0;
      if (difficulty === 'HARD' || difficulty === 'NIGHTMARE') {
        for (let i = 0; i < 16; i++) {
          emberSparks.push({
            x: Math.random() * LOGICAL_W,
            y: Math.random() * LOGICAL_H,
            vx: (Math.random() - 0.5) * 14,
            vy: -(20 + Math.random() * 20),
            size: i % 3 === 0 ? 2 : 1,
            color: difficulty === 'HARD' ? (i % 2 === 0 ? '#ef4444' : '#fca5a5') : i % 2 === 0 ? '#a855f7' : '#e9d5ff',
            phase: Math.random() * Math.PI * 2,
          });
        }
      }
    };
    seedParticles();

    let lastTime = performance.now();
    let t = 0;
    let lightningTimer = 2.4;
    let lightningFlash = 0;
    let lightningX = 80;
    let raf = 0;

    const drawBossSilhouette = (time: number, alpha: number, tint: string) => {
      if (!silCtx) return;
      silCtx.clearRect(0, 0, 96, 96);
      silCtx.globalCompositeOperation = 'source-over';
      silCtx.imageSmoothingEnabled = false;
      drawPixelEnemy(silCtx, bossType, 48, 52, 27, time, false, false, false, time * 0.65);
      silCtx.globalCompositeOperation = 'source-in';
      silCtx.fillStyle = tint;
      silCtx.fillRect(0, 0, 96, 96);
      silCtx.globalCompositeOperation = 'source-over';

      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.drawImage(silCanvas, Math.round(LOGICAL_W / 2 - 38), Math.round(6 + Math.sin(time * 1.4) * 2), 76, 76);
      ctx.restore();
    };

    const drawPixelGear = (cx: number, cy: number, r: number, angle: number, color: string) => {
      ctx.save();
      ctx.translate(Math.round(cx), Math.round(cy));
      ctx.rotate(angle);
      ctx.strokeStyle = color;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = color;
      for (let k = 0; k < 8; k++) {
        const a = (k * Math.PI) / 4;
        ctx.fillRect(Math.round(Math.cos(a) * (r + 1) - 2), Math.round(Math.sin(a) * (r + 1) - 2), 4, 4);
      }
      ctx.fillStyle = '#090612';
      ctx.fillRect(-3, -3, 6, 6);
      ctx.restore();
    };

    const tick = (now: number) => {
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) * 0.001));
      lastTime = now;
      t += dt;

      ctx.imageSmoothingEnabled = false;

      // ── 1. STAGE SKY & BACKGROUND PROPS ──
      if (stageId === 1) {
        // Grassland
        ctx.fillStyle = '#38bdf8';
        ctx.fillRect(0, 0, LOGICAL_W, 44);
        ctx.fillStyle = '#7dd3fc';
        ctx.fillRect(0, 26, LOGICAL_W, 24);
        ctx.fillStyle = '#bae6fd';
        ctx.fillRect(0, 46, LOGICAL_W, 20);
        // Fluffy pixel clouds
        const cx1 = Math.floor((t * 6) % (LOGICAL_W + 40)) - 20;
        ctx.fillStyle = '#f0f9ff';
        ctx.fillRect(cx1, 14, 22, 6);
        ctx.fillRect(cx1 + 4, 10, 12, 4);
        // Distant forest silhouette
        for (let tx = -4; tx < LOGICAL_W + 10; tx += 12) {
          const th = 14 + ((tx * 7) % 9);
          ctx.fillStyle = '#14532d';
          ctx.fillRect(tx, 66 - th, 14, th + 4);
          ctx.fillStyle = '#166534';
          ctx.fillRect(tx + 2, 66 - th - 3, 10, 5);
        }
        // Bright pixel grass ground
        ctx.fillStyle = '#16a34a';
        ctx.fillRect(0, 68, LOGICAL_W, 36);
        ctx.fillStyle = '#22c55e';
        ctx.fillRect(0, 68, LOGICAL_W, 6);
        ctx.fillStyle = '#15803d';
        for (let gx = 4; gx < LOGICAL_W; gx += 18) {
          ctx.fillRect(gx, 78 + (gx % 7), 4, 2);
          ctx.fillRect(gx + 8, 88, 6, 2);
        }
        drawBossSilhouette(t, 0.24, '#0f2f1f');
      } else if (stageId === 2) {
        // Mushroom Swamp
        ctx.fillStyle = '#1e1b3a';
        ctx.fillRect(0, 0, LOGICAL_W, 42);
        ctx.fillStyle = '#134e4a';
        ctx.fillRect(0, 40, LOGICAL_W, 30);
        // Giant glowing swamp mushrooms
        for (const [mx, mh, cap] of [
          [24, 26, '#a855f7'],
          [134, 30, '#2dd4bf'],
          [54, 18, '#84cc16'],
        ] as const) {
          ctx.fillStyle = '#cbd5e1';
          ctx.fillRect(mx - 2, 70 - mh, 5, mh);
          ctx.fillStyle = cap;
          ctx.fillRect(mx - 9, 70 - mh - 6, 19, 8);
          ctx.fillRect(mx - 6, 70 - mh - 10, 13, 4);
          ctx.fillStyle = '#fef08a';
          ctx.fillRect(mx - 4, 70 - mh - 5, 3, 2);
          ctx.fillRect(mx + 3, 70 - mh - 7, 2, 2);
        }
        // Marsh ground
        ctx.fillStyle = '#1b352c';
        ctx.fillRect(0, 68, LOGICAL_W, 36);
        ctx.fillStyle = '#0f766e';
        ctx.fillRect(0, 72, LOGICAL_W, 8);
        ctx.fillStyle = '#2dd4bf';
        ctx.fillRect(Math.floor(18 + Math.sin(t * 2) * 3), 75, 16, 2);
        ctx.fillRect(110, 76, 18, 2);
        drawBossSilhouette(t, 0.28, '#0b2a26');
      } else if (stageId === 3) {
        // Stone Ruins
        ctx.fillStyle = '#1e293b';
        ctx.fillRect(0, 0, LOGICAL_W, 40);
        ctx.fillStyle = '#334155';
        ctx.fillRect(0, 40, LOGICAL_W, 30);
        // Mossy pillars
        for (const px of [16, 46, 114, 144]) {
          ctx.fillStyle = '#475569';
          ctx.fillRect(px - 6, 20, 12, 50);
          ctx.fillStyle = '#64748b';
          ctx.fillRect(px - 7, 18, 14, 5);
          ctx.fillRect(px - 7, 64, 14, 6);
          ctx.fillStyle = '#22c55e';
          ctx.fillRect(px - 6, 23, 5, 4);
          ctx.fillRect(px + 2, 46, 4, 6);
        }
        // Stone floor
        ctx.fillStyle = '#334155';
        ctx.fillRect(0, 68, LOGICAL_W, 36);
        ctx.fillStyle = '#475569';
        for (let sx = 0; sx < LOGICAL_W; sx += 16) {
          ctx.fillRect(sx, 68, 15, 10);
          ctx.fillRect(sx - 8, 79, 15, 10);
        }
        drawBossSilhouette(t, 0.27, '#0f172a');
      } else if (stageId === 4) {
        // Lava Forge
        ctx.fillStyle = '#2b0d0a';
        ctx.fillRect(0, 0, LOGICAL_W, 36);
        ctx.fillStyle = '#5c1c0f';
        ctx.fillRect(0, 36, LOGICAL_W, 34);
        // Obsidian crags
        ctx.fillStyle = '#1c1211';
        ctx.fillRect(0, 48, 42, 22);
        ctx.fillRect(118, 44, 42, 26);
        ctx.fillRect(14, 34, 18, 14);
        ctx.fillRect(128, 30, 16, 14);
        // Glowing lava river
        const shift = Math.floor(t * 14) % 16;
        ctx.fillStyle = '#ea580c';
        ctx.fillRect(0, 62, LOGICAL_W, 12);
        ctx.fillStyle = '#facc15';
        for (let lx = -16; lx < LOGICAL_W + 16; lx += 16) {
          ctx.fillRect(lx + shift, 65, 8, 3);
        }
        // Cracked obsidian foreground platform
        ctx.fillStyle = '#291b1a';
        ctx.fillRect(0, 72, LOGICAL_W, 32);
        ctx.fillStyle = '#ea580c';
        ctx.fillRect(28, 74, 2, 10);
        ctx.fillRect(30, 82, 8, 2);
        ctx.fillRect(122, 74, 2, 12);
        drawBossSilhouette(t, 0.32, '#240705');
      } else if (stageId === 5) {
        // Cursed Graveyard
        ctx.fillStyle = '#160d26';
        ctx.fillRect(0, 0, LOGICAL_W, 44);
        ctx.fillStyle = '#2e1065';
        ctx.fillRect(0, 44, LOGICAL_W, 26);
        // Pale crescent moon
        ctx.fillStyle = '#e9d5ff';
        ctx.fillRect(124, 10, 12, 12);
        ctx.fillStyle = '#160d26';
        ctx.fillRect(129, 8, 10, 10);
        // Pixel tombstones
        for (const tx of [20, 44, 114, 140]) {
          ctx.fillStyle = '#64748b';
          ctx.fillRect(tx - 5, 52, 10, 18);
          ctx.fillRect(tx - 3, 49, 6, 3);
          ctx.fillStyle = '#334155';
          ctx.fillRect(tx - 2, 56, 4, 2);
          ctx.fillRect(tx - 1, 55, 2, 5);
        }
        ctx.fillStyle = '#241838';
        ctx.fillRect(0, 68, LOGICAL_W, 36);
        ctx.fillStyle = '#3f2e57';
        ctx.fillRect(0, 68, LOGICAL_W, 5);
        drawBossSilhouette(t, 0.3, '#0b0517');
      } else if (stageId === 6) {
        // Frost Canyon
        ctx.fillStyle = '#0c2740';
        ctx.fillRect(0, 0, LOGICAL_W, 38);
        ctx.fillStyle = '#0284c7';
        ctx.fillRect(0, 38, LOGICAL_W, 32);
        // Ice crystal spires
        for (const [ix, ih] of [
          [16, 34],
          [38, 22],
          [124, 26],
          [144, 38],
        ] as const) {
          ctx.fillStyle = '#38bdf8';
          ctx.fillRect(ix - 6, 70 - ih, 12, ih);
          ctx.fillStyle = '#bae6fd';
          ctx.fillRect(ix - 4, 70 - ih - 6, 8, 8);
          ctx.fillStyle = '#f0f9ff';
          ctx.fillRect(ix - 2, 70 - ih - 10, 4, 6);
        }
        ctx.fillStyle = '#e0f2fe';
        ctx.fillRect(0, 68, LOGICAL_W, 36);
        ctx.fillStyle = '#7dd3fc';
        ctx.fillRect(0, 68, LOGICAL_W, 5);
        drawBossSilhouette(t, 0.25, '#082f49');
      } else if (stageId === 7) {
        // Golden Citadel
        ctx.fillStyle = '#291a0a';
        ctx.fillRect(0, 0, LOGICAL_W, 36);
        ctx.fillStyle = '#5c3c13';
        ctx.fillRect(0, 36, LOGICAL_W, 34);
        // Descending golden sunbeams
        ctx.save();
        ctx.fillStyle = 'rgba(254, 240, 138, 0.14)';
        for (const bx of [28, 74, 122]) {
          ctx.beginPath();
          ctx.moveTo(bx - 6, 0);
          ctx.lineTo(bx + 10, 0);
          ctx.lineTo(bx + 26, LOGICAL_H);
          ctx.lineTo(bx - 2, LOGICAL_H);
          ctx.closePath();
          ctx.fill();
        }
        ctx.restore();
        // Royal marble columns
        for (const rx of [18, 52, 108, 142]) {
          ctx.fillStyle = '#fef3c7';
          ctx.fillRect(rx - 5, 16, 10, 54);
          ctx.fillStyle = '#f59e0b';
          ctx.fillRect(rx - 7, 12, 14, 5);
          ctx.fillRect(rx - 7, 65, 14, 5);
          ctx.fillStyle = '#d97706';
          ctx.fillRect(rx - 1, 17, 2, 48);
        }
        // Royal golden floor + crimson carpet runner
        ctx.fillStyle = '#785322';
        ctx.fillRect(0, 68, LOGICAL_W, 36);
        ctx.fillStyle = '#991b1b';
        ctx.fillRect(54, 68, 52, 36);
        ctx.fillStyle = '#fbbf24';
        ctx.fillRect(54, 68, 3, 36);
        ctx.fillRect(103, 68, 3, 36);
        drawBossSilhouette(t, 0.25, '#3b2407');
      } else if (stageId === 8) {
        // Stage 8: Dimension Rift (deep starry void + rotating clockwork gears)
        ctx.fillStyle = '#090612';
        ctx.fillRect(0, 0, LOGICAL_W, LOGICAL_H);
        ctx.fillStyle = '#1e1b4b';
        ctx.fillRect(0, 48, LOGICAL_W, 24);
        drawPixelGear(30, 32, 16, t * 0.28, '#581c87');
        drawPixelGear(132, 26, 13, -t * 0.35, '#9d174d');
        drawPixelGear(80, 44, 22, t * 0.16, '#3b0764');
        ctx.fillStyle = '#f43f5e';
        ctx.globalAlpha = 0.4 + Math.sin(t * 4) * 0.2;
        ctx.fillRect(0, 67, LOGICAL_W, 3);
        ctx.globalAlpha = 1;
        ctx.fillStyle = '#140c24';
        ctx.fillRect(0, 69, LOGICAL_W, 35);
        ctx.fillStyle = '#a855f7';
        ctx.fillRect(20, 79, 12, 2);
        ctx.fillRect(118, 86, 16, 2);
        drawBossSilhouette(t, 0.34, '#2e0836');
      } else if (stageId === 9) {
        // Stage 9: Clockwork Tower (amber-bronze + interlocking gears)
        ctx.fillStyle = '#1f160d';
        ctx.fillRect(0, 0, LOGICAL_W, LOGICAL_H);
        ctx.fillStyle = '#3b2b18';
        ctx.fillRect(0, 38, LOGICAL_W, 32);
        drawPixelGear(34, 30, 18, t * 0.4, '#b45309');
        drawPixelGear(126, 36, 16, -t * 0.45, '#d97706');
        drawPixelGear(80, 22, 12, t * 0.6, '#f59e0b');
        ctx.fillStyle = '#2e2418';
        ctx.fillRect(0, 68, LOGICAL_W, 36);
        ctx.fillStyle = '#d97706';
        ctx.fillRect(0, 68, LOGICAL_W, 4);
        drawBossSilhouette(t, 0.32, '#2b1808');
      } else if (stageId === 10) {
        // Stage 10: Sunken Deep-Sea Temple (teal underwater rays + coral)
        ctx.fillStyle = '#082624';
        ctx.fillRect(0, 0, LOGICAL_W, LOGICAL_H);
        ctx.fillStyle = '#0f4440';
        ctx.fillRect(0, 30, LOGICAL_W, 42);
        ctx.fillStyle = 'rgba(94, 234, 212, 0.14)';
        for (const bx of [22, 72, 124]) {
          ctx.fillRect(bx, 0, 14, 70);
        }
        ctx.fillStyle = '#134e4a';
        ctx.fillRect(0, 68, LOGICAL_W, 36);
        ctx.fillStyle = '#2dd4bf';
        ctx.fillRect(16, 62, 6, 8);
        ctx.fillRect(136, 60, 8, 10);
        drawBossSilhouette(t, 0.3, '#042f2e');
      } else if (stageId === 11) {
        // Stage 11: Blood-Moon Castle (huge crimson moon + gothic towers)
        ctx.fillStyle = '#19080f';
        ctx.fillRect(0, 0, LOGICAL_W, LOGICAL_H);
        ctx.fillStyle = '#9f1239';
        ctx.fillRect(62, 10, 36, 36);
        ctx.fillStyle = '#f43f5e';
        ctx.fillRect(66, 14, 28, 28);
        ctx.fillStyle = '#2b0f1a';
        ctx.fillRect(8, 34, 24, 38);
        ctx.fillRect(128, 30, 24, 42);
        ctx.fillStyle = '#3b1523';
        ctx.fillRect(0, 68, LOGICAL_W, 36);
        ctx.fillStyle = '#e11d48';
        ctx.fillRect(0, 68, LOGICAL_W, 3);
        drawBossSilhouette(t, 0.34, '#24050e');
      } else {
        // Stage 12 FINAL: Genesis Starlight Sanctuary (nebula marble + star halo)
        ctx.fillStyle = '#0c0a24';
        ctx.fillRect(0, 0, LOGICAL_W, LOGICAL_H);
        ctx.fillStyle = '#312e81';
        ctx.fillRect(0, 36, LOGICAL_W, 34);
        ctx.fillStyle = '#fde047';
        ctx.globalAlpha = 0.25 + Math.sin(t * 3) * 0.1;
        ctx.fillRect(64, 16, 32, 32);
        ctx.globalAlpha = 1;
        ctx.fillStyle = '#1e1b4b';
        ctx.fillRect(0, 68, LOGICAL_W, 36);
        ctx.fillStyle = '#fef08a';
        ctx.fillRect(0, 68, LOGICAL_W, 4);
        ctx.fillStyle = '#f0abfc';
        ctx.fillRect(24, 80, 18, 2);
        ctx.fillRect(114, 82, 22, 2);
        drawBossSilhouette(t, 0.34, '#17133a');
      }

      // ── 2. STAGE AMBIENT PARTICLES ──
      for (const pt of particles) {
        pt.x += pt.vx * dt + (stageId === 1 || stageId === 5 ? Math.sin(t * 2 + pt.phase) * 5 * dt : 0);
        pt.y += pt.vy * dt + (stageId === 3 || stageId === 5 ? Math.cos(t * 2.5 + pt.phase) * 4 * dt : 0);
        if (pt.x < -4) pt.x = LOGICAL_W + 2;
        if (pt.x > LOGICAL_W + 4) pt.x = -2;
        if (pt.y < -4) pt.y = LOGICAL_H + 2;
        if (pt.y > LOGICAL_H + 4) pt.y = -2;
        ctx.fillStyle = pt.color;
        ctx.fillRect(Math.round(pt.x), Math.round(pt.y), pt.size, pt.size);
      }

      // ── 3. DIFFICULTY ATMOSPHERE (Nightmare storm clouds / lightning) ──
      if (difficulty === 'NIGHTMARE') {
        const cx = Math.floor((t * 10) % (LOGICAL_W + 50)) - 25;
        ctx.fillStyle = 'rgba(15, 7, 30, 0.62)';
        ctx.fillRect(0, 0, LOGICAL_W, 20);
        ctx.fillRect(cx, 12, 46, 10);
        ctx.fillRect(LOGICAL_W - cx, 10, 42, 12);

        lightningTimer -= dt;
        if (lightningTimer <= 0) {
          lightningTimer = 2.2 + Math.random() * 2.4;
          lightningFlash = 0.24;
          lightningX = 28 + Math.random() * 104;
        }
        if (lightningFlash > 0) {
          lightningFlash -= dt;
          ctx.fillStyle = `rgba(233, 213, 255, ${Math.min(0.42, lightningFlash * 2)})`;
          ctx.fillRect(0, 0, LOGICAL_W, LOGICAL_H);
          ctx.strokeStyle = '#ffffff';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.moveTo(lightningX, 0);
          ctx.lineTo(lightningX - 6, 22);
          ctx.lineTo(lightningX + 5, 36);
          ctx.lineTo(lightningX - 4, 68);
          ctx.stroke();
        }
      }

      // ── 4. FOREGROUND SELECTED SLIME(S) (calm gentle idle breathing) ──
      if (showParty && partySlots.length > 0) {
        const xs = slotPositions(partySlots.length);
        const slimeScale = partySlots.length >= 4 ? 1.05 : partySlots.length === 3 ? 1.2 : 1.32;
        const shadowW = partySlots.length >= 4 ? 19 : partySlots.length === 3 ? 22 : 24;
        partySlots.forEach((member, idx) => {
          const sx = xs[idx];
          ctx.fillStyle = 'rgba(10, 12, 20, 0.45)';
          ctx.fillRect(Math.round(sx - shadowW / 2), 84, shadowW, 4);
          drawPixelSlime(ctx, {
            x: sx,
            y: 76,
            slimeId: member.slimeId,
            evoStage: 1,
            scale: slimeScale,
            time: t + idx * 0.45,
            facingX: idx < partySlots.length / 2 ? 1 : -1,
            isMoving: false,
          });
        });
      } else {
        // Soft ground contact shadow
        ctx.fillStyle = 'rgba(10, 12, 20, 0.45)';
        ctx.fillRect(LOGICAL_W / 2 - 14, 83, 28, 5);
        drawPixelSlime(ctx, {
          x: LOGICAL_W / 2,
          y: 74,
          slimeId,
          evoStage: 1,
          scale: 1.55,
          time: t,
          facingX: 1,
          isMoving: false,
        });
      }

      // ── 5. DIFFICULTY SPARKS / VIGNETTE ──
      if (difficulty === 'HARD') {
        ctx.fillStyle = 'rgba(185, 28, 28, 0.16)';
        ctx.fillRect(0, 0, LOGICAL_W, 10);
        ctx.fillRect(0, LOGICAL_H - 10, LOGICAL_W, 10);
        ctx.fillRect(0, 0, 8, LOGICAL_H);
        ctx.fillRect(LOGICAL_W - 8, 0, 8, LOGICAL_H);
      } else if (difficulty === 'EASY') {
        drawPixelSparkle(ctx, 22, 24 + Math.sin(t * 2) * 3, 2, '#bbf7d0');
      }

      for (const sp of emberSparks) {
        sp.x += sp.vx * dt;
        sp.y += sp.vy * dt;
        if (sp.y < -4) {
          sp.y = LOGICAL_H + 2;
          sp.x = Math.random() * LOGICAL_W;
        }
        ctx.fillStyle = sp.color;
        ctx.fillRect(Math.round(sp.x), Math.round(sp.y), sp.size, sp.size);
      }

      raf = requestAnimationFrame(tick);
    };

    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [stageId, difficulty, slimeId, partyMembers]);

  const badgeXs = showParty ? slotPositions(partySlots.length) : [];

  return (
    <div className="relative w-full" style={{ maxWidth: width }}>
      <canvas
        ref={canvasRef}
        width={LOGICAL_W}
        height={LOGICAL_H}
        className="pixel-canvas block w-full h-auto bg-[#0b0d17]"
        style={{ width: '100%', aspectRatio: `${width} / ${height}` }}
      />
      {showParty &&
        partySlots.map((member, idx) => (
          <div
            key={member.peerId}
            className="pointer-events-none absolute flex flex-col items-center gap-0.5 -translate-x-1/2"
            style={{
              left: `${(badgeXs[idx] / LOGICAL_W) * 100}%`,
              top: '27%',
            }}
          >
            <span
              className={`px-1 py-0.5 border border-[#11131a] text-[8px] leading-none whitespace-nowrap ${
                member.isHost
                  ? 'bg-[#facc15] text-[#11131a]'
                  : member.isReady
                    ? 'bg-[#16a34a] text-[#fefce8]'
                    : 'bg-[#334155] text-[#cbd5e1]'
              }`}
            >
              {member.isHost ? '👑 방장' : member.isReady ? '✔ 준비 완료' : '⏳ 대기 중'}
            </span>
            <span
              className="px-1 py-0.5 bg-[#11131a]/85 border border-[#11131a] text-[9px] leading-none whitespace-nowrap"
              style={{ color: member.color }}
            >
              {member.nickname}
            </span>
          </div>
        ))}
    </div>
  );
};
