import React, { useEffect, useRef } from 'react';
import { STAGE_MAP } from '../data/stages';
import { EnemyArchetype, StageId } from '../types/game';
import { drawPixelEnemy, drawPixelSlime, drawPixelSparkle } from '../utils/pixelArt';
import { soundEngine } from '../utils/soundEngine';

interface BossLivePreviewCanvasProps {
  stageId: StageId;
  bossType: EnemyArchetype;
  patternIndex: 0 | 1 | 2;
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
  reflected?: boolean;
}

interface SimTelegraph {
  kind: string;
  x: number;
  y: number;
  x2?: number;
  y2?: number;
  r: number;
  angle: number;
  width: number;
  timer: number;
  maxTimer: number;
  color: string;
}

interface SimMinion {
  type: EnemyArchetype;
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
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

const W = 320;
const H = 240;

export const BossLivePreviewCanvas: React.FC<BossLivePreviewCanvasProps> = ({
  stageId,
  bossType,
  patternIndex,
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
    let bx = 92;
    let by = 122;
    let px = 246;
    let py = 122;
    let shieldTimer = 0;
    let t = 0;
    let cycleTimer = 0.25;
    let dashTarget: { x: number; y: number } | null = null;
    let dashProgress = 0;
    let shotCd = 0.4;
    let crossAlt = 0;
    let projs: SimProj[] = [];
    let telegraphs: SimTelegraph[] = [];
    let minions: SimMinion[] = [];
    let particles: SimParticle[] = [];
    let texts: Array<{ x: number; y: number; text: string; color: string; life: number }> = [];
    let lastTime = performance.now();
    let raf = 0;

    const burst = (x: number, y: number, color: string, count = 10, spd = 110, size = 3) => {
      for (let i = 0; i < count; i++) {
        if (particles.length > 90) particles.shift();
        const a = Math.random() * Math.PI * 2;
        const v = spd * (0.35 + Math.random() * 0.7);
        particles.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, color, life: 0.4 + Math.random() * 0.25, size });
      }
    };

    const addText = (x: number, y: number, text: string, color: string) => {
      texts.push({ x, y, text, color, life: 1.0 });
    };

    const triggerPattern = () => {
      const ang = Math.atan2(py - by, px - bx);
      bx = 96;
      by = 122;
      dashTarget = null;
      dashProgress = 0;

      if (bossType === 'boss1') {
        if (patternIndex === 0) {
          // Red-line Boar Charge
          const tx = 264;
          const ty = 122;
          telegraphs.push({ kind: 'dashLine', x: bx, y: by, x2: tx, y2: ty, r: 0, angle: ang, width: 34, timer: 0.65, maxTimer: 0.65, color: '#ef4444' });
          addText(bx, by - 40, '돌진 예고!', '#fca5a5');
        } else if (patternIndex === 1) {
          // 3-way Javelin Volley
          if (sfxRef.current) soundEngine.playCrossbowTwang();
          for (let k = -1; k <= 1; k++) {
            const a = ang + k * 0.26;
            projs.push({ kind: 'javelin', x: bx + Math.cos(a) * 28, y: by + Math.sin(a) * 28, vx: Math.cos(a) * 210, vy: Math.sin(a) * 210, r: 7, color: '#e2e8f0', life: 1.6 });
          }
          addText(bx, by - 40, '3방향 투창!', '#fde047');
        } else {
          // Summon 3 Hunting Hounds
          minions = [];
          for (let k = -1; k <= 1; k++) {
            const sa = ang + k * 0.78;
            const sx = bx + Math.cos(sa) * 58;
            const sy = by + Math.sin(sa) * 58;
            minions.push({ type: 'hound', x: sx, y: sy, vx: Math.cos(sa) * 40, vy: Math.sin(sa) * 40, life: 2.6 });
            burst(sx, sy, '#f59e0b', 8, 90, 3);
          }
          addText(bx, by - 40, '사냥개 3기 소환!', '#fbbf24');
        }
      } else if (bossType === 'boss2') {
        if (patternIndex === 0) {
          // Earthquake Slam 360° rock ring
          telegraphs.push({ kind: 'earthquakeRing', x: bx, y: by, r: 88, angle: 0, width: 0, timer: 0.7, maxTimer: 0.7, color: '#22d3ee' });
          addText(bx, by - 42, '지진 강타!', '#67e8f9');
        } else if (patternIndex === 1) {
          // Falling Boulders with ground shadows
          for (let k = 0; k < 4; k++) {
            const tx = 165 + k * 34 + (Math.random() - 0.5) * 22;
            const ty = 78 + (k % 2) * 86 + (Math.random() - 0.5) * 24;
            telegraphs.push({ kind: 'fallingBoulder', x: tx, y: ty, r: 28, angle: 0, width: 0, timer: 0.72 + k * 0.1, maxTimer: 0.72 + k * 0.1, color: '#a8a29e' });
          }
          addText(px, py - 30, '낙석 주의!', '#d6d3d1');
        } else {
          // 4s Runic Stone Shield reflecting projectiles
          shieldTimer = 3.2;
          if (sfxRef.current) soundEngine.playMirror();
          burst(bx, by, '#22d3ee', 14, 100, 3);
          addText(bx, by - 44, '룬 석갑 방어막!', '#22d3ee');
        }
      } else if (bossType === 'boss3') {
        if (patternIndex === 0) {
          // Spiral Cursed Skulls
          if (sfxRef.current) soundEngine.playNecroSkull();
          for (let k = 0; k < 8; k++) {
            const a = t + (Math.PI * 2 * k) / 8;
            projs.push({ kind: 'skull', x: bx + Math.cos(a) * 18, y: by + Math.sin(a) * 18, vx: Math.cos(a) * 120, vy: Math.sin(a) * 120, r: 7, color: '#c084fc', life: 2.0 });
          }
          addText(bx, by - 40, '나선 해골 탄막!', '#e9d5ff');
        } else if (patternIndex === 1) {
          // Grasping Bone Hands
          for (let k = 0; k < 3; k++) {
            const tx = 188 + k * 42;
            const ty = 122 + (k - 1) * 44;
            telegraphs.push({ kind: 'boneHand', x: tx, y: ty, r: 28, angle: 0, width: 0, timer: 0.65 + k * 0.12, maxTimer: 0.65 + k * 0.12, color: '#a855f7' });
          }
          addText(px, py - 30, '뼈 손아귀!', '#d8b4fe');
        } else {
          // Raise 4 Skeleton Guards
          minions = [];
          for (let k = 0; k < 4; k++) {
            const sa = (k * Math.PI) / 2 + 0.4;
            const sx = bx + Math.cos(sa) * 56;
            const sy = by + Math.sin(sa) * 56;
            minions.push({ type: 'skeleton', x: sx, y: sy, vx: Math.cos(sa) * 28, vy: Math.sin(sa) * 28, life: 2.6 });
            burst(sx, sy, '#c084fc', 8, 85, 3);
          }
          addText(bx, by - 42, '해골 근위병 4기!', '#c084fc');
        }
      } else if (bossType === 'bossSwamp') {
        if (patternIndex === 0) {
          for (let k = 0; k < 3; k++) {
            const tx = 185 + k * 42;
            const ty = 122 + (k - 1) * 42;
            telegraphs.push({ kind: 'sporeCloud', x: tx, y: ty, r: 34, angle: 0, width: 0, timer: 0.7 + k * 0.1, maxTimer: 0.7 + k * 0.1, color: '#4ade80' });
          }
          addText(px, py - 30, '독포자 폭발!', '#86efac');
        } else if (patternIndex === 1) {
          telegraphs.push({ kind: 'vineSnare', x: bx, y: by, x2: 266, y2: 122, r: 0, angle: ang, width: 24, timer: 0.65, maxTimer: 0.65, color: '#22c55e' });
          addText(bx, by - 42, '덩굴 속박!', '#4ade80');
        } else {
          minions = [];
          for (let k = 0; k < 4; k++) {
            const sa = (k * Math.PI) / 2 + 0.4;
            const sx = bx + Math.cos(sa) * 52;
            const sy = by + Math.sin(sa) * 52;
            minions.push({ type: 'miniShroom', x: sx, y: sy, vx: Math.cos(sa) * 30, vy: Math.sin(sa) * 30, life: 2.6 });
            burst(sx, sy, '#84cc16', 8, 85, 3);
          }
          addText(bx, by - 42, '미니 버섯 4기!', '#a3e635');
        }
      } else if (bossType === 'bossForge') {
        if (patternIndex === 0) {
          telegraphs.push({ kind: 'earthquakeRing', x: bx, y: by, r: 78, angle: 0, width: 0, timer: 0.65, maxTimer: 0.65, color: '#f97316' });
          for (let k = 0; k < 8; k++) {
            const a = (k * Math.PI * 2) / 8;
            projs.push({ kind: 'magma', x: bx + Math.cos(a) * 20, y: by + Math.sin(a) * 20, vx: Math.cos(a) * 145, vy: Math.sin(a) * 145, r: 6, color: '#fb923c', life: 1.8 });
          }
          addText(bx, by - 44, '모루 내려찍기!', '#fdba74');
        } else if (patternIndex === 1) {
          if (sfxRef.current) soundEngine.playFireballCast();
          for (let k = -2; k <= 2; k++) {
            const a = ang + k * 0.24;
            projs.push({ kind: 'magma', x: bx + Math.cos(a) * 26, y: by + Math.sin(a) * 26, vx: Math.cos(a) * 190, vy: Math.sin(a) * 190, r: 7, color: '#ea580c', life: 1.6 });
          }
          addText(bx, by - 42, '쇳물 5연사!', '#fb923c');
        } else {
          for (let k = 0; k < 4; k++) {
            const tx = 165 + (k % 2) * 72;
            const ty = 78 + Math.floor(k / 2) * 84;
            telegraphs.push({ kind: 'lavaPillar', x: tx, y: ty, r: 30, angle: 0, width: 0, timer: 0.62 + k * 0.14, maxTimer: 0.62 + k * 0.14, color: '#ef4444' });
          }
          addText(px, py - 30, '용암 기둥!', '#fca5a5');
        }
      } else if (bossType === 'bossFrost') {
        if (patternIndex === 0) {
          for (let wave = 0; wave < 2; wave++) {
            const off = wave * (Math.PI / 8);
            for (let k = 0; k < 8; k++) {
              const a = off + (k * Math.PI * 2) / 8;
              projs.push({ kind: 'iceLance', x: bx + Math.cos(a) * 20, y: by + Math.sin(a) * 20, vx: Math.cos(a) * 185, vy: Math.sin(a) * 185, r: 6, color: '#38bdf8', life: 1.8 });
            }
          }
          addText(bx, by - 44, '얼음 창 2파동!', '#7dd3fc');
        } else if (patternIndex === 1) {
          telegraphs.push({ kind: 'frostRing', x: bx, y: by, r: 108, angle: 0, width: 0, timer: 0.72, maxTimer: 0.72, color: '#67e8f9' });
          addText(bx, by - 44, '절대영도 링!', '#bae6fd');
        } else {
          minions = [];
          for (let k = 0; k < 3; k++) {
            const sa = (k * Math.PI * 2) / 3 + 0.3;
            const sx = bx + Math.cos(sa) * 58;
            const sy = by + Math.sin(sa) * 58;
            minions.push({ type: 'iceCyclone', x: sx, y: sy, vx: Math.cos(sa) * 32, vy: Math.sin(sa) * 32, life: 2.6 });
            burst(sx, sy, '#bae6fd', 8, 90, 3);
          }
          addText(bx, by - 44, '눈보라 회오리 3기!', '#e0f2fe');
        }
      } else if (bossType === 'bossVoid') {
        if (patternIndex === 0) {
          for (let k = -1; k <= 1; k++) {
            const a = k * (Math.PI / 3);
            telegraphs.push({ kind: 'riftSlash', x: px, y: py, r: 120, angle: a, width: 18, timer: 0.62, maxTimer: 0.62, color: '#f43f5e' });
          }
          addText(px, py - 34, '차원 균열 참격!', '#fda4af');
        } else if (patternIndex === 1) {
          telegraphs.push({ kind: 'singularity', x: bx, y: by, r: 78, angle: 0, width: 0, timer: 1.5, maxTimer: 1.5, color: '#a855f7' });
          for (let k = 0; k < 12; k++) {
            const a = (k * Math.PI * 2) / 12;
            projs.push({ kind: 'voidOrb', x: bx + Math.cos(a) * 20, y: by + Math.sin(a) * 20, vx: Math.cos(a) * 140, vy: Math.sin(a) * 140, r: 6, color: '#c084fc', life: 2.0 });
          }
          addText(bx, by - 44, '특이점 흡입!', '#e9d5ff');
        } else {
          minions = [];
          for (let k = 0; k < 2; k++) {
            const sy = k === 0 ? 78 : 166;
            minions.push({ type: 'shadowClone', x: bx + 28, y: sy, vx: 110, vy: 0, life: 2.4 });
            burst(bx + 28, sy, '#f43f5e', 10, 100, 3);
          }
          addText(bx, by - 44, '그림자 분신 2기!', '#fb7185');
        }
      } else if (bossType === 'bossClock') {
        if (patternIndex === 0) {
          const base = (crossAlt++ % 2) * 0.4;
          telegraphs.push({ kind: 'solarBeam', x: bx, y: by, r: 220, angle: base, width: 14, timer: 0.7, maxTimer: 0.7, color: '#fde047' });
          telegraphs.push({ kind: 'solarBeam', x: bx, y: by, r: 220, angle: base + Math.PI / 2, width: 14, timer: 0.7, maxTimer: 0.7, color: '#f59e0b' });
          addText(bx, by - 44, '시계바늘 레이저!', '#fde047');
        } else if (patternIndex === 1) {
          for (let k = 0; k < 8; k++) {
            const a = (k * Math.PI * 2) / 8;
            projs.push({ kind: 'magma', x: bx, y: by, vx: Math.cos(a) * 165, vy: Math.sin(a) * 165, r: 7, color: '#fbbf24', life: 1.9 });
          }
          addText(bx, by - 44, '8방향 톱니 버스트!', '#fde047');
        } else {
          telegraphs.push({ kind: 'dashLine', x: bx, y: by, x2: px, y2: py, r: 0, angle: 0, width: 28, timer: 0.6, maxTimer: 0.6, color: '#fb923c' });
          dashTarget = { x: Math.min(230, px), y: by };
          dashProgress = 0;
          addText(bx, by - 44, '증기 과부하 돌진!', '#e2e8f0');
        }
      } else if (bossType === 'bossAbyss') {
        if (patternIndex === 0) {
          telegraphs.push({ kind: 'dashLine', x: bx, y: by, x2: 310, y2: py, r: 0, angle: 0, width: 46, timer: 0.7, maxTimer: 0.7, color: '#2dd4bf' });
          addText(bx, by - 44, '해일 쓸기!', '#5eead4');
        } else if (patternIndex === 1) {
          telegraphs.push({ kind: 'singularity', x: px - 20, y: py, r: 76, angle: 0, width: 0, timer: 1.8, maxTimer: 1.8, color: '#14b8a6' });
          addText(px - 20, py - 34, '심해 소용돌이!', '#5eead4');
        } else {
          for (let k = 0; k < 5; k++) {
            telegraphs.push({ kind: 'lightSpear', x: 160 + k * 28, y: 80 + (k % 2) * 78, r: 28, angle: 0, width: 0, timer: 0.5 + k * 0.14, maxTimer: 0.5 + k * 0.14, color: '#38bdf8' });
          }
          addText(px, py - 30, '심해 낙뢰 폭격!', '#7dd3fc');
        }
      } else if (bossType === 'bossBlood') {
        if (patternIndex === 0) {
          for (let k = 0; k < 3; k++) {
            telegraphs.push({ kind: 'dashLine', x: bx, y: 78 + k * 42, x2: 280, y2: 160 - k * 38, r: 0, angle: 0, width: 20, timer: 0.5 + k * 0.12, maxTimer: 0.5 + k * 0.12, color: '#f43f5e' });
          }
          addText(bx, by - 44, '박쥐 회오리 돌진!', '#fda4af');
        } else if (patternIndex === 1) {
          const base = (crossAlt++ % 2) * (Math.PI / 4);
          for (const a of [base, base + Math.PI / 2]) {
            telegraphs.push({ kind: 'solarBeam', x: bx, y: by, r: 240, angle: a, width: 18, timer: 0.6, maxTimer: 0.6, color: '#f43f5e' });
          }
          addText(bx, by - 44, '십자 핏빛 창!', '#fb7185');
        } else {
          minions = [];
          for (let k = 0; k < 4; k++) {
            const a = (k * Math.PI) / 2;
            minions.push({ type: 'bloodCrystal', x: bx + Math.cos(a) * 54, y: by + Math.sin(a) * 44, vx: 0, vy: 0, life: 2.5 });
          }
          addText(bx, by - 44, '혈월 결속 수정!', '#fda4af');
        }
      } else if (bossType === 'bossAstra') {
        if (patternIndex === 0) {
          for (let k = 0; k < 5; k++) {
            const a = (k * Math.PI * 2) / 5;
            telegraphs.push({ kind: 'solarBeam', x: 180, y: 120, r: 200, angle: a, width: 12, timer: 0.7, maxTimer: 0.7, color: '#fef08a' });
          }
          addText(180, 62, '별자리 궤도 광선!', '#fef08a');
        } else if (patternIndex === 1) {
          telegraphs.push({ kind: 'radiantNova', x: bx, y: by, r: 155, angle: 0, width: 0, timer: 1.6, maxTimer: 1.6, color: '#f0abfc' });
          telegraphs.push({ kind: 'singularity', x: px, y: py, r: 42, angle: 0, width: 0, timer: 1.6, maxTimer: 1.6, color: '#4ade80' });
          addText(px, py - 28, '안전 원!', '#86efac');
        } else {
          minions = [];
          for (let k = 0; k < 3; k++) {
            minions.push({ type: 'astralAvatar', x: bx + 26, y: 74 + k * 48, vx: 40, vy: 0, life: 2.4 });
          }
          addText(bx, by - 44, '별빛 화신 3기!', '#fde047');
        }
      } else {
        // Boss 7: 태양의 심판관 세라핌
        if (patternIndex === 0) {
          const base = (crossAlt++ % 2) * (Math.PI / 4);
          for (const a of [base, base + Math.PI / 2]) {
            telegraphs.push({ kind: 'solarBeam', x: bx, y: by, r: 240, angle: a, width: 18, timer: 0.65, maxTimer: 0.65, color: '#fde047' });
          }
          addText(bx, by - 44, crossAlt % 2 === 1 ? '십자 레이저 (+)!' : '대각 레이저 (X)!', '#fef08a');
        } else if (patternIndex === 1) {
          for (let k = 0; k < 5; k++) {
            const tx = 165 + (k % 3) * 48;
            const ty = 78 + Math.floor(k / 3) * 86;
            telegraphs.push({ kind: 'lightSpear', x: tx, y: ty, r: 26, angle: 0, width: 0, timer: 0.6 + k * 0.08, maxTimer: 0.6 + k * 0.08, color: '#facc15' });
          }
          addText(px, py - 30, '빛의 창 비!', '#fef08a');
        } else {
          telegraphs.push({ kind: 'radiantNova', x: bx, y: by, r: 86, angle: 0, width: 0, timer: 0.55, maxTimer: 0.55, color: '#fef08a' });
          telegraphs.push({ kind: 'radiantNova', x: bx, y: by, r: 142, angle: 0, width: 0, timer: 1.05, maxTimer: 1.05, color: '#f59e0b' });
          addText(bx, by - 44, '이중 광휘 충격파!', '#fde047');
        }
      }
    };

    const tick = (now: number) => {
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) * 0.001));
      lastTime = now;
      t += dt;

      // Demo slime gently circles on right side to simulate dodging
      px = 244 + Math.cos(t * 2.1) * 18;
      py = 122 + Math.sin(t * 2.6) * 34;

      if (shieldTimer > 0) {
        shieldTimer -= dt;
        // Fire demo player bolts so creator sees real reflection!
        shotCd -= dt;
        if (shotCd <= 0) {
          shotCd = 0.5;
          const a = Math.atan2(by - py, bx - px);
          projs.push({ kind: 'playerBolt', x: px - 12, y: py, vx: Math.cos(a) * 180, vy: Math.sin(a) * 180, r: 5, color: '#38bdf8', life: 2.2 });
        }
      }

      if (dashTarget) {
        dashProgress += dt * 3.8;
        bx += (dashTarget.x - bx) * Math.min(1, dt * 10);
        by += (dashTarget.y - by) * Math.min(1, dt * 10);
        burst(bx, by + 18, '#d6d3d1', 1, 50, 3);
        if (dashProgress >= 1) {
          if (sfxRef.current) soundEngine.playBossImpact();
          burst(bx, by, '#fbbf24', 12, 110, 3);
          dashTarget = null;
        }
      }

      cycleTimer -= dt;
      if (cycleTimer <= 0) {
        triggerPattern();
        cycleTimer = 2.6;
      }

      // Telegraphs
      for (let i = telegraphs.length - 1; i >= 0; i--) {
        const tg = telegraphs[i];
        tg.timer -= dt;
        if (tg.timer <= 0) {
          if (tg.kind === 'dashLine' && tg.x2 !== undefined && tg.y2 !== undefined) {
            dashTarget = { x: tg.x2, y: tg.y2 };
            dashProgress = 0;
          } else if (tg.kind === 'solarBeam' || tg.kind === 'riftSlash') {
            if (sfxRef.current) soundEngine.playLaser();
            telegraphs.push({ kind: 'solarBeamFire', x: tg.x, y: tg.y, r: tg.r, angle: tg.angle, width: tg.width, timer: 0.45, maxTimer: 0.45, color: tg.color });
          } else if (tg.kind === 'vineSnare' && tg.x2 !== undefined && tg.y2 !== undefined) {
            burst(tg.x2, tg.y2, '#22c55e', 14, 100, 4);
            addText(px, py - 24, '속박!', '#4ade80');
          } else if (tg.kind === 'boneHand') {
            telegraphs.push({ kind: 'boneHandErupt', x: tg.x, y: tg.y, r: tg.r, angle: 0, width: 0, timer: 0.5, maxTimer: 0.5, color: '#e9d5ff' });
            burst(tg.x, tg.y, '#c084fc', 10, 95, 3);
          } else if (tg.kind === 'lightSpear') {
            telegraphs.push({ kind: 'lightSpearStrike', x: tg.x, y: tg.y, r: tg.r, angle: 0, width: 0, timer: 0.35, maxTimer: 0.35, color: '#fef08a' });
            burst(tg.x, tg.y, '#fde047', 12, 110, 3);
          } else if (tg.kind === 'fallingBoulder' || tg.kind === 'earthquakeRing' || tg.kind === 'radiantNova' || tg.kind === 'sporeCloud' || tg.kind === 'lavaPillar' || tg.kind === 'frostRing') {
            if (sfxRef.current) soundEngine.playGolemQuake();
            burst(tg.x, tg.y, tg.color, 14, 120, 4);
          }
          telegraphs.splice(i, 1);
        }
      }

      // Projectiles
      for (let i = projs.length - 1; i >= 0; i--) {
        const pr = projs[i];
        pr.life -= dt;
        pr.x += pr.vx * dt;
        pr.y += pr.vy * dt;
        if (pr.kind === 'playerBolt' && !pr.reflected && shieldTimer > 0) {
          if (Math.hypot(pr.x - bx, pr.y - by) <= 42) {
            pr.reflected = true;
            pr.vx = -pr.vx * 1.25;
            pr.vy = -pr.vy * 1.25;
            pr.color = '#f43f5e';
            burst(pr.x, pr.y, '#22d3ee', 8, 90, 3);
            addText(pr.x, pr.y - 12, '반사!', '#22d3ee');
          }
        }
        if (pr.life <= 0) projs.splice(i, 1);
      }

      // Minions
      for (let i = minions.length - 1; i >= 0; i--) {
        const m = minions[i];
        m.life -= dt;
        const dx = px - m.x;
        const dy = py - m.y;
        const d = Math.hypot(dx, dy) || 1;
        if (d > 26) {
          m.x += (dx / d) * 44 * dt;
          m.y += (dy / d) * 44 * dt;
        }
        if (m.life <= 0) minions.splice(i, 1);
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

      // Ground telegraphs & active attacks
      for (const tg of telegraphs) {
        const prog = Math.max(0, Math.min(1, 1 - tg.timer / tg.maxTimer));
        ctx.save();
        if ((tg.kind === 'dashLine' || tg.kind === 'vineSnare') && tg.x2 !== undefined && tg.y2 !== undefined) {
          ctx.strokeStyle = tg.kind === 'vineSnare' ? 'rgba(34, 197, 94, 0.4)' : 'rgba(239, 68, 68, 0.35)';
          ctx.lineWidth = tg.width;
          ctx.beginPath();
          ctx.moveTo(tg.x, tg.y);
          ctx.lineTo(tg.x2, tg.y2);
          ctx.stroke();
          ctx.strokeStyle = tg.color;
          ctx.lineWidth = 2;
          ctx.setLineDash([8, 5]);
          ctx.beginPath();
          ctx.moveTo(tg.x, tg.y);
          ctx.lineTo(tg.x2, tg.y2);
          ctx.stroke();
        } else if (tg.kind === 'solarBeam' || tg.kind === 'riftSlash') {
          const x1 = tg.x - Math.cos(tg.angle) * tg.r;
          const y1 = tg.y - Math.sin(tg.angle) * tg.r;
          const x2 = tg.x + Math.cos(tg.angle) * tg.r;
          const y2 = tg.y + Math.sin(tg.angle) * tg.r;
          ctx.strokeStyle = tg.kind === 'riftSlash' ? `rgba(244,63,94,${0.32 + prog * 0.5})` : `rgba(250,204,21,${0.3 + prog * 0.5})`;
          ctx.lineWidth = 4;
          ctx.setLineDash([8, 5]);
          ctx.beginPath();
          ctx.moveTo(x1, y1);
          ctx.lineTo(x2, y2);
          ctx.stroke();
        } else if (tg.kind === 'solarBeamFire') {
          const x1 = tg.x - Math.cos(tg.angle) * tg.r;
          const y1 = tg.y - Math.sin(tg.angle) * tg.r;
          const x2 = tg.x + Math.cos(tg.angle) * tg.r;
          const y2 = tg.y + Math.sin(tg.angle) * tg.r;
          ctx.globalAlpha = tg.timer / tg.maxTimer;
          ctx.strokeStyle = '#f59e0b';
          ctx.lineWidth = tg.width + 6;
          ctx.beginPath();
          ctx.moveTo(x1, y1);
          ctx.lineTo(x2, y2);
          ctx.stroke();
          ctx.strokeStyle = '#ffffff';
          ctx.lineWidth = tg.width * 0.45;
          ctx.beginPath();
          ctx.moveTo(x1, y1);
          ctx.lineTo(x2, y2);
          ctx.stroke();
        } else if (tg.kind === 'boneHandErupt') {
          const h = 24 * (tg.timer / tg.maxTimer);
          ctx.fillStyle = '#14161f';
          ctx.fillRect(tg.x - 10, tg.y - h - 2, 20, h + 6);
          ctx.fillStyle = '#e2e8f0';
          ctx.fillRect(tg.x - 8, tg.y - h, 4, h);
          ctx.fillRect(tg.x - 2, tg.y - h - 4, 4, h + 4);
          ctx.fillRect(tg.x + 4, tg.y - h + 2, 4, h - 2);
        } else if (tg.kind === 'lightSpearStrike') {
          ctx.globalAlpha = tg.timer / tg.maxTimer;
          ctx.fillStyle = '#fef08a';
          ctx.fillRect(tg.x - 6, 0, 12, tg.y);
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(tg.x - 3, 0, 6, tg.y);
        } else if (tg.kind === 'radiantNova' || tg.kind === 'frostRing') {
          ctx.strokeStyle = tg.color;
          ctx.lineWidth = 6;
          ctx.beginPath();
          ctx.arc(tg.x, tg.y, Math.max(8, tg.r * prog), 0, Math.PI * 2);
          ctx.stroke();
          ctx.strokeStyle = '#ffffff';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.arc(tg.x, tg.y, Math.max(8, tg.r * prog), 0, Math.PI * 2);
          ctx.stroke();
        } else {
          ctx.fillStyle =
            tg.kind === 'boneHand'
              ? `rgba(147,51,234,${0.18 + prog * 0.3})`
              : tg.kind === 'sporeCloud'
                ? `rgba(74,222,128,${0.2 + prog * 0.3})`
                : tg.kind === 'singularity'
                  ? 'rgba(88,28,135,0.45)'
                  : tg.kind === 'lightSpear'
                    ? `rgba(250,204,21,${0.18 + prog * 0.3})`
                    : `rgba(239,68,68,${0.18 + prog * 0.3})`;
          ctx.beginPath();
          ctx.arc(tg.x, tg.y, tg.r, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = tg.color;
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.arc(tg.x, tg.y, tg.r, 0, Math.PI * 2);
          ctx.stroke();
          if (tg.kind === 'fallingBoulder') {
            const dropY = tg.y - (1 - prog) * 110;
            ctx.fillStyle = '#14161f';
            ctx.beginPath();
            ctx.arc(tg.x, dropY, 13, 0, Math.PI * 2);
            ctx.fill();
            ctx.fillStyle = '#78716c';
            ctx.beginPath();
            ctx.arc(tg.x, dropY, 10, 0, Math.PI * 2);
            ctx.fill();
          }
        }
        ctx.restore();
      }

      // Minions
      for (const m of minions) {
        drawPixelEnemy(ctx, m.type, m.x, m.y, 13, t, false, false, false, t);
      }

      // Boss sprite (96x96 detailed!)
      drawPixelEnemy(ctx, bossType, bx, by, 30, t, false, false, false, t, telegraphs.length > 0 ? 0.35 : 0, shieldTimer > 0);

      // Demo Jelly Slime
      drawPixelSlime(ctx, {
        x: px,
        y: py,
        slimeId: 'jelly',
        evoStage: 1,
        scale: 0.9,
        time: t,
        facingX: -1,
      });

      // Projectiles
      for (const pr of projs) {
        ctx.save();
        if (pr.kind === 'javelin') {
          ctx.translate(Math.round(pr.x), Math.round(pr.y));
          ctx.rotate(Math.atan2(pr.vy, pr.vx));
          ctx.fillStyle = '#14161f';
          ctx.fillRect(-13, -3, 26, 6);
          ctx.fillStyle = '#92400e';
          ctx.fillRect(-12, -1, 18, 2);
          ctx.fillStyle = '#e2e8f0';
          ctx.fillRect(6, -2, 6, 4);
        } else if (pr.kind === 'skull') {
          ctx.translate(Math.round(pr.x), Math.round(pr.y));
          ctx.fillStyle = '#14161f';
          ctx.fillRect(-7, -7, 14, 13);
          ctx.fillStyle = '#f1f5f9';
          ctx.fillRect(-5, -5, 10, 9);
          ctx.fillStyle = '#a855f7';
          ctx.fillRect(-3, -2, 2, 2);
          ctx.fillRect(1, -2, 2, 2);
        } else if (pr.kind === 'iceLance') {
          ctx.translate(Math.round(pr.x), Math.round(pr.y));
          ctx.rotate(Math.atan2(pr.vy, pr.vx));
          ctx.fillStyle = '#14161f';
          ctx.fillRect(-13, -3, 26, 6);
          ctx.fillStyle = '#0284c7';
          ctx.fillRect(-12, -1, 16, 2);
          ctx.fillStyle = '#e0f2fe';
          ctx.fillRect(4, -2, 8, 4);
        } else if (pr.kind === 'voidOrb') {
          ctx.translate(Math.round(pr.x), Math.round(pr.y));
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
        } else if (pr.kind === 'magma') {
          ctx.translate(Math.round(pr.x), Math.round(pr.y));
          ctx.fillStyle = '#14161f';
          ctx.beginPath();
          ctx.arc(0, 0, pr.r + 2, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = pr.color;
          ctx.beginPath();
          ctx.arc(0, 0, pr.r, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = '#fef08a';
          ctx.fillRect(-2, -2, 4, 4);
        } else {
          ctx.fillStyle = '#14161f';
          ctx.beginPath();
          ctx.arc(pr.x, pr.y, pr.r + 2, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = pr.color;
          ctx.beginPath();
          ctx.arc(pr.x, pr.y, pr.r, 0, Math.PI * 2);
          ctx.fill();
          drawPixelSparkle(ctx, pr.x - 1, pr.y - 1, 2, '#ffffff');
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
  }, [stageId, bossType, patternIndex, replayNonce]);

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
