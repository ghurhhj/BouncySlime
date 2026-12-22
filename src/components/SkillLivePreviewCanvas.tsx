import React, { useEffect, useRef } from 'react';
import { ACTIVE_SKILL_MAP, getActiveSkillStats, getHealingRingHeal, getPassiveLevelDesc } from '../data/skills';
import { SLIME_MAP } from '../data/slimes';
import { ActiveSkillId, PassiveSkillId, SlimeId } from '../types/game';
import { drawPixelEnemy, drawPixelSlime, drawPixelSparkle } from '../utils/pixelArt';
import { soundEngine } from '../utils/soundEngine';

export interface SelectedSkillPreview {
  kind: 'signature' | 'active' | 'passive';
  id: string;
}

interface SkillLivePreviewCanvasProps {
  selected: SelectedSkillPreview;
  level: 1 | 10 | 50;
  playSfx: boolean;
}

interface Dummy {
  id: number;
  x: number;
  y: number;
  baseX: number;
  baseY: number;
  hp: number;
  maxHp: number;
  flash: number;
  slow: number;
  root: number;
  marked: boolean;
  ember: boolean;
  combo: number;
}

interface SimProj {
  kind: string;
  x: number;
  y: number;
  vx: number;
  vy: number;
  startX?: number;
  startY?: number;
  targetX?: number;
  targetY?: number;
  arcH?: number;
  r: number;
  color: string;
  life: number;
  maxLife: number;
  dmg: number;
  returning?: boolean;
  spin?: number;
  bounces?: number;
  hitIds: number[];
  elem?: 'poison' | 'fire' | 'frost';
  orbitAng?: number;
  orbitR?: number;
  orbitSpd?: number;
  fromEnemy?: boolean;
}

interface SimHazard {
  kind: string;
  x: number;
  y: number;
  r: number;
  maxR: number;
  color: string;
  life: number;
  maxLife: number;
  tick: number;
  dmg: number;
  angle?: number;
  width?: number;
}

interface SimText {
  x: number;
  y: number;
  vy: number;
  text: string;
  color: string;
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

const W = 300;
const H = 220;

export const SkillLivePreviewCanvas: React.FC<SkillLivePreviewCanvasProps> = ({
  selected,
  level,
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

    const resetDummies = (): Dummy[] => [
      { id: 1, x: 205, y: 68, baseX: 205, baseY: 68, hp: 1000, maxHp: 1000, flash: 0, slow: 0, root: 0, marked: false, ember: false, combo: 0 },
      { id: 2, x: 235, y: 112, baseX: 235, baseY: 112, hp: 1000, maxHp: 1000, flash: 0, slow: 0, root: 0, marked: false, ember: false, combo: 0 },
      { id: 3, x: 202, y: 158, baseX: 202, baseY: 158, hp: 1000, maxHp: 1000, flash: 0, slow: 0, root: 0, marked: false, ember: false, combo: 0 },
      { id: 4, x: 256, y: 150, baseX: 256, baseY: 150, hp: 1000, maxHp: 1000, flash: 0, slow: 0, root: 0, marked: false, ember: false, combo: 0 },
    ];

    let dummies = resetDummies();
    let projs: SimProj[] = [];
    let hazards: SimHazard[] = [];
    let texts: SimText[] = [];
    let particles: SimParticle[] = [];
    let allies: Array<{ x: number; y: number; phase: number; atkCd: number }> = [];
    let t = 0;
    let castCd = 0.15;
    let alchIdx = 0;
    let diceVal = level === 50 ? 6 : level === 10 ? 4 : 3;
    let heat = 0;
    let passiveCounter = 0;
    let px = 76;
    let py = 112;
    let lastTime = performance.now();
    let raf = 0;

    const addText = (x: number, y: number, text: string, color = '#fef08a') => {
      if (texts.length > 22) texts.shift();
      texts.push({ x: x + (Math.random() - 0.5) * 14, y, vy: -34, text, color, life: 0.72 });
    };

    const burst = (x: number, y: number, color: string, count = 7, spd = 95, size = 3) => {
      for (let i = 0; i < count; i++) {
        if (particles.length > 80) particles.shift();
        const a = Math.random() * Math.PI * 2;
        const v = spd * (0.4 + Math.random() * 0.7);
        particles.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, color, life: 0.35 + Math.random() * 0.25, size });
      }
    };

    const hitDummy = (d: Dummy, dmg: number, color = '#ffffff', crit = false) => {
      d.flash = 0.12;
      d.hp -= dmg;
      addText(d.x, d.y - 16, crit ? `${dmg}!` : `${dmg}`, crit ? '#fbbf24' : color);
      burst(d.x, d.y, color, crit ? 8 : 4, 85, crit ? 3 : 2);
      if (d.hp <= 0) {
        if (d.ember) {
          hazards.push({ kind: 'explosion', x: d.x, y: d.y, r: 8, maxR: 54, color: '#fb923c', life: 0.3, maxLife: 0.3, tick: 0, dmg });
          d.ember = false;
        }
        d.hp = d.maxHp;
        d.x = d.baseX;
        d.y = d.baseY;
        d.marked = false;
        d.combo = 0;
      }
    };

    const getDemoSlimeId = (): SlimeId => {
      if (selected.kind === 'signature') return selected.id as SlimeId;
      return 'jelly';
    };

    const demoEvo: 1 | 2 | 3 = level === 50 ? 3 : level === 10 ? 2 : 1;

    const castSkill = () => {
      const target = dummies[Math.floor(Math.random() * dummies.length)] ?? dummies[0];
      const ang = Math.atan2(target.y - py, target.x - px);

      if (selected.kind === 'signature') {
        const sid = selected.id as SlimeId;
        const dmgMult = 1 + (level - 1) * 0.14;
        const cdMult = Math.max(0.55, 1 - Math.min(9, level - 1) * 0.045);

        if (sid === 'jelly') {
          castCd = Math.max(0.32, 0.85 * cdMult);
          const shots = level >= 10 ? 4 : 1;
          if (sfxRef.current) soundEngine.playJellyShot();
          for (let s = 0; s < shots; s++) {
            const sp = (s - (shots - 1) / 2) * 0.18;
            projs.push({
              kind: 'manaBolt',
              x: px + 16,
              y: py - 2,
              vx: Math.cos(ang + sp) * 260,
              vy: Math.sin(ang + sp) * 260,
              r: 6,
              color: '#38bdf8',
              life: 1.4,
              maxLife: 1.4,
              dmg: Math.round((demoEvo >= 2 ? 23 : 18) * dmgMult),
              hitIds: [],
            });
          }
        } else if (sid === 'goblin') {
          castCd = Math.max(0.45, 1.35 * cdMult);
          target.marked = true;
          const cnt = level >= 50 ? 3 : level >= 10 ? 2 : 1;
          if (sfxRef.current) soundEngine.playGoblinDagger();
          for (let i = 0; i < cnt; i++) {
            const sp = (i - (cnt - 1) / 2) * 0.2;
            projs.push({
              kind: 'dagger',
              x: px + 14,
              y: py,
              vx: Math.cos(ang + sp) * 310,
              vy: Math.sin(ang + sp) * 310,
              r: 6,
              color: '#fde047',
              life: 1.2,
              maxLife: 1.2,
              dmg: Math.round(20 * dmgMult),
              hitIds: [],
              spin: 0,
            });
          }
          hazards.push({
            kind: 'explosion',
            x: target.x,
            y: target.y,
            r: 6,
            maxR: level >= 50 ? 52 : 34,
            color: '#fbbf24',
            life: 0.26,
            maxLife: 0.26,
            tick: 0,
            dmg: 0,
          });
        } else if (sid === 'gambler') {
          castCd = Math.max(0.28, (diceVal === 6 ? 0.5 : 0.95) * cdMult);
          diceVal = level === 50 ? (Math.random() < 0.5 ? 6 : 5) : level === 10 ? 4 : 3;
          if (sfxRef.current) soundEngine.playGamblerShot();
          const cnt = diceVal === 4 ? 3 : diceVal === 6 ? 4 : 1;
          for (let i = 0; i < cnt; i++) {
            const sp = (i - (cnt - 1) / 2) * 0.22;
            projs.push({
              kind: 'diceCard',
              x: px + 14,
              y: py,
              vx: Math.cos(ang + sp) * 255,
              vy: Math.sin(ang + sp) * 255,
              r: diceVal === 2 ? 10 : 7,
              color: diceVal === 6 ? '#f43f5e' : '#e879f9',
              life: 1.3,
              maxLife: 1.3,
              dmg: Math.round(16 * dmgMult * (diceVal === 6 ? 2 : 1)),
              hitIds: [],
              spin: 0,
            });
          }
        } else if (sid === 'alchemist') {
          castCd = Math.max(0.65, 1.3 * cdMult);
          const elems: Array<'poison' | 'fire' | 'frost'> = ['poison', 'fire', 'frost'];
          const elem = elems[alchIdx++ % 3];
          const tx = 212 + (Math.random() - 0.5) * 34;
          const ty = 112 + (Math.random() - 0.5) * 32;
          projs.push({
            kind: 'flask',
            x: px,
            y: py,
            startX: px,
            startY: py,
            targetX: tx,
            targetY: ty,
            arcH: 48,
            vx: 0,
            vy: 0,
            r: 7,
            color: elem === 'poison' ? '#4ade80' : elem === 'fire' ? '#fb923c' : '#38bdf8',
            elem,
            life: 0.52,
            maxLife: 0.52,
            dmg: Math.round(45 * dmgMult),
            hitIds: [],
            spin: 0,
          });
        } else if (sid === 'golem') {
          castCd = Math.max(0.95, 1.65 * cdMult);
          if (sfxRef.current) soundEngine.playGolemQuake();
          const rad = level === 50 ? 115 : level === 10 ? 90 : 68;
          hazards.push({
            kind: 'shockwave',
            x: px,
            y: py,
            r: 12,
            maxR: rad,
            color: '#f59e0b',
            life: 0.45,
            maxLife: 0.45,
            tick: 0,
            dmg: Math.round(50 * dmgMult),
          });
          dummies.forEach((d) => {
            if (Math.hypot(d.x - px, d.y - py) <= rad + 55) hitDummy(d, Math.round(50 * dmgMult), '#f59e0b');
          });
        } else if (sid === 'mirror') {
          castCd = Math.max(0.65, 1.25 * cdMult);
          if (sfxRef.current) soundEngine.playMirrorBeam();
          const beams = level === 50 ? 3 : 1;
          for (let b = 0; b < beams; b++) {
            const ba = ang + (b - (beams - 1) / 2) * 0.25;
            hazards.push({
              kind: 'beam',
              x: px + 10,
              y: py,
              r: 0,
              maxR: 220,
              angle: ba,
              width: level === 50 ? 12 : 7,
              color: '#38bdf8',
              life: 0.35,
              maxLife: 0.35,
              tick: 0,
              dmg: Math.round(60 * dmgMult),
            });
          }
          hitDummy(target, Math.round(60 * dmgMult), '#7dd3fc', true);
        } else if (sid === 'necro') {
          castCd = 0.85;
          if (sfxRef.current) soundEngine.playNecroSkull();
          const maxAllies = level === 50 ? 5 : level === 10 ? 3 : 2;
          if (allies.length < maxAllies) {
            allies.push({ x: px + 24, y: py + (Math.random() - 0.5) * 40, phase: Math.random() * 6, atkCd: 0.2 });
            burst(px + 24, py, '#22d3ee', 8, 70, 3);
          }
          hitDummy(target, Math.round(20 * dmgMult), '#a5f3fc');
        } else if (sid === 'mecha') {
          heat = Math.min(100, (heat + 12) % 105);
          castCd = level === 50 ? 0.14 : 0.2;
          if (sfxRef.current) soundEngine.playMechaLaser(heat);
          const dmg = Math.round(16 * dmgMult);
          const lanes = level === 50 ? 2 : 1;
          for (let l = 0; l < lanes; l++) {
            projs.push({
              kind: 'laser',
              x: px + 16,
              y: py + (l - (lanes - 1) / 2) * 10,
              vx: Math.cos(ang) * 400,
              vy: Math.sin(ang) * 400,
              r: 4,
              color: heat >= 80 ? '#ef4444' : '#fde047',
              life: 0.85,
              maxLife: 0.85,
              dmg,
              hitIds: [],
            });
          }
        } else if (sid === 'vampire') {
          castCd = Math.max(0.45, 1.1 * cdMult);
          const cnt = Math.min(8, (level >= 10 ? 5 : 2) * (demoEvo === 3 ? 2 : 1));
          for (let i = 0; i < cnt; i++) {
            const sp = (i - (cnt - 1) / 2) * 0.24;
            projs.push({
              kind: 'manaBolt',
              x: px + 14,
              y: py,
              vx: Math.cos(ang + sp) * 240,
              vy: Math.sin(ang + sp) * 240,
              r: 6,
              color: '#f43f5e',
              life: 1.35,
              maxLife: 1.35,
              dmg: Math.round(16 * dmgMult),
              hitIds: [],
            });
          }
          addText(px, py - 24, '+흡혈!', '#fb7185');
        } else if (sid === 'ninja') {
          castCd = Math.max(0.28, 0.65 * cdMult);
          const cnt = Math.min(8, level >= 10 ? 6 : 3);
          for (let i = 0; i < cnt; i++) {
            const sp = (i - (cnt - 1) / 2) * 0.16;
            projs.push({
              kind: 'sickle',
              x: px + 14,
              y: py,
              vx: Math.cos(ang + sp) * 350,
              vy: Math.sin(ang + sp) * 350,
              r: 6,
              color: '#e2e8f0',
              life: 0.95,
              maxLife: 0.95,
              dmg: Math.round(12 * dmgMult),
              spin: 0,
              hitIds: [],
            });
          }
        } else if (sid === 'thunder') {
          castCd = Math.max(0.65, 1.6 * cdMult);
          projs.push({
            kind: 'orb',
            x: px + 14,
            y: py,
            vx: Math.cos(ang) * 180,
            vy: Math.sin(ang) * 180,
            r: 12,
            color: '#facc15',
            life: 1.4,
            maxLife: 1.4,
            dmg: Math.round(14 * dmgMult),
            hitIds: [],
          });
          hazards.push({
            kind: 'explosion',
            x: target.x,
            y: target.y,
            r: 8,
            maxR: 48,
            color: '#38bdf8',
            life: 0.32,
            maxLife: 0.32,
            tick: 0,
            dmg: Math.round(35 * dmgMult),
          });
        } else if (sid === 'chrono') {
          castCd = Math.max(1.2, 2.2 * cdMult);
          const rad = demoEvo === 3 ? 82 : 64;
          hazards.push({
            kind: 'vortex',
            x: 205,
            y: 112,
            r: rad,
            maxR: rad,
            color: '#14b8a6',
            life: 1.8,
            maxLife: 1.8,
            tick: 0,
            dmg: Math.round(15 * dmgMult),
          });
          addText(205, 82, '감속 -60%', '#fde047');
        } else if (sid === 'majin') {
          const punchDmg =
            level <= 10
              ? Math.round(32 + (level - 1) * ((95 - 32) / 9))
              : Math.round(95 * Math.pow(1.12, level - 10));
          castCd = Math.max(0.45, level <= 10 ? 1.05 - (level - 1) * ((1.05 - 0.65) / 9) : 0.65);
          if (sfxRef.current) soundEngine.playPunchImpact();
          const dist = Math.hypot(target.x - px, target.y - py);
          hazards.push({
            kind: 'majinPunch',
            x: px + 8,
            y: py - 2,
            r: 0,
            maxR: dist,
            angle: ang,
            width: demoEvo === 3 ? 16 : 12,
            color: '#f472b6',
            life: 0.24,
            maxLife: 0.24,
            tick: 0,
            dmg: punchDmg,
          });
          hitDummy(target, punchDmg, '#f9a8d4', level >= 50);
          if (level >= 10) {
            hazards.push({
              kind: 'shockwave',
              x: target.x,
              y: target.y,
              r: 6,
              maxR: 34,
              color: '#fbcfe8',
              life: 0.28,
              maxLife: 0.28,
              tick: 0,
              dmg: Math.round(punchDmg * 0.4),
            });
          }
        }
        return;
      }

      if (selected.kind === 'active') {
        const aid = selected.id as ActiveSkillId;
        const st = getActiveSkillStats(aid, level);
        castCd = Math.max(0.45, Math.min(1.6, st.cooldown * 0.6));
        const visualRad = Math.min(82, Math.max(24, (st.radius ?? 55) * 0.62));

        if (aid === 'slimeVortex') {
          hazards.push({ kind: 'vortex', x: 215, y: 112, r: visualRad, maxR: visualRad, color: '#818cf8', life: 1.0, maxLife: 1.0, tick: 0, dmg: st.damage });
        } else if (aid === 'boomerangSickle') {
          const cnt = Math.min(4, st.count ?? 1);
          for (let i = 0; i < cnt; i++) {
            const a = ang + (i - (cnt - 1) / 2) * 0.3;
            projs.push({ kind: 'sickle', x: px, y: py, vx: Math.cos(a) * 210, vy: Math.sin(a) * 210, r: 10, color: '#fbbf24', life: 1.2, maxLife: 1.2, dmg: st.damage, spin: 0, hitIds: [] });
          }
        } else if (aid === 'chainEmber') {
          target.ember = true;
          hitDummy(target, st.damage, '#fb923c');
          hazards.push({ kind: 'explosion', x: target.x, y: target.y, r: 6, maxR: Math.min(60, (st.radius ?? 55) * 0.55), color: '#fb923c', life: 0.35, maxLife: 0.35, tick: 0, dmg: st.damage });
        } else if (aid === 'ricochetOrb') {
          projs.push({ kind: 'orb', x: px + 10, y: py, vx: Math.cos(ang) * 260, vy: Math.sin(ang) * 260, r: 7, color: '#facc15', life: 1.6, maxLife: 1.6, dmg: st.damage, bounces: Math.min(6, st.bounces ?? 2), hitIds: [] });
        } else if (aid === 'linearBeam') {
          if (sfxRef.current) soundEngine.playLaser();
          const bw = Math.min(28, Math.max(6, (st.beamWidth ?? 12) * 0.55));
          hazards.push({ kind: 'beam', x: px, y: py, r: 0, maxR: 260, angle: ang, width: bw, color: '#22d3ee', life: 0.42, maxLife: 0.42, tick: 0, dmg: st.damage });
          if (level >= 5) {
            hazards.push({ kind: 'beam', x: 205, y: 112, r: 0, maxR: 120, angle: ang + Math.PI / 2, width: bw * 0.8, color: '#22d3ee', life: 0.42, maxLife: 0.42, tick: 0, dmg: st.damage });
          }
          hitDummy(target, st.damage, '#67e8f9', true);
        } else if (aid === 'jellyMine') {
          hazards.push({ kind: 'mine', x: 200 + (Math.random() - 0.5) * 40, y: 112 + (Math.random() - 0.5) * 40, r: 8, maxR: visualRad, color: '#fb7185', life: 0.75, maxLife: 0.75, tick: 0, dmg: st.damage });
        } else if (aid === 'giantSnowball') {
          projs.push({ kind: 'snowball', x: px + 10, y: py, vx: Math.cos(ang) * 145, vy: Math.sin(ang) * 145, r: 10, color: '#bae6fd', life: 1.5, maxLife: 1.5, dmg: st.damage, hitIds: [] });
        } else if (aid === 'thornVines') {
          hazards.push({ kind: 'thorns', x: 215, y: 112, r: visualRad, maxR: visualRad, color: '#22c55e', life: 1.1, maxLife: 1.1, tick: 0, dmg: st.damage });
        } else if (aid === 'lightningRods') {
          if (sfxRef.current) soundEngine.playLaser();
          hazards.push({ kind: 'lightning', x: target.x, y: target.y, r: 10, maxR: 50, color: '#38bdf8', life: 0.4, maxLife: 0.4, tick: 0, dmg: st.damage });
          hitDummy(target, st.damage, '#7dd3fc', true);
        } else if (aid === 'flameRing') {
          const cnt = Math.min(6, Math.max(2, st.count ?? 2));
          projs = projs.filter((p) => p.kind !== 'flameOrbit');
          for (let i = 0; i < cnt; i++) {
            projs.push({ kind: 'flameOrbit', x: px, y: py, vx: 0, vy: 0, r: 7, color: '#f97316', life: 2.5, maxLife: 2.5, dmg: st.damage, orbitAng: (Math.PI * 2 * i) / cnt, orbitR: 38, orbitSpd: 4.5, hitIds: [] });
          }
          castCd = 1.4;
        } else if (aid === 'iceShards') {
          const cnt = Math.min(9, Math.max(3, st.count ?? 3));
          for (let i = 0; i < cnt; i++) {
            const a = ang + (i - (cnt - 1) / 2) * 0.16;
            projs.push({ kind: 'icicle', x: px + 10, y: py, vx: Math.cos(a) * 260, vy: Math.sin(a) * 260, r: 5, color: '#67e8f9', life: 1.1, maxLife: 1.1, dmg: st.damage, hitIds: [] });
          }
        } else if (aid === 'gravityHammer') {
          if (sfxRef.current) soundEngine.playGolemQuake();
          hazards.push({ kind: 'shockwave', x: 205, y: 112, r: 10, maxR: visualRad, color: '#a855f7', life: 0.45, maxLife: 0.45, tick: 0, dmg: st.damage });
          dummies.forEach((d) => hitDummy(d, st.damage, '#c084fc'));
        } else if (aid === 'venomWasps') {
          const cnt = Math.min(5, Math.max(2, st.count ?? 2));
          for (let i = 0; i < cnt; i++) {
            const a = ang + (Math.random() - 0.5) * 0.9;
            projs.push({ kind: 'wasp', x: px + 8, y: py, vx: Math.cos(a) * 190, vy: Math.sin(a) * 190, r: 5, color: '#a3e635', life: 1.5, maxLife: 1.5, dmg: st.damage, hitIds: [] });
          }
        } else if (aid === 'healingRing') {
          hazards.push({ kind: 'healRing', x: px, y: py, r: 12, maxR: 62, color: '#fde047', life: 0.6, maxLife: 0.6, tick: 0, dmg: st.damage });
          addText(px, py - 24, `3명+ 적중 시 +${getHealingRingHeal(level)} HP`, '#fde047');
        } else if (aid === 'oilBarrel') {
          projs.push({
            kind: 'oilBarrel',
            x: px,
            y: py,
            startX: px,
            startY: py,
            targetX: 215,
            targetY: 112,
            arcH: 46,
            vx: 0,
            vy: 0,
            r: 8,
            color: '#b45309',
            life: 0.55,
            maxLife: 0.55,
            dmg: st.damage,
            spin: 0,
            hitIds: [],
          });
        } else if (aid === 'windCyclone') {
          const cnt = Math.min(5, Math.max(2, st.count ?? 2));
          projs = projs.filter((p) => p.kind !== 'windOrbit');
          for (let i = 0; i < cnt; i++) {
            projs.push({ kind: 'windOrbit', x: px, y: py, vx: 0, vy: 0, r: 9, color: '#a5f3fc', life: 2.5, maxLife: 2.5, dmg: st.damage, orbitAng: (Math.PI * 2 * i) / cnt, orbitR: 48, orbitSpd: -4.2, hitIds: [] });
          }
          castCd = 1.4;
        } else if (aid === 'acidCloud') {
          hazards.push({ kind: 'poison', x: 212, y: 112, r: visualRad, maxR: visualRad, color: '#84cc16', life: 1.4, maxLife: 1.4, tick: 0, dmg: st.damage });
        } else if (aid === 'splittingBoulder') {
          projs.push({ kind: 'boulder', x: px + 10, y: py, vx: Math.cos(ang) * 185, vy: Math.sin(ang) * 185, r: 11, color: '#a8a29e', life: 1.4, maxLife: 1.4, dmg: st.damage, spin: 0, bounces: 1, hitIds: [] });
        }
        return;
      }

      // Passive Relic Visual Showcase
      castCd = 0.9;
      passiveCounter++;
      const pid = selected.id as PassiveSkillId;
      if (pid === 'absorptionSponge' || pid === 'crisisInstinct') {
        hazards.push({ kind: 'healRing', x: px, y: py, r: 10, maxR: 52, color: pid === 'crisisInstinct' ? '#ef4444' : '#4ade80', life: 0.5, maxLife: 0.5, tick: 0, dmg: 0 });
        addText(px, py - 24, pid === 'crisisInstinct' ? '위기 폭주!' : '+HP 흡수!', pid === 'crisisInstinct' ? '#fca5a5' : '#4ade80');
      } else if (pid === 'thornBody') {
        hazards.push({ kind: 'shockwave', x: px, y: py, r: 12, maxR: 54, color: '#a3e635', life: 0.35, maxLife: 0.35, tick: 0, dmg: 0 });
        hitDummy(dummies[0], Math.round(18 + level * 4), '#a3e635');
      } else if (pid === 'twinCrystal') {
        for (const off of [-8, 8]) {
          projs.push({ kind: 'manaBolt', x: px + 12, y: py + off, vx: Math.cos(ang) * 260, vy: Math.sin(ang) * 260, r: 5, color: '#c084fc', life: 1.2, maxLife: 1.2, dmg: 24 + level * 3, hitIds: [] });
        }
      } else if (pid === 'heavyPurse' || pid === 'gemAppraiser') {
        burst(px, py - 10, '#fbbf24', 10, 90, 3);
        addText(px, py - 26, pid === 'heavyPurse' ? '치명타 +GOLD!' : 'XP/GOLD +BONUS!', '#fde047');
        hitDummy(target, Math.round(45 + level * 6), '#fbbf24', true);
      } else if (pid === 'comboRhythm') {
        target.combo = Math.min(20, target.combo + 1);
        hitDummy(target, Math.round((15 + level * 2) * (1 + target.combo * 0.08)), '#f43f5e');
        addText(target.x, target.y - 30, `${target.combo} COMBO`, '#fda4af');
      } else {
        hitDummy(target, Math.round(28 + level * 5), '#38bdf8', pid === 'huntersEye' || pid === 'precisionLens');
        addText(px, py - 24, `Lv.${level} 활성`, '#7dd3fc');
      }
    };

    const tick = (now: number) => {
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) * 0.001));
      lastTime = now;
      t += dt;

      // Subtle motion for Light Footsteps demo
      if (selected.kind === 'passive' && selected.id === 'lightFootsteps') {
        px = 76 + Math.cos(t * 2.5) * 18;
        py = 112 + Math.sin(t * 3.2) * 26;
      } else {
        px = 76;
        py = 112 + Math.sin(t * 2.2) * 8;
      }

      castCd -= dt;
      if (castCd <= 0) castSkill();

      // Update dummies
      for (const d of dummies) {
        if (d.flash > 0) d.flash -= dt;
        if (d.slow > 0) d.slow -= dt;
        if (d.root > 0) d.root -= dt;
      }

      // Update allies (Necro)
      for (const al of allies) {
        al.phase += dt * 4;
        const tgt = dummies[0];
        const dx = tgt.x - al.x;
        const dy = tgt.y - al.y;
        const dist = Math.hypot(dx, dy) || 1;
        if (dist > 26) {
          al.x += (dx / dist) * 90 * dt;
          al.y += (dy / dist) * 90 * dt;
        } else {
          al.atkCd -= dt;
          if (al.atkCd <= 0) {
            al.atkCd = 0.6;
            hitDummy(tgt, Math.round(20 * (1 + (level - 1) * 0.14)), '#22d3ee');
          }
        }
      }

      // Update hazards
      for (let i = hazards.length - 1; i >= 0; i--) {
        const hz = hazards[i];
        hz.life -= dt;
        hz.tick -= dt;
        if (hz.kind === 'vortex') {
          for (const d of dummies) {
            const dx = hz.x - d.x;
            const dy = hz.y - d.y;
            const dist = Math.hypot(dx, dy) || 1;
            if (dist < hz.r + 35 && dist > 10) {
              d.x += (dx / dist) * 45 * dt;
              d.y += (dy / dist) * 45 * dt;
            }
          }
          if (hz.tick <= 0) {
            hz.tick = 0.35;
            hitDummy(dummies[1], Math.max(1, Math.round(hz.dmg * 0.5)), '#c084fc');
          }
        }
        if ((hz.kind === 'poison' || hz.kind === 'fire' || hz.kind === 'frost' || hz.kind === 'thorns') && hz.tick <= 0) {
          hz.tick = 0.38;
          hitDummy(dummies[Math.floor(Math.random() * dummies.length)], Math.max(1, Math.round(hz.dmg * 0.4)), hz.color);
        }
        if (hz.life <= 0) {
          if (hz.kind === 'mine') {
            hazards.push({ kind: 'explosion', x: hz.x, y: hz.y, r: 8, maxR: hz.maxR, color: '#fb7185', life: 0.3, maxLife: 0.3, tick: 0, dmg: 0 });
            dummies.forEach((d) => {
              if (Math.hypot(d.x - hz.x, d.y - hz.y) <= hz.maxR + 18) hitDummy(d, hz.dmg, '#fb7185', true);
            });
          } else if (hz.kind === 'vortex') {
            dummies.forEach((d) => {
              d.x = d.baseX;
              d.y = d.baseY;
            });
          }
          hazards.splice(i, 1);
        }
      }

      // Update projectiles
      for (let i = projs.length - 1; i >= 0; i--) {
        const pr = projs[i];
        pr.life -= dt;
        if (pr.spin !== undefined) pr.spin += dt * 13;

        if (pr.kind === 'flameOrbit' || pr.kind === 'windOrbit') {
          pr.orbitAng = (pr.orbitAng ?? 0) + (pr.orbitSpd ?? 4) * dt;
          pr.x = px + Math.cos(pr.orbitAng) * (pr.orbitR ?? 40);
          pr.y = py + Math.sin(pr.orbitAng) * (pr.orbitR ?? 40);
        } else if ((pr.kind === 'flask' || pr.kind === 'oilBarrel') && pr.startX !== undefined && pr.targetX !== undefined && pr.startY !== undefined && pr.targetY !== undefined) {
          const prog = Math.max(0, Math.min(1, 1 - pr.life / pr.maxLife));
          pr.x = pr.startX + (pr.targetX - pr.startX) * prog;
          pr.y = pr.startY + (pr.targetY - pr.startY) * prog;
        } else if (pr.kind === 'sickle') {
          if (!pr.returning && pr.life < pr.maxLife - 0.52) {
            pr.returning = true;
            pr.hitIds = [];
          }
          if (pr.returning) {
            const dx = px - pr.x;
            const dy = py - pr.y;
            const dist = Math.hypot(dx, dy) || 1;
            pr.vx = (dx / dist) * 240;
            pr.vy = (dy / dist) * 240;
          }
          pr.x += pr.vx * dt;
          pr.y += pr.vy * dt;
        } else if (pr.kind === 'wasp') {
          const tgt = dummies[Math.floor(t * 2) % dummies.length];
          const des = Math.atan2(tgt.y - pr.y, tgt.x - pr.x);
          pr.vx = pr.vx * 0.88 + Math.cos(des) * 220 * 0.12;
          pr.vy = pr.vy * 0.88 + Math.sin(des) * 220 * 0.12;
          pr.x += pr.vx * dt;
          pr.y += pr.vy * dt;
        } else {
          pr.x += pr.vx * dt;
          pr.y += pr.vy * dt;
          if (pr.kind === 'snowball') pr.r = Math.min(20, pr.r + dt * 9);
        }

        if (pr.life <= 0) {
          if (pr.kind === 'flask') {
            if (sfxRef.current) soundEngine.playFlaskShatter();
            const elem = pr.elem ?? 'poison';
            const overlap = hazards.some((h) => (h.kind === 'poison' || h.kind === 'fire' || h.kind === 'frost') && h.kind !== elem);
            hazards.push({ kind: elem, x: pr.x, y: pr.y, r: 34, maxR: 34, color: pr.color, life: 2.2, maxLife: 2.2, tick: 0.2, dmg: pr.dmg });
            burst(pr.x, pr.y, pr.color, 12, 110, 3);
            if (overlap) {
              hazards.push({ kind: 'explosion', x: pr.x, y: pr.y, r: 8, maxR: 62, color: '#fde047', life: 0.36, maxLife: 0.36, tick: 0, dmg: pr.dmg });
              addText(pr.x, pr.y - 22, '연쇄 폭발!', '#fde047');
              dummies.forEach((d) => hitDummy(d, pr.dmg, '#fde047', true));
            }
          } else if (pr.kind === 'oilBarrel') {
            hazards.push({ kind: 'fire', x: pr.x, y: pr.y, r: 40, maxR: 40, color: '#f97316', life: 1.8, maxLife: 1.8, tick: 0.2, dmg: pr.dmg });
            hazards.push({ kind: 'explosion', x: pr.x, y: pr.y, r: 8, maxR: 48, color: '#fb923c', life: 0.3, maxLife: 0.3, tick: 0, dmg: 0 });
            dummies.forEach((d) => hitDummy(d, pr.dmg, '#fb923c', true));
          }
          projs.splice(i, 1);
          continue;
        }

        if (pr.kind !== 'flask' && pr.kind !== 'oilBarrel' && pr.kind !== 'flameOrbit' && pr.kind !== 'windOrbit') {
          for (const d of dummies) {
            if (pr.hitIds.includes(d.id)) continue;
            if (Math.hypot(pr.x - d.x, pr.y - d.y) <= pr.r + 14) {
              pr.hitIds.push(d.id);
              hitDummy(d, pr.dmg, pr.color, pr.kind === 'diceCard' && diceVal === 6);
              if (pr.kind === 'orb' && (pr.bounces ?? 0) > 0) {
                pr.bounces = (pr.bounces ?? 1) - 1;
                const nextD = dummies.find((nd) => nd.id !== d.id) ?? d;
                const na = Math.atan2(nextD.y - pr.y, nextD.x - pr.x);
                pr.vx = Math.cos(na) * 260;
                pr.vy = Math.sin(na) * 260;
                pr.hitIds = [d.id];
              } else if (pr.kind === 'boulder' && (pr.bounces ?? 0) > 0) {
                pr.bounces = 0;
                for (let k = 0; k < 3; k++) {
                  const pa = (Math.PI * 2 * k) / 3 + t;
                  projs.push({ kind: 'pebble', x: pr.x, y: pr.y, vx: Math.cos(pa) * 165, vy: Math.sin(pa) * 165, r: 5, color: '#d6d3d1', life: 0.55, maxLife: 0.55, dmg: Math.round(pr.dmg * 0.5), hitIds: [d.id] });
                }
                pr.life = 0;
              } else if (pr.kind !== 'sickle' && pr.kind !== 'snowball') {
                pr.life = 0;
              }
              break;
            }
          }
        }
      }

      // Particles & floating texts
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
        ft.y += ft.vy * dt;
        ft.vy *= 0.92;
        if (ft.life <= 0) texts.splice(i, 1);
      }

      // ── RENDER ──
      ctx.imageSmoothingEnabled = false;
      ctx.fillStyle = '#1b2234';
      ctx.fillRect(0, 0, W, H);
      for (let gy = 0; gy < H; gy += 24) {
        for (let gx = 0; gx < W; gx += 24) {
          ctx.fillStyle = (Math.floor(gx / 24) + Math.floor(gy / 24)) % 2 === 0 ? '#1e273a' : '#182030';
          ctx.fillRect(gx, gy, 24, 24);
        }
      }
      // Subtle pixel arena frame
      ctx.strokeStyle = '#334155';
      ctx.lineWidth = 2;
      ctx.strokeRect(4, 4, W - 8, H - 8);

      // Hazards
      for (const hz of hazards) {
        const alpha = Math.max(0, Math.min(1, hz.life / hz.maxLife));
        ctx.save();
        if (hz.kind === 'beam') {
          const a = hz.angle ?? 0;
          const x2 = hz.x + Math.cos(a) * hz.maxR;
          const y2 = hz.y + Math.sin(a) * hz.maxR;
          ctx.globalAlpha = alpha;
          ctx.strokeStyle = hz.color;
          ctx.lineWidth = (hz.width ?? 10) + 4;
          ctx.beginPath();
          ctx.moveTo(hz.x, hz.y);
          ctx.lineTo(x2, y2);
          ctx.stroke();
          ctx.strokeStyle = '#ffffff';
          ctx.lineWidth = Math.max(2, (hz.width ?? 10) * 0.45);
          ctx.beginPath();
          ctx.moveTo(hz.x, hz.y);
          ctx.lineTo(x2, y2);
          ctx.stroke();
        } else if (hz.kind === 'majinPunch') {
          const a = hz.angle ?? 0;
          const extend = Math.sin(alpha * Math.PI);
          const len = hz.maxR * Math.min(1, extend * 1.15);
          const x2 = hz.x + Math.cos(a) * len;
          const y2 = hz.y + Math.sin(a) * len;
          // Elastic outline & pink rubber arm
          ctx.strokeStyle = '#831843';
          ctx.lineWidth = 10;
          ctx.beginPath();
          ctx.moveTo(hz.x, hz.y);
          ctx.lineTo(x2, y2);
          ctx.stroke();
          ctx.strokeStyle = '#f472b6';
          ctx.lineWidth = 6;
          ctx.beginPath();
          ctx.moveTo(hz.x, hz.y);
          ctx.lineTo(x2, y2);
          ctx.stroke();
          // Oversized pink jelly fist!
          const fr = hz.width ?? 12;
          ctx.fillStyle = '#831843';
          ctx.beginPath();
          ctx.arc(x2, y2, fr + 2, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = '#f472b6';
          ctx.beginPath();
          ctx.arc(x2, y2, fr, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = '#fbcfe8';
          ctx.beginPath();
          ctx.arc(x2 - 3, y2 - 3, Math.max(3, fr * 0.42), 0, Math.PI * 2);
          ctx.fill();
        } else if (hz.kind === 'shockwave' || hz.kind === 'explosion' || hz.kind === 'healRing') {
          const rad = hz.r + (hz.maxR - hz.r) * (1 - alpha);
          ctx.globalAlpha = alpha;
          ctx.strokeStyle = hz.color;
          ctx.lineWidth = 5;
          ctx.beginPath();
          ctx.arc(hz.x, hz.y, rad, 0, Math.PI * 2);
          ctx.stroke();
        } else if (hz.kind === 'lightning') {
          ctx.globalAlpha = alpha;
          ctx.strokeStyle = '#fef08a';
          ctx.lineWidth = 4;
          ctx.beginPath();
          ctx.moveTo(hz.x + 6, 4);
          ctx.lineTo(hz.x - 10, hz.y * 0.45);
          ctx.lineTo(hz.x + 8, hz.y * 0.72);
          ctx.lineTo(hz.x, hz.y);
          ctx.stroke();
          ctx.strokeStyle = '#38bdf8';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.arc(hz.x, hz.y, 20 * (1 - alpha * 0.4), 0, Math.PI * 2);
          ctx.stroke();
        } else if (hz.kind === 'mine') {
          ctx.fillStyle = '#14161f';
          ctx.beginPath();
          ctx.arc(hz.x, hz.y, 9, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = Math.sin(t * 24) > 0 ? '#fb7185' : '#fef08a';
          ctx.beginPath();
          ctx.arc(hz.x, hz.y, 6, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = 'rgba(251,113,133,0.45)';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.arc(hz.x, hz.y, hz.maxR, 0, Math.PI * 2);
          ctx.stroke();
        } else {
          ctx.globalAlpha = Math.min(0.45, alpha * 0.55);
          ctx.fillStyle = hz.color;
          ctx.beginPath();
          ctx.arc(hz.x, hz.y, hz.r, 0, Math.PI * 2);
          ctx.fill();
          ctx.globalAlpha = Math.min(0.9, alpha);
          ctx.strokeStyle = hz.color;
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.arc(hz.x, hz.y, hz.r, 0, Math.PI * 2);
          ctx.stroke();
        }
        ctx.restore();
      }

      // Target dummies
      for (const d of dummies) {
        drawPixelEnemy(ctx, d.id % 2 === 0 ? 'squire' : 'peasant', d.x, d.y, 13, t, d.flash > 0, d.marked, false, t);
      }

      // Allied wraiths
      for (const al of allies) {
        ctx.save();
        ctx.globalAlpha = 0.85;
        ctx.fillStyle = '#14161f';
        ctx.fillRect(Math.round(al.x) - 7, Math.round(al.y) - 7, 14, 14);
        ctx.fillStyle = '#22d3ee';
        ctx.fillRect(Math.round(al.x) - 5, Math.round(al.y) - 5, 10, 10);
        ctx.restore();
      }

      // Demo Slime
      drawPixelSlime(ctx, {
        x: px,
        y: py,
        slimeId: getDemoSlimeId(),
        evoStage: demoEvo,
        scale: 1.0,
        time: t,
        facingX: 1,
        diceValue: diceVal,
        rockArmor: 3,
        mirrorWards: 2,
      });

      // Projectiles
      for (const pr of projs) {
        ctx.save();
        if ((pr.kind === 'flask' || pr.kind === 'oilBarrel') && pr.arcH) {
          const prog = Math.max(0, Math.min(1, 1 - pr.life / pr.maxLife));
          const ay = Math.sin(prog * Math.PI) * pr.arcH;
          ctx.fillStyle = 'rgba(0,0,0,0.35)';
          ctx.fillRect(Math.round(pr.x) - 6, Math.round(pr.y) + 2, 12, 4);
          ctx.translate(Math.round(pr.x), Math.round(pr.y - ay));
          ctx.rotate(pr.spin ?? 0);
          ctx.fillStyle = '#14161f';
          ctx.fillRect(-7, -8, 14, 16);
          ctx.fillStyle = pr.color;
          ctx.fillRect(-5, -6, 10, 12);
        } else if (pr.kind === 'sickle') {
          ctx.translate(Math.round(pr.x), Math.round(pr.y));
          ctx.rotate(pr.spin ?? 0);
          ctx.strokeStyle = '#14161f';
          ctx.lineWidth = 7;
          ctx.beginPath();
          ctx.arc(0, 0, 10, -1, 1.1);
          ctx.stroke();
          ctx.strokeStyle = '#fbbf24';
          ctx.lineWidth = 4;
          ctx.beginPath();
          ctx.arc(0, 0, 10, -1, 1.1);
          ctx.stroke();
        } else if (pr.kind === 'laser') {
          const a = Math.atan2(pr.vy, pr.vx);
          ctx.translate(Math.round(pr.x), Math.round(pr.y));
          ctx.rotate(a);
          ctx.fillStyle = pr.color;
          ctx.fillRect(-9, -2, 18, 4);
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(-6, -1, 12, 2);
        } else if (pr.kind === 'dagger' || pr.kind === 'icicle') {
          const a = Math.atan2(pr.vy, pr.vx);
          ctx.translate(Math.round(pr.x), Math.round(pr.y));
          ctx.rotate(a);
          ctx.fillStyle = '#14161f';
          ctx.fillRect(-8, -3, 16, 6);
          ctx.fillStyle = pr.color;
          ctx.fillRect(-6, -2, 12, 4);
        } else {
          ctx.fillStyle = '#14161f';
          ctx.beginPath();
          ctx.arc(pr.x, pr.y, pr.r + 2, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = pr.color;
          ctx.beginPath();
          ctx.arc(pr.x, pr.y, pr.r, 0, Math.PI * 2);
          ctx.fill();
          drawPixelSparkle(ctx, pr.x - 2, pr.y - 2, 2, '#ffffff');
        }
        ctx.restore();
      }

      // Particles
      for (const pt of particles) {
        ctx.fillStyle = pt.color;
        ctx.fillRect(Math.round(pt.x), Math.round(pt.y), pt.size, pt.size);
      }

      // Floating damage texts
      ctx.font = 'bold 11px DungGeunMo, monospace';
      ctx.textAlign = 'center';
      for (const ft of texts) {
        ctx.fillStyle = '#11131a';
        ctx.fillText(ft.text, Math.round(ft.x) + 1, Math.round(ft.y) + 1);
        ctx.fillStyle = ft.color;
        ctx.fillText(ft.text, Math.round(ft.x), Math.round(ft.y));
      }

      // Top-left tier badge inside canvas
      const label =
        selected.kind === 'signature'
          ? `${SLIME_MAP[selected.id as SlimeId].signatureName} · Lv.${level}`
          : selected.kind === 'active'
            ? `${ACTIVE_SKILL_MAP[selected.id as ActiveSkillId].name} · Lv.${level}`
            : `패시브 · Lv.${level} (${getPassiveLevelDesc(selected.id as PassiveSkillId, level).slice(0, 14)})`;
      ctx.fillStyle = 'rgba(11,13,23,0.78)';
      ctx.fillRect(6, 6, W - 12, 18);
      ctx.textAlign = 'left';
      ctx.fillStyle = '#fde047';
      ctx.font = '10px DungGeunMo, monospace';
      ctx.fillText(label, 12, 19);

      // Avoid unused warning for passiveCounter
      void passiveCounter;

      raf = requestAnimationFrame(tick);
    };

    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [selected.kind, selected.id, level]);

  return (
    <canvas
      ref={canvasRef}
      width={W}
      height={H}
      className="pixel-canvas border-[3px] border-[#11131a] bg-[#14192a] mx-auto block"
      style={{ width: W, height: H }}
    />
  );
};
