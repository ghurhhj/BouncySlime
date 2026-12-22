import React, { useEffect, useRef } from 'react';
import { STAGE_MAP } from '../data/stages';
import { EnemyArchetype, StageId } from '../types/game';
import { drawPixelEnemy, drawPixelSlime, drawPixelSparkle } from '../utils/pixelArt';
import { soundEngine } from '../utils/soundEngine';

interface MobLivePreviewCanvasProps {
  stageId: StageId;
  mobType: EnemyArchetype;
  replayNonce: number;
  playSfx: boolean;
}

interface SimProj {
  kind: string;
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  color: string;
  life: number;
}

interface SimZone {
  x: number;
  y: number;
  r: number;
  color: string;
  life: number;
  maxLife: number;
  kind: 'circle' | 'line' | 'ring';
  angle?: number;
  width?: number;
}

interface SimParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  color: string;
  life: number;
  size: number;
}

const W = 300;
const H = 220;

export const MobLivePreviewCanvas: React.FC<MobLivePreviewCanvasProps> = ({
  stageId,
  mobType,
  replayNonce,
  playSfx,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const sfxRef = useRef(playSfx);
  sfxRef.current = playSfx;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const stage = STAGE_MAP[stageId];
    let mx = 74;
    let my = 114;
    let mvx = 0;
    let mvy = 0;
    const px = 226;
    const py = 114;
    let t = 0;
    let cycleTimer = 0.25;
    let projs: SimProj[] = [];
    let zones: SimZone[] = [];
    let particles: SimParticle[] = [];
    let texts: Array<{ x: number; y: number; text: string; color: string; life: number }> = [];
    let lastTime = performance.now();
    let raf = 0;

    const burst = (x: number, y: number, color: string, count = 8, spd = 95, size = 3) => {
      for (let i = 0; i < count; i++) {
        if (particles.length > 70) particles.shift();
        const a = Math.random() * Math.PI * 2;
        const v = spd * (0.35 + Math.random() * 0.7);
        particles.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, color, life: 0.35 + Math.random() * 0.25, size });
      }
    };

    const addText = (x: number, y: number, text: string, color: string) => {
      texts.push({ x, y, text, color, life: 0.95 });
    };

    const fireAttack = () => {
      const ang = Math.atan2(py - my, px - mx);

      if (mobType === 'torchbearer') {
        if (sfxRef.current) soundEngine.playFireballCast();
        projs.push({ kind: 'fireball', x: mx + 14, y: my - 2, vx: Math.cos(ang) * 165, vy: Math.sin(ang) * 165, r: 7, color: '#f97316', life: 1.3 });
        addText(mx, my - 26, '화염구 발사!', '#fdba74');
      } else if (mobType === 'crossbowman') {
        if (sfxRef.current) soundEngine.playCrossbowTwang();
        projs.push({ kind: 'bolt', x: mx + 14, y: my - 2, vx: Math.cos(ang) * 235, vy: Math.sin(ang) * 235, r: 5, color: '#cbd5e1', life: 1.0 });
        addText(mx, my - 26, '석궁 볼트!', '#e2e8f0');
      } else if (mobType === 'lightCleric') {
        projs.push({ kind: 'lightRing', x: mx + 14, y: my - 2, vx: Math.cos(ang) * 160, vy: Math.sin(ang) * 160, r: 9, color: '#fde047', life: 1.3 });
        addText(mx, my - 26, '빛의 고리!', '#fef08a');
      } else if (mobType === 'runeMage' || mobType === 'necromancer' || mobType === 'archmage') {
        projs.push({ kind: 'curseOrb', x: mx + 14, y: my - 2, vx: Math.cos(ang) * 155, vy: Math.sin(ang) * 155, r: 7, color: '#c084fc', life: 1.35 });
        addText(mx, my - 26, '저주 구체!', '#e9d5ff');
      } else if (mobType === 'sporeSoldier' || mobType === 'miniShroom') {
        zones.push({ x: mx, y: my, r: 34, color: '#4ade80', life: 1.4, maxLife: 1.4, kind: 'circle' });
        burst(mx, my, '#84cc16', 12, 100, 4);
        addText(mx, my - 26, '독포자 구름!', '#a3e635');
      } else if (mobType === 'frogSpearman') {
        mvx = Math.cos(ang) * 240;
        mvy = Math.sin(ang) * 10;
        burst(mx, my + 8, '#2dd4bf', 8, 80, 3);
        addText(mx, my - 26, '도약 찌르기!', '#5eead4');
      } else if (mobType === 'mudShaman') {
        projs.push({ kind: 'sporeOrb', x: mx + 14, y: my - 2, vx: Math.cos(ang) * 155, vy: Math.sin(ang) * 155, r: 7, color: '#84cc16', life: 1.4 });
        addText(mx, my - 26, '둔화 포자탄!', '#bef264');
      } else if (mobType === 'flameAxeman') {
        zones.push({ x: mx + 22, y: my, r: 44, color: '#fb923c', life: 0.35, maxLife: 0.35, kind: 'ring' });
        burst(mx + 22, my, '#f97316', 10, 110, 3);
        addText(mx, my - 26, '화염 도끼 베기!', '#fdba74');
      } else if (mobType === 'magmaElemental') {
        zones.push({ x: mx, y: my + 8, r: 24, color: '#f97316', life: 1.4, maxLife: 1.4, kind: 'circle' });
        burst(mx, my + 6, '#facc15', 6, 65, 3);
        addText(mx, my - 26, '불씨 장판 생성!', '#fde047');
      } else if (mobType === 'moltenThrower') {
        if (sfxRef.current) soundEngine.playFireballCast();
        projs.push({ kind: 'moltenSlag', x: mx + 14, y: my - 2, vx: Math.cos(ang) * 170, vy: Math.sin(ang) * 170, r: 8, color: '#ea580c', life: 1.15 });
        addText(mx, my - 26, '쇳물 투척!', '#fb923c');
      } else if (mobType === 'frostWolfRider') {
        mvx = Math.cos(ang) * 260;
        burst(mx, my + 8, '#7dd3fc', 10, 90, 3);
        addText(mx, my - 26, '서리 돌진!', '#bae6fd');
      } else if (mobType === 'iceArcher') {
        if (sfxRef.current) soundEngine.playCrossbowTwang();
        projs.push({ kind: 'iceArrow', x: mx + 14, y: my - 2, vx: Math.cos(ang) * 230, vy: Math.sin(ang) * 230, r: 6, color: '#38bdf8', life: 1.0 });
        addText(mx, my - 26, '얼음 화살!', '#7dd3fc');
      } else if (mobType === 'cryomancer') {
        zones.push({ x: px, y: py, r: 36, color: '#38bdf8', life: 0.9, maxLife: 0.9, kind: 'circle' });
        burst(px, py, '#e0f2fe', 12, 100, 3);
        addText(px, py - 30, '얼음 송곳!', '#bae6fd');
      } else if (mobType === 'riftExecutioner') {
        burst(mx, my, '#a855f7', 10, 90, 3);
        mx = mx > 110 ? 74 : 158;
        burst(mx, my, '#f43f5e', 10, 110, 3);
        zones.push({ x: mx + 18, y: my, r: 46, color: '#c084fc', life: 0.35, maxLife: 0.35, kind: 'ring' });
        addText(mx, my - 28, '차원 점멸 참격!', '#e9d5ff');
      } else if (mobType === 'voidEye') {
        for (let k = -1; k <= 1; k++) {
          const a = ang + k * 0.24;
          projs.push({ kind: 'voidOrb', x: mx + 14, y: my - 2, vx: Math.cos(a) * 185, vy: Math.sin(a) * 185, r: 7, color: '#c084fc', life: 1.25 });
        }
        addText(mx, my - 28, '공허 3연탄!', '#f0abfc');
      } else if (mobType === 'fallenArchangel') {
        zones.push({ x: mx + 10, y: my, r: 220, color: '#f43f5e', life: 0.75, maxLife: 0.75, kind: 'line', angle: ang, width: 12 });
        addText(mx, my - 28, '진홍 레이저!', '#fda4af');
      } else if (mobType === 'fallenKnightSpirit') {
        mvx = Math.cos(ang) * 280;
        burst(mx, my, '#22d3ee', 10, 95, 3);
        addText(mx, my - 28, '원혼 고속 돌격!', '#67e8f9');
      } else if (mobType === 'sawDrone' || mobType === 'electricJelly') {
        zones.push({ x: mx, y: my, r: 52, color: mobType === 'sawDrone' ? '#ef4444' : '#facc15', life: 0.45, maxLife: 0.45, kind: 'ring' });
        addText(mx, my - 28, mobType === 'sawDrone' ? '자폭 충격!' : '전기 방출!', '#fef08a');
      } else if (mobType === 'steamFlamer') {
        for (let k = -1; k <= 1; k++) {
          const a = ang + k * 0.25;
          projs.push({ kind: 'fire', x: mx + 14, y: my, vx: Math.cos(a) * 160, vy: Math.sin(a) * 160, r: 7, color: '#fb923c', life: 0.7 });
        }
        addText(mx, my - 28, '증기 화염!', '#fed7aa');
      } else if (mobType === 'tentacleShaman' || mobType === 'bloodMage' || mobType === 'starJudge' || mobType === 'astralAvatar') {
        const cnt = mobType === 'starJudge' ? 5 : 3;
        const col = mobType === 'tentacleShaman' ? '#5eead4' : mobType === 'bloodMage' ? '#f43f5e' : '#fde047';
        for (let k = 0; k < cnt; k++) {
          const a = ang + (k - (cnt - 1) / 2) * 0.3;
          projs.push({ kind: 'voidOrb', x: mx + 14, y: my, vx: Math.cos(a) * 175, vy: Math.sin(a) * 175, r: 6, color: col, life: 1.25 });
        }
        addText(mx, my - 28, '탄막 사격!', col);
      } else if (mobType === 'primalChaos') {
        mx = mx > 110 ? 74 : 158;
        burst(mx, my, '#38bdf8', 10, 100, 3);
        addText(mx, my - 28, '혼돈 점멸!', '#f0abfc');
      } else if (mobType === 'bloodCrystal') {
        zones.push({ x: mx, y: my, r: 44, color: '#f43f5e', life: 0.7, maxLife: 0.7, kind: 'ring' });
        addText(mx, my - 28, '생명력 흡수 40/s', '#fda4af');
      } else {
        mvx = Math.cos(ang) * 160;
        addText(mx, my - 26, '근접 돌진!', '#fef08a');
      }
    };

    const tick = (now: number) => {
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) * 0.001));
      lastTime = now;
      t += dt;

      // Reset position smoothly back to left side so demo loops cleanly
      mx += mvx * dt;
      my += mvy * dt;
      mvx *= 0.9;
      mvy *= 0.9;
      if (mx > 175 || Math.abs(mvx) < 6) {
        const targetX = mobType === 'riftExecutioner' ? mx : 76 + Math.sin(t * 2.4) * 10;
        mx += (targetX - mx) * Math.min(1, dt * 4);
      }
      my = 114 + Math.sin(t * 3.1) * 12;

      cycleTimer -= dt;
      if (cycleTimer <= 0) {
        fireAttack();
        cycleTimer = 1.75;
      }

      for (let i = projs.length - 1; i >= 0; i--) {
        const pr = projs[i];
        pr.life -= dt;
        pr.x += pr.vx * dt;
        pr.y += pr.vy * dt;
        if (Math.hypot(pr.x - px, pr.y - py) <= 22) {
          burst(pr.x, pr.y, pr.color, 7, 90, 3);
          if (pr.kind === 'moltenSlag') {
            zones.push({ x: pr.x, y: pr.y, r: 28, color: '#f97316', life: 0.9, maxLife: 0.9, kind: 'circle' });
          } else if (pr.kind === 'sporeOrb' || pr.kind === 'iceArrow') {
            addText(px, py - 24, '둔화 -20%', pr.kind === 'iceArrow' ? '#7dd3fc' : '#bef264');
          }
          projs.splice(i, 1);
          continue;
        }
        if (pr.life <= 0) projs.splice(i, 1);
      }

      for (let i = zones.length - 1; i >= 0; i--) {
        zones[i].life -= dt;
        if (zones[i].life <= 0) zones.splice(i, 1);
      }
      for (let i = particles.length - 1; i >= 0; i--) {
        const pt = particles[i];
        pt.life -= dt;
        pt.x += pt.vx * dt;
        pt.y += pt.vy * dt;
        if (pt.life <= 0) particles.splice(i, 1);
      }
      for (let i = texts.length - 1; i >= 0; i--) {
        const ft = texts[i];
        ft.life -= dt;
        ft.y -= 18 * dt;
        if (ft.life <= 0) texts.splice(i, 1);
      }

      // ── RENDER ──
      ctx.imageSmoothingEnabled = false;
      ctx.fillStyle = stage.tileB;
      ctx.fillRect(0, 0, W, H);
      for (let gy = 0; gy < H; gy += 24) {
        for (let gx = 0; gx < W; gx += 24) {
          ctx.fillStyle = (Math.floor(gx / 24) + Math.floor(gy / 24)) % 2 === 0 ? stage.tileA : stage.tileB;
          ctx.fillRect(gx, gy, 24, 24);
        }
      }
      ctx.strokeStyle = '#11131a';
      ctx.lineWidth = 4;
      ctx.strokeRect(2, 2, W - 4, H - 4);

      for (const z of zones) {
        const alpha = Math.max(0, Math.min(1, z.life / z.maxLife));
        ctx.save();
        if (z.kind === 'line') {
          const ang = z.angle ?? 0;
          ctx.globalAlpha = alpha * 0.85;
          ctx.strokeStyle = z.color;
          ctx.lineWidth = z.width ?? 10;
          ctx.beginPath();
          ctx.moveTo(z.x, z.y);
          ctx.lineTo(z.x + Math.cos(ang) * z.r, z.y + Math.sin(ang) * z.r);
          ctx.stroke();
          ctx.strokeStyle = '#ffffff';
          ctx.lineWidth = 3;
          ctx.stroke();
        } else if (z.kind === 'ring') {
          ctx.globalAlpha = alpha;
          ctx.strokeStyle = z.color;
          ctx.lineWidth = 6;
          ctx.beginPath();
          ctx.arc(z.x, z.y, z.r * (1 - alpha * 0.35), 0, Math.PI * 2);
          ctx.stroke();
        } else {
          ctx.globalAlpha = alpha * 0.45;
          ctx.fillStyle = z.color;
          ctx.beginPath();
          ctx.arc(z.x, z.y, z.r, 0, Math.PI * 2);
          ctx.fill();
          ctx.globalAlpha = alpha;
          ctx.strokeStyle = z.color;
          ctx.lineWidth = 2;
          ctx.stroke();
        }
        ctx.restore();
      }

      drawPixelEnemy(ctx, mobType, mx, my, 20, t, false, mobType === 'fallenKnightSpirit', false, t);

      drawPixelSlime(ctx, {
        x: px,
        y: py,
        slimeId: 'jelly',
        evoStage: 1,
        scale: 0.9,
        time: t,
        facingX: -1,
      });

      for (const pr of projs) {
        ctx.save();
        ctx.translate(Math.round(pr.x), Math.round(pr.y));
        if (pr.kind === 'bolt' || pr.kind === 'iceArrow') {
          ctx.rotate(Math.atan2(pr.vy, pr.vx));
          ctx.fillStyle = '#14161f';
          ctx.fillRect(-10, -3, 20, 6);
          ctx.fillStyle = pr.kind === 'iceArrow' ? '#0284c7' : '#92400e';
          ctx.fillRect(-9, -1, 13, 2);
          ctx.fillStyle = pr.kind === 'iceArrow' ? '#e0f2fe' : '#e2e8f0';
          ctx.fillRect(4, -2, 6, 4);
        } else if (pr.kind === 'lightRing') {
          ctx.strokeStyle = '#14161f';
          ctx.lineWidth = 6;
          ctx.beginPath();
          ctx.arc(0, 0, pr.r, 0, Math.PI * 2);
          ctx.stroke();
          ctx.strokeStyle = '#fde047';
          ctx.lineWidth = 3;
          ctx.stroke();
        } else if (pr.kind === 'voidOrb') {
          ctx.fillStyle = '#14161f';
          ctx.beginPath();
          ctx.arc(0, 0, pr.r + 2, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = '#581c87';
          ctx.beginPath();
          ctx.arc(0, 0, pr.r, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = '#f43f5e';
          ctx.fillRect(-2, -2, 4, 4);
        } else {
          ctx.fillStyle = '#14161f';
          ctx.beginPath();
          ctx.arc(0, 0, pr.r + 2, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = pr.color;
          ctx.beginPath();
          ctx.arc(0, 0, pr.r, 0, Math.PI * 2);
          ctx.fill();
          drawPixelSparkle(ctx, -1, -1, 2, '#ffffff');
        }
        ctx.restore();
      }

      for (const pt of particles) {
        ctx.fillStyle = pt.color;
        ctx.fillRect(Math.round(pt.x), Math.round(pt.y), pt.size, pt.size);
      }

      ctx.font = 'bold 11px DungGeunMo, monospace';
      ctx.textAlign = 'center';
      for (const ft of texts) {
        ctx.fillStyle = '#11131a';
        ctx.fillText(ft.text, Math.round(ft.x) + 1, Math.round(ft.y) + 1);
        ctx.fillStyle = ft.color;
        ctx.fillText(ft.text, Math.round(ft.x), Math.round(ft.y));
      }

      raf = requestAnimationFrame(tick);
    };

    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [stageId, mobType, replayNonce]);

  return (
    <canvas
      ref={canvasRef}
      width={W}
      height={H}
      className="pixel-canvas border-[3px] border-[#11131a] bg-[#0b0d17] mx-auto block"
      style={{ width: W, height: H }}
    />
  );
};
