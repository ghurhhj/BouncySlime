import { EnemyArchetype, SlimeId, StageConfig, StageId } from '../types/game';
import { SLIME_MAP } from '../data/slimes';

const OUTLINE = '#11131a';

// Offscreen sprite cache for blazing 60fps pixel-crisp blitting
const spriteCache = new Map<string, HTMLCanvasElement>();

function makeOffscreen(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;
  ctx.imageSmoothingEnabled = false;
  return [c, ctx];
}

// Helper: draw pixel-grid filled ellipse with optional outline
function drawPixelEllipse(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  fill: string,
  outline?: string
): void {
  const x0 = Math.floor(cx - rx - 1);
  const x1 = Math.ceil(cx + rx + 1);
  const y0 = Math.floor(cy - ry - 1);
  const y1 = Math.ceil(cy + ry + 1);
  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      const dx = (x + 0.5 - cx) / rx;
      const dy = (y + 0.5 - cy) / ry;
      const d = dx * dx + dy * dy;
      if (d <= 1.0) {
        ctx.fillStyle = fill;
        ctx.fillRect(x, y, 1, 1);
      } else if (outline) {
        const odx = (x + 0.5 - cx) / (rx + 1.05);
        const ody = (y + 0.5 - cy) / (ry + 1.05);
        if (odx * odx + ody * ody <= 1.0) {
          ctx.fillStyle = outline;
          ctx.fillRect(x, y, 1, 1);
        }
      }
    }
  }
}

// Bold 8-connected dark pixel outline pass around non-transparent pixels for crisp 16-bit silhouettes
function applyOutline(canvas: HTMLCanvasElement, color = OUTLINE, thickness: 1 | 2 = 1): void {
  const w = canvas.width;
  const h = canvas.height;
  const ctx = canvas.getContext('2d')!;
  const img = ctx.getImageData(0, 0, w, h);
  const d = img.data;
  const rOut = parseInt(color.slice(1, 3), 16);
  const gOut = parseInt(color.slice(3, 5), 16);
  const bOut = parseInt(color.slice(5, 7), 16);

  const dirs = [
    [-1, 0],
    [1, 0],
    [0, -1],
    [0, 1],
    [-1, -1],
    [1, -1],
    [-1, 1],
    [1, 1],
  ];

  for (let pass = 0; pass < thickness; pass++) {
    const copy = new Uint8ClampedArray(d);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const idx = (y * w + x) * 4;
        if (copy[idx + 3] > 20) continue;
        let touch = false;
        for (const [dx, dy] of dirs) {
          const nx = x + dx;
          const ny = y + dy;
          if (nx >= 0 && nx < w && ny >= 0 && ny < h) {
            if (copy[(ny * w + nx) * 4 + 3] > 40) {
              touch = true;
              break;
            }
          }
        }
        if (touch) {
          d[idx] = rOut;
          d[idx + 1] = gOut;
          d[idx + 2] = bOut;
          d[idx + 3] = 255;
        }
      }
    }
  }
  ctx.putImageData(img, 0, 0);
}

// Convert non-transparent pixels to solid white for crisp 0.1s hit-flash
function getWhiteMask(key: string, source: HTMLCanvasElement): HTMLCanvasElement {
  const wkey = `${key}:white`;
  const existing = spriteCache.get(wkey);
  if (existing) return existing;
  const [c, ctx] = makeOffscreen(source.width, source.height);
  ctx.drawImage(source, 0, 0);
  ctx.globalCompositeOperation = 'source-in';
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, c.width, c.height);
  spriteCache.set(wkey, c);
  return c;
}

/**
 * Crisp 4-point pixel star sparkle matching reference image!
 */
export function drawPixelSparkle(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  size: number,
  color: string,
  coreColor = '#ffffff'
): void {
  const rx = Math.round(x);
  const ry = Math.round(y);
  const s = Math.max(1, Math.round(size));
  ctx.fillStyle = color;
  ctx.fillRect(rx - s, ry - Math.max(1, Math.floor(s / 3)), s * 2 + 1, Math.max(1, Math.floor((s * 2) / 3)) + 1);
  ctx.fillRect(rx - Math.max(1, Math.floor(s / 3)), ry - s, Math.max(1, Math.floor((s * 2) / 3)) + 1, s * 2 + 1);
  ctx.fillStyle = coreColor;
  ctx.fillRect(rx - Math.max(1, Math.floor(s / 3)), ry - Math.max(1, Math.floor(s / 3)), Math.max(1, Math.floor((s * 2) / 3)), Math.max(1, Math.floor((s * 2) / 3)));
}

// Exact deep tinted outlines per slime palette (NO harsh #000000!)
const SLIME_OUTLINE_MAP: Record<SlimeId, string> = {
  jelly: '#1e3a8a',
  goblin: '#064e3b',
  gambler: '#3b0764',
  alchemist: '#134e4a',
  golem: '#1e293b',
  mirror: '#0369a1',
  necro: '#1e1b4b',
  mecha: '#0f172a',
  vampire: '#4c0519',
  ninja: '#09090b',
  thunder: '#713f12',
  chrono: '#134e4a',
  majin: '#831843',
};

const SLIME_LIQUID_PALETTE: Record<
  SlimeId,
  { mid: string; dark: string; light: string; rimGlow: string; outline: string }
> = {
  jelly: { mid: '#38bdf8', dark: '#0284c7', light: '#7dd3fc', rimGlow: '#bae6fd', outline: '#1e3a8a' },
  goblin: { mid: '#34d399', dark: '#059669', light: '#6ee7b7', rimGlow: '#a7f3d0', outline: '#064e3b' },
  gambler: { mid: '#a855f7', dark: '#7e22ce', light: '#d8b4fe', rimGlow: '#f3e8ff', outline: '#3b0764' },
  alchemist: { mid: '#2dd4bf', dark: '#0d9488', light: '#99f6e4', rimGlow: '#ccfbf1', outline: '#134e4a' },
  golem: { mid: '#94a3b8', dark: '#475569', light: '#cbd5e1', rimGlow: '#e2e8f0', outline: '#1e293b' },
  mirror: { mid: '#e0f2fe', dark: '#38bdf8', light: '#f0f9ff', rimGlow: '#ffffff', outline: '#0369a1' },
  necro: { mid: '#6366f1', dark: '#3730a3', light: '#a5b4fc', rimGlow: '#67e8f9', outline: '#1e1b4b' },
  mecha: { mid: '#cbd5e1', dark: '#64748b', light: '#f1f5f9', rimGlow: '#fbbf24', outline: '#0f172a' },
  vampire: { mid: '#be123c', dark: '#881337', light: '#e11d48', rimGlow: '#fb7185', outline: '#4c0519' },
  ninja: { mid: '#334155', dark: '#1e293b', light: '#475569', rimGlow: '#64748b', outline: '#09090b' },
  thunder: { mid: '#facc15', dark: '#ca8a04', light: '#fde047', rimGlow: '#fef08a', outline: '#713f12' },
  chrono: { mid: '#0d9488', dark: '#115e59', light: '#2dd4bf', rimGlow: '#5eead4', outline: '#134e4a' },
  majin: { mid: '#f472b6', dark: '#db2777', light: '#f9a8d4', rimGlow: '#fbcfe8', outline: '#831843' },
};

// Symmetrical bell-curve / teardrop slime silhouette half-width table for y = 17..40 (24px tall, bottom anchored at y = 40)
// Normal width: 34px (half-width 17 -> x = 7..40 centered at 23.5)
// Golem width: 38px (half-width 19 -> x = 5..42)
const DOME_HALF_WIDTH_34 = [
  4,  // y=17 (smooth flat-rounded top apex)
  7,  // y=18
  9,  // y=19
  10, // y=20
  12, // y=21
  13, // y=22
  14, // y=23
  14, // y=24
  15, // y=25
  15, // y=26
  16, // y=27
  16, // y=28
  16, // y=29
  17, // y=30
  17, // y=31
  17, // y=32
  17, // y=33
  17, // y=34
  17, // y=35
  17, // y=36
  16, // y=37
  15, // y=38
  13, // y=39
  10, // y=40 (flat-bottom anchor)
];

// =========================================================================
// 1. 48x48 FACELESS WATER-DROPLET SLIME SPRITES (4-LAYER LIQUID SHADING)
// =========================================================================
function buildSlimeBodyCanvas(slimeId: SlimeId, isGhost: boolean): HTMLCanvasElement {
  const key = `slime-body48-v2:${slimeId}:${isGhost ? 1 : 0}`;
  const cached = spriteCache.get(key);
  if (cached) return cached;

  const pal = SLIME_LIQUID_PALETTE[slimeId] ?? {
    mid: SLIME_MAP[slimeId].bodyColor,
    dark: SLIME_MAP[slimeId].bodyDark,
    light: SLIME_MAP[slimeId].bodyLight,
    rimGlow: '#ffffff',
    outline: SLIME_OUTLINE_MAP[slimeId] ?? OUTLINE,
  };
  const [c, ctx] = makeOffscreen(48, 48);

  const body = isGhost ? '#94a3b8' : pal.mid;
  const dark = isGhost ? '#475569' : pal.dark;
  const light = isGhost ? '#cbd5e1' : pal.light;
  const rimGlow = isGhost ? '#e2e8f0' : pal.rimGlow;
  const outlineCol = isGhost ? '#bae6fd' : pal.outline;

  const isGolem = slimeId === 'golem';
  const isMirror = slimeId === 'mirror';
  const isNecro = slimeId === 'necro';
  const isMecha = slimeId === 'mecha';
  const extraHalfW = isGolem ? 2 : 0; // Golem: 38x24px sturdy silhouette

  // Build exact symmetrical stepped bell-curve dome (width 34px / 38px, height 24px, y = 17..40)
  for (let i = 0; i < DOME_HALF_WIDTH_34.length; i++) {
    const y = 17 + i;
    let hw = DOME_HALF_WIDTH_34[i] + extraHalfW;
    // Mirror: faceted diamond-edged silhouette
    if (isMirror) {
      hw = i < 4 ? 3 + i * 2 : i < 12 ? 11 + Math.floor((i - 4) * 0.75) : i < 20 ? 17 : 17 - (i - 19) * 2;
    }
    // Necro: subtle wispy flame-tipped lower edge
    const xStart = Math.round(24 - hw);
    const xEnd = Math.round(24 + hw - 1);

    for (let x = xStart; x <= xEnd; x++) {
      // Wispy flame cutouts on bottom edge for Necro
      if (isNecro && y === 40 && (x === 16 || x === 20 || x === 27 || x === 31)) continue;
      if (isNecro && y === 39 && (x === 16 || x === 31)) continue;

      const relX = x - 23.5;
      const edgeDist = Math.min(x - xStart, xEnd - x);

      // Layer 2: Vibrant translucent midtone fill
      let col = body;

      // Soft upper-left tone inside dome
      if (y <= 26 && relX < 5 && edgeDist >= 2) {
        col = light;
      }
      // Subtle deeper shade on bottom edge & right edge curve
      if (y >= 39 || edgeDist === 0 || (relX > hw * 0.62 && y >= 25)) {
        col = dark;
      }
      // Layer 3: Brighter saturated 2px inner crescent glow along bottom curve (y = 35..38)
      if (y >= 35 && y <= 38 && edgeDist >= 2 && Math.abs(relX) < hw - 2.5) {
        if (y === 35 || y === 36) {
          col = rimGlow;
        } else if (y === 37 && Math.abs(relX) < hw - 4) {
          col = rimGlow;
        } else {
          col = body;
        }
      }

      ctx.fillStyle = col;
      ctx.fillRect(x, y, 1, 1);
    }
  }

  // Unique per-slime surface textures (still 100% FACELESS!)
  if (!isGhost) {
    if (isMirror) {
      // Faceted polygonal crystal shading (sharp diagonal glass reflections)
      ctx.fillStyle = '#bae6fd';
      ctx.fillRect(24, 19, 8, 5);
      ctx.fillRect(26, 24, 10, 6);
      ctx.fillRect(10, 30, 8, 6);
      ctx.fillStyle = '#7dd3fc';
      ctx.fillRect(30, 26, 8, 9);
      ctx.fillRect(24, 31, 9, 6);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(16, 19, 4, 8);
      ctx.fillRect(13, 21, 3, 6);
      ctx.fillRect(20, 20, 2, 10);
      ctx.fillRect(28, 22, 2, 4);
    } else if (isGolem) {
      // Stone-textured granite flecks & subtle outer corner moss
      ctx.fillStyle = '#64748b';
      ctx.fillRect(10, 28, 5, 4);
      ctx.fillRect(32, 27, 6, 4);
      ctx.fillRect(15, 34, 4, 3);
      ctx.fillStyle = '#475569';
      ctx.fillRect(19, 30, 3, 2);
      ctx.fillRect(29, 33, 4, 2);
      // Amber rune lines etched across stone lower body
      ctx.fillStyle = '#f59e0b';
      ctx.fillRect(13, 33, 5, 1);
      ctx.fillRect(15, 32, 1, 5);
      ctx.fillRect(29, 32, 5, 1);
      ctx.fillRect(31, 31, 1, 5);
      ctx.fillStyle = '#fef08a';
      ctx.fillRect(15, 33, 1, 1);
      ctx.fillRect(31, 32, 1, 1);
    } else if (isMecha) {
      // Riveted brushed steel panel seams & brass bottom trim
      ctx.fillStyle = '#64748b';
      ctx.fillRect(23, 24, 2, 13);
      ctx.fillRect(9, 28, 30, 1);
      ctx.fillStyle = '#f59e0b';
      ctx.fillRect(8, 34, 32, 3);
      ctx.fillStyle = '#b45309';
      ctx.fillRect(8, 36, 32, 1);
      // Rivets
      ctx.fillStyle = '#fef08a';
      ctx.fillRect(11, 35, 1, 1);
      ctx.fillRect(17, 35, 1, 1);
      ctx.fillRect(24, 35, 1, 1);
      ctx.fillRect(30, 35, 1, 1);
      ctx.fillRect(36, 35, 1, 1);
      ctx.fillStyle = '#f1f5f9';
      ctx.fillRect(11, 30, 1, 1);
      ctx.fillRect(36, 30, 1, 1);
    } else if (isNecro) {
      // Soft wispy soul glow along lower flame tips
      ctx.fillStyle = '#22d3ee';
      ctx.fillRect(13, 37, 2, 2);
      ctx.fillRect(23, 37, 2, 2);
      ctx.fillRect(33, 37, 2, 2);
    }
  }

  // Layer 4: Clean curved 4px white (#ffffff) + 2px pale tint specular highlight arc (x = 14..18, y = 20..24)
  if (!isMirror && !isMecha) {
    ctx.fillStyle = light;
    ctx.fillRect(15, 19, 4, 1);
    ctx.fillRect(13, 22, 2, 3);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(15, 20, 4, 2);
    ctx.fillRect(14, 21, 2, 3);
    ctx.fillRect(19, 20, 1, 1);
  }

  // Layer 1: Continuous 1px colored dark outline (NO harsh #000000!)
  applyOutline(c, outlineCol, 1);

  spriteCache.set(key, c);
  return c;
}

export interface DrawSlimeOptions {
  x: number;
  y: number;
  slimeId: SlimeId;
  evoStage: 1 | 2 | 3;
  scale?: number;
  time?: number;
  facingX?: number;
  moveX?: number;
  isMoving?: boolean;
  hitFlash?: boolean;
  attackFlash?: boolean;
  isGhost?: boolean;
  diceValue?: number;
  rockArmor?: number;
  mirrorWards?: number;
  mechaHeat?: number;
  overheated?: boolean;
}

export function drawPixelSlime(ctx: CanvasRenderingContext2D, opts: DrawSlimeOptions): void {
  const {
    x,
    y,
    slimeId,
    evoStage,
    scale = 2,
    time = 0,
    facingX = 1,
    moveX = 0,
    isMoving = false,
    hitFlash = false,
    isGhost = false,
  } = opts;

  const sizeBoost =
    slimeId === 'golem' && evoStage === 3 ? 1.2 : evoStage === 3 ? 1.09 : evoStage === 2 ? 1.04 : 1.0;
  const s = scale * sizeBoost * 0.8;
  const dir = moveX !== 0 ? (moveX > 0 ? 1 : -1) : facingX >= 0 ? 1 : -1;

  // Subtle body swell when Jelly fires a mana globule (NO white box!)
  const attackSwell = opts.attackFlash && slimeId === 'jelly' ? 0.1 : 0;

  // CALM, SLOW & GENTLE ANIMATION TEMPO
  // Idle/Lobby: 1.4 cycles/sec (scaleX 1.00–1.06, scaleY 0.94–1.00, 0px jump)
  // Walk Hop: relaxed 2.6 hops/sec (soft parabolic jumpY up to 10px)
  let stretchX = 1.0;
  let stretchY = 1.0;
  let jumpY = 0;
  let lean = 0;

  if (isMoving) {
    const hopPhase = ((time * 2.6) % 1 + 1) % 1;
    if (hopPhase < 0.2) {
      const t = hopPhase / 0.2;
      const e = Math.sin(t * Math.PI * 0.5);
      stretchX = 1.0 + 0.15 * e;
      stretchY = 1.0 - 0.15 * e;
      jumpY = 0;
      lean = 0.04 * dir * e;
    } else if (hopPhase < 0.78) {
      const t = (hopPhase - 0.2) / 0.58;
      const arc = 4 * t * (1 - t);
      jumpY = 10 * arc;
      stretchX = 1.0 - 0.11 * arc;
      stretchY = 1.0 + 0.13 * arc;
      lean = Math.sin(t * Math.PI) * 0.09 * dir;
    } else {
      const t = (hopPhase - 0.78) / 0.22;
      const e = Math.sin(t * Math.PI);
      stretchX = 1.0 + 0.13 * e;
      stretchY = 1.0 - 0.13 * e;
      jumpY = 0;
      lean = -0.03 * dir * e;
    }
  } else {
    const breath01 = (Math.sin(time * Math.PI * 2 * 1.4) + 1) * 0.5;
    stretchX = 1.0 + breath01 * 0.06;
    stretchY = 1.0 - breath01 * 0.06;
    jumpY = 0;
  }
  stretchX += attackSwell;
  stretchY += attackSwell * 0.65;

  // Ground shadow anchored strictly at footY beneath the slime (32x6px logical oval!)
  const footY = Math.round(11 * s);

  ctx.save();
  ctx.translate(Math.round(x), Math.round(y));
  if (isGhost) ctx.globalAlpha = 0.56 + Math.sin(time * 6) * 0.14;

  // Soft dark oval ground shadow (32x6px base scaled by s)
  const shadowScale = jumpY > 0.2 ? 1.0 - (jumpY / 12) * 0.28 : stretchX;
  const sw = Math.max(8, Math.round(16 * s * shadowScale));
  const sh = Math.max(3, Math.round(6 * s));
  ctx.fillStyle = jumpY > 0.2 ? `rgba(10, 12, 20, ${(0.42 - (jumpY / 12) * 0.14).toFixed(2)})` : 'rgba(10, 12, 20, 0.42)';
  ctx.fillRect(-sw + 2, footY - Math.round(sh * 0.4), (sw - 2) * 2, sh);
  ctx.fillRect(-sw, footY - Math.round(sh * 0.2), sw * 2, Math.max(2, sh - 2));

  // Soft cyan aura ring for Stage 3 Jelly (and subtle grounded ring for Stage 2/3)
  if (!isGhost && evoStage >= 2) {
    ctx.save();
    ctx.strokeStyle = slimeId === 'jelly' && evoStage === 3 ? '#38bdf8' : evoStage === 3 ? '#fbbf24' : '#38bdf8';
    ctx.globalAlpha = 0.3 + Math.sin(time * 4.5) * 0.1;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(0, footY + Math.round(1 * s), 21 * s * Math.max(0.84, shadowScale), 7 * s, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  // Apply bouncy jump lift + squash/stretch/tilt around the slime's bottom-center base
  ctx.translate(0, Math.round(footY - jumpY));
  if (lean !== 0) ctx.transform(1, 0, lean, 1, 0, 0);
  ctx.scale(stretchX, stretchY);
  ctx.translate(0, -footY);

  // Sprite-space 48x48 pixel coordinate helper (bottom of dome y = 40 sits right at footY!)
  const dw = Math.round(48 * s);
  const dh = Math.round(48 * s);
  const left = Math.round(-dw / 2);
  const spriteTop = Math.round(footY - dh * (41 / 48));
  const gx = (x48: number, y48: number, w48: number, h48: number, col: string) => {
    ctx.fillStyle = col;
    ctx.fillRect(
      Math.round(left + x48 * s),
      Math.round(spriteTop + y48 * s),
      Math.max(1, Math.round(w48 * s)),
      Math.max(1, Math.round(h48 * s))
    );
  };

  // Back layer accessories (Stage 3 crossed daggers, golden roulette ring, spectral scythe)
  if (!isGhost) {
    drawSlimeBackGear(gx, slimeId, evoStage, time);
  }

  // Blit cached 48x48 FACELESS water-droplet jelly dome
  const bodyCanvas = buildSlimeBodyCanvas(slimeId, isGhost);
  const drawSprite = hitFlash ? getWhiteMask(`slime-body48-v2:${slimeId}:${isGhost ? 1 : 0}`, bodyCanvas) : bodyCanvas;
  ctx.drawImage(drawSprite, left, spriteTop, dw, dh);

  // Front headgear & body details mapped directly onto 48x48 pixel grid
  if (!isGhost) {
    drawSlimeHeadgearAndGear(gx, slimeId, evoStage, time);
  }

  ctx.restore();
}

type GridPxFn = (x: number, y: number, w: number, h: number, col: string) => void;

function drawSlimeBackGear(gx: GridPxFn, slimeId: SlimeId, evoStage: 1 | 2 | 3, time: number): void {
  // Some slimes show iconic back accessories even at Stage 1 or Stage 2!
  if (slimeId === 'ninja') {
    // Stage 1+: Two silver cross-shuriken hilts peeking diagonally behind its back (y = 14..20)
    gx(5, 14, 2, 6, '#e2e8f0');
    gx(3, 16, 6, 2, '#cbd5e1');
    gx(5, 16, 2, 2, '#09090b');
    gx(41, 14, 2, 6, '#e2e8f0');
    gx(39, 16, 6, 2, '#cbd5e1');
    gx(41, 16, 2, 2, '#09090b');
    if (evoStage === 2) {
      // Dark violet shadow wisps
      const w = Math.floor(time * 6) % 2;
      gx(2, 24 + w, 5, 8, '#581c87');
      gx(3, 22 + w, 3, 4, '#7e22ce');
      gx(41, 25 - w, 5, 8, '#581c87');
      gx(42, 23 - w, 3, 4, '#7e22ce');
    } else if (evoStage === 3) {
      // Twin translucent black shadow-clone mini-slimes flanking behind
      const bob = Math.floor(time * 6) % 2;
      gx(0, 26 + bob, 7, 10, '#09090b');
      gx(1, 27 + bob, 5, 2, '#ef4444');
      gx(41, 28 - bob, 7, 10, '#09090b');
      gx(42, 29 - bob, 5, 2, '#ef4444');
    }
    return;
  }

  if (slimeId === 'vampire') {
    // Stage 1+: High-collared obsidian Dracula cape flaring behind top dome
    gx(5, 13, 10, 12, '#09090b');
    gx(6, 14, 8, 10, '#18181b');
    gx(7, 15, 6, 8, '#9f1239');
    gx(33, 13, 10, 12, '#09090b');
    gx(34, 14, 8, 10, '#18181b');
    gx(35, 15, 6, 8, '#9f1239');
    if (evoStage === 2) {
      // Stage 2: Small black bat wings
      const flap = Math.floor(time * 5) % 2;
      gx(1, 18 + flap, 8, 8, '#09090b');
      gx(2, 19 + flap, 6, 5, '#18181b');
      gx(3, 20 + flap, 4, 3, '#9f1239');
      gx(39, 18 + flap, 8, 8, '#09090b');
      gx(40, 19 + flap, 6, 5, '#18181b');
      gx(41, 20 + flap, 4, 3, '#9f1239');
    } else if (evoStage === 3) {
      // Stage 3: Wide spread angular crimson bat wings (14px each side!)
      const flap = Math.floor(time * 6) % 2;
      // Left wide wing
      gx(-6, 11 + flap, 15, 4, '#09090b');
      gx(-4, 15 + flap, 13, 5, '#18181b');
      gx(-2, 20 + flap, 10, 5, '#18181b');
      gx(-4, 13 + flap, 11, 3, '#be123c');
      gx(-2, 17 + flap, 9, 4, '#9f1239');
      gx(1, 21 + flap, 6, 3, '#be123c');
      // Right wide wing
      gx(39, 11 + flap, 15, 4, '#09090b');
      gx(39, 15 + flap, 13, 5, '#18181b');
      gx(40, 20 + flap, 10, 5, '#18181b');
      gx(41, 13 + flap, 11, 3, '#be123c');
      gx(41, 17 + flap, 9, 4, '#9f1239');
      gx(41, 21 + flap, 6, 3, '#be123c');
    }
    return;
  }

  if (slimeId === 'majin') {
    // Stage 1+: Short fluttering purple cape (#7e22ce) behind Majin Slime
    const sway = Math.floor(time * 5) % 2;
    gx(2, 24 + sway, 8, 13, '#4c1d95');
    gx(3, 25 + sway, 6, 11, '#7e22ce');
    gx(4, 26 + sway, 4, 8, '#9333ea');
    gx(38, 24 - sway, 8, 13, '#4c1d95');
    gx(39, 25 - sway, 6, 11, '#7e22ce');
    gx(40, 26 - sway, 4, 8, '#9333ea');
    if (evoStage === 3) {
      // Stage 3: Blazing pink ki-flame aura leaping behind the body!
      const fl = Math.floor(time * 10) % 2;
      gx(3, 12 + fl, 6, 18, '#ec4899');
      gx(4, 9 - fl, 4, 8, '#fbcfe8');
      gx(39, 12 - fl, 6, 18, '#ec4899');
      gx(40, 9 + fl, 4, 8, '#fbcfe8');
      gx(12, 6 + fl, 5, 10, '#f472b6');
      gx(31, 6 - fl, 5, 10, '#f472b6');
      gx(20, 3 + fl, 8, 12, '#fbcfe8');
      gx(22, 1 - fl, 4, 6, '#ffffff');
    }
    return;
  }

  if (evoStage !== 3) return;
  if (slimeId === 'goblin') {
    // Two crossed silver dagger hilts visible behind its back
    gx(5, 16, 2, 10, '#1e293b');
    gx(6, 17, 1, 8, '#e2e8f0');
    gx(4, 15, 5, 2, '#fbbf24');
    gx(5, 11, 2, 4, '#78350f');
    gx(41, 16, 2, 10, '#1e293b');
    gx(41, 17, 1, 8, '#e2e8f0');
    gx(39, 15, 5, 2, '#fbbf24');
    gx(41, 11, 2, 4, '#78350f');
  } else if (slimeId === 'gambler') {
    // Glowing golden roulette ring framing the back
    const pulse = Math.floor(time * 4) % 2 === 0;
    const pts: Array<[number, number, number, number, string]> = [
      [11, 12, 26, 2, '#fbbf24'],
      [8, 15, 3, 2, pulse ? '#ef4444' : '#fbbf24'],
      [37, 15, 3, 2, pulse ? '#fbbf24' : '#ef4444'],
      [5, 18, 2, 14, '#d97706'],
      [41, 18, 2, 14, '#d97706'],
      [4, 22, 2, 4, '#fef08a'],
      [42, 22, 2, 4, '#fef08a'],
      [8, 32, 3, 3, '#fbbf24'],
      [37, 32, 3, 3, '#fbbf24'],
    ];
    for (const [x, y, w, h, col] of pts) {
      gx(x, y, w, h, col);
    }
  } else if (slimeId === 'necro') {
    // Miniature spectral scythe blade arching behind it
    gx(38, 8, 2, 28, '#1e1b4b');
    gx(39, 9, 1, 26, '#94a3b8');
    gx(28, 4, 14, 3, '#0e7490');
    gx(25, 6, 12, 3, '#22d3ee');
    gx(23, 8, 7, 2, '#cffafe');
    gx(29, 5, 10, 1, '#ecfeff');
  } else if (slimeId === 'thunder') {
    // Grand floating Raijin drum-ring arch with 4 red-tomoe drums!
    const sp = Math.floor(time * 7) % 2;
    gx(7, 8, 34, 2, '#713f12');
    gx(9, 9, 30, 1, sp ? '#fef08a' : '#facc15');
    gx(3, 14, 2, 15, '#713f12');
    gx(43, 14, 2, 15, '#713f12');
    // 4 Raijin drums with red tomoe centers
    const drums: Array<[number, number]> = [
      [1, 16],
      [9, 4],
      [33, 4],
      [41, 16],
    ];
    for (const [dx, dy] of drums) {
      gx(dx, dy, 6, 6, '#713f12');
      gx(dx + 1, dy + 1, 4, 4, '#fef3c7');
      gx(dx + 2, dy + 2, 2, 2, '#dc2626');
    }
    // Crackling lightning arc above
    gx(22, 1 + sp, 4, 4, '#22d3ee');
    gx(23, 2 + sp, 2, 2, '#ffffff');
  } else if (slimeId === 'chrono') {
    // Slowly rotating golden Roman-numeral clock-face halo behind slime
    const rot = time * 0.7;
    const cx = 24;
    const cy = 20;
    const r = 20;
    for (let i = 0; i < 12; i++) {
      const a = rot + (i * Math.PI * 2) / 12;
      const hx = Math.round(cx + Math.cos(a) * r);
      const hy = Math.round(cy + Math.sin(a) * r);
      if (i % 3 === 0) {
        // Major Roman-numeral ticks (XII, III, VI, IX)
        gx(hx - 1, hy - 1, 3, 3, '#fde047');
        gx(hx, hy, 1, 1, '#fef9c3');
      } else {
        gx(hx, hy, 2, 2, '#d97706');
      }
    }
    // Connecting faint ring
    for (let i = 0; i < 16; i++) {
      const a = (i * Math.PI * 2) / 16;
      const hx = Math.round(cx + Math.cos(a) * (r - 2));
      const hy = Math.round(cy + Math.sin(a) * (r - 2));
      gx(hx, hy, 1, 1, '#b45309');
    }
  }
}

function drawSlimeHeadgearAndGear(
  gx: GridPxFn,
  slimeId: SlimeId,
  evoStage: 1 | 2 | 3,
  time: number
): void {
  const ol = SLIME_OUTLINE_MAP[slimeId] ?? OUTLINE;
  switch (slimeId) {
    case 'jelly': {
      if (evoStage === 1) {
        // Stage 1: 100% pure, clean unadorned water-droplet slime
      } else if (evoStage === 2) {
        // Stage 2: Sleek 3-point golden circlet (#fbbf24) at y = 13..16
        gx(15, 15, 18, 3, '#78350f');
        gx(16, 15, 16, 2, '#fbbf24');
        gx(16, 13, 3, 3, '#fbbf24');
        gx(22, 11, 4, 5, '#fbbf24');
        gx(29, 13, 3, 3, '#fbbf24');
        gx(17, 13, 1, 2, '#fef08a');
        gx(23, 12, 2, 3, '#fef08a');
        gx(30, 13, 1, 2, '#fef08a');
        gx(23, 15, 2, 2, '#38bdf8');
      } else {
        // Stage 3: Tall 5-point jeweled royal gold crown with center ruby (#ef4444) & sapphire (#3b82f6)
        gx(13, 14, 22, 5, '#78350f');
        gx(14, 15, 20, 3, '#fbbf24');
        gx(14, 17, 20, 1, '#d97706');
        // 5 crown points
        gx(13, 10, 3, 5, '#fbbf24');
        gx(17, 11, 3, 4, '#fde047');
        gx(22, 7, 4, 8, '#fbbf24');
        gx(28, 11, 3, 4, '#fde047');
        gx(32, 10, 3, 5, '#fbbf24');
        gx(23, 8, 2, 5, '#fef08a');
        gx(14, 10, 1, 3, '#fef08a');
        gx(33, 10, 1, 3, '#fef08a');
        // Center Ruby & side Sapphires
        gx(23, 15, 2, 2, '#ef4444');
        gx(18, 15, 2, 2, '#3b82f6');
        gx(28, 15, 2, 2, '#3b82f6');
      }
      break;
    }

    case 'goblin': {
      // Pointed goblin ears (6px long) jutting outward at 30° left/right
      // Left ear
      gx(3, 18, 7, 3, '#064e3b');
      gx(1, 16, 4, 3, '#064e3b');
      gx(2, 17, 6, 2, '#34d399');
      gx(4, 19, 5, 1, '#059669');
      gx(3, 17, 4, 1, '#a7f3d0');
      // Right ear
      gx(38, 18, 7, 3, '#064e3b');
      gx(43, 16, 4, 3, '#064e3b');
      gx(40, 17, 6, 2, '#34d399');
      gx(39, 19, 5, 1, '#059669');
      gx(41, 17, 4, 1, '#a7f3d0');

      // Snug brown leather hood (#78350f) covering top third
      const hoodMain = evoStage === 3 ? '#7f1d1d' : '#78350f';
      const hoodHi = evoStage === 3 ? '#dc2626' : '#92400e';
      const hoodTrim = evoStage === 3 ? '#ef4444' : '#b45309';
      gx(14, 13, 20, 4, '#451a03');
      gx(11, 16, 26, 6, '#451a03');
      gx(15, 14, 18, 3, hoodMain);
      gx(12, 17, 24, 4, hoodMain);
      gx(15, 14, 14, 2, hoodHi);
      gx(12, 20, 24, 2, hoodTrim);
      if (evoStage >= 2) {
        // Gold hood emblem pin
        gx(23, 18, 2, 2, '#facc15');
      }

      // Tiny leather strap & gold buckle (#facc15) across lower belly
      gx(8, 34, 32, 3, '#451a03');
      gx(9, 35, 30, 1, '#78350f');
      gx(21, 33, 6, 5, '#451a03');
      gx(22, 34, 4, 3, '#facc15');
      gx(23, 35, 2, 1, '#fef08a');
      break;
    }

    case 'gambler': {
      // Tilted crimson-and-black casino top hat (width 24px brim, height 12px crown, y = 6..17)
      // Hat brim
      gx(12, 15, 24, 3, '#09090b');
      gx(13, 16, 22, 1, '#dc2626');
      // Tall crown tilted slightly right
      gx(16, 6, 17, 10, '#09090b');
      gx(17, 7, 15, 8, '#7f1d1d');
      gx(18, 7, 5, 7, '#b91c1c');
      // Gold hatband
      gx(17, 13, 15, 2, '#fbbf24');
      if (evoStage === 3) {
        // Gold-embroidered velvet top hat trim
        gx(16, 6, 17, 2, '#fbbf24');
        gx(19, 9, 2, 2, '#fef08a');
        gx(27, 9, 2, 2, '#fef08a');
      }
      // Crisp white Ace playing card (5x7px with tiny red diamond) tucked into gold hatband!
      gx(27, 8, 7, 8, '#1e1b4b');
      gx(28, 9, 5, 6, '#ffffff');
      gx(30, 11, 1, 2, '#ef4444');
      gx(29, 12, 3, 1, '#ef4444');
      if (evoStage >= 2) {
        // Tiny bowtie collar on lower belly
        gx(20, 35, 8, 3, '#09090b');
        gx(21, 36, 2, 1, '#ef4444');
        gx(25, 36, 2, 1, '#ef4444');
        gx(23, 35, 2, 3, '#fbbf24');
      }
      break;
    }

    case 'alchemist': {
      // Cute brown wooden potion-cork stopper (y = 11..15)
      gx(19, 15, 10, 3, '#134e4a');
      gx(20, 15, 8, 2, '#99f6e4');
      gx(18, 10, 12, 6, '#451a03');
      gx(19, 11, 10, 4, '#b45309');
      gx(20, 11, 4, 3, '#d97706');
      gx(21, 11, 2, 1, '#fde68a');

      // Stage 3 ruby scholar hood rim
      if (evoStage === 3) {
        gx(12, 15, 24, 3, '#450a0a');
        gx(13, 16, 22, 2, '#e11d48');
      }

      // Oversized brass alchemy goggles (#d97706 frames, glowing cyan/amber lenses) across y = 18..23
      gx(9, 20, 30, 2, '#451a03');
      gx(10, 20, 28, 1, '#78350f');
      // Left lens frame (cyan)
      gx(12, 17, 10, 7, '#451a03');
      gx(13, 18, 8, 5, '#d97706');
      gx(14, 19, 6, 3, '#06b6d4');
      gx(15, 19, 4, 2, '#67e8f9');
      gx(15, 19, 2, 1, '#ecfeff');
      // Right lens frame (amber)
      gx(26, 17, 10, 7, '#451a03');
      gx(27, 18, 8, 5, '#d97706');
      gx(28, 19, 6, 3, '#d97706');
      gx(29, 19, 4, 2, '#fde047');
      gx(29, 19, 2, 1, '#ffffff');
      // Center bridge
      gx(22, 19, 4, 3, '#b45309');
      gx(22, 20, 4, 1, '#fbbf24');

      // Stage 2/3 twin bubbling glass vials strapped to sides
      if (evoStage >= 2) {
        gx(5, 26, 6, 9, '#134e4a');
        gx(6, 27, 4, 7, '#0f766e');
        gx(6, 30, 4, 4, '#2dd4bf');
        gx(7, 24, 2, 2, '#b45309');
      }
      if (evoStage === 3) {
        gx(37, 26, 6, 9, '#450a0a');
        gx(38, 27, 4, 7, '#881337');
        gx(38, 30, 4, 4, '#fb7185');
        gx(39, 24, 2, 2, '#b45309');
      }
      break;
    }

    case 'golem': {
      // Horned stone viking helmet (#64748b iron-gray dome + curved ivory horns #f8fafc)
      gx(11, 14, 26, 7, '#1e293b');
      gx(12, 15, 24, 5, '#64748b');
      gx(13, 15, 18, 2, '#94a3b8');
      gx(14, 15, 10, 1, '#cbd5e1');
      // Helmet iron nose-band & glowing amber rune brow
      gx(12, 19, 24, 2, '#334155');
      gx(17, 19, 14, 1, '#f59e0b');
      gx(22, 17, 4, 4, '#f59e0b');
      gx(23, 18, 2, 2, '#fef08a');
      // Left curved ivory horn
      gx(6, 12, 6, 5, '#1e293b');
      gx(5, 8, 5, 5, '#1e293b');
      gx(7, 13, 5, 3, '#f8fafc');
      gx(6, 9, 3, 4, '#f8fafc');
      gx(7, 9, 1, 3, '#e2e8f0');
      // Right curved ivory horn
      gx(36, 12, 6, 5, '#1e293b');
      gx(38, 8, 5, 5, '#1e293b');
      gx(36, 13, 5, 3, '#f8fafc');
      gx(39, 9, 3, 4, '#f8fafc');
      gx(40, 9, 1, 3, '#e2e8f0');

      if (evoStage >= 2) {
        // Massive runed granite shoulder plates
        gx(2, 25, 8, 10, '#1e293b');
        gx(3, 26, 6, 8, '#64748b');
        gx(4, 27, 4, 2, '#cbd5e1');
        gx(4, 31, 4, 2, '#f59e0b');
        gx(38, 25, 8, 10, '#1e293b');
        gx(39, 26, 6, 8, '#64748b');
        gx(40, 27, 4, 2, '#cbd5e1');
        gx(40, 31, 4, 2, '#f59e0b');
      }
      if (evoStage === 3) {
        // Glowing molten-gold cracks across body
        gx(17, 25, 3, 1, '#fef08a');
        gx(19, 26, 2, 5, '#f59e0b');
        gx(28, 24, 3, 1, '#fef08a');
        gx(27, 25, 2, 6, '#f59e0b');
      }
      break;
    }

    case 'mirror': {
      // Delicate silver-and-cyan crystal tiara (y = 11..16)
      gx(14, 15, 20, 3, '#0369a1');
      gx(15, 16, 18, 1, '#e0f2fe');
      gx(21, 9, 6, 7, '#0369a1');
      gx(22, 10, 4, 5, '#38bdf8');
      gx(23, 11, 2, 3, '#ffffff');
      gx(15, 12, 4, 4, '#0369a1');
      gx(16, 13, 2, 2, '#7dd3fc');
      gx(29, 12, 4, 4, '#0369a1');
      gx(30, 13, 2, 2, '#7dd3fc');
      if (evoStage >= 2) {
        // Floating prism side facets
        gx(5, 22, 5, 9, '#0369a1');
        gx(6, 23, 3, 7, '#7dd3fc');
        gx(7, 24, 1, 4, '#ffffff');
        gx(38, 22, 5, 9, '#0369a1');
        gx(39, 23, 3, 7, '#7dd3fc');
        gx(40, 24, 1, 4, '#ffffff');
      }
      if (evoStage === 3) {
        // Tall radiant 5-spire prism crown with rainbow pastel glints
        gx(11, 13, 26, 4, '#0369a1');
        gx(12, 14, 24, 2, '#f0f9ff');
        gx(12, 9, 3, 5, '#f9a8d4');
        gx(17, 10, 3, 4, '#fde68a');
        gx(22, 6, 4, 8, '#ffffff');
        gx(28, 10, 3, 4, '#a7f3d0');
        gx(33, 9, 3, 5, '#c4b5fd');
      }
      break;
    }

    case 'necro': {
      // Tattered dark-violet cowl (#4c1d95) draping over top dome & sides
      gx(12, 13, 24, 6, ol);
      gx(13, 14, 22, 4, '#4c1d95');
      gx(9, 18, 5, 13, ol);
      gx(10, 19, 3, 11, '#3b0764');
      gx(34, 18, 5, 13, ol);
      gx(35, 19, 3, 11, '#3b0764');
      // Miniature horned white bone skull mask (#f1f5f9) with two hollow cyan eye slits (#22d3ee)
      gx(15, 19, 18, 9, '#1e1b4b');
      gx(16, 20, 16, 7, '#f1f5f9');
      gx(18, 25, 12, 2, '#cbd5e1');
      // Hollow cyan-glowing eye slits
      gx(18, 22, 4, 3, '#1e1b4b');
      gx(19, 23, 2, 1, '#22d3ee');
      gx(26, 22, 4, 3, '#1e1b4b');
      gx(27, 23, 2, 1, '#22d3ee');
      // Bone nose notch
      gx(23, 24, 2, 2, '#1e1b4b');
      // Curved bone horns
      gx(12, 11, 4, 7, '#1e1b4b');
      gx(13, 12, 2, 5, '#f1f5f9');
      gx(32, 11, 4, 7, '#1e1b4b');
      gx(33, 12, 2, 5, '#f1f5f9');

      if (evoStage === 3) {
        // Flaming cyan soul-crown
        const fl = Math.floor(time * 6) % 2;
        gx(17, 10 - fl, 14, 4, '#0369a1');
        gx(18, 7 + fl, 3, 6, '#22d3ee');
        gx(22, 5 - fl, 4, 8, '#67e8f9');
        gx(27, 7 + fl, 3, 6, '#22d3ee');
        gx(23, 7 - fl, 2, 4, '#ecfeff');
      }
      break;
    }

    case 'mecha': {
      // Tiny copper antenna on top (y = 8..14)
      gx(23, 8, 2, 8, '#0f172a');
      gx(23, 9, 1, 6, '#d97706');
      gx(22, 6, 4, 4, '#0f172a');
      gx(23, 7, 2, 2, Math.floor(time * 3) % 2 === 0 ? '#ef4444' : '#f59e0b');

      // Sleek horizontal crimson visor slit (#ef4444 with bright white core) across y = 21..23
      gx(10, 20, 28, 5, '#0f172a');
      gx(11, 21, 26, 3, '#334155');
      gx(13, 21, 22, 3, '#7f1d1d');
      gx(14, 21, 20, 2, '#ef4444');
      gx(17, 22, 14, 1, '#ffffff');

      // Two cute brass exhaust pipes on left/right flanks puffing tiny white pixel steam
      gx(4, 22, 6, 11, '#0f172a');
      gx(5, 23, 4, 9, '#64748b');
      gx(4, 21, 6, 2, '#f59e0b');
      gx(38, 22, 6, 11, '#0f172a');
      gx(39, 23, 4, 9, '#64748b');
      gx(38, 21, 6, 2, '#f59e0b');
      const steamY = Math.floor((time * 10) % 6);
      gx(5, 17 - steamY, 3, 3, '#f8fafc');
      gx(40, 17 - ((steamY + 3) % 6), 3, 3, '#f8fafc');

      if (evoStage >= 2) {
        gx(16, 15, 16, 3, '#0f172a');
        gx(17, 16, 14, 1, '#f59e0b');
      }
      if (evoStage === 3) {
        // Heavy gold-plated mech crest + dual shoulder-mounted plasma cannons
        gx(18, 12, 12, 5, '#0f172a');
        gx(19, 13, 10, 3, '#f59e0b');
        gx(23, 13, 2, 2, '#ef4444');
        // Left & right plasma cannons
        gx(0, 15, 7, 8, '#0f172a');
        gx(1, 16, 5, 6, '#475569');
        gx(1, 17, 3, 2, '#38bdf8');
        gx(41, 15, 7, 8, '#0f172a');
        gx(42, 16, 5, 6, '#475569');
        gx(44, 17, 3, 2, '#38bdf8');
      }
      break;
    }

    case 'vampire': {
      // High-collared obsidian-black Dracula cape flaring out at sides (#18181b outer, #9f1239 crimson lining)
      gx(3, 21, 7, 16, '#09090b');
      gx(4, 22, 5, 14, '#18181b');
      gx(6, 23, 2, 12, '#9f1239');
      gx(38, 21, 7, 16, '#09090b');
      gx(39, 22, 5, 14, '#18181b');
      gx(40, 23, 2, 12, '#9f1239');
      // Crisp crimson inner collar rim
      gx(9, 21, 3, 2, '#9f1239');
      gx(36, 21, 3, 2, '#9f1239');
      // Two tiny white pixel fangs (#ffffff, 2x3px) along lower front rim (y = 33..36)
      gx(19, 33, 2, 3, '#ffffff');
      gx(27, 33, 2, 3, '#ffffff');
      // Subtle crimson cape clasp
      gx(22, 32, 4, 2, '#fbbf24');
      if (evoStage >= 2) {
        // Ruby brooch pin
        gx(23, 32, 2, 2, '#f43f5e');
      }
      if (evoStage === 3) {
        // Ruby-studded crimson spike crown (y = 9..15)
        gx(14, 13, 20, 4, '#4c0519');
        gx(15, 14, 18, 2, '#be123c');
        gx(15, 9, 3, 5, '#e11d48');
        gx(22, 8, 4, 6, '#f43f5e');
        gx(30, 9, 3, 5, '#e11d48');
        gx(16, 10, 1, 2, '#fda4af');
        gx(23, 9, 2, 2, '#ffe4e6');
        gx(31, 10, 1, 2, '#fda4af');
        gx(23, 14, 2, 2, '#ffffff');
      }
      break;
    }

    case 'ninja': {
      // Dark shinobi cloth hood wrapping upper dome
      gx(11, 14, 26, 6, '#09090b');
      gx(12, 15, 24, 4, '#1e293b');
      // Bright crimson forehead headband (#ef4444, y = 19..22)
      gx(10, 19, 28, 3, '#7f1d1d');
      gx(11, 19, 26, 2, '#ef4444');
      // Stage 1: steel forehead plate; Stage 2+: gold forehead plate (#fbbf24)
      gx(19, 18, 10, 4, '#09090b');
      gx(20, 19, 8, 2, evoStage >= 2 ? '#fbbf24' : '#cbd5e1');
      if (evoStage >= 2) {
        gx(21, 19, 2, 1, '#fef08a');
      }
      // Two 5px fluttering red ribbon tails trailing behind the right side
      const wave = Math.floor(time * 7) % 2;
      gx(38, 19 + wave, 5, 2, '#ef4444');
      gx(42, 21 - wave, 5, 2, '#dc2626');
      gx(39, 22 - wave, 5, 1, '#f87171');
      if (evoStage === 3) {
        // Shadow assassin crest horns
        gx(16, 12, 2, 6, '#cbd5e1');
        gx(30, 12, 2, 6, '#cbd5e1');
        gx(22, 13, 4, 4, '#ef4444');
      }
      break;
    }

    case 'thunder': {
      // Fluffy dark storm-cloud hat (#475569 / #94a3b8, y = 11..16)
      gx(9, 12, 30, 5, '#1e293b');
      gx(10, 12, 28, 4, '#475569');
      gx(13, 10, 9, 4, '#94a3b8');
      gx(25, 11, 9, 4, '#94a3b8');
      gx(11, 14, 26, 2, '#334155');
      // Copper lightning-rod antenna (#ea580c) tipped with glowing cyan spark (#22d3ee)
      gx(23, 5, 2, 7, '#ea580c');
      const sp = Math.floor(time * 10) % 2;
      gx(22, 3 + sp, 4, 3, '#22d3ee');
      gx(23, 4 + sp, 2, 1, '#ffffff');
      // Crackling cyan-white electric pixels along lower rim
      gx(9, 34 + sp, 3, 2, '#22d3ee');
      gx(16, 37 - sp, 2, 2, '#ffffff');
      gx(30, 36 + sp, 3, 2, '#22d3ee');
      gx(37, 34 - sp, 2, 2, '#ffffff');
      if (evoStage >= 2) {
        // Two jagged yellow lightning horns sprouting from the cloud hat
        gx(13, 7, 3, 5, '#facc15');
        gx(11, 5, 3, 3, '#fef08a');
        gx(32, 7, 3, 5, '#facc15');
        gx(34, 5, 3, 3, '#fef08a');
      }
      break;
    }

    case 'chrono': {
      // Interlocking brass clockwork gears (#d97706) at lower sides
      gx(4, 27, 6, 6, '#78350f');
      gx(5, 28, 4, 4, '#d97706');
      gx(6, 29, 2, 2, '#fde047');
      gx(38, 27, 6, 6, '#78350f');
      gx(39, 28, 4, 4, '#d97706');
      gx(40, 29, 2, 2, '#fde047');
      // Gear teeth ticks
      gx(6, 26, 2, 1, '#fbbf24');
      gx(6, 33, 2, 1, '#fbbf24');
      gx(40, 26, 2, 1, '#fbbf24');
      gx(40, 33, 2, 1, '#fbbf24');
      // Miniature golden hourglass (#fbbf24 frame + #fef08a glowing sand, y = 8..16)
      gx(20, 8, 8, 1, '#b45309');
      gx(20, 9, 8, 1, '#fbbf24');
      gx(21, 10, 6, 2, '#fef08a');
      gx(22, 12, 4, 1, '#fbbf24');
      gx(23, 13, 2, 1, '#fef08a');
      gx(21, 14, 6, 1, '#fef08a');
      gx(20, 15, 8, 1, '#fbbf24');
      gx(20, 16, 8, 1, '#b45309');
      if (evoStage >= 2) {
        // Clock-hand wing ornaments beside hourglass
        gx(14, 11, 5, 2, '#fbbf24');
        gx(12, 9, 3, 2, '#fef08a');
        gx(29, 11, 5, 2, '#fbbf24');
        gx(33, 9, 3, 2, '#fef08a');
      }
      break;
    }

    case 'majin': {
      // Curved pink head-tentacle/horn (12px long rising from crown y = 14, curving backward)
      const tentLen = evoStage >= 2 ? 2 : 0;
      gx(22, 12 - tentLen, 4, 7 + tentLen, '#831843');
      gx(23, 13 - tentLen, 3, 5 + tentLen, '#f472b6');
      gx(19, 8 - tentLen, 5, 5, '#831843');
      gx(20, 9 - tentLen, 4, 3, '#f472b6');
      gx(15, 7 - tentLen, 5, 4, '#831843');
      gx(16, 8 - tentLen, 4, 2, '#f9a8d4');
      gx(13, 9 - tentLen, 3, 3, '#831843');
      gx(14, 10 - tentLen, 2, 1, '#fbcfe8');
      // Tiny puffing white steam pixels drifting from head tentacle
      const steam = Math.floor((time * 8) % 4);
      gx(11 - steam, 6 - tentLen - steam, 2, 2, '#ffffff');
      gx(17, 4 - tentLen - (steam % 2), 2, 2, '#fce7f3');

      if (evoStage >= 2) {
        // Stage 2+: Black V-vest trim over upper torso
        gx(11, 24, 4, 8, '#18181b');
        gx(15, 27, 4, 5, '#18181b');
        gx(33, 24, 4, 8, '#18181b');
        gx(29, 27, 4, 5, '#18181b');
        gx(12, 25, 2, 6, '#facc15');
        gx(34, 25, 2, 6, '#facc15');
      }

      // White baggy trousers trim (y = 33..39)
      gx(8, 33, 32, 6, '#e2e8f0');
      gx(9, 34, 30, 4, '#f8fafc');
      gx(10, 38, 28, 1, '#cbd5e1');
      // Black belt (#18181b) at y = 31..33
      gx(8, 31, 32, 3, '#18181b');
      gx(9, 32, 30, 1, '#27272a');
      // Prominent golden "M" buckle (#facc15)
      gx(20, 30, 8, 5, '#78350f');
      gx(21, 31, 6, 3, '#facc15');
      gx(21, 31, 1, 3, '#18181b');
      gx(26, 31, 1, 3, '#18181b');
      gx(22, 32, 1, 1, '#18181b');
      gx(25, 32, 1, 1, '#18181b');
      gx(23, 33, 2, 1, '#18181b');
      break;
    }
  }
}

// =========================================================================
// 2. DETAILED 32x32 CHIBI ENEMY & 96x96 BESPOKE BOSS SPRITE BUILDER (Cached!)
// =========================================================================
function buildEnemySprite(type: EnemyArchetype, frame: 0 | 1): HTMLCanvasElement {
  const key = `enemy-v2:${type}:${frame}`;
  const cached = spriteCache.get(key);
  if (cached) return cached;

  const isBoss = type.startsWith('boss');
  const size = isBoss ? 96 : 32;
  const [c, ctx] = makeOffscreen(size, size);
  const legA = frame === 0 ? 0 : -2;
  const legB = frame === 0 ? -2 : 0;
  const bBob = frame === 0 ? 0 : -2;

  // ── 1. ALL 8 STAGE BOSSES (96x96 EXPLICIT SWITCH — ZERO SHARED SPRITES!) ──
  if (isBoss) {
    switch (type) {
      case 'boss1': {
        // Stage 1 — 「폭풍의 멧돼지 기수」: Plump #78350f wild boar, curved #fef08a tusks, silver knight, crimson #dc2626 cape, plumed helm, long steel lance
        // Hooves
        ctx.fillStyle = '#451a03';
        ctx.fillRect(20, 69 + legA, 9, 12);
        ctx.fillRect(34, 71 + legB, 9, 10);
        ctx.fillRect(54, 71 + legB, 9, 10);
        ctx.fillRect(66, 69 + legA, 9, 12);
        ctx.fillStyle = '#29150a';
        ctx.fillRect(20, 77 + legA, 9, 4);
        ctx.fillRect(34, 77 + legB, 9, 4);
        ctx.fillRect(54, 77 + legB, 9, 4);
        ctx.fillRect(66, 77 + legA, 9, 4);
        // Curly tail
        ctx.fillStyle = '#78350f';
        ctx.fillRect(10, 52 + bBob, 8, 4);
        ctx.fillRect(8, 48 + bBob, 4, 6);
        // Plump dark-brown wild boar body (#78350f)
        drawPixelEllipse(ctx, 46, 58 + bBob, 28, 17, '#78350f');
        drawPixelEllipse(ctx, 46, 54 + bBob, 24, 12, '#92400e');
        drawPixelEllipse(ctx, 46, 66 + bBob, 22, 6, '#451a03');
        // Bristled dorsal ridge
        ctx.fillStyle = '#451a03';
        for (let rx = 25; rx <= 61; rx += 5) ctx.fillRect(rx, 39 + bBob, 4, 5);
        // Head & armored brow
        drawPixelEllipse(ctx, 70, 56 + bBob, 14, 13, '#78350f');
        drawPixelEllipse(ctx, 72, 54 + bBob, 10, 9, '#a16207');
        ctx.fillStyle = '#94a3b8';
        ctx.fillRect(62, 44 + bBob, 16, 6);
        ctx.fillStyle = '#e2e8f0';
        ctx.fillRect(64, 45 + bBob, 10, 2);
        // Snout & red eye
        drawPixelEllipse(ctx, 82, 60 + bBob, 6, 5, '#451a03');
        ctx.fillStyle = '#29150a';
        ctx.fillRect(81, 59 + bBob, 2, 2);
        ctx.fillRect(85, 59 + bBob, 2, 2);
        ctx.fillStyle = '#ef4444';
        ctx.fillRect(73, 52 + bBob, 4, 3);
        ctx.fillStyle = '#fef08a';
        ctx.fillRect(75, 52 + bBob, 2, 2);
        // Giant curved ivory-yellow tusks (#fef08a)
        ctx.fillStyle = '#fef08a';
        ctx.fillRect(76, 62 + bBob, 10, 4);
        ctx.fillRect(82, 56 + bBob, 5, 8);
        ctx.fillRect(84, 50 + bBob, 4, 7);
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(85, 51 + bBob, 2, 5);
        // Saddle blanket
        ctx.fillStyle = '#dc2626';
        ctx.fillRect(34, 42 + bBob, 22, 16);
        ctx.fillStyle = '#fbbf24';
        ctx.fillRect(34, 55 + bBob, 22, 3);
        // Chibi knight rider: flowing crimson cape (#dc2626)
        drawPixelEllipse(ctx, 26, 36 + bBob, 14, 14, '#dc2626');
        ctx.fillStyle = '#ef4444';
        ctx.fillRect(15, 29 + bBob, 13, 10);
        ctx.fillStyle = '#991b1b';
        ctx.fillRect(11, 39 + bBob, 11, 9 + legA);
        // Silver-armored torso & pauldrons
        drawPixelEllipse(ctx, 44, 34 + bBob, 11, 11, '#94a3b8');
        ctx.fillStyle = '#e2e8f0';
        ctx.fillRect(37, 26 + bBob, 14, 8);
        drawPixelEllipse(ctx, 33, 30 + bBob, 6, 5, '#cbd5e1');
        drawPixelEllipse(ctx, 55, 30 + bBob, 6, 5, '#cbd5e1');
        ctx.fillStyle = '#fbbf24';
        ctx.fillRect(42, 26 + bBob, 4, 14);
        // Oversized silver helm & crimson plume
        drawPixelEllipse(ctx, 44, 18 + bBob, 10, 9, '#cbd5e1');
        ctx.fillStyle = '#f8fafc';
        ctx.fillRect(38, 12 + bBob, 9, 3);
        ctx.fillStyle = '#1e293b';
        ctx.fillRect(38, 18 + bBob, 12, 4);
        ctx.fillStyle = '#facc15';
        ctx.fillRect(40, 19 + bBob, 3, 2);
        ctx.fillRect(46, 19 + bBob, 3, 2);
        ctx.fillStyle = '#dc2626';
        ctx.fillRect(38, 5 + bBob, 12, 5);
        ctx.fillRect(28, 8 + bBob, 14, 5);
        ctx.fillRect(21, 12 + bBob, 10, 5);
        ctx.fillStyle = '#fca5a5';
        ctx.fillRect(34, 6 + bBob, 8, 2);
        // Long steel lance leveled forward
        ctx.fillStyle = '#451a03';
        for (let i = 0; i < 48; i += 2) ctx.fillRect(28 + i, 44 + bBob - Math.round(i * 0.42), 5, 3);
        ctx.fillStyle = '#e2e8f0';
        ctx.fillRect(74, 21 + bBob, 12, 6);
        ctx.fillRect(82, 18 + bBob, 9, 5);
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(77, 22 + bBob, 9, 2);
        ctx.fillStyle = '#dc2626';
        ctx.fillRect(66, 29 + bBob, 8, 6);
        ctx.fillStyle = '#fbbf24';
        ctx.fillRect(66, 34 + bBob, 8, 2);
        applyOutline(c, '#450a0a');
        break;
      }

      case 'bossSwamp': {
        // Stage 2 — 「맹독 포자 군주」: Giant wide spotted purple-magenta cap (#7e22ce, #4ade80 spots), thick pale-violet stem body, 2 curling toxic vine tentacles (ZERO human armor!)
        const breathe = frame === 0 ? 0 : 2;
        // Curling toxic vine tentacles flanking sides
        ctx.fillStyle = '#15803d';
        ctx.fillRect(8, 46 + legA, 14, 6);
        ctx.fillRect(6, 52 + legA, 7, 16);
        ctx.fillRect(10, 66 + legA, 12, 7);
        ctx.fillRect(74, 46 + legB, 14, 6);
        ctx.fillRect(83, 52 + legB, 7, 16);
        ctx.fillRect(74, 66 + legB, 12, 7);
        ctx.fillStyle = '#4ade80';
        ctx.fillRect(8, 48 + legA, 10, 2);
        ctx.fillRect(78, 48 + legB, 10, 2);
        ctx.fillRect(10, 60 + legA, 4, 4);
        ctx.fillRect(82, 60 + legB, 4, 4);
        // Thick pale-violet bulbous stem body & rooted tendrils
        ctx.fillStyle = '#a78bfa';
        ctx.fillRect(24, 70 + legA, 14, 15);
        ctx.fillRect(42, 74 + legB, 12, 12);
        ctx.fillRect(58, 70 + legA, 14, 15);
        drawPixelEllipse(ctx, 48, 59 + breathe, 24, 21, '#ddd6fe');
        drawPixelEllipse(ctx, 48, 61 + breathe, 19, 16, '#c4b5fd');
        ctx.fillStyle = '#f5f3ff';
        ctx.fillRect(36, 48 + breathe, 12, 12);
        // Frilled gills under cap
        ctx.fillStyle = '#6b21a8';
        ctx.fillRect(20, 42 + breathe, 56, 7);
        ctx.fillStyle = '#a21caf';
        for (let gx = 24; gx <= 68; gx += 6) ctx.fillRect(gx, 44 + breathe, 3, 5);
        // Glowing sinister eyes beneath cap
        ctx.fillStyle = '#2e1065';
        ctx.fillRect(32, 52 + breathe, 11, 7);
        ctx.fillRect(53, 52 + breathe, 11, 7);
        ctx.fillStyle = '#4ade80';
        ctx.fillRect(34, 54 + breathe, 7, 4);
        ctx.fillRect(55, 54 + breathe, 7, 4);
        ctx.fillStyle = '#dcfce7';
        ctx.fillRect(36, 54 + breathe, 3, 2);
        ctx.fillRect(57, 54 + breathe, 3, 2);
        // Giant wide spotted purple-magenta mushroom cap (#7e22ce)
        drawPixelEllipse(ctx, 48, 28 + breathe, 41, 21, '#7e22ce');
        drawPixelEllipse(ctx, 48, 24 + breathe, 35, 16, '#a21caf');
        drawPixelEllipse(ctx, 48, 19 + breathe, 24, 10, '#c084fc');
        ctx.fillStyle = '#f3e8ff';
        ctx.fillRect(33, 12 + breathe, 15, 4);
        // Glowing neon-green spots (#4ade80)
        drawPixelEllipse(ctx, 22, 27 + breathe, 7, 5, '#4ade80');
        drawPixelEllipse(ctx, 43, 16 + breathe, 8, 5, '#4ade80');
        drawPixelEllipse(ctx, 70, 26 + breathe, 7, 5, '#4ade80');
        drawPixelEllipse(ctx, 56, 33 + breathe, 5, 4, '#4ade80');
        ctx.fillStyle = '#dcfce7';
        ctx.fillRect(20, 25 + breathe, 4, 2);
        ctx.fillRect(41, 14 + breathe, 4, 2);
        ctx.fillRect(68, 24 + breathe, 4, 2);
        // Floating toxic spores
        drawPixelEllipse(ctx, 13, 14 + legB, 4, 4, '#4ade80');
        drawPixelEllipse(ctx, 83, 16 + legA, 4, 4, '#4ade80');
        applyOutline(c, '#2e1065');
        break;
      }

      case 'boss2': {
        // Stage 3 — 「고대 거석 골렘」: Broad-shouldered #475569 boulder titan, oversized stone fists near ground, mossy #16a34a shoulders, glowing #06b6d4 cyan rune core
        // Thick pillar legs
        ctx.fillStyle = '#334155';
        ctx.fillRect(26, 66 + legA, 16, 20);
        ctx.fillRect(54, 66 + legB, 16, 20);
        ctx.fillStyle = '#475569';
        ctx.fillRect(28, 68 + legA, 12, 14);
        ctx.fillRect(56, 68 + legB, 12, 14);
        ctx.fillStyle = '#16a34a';
        ctx.fillRect(26, 78 + legA, 16, 4);
        ctx.fillRect(54, 78 + legB, 16, 4);
        // Colossal broad-shouldered boulder torso (#475569)
        drawPixelEllipse(ctx, 48, 44 + bBob, 28, 24, '#475569');
        drawPixelEllipse(ctx, 48, 40 + bBob, 23, 18, '#64748b');
        ctx.fillStyle = '#94a3b8';
        ctx.fillRect(30, 24 + bBob, 16, 8);
        ctx.fillRect(54, 28 + bBob, 12, 7);
        // Mossy green shoulder patches (#16a34a)
        ctx.fillStyle = '#16a34a';
        ctx.fillRect(16, 21 + bBob, 24, 9);
        ctx.fillRect(56, 21 + bBob, 24, 9);
        ctx.fillStyle = '#4ade80';
        ctx.fillRect(19, 21 + bBob, 15, 4);
        ctx.fillRect(59, 21 + bBob, 15, 4);
        // Oversized hanging boulder fists resting near ground
        drawPixelEllipse(ctx, 16, 60 + bBob - legA, 12, 18, '#334155');
        drawPixelEllipse(ctx, 16, 56 + bBob - legA, 10, 14, '#475569');
        ctx.fillStyle = '#94a3b8';
        ctx.fillRect(10, 46 + bBob - legA, 8, 6);
        drawPixelEllipse(ctx, 80, 60 + bBob - legB, 12, 18, '#334155');
        drawPixelEllipse(ctx, 80, 56 + bBob - legB, 10, 14, '#475569');
        ctx.fillStyle = '#94a3b8';
        ctx.fillRect(74, 46 + bBob - legB, 8, 6);
        // Carved stone head sunk between broad shoulders
        drawPixelEllipse(ctx, 48, 20 + bBob, 13, 11, '#475569');
        drawPixelEllipse(ctx, 48, 18 + bBob, 10, 8, '#64748b');
        ctx.fillStyle = '#1e293b';
        ctx.fillRect(39, 17 + bBob, 18, 5);
        ctx.fillStyle = '#06b6d4';
        ctx.fillRect(41, 18 + bBob, 5, 3);
        ctx.fillRect(50, 18 + bBob, 5, 3);
        ctx.fillStyle = '#cffafe';
        ctx.fillRect(42, 18 + bBob, 2, 2);
        ctx.fillRect(51, 18 + bBob, 2, 2);
        // Bright glowing cyan rune core (#06b6d4) in chest
        drawPixelEllipse(ctx, 48, 45 + bBob, 12, 12, '#083344');
        ctx.fillStyle = '#06b6d4';
        ctx.fillRect(46, 34 + bBob, 4, 22);
        ctx.fillRect(37, 43 + bBob, 22, 4);
        drawPixelEllipse(ctx, 48, 45 + bBob, 7, 7, '#22d3ee');
        ctx.fillStyle = '#ecfeff';
        ctx.fillRect(46, 43 + bBob, 4, 4);
        // Glowing rune seams on fists & torso
        ctx.fillStyle = '#06b6d4';
        ctx.fillRect(14, 62 + bBob - legA, 4, 3);
        ctx.fillRect(78, 62 + bBob - legB, 4, 3);
        ctx.fillRect(31, 51 + bBob, 4, 2);
        ctx.fillRect(61, 51 + bBob, 4, 2);
        applyOutline(c, '#1e293b');
        break;
      }

      case 'bossForge': {
        // Stage 4 — 「용광로 대장장이 볼칸」: Muscular charcoal-iron titan (#1f2937), glowing orange magma veins (#f97316), horned iron forge mask, leather blacksmith apron, massive glowing red-hot warhammer (#ef4444)
        const breathe = frame === 0 ? 0 : 2;
        // Heavy iron boots
        ctx.fillStyle = '#1f2937';
        ctx.fillRect(26, 68 + legA, 16, 18);
        ctx.fillRect(54, 68 + legB, 16, 18);
        ctx.fillStyle = '#f97316';
        ctx.fillRect(30, 74 + legA, 8, 2);
        ctx.fillRect(58, 74 + legB, 8, 2);
        // Muscular charcoal-iron torso (#1f2937)
        drawPixelEllipse(ctx, 48, 46 + breathe, 26, 22, '#1f2937');
        drawPixelEllipse(ctx, 48, 42 + breathe, 22, 16, '#374151');
        // Glowing orange magma veins (#f97316) running across chest & shoulders
        ctx.fillStyle = '#f97316';
        ctx.fillRect(30, 34 + breathe, 36, 3);
        ctx.fillRect(34, 37 + breathe, 3, 12);
        ctx.fillRect(59, 37 + breathe, 3, 12);
        ctx.fillRect(45, 34 + breathe, 6, 10);
        ctx.fillStyle = '#fde047';
        ctx.fillRect(46, 36 + breathe, 4, 6);
        // Leather blacksmith apron
        ctx.fillStyle = '#78350f';
        ctx.fillRect(32, 48 + breathe, 32, 26);
        ctx.fillStyle = '#92400e';
        ctx.fillRect(36, 50 + breathe, 24, 22);
        ctx.fillStyle = '#b45309';
        ctx.fillRect(32, 48 + breathe, 32, 4);
        ctx.fillStyle = '#f59e0b';
        ctx.fillRect(45, 48 + breathe, 6, 4);
        // Iron muscular shoulder pauldrons
        drawPixelEllipse(ctx, 20, 34 + breathe, 10, 10, '#1f2937');
        drawPixelEllipse(ctx, 76, 34 + breathe, 10, 10, '#1f2937');
        ctx.fillStyle = '#f97316';
        ctx.fillRect(14, 32 + breathe, 10, 3);
        ctx.fillRect(72, 32 + breathe, 10, 3);
        // Horned iron forge mask
        drawPixelEllipse(ctx, 48, 22 + breathe, 14, 13, '#374151');
        ctx.fillStyle = '#4b5563';
        ctx.fillRect(38, 12 + breathe, 16, 4);
        ctx.fillStyle = '#111827';
        ctx.fillRect(38, 21 + breathe, 20, 5);
        ctx.fillStyle = '#f97316';
        ctx.fillRect(40, 22 + breathe, 6, 3);
        ctx.fillRect(50, 22 + breathe, 6, 3);
        ctx.fillStyle = '#fde047';
        ctx.fillRect(42, 22 + breathe, 2, 2);
        ctx.fillRect(52, 22 + breathe, 2, 2);
        // Curved iron horns
        ctx.fillStyle = '#9ca3af';
        ctx.fillRect(28, 10 + breathe, 7, 10);
        ctx.fillRect(25, 6 + breathe, 5, 7);
        ctx.fillRect(61, 10 + breathe, 7, 10);
        ctx.fillRect(66, 6 + breathe, 5, 7);
        // Massive glowing red-hot warhammer (#ef4444)
        ctx.fillStyle = '#451a03';
        ctx.fillRect(78, 28 + breathe, 6, 52);
        ctx.fillStyle = '#374151';
        ctx.fillRect(64, 10 + breathe, 30, 20);
        ctx.fillStyle = '#ef4444';
        ctx.fillRect(66, 13 + breathe, 26, 14);
        ctx.fillStyle = '#f97316';
        ctx.fillRect(69, 16 + breathe, 20, 8);
        ctx.fillStyle = '#fef08a';
        ctx.fillRect(72, 18 + breathe, 14, 4);
        applyOutline(c, '#450a0a');
        break;
      }

      case 'boss3': {
        // Stage 5 — 「심연의 사령관 리치」: Floating skeletal archmage, tattered royal-purple robes (#581c87), golden-trimmed hood, glowing green eye sockets, horned skull staff (#a855f7), open floating spellbook (NO wings!)
        const floatY = frame === 0 ? -1 : 2;
        // Tattered royal-purple robe wisps (#581c87)
        ctx.fillStyle = '#3b0764';
        ctx.fillRect(28, 58 + floatY, 40, 18);
        ctx.fillRect(26, 72 + floatY + legA, 9, 12);
        ctx.fillRect(39, 74 + floatY + legB, 9, 13);
        ctx.fillRect(52, 72 + floatY + legA, 9, 14);
        ctx.fillRect(63, 70 + floatY + legB, 7, 10);
        drawPixelEllipse(ctx, 48, 50 + floatY, 19, 22, '#581c87');
        drawPixelEllipse(ctx, 48, 48 + floatY, 14, 18, '#6b21a8');
        // Golden robe trim & skeletal ribs
        ctx.fillStyle = '#fbbf24';
        ctx.fillRect(42, 34 + floatY, 12, 30);
        ctx.fillStyle = '#581c87';
        ctx.fillRect(44, 34 + floatY, 8, 28);
        ctx.fillStyle = '#f1f5f9';
        ctx.fillRect(42, 36 + floatY, 12, 3);
        ctx.fillRect(43, 41 + floatY, 10, 2);
        ctx.fillRect(44, 45 + floatY, 8, 2);
        // Golden-trimmed archmage hood & skull face
        drawPixelEllipse(ctx, 48, 22 + floatY, 15, 13, '#581c87');
        ctx.fillStyle = '#fbbf24';
        ctx.fillRect(36, 13 + floatY, 24, 4);
        ctx.fillRect(34, 17 + floatY, 3, 14);
        ctx.fillRect(59, 17 + floatY, 3, 14);
        drawPixelEllipse(ctx, 48, 22 + floatY, 9, 9, '#f1f5f9');
        ctx.fillStyle = '#cbd5e1';
        ctx.fillRect(44, 27 + floatY, 8, 4);
        // Hollow sockets + glowing green eyes
        ctx.fillStyle = '#1e1b4b';
        ctx.fillRect(42, 19 + floatY, 5, 5);
        ctx.fillRect(49, 19 + floatY, 5, 5);
        ctx.fillStyle = '#4ade80';
        ctx.fillRect(43, 20 + floatY, 3, 3);
        ctx.fillRect(50, 20 + floatY, 3, 3);
        ctx.fillStyle = '#dcfce7';
        ctx.fillRect(44, 20 + floatY, 1, 1);
        ctx.fillRect(51, 20 + floatY, 1, 1);
        // Left hand: Horned Skull Staff (#a855f7)
        ctx.fillStyle = '#334155';
        ctx.fillRect(16, 20 + floatY, 4, 58);
        drawPixelEllipse(ctx, 18, 18 + floatY, 7, 7, '#e2e8f0');
        ctx.fillStyle = '#f1f5f9';
        ctx.fillRect(10, 11 + floatY, 4, 6);
        ctx.fillRect(22, 11 + floatY, 4, 6);
        ctx.fillStyle = '#a855f7';
        ctx.fillRect(15, 17 + floatY, 2, 2);
        ctx.fillRect(19, 17 + floatY, 2, 2);
        drawPixelEllipse(ctx, 18, 8 + floatY, 5, 5, '#a855f7');
        ctx.fillStyle = '#f3e8ff';
        ctx.fillRect(17, 6 + floatY, 2, 2);
        // Right side: Open Floating Spellbook
        const bookY = 34 - floatY;
        ctx.fillStyle = '#581c87';
        ctx.fillRect(70, bookY, 20, 15);
        ctx.fillStyle = '#fbbf24';
        ctx.fillRect(70, bookY, 20, 2);
        ctx.fillRect(70, bookY + 13, 20, 2);
        ctx.fillStyle = '#fef3c7';
        ctx.fillRect(72, bookY + 2, 7, 11);
        ctx.fillRect(81, bookY + 2, 7, 11);
        ctx.fillStyle = '#a855f7';
        ctx.fillRect(73, bookY + 5, 5, 1);
        ctx.fillRect(73, bookY + 8, 5, 1);
        ctx.fillRect(82, bookY + 5, 5, 1);
        ctx.fillRect(82, bookY + 8, 5, 1);
        applyOutline(c, '#2e1065');
        break;
      }

      case 'bossFrost': {
        // Stage 6 — 「만년설의 빙결 여왕」: Regal frost queen, flowing glacial cyan-white gown (#bae6fd / #0284c7), sharp 5-spire translucent ice crystal crown, pale silver hair, snowflake-tipped frost scepter (NO gold armor, NO angel wings!)
        const floatOff = frame === 0 ? -1 : 2;
        // Pale silver flowing hair behind shoulders
        drawPixelEllipse(ctx, 48, 32 + floatOff, 17, 16, '#cbd5e1');
        ctx.fillStyle = '#e2e8f0';
        ctx.fillRect(34, 24 + floatOff, 28, 22);
        // Flowing glacial cyan-and-white gown (#0284c7 outer, #bae6fd inner, #ffffff shimmer)
        drawPixelEllipse(ctx, 48, 70 + floatOff, 26, 20, '#0284c7');
        drawPixelEllipse(ctx, 48, 66 + floatOff, 20, 17, '#38bdf8');
        drawPixelEllipse(ctx, 48, 62 + floatOff, 15, 15, '#bae6fd');
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(42, 46 + floatOff, 12, 34);
        ctx.fillStyle = '#0284c7';
        ctx.fillRect(32, 34 + floatOff, 32, 20);
        ctx.fillStyle = '#bae6fd';
        ctx.fillRect(38, 36 + floatOff, 20, 14);
        ctx.fillStyle = '#e0f2fe';
        ctx.fillRect(26, 32 + floatOff, 8, 18);
        ctx.fillRect(62, 32 + floatOff, 8, 18);
        // Fair serene face + pale silver bangs
        drawPixelEllipse(ctx, 48, 24 + floatOff, 10, 10, '#f0f9ff');
        ctx.fillStyle = '#cbd5e1';
        ctx.fillRect(38, 14 + floatOff, 20, 5);
        ctx.fillRect(36, 18 + floatOff, 4, 14);
        ctx.fillRect(56, 18 + floatOff, 4, 14);
        ctx.fillStyle = '#0284c7';
        ctx.fillRect(42, 24 + floatOff, 4, 3);
        ctx.fillRect(50, 24 + floatOff, 4, 3);
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(43, 24 + floatOff, 2, 1);
        ctx.fillRect(51, 24 + floatOff, 2, 1);
        // Sharp 5-spire translucent ice crystal crown
        ctx.fillStyle = '#7dd3fc';
        ctx.fillRect(34, 12 + floatOff, 28, 5);
        ctx.fillRect(34, 7 + floatOff, 3, 6);
        ctx.fillRect(40, 5 + floatOff, 3, 8);
        ctx.fillRect(46, 1 + floatOff, 4, 12);
        ctx.fillRect(53, 5 + floatOff, 3, 8);
        ctx.fillRect(59, 7 + floatOff, 3, 6);
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(47, 3 + floatOff, 2, 7);
        ctx.fillRect(41, 6 + floatOff, 1, 5);
        ctx.fillRect(54, 6 + floatOff, 1, 5);
        // Snowflake-tipped frost scepter
        ctx.fillStyle = '#e0f2fe';
        ctx.fillRect(77, 22 + floatOff, 3, 56);
        // 6-point pixel snowflake tip
        ctx.fillStyle = '#38bdf8';
        ctx.fillRect(70, 13 + floatOff, 17, 3);
        ctx.fillRect(77, 6 + floatOff, 3, 17);
        ctx.fillRect(72, 8 + floatOff, 3, 3);
        ctx.fillRect(82, 8 + floatOff, 3, 3);
        ctx.fillRect(72, 18 + floatOff, 3, 3);
        ctx.fillRect(82, 18 + floatOff, 3, 3);
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(76, 12 + floatOff, 5, 5);
        applyOutline(c, '#0c4a6e');
        break;
      }

      case 'boss4': {
        // Stage 7 — 「태양의 심판관 세라핌」: Radiant golden-armored celestial paladin (#facc15/#fef08a), 6 spread golden-white angel wings, floating golden halo, white tabard with red cross, blazing sun greatsword
        const wShift = frame === 0 ? 0 : -2;
        // Floating golden halo
        ctx.strokeStyle = '#facc15';
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.ellipse(48, 10 + bBob, 16, 5, 0, 0, Math.PI * 2);
        ctx.stroke();
        ctx.strokeStyle = '#fef08a';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.ellipse(48, 10 + bBob, 14, 3, 0, 0, Math.PI * 2);
        ctx.stroke();
        // 6 spread golden-white angel wings (3 pairs)
        const drawWingPair = (yOff: number, span: number, thickness: number, colOuter: string, colInner: string) => {
          ctx.fillStyle = colOuter;
          ctx.fillRect(44 - span, yOff, span - 8, thickness);
          ctx.fillRect(42 - span - 4, yOff - 4, span - 14, Math.max(4, thickness - 2));
          ctx.fillStyle = colInner;
          ctx.fillRect(44 - span + 4, yOff + 2, span - 16, Math.max(3, thickness - 4));
          ctx.fillStyle = colOuter;
          ctx.fillRect(52, yOff, span - 8, thickness);
          ctx.fillRect(56, yOff - 4, span - 14, Math.max(4, thickness - 2));
          ctx.fillStyle = colInner;
          ctx.fillRect(54, yOff + 2, span - 16, Math.max(3, thickness - 4));
        };
        drawWingPair(21 + wShift, 43, 11, '#facc15', '#ffffff');
        drawWingPair(37 - Math.round(wShift * 0.5), 40, 10, '#f59e0b', '#fef08a');
        drawWingPair(52 + wShift, 34, 9, '#d97706', '#facc15');
        // Golden armored greaves
        ctx.fillStyle = '#b45309';
        ctx.fillRect(37, 68 + bBob, 9, 16);
        ctx.fillRect(50, 68 + bBob, 9, 16);
        ctx.fillStyle = '#fef08a';
        ctx.fillRect(39, 70 + bBob, 5, 10);
        ctx.fillRect(52, 70 + bBob, 5, 10);
        // Radiant golden plate torso (#facc15 / #fef08a)
        drawPixelEllipse(ctx, 48, 45 + bBob, 15, 17, '#facc15');
        drawPixelEllipse(ctx, 48, 43 + bBob, 11, 13, '#fef08a');
        // White tabard with red cross
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(40, 36 + bBob, 16, 36);
        ctx.fillStyle = '#ef4444';
        ctx.fillRect(46, 40 + bBob, 4, 22);
        ctx.fillRect(41, 45 + bBob, 14, 4);
        // Ornate winged pauldrons
        drawPixelEllipse(ctx, 32, 35 + bBob, 7, 6, '#facc15');
        drawPixelEllipse(ctx, 64, 35 + bBob, 7, 6, '#facc15');
        // Celestial helm
        drawPixelEllipse(ctx, 48, 24 + bBob, 10, 10, '#facc15');
        ctx.fillStyle = '#fef08a';
        ctx.fillRect(42, 16 + bBob, 9, 4);
        ctx.fillStyle = '#451a03';
        ctx.fillRect(42, 23 + bBob, 12, 4);
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(43, 24 + bBob, 4, 2);
        ctx.fillRect(49, 24 + bBob, 4, 2);
        // Blazing sun greatsword
        ctx.fillStyle = '#facc15';
        ctx.fillRect(72, 12 + bBob, 7, 42);
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(74, 14 + bBob, 3, 38);
        ctx.fillStyle = '#b45309';
        ctx.fillRect(67, 50 + bBob, 17, 4);
        ctx.fillRect(73, 54 + bBob, 5, 9);
        applyOutline(c, '#451a03');
        break;
      }

      case 'bossVoid':
      default: {
        // Stage 8 — 「공허의 왕관 아자젤」: Towering obsidian-black demon king (#09090b + #a855f7 trim), 4 jagged dark-violet bat/void wings, floating black-hole eclipse crown above horned head, massive magenta-edged void greatsword (#ec4899)
        const floatOff = frame === 0 ? -2 : 2;
        // 4 jagged dark-violet bat/void wings (upper & lower pairs)
        ctx.fillStyle = '#3b0764';
        // Upper pair
        ctx.fillRect(4, 14 + floatOff, 26, 12);
        ctx.fillRect(2, 22 + floatOff, 14, 16);
        ctx.fillRect(14, 26 + floatOff, 14, 10);
        ctx.fillRect(66, 14 + floatOff, 26, 12);
        ctx.fillRect(80, 22 + floatOff, 14, 16);
        ctx.fillRect(68, 26 + floatOff, 14, 10);
        // Lower pair
        ctx.fillRect(8, 42 + floatOff, 22, 10);
        ctx.fillRect(6, 48 + floatOff, 10, 14);
        ctx.fillRect(66, 42 + floatOff, 22, 10);
        ctx.fillRect(80, 48 + floatOff, 10, 14);
        // Neon-violet wing ribs (#a855f7)
        ctx.fillStyle = '#a855f7';
        ctx.fillRect(6, 15 + floatOff, 22, 2);
        ctx.fillRect(68, 15 + floatOff, 22, 2);
        ctx.fillRect(10, 43 + floatOff, 18, 2);
        ctx.fillRect(68, 43 + floatOff, 18, 2);
        // Floating black-hole eclipse crown above horned head
        drawPixelEllipse(ctx, 48, 8 + floatOff, 11, 5, '#ec4899');
        drawPixelEllipse(ctx, 48, 8 + floatOff, 9, 3.5, '#a855f7');
        drawPixelEllipse(ctx, 48, 8 + floatOff, 6, 2.5, '#09090b');
        // Towering obsidian-black armor (#09090b) with neon-violet trim (#a855f7)
        ctx.fillStyle = '#09090b';
        ctx.fillRect(28, 30 + floatOff, 40, 54);
        ctx.fillStyle = '#a855f7';
        ctx.fillRect(28, 30 + floatOff, 40, 3);
        ctx.fillRect(36, 36 + floatOff, 3, 40);
        ctx.fillRect(57, 36 + floatOff, 3, 40);
        ctx.fillRect(30, 58 + floatOff, 36, 2);
        // Void chest core
        drawPixelEllipse(ctx, 48, 46 + floatOff, 8, 8, '#ec4899');
        drawPixelEllipse(ctx, 48, 46 + floatOff, 5, 5, '#09090b');
        // Horned obsidian head + blazing magenta eyes
        drawPixelEllipse(ctx, 48, 22 + floatOff, 11, 10, '#09090b');
        ctx.fillStyle = '#a855f7';
        ctx.fillRect(33, 10 + floatOff, 5, 11);
        ctx.fillRect(58, 10 + floatOff, 5, 11);
        ctx.fillStyle = '#ec4899';
        ctx.fillRect(41, 21 + floatOff, 4, 3);
        ctx.fillRect(51, 21 + floatOff, 4, 3);
        ctx.fillStyle = '#fdf2f8';
        ctx.fillRect(42, 21 + floatOff, 2, 1);
        ctx.fillRect(52, 21 + floatOff, 2, 1);
        // Massive magenta-edged void greatsword (#ec4899)
        ctx.fillStyle = '#ec4899';
        ctx.fillRect(76, 8 + floatOff, 9, 64);
        ctx.fillStyle = '#09090b';
        ctx.fillRect(78, 12 + floatOff, 5, 56);
        ctx.fillStyle = '#f472b6';
        ctx.fillRect(79, 14 + floatOff, 1, 50);
        ctx.fillStyle = '#a855f7';
        ctx.fillRect(71, 68 + floatOff, 19, 4);
        ctx.fillRect(78, 72 + floatOff, 5, 10);
        applyOutline(c, '#a855f7');
        break;
      }

      case 'bossClock': {
        // Stage 9 — 「거대 시계장치 파수꾼 크로노스」: Antique brass clock-face golem (#d97706 / #78350f), Roman numerals, spinning golden clock-hand blades, copper shoulder gears, white steam vents
        const bob = frame === 0 ? -1 : 1;
        // Pillars / thick brass legs
        ctx.fillStyle = '#451a03';
        ctx.fillRect(28, 72 + legA, 14, 15);
        ctx.fillRect(54, 72 + legB, 14, 15);
        ctx.fillStyle = '#b45309';
        ctx.fillRect(30, 74 + legA, 10, 10);
        ctx.fillRect(56, 74 + legB, 10, 10);
        // Copper shoulder gears
        for (const gxPos of [16, 80]) {
          drawPixelEllipse(ctx, gxPos, 32 + bob, 11, 11, '#b45309');
          drawPixelEllipse(ctx, gxPos, 32 + bob, 6, 6, '#78350f');
          ctx.fillStyle = '#fbbf24';
          for (let i = 0; i < 6; i++) {
            const a = (i * Math.PI) / 3 + (frame === 0 ? 0 : 0.25);
            ctx.fillRect(Math.round(gxPos + Math.cos(a) * 10 - 2), Math.round(32 + bob + Math.sin(a) * 10 - 2), 4, 4);
          }
        }
        // White steam vents puffing off shoulders
        ctx.fillStyle = '#e2e8f0';
        ctx.fillRect(12, 16 - bob * 2, 9, 7);
        ctx.fillRect(15, 10 - bob * 2, 6, 6);
        ctx.fillRect(75, 14 + bob * 2, 9, 7);
        ctx.fillRect(77, 8 + bob * 2, 6, 6);
        // Towering round antique brass clock-face torso
        drawPixelEllipse(ctx, 48, 48 + bob, 27, 27, '#78350f');
        drawPixelEllipse(ctx, 48, 48 + bob, 24, 24, '#d97706');
        drawPixelEllipse(ctx, 48, 48 + bob, 19, 19, '#fef3c7');
        // Roman numeral markers (XII, III, VI, IX)
        ctx.fillStyle = '#451a03';
        ctx.fillRect(46, 31 + bob, 4, 4); // XII
        ctx.fillRect(62, 46 + bob, 4, 4); // III
        ctx.fillRect(46, 61 + bob, 4, 4); // VI
        ctx.fillRect(30, 46 + bob, 4, 4); // IX
        // Spinning golden clock-hand blades on front
        if (frame === 0) {
          ctx.fillStyle = '#d97706';
          ctx.fillRect(46, 33 + bob, 4, 17);
          ctx.fillRect(46, 46 + bob, 15, 4);
          ctx.fillStyle = '#fde047';
          ctx.fillRect(47, 34 + bob, 2, 15);
          ctx.fillRect(47, 47 + bob, 13, 2);
        } else {
          ctx.fillStyle = '#d97706';
          ctx.fillRect(46, 46 + bob, 4, 16);
          ctx.fillRect(33, 46 + bob, 16, 4);
          ctx.fillStyle = '#fde047';
          ctx.fillRect(47, 47 + bob, 2, 14);
          ctx.fillRect(34, 47 + bob, 14, 2);
        }
        drawPixelEllipse(ctx, 48, 48 + bob, 4, 4, '#ef4444');
        // Clockwork crest head + red glowing eyes
        ctx.fillStyle = '#78350f';
        ctx.fillRect(35, 11 + bob, 26, 15);
        ctx.fillStyle = '#d97706';
        ctx.fillRect(37, 13 + bob, 22, 11);
        ctx.fillStyle = '#fbbf24';
        ctx.fillRect(45, 7 + bob, 6, 6);
        ctx.fillStyle = '#ef4444';
        ctx.fillRect(40, 17 + bob, 5, 4);
        ctx.fillRect(51, 17 + bob, 5, 4);
        applyOutline(c, '#451a03');
        break;
      }

      case 'bossAbyss': {
        // Stage 10 — 「심해의 군주 레비아탄」: Coiled teal-and-indigo sea serpent dragon (#0d9488 / #1e3a8a), glowing cyan fins, coral horns, golden trident, swirling water-foam tail rings
        const sway = frame === 0 ? -2 : 2;
        // Swirling water-foam tail rings at bottom
        drawPixelEllipse(ctx, 48, 76, 34, 10, '#1e3a8a');
        drawPixelEllipse(ctx, 48, 75, 29, 7, '#0d9488');
        ctx.fillStyle = '#e0f2fe';
        ctx.fillRect(22, 74 + sway, 10, 3);
        ctx.fillRect(62, 76 - sway, 10, 3);
        ctx.fillRect(42, 79, 12, 3);
        // Glowing cyan side fins (#22d3ee)
        ctx.fillStyle = '#0d9488';
        ctx.fillRect(8, 22 + sway, 18, 34);
        ctx.fillRect(70, 22 - sway, 18, 34);
        ctx.fillStyle = '#22d3ee';
        ctx.fillRect(10, 25 + sway, 14, 4);
        ctx.fillRect(9, 35 + sway, 15, 4);
        ctx.fillRect(11, 45 + sway, 13, 4);
        ctx.fillRect(72, 25 - sway, 14, 4);
        ctx.fillRect(72, 35 - sway, 15, 4);
        ctx.fillRect(72, 45 - sway, 13, 4);
        // Coiled sea serpent dragon torso
        drawPixelEllipse(ctx, 48, 56 + sway, 22, 22, '#1e3a8a');
        drawPixelEllipse(ctx, 48, 52 + sway, 18, 19, '#0d9488');
        drawPixelEllipse(ctx, 48, 50 + sway, 11, 13, '#2dd4bf');
        // Serpent head + coral horns
        drawPixelEllipse(ctx, 48, 26 + sway, 16, 12, '#0d9488');
        drawPixelEllipse(ctx, 48, 24 + sway, 13, 9, '#14b8a6');
        ctx.fillStyle = '#fb7185'; // coral horns
        ctx.fillRect(32, 8 + sway, 5, 13);
        ctx.fillRect(29, 12 + sway, 4, 5);
        ctx.fillRect(59, 8 + sway, 5, 13);
        ctx.fillRect(63, 12 + sway, 4, 5);
        ctx.fillStyle = '#22d3ee';
        ctx.fillRect(46, 6 + sway, 4, 14);
        // Glowing yellow eyes
        ctx.fillStyle = '#fef08a';
        ctx.fillRect(40, 23 + sway, 5, 4);
        ctx.fillRect(51, 23 + sway, 5, 4);
        // Golden trident held upright on right side
        ctx.fillStyle = '#d97706';
        ctx.fillRect(79, 16 - sway, 4, 58);
        ctx.fillStyle = '#fbbf24';
        ctx.fillRect(71, 10 - sway, 20, 4);
        ctx.fillRect(71, 2 - sway, 4, 10);
        ctx.fillRect(79, 0 - sway, 4, 12);
        ctx.fillRect(87, 2 - sway, 4, 10);
        applyOutline(c, '#042f2e');
        break;
      }

      case 'bossBlood': {
        // Stage 11 — 「진홍빛 밤의 여왕 카밀라」: Flowing crimson-obsidian ballgown (#9f1239 / #09090b), wide leathery dark-red bat wings, silver hair, horned ruby tiara, floating blood chalice
        const f = frame === 0 ? -2 : 2;
        // Wide spread leathery dark-red bat wings
        ctx.fillStyle = '#09090b';
        ctx.fillRect(2, 16 + f, 30, 26);
        ctx.fillRect(64, 16 + f, 30, 26);
        ctx.fillStyle = '#7f1d1d';
        ctx.fillRect(5, 20 + f, 25, 19);
        ctx.fillRect(66, 20 + f, 25, 19);
        ctx.fillStyle = '#be123c';
        ctx.fillRect(7, 22 + f, 20, 4);
        ctx.fillRect(69, 22 + f, 20, 4);
        ctx.fillStyle = '#4c0519';
        ctx.fillRect(10, 36 + f, 12, 6);
        ctx.fillRect(74, 36 + f, 12, 6);
        // Flowing crimson-and-obsidian ballgown
        drawPixelEllipse(ctx, 48, 66 + f, 26, 20, '#09090b');
        drawPixelEllipse(ctx, 48, 62 + f, 21, 18, '#9f1239');
        ctx.fillStyle = '#be123c';
        ctx.fillRect(42, 42 + f, 12, 36);
        ctx.fillStyle = '#fb7185';
        ctx.fillRect(46, 44 + f, 4, 32);
        // Silver flowing hair framing pale noblewoman head
        drawPixelEllipse(ctx, 48, 28 + f, 16, 15, '#e2e8f0');
        drawPixelEllipse(ctx, 48, 26 + f, 10, 10, '#ffe4e6');
        // Horned ruby tiara
        ctx.fillStyle = '#09090b';
        ctx.fillRect(36, 13 + f, 24, 5);
        ctx.fillStyle = '#f43f5e';
        ctx.fillRect(37, 7 + f, 4, 9);
        ctx.fillRect(46, 5 + f, 4, 11);
        ctx.fillRect(55, 7 + f, 4, 9);
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(47, 7 + f, 2, 3);
        // Glowing red eyes
        ctx.fillStyle = '#be123c';
        ctx.fillRect(42, 25 + f, 4, 3);
        ctx.fillRect(50, 25 + f, 4, 3);
        // Floating blood chalice on right
        ctx.fillStyle = '#fbbf24';
        ctx.fillRect(75, 48 - f, 10, 4);
        ctx.fillRect(79, 52 - f, 2, 8);
        ctx.fillRect(76, 60 - f, 8, 3);
        ctx.fillStyle = '#ef4444';
        ctx.fillRect(76, 42 - f, 8, 6);
        ctx.fillStyle = '#fda4af';
        ctx.fillRect(78, 43 - f, 3, 3);
        applyOutline(c, '#4c0519');
        break;
      }

      case 'bossAstra': {
        // Stage 12 FINAL — 「태초의 별빛 신 아스트라」: Iridescent nebula-blue & white deity (#38bdf8 / #c084fc / #ffffff), 4 floating golden constellation rings, radiant 8-pointed star halo, trailing stardust ribbons
        const h = frame === 0 ? -2 : 2;
        // Trailing stardust ribbons
        ctx.fillStyle = '#c084fc';
        ctx.fillRect(10, 46 + h, 14, 36);
        ctx.fillRect(72, 46 - h, 14, 36);
        ctx.fillStyle = '#38bdf8';
        ctx.fillRect(14, 48 + h, 8, 30);
        ctx.fillRect(74, 48 - h, 8, 30);
        // Radiant 8-pointed star halo behind head
        ctx.fillStyle = '#fde047';
        ctx.fillRect(46, 2 + h, 4, 44);
        ctx.fillRect(26, 22 + h, 44, 4);
        for (let d = -14; d <= 14; d += 2) {
          ctx.fillRect(47 + d, 23 + h + d, 3, 3);
          ctx.fillRect(47 + d, 23 + h - d, 3, 3);
        }
        // 4 floating golden constellation rings orbiting body
        const ringOffsets: Array<[number, number]> = [
          [20, 26 + h],
          [76, 26 - h],
          [22, 62 - h],
          [74, 62 + h],
        ];
        for (const [rx, ry] of ringOffsets) {
          drawPixelEllipse(ctx, rx, ry, 8, 8, '#fde047');
          drawPixelEllipse(ctx, rx, ry, 5, 5, '#1e1b4b');
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(rx - 1, ry - 1, 2, 2);
        }
        // Iridescent nebula-blue & white cosmic silhouette
        ctx.fillStyle = '#38bdf8';
        ctx.fillRect(32, 28 + h, 32, 52);
        ctx.fillStyle = '#c084fc';
        ctx.fillRect(36, 30 + h, 24, 46);
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(42, 32 + h, 12, 38);
        // Glowing celestial core & head
        drawPixelEllipse(ctx, 48, 46 + h, 8, 8, '#fde047');
        drawPixelEllipse(ctx, 48, 46 + h, 4, 4, '#ffffff');
        drawPixelEllipse(ctx, 48, 22 + h, 11, 10, '#f8fafc');
        ctx.fillStyle = '#38bdf8';
        ctx.fillRect(41, 21 + h, 4, 3);
        ctx.fillRect(51, 21 + h, 4, 3);
        applyOutline(c, '#1e1b4b');
        break;
      }
    }

    spriteCache.set(key, c);
    return c;
  }

  // ── 2. CUTE 1.5-HEAD-TALL CHIBI REGULAR, ELITE & SUMMON MOBS (32x32 -> 54x54!) ──
  const drawChibiKnight = (
    helm: string,
    helmHi: string,
    helmShade: string,
    plume: string,
    shieldOuter: string,
    shieldInner: string,
    swordCol: string,
    visorEye?: string,
    spectral = false,
    outlineCol = '#172554'
  ) => {
    if (spectral) {
      drawPixelEllipse(ctx, 20, 19 + (frame === 0 ? 0 : 1), 6, 8, helmShade);
    }
    // Stubby 2-frame marching boots
    ctx.fillStyle = helmShade;
    ctx.fillRect(10, 25 + legA, 5, 5);
    ctx.fillRect(17, 25 + legB, 5, 5);
    ctx.fillStyle = helm;
    ctx.fillRect(11, 25 + legA, 3, 2);
    ctx.fillRect(18, 25 + legB, 3, 2);
    // Compact armored body
    drawPixelEllipse(ctx, 16, 22, 6, 4.5, helm);
    ctx.fillStyle = helmShade;
    ctx.fillRect(10, 23, 12, 2);
    // Oversized 1.5-head-tall rounded knight helmet!
    drawPixelEllipse(ctx, 16, 12.5, 8.2, 7.2, helm);
    ctx.fillStyle = helmHi;
    ctx.fillRect(10, 7, 7, 2);
    ctx.fillRect(9, 9, 4, 2);
    // Flowing curved helmet plume
    ctx.fillStyle = plume;
    ctx.fillRect(13, 2, 6, 4);
    ctx.fillRect(18, 4, 5, 3);
    ctx.fillRect(21, 6, 2, 3);
    // Crisp dark visor slit grid
    ctx.fillStyle = spectral ? '#ffffff' : outlineCol;
    ctx.fillRect(10, 13, 12, 2);
    ctx.fillRect(12, 12, 1, 5);
    ctx.fillRect(15, 12, 2, 5);
    ctx.fillRect(19, 12, 1, 5);
    if (visorEye) {
      ctx.fillStyle = visorEye;
      ctx.fillRect(13, 13, 2, 2);
      ctx.fillRect(17, 13, 2, 2);
    }
    // Heater shield with cross emblem
    ctx.fillStyle = shieldOuter;
    ctx.fillRect(4, 17, 8, 8);
    ctx.fillRect(5, 25, 6, 2);
    ctx.fillStyle = shieldInner;
    ctx.fillRect(5, 18, 6, 6);
    ctx.fillStyle = shieldOuter;
    ctx.fillRect(7.5, 19, 1, 5);
    ctx.fillRect(6, 21, 4, 1);
    // Gleaming short sword
    ctx.fillStyle = swordCol;
    ctx.fillRect(23, 11, 4, 10);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(24, 12, 1, 8);
    ctx.fillStyle = '#fbbf24';
    ctx.fillRect(21, 20, 8, 2);
    ctx.fillRect(24, 22, 2, 2);
    applyOutline(c, spectral ? '#bae6fd' : outlineCol);
  };

  // Helper for chunky wizard/mage robes with oversized pointy hats (60% of body height!)
  const drawChibiMage = (
    robeMain: string,
    robeTrim: string,
    hatMain: string,
    hatHi: string,
    eyeCol: string,
    orbCol: string,
    outlineCol: string,
    faceCol = '#fed7aa'
  ) => {
    ctx.fillStyle = outlineCol;
    ctx.fillRect(11, 26 + legA, 4, 3);
    ctx.fillRect(17, 26 + legB, 4, 3);
    // Compact flowing robe
    drawPixelEllipse(ctx, 16, 22.5, 6.2, 4.8, robeMain);
    ctx.fillStyle = robeTrim;
    ctx.fillRect(14, 18, 4, 9);
    // Head
    drawPixelEllipse(ctx, 16, 15, 5.2, 4.2, faceCol);
    ctx.fillStyle = eyeCol;
    ctx.fillRect(13, 14, 2, 2);
    ctx.fillRect(17, 14, 2, 2);
    // Oversized pointy wizard hat (~60% of body height!)
    ctx.fillStyle = hatMain;
    ctx.fillRect(6, 11, 20, 3);
    ctx.fillRect(9, 7, 14, 4);
    ctx.fillRect(11, 4, 10, 4);
    ctx.fillRect(13, 2, 6, 3);
    ctx.fillRect(15, 1, 3, 2);
    ctx.fillStyle = hatHi;
    ctx.fillRect(11, 8, 6, 2);
    ctx.fillRect(13, 4, 4, 2);
    ctx.fillStyle = robeTrim;
    ctx.fillRect(9, 10, 14, 1);
    // Glowing wooden staff
    ctx.fillStyle = '#78350f';
    ctx.fillRect(24, 10, 2, 18);
    drawPixelEllipse(ctx, 25, 8, 3.6, 3.6, orbCol);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(24, 7, 2, 2);
    applyOutline(c, outlineCol);
  };

  switch (type) {
    case 'peasant': {
      ctx.fillStyle = '#5c4033';
      ctx.fillRect(11, 25 + legA, 4, 4);
      ctx.fillRect(17, 25 + legB, 4, 4);
      drawPixelEllipse(ctx, 16, 22, 5.8, 4.2, '#b45309');
      ctx.fillStyle = '#78350f';
      ctx.fillRect(10, 22, 12, 2);
      drawPixelEllipse(ctx, 16, 14.5, 5.8, 5, '#fed7aa');
      ctx.fillStyle = '#451a03';
      ctx.fillRect(13, 14, 2, 2);
      ctx.fillRect(17, 14, 2, 2);
      ctx.fillStyle = '#fb7185';
      ctx.fillRect(11, 16, 2, 1);
      ctx.fillRect(19, 16, 2, 1);
      // Wide woven straw hat
      ctx.fillStyle = '#d97706';
      ctx.fillRect(5, 10, 22, 2);
      drawPixelEllipse(ctx, 16, 7.5, 7, 3.5, '#fbbf24');
      ctx.fillStyle = '#fef08a';
      ctx.fillRect(11, 5, 6, 2);
      ctx.fillStyle = '#92400e';
      ctx.fillRect(9, 9.5, 14, 1);
      // Wooden Pitchfork
      ctx.fillStyle = '#78350f';
      ctx.fillRect(24, 10, 2, 18);
      ctx.fillStyle = '#cbd5e1';
      ctx.fillRect(22, 7, 6, 2);
      ctx.fillRect(22, 4, 1, 3);
      ctx.fillRect(24.5, 4, 1, 3);
      ctx.fillRect(27, 4, 1, 3);
      applyOutline(c, '#451a03');
      break;
    }
    case 'squire':
      drawChibiKnight('#94a3b8', '#e2e8f0', '#475569', '#dc2626', '#fbbf24', '#991b1b', '#e2e8f0', undefined, false, '#172554');
      break;
    case 'torchbearer': {
      ctx.fillStyle = '#450a0a';
      ctx.fillRect(11, 25 + legA, 4, 4);
      ctx.fillRect(17, 25 + legB, 4, 4);
      drawPixelEllipse(ctx, 16, 22, 6.2, 4.5, '#7c2d12');
      drawPixelEllipse(ctx, 16, 13, 7.4, 6.6, '#9a3412');
      ctx.fillStyle = '#c2410c';
      ctx.fillRect(11, 8, 6, 2);
      ctx.fillStyle = '#290d0d';
      ctx.fillRect(11, 12, 10, 5);
      ctx.fillStyle = '#fde047';
      ctx.fillRect(13, 14, 2, 2);
      ctx.fillRect(17, 14, 2, 2);
      ctx.fillStyle = '#78350f';
      ctx.fillRect(23, 14, 3, 12);
      const flick = frame === 0 ? 0 : -1;
      drawPixelEllipse(ctx, 24.5, 11 + flick, 3.6, 4.4, '#ea580c');
      drawPixelEllipse(ctx, 24.5, 11 + flick, 2.2, 2.8, '#facc15');
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(23, 10 + flick, 2, 2);
      applyOutline(c, '#450a0a');
      break;
    }
    case 'shieldGuard':
      drawChibiKnight('#64748b', '#cbd5e1', '#334155', '#0284c7', '#38bdf8', '#1e3a8a', '#cbd5e1', undefined, false, '#0c4a6e');
      break;
    case 'crossbowman': {
      ctx.fillStyle = '#1e293b';
      ctx.fillRect(11, 25 + legA, 4, 4);
      ctx.fillRect(17, 25 + legB, 4, 4);
      drawPixelEllipse(ctx, 16, 22, 5.8, 4.2, '#334155');
      drawPixelEllipse(ctx, 16, 12.5, 7, 6.2, '#475569');
      ctx.fillStyle = '#94a3b8';
      ctx.fillRect(11, 8, 6, 2);
      ctx.fillStyle = '#fed7aa';
      ctx.fillRect(12, 12, 8, 4);
      ctx.fillStyle = '#172554';
      ctx.fillRect(13, 13, 2, 2);
      ctx.fillRect(17, 13, 2, 2);
      ctx.fillStyle = '#78350f';
      ctx.fillRect(20, 18, 9, 3);
      ctx.fillStyle = '#cbd5e1';
      ctx.fillRect(25, 13, 2, 11);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(25, 14, 1, 3);
      applyOutline(c, '#172554');
      break;
    }
    case 'runeMage':
      drawChibiMage('#1d4ed8', '#60a5fa', '#1e3a8a', '#3b82f6', '#67e8f9', '#38bdf8', '#172554', '#1e3a8a');
      break;
    case 'skeleton': {
      ctx.fillStyle = '#cbd5e1';
      ctx.fillRect(11, 25 + legA, 4, 4);
      ctx.fillRect(17, 25 + legB, 4, 4);
      ctx.fillStyle = '#e2e8f0';
      ctx.fillRect(11, 19, 10, 5);
      ctx.fillStyle = '#334155';
      ctx.fillRect(12, 20, 8, 1);
      ctx.fillRect(12, 22, 8, 1);
      drawPixelEllipse(ctx, 16, 12, 7.2, 6.4, '#f1f5f9');
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(11, 7, 6, 2);
      ctx.fillStyle = '#1e293b';
      ctx.fillRect(12, 11, 3, 3);
      ctx.fillRect(17, 11, 3, 3);
      ctx.fillStyle = '#94a3b8';
      ctx.fillRect(23, 11, 3, 11);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(24, 12, 1, 9);
      applyOutline(c, '#1e293b');
      break;
    }
    case 'necromancer':
      drawChibiMage('#4c1d95', '#a855f7', '#3b0764', '#7c3aed', '#22d3ee', '#22d3ee', '#2e1065', '#1e1b4b');
      break;
    case 'crimsonWraith': {
      drawPixelEllipse(ctx, 16, 19 + (frame === 0 ? 0 : -1), 6.5, 7, '#be123c');
      drawPixelEllipse(ctx, 16, 11.5, 6.8, 6.2, '#881337');
      ctx.fillStyle = '#fb7185';
      ctx.fillRect(12, 7, 5, 2);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(13, 11, 2, 2);
      ctx.fillRect(17, 11, 2, 2);
      ctx.fillStyle = '#fda4af';
      ctx.fillRect(10, 24, 4, 4 + legA);
      ctx.fillRect(18, 24, 4, 4 + legB);
      applyOutline(c, '#fda4af');
      break;
    }
    case 'royalKnight':
      drawChibiKnight('#fbbf24', '#fef08a', '#b45309', '#dc2626', '#fef08a', '#991b1b', '#f8fafc', '#fef08a', false, '#451a03');
      break;
    case 'lightCleric':
      drawChibiMage('#f8fafc', '#fbbf24', '#fef08a', '#ffffff', '#451a03', '#fde047', '#451a03', '#fed7aa');
      break;
    case 'archmage':
      drawChibiMage('#7e22ce', '#fbbf24', '#581c87', '#a855f7', '#fde047', '#fde047', '#2e1065', '#3b0764');
      break;
    case 'hound': {
      // Fluffy quadruped wolf/hound with cute big ears & wagging bushy tail
      ctx.fillStyle = '#451a03';
      ctx.fillRect(8, 22 + legA, 4, 6);
      ctx.fillRect(13, 23 + legB, 4, 5);
      ctx.fillRect(19, 23 + legB, 4, 5);
      ctx.fillRect(23, 22 + legA, 4, 6);
      // Fluffy tail
      ctx.fillStyle = '#9a3412';
      ctx.fillRect(2, 13 + legB, 6, 5);
      ctx.fillStyle = '#d97706';
      ctx.fillRect(3, 13 + legB, 3, 2);
      // Plump body
      drawPixelEllipse(ctx, 16, 18.5, 9, 5.4, '#7c2d12');
      drawPixelEllipse(ctx, 16, 16.5, 7, 3.2, '#b45309');
      // Big fluffy wolf head & pointed ears
      drawPixelEllipse(ctx, 23, 14, 6.2, 5.4, '#7c2d12');
      ctx.fillStyle = '#451a03';
      ctx.fillRect(19, 6, 4, 5);
      ctx.fillRect(24, 6, 4, 5);
      ctx.fillStyle = '#fbbf24';
      ctx.fillRect(20, 7, 2, 3);
      ctx.fillRect(25, 7, 2, 3);
      ctx.fillStyle = '#fde047';
      ctx.fillRect(24, 13, 2, 2);
      ctx.fillStyle = '#fef3c7';
      ctx.fillRect(28, 16, 2, 2);
      applyOutline(c, '#450a0a');
      break;
    }
    case 'sporeSoldier': {
      // Plump glowing spotted mushroom soldier
      ctx.fillStyle = '#e7e5e4';
      ctx.fillRect(10, 21 + legA, 5, 7);
      ctx.fillRect(17, 21 + legB, 5, 7);
      drawPixelEllipse(ctx, 16, 20.5, 7.6, 5, '#f5f5f4');
      drawPixelEllipse(ctx, 16, 12, 12.6, 7.8, '#7e22ce');
      drawPixelEllipse(ctx, 16, 10, 9.8, 5.2, '#a21caf');
      ctx.fillStyle = '#e9d5ff';
      ctx.fillRect(10, 6, 7, 2);
      ctx.fillStyle = '#4ade80';
      ctx.fillRect(8, 10, 3, 3);
      ctx.fillRect(19, 8, 3, 3);
      ctx.fillRect(13, 13, 2, 2);
      ctx.fillRect(22, 12, 2, 2);
      ctx.fillStyle = '#2e1065';
      ctx.fillRect(13, 19, 2, 3);
      ctx.fillRect(18, 19, 2, 3);
      applyOutline(c, '#2e1065');
      break;
    }
    case 'frogSpearman': {
      ctx.fillStyle = '#14532d';
      ctx.fillRect(8, 23 + legA, 6, 5);
      ctx.fillRect(18, 23 + legB, 6, 5);
      drawPixelEllipse(ctx, 16, 18.5, 8.8, 7.2, '#16a34a');
      drawPixelEllipse(ctx, 16, 20, 6.2, 4, '#bbf7d0');
      ctx.fillStyle = '#4ade80';
      ctx.fillRect(10, 14, 5, 2);
      drawPixelEllipse(ctx, 12, 10.5, 4, 4, '#22c55e');
      drawPixelEllipse(ctx, 20, 10.5, 4, 4, '#22c55e');
      ctx.fillStyle = '#fef08a';
      ctx.fillRect(11, 9, 2, 2);
      ctx.fillRect(19, 9, 2, 2);
      ctx.fillStyle = '#052e16';
      ctx.fillRect(12, 10, 1, 1);
      ctx.fillRect(20, 10, 1, 1);
      ctx.fillStyle = '#78350f';
      ctx.fillRect(4, 15, 22, 2);
      ctx.fillStyle = '#e2e8f0';
      ctx.fillRect(25, 13, 5, 6);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(26, 14, 3, 2);
      applyOutline(c, '#052e16');
      break;
    }
    case 'mudShaman':
      drawChibiMage('#78350f', '#ca8a04', '#451a03', '#92400e', '#4ade80', '#4ade80', '#451a03', '#f5f5f4');
      break;
    case 'miniShroom': {
      ctx.fillStyle = '#f5f5f4';
      ctx.fillRect(11, 20 + legA, 4, 6);
      ctx.fillRect(17, 20 + legB, 4, 6);
      drawPixelEllipse(ctx, 16, 15, 9.5, 6.6, '#7e22ce');
      ctx.fillStyle = '#c084fc';
      ctx.fillRect(11, 10, 6, 2);
      ctx.fillStyle = '#4ade80';
      ctx.fillRect(10, 13, 3, 3);
      ctx.fillRect(19, 12, 3, 3);
      ctx.fillStyle = '#2e1065';
      ctx.fillRect(13, 20, 2, 2);
      ctx.fillRect(17, 20, 2, 2);
      ctx.fillStyle = '#fef08a';
      ctx.fillRect(13, 20, 1, 1);
      ctx.fillRect(17, 20, 1, 1);
      applyOutline(c, '#2e1065');
      break;
    }
    case 'flameAxeman': {
      ctx.fillStyle = '#7f1d1d';
      ctx.fillRect(10, 23 + legA, 5, 5);
      ctx.fillRect(17, 23 + legB, 5, 5);
      drawPixelEllipse(ctx, 15.5, 20, 7, 4.5, '#991b1b');
      drawPixelEllipse(ctx, 15.5, 11.5, 7.4, 6.5, '#57534e');
      ctx.fillStyle = '#a8a29e';
      ctx.fillRect(11, 7, 6, 2);
      ctx.fillStyle = '#fb923c';
      ctx.fillRect(12, 11, 7, 2);
      ctx.fillStyle = '#fde047';
      ctx.fillRect(7, 5, 3, 5);
      ctx.fillRect(21, 5, 3, 5);
      ctx.fillStyle = '#78350f';
      ctx.fillRect(22, 6, 3, 21);
      ctx.fillStyle = '#ea580c';
      ctx.fillRect(20, 6, 9, 9);
      ctx.fillStyle = '#fde047';
      ctx.fillRect(25, 8, 3, 5);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(26, 9, 1, 3);
      applyOutline(c, '#450a0a');
      break;
    }
    case 'magmaElemental': {
      // Plump blazing core with flickering fire-crown flames
      const bob = frame === 0 ? -1 : 1;
      const fl = frame === 0 ? 0 : 1;
      // Flickering fire crown flames
      ctx.fillStyle = '#ef4444';
      ctx.fillRect(9, 5 + bob + fl, 4, 6);
      ctx.fillRect(14, 2 + bob - fl, 4, 8);
      ctx.fillRect(19, 5 + bob + fl, 4, 6);
      ctx.fillStyle = '#fde047';
      ctx.fillRect(15, 4 + bob - fl, 2, 4);
      ctx.fillRect(10, 7 + bob + fl, 2, 3);
      ctx.fillRect(20, 7 + bob + fl, 2, 3);
      drawPixelEllipse(ctx, 16, 17.5 + bob, 9.8, 8.8, '#ea580c');
      drawPixelEllipse(ctx, 16, 16.5 + bob, 7.2, 6.4, '#f97316');
      drawPixelEllipse(ctx, 16, 15.5 + bob, 4.6, 4, '#fde047');
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(14, 13 + bob, 3, 2);
      ctx.fillStyle = '#450a0a';
      ctx.fillRect(11, 15 + bob, 3, 3);
      ctx.fillRect(18, 15 + bob, 3, 3);
      applyOutline(c, '#450a0a');
      break;
    }
    case 'moltenThrower': {
      ctx.fillStyle = '#44403c';
      ctx.fillRect(10, 23 + legA, 5, 5);
      ctx.fillRect(18, 23 + legB, 5, 5);
      drawPixelEllipse(ctx, 15.5, 20, 7.5, 4.6, '#57534e');
      drawPixelEllipse(ctx, 16, 11.5, 7.2, 6.2, '#78716c');
      ctx.fillStyle = '#d6d3d1';
      ctx.fillRect(11, 7, 6, 2);
      ctx.fillStyle = '#fb923c';
      ctx.fillRect(12, 11, 8, 2);
      ctx.fillStyle = '#334155';
      ctx.fillRect(21, 12, 7, 6);
      ctx.fillStyle = '#fde047';
      ctx.fillRect(22, 10, 5, 4);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(23, 11, 3, 1);
      applyOutline(c, '#450a0a');
      break;
    }
    case 'frostWolfRider': {
      // Fluffy white-blue wolf with big ears & tail + chibi frost rider
      ctx.fillStyle = '#0369a1';
      ctx.fillRect(8, 22 + legA, 4, 6);
      ctx.fillRect(13, 23 + legB, 4, 5);
      ctx.fillRect(20, 22 + legB, 4, 6);
      ctx.fillStyle = '#bae6fd';
      ctx.fillRect(2, 15 + legB, 6, 5);
      drawPixelEllipse(ctx, 16, 19.5, 9.6, 5.2, '#bae6fd');
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(10, 15, 7, 2);
      drawPixelEllipse(ctx, 24, 16, 5.6, 4.6, '#e0f2fe');
      ctx.fillStyle = '#7dd3fc';
      ctx.fillRect(20, 9, 4, 5);
      ctx.fillRect(25, 9, 4, 5);
      ctx.fillStyle = '#0284c7';
      ctx.fillRect(25, 14, 2, 2);
      ctx.fillStyle = '#0c4a6e';
      ctx.fillRect(12, 11, 8, 6);
      drawPixelEllipse(ctx, 16, 8, 5.4, 4.6, '#7dd3fc');
      ctx.fillStyle = '#f0f9ff';
      ctx.fillRect(13, 5, 4, 2);
      ctx.fillStyle = '#cffafe';
      ctx.fillRect(18, 9, 10, 2);
      applyOutline(c, '#0c4a6e');
      break;
    }
    case 'iceArcher': {
      ctx.fillStyle = '#0e7490';
      ctx.fillRect(10, 23 + legA, 5, 5);
      ctx.fillRect(17, 23 + legB, 5, 5);
      drawPixelEllipse(ctx, 15.5, 20, 6.2, 4.5, '#0891b2');
      drawPixelEllipse(ctx, 15.5, 11, 7.2, 6.4, '#06b6d4');
      ctx.fillStyle = '#67e8f9';
      ctx.fillRect(11, 6, 6, 2);
      ctx.fillStyle = '#ecfeff';
      ctx.fillRect(12, 11, 2, 2);
      ctx.fillRect(17, 11, 2, 2);
      ctx.fillStyle = '#a5f3fc';
      ctx.fillRect(23, 8, 2, 15);
      ctx.fillRect(21, 9, 2, 2);
      ctx.fillRect(21, 20, 2, 2);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(23, 10, 1, 5);
      applyOutline(c, '#0c4a6e');
      break;
    }
    case 'cryomancer':
      drawChibiMage('#0284c7', '#bae6fd', '#0369a1', '#7dd3fc', '#cffafe', '#67e8f9', '#0c4a6e', '#e0f2fe');
      break;
    case 'iceCyclone': {
      const wob = frame === 0 ? -1 : 1;
      drawPixelEllipse(ctx, 16, 23, 7.2, 3.6, '#0284c7');
      drawPixelEllipse(ctx, 16 + wob, 18, 9.2, 4.2, '#38bdf8');
      drawPixelEllipse(ctx, 16 - wob, 13, 11.2, 4.6, '#7dd3fc');
      drawPixelEllipse(ctx, 16 + wob, 8, 12.2, 4.2, '#e0f2fe');
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(10 + wob, 6, 8, 2);
      applyOutline(c, '#0c4a6e');
      break;
    }
    case 'riftExecutioner': {
      ctx.fillStyle = '#312e81';
      ctx.fillRect(9, 23 + legA, 5, 5);
      ctx.fillRect(17, 23 + legB, 5, 5);
      drawPixelEllipse(ctx, 15.5, 19.5, 7.2, 5, '#3b0764');
      drawPixelEllipse(ctx, 15.5, 10.5, 7.4, 6.4, '#1e1b4b');
      ctx.fillStyle = '#a855f7';
      ctx.fillRect(11, 6, 6, 2);
      ctx.fillStyle = '#ec4899';
      ctx.fillRect(12, 10, 2, 2);
      ctx.fillRect(17, 10, 2, 2);
      ctx.fillStyle = '#c084fc';
      ctx.fillRect(23, 3, 4, 22);
      ctx.fillStyle = '#ec4899';
      ctx.fillRect(24, 4, 2, 18);
      applyOutline(c, '#1e1b4b');
      break;
    }
    case 'voidEye': {
      // Giant single floating void eyeball with curling tentacle tails!
      const bob = frame === 0 ? -1 : 1;
      ctx.fillStyle = '#4c1d95';
      ctx.fillRect(8, 20 + bob, 3, 7 + legA);
      ctx.fillRect(13, 22 + bob, 3, 7 + legB);
      ctx.fillRect(17, 22 + bob, 3, 7 + legA);
      ctx.fillRect(22, 20 + bob, 3, 7 + legB);
      ctx.fillStyle = '#a855f7';
      ctx.fillRect(9, 25 + bob + legA, 2, 2);
      ctx.fillRect(18, 27 + bob + legA, 2, 2);
      drawPixelEllipse(ctx, 16, 13.5 + bob, 10.4, 9.6, '#581c87');
      ctx.fillStyle = '#a855f7';
      ctx.fillRect(10, 5 + bob, 7, 2);
      drawPixelEllipse(ctx, 16, 13.5 + bob, 7.6, 6.8, '#f8fafc');
      drawPixelEllipse(ctx, 16, 13.5 + bob, 4.2, 4.4, '#ec4899');
      ctx.fillStyle = '#09090b';
      ctx.fillRect(15, 11.5 + bob, 2, 4);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(13, 10.5 + bob, 2, 2);
      applyOutline(c, '#2e1065');
      break;
    }
    case 'fallenArchangel': {
      ctx.fillStyle = '#312e81';
      ctx.fillRect(2, 8 + legA, 8, 12);
      ctx.fillRect(22, 8 + legB, 8, 12);
      ctx.fillStyle = '#7e22ce';
      ctx.fillRect(4, 10 + legA, 4, 6);
      ctx.fillRect(24, 10 + legB, 4, 6);
      drawPixelEllipse(ctx, 16, 20.5, 6.2, 5.4, '#312e81');
      drawPixelEllipse(ctx, 16, 10.5, 6.6, 5.8, '#09090b');
      ctx.fillStyle = '#ec4899';
      ctx.fillRect(11, 3, 10, 2);
      ctx.fillRect(13, 10, 2, 2);
      ctx.fillRect(17, 10, 2, 2);
      ctx.fillStyle = '#ec4899';
      ctx.fillRect(24, 9, 3, 18);
      applyOutline(c, '#450a0a');
      break;
    }
    case 'shadowClone': {
      drawPixelEllipse(ctx, 16, 17 + legA, 9.5, 9.5, '#3b0764');
      ctx.fillStyle = '#581c87';
      ctx.fillRect(10, 10 + legA, 8, 4);
      ctx.fillStyle = '#ec4899';
      ctx.fillRect(12, 13, 3, 3);
      ctx.fillRect(18, 13, 3, 3);
      ctx.fillRect(10, 5, 12, 3);
      applyOutline(c, '#a855f7');
      break;
    }
    case 'clockGuard': {
      // Brass-helmeted wind-up soldier with giant back key!
      ctx.fillStyle = '#fbbf24';
      ctx.fillRect(2, 12 + legA, 4, 8);
      ctx.fillRect(5, 14 + legA, 4, 3);
      ctx.fillRect(1, 10 + legA, 3, 4);
      ctx.fillRect(1, 18 + legA, 3, 4);
      drawChibiKnight('#b45309', '#fde047', '#78350f', '#f59e0b', '#fbbf24', '#78350f', '#e2e8f0', '#ef4444', false, '#451a03');
      break;
    }
    case 'steamFlamer': {
      // Copper boiler backpack + brass nozzle puffing flame
      ctx.fillStyle = '#b45309';
      ctx.fillRect(4, 12 + legA, 7, 11);
      ctx.fillStyle = '#f8fafc';
      ctx.fillRect(5, 8 + legB, 4, 3);
      drawPixelEllipse(ctx, 16, 18, 7.5, 8, '#78350f');
      drawPixelEllipse(ctx, 16, 10, 6.5, 5.5, '#d97706');
      ctx.fillStyle = '#38bdf8';
      ctx.fillRect(11, 9, 4, 3);
      ctx.fillRect(17, 9, 4, 3);
      ctx.fillStyle = '#d97706';
      ctx.fillRect(21, 15, 7, 4);
      ctx.fillStyle = '#fb923c';
      ctx.fillRect(26, 14, 5, 5);
      ctx.fillStyle = '#fef08a';
      ctx.fillRect(28, 15, 3, 3);
      applyOutline(c, '#451a03');
      break;
    }
    case 'sawDrone': {
      // Floating spiked circular sawblade with glowing red core
      drawPixelEllipse(ctx, 16, 16, 9, 9, '#94a3b8');
      drawPixelEllipse(ctx, 16, 16, 5.5, 5.5, '#475569');
      ctx.fillStyle = '#ef4444';
      ctx.fillRect(14, 14, 4, 4);
      ctx.fillStyle = '#fef08a';
      ctx.fillRect(15, 15, 2, 2);
      ctx.fillStyle = '#f8fafc';
      ctx.fillRect(15, 3 + legA, 2, 5);
      ctx.fillRect(15, 24 - legA, 2, 5);
      ctx.fillRect(3 + legB, 15, 5, 2);
      ctx.fillRect(24 - legB, 15, 5, 2);
      ctx.fillRect(7, 7 + legA, 3, 3);
      ctx.fillRect(22, 22 - legA, 3, 3);
      ctx.fillRect(22, 7 + legB, 3, 3);
      ctx.fillRect(7, 22 - legB, 3, 3);
      applyOutline(c, '#1e293b');
      break;
    }
    case 'abyssalSpearman': {
      // Teal finned merman with pearl spear
      ctx.fillStyle = '#22d3ee';
      ctx.fillRect(4, 10 + legA, 4, 7);
      ctx.fillRect(24, 10 + legB, 4, 7);
      drawChibiKnight('#0d9488', '#5eead4', '#134e4a', '#22d3ee', '#14b8a6', '#115e59', '#f8fafc', '#fde047', false, '#042f2e');
      ctx.fillStyle = '#f8fafc';
      ctx.fillRect(25, 4, 4, 4); // pearl spear tip
      break;
    }
    case 'electricJelly': {
      // Translucent neon-cyan bell dome with dangling yellow shock tentacles
      drawPixelEllipse(ctx, 16, 11 + legA, 9, 7, '#06b6d4');
      drawPixelEllipse(ctx, 16, 10 + legA, 6, 4.5, '#67e8f9');
      ctx.fillStyle = '#ecfeff';
      ctx.fillRect(12, 8 + legA, 4, 2);
      ctx.fillStyle = '#fde047';
      ctx.fillRect(9, 17, 2, 10 + legB);
      ctx.fillRect(14, 18, 2, 10 - legA);
      ctx.fillRect(18, 18, 2, 9 + legB);
      ctx.fillRect(22, 17, 2, 10 + legA);
      applyOutline(c, '#0c4a6e');
      break;
    }
    case 'tentacleShaman': {
      // Hooded deep-sea cultist with purple octopus tentacles
      drawPixelEllipse(ctx, 16, 16, 7.5, 8.5, '#1e3a8a');
      drawPixelEllipse(ctx, 16, 10, 6.5, 5.5, '#0f766e');
      ctx.fillStyle = '#67e8f9';
      ctx.fillRect(12, 9, 3, 2);
      ctx.fillRect(17, 9, 3, 2);
      // Purple octopus tentacles wriggling at bottom
      ctx.fillStyle = '#9333ea';
      ctx.fillRect(7, 22 + legA, 4, 6);
      ctx.fillRect(13, 24 + legB, 3, 5);
      ctx.fillRect(18, 24 + legA, 3, 5);
      ctx.fillRect(22, 22 + legB, 4, 6);
      applyOutline(c, '#042f2e');
      break;
    }
    case 'vampireKnight': {
      // Crimson-and-black spiky plate armor + red cape
      ctx.fillStyle = '#9f1239';
      ctx.fillRect(5, 11 + legA, 6, 15);
      ctx.fillRect(21, 11 + legB, 6, 15);
      drawChibiKnight('#4c0519', '#be123c', '#09090b', '#f43f5e', '#9f1239', '#09090b', '#fda4af', '#ef4444', false, '#18181b');
      break;
    }
    case 'gargoyle': {
      // Gray winged stone demon with glowing red eyes
      ctx.fillStyle = '#475569';
      ctx.fillRect(2, 9 + legA, 9, 11);
      ctx.fillRect(21, 9 + legB, 9, 11);
      drawPixelEllipse(ctx, 16, 17, 7.5, 7.5, '#64748b');
      drawPixelEllipse(ctx, 16, 10, 6.5, 5, '#475569');
      // Stone horns
      ctx.fillStyle = '#cbd5e1';
      ctx.fillRect(10, 4, 3, 5);
      ctx.fillRect(19, 4, 3, 5);
      ctx.fillStyle = '#ef4444';
      ctx.fillRect(13, 9, 2, 2);
      ctx.fillRect(17, 9, 2, 2);
      applyOutline(c, '#1e293b');
      break;
    }
    case 'bloodMage': {
      // Crimson-hooded mage holding a floating blood orb
      ctx.fillStyle = '#4c0519';
      ctx.fillRect(9, 12, 14, 16);
      drawPixelEllipse(ctx, 16, 10, 6.5, 5.5, '#9f1239');
      ctx.fillStyle = '#fb7185';
      ctx.fillRect(12, 9, 3, 2);
      ctx.fillRect(17, 9, 3, 2);
      ctx.fillStyle = '#be123c';
      ctx.fillRect(23, 10, 2, 16);
      drawPixelEllipse(ctx, 24, 7 + legA, 4, 4, '#ef4444');
      ctx.fillStyle = '#fda4af';
      ctx.fillRect(23, 6 + legA, 2, 2);
      applyOutline(c, '#2b050f');
      break;
    }
    case 'nebulaGuardian': {
      // White-and-gold astral knight with starlight shield
      drawChibiKnight('#f8fafc', '#ffffff', '#cbd5e1', '#fbbf24', '#38bdf8', '#fde047', '#f0abfc', '#38bdf8', false, '#1e1b4b');
      break;
    }
    case 'starJudge': {
      // Floating robed angel holding a golden astrolabe
      ctx.fillStyle = '#f8fafc';
      ctx.fillRect(3, 10 + legA, 7, 10);
      ctx.fillRect(22, 10 + legB, 7, 10);
      ctx.fillStyle = '#312e81';
      ctx.fillRect(10, 12, 12, 15);
      drawPixelEllipse(ctx, 16, 10, 6, 5.5, '#e0e7ff');
      ctx.fillStyle = '#fde047';
      ctx.fillRect(11, 3, 10, 3);
      ctx.fillStyle = '#38bdf8';
      ctx.fillRect(13, 9, 2, 2);
      ctx.fillRect(17, 9, 2, 2);
      // Golden astrolabe
      drawPixelEllipse(ctx, 24, 15 + legA, 4, 4, '#fde047');
      drawPixelEllipse(ctx, 24, 15 + legA, 2, 2, '#1e1b4b');
      applyOutline(c, '#1e1b4b');
      break;
    }
    case 'primalChaos': {
      // Shifting violet-and-gold geometric prism monster with glowing eyes
      ctx.fillStyle = '#581c87';
      ctx.fillRect(10, 7 + legA, 12, 18);
      ctx.fillStyle = '#9333ea';
      ctx.fillRect(12, 9 + legA, 8, 14);
      ctx.fillStyle = '#fbbf24';
      ctx.fillRect(14, 5 + legA, 4, 22);
      ctx.fillStyle = '#38bdf8';
      ctx.fillRect(11, 13 + legA, 4, 3);
      ctx.fillRect(17, 13 + legA, 4, 3);
      ctx.fillStyle = '#f0abfc';
      ctx.fillRect(5, 10 + legB, 4, 4);
      ctx.fillRect(23, 18 - legB, 4, 4);
      applyOutline(c, '#2e1065');
      break;
    }
    case 'bloodCrystal': {
      ctx.fillStyle = '#881337';
      ctx.fillRect(10, 10, 12, 16);
      ctx.fillStyle = '#f43f5e';
      ctx.fillRect(12, 4, 8, 22);
      ctx.fillStyle = '#fda4af';
      ctx.fillRect(14, 6, 3, 14);
      applyOutline(c, '#4c0519');
      break;
    }
    case 'astralAvatar': {
      drawPixelEllipse(ctx, 16, 16 + legA, 9, 9, '#312e81');
      ctx.fillStyle = '#fde047';
      ctx.fillRect(10, 5, 12, 3);
      ctx.fillStyle = '#38bdf8';
      ctx.fillRect(12, 13, 3, 3);
      ctx.fillRect(17, 13, 3, 3);
      ctx.fillStyle = '#f0abfc';
      ctx.fillRect(3, 11 + legB, 6, 8);
      ctx.fillRect(23, 11 - legB, 6, 8);
      applyOutline(c, '#1e1b4b');
      break;
    }
    case 'fallenKnightSpirit':
    default: {
      // Translucent glowing cyan spectral armor for Fallen Knight Spirits
      drawChibiKnight('#38bdf8', '#e0f2fe', '#0284c7', '#7dd3fc', '#bae6fd', '#0369a1', '#7dd3fc', '#ffffff', true, '#0369a1');
      break;
    }
  }

  spriteCache.set(key, c);
  return c;
}

export function drawPixelEnemy(
  ctx: CanvasRenderingContext2D,
  type: EnemyArchetype,
  x: number,
  y: number,
  radius: number,
  time: number,
  hitFlash: boolean,
  marked: boolean,
  stunned: boolean,
  animPhase = 0,
  bossTelegraph = 0,
  shieldActive = false
): void {
  const isBoss = type.startsWith('boss');
  const isSpirit = type === 'fallenKnightSpirit' || type === 'crimsonWraith';
  const frame: 0 | 1 = Math.floor((animPhase * 4.5 + x * 0.02) % 2) === 0 ? 0 : 1;

  ctx.save();
  ctx.translate(Math.round(x), Math.round(y));

  // Boss 0.5s Red Weapon-Raise Telegraph Ring
  if (isBoss && bossTelegraph > 0) {
    ctx.save();
    ctx.strokeStyle = '#ef4444';
    ctx.lineWidth = 4;
    ctx.globalAlpha = 0.5 + Math.sin(time * 28) * 0.35;
    ctx.beginPath();
    ctx.arc(0, 0, radius + 18 + (0.5 - bossTelegraph) * 18, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  // Soft oval drop shadow
  const sw = isBoss ? radius * 0.98 : radius * 0.85;
  ctx.fillStyle = isSpirit ? 'rgba(56, 189, 248, 0.25)' : 'rgba(10, 12, 20, 0.44)';
  ctx.fillRect(Math.round(-sw), Math.round(radius * 0.65), Math.round(sw * 2), Math.round(radius * 0.38));

  // Spectral glowing halo behind Fallen Knight Spirits!
  if (type === 'fallenKnightSpirit') {
    ctx.save();
    ctx.globalAlpha = 0.32 + Math.sin(time * 8 + x * 0.05) * 0.1;
    ctx.fillStyle = '#38bdf8';
    ctx.beginPath();
    ctx.arc(0, -2, radius * 1.32, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  const floatY = isSpirit ? Math.sin(time * 6 + x * 0.06) * 4 : 0;
  if (isSpirit) {
    ctx.globalAlpha = 0.82 + Math.sin(time * 9) * 0.12;
  }

  const baseSprite = buildEnemySprite(type, frame);
  const drawSprite = hitFlash ? getWhiteMask(`enemy-v2:${type}:${frame}`, baseSprite) : baseSprite;
  // Crisp upscaled pixel sprites: 96x96 native bosses drawn >= 112px, ~54px regular/elite
  const dw = isBoss ? Math.max(112, Math.round(radius * 3.15)) : Math.max(54, Math.round(radius * 3.85));
  const dh = dw;

  ctx.drawImage(drawSprite, Math.round(-dw / 2), Math.round(-dh * 0.56 + floatY), dw, dh);

  // Boss 2 Runic Stone Shield Aura (reflects player projectiles!)
  if (shieldActive) {
    ctx.save();
    const r = radius + 16 + Math.sin(time * 12) * 3;
    ctx.strokeStyle = '#22d3ee';
    ctx.fillStyle = 'rgba(34, 211, 238, 0.16)';
    ctx.lineWidth = 4;
    ctx.beginPath();
    for (let i = 0; i < 8; i++) {
      const ang = (i * Math.PI) / 4 + time * 1.4;
      const px = Math.cos(ang) * r;
      const py = Math.sin(ang) * r - 4;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.strokeStyle = '#ecfeff';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.restore();
  }

  // Boss glowing red raised telegraph flash
  if (isBoss && bossTelegraph > 0) {
    drawPixelSparkle(ctx, radius * 0.85, -radius * 0.95, 10, '#ef4444', '#fef08a');
  }

  // Golden Bounty Mark (Goblin Slime)
  if (marked) {
    const pulse = Math.sin(time * 12) * 1.5;
    ctx.strokeStyle = '#fbbf24';
    ctx.lineWidth = 3;
    ctx.strokeRect(-radius - 4 - pulse, -radius - 10 - pulse, (radius + 4 + pulse) * 2, (radius + 4 + pulse) * 2);
    drawPixelSparkle(ctx, 0, -radius - 16, 4, '#fbbf24', '#ffffff');
  }

  // Stun stars
  if (stunned) {
    for (let i = 0; i < 3; i++) {
      const ang = time * 8 + (i * Math.PI * 2) / 3;
      drawPixelSparkle(ctx, Math.cos(ang) * radius * 0.72, -radius - 6 + Math.sin(ang) * 3, 3, '#fbbf24', '#ffffff');
    }
  }

  ctx.restore();
}

// =========================================================================
// 3. LUSH ORGANIC 16-BIT ENVIRONMENT & DECORATIVE NON-BLOCKING PROPS
// =========================================================================
function hash2d(cx: number, cy: number): number {
  let h = Math.imul(cx, 374761393) + Math.imul(cy, 668265263);
  h = (h ^ (h >>> 13)) >>> 0;
  h = Math.imul(h, 1274126177) >>> 0;
  return (h ^ (h >>> 16)) >>> 0;
}

// Smooth value noise for organic winding cobblestone paths through lush meadows!
function valueNoise(x: number, y: number): number {
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  const xf = x - xi;
  const yf = y - yi;
  const u = xf * xf * (3 - 2 * xf);
  const v = yf * yf * (3 - 2 * yf);
  const n00 = (hash2d(xi, yi) & 0xffff) / 65535;
  const n10 = (hash2d(xi + 1, yi) & 0xffff) / 65535;
  const n01 = (hash2d(xi, yi + 1) & 0xffff) / 65535;
  const n11 = (hash2d(xi + 1, yi + 1) & 0xffff) / 65535;
  return (n00 * (1 - u) + n10 * u) * (1 - v) + (n01 * (1 - u) + n11 * u) * v;
}

type PropKind =
  | 'pillar'
  | 'barrel'
  | 'banner'
  | 'statue'
  | 'bush'
  | 'cave'
  | 'ore'
  | 'mushroom'
  | 'boulder';

function buildPropSprite(kind: PropKind): HTMLCanvasElement {
  const key = `prop:${kind}`;
  const cached = spriteCache.get(key);
  if (cached) return cached;

  const [c, ctx] = makeOffscreen(48, 48);

  if (kind === 'pillar') {
    // Broken fluted marble pillar with emerald moss clumps
    ctx.fillStyle = '#475569';
    ctx.fillRect(14, 34, 20, 8);
    ctx.fillStyle = '#94a3b8';
    ctx.fillRect(16, 16, 16, 20);
    ctx.fillStyle = '#cbd5e1';
    ctx.fillRect(18, 16, 4, 19);
    ctx.fillRect(25, 16, 3, 19);
    ctx.fillStyle = '#e2e8f0';
    ctx.fillRect(16, 14, 16, 4);
    ctx.fillStyle = '#334155';
    ctx.fillRect(26, 18, 5, 16);
    ctx.fillStyle = '#64748b';
    ctx.fillRect(17, 12, 8, 3);
    ctx.fillRect(22, 13, 6, 2);
    ctx.fillStyle = '#16a34a';
    ctx.fillRect(14, 35, 6, 4);
    ctx.fillStyle = '#4ade80';
    ctx.fillRect(15, 35, 4, 2);
  } else if (kind === 'barrel') {
    drawPixelEllipse(ctx, 24, 32, 9, 10, '#92400e');
    ctx.fillStyle = '#b45309';
    ctx.fillRect(19, 24, 4, 15);
    ctx.fillRect(25, 24, 3, 15);
    ctx.fillStyle = '#475569';
    ctx.fillRect(15, 27, 18, 3);
    ctx.fillRect(15, 35, 18, 3);
    drawPixelEllipse(ctx, 24, 23, 8, 3, '#d97706');
  } else if (kind === 'banner') {
    ctx.fillStyle = '#78350f';
    ctx.fillRect(23, 8, 2, 34);
    ctx.fillStyle = '#fbbf24';
    ctx.fillRect(16, 12, 16, 2);
    ctx.fillRect(22, 5, 4, 4);
    ctx.fillStyle = '#1e3a8a';
    ctx.fillRect(17, 14, 14, 17);
    ctx.fillRect(18, 31, 5, 4);
    ctx.fillRect(25, 31, 5, 4);
    ctx.fillStyle = '#fbbf24';
    ctx.fillRect(17, 14, 2, 17);
    ctx.fillRect(29, 14, 2, 17);
    ctx.fillRect(23, 18, 2, 8);
    ctx.fillRect(21, 21, 6, 2);
  } else if (kind === 'statue') {
    drawPixelEllipse(ctx, 24, 39, 13, 5, '#475569');
    drawPixelEllipse(ctx, 24, 37, 11, 4, '#94a3b8');
    drawPixelEllipse(ctx, 24, 24, 7, 9, '#94a3b8');
    drawPixelEllipse(ctx, 24, 14, 6, 5.5, '#cbd5e1');
    ctx.fillStyle = '#334155';
    ctx.fillRect(20, 13, 8, 3);
    ctx.fillStyle = '#e2e8f0';
    ctx.fillRect(32, 12, 3, 22);
  } else if (kind === 'cave') {
    // Dark stone cave entrance mound matching reference image!
    drawPixelEllipse(ctx, 24, 31, 16, 11, '#4b5563');
    drawPixelEllipse(ctx, 22, 27, 13, 8, '#64748b');
    ctx.fillStyle = '#94a3b8';
    ctx.fillRect(14, 21, 12, 3);
    ctx.fillRect(12, 23, 6, 3);
    // Dark stepped cave arch doorway
    ctx.fillStyle = '#090b10';
    ctx.fillRect(17, 30, 14, 11);
    ctx.fillRect(19, 27, 10, 4);
    // Subtle glowing gold/blue crystal pebbles beside mouth
    ctx.fillStyle = '#38bdf8';
    ctx.fillRect(33, 34, 4, 4);
    ctx.fillStyle = '#bae6fd';
    ctx.fillRect(33, 34, 2, 2);
  } else if (kind === 'ore') {
    // Clustered pixel boulders + warm amber ore rock (reference image vibe!)
    drawPixelEllipse(ctx, 18, 33, 9, 8, '#475569');
    drawPixelEllipse(ctx, 17, 30, 6, 5, '#64748b');
    ctx.fillStyle = '#94a3b8';
    ctx.fillRect(13, 26, 5, 2);
    // Sparkling amber/gold ore cluster
    drawPixelEllipse(ctx, 30, 35, 8, 7, '#b45309');
    drawPixelEllipse(ctx, 29, 32, 6, 5, '#f59e0b');
    ctx.fillStyle = '#fef08a';
    ctx.fillRect(26, 29, 4, 3);
    ctx.fillRect(31, 33, 2, 2);
  } else if (kind === 'mushroom') {
    // Iconic vibrant blue pixel mushroom matching reference pond!
    ctx.fillStyle = '#94a3b8';
    ctx.fillRect(20, 29, 8, 11);
    ctx.fillStyle = '#e2e8f0';
    ctx.fillRect(20, 29, 4, 10);
    drawPixelEllipse(ctx, 24, 24, 12, 8, '#0284c7');
    drawPixelEllipse(ctx, 24, 21, 10, 6, '#38bdf8');
    ctx.fillStyle = '#e0f2fe';
    ctx.fillRect(16, 17, 7, 3);
    ctx.fillRect(27, 20, 4, 3);
  } else if (kind === 'boulder') {
    // Smooth stepped grey RPG boulder
    drawPixelEllipse(ctx, 24, 32, 13, 9, '#475569');
    drawPixelEllipse(ctx, 22, 29, 10, 6, '#64748b');
    ctx.fillStyle = '#94a3b8';
    ctx.fillRect(15, 24, 10, 3);
    ctx.fillRect(14, 26, 6, 2);
    ctx.fillStyle = '#22c55e';
    ctx.fillRect(14, 36, 7, 3);
    ctx.fillStyle = '#4ade80';
    ctx.fillRect(15, 36, 4, 2);
  } else {
    // Layered lush emerald bush (zero orphan dots!)
    drawPixelEllipse(ctx, 24, 32, 13, 9, '#14532d');
    drawPixelEllipse(ctx, 19, 29, 8, 6, '#16a34a');
    drawPixelEllipse(ctx, 29, 30, 8, 6, '#15803d');
    drawPixelEllipse(ctx, 23, 25, 7, 5, '#22c55e');
    ctx.fillStyle = '#4ade80';
    ctx.fillRect(17, 22, 6, 3);
    ctx.fillRect(26, 26, 4, 2);
    ctx.fillStyle = '#fef08a';
    ctx.fillRect(14, 30, 3, 3);
    ctx.fillRect(29, 32, 3, 3);
  }

  applyOutline(c, OUTLINE, 1);
  spriteCache.set(key, c);
  return c;
}

// Pre-rendered dense layered pixel forest canopy tile (96x96) matching reference image!
function buildTreeClusterCanvas(variant: 0 | 1 | 2, stageId: StageId): HTMLCanvasElement {
  const key = `tree-cluster:${stageId}:${variant}`;
  const cached = spriteCache.get(key);
  if (cached) return cached;

  const [c, ctx] = makeOffscreen(48, 56);
  const trunk = stageId === 3 ? '#292524' : '#5c3a21';
  const trunkLight = stageId === 3 ? '#44403c' : '#854d0e';

  const cDark =
    stageId === 2 ? '#14532d' : stageId === 3 ? '#2e1065' : stageId === 4 ? '#166534' : '#14532d';
  const cMid =
    stageId === 2 ? '#15803d' : stageId === 3 ? '#4c1d95' : stageId === 4 ? '#16a34a' : '#16a34a';
  const cLight =
    stageId === 2 ? '#22c55e' : stageId === 3 ? '#6d28d9' : stageId === 4 ? '#4ade80' : '#4ade80';
  const cHi =
    stageId === 2 ? '#86efac' : stageId === 3 ? '#a78bfa' : stageId === 4 ? '#fde047' : '#86efac';

  // Wooden trunk anchored at bottom
  ctx.fillStyle = trunk;
  ctx.fillRect(19, 36, 10, 16);
  ctx.fillStyle = trunkLight;
  ctx.fillRect(21, 37, 3, 14);

  // Layered scalloped foliage canopy clumps (consistent stepped curves, zero orphan dots!)
  const ox = variant === 1 ? -2 : variant === 2 ? 2 : 0;
  drawPixelEllipse(ctx, 24 + ox, 31, 18, 12, cDark);
  drawPixelEllipse(ctx, 14, 28, 11, 9, cDark);
  drawPixelEllipse(ctx, 34, 28, 11, 9, cDark);
  drawPixelEllipse(ctx, 24, 20, 15, 11, cDark);

  drawPixelEllipse(ctx, 15, 25, 9, 7, cMid);
  drawPixelEllipse(ctx, 33, 25, 9, 7, cMid);
  drawPixelEllipse(ctx, 24, 18, 13, 9, cMid);
  drawPixelEllipse(ctx, 24 + ox, 28, 14, 8, cMid);

  // Sunlit crown highlights (clean clustered 2-3px caps!)
  drawPixelEllipse(ctx, 21, 13, 8, 4.5, cLight);
  drawPixelEllipse(ctx, 14, 22, 5, 3, cLight);
  drawPixelEllipse(ctx, 31, 21, 5, 3, cLight);
  ctx.fillStyle = cHi;
  ctx.fillRect(16, 10, 7, 2);
  ctx.fillRect(14, 12, 3, 2);
  ctx.fillRect(28, 18, 4, 2);

  if (stageId === 4) {
    // Royal golden crest accent
    ctx.fillStyle = '#fbbf24';
    ctx.fillRect(22, 16, 4, 4);
  }

  applyOutline(c, OUTLINE, 1);
  spriteCache.set(key, c);
  return c;
}

export function drawTiledArena(
  ctx: CanvasRenderingContext2D,
  stage: StageConfig,
  camX: number,
  camY: number,
  width: number,
  height: number
): void {
  const tileSize = 32;
  const startCol = Math.floor(camX / tileSize) - 1;
  const endCol = Math.ceil((camX + width) / tileSize) + 1;
  const startRow = Math.floor(camY / tileSize) - 1;
  const endRow = Math.ceil((camY + height) / tileSize) + 1;

  for (let row = startRow; row <= endRow; row++) {
    for (let col = startCol; col <= endCol; col++) {
      const sx = Math.floor(col * tileSize - camX);
      const sy = Math.floor(row * tileSize - camY);
      const h = hash2d(col, row);
      const v = h % 100;
      const clearingNoise = valueNoise(col * 0.12, row * 0.12);
      const plazaNoise = valueNoise(col * 0.1 + 7.3, row * 0.1 - 4.1);

      if (stage.id === 1) {
        if (plazaNoise > 0.64) {
          // Reference-matched stepped blue-slate cobblestone courtyard clearing!
          const isBorderTop = valueNoise(col * 0.1 + 7.3, (row - 1) * 0.1 - 4.1) <= 0.64;
          const isBorderBot = valueNoise(col * 0.1 + 7.3, (row + 1) * 0.1 - 4.1) <= 0.64;
          const isBorderLeft = valueNoise((col - 1) * 0.1 + 7.3, row * 0.1 - 4.1) <= 0.64;
          const isBorderRight = valueNoise((col + 1) * 0.1 + 7.3, row * 0.1 - 4.1) <= 0.64;

          ctx.fillStyle = '#7393c7';
          ctx.fillRect(sx, sy, tileSize, tileSize);
          // Subtle checkerboard 16x16 slate sheen (clean, no 1px orphan noise!)
          ctx.fillStyle = '#82a1d4';
          if ((col + row) % 2 === 0) {
            ctx.fillRect(sx + 2, sy + 2, 12, 12);
            ctx.fillRect(sx + 18, sy + 18, 12, 12);
          } else {
            ctx.fillRect(sx + 18, sy + 2, 12, 12);
            ctx.fillRect(sx + 2, sy + 18, 12, 12);
          }
          // Sparse crisp 2x2 tile glints
          if (v < 36) {
            ctx.fillStyle = '#b4c9ed';
            ctx.fillRect(sx + 6, sy + 6, 4, 4);
          } else if (v > 72) {
            ctx.fillStyle = '#b4c9ed';
            ctx.fillRect(sx + 20, sy + 20, 4, 4);
          }
          // Thick #11131a stepped pixel border along clearing edge!
          if (isBorderTop) {
            ctx.fillStyle = OUTLINE;
            ctx.fillRect(sx, sy, tileSize, 4);
            ctx.fillStyle = '#4768a3';
            ctx.fillRect(sx, sy + 4, tileSize, 4);
          }
          if (isBorderBot) {
            ctx.fillStyle = '#4768a3';
            ctx.fillRect(sx, sy + tileSize - 8, tileSize, 4);
            ctx.fillStyle = OUTLINE;
            ctx.fillRect(sx, sy + tileSize - 4, tileSize, 4);
          }
          if (isBorderLeft) {
            ctx.fillStyle = OUTLINE;
            ctx.fillRect(sx, sy, 4, tileSize);
            ctx.fillStyle = '#4768a3';
            ctx.fillRect(sx + 4, sy, 4, tileSize);
          }
          if (isBorderRight) {
            ctx.fillStyle = '#4768a3';
            ctx.fillRect(sx + tileSize - 8, sy, 4, tileSize);
            ctx.fillStyle = OUTLINE;
            ctx.fillRect(sx + tileSize - 4, sy, 4, tileSize);
          }
        } else if (clearingNoise > 0.45) {
          // Sunlit vibrant chartreuse-green inner meadow clearing (reference vibe!)
          ctx.fillStyle = '#6fd147';
          ctx.fillRect(sx, sy, tileSize, tileSize);
          if (v < 35) {
            ctx.fillStyle = '#84de58';
            ctx.fillRect(sx + 4, sy + 8, 8, 4);
            ctx.fillRect(sx + 6, sy + 6, 4, 2);
          } else if (v >= 82) {
            // Crisp clustered meadow blades (zero 1px dots!)
            ctx.fillStyle = '#3d9932';
            ctx.fillRect(sx + 10, sy + 18, 4, 6);
            ctx.fillRect(sx + 16, sy + 16, 4, 8);
          }
        } else {
          // Deep lush emerald grass field framing the clearing!
          ctx.fillStyle = clearingNoise < 0.25 ? '#128532' : '#18a03c';
          ctx.fillRect(sx, sy, tileSize, tileSize);
          if (v < 30) {
            ctx.fillStyle = '#22c55e';
            ctx.fillRect(sx + 6, sy + 12, 8, 4);
            ctx.fillRect(sx + 8, sy + 10, 4, 2);
          } else if (v > 75) {
            // Clean 2-tone grass clump
            ctx.fillStyle = '#0e6626';
            ctx.fillRect(sx + 14, sy + 20, 8, 4);
            ctx.fillStyle = '#22c55e';
            ctx.fillRect(sx + 14, sy + 16, 4, 4);
            ctx.fillRect(sx + 18, sy + 14, 4, 6);
          }
        }
      } else if (stage.id === 2) {
        // Stage 2: 속삭이는 버섯 늪지 (Mossy swamp mud & glowing teal pools)
        ctx.fillStyle = plazaNoise > 0.58 ? '#24473a' : '#1b352c';
        ctx.fillRect(sx, sy, tileSize, tileSize);
        if (clearingNoise > 0.68) {
          ctx.fillStyle = '#134e4a';
          ctx.fillRect(sx + 4, sy + 6, 24, 20);
          ctx.fillStyle = '#2dd4bf';
          ctx.fillRect(sx + 8, sy + 10, 8, 4);
        } else if (v < 22) {
          ctx.fillStyle = '#4d7c0f';
          ctx.fillRect(sx + 6, sy + 16, 10, 4);
          ctx.fillStyle = '#a3e635';
          ctx.fillRect(sx + 8, sy + 14, 4, 4);
        } else if (v === 55) {
          ctx.fillStyle = '#a855f7';
          ctx.fillRect(sx + 10, sy + 12, 8, 4);
          ctx.fillStyle = '#d8b4fe';
          ctx.fillRect(sx + 12, sy + 10, 4, 2);
        }
      } else if (stage.id === 3) {
        // Stage 3: 고대 석조 유적 (Ancient stone slabs)
        ctx.fillStyle = plazaNoise > 0.56 ? '#495a73' : '#334155';
        ctx.fillRect(sx, sy, tileSize, tileSize);
        ctx.fillStyle = '#1e293b';
        ctx.fillRect(sx, sy + 14, tileSize, 2);
        ctx.fillRect(sx + 14, sy, 2, 14);
        ctx.fillRect(sx + 6, sy + 16, 2, 16);
        if (v < 20) {
          ctx.fillStyle = '#16a34a';
          ctx.fillRect(sx + 4, sy + 12, 8, 4);
          ctx.fillStyle = '#4ade80';
          ctx.fillRect(sx + 6, sy + 12, 4, 2);
        } else if (v === 44) {
          ctx.fillStyle = '#0284c7';
          ctx.fillRect(sx + 10, sy + 8, 12, 4);
          ctx.fillRect(sx + 14, sy + 6, 4, 16);
        }
      } else if (stage.id === 4) {
        // Stage 4: 작열하는 용암 대장간 (Charred basalt & glowing lava cracks)
        ctx.fillStyle = plazaNoise > 0.56 ? '#3a2623' : '#291b1a';
        ctx.fillRect(sx, sy, tileSize, tileSize);
        ctx.fillStyle = '#1c1211';
        ctx.fillRect(sx, sy + 15, tileSize, 2);
        ctx.fillRect(sx + 15, sy, 2, tileSize);
        if (clearingNoise > 0.72) {
          ctx.fillStyle = '#ea580c';
          ctx.fillRect(sx + 6, sy + 10, 18, 6);
          ctx.fillStyle = '#facc15';
          ctx.fillRect(sx + 10, sy + 12, 10, 2);
        } else if (v < 14) {
          ctx.fillStyle = '#c2410c';
          ctx.fillRect(sx + 8, sy + 14, 12, 2);
        }
      } else if (stage.id === 5) {
        // Stage 5: 저주받은 묘지 (Cursed graveyard)
        ctx.fillStyle = plazaNoise > 0.54 ? '#3f2e57' : '#2b1e3d';
        ctx.fillRect(sx, sy, tileSize, tileSize);
        ctx.fillStyle = '#1b1226';
        ctx.fillRect(sx, sy + 14, tileSize, 2);
        ctx.fillRect(sx + 14, sy, 2, 14);
        if (v < 14) {
          ctx.fillStyle = '#cbd5e1';
          ctx.fillRect(sx + 8, sy + 18, 10, 4);
          ctx.fillRect(sx + 6, sy + 16, 4, 8);
        } else if (v === 77) {
          ctx.fillStyle = '#a855f7';
          ctx.fillRect(sx + 12, sy + 12, 6, 6);
        }
      } else if (stage.id === 6) {
        // Stage 6: 얼어붙은 서리 협곡 (Glacial snow & crystalline ice)
        ctx.fillStyle = plazaNoise > 0.58 ? '#bae6fd' : '#e0f2fe';
        ctx.fillRect(sx, sy, tileSize, tileSize);
        if (clearingNoise > 0.68) {
          ctx.fillStyle = '#38bdf8';
          ctx.fillRect(sx + 2, sy + 2, tileSize - 4, tileSize - 4);
          ctx.fillStyle = '#7dd3fc';
          ctx.fillRect(sx + 6, sy + 6, 12, 4);
        } else if (v < 24) {
          ctx.fillStyle = '#7dd3fc';
          ctx.fillRect(sx + 8, sy + 14, 10, 4);
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(sx + 10, sy + 12, 4, 2);
        }
      } else if (stage.id === 7) {
        // Stage 7: 황금 왕성 최상층 (Golden royal hall)
        ctx.fillStyle = plazaNoise > 0.54 ? '#785322' : '#573c18';
        ctx.fillRect(sx, sy, tileSize, tileSize);
        ctx.fillStyle = '#fbbf24';
        ctx.globalAlpha = 0.16;
        ctx.fillRect(sx + 2, sy + 2, tileSize - 4, 2);
        ctx.fillRect(sx + 2, sy + 2, 2, tileSize - 4);
        ctx.globalAlpha = 1;
        if (col % 8 === 0) {
          ctx.fillStyle = '#991b1b';
          ctx.fillRect(sx + 2, sy, tileSize - 4, tileSize);
          ctx.fillStyle = '#fbbf24';
          ctx.fillRect(sx + 2, sy, 4, tileSize);
          ctx.fillRect(sx + tileSize - 6, sy, 4, tileSize);
        }
      } else if (stage.id === 8) {
        // Stage 8: 심연의 차원 균열 (Void obsidian & crimson rift veins)
        ctx.fillStyle = plazaNoise > 0.56 ? '#1f1636' : '#120b24';
        ctx.fillRect(sx, sy, tileSize, tileSize);
        ctx.fillStyle = '#090612';
        ctx.fillRect(sx, sy + 15, tileSize, 2);
        ctx.fillRect(sx + 15, sy, 2, tileSize);
        if (clearingNoise > 0.72) {
          ctx.fillStyle = '#581c87';
          ctx.fillRect(sx + 6, sy + 8, 20, 14);
          ctx.fillStyle = '#f43f5e';
          ctx.fillRect(sx + 10, sy + 13, 12, 3);
        } else if (v < 16) {
          ctx.fillStyle = '#a855f7';
          ctx.fillRect(sx + 12, sy + 10, 6, 4);
        } else if (v === 88) {
          ctx.fillStyle = '#f43f5e';
          ctx.fillRect(sx + 8, sy + 18, 8, 2);
        }
      } else if (stage.id === 9) {
        // Stage 9: 태엽 기계탑 (Brass plating & steam grates)
        ctx.fillStyle = plazaNoise > 0.52 ? '#3d3020' : '#2e2418';
        ctx.fillRect(sx, sy, tileSize, tileSize);
        ctx.fillStyle = '#1b140d';
        ctx.fillRect(sx, sy + 15, tileSize, 2);
        ctx.fillRect(sx + 15, sy, 2, tileSize);
        if (v < 18) {
          ctx.fillStyle = '#b45309';
          ctx.fillRect(sx + 4, sy + 4, 4, 4);
          ctx.fillRect(sx + 24, sy + 24, 4, 4);
        } else if (clearingNoise > 0.74) {
          ctx.fillStyle = '#d97706';
          ctx.fillRect(sx + 10, sy + 10, 12, 12);
          ctx.fillStyle = '#1b140d';
          ctx.fillRect(sx + 13, sy + 13, 6, 6);
        }
      } else if (stage.id === 10) {
        // Stage 10: 심해의 가라앉은 신전 (Teal coral ruins & bubble glints)
        ctx.fillStyle = plazaNoise > 0.55 ? '#155e59' : '#0f4440';
        ctx.fillRect(sx, sy, tileSize, tileSize);
        ctx.fillStyle = '#082624';
        ctx.fillRect(sx, sy + 15, tileSize, 2);
        ctx.fillRect(sx + 15, sy, 2, tileSize);
        if (v < 15) {
          ctx.fillStyle = '#5eead4';
          ctx.fillRect(sx + 10, sy + 8, 4, 4);
        } else if (v === 44) {
          ctx.fillStyle = '#2dd4bf';
          ctx.fillRect(sx + 18, sy + 18, 6, 4);
        }
      } else if (stage.id === 11) {
        // Stage 11: 혈월의 마왕성 외곽 (Crimson moonlit stone & blood veins)
        ctx.fillStyle = plazaNoise > 0.54 ? '#3f1726' : '#2c0f1b';
        ctx.fillRect(sx, sy, tileSize, tileSize);
        ctx.fillStyle = '#19080f';
        ctx.fillRect(sx, sy + 15, tileSize, 2);
        ctx.fillRect(sx + 15, sy, 2, tileSize);
        if (clearingNoise > 0.74) {
          ctx.fillStyle = '#9f1239';
          ctx.fillRect(sx + 8, sy + 12, 16, 4);
        } else if (v < 12) {
          ctx.fillStyle = '#fb7185';
          ctx.fillRect(sx + 12, sy + 12, 4, 4);
        }
      } else {
        // Stage 12 FINAL: 창세의 별빛 성소 (Iridescent nebula marble & golden stars)
        ctx.fillStyle = plazaNoise > 0.55 ? '#26215c' : '#191642';
        ctx.fillRect(sx, sy, tileSize, tileSize);
        ctx.fillStyle = '#0c0a24';
        ctx.fillRect(sx, sy + 15, tileSize, 2);
        ctx.fillRect(sx + 15, sy, 2, tileSize);
        if (v < 14) {
          ctx.fillStyle = '#fef08a';
          ctx.fillRect(sx + 12, sy + 10, 4, 4);
        } else if (v === 72) {
          ctx.fillStyle = '#f0abfc';
          ctx.fillRect(sx + 8, sy + 18, 6, 4);
        } else if (clearingNoise > 0.78) {
          ctx.fillStyle = '#fde047';
          ctx.fillRect(sx + 14, sy + 6, 4, 20);
          ctx.fillRect(sx + 6, sy + 14, 20, 4);
        }
      }
    }
  }

  // Scatter clean, non-blocking pixel props deterministically on spacious 288px cells
  const cell = 288;
  const scx = Math.floor(camX / cell) - 1;
  const ecx = Math.ceil((camX + width) / cell) + 1;
  const scy = Math.floor(camY / cell) - 1;
  const ecy = Math.ceil((camY + height) / cell) + 1;
  const stageProps: PropKind[] =
    stage.id === 1
      ? ['bush', 'cave', 'ore', 'mushroom', 'boulder', 'banner']
      : stage.id === 2
        ? ['mushroom', 'bush', 'boulder', 'cave']
        : stage.id === 3
          ? ['pillar', 'boulder', 'ore', 'statue', 'bush']
          : stage.id === 4
            ? ['boulder', 'ore', 'pillar', 'cave']
            : stage.id === 5
              ? ['pillar', 'cave', 'boulder', 'statue']
              : stage.id === 6
                ? ['boulder', 'pillar', 'statue', 'ore']
                : stage.id === 7
                  ? ['pillar', 'banner', 'statue', 'ore']
                  : ['pillar', 'statue', 'cave', 'boulder'];

  for (let cy = scy; cy <= ecy; cy++) {
    for (let cx = scx; cx <= ecx; cx++) {
      const h = hash2d(cx + 91, cy - 47);
      if (h % 3 !== 0) continue;
      const px = cx * cell + 72 + (h % 140) - camX;
      const py = cy * cell + 72 + ((h >> 8) % 140) - camY;
      const kind = stageProps[h % stageProps.length];
      const sprite = buildPropSprite(kind);
      ctx.drawImage(sprite, Math.round(px - 24), Math.round(py - 40), 48, 48);
    }
  }
}

export function drawWorldBorder(
  ctx: CanvasRenderingContext2D,
  worldHalf: number,
  stageId: StageId = 1,
  camX?: number,
  camY?: number,
  cw?: number,
  ch?: number
): void {
  const s = worldHalf;
  const hasView = camX !== undefined && camY !== undefined && cw !== undefined && ch !== undefined;
  const vxMin = hasView ? camX - 120 : -s - 120;
  const vxMax = hasView ? camX + cw + 120 : s + 120;
  const vyMin = hasView ? camY - 120 : -s - 120;
  const vyMax = hasView ? camY + ch + 120 : s + 120;
  ctx.save();

  // Outer lush dark forest floor backdrop (NO empty void!)
  ctx.fillStyle =
    stageId === 2
      ? '#15292d'
      : stageId === 3
        ? '#1e293b'
        : stageId === 4
          ? '#1f0d0d'
          : stageId === 5
            ? '#1a1126'
            : stageId === 6
              ? '#0c2740'
              : stageId === 7
                ? '#2b1b0e'
                : stageId === 8
                  ? '#090612'
                  : stageId === 9
                    ? '#1b140d'
                    : stageId === 10
                      ? '#082624'
                      : stageId === 11
                        ? '#19080f'
                        : stageId === 12
                          ? '#0c0a24'
                          : '#0d3d1c';
  ctx.fillRect(-s - 520, -s - 520, s * 2 + 1040, 520);
  ctx.fillRect(-s - 520, s, s * 2 + 1040, 520);
  ctx.fillRect(-s - 520, -s, 520, s * 2);
  ctx.fillRect(s, -s, 520, s * 2);

  // Clean thick pixel perimeter trim separating arena from canopy wall
  ctx.strokeStyle = OUTLINE;
  ctx.lineWidth = 8;
  ctx.strokeRect(-s, -s, s * 2, s * 2);
  ctx.strokeStyle =
    stageId === 2
      ? '#4ade80'
      : stageId === 3
        ? '#64748b'
        : stageId === 4
          ? '#fb923c'
          : stageId === 5
            ? '#7c3aed'
            : stageId === 6
              ? '#67e8f9'
              : stageId === 7
                ? '#fbbf24'
                : stageId === 8
                  ? '#f43f5e'
                  : stageId === 9
                    ? '#f59e0b'
                    : stageId === 10
                      ? '#2dd4bf'
                      : stageId === 11
                        ? '#e11d48'
                        : stageId === 12
                          ? '#fde047'
                          : '#14532d';
  ctx.lineWidth = 4;
  ctx.strokeRect(-s - 4, -s - 4, s * 2 + 8, s * 2 + 8);

  // Dense, layered 16-bit pixel forest trees along ALL 4 edges (viewport-culled for 4500x4500!)
  const t0 = buildTreeClusterCanvas(0, stageId);
  const t1 = buildTreeClusterCanvas(1, stageId);
  const t2 = buildTreeClusterCanvas(2, stageId);
  const trees = [t0, t1, t2];
  const step = 40;
  const tw = 64;
  const th = 74;

  // Two staggered rows along top & bottom edges
  const startX = Math.max(-s - 80, Math.floor(vxMin / step) * step - step);
  const endX = Math.min(s + 80, Math.ceil(vxMax / step) * step + step);
  const drawTop = vyMin <= -s + 40;
  const drawBot = vyMax >= s - 40;
  if (drawTop || drawBot) {
    for (let row = 1; row >= 0; row--) {
      const yTop = -s - 58 - row * 42;
      const yBot = s - 8 + row * 42;
      const ox = row === 1 ? 18 : 0;
      for (let x = startX; x <= endX; x += step) {
        const idx = Math.abs(Math.floor(x / step) + row) % 3;
        if (drawTop) ctx.drawImage(trees[idx], Math.round(x + ox), Math.round(yTop), tw, th);
        if (drawBot) ctx.drawImage(trees[(idx + 1) % 3], Math.round(x + ox), Math.round(yBot), tw, th);
      }
    }
  }

  // Two staggered columns along left & right edges
  const startY = Math.max(-s - 60, Math.floor(vyMin / 38) * 38 - 38);
  const endY = Math.min(s + 40, Math.ceil(vyMax / 38) * 38 + 38);
  const drawLeft = vxMin <= -s + 40;
  const drawRight = vxMax >= s - 40;
  if (drawLeft || drawRight) {
    for (let col = 1; col >= 0; col--) {
      const xLeft = -s - 60 - col * 40;
      const xRight = s - 4 + col * 40;
      for (let y = startY; y <= endY; y += 38) {
        const idx = Math.abs(Math.floor(y / 38) + col) % 3;
        if (drawLeft) ctx.drawImage(trees[idx], Math.round(xLeft), Math.round(y), tw, th);
        if (drawRight) ctx.drawImage(trees[(idx + 2) % 3], Math.round(xRight), Math.round(y), tw, th);
      }
    }
  }

  ctx.restore();
}

/**
 * Live 16-bit pixel Title Screen meadow backdrop matching the attached reference image!
 */
export function drawTitleMeadowScene(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  time: number
): void {
  ctx.imageSmoothingEnabled = false;

  // 1. Deep lush emerald grass base
  ctx.fillStyle = '#159938';
  ctx.fillRect(0, 0, width, height);

  // Subtle macro horizontal grass bands (retro SNES feel)
  ctx.fillStyle = '#128532';
  for (let y = 0; y < height; y += 64) {
    ctx.fillRect(0, y, width, 24);
  }

  // 2. Centered sunlit chartreuse clearing
  const cw = Math.min(width * 0.78, 920);
  const ch = Math.min(height * 0.62, 460);
  const cx = Math.round((width - cw) / 2);
  const cy = Math.round(height * 0.24);
  ctx.fillStyle = '#6ad145';
  ctx.fillRect(cx + 24, cy, cw - 48, ch);
  ctx.fillRect(cx, cy + 24, cw, ch - 48);

  // 3. Stepped blue-slate courtyard pool in center (matching reference!)
  const pw = Math.round(cw * 0.66);
  const ph = Math.round(ch * 0.68);
  const px = Math.round((width - pw) / 2);
  const py = Math.round(cy + (ch - ph) * 0.56);
  // Thick #11131a stepped outline
  ctx.fillStyle = OUTLINE;
  ctx.fillRect(px + 20, py - 6, pw - 40, ph + 12);
  ctx.fillRect(px + 6, py + 6, pw - 12, ph - 12);
  ctx.fillRect(px - 6, py + 20, pw + 12, ph - 40);
  // Inner blue-slate shoreline bevel
  ctx.fillStyle = '#4768a3';
  ctx.fillRect(px + 20, py, pw - 40, ph);
  ctx.fillRect(px + 8, py + 8, pw - 16, ph - 16);
  ctx.fillRect(px, py + 20, pw, ph - 40);
  // Bright slate-blue interior
  ctx.fillStyle = '#7393c7';
  ctx.fillRect(px + 24, py + 8, pw - 48, ph - 16);
  ctx.fillRect(px + 12, py + 16, pw - 24, ph - 32);
  // Clean repeating 6x6 glints (zero 1px orphan noise!)
  ctx.fillStyle = '#b8cef2';
  for (let gx = px + 36; gx < px + pw - 36; gx += 48) {
    for (let gy = py + 28; gy < py + ph - 28; gy += 44) {
      const off = ((gx + gy) % 96 === 0) ? 16 : 0;
      ctx.fillRect(gx + off, gy, 6, 6);
    }
  }

  // 4. Dense layered pixel forest trees across the top & side borders
  const trees = [
    buildTreeClusterCanvas(0, 1),
    buildTreeClusterCanvas(1, 1),
    buildTreeClusterCanvas(2, 1),
  ];
  const step = 48;
  for (let row = 0; row < 2; row++) {
    for (let x = -16; x < width + 48; x += step) {
      const idx = Math.abs(Math.floor(x / step) + row) % 3;
      ctx.drawImage(trees[idx], Math.round(x + row * 16), -12 + row * 42, 76, 86);
    }
  }
  for (let y = 74; y < height; y += 52) {
    const idx = Math.abs(Math.floor(y / 52)) % 3;
    ctx.drawImage(trees[idx], -22, y, 76, 86);
    ctx.drawImage(trees[(idx + 1) % 3], width - 54, y, 76, 86);
  }

  // 5. Crisp pixel props flanking the clearing (cave, ore, mushroom, bushes)
  ctx.drawImage(buildPropSprite('cave'), cx + 12, cy + ch * 0.44, 72, 72);
  ctx.drawImage(buildPropSprite('ore'), cx + 28, cy + ch * 0.14, 68, 68);
  ctx.drawImage(buildPropSprite('mushroom'), px + pw * 0.45, py + ph - 44, 62, 62);
  ctx.drawImage(buildPropSprite('bush'), cx + cw - 92, cy + ch * 0.64, 64, 64);
  ctx.drawImage(buildPropSprite('boulder'), cx + cw - 82, cy + ch * 0.12, 62, 62);

  // 6. Living bouncing faceless slimes (Jelly Crown + Goblin + Golem companions!)
  drawPixelSlime(ctx, {
    x: width * 0.5,
    y: py + ph * 0.46,
    slimeId: 'jelly',
    evoStage: 3,
    scale: 3.1,
    time,
    facingX: 1,
    isMoving: true,
  });
  drawPixelSlime(ctx, {
    x: px + pw * 0.22,
    y: py + ph * 0.56,
    slimeId: 'goblin',
    evoStage: 2,
    scale: 2.0,
    time: time + 0.35,
    facingX: 1,
    isMoving: true,
  });
  drawPixelSlime(ctx, {
    x: px + pw * 0.78,
    y: py + ph * 0.56,
    slimeId: 'golem',
    evoStage: 2,
    scale: 2.0,
    time: time + 0.7,
    facingX: -1,
    isMoving: true,
  });
}

export function drawBossAltar(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  time: number,
  summoned: boolean,
  charge: number
): void {
  ctx.save();
  ctx.translate(Math.round(x), Math.round(y));

  // Outer glowing rune circle (radius ~78px)
  const pulse = 0.55 + Math.sin(time * 4) * 0.25;
  ctx.save();
  ctx.globalAlpha = summoned ? 0.2 : 0.22 + charge * 0.35;
  ctx.fillStyle = summoned ? '#475569' : '#ef4444';
  ctx.beginPath();
  ctx.arc(0, 0, 78, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  ctx.strokeStyle = summoned ? '#64748b' : '#fbbf24';
  ctx.lineWidth = 4;
  ctx.globalAlpha = summoned ? 0.4 : pulse;
  ctx.beginPath();
  ctx.arc(0, 0, 78, 0, Math.PI * 2);
  ctx.stroke();

  if (!summoned) {
    // Rotating crimson rune ring
    ctx.strokeStyle = '#ef4444';
    ctx.lineWidth = 3;
    ctx.setLineDash([12, 10]);
    ctx.beginPath();
    ctx.arc(0, 0, 62, time * 1.2, time * 1.2 + Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
    // Progress charge arc when player stands on altar
    if (charge > 0) {
      ctx.globalAlpha = 1;
      ctx.strokeStyle = '#fde047';
      ctx.lineWidth = 7;
      ctx.beginPath();
      ctx.arc(0, 0, 78, -Math.PI / 2, -Math.PI / 2 + charge * Math.PI * 2);
      ctx.stroke();
    }
  }

  ctx.globalAlpha = 1;
  // Stone dais pedestal
  ctx.fillStyle = OUTLINE;
  ctx.fillRect(-38, -22, 76, 48);
  ctx.fillStyle = '#475569';
  ctx.fillRect(-34, -18, 68, 40);
  ctx.fillStyle = '#64748b';
  ctx.fillRect(-30, -14, 60, 14);
  // Gold altar trim
  ctx.fillStyle = summoned ? '#475569' : '#d97706';
  ctx.fillRect(-34, -18, 68, 4);
  ctx.fillRect(-34, 18, 68, 4);

  // Ancient Skull statue centerpiece!
  const bob = summoned ? 0 : Math.sin(time * 3.5) * 3;
  ctx.fillStyle = OUTLINE;
  ctx.fillRect(-16, -42 + bob, 32, 26);
  ctx.fillStyle = summoned ? '#64748b' : '#e2e8f0';
  ctx.fillRect(-13, -39 + bob, 26, 18);
  ctx.fillRect(-8, -21 + bob, 16, 4);
  // Gold horns
  ctx.fillStyle = summoned ? '#475569' : '#fbbf24';
  ctx.fillRect(-20, -48 + bob, 6, 10);
  ctx.fillRect(14, -48 + bob, 6, 10);
  // Eye sockets
  ctx.fillStyle = OUTLINE;
  ctx.fillRect(-9, -32 + bob, 6, 6);
  ctx.fillRect(3, -32 + bob, 6, 6);
  if (!summoned) {
    ctx.fillStyle = '#ef4444';
    ctx.fillRect(-7, -30 + bob, 3, 3);
    ctx.fillRect(5, -30 + bob, 3, 3);
    drawPixelSparkle(ctx, -20, -50 + bob, 4, '#fbbf24');
    drawPixelSparkle(ctx, 20, -50 + bob, 4, '#ef4444');
  }

  // Korean altar label
  ctx.textAlign = 'center';
  ctx.font = 'bold 14px DungGeunMo, monospace';
  ctx.fillStyle = OUTLINE;
  ctx.fillText(summoned ? '보스 소환 완료' : '💀 보스 소환 제단', 1, 52);
  ctx.fillStyle = summoned ? '#94a3b8' : '#fde047';
  ctx.fillText(summoned ? '보스 소환 완료' : '💀 보스 소환 제단', 0, 51);
  if (!summoned) {
    ctx.font = '12px DungGeunMo, monospace';
    ctx.fillStyle = OUTLINE;
    ctx.fillText(charge > 0 ? '제단 각성 중...' : '원 안으로 들어가 소환', 1, 68);
    ctx.fillStyle = '#fca5a5';
    ctx.fillText(charge > 0 ? '제단 각성 중...' : '원 안으로 들어가 소환', 0, 67);
  }
  ctx.restore();
}

export function drawTreasureChest(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  opened: boolean,
  time: number,
  id: number
): void {
  ctx.save();
  ctx.translate(Math.round(x), Math.round(y));

  // Shadow
  ctx.fillStyle = 'rgba(10, 12, 20, 0.45)';
  ctx.fillRect(-19, 10, 38, 7);

  if (!opened) {
    // Golden aura halo
    ctx.save();
    ctx.globalAlpha = 0.22 + Math.sin(time * 5 + id) * 0.1;
    ctx.fillStyle = '#fbbf24';
    ctx.beginPath();
    ctx.arc(0, 0, 26, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  const bounce = opened ? 0 : Math.sin(time * 4 + id) * 1.5;
  // Chest outer dark border
  ctx.fillStyle = OUTLINE;
  ctx.fillRect(-18, -14 + bounce, 36, 26);
  // Rich wood body
  ctx.fillStyle = opened ? '#451a03' : '#92400e';
  ctx.fillRect(-15, -4 + bounce, 30, 13);
  if (opened) {
    // Open lid tilted up + dark empty interior
    ctx.fillStyle = '#1c1917';
    ctx.fillRect(-14, -3, 28, 7);
    ctx.fillStyle = OUTLINE;
    ctx.fillRect(-18, -22, 36, 10);
    ctx.fillStyle = '#78350f';
    ctx.fillRect(-15, -20, 30, 6);
    ctx.fillStyle = '#d97706';
    ctx.fillRect(-15, -14, 30, 2);
  } else {
    // Closed curved gold-trimmed lid
    ctx.fillStyle = '#b45309';
    ctx.fillRect(-15, -11 + bounce, 30, 8);
    ctx.fillStyle = '#d97706';
    ctx.fillRect(-15, -11 + bounce, 30, 2);
    // Gold straps & rim
    ctx.fillStyle = '#fbbf24';
    ctx.fillRect(-15, -4 + bounce, 30, 2);
    ctx.fillRect(-13, -11 + bounce, 3, 20);
    ctx.fillRect(10, -11 + bounce, 3, 20);
    // Center golden lock clasp
    ctx.fillStyle = OUTLINE;
    ctx.fillRect(-4, -6 + bounce, 8, 9);
    ctx.fillStyle = '#fef08a';
    ctx.fillRect(-2.5, -4.5 + bounce, 5, 6);
    ctx.fillStyle = OUTLINE;
    ctx.fillRect(-1, -2.5 + bounce, 2, 2.5);
    if (Math.sin(time * 6 + id * 1.7) > 0.3) {
      drawPixelSparkle(ctx, -14, -14 + bounce, 4, '#fde047', '#ffffff');
    }
    if (Math.cos(time * 5 + id * 2.3) > 0.4) {
      drawPixelSparkle(ctx, 15, -8 + bounce, 3, '#fbbf24', '#ffffff');
    }
  }

  ctx.restore();
}

export function drawSlimePreviewToCanvas(
  canvas: HTMLCanvasElement,
  slimeId: SlimeId,
  evoStage: 1 | 2 | 3,
  time: number
): void {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  ctx.imageSmoothingEnabled = false;
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  drawPixelSlime(ctx, {
    x: canvas.width / 2,
    y: canvas.height * 0.66,
    slimeId,
    evoStage,
    scale: canvas.width / 52,
    time,
    facingX: 1,
    diceValue: (Math.floor(time) % 6) + 1,
    rockArmor: evoStage >= 2 ? 3 : 1,
    mirrorWards: evoStage >= 2 ? 2 : 1,
  });
}

export function drawPixelMagnet(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  time: number,
  id: number
): void {
  const bob = Math.sin(time * 4.2 + id * 1.9) * 4;
  const px = Math.round(x);
  const py = Math.round(y + bob);

  ctx.save();
  // Ground drop shadow (stays anchored)
  ctx.fillStyle = 'rgba(10, 12, 20, 0.42)';
  ctx.fillRect(px - 12, Math.round(y + 13), 24, 6);

  // Pulsing golden/cyan magnetic aura ring
  const pulse = 0.28 + Math.sin(time * 5.5 + id) * 0.1;
  ctx.save();
  ctx.globalAlpha = pulse;
  ctx.fillStyle = '#fbbf24';
  ctx.beginPath();
  ctx.arc(px, py, 22 + Math.sin(time * 4 + id) * 2, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  ctx.strokeStyle = '#fde047';
  ctx.lineWidth = 2;
  ctx.globalAlpha = 0.65;
  ctx.beginPath();
  ctx.arc(px, py, 19 + Math.sin(time * 6 + id) * 3, 0, Math.PI * 2);
  ctx.stroke();
  ctx.globalAlpha = 1;

  // Crisp 32x32 pixel U-shaped Golden/Crimson Magnet (2px units around center)
  ctx.translate(px, py);
  // Outer thick #14161f outline
  ctx.fillStyle = OUTLINE;
  ctx.fillRect(-14, -14, 11, 22);
  ctx.fillRect(3, -14, 11, 22);
  ctx.fillRect(-12, 2, 24, 12);
  ctx.fillRect(-10, 8, 20, 6);

  // Crimson body arms & rounded U base
  ctx.fillStyle = '#b91c1c';
  ctx.fillRect(-12, -6, 7, 14);
  ctx.fillRect(5, -6, 7, 14);
  ctx.fillRect(-10, 4, 20, 8);
  ctx.fillStyle = '#ef4444';
  ctx.fillRect(-11, -6, 5, 13);
  ctx.fillRect(6, -6, 5, 13);
  ctx.fillRect(-9, 5, 18, 5);
  // Inner highlight stripe
  ctx.fillStyle = '#fca5a5';
  ctx.fillRect(-10, -5, 2, 10);
  ctx.fillRect(7, -5, 2, 10);

  // Golden magnetic tips (top poles)
  ctx.fillStyle = '#d97706';
  ctx.fillRect(-12, -12, 7, 6);
  ctx.fillRect(5, -12, 7, 6);
  ctx.fillStyle = '#fbbf24';
  ctx.fillRect(-12, -12, 7, 4);
  ctx.fillRect(5, -12, 7, 4);
  ctx.fillStyle = '#fef08a';
  ctx.fillRect(-11, -12, 3, 2);
  ctx.fillRect(6, -12, 3, 2);

  // Subtle magnetic arc lines above poles
  if (Math.sin(time * 9 + id) > 0) {
    drawPixelSparkle(ctx, -14, -15, 4, '#fde047', '#ffffff');
    drawPixelSparkle(ctx, 14, -11, 3, '#fbbf24', '#ffffff');
  } else {
    drawPixelSparkle(ctx, 13, -15, 4, '#fde047', '#ffffff');
    drawPixelSparkle(ctx, -15, -9, 3, '#38bdf8', '#ffffff');
  }

  ctx.restore();
}
