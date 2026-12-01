// Interactive LA Pink Sunset ASCII Renderer
// Synthesizes dynamic magic-hour sky gradient, Santa Monica Pier & Pacific Wheel,
// wave-distorted ocean mirror reflection + solar glitter cone, interactive ripples,
// leaping dolphin, swaying feathered California palms, pendulum rope swing, and sunbeams.

export interface SunsetStats {
  phaseLabel: string;
  sparklesCount: number;
  ripplesCount: number;
  swingDeg: number;
  timeSec: number;
  fps: number;
}

interface Ripple {
  u: number;
  v: number;
  bornSec: number;
  maxRadius: number;
  lifeSec: number;
  strength: number;
}

interface SkyStar {
  u: number;
  v: number;
  glyph: number;
  alpha: number;
  phase: number;
}

interface Mote {
  u: number;
  v: number;
  vu: number;
  vv: number;
  phase: number;
  speed: number;
  glyph: number;
  warm: boolean;
}

interface Gull {
  u0: number;
  v0: number;
  speed: number;
  phase: number;
}

interface PalmFrond {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  droop: number;
  lenBias: number;
  phase: number;
  isTopLeft?: boolean;
  isSecondary?: boolean;
}

const TAU = Math.PI * 2;
const HORIZON = 0.53;
const CHARS = " .·:-=+*ox%#@✦★◈/|\\~_";
const AT = new Map<string, number>(CHARS.split("").map((c, i) => [c, i]));
const gIdx = (c: string): number => AT.get(c) ?? 1;

const SKY_GLYPHS = "·::-=+*#".split("").map(gIdx);
const WATER_GLYPHS = "·:~-=+*✦".split("").map(gIdx);
const SHORE_GLYPHS = "·:.-~=+*".split("").map(gIdx);

function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function smooth(t: number): number {
  const c = clamp(t, 0, 1);
  return c * c * (3 - 2 * c);
}

function hash2(x: number, y: number): number {
  const h = Math.sin(x * 127.1 + y * 311.7) * 43758.5453123;
  return h - Math.floor(h);
}

function valueNoise(x: number, y: number): number {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = x - ix;
  const fy = y - iy;
  const ux = fx * fx * (3 - 2 * fx);
  const uy = fy * fy * (3 - 2 * fy);
  const a = hash2(ix, iy);
  const b = hash2(ix + 1, iy);
  const c = hash2(ix, iy + 1);
  const d = hash2(ix + 1, iy + 1);
  return lerp(lerp(a, b, ux), lerp(c, d, ux), uy);
}

function fbm(x: number, y: number): number {
  const n1 = valueNoise(x, y);
  const n2 = valueNoise(x * 2.04 + 13.7, y * 2.02 + 7.1);
  return n1 * 0.65 + n2 * 0.35;
}

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function shoreYAt(u: number): number {
  return 0.818 - 0.056 * smooth((u - 0.34) / 0.58) - 0.011 * Math.sin(u * 5.0);
}

function mountainHeightAt(u: number): number {
  if (u > 0.36) return 0;
  const env = 1 - smooth((u - 0.08) / 0.27);
  const ridge =
    0.026 * Math.sin(u * 14.0 + 0.4) +
    0.012 * Math.cos(u * 31.0) +
    0.008 * Math.sin(u * 54.0 + 1.0);
  return Math.max(0, (0.032 + ridge) * env);
}

type Rgb = [number, number, number];

function mixRgb(a: Rgb, b: Rgb, t: number): Rgb {
  const c = clamp(t, 0, 1);
  return [lerp(a[0], b[0], c), lerp(a[1], b[1], c), lerp(a[2], b[2], c)];
}

function sampleSkyRamp(ny: number, mh: number): Rgb {
  const s0a: Rgb = [48, 22, 84];
  const s0b: Rgb = [36, 16, 72];

  const s1a: Rgb = [132, 44, 128];
  const s1b: Rgb = [108, 36, 124];

  const s2a: Rgb = [226, 86, 152];
  const s2b: Rgb = [208, 66, 154];

  const s3a: Rgb = [255, 134, 168];
  const s3b: Rgb = [252, 108, 174];

  const s4a: Rgb = [255, 198, 156];
  const s4b: Rgb = [255, 162, 184];

  const c0 = mixRgb(s0a, s0b, mh);
  const c1 = mixRgb(s1a, s1b, mh);
  const c2 = mixRgb(s2a, s2b, mh);
  const c3 = mixRgb(s3a, s3b, mh);
  const c4 = mixRgb(s4a, s4b, mh);

  const y = clamp(ny, 0, 1);
  if (y < 0.24) return mixRgb(c0, c1, y / 0.24);
  if (y < 0.54) return mixRgb(c1, c2, (y - 0.24) / 0.3);
  if (y < 0.8) return mixRgb(c2, c3, (y - 0.54) / 0.26);
  return mixRgb(c3, c4, (y - 0.8) / 0.2);
}

function qBez(
  p0x: number,
  p0y: number,
  p1x: number,
  p1y: number,
  p2x: number,
  p2y: number,
  t: number,
): [number, number] {
  const m = 1 - t;
  return [
    m * m * p0x + 2 * m * t * p1x + t * t * p2x,
    m * m * p0y + 2 * m * t * p1y + t * t * p2y,
  ];
}

export class LaSunsetRenderer {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;

  private rawCanvas: HTMLCanvasElement;
  private rawCtx: CanvasRenderingContext2D;
  private bloomA: HTMLCanvasElement;
  private bloomACtx: CanvasRenderingContext2D;
  private bloomB: HTMLCanvasElement;
  private bloomBCtx: CanvasRenderingContext2D;

  private W = 0;
  private H = 0;
  private cols = 92;
  private rows = 80;
  private cw = 8;
  private ch = 12;
  private ox = 0;
  private oy = 0;
  private aspect = 0.85;

  private rBuf = new Uint8Array(0);
  private gBuf = new Uint8Array(0);
  private bBuf = new Uint8Array(0);
  private washBuf = new Uint8Array(0);
  private glowBuf = new Float32Array(0);
  private grBuf = new Uint8Array(0);
  private ggBuf = new Uint8Array(0);
  private gbBuf = new Uint8Array(0);
  private glyphBuf = new Int16Array(0);
  private depthBuf = new Float32Array(0);

  private img!: ImageData;
  private buf = new Uint32Array(0);
  private masks: Uint8Array[] = [];
  private maskKey = "";

  private stars: SkyStar[] = [];
  private motes: Mote[] = [];
  private gulls: Gull[] = [];
  private fronds: PalmFrond[] = [];
  private ripples: Ripple[] = [];

  private startTime = 0;
  private lastFrameTime = 0;
  private fpsTimer = 0;
  private frameCount = 0;
  private fps = 60;

  private targetProgress = 0;
  private buildProgress = 0;

  private userPanX = 0;
  private userPanY = 0;
  private velPanX = 0;
  private velPanY = 0;
  private userZoom = 1;
  private dragging = false;
  private lastInteract = -100;

  private breezeImpulse = 0;
  private totalRipples = 0;
  private lastSparklesCount = 0;
  private lastSwingDeg = 0;
  private lastDolphinExitStamp = -10;
  private lastDolphinEntryStamp = -10;

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    const ctx = canvas.getContext("2d", { alpha: false, desynchronized: true });
    if (!ctx) throw new Error("Could not acquire 2D context");
    this.ctx = ctx;

    this.rawCanvas = document.createElement("canvas");
    this.bloomA = document.createElement("canvas");
    this.bloomB = document.createElement("canvas");
    const rawCtx = this.rawCanvas.getContext("2d", { alpha: false });
    const bloomACtx = this.bloomA.getContext("2d", { alpha: false });
    const bloomBCtx = this.bloomB.getContext("2d", { alpha: false });
    if (!rawCtx || !bloomACtx || !bloomBCtx) {
      throw new Error("Could not acquire offscreen contexts");
    }
    this.rawCtx = rawCtx;
    this.bloomACtx = bloomACtx;
    this.bloomBCtx = bloomBCtx;

    this.initSceneObjects();
    this.resize(canvas.clientWidth || 390, canvas.clientHeight || 490);

    const now = performance.now();
    this.startTime = now;
    this.lastFrameTime = now;
    this.fpsTimer = now;
  }

  private initSceneObjects() {
    const rand = mulberry32(20261201);

    this.stars = [];
    for (let i = 0; i < 34; i++) {
      this.stars.push({
        u: rand(),
        v: 0.015 + Math.pow(rand(), 1.35) * 0.22,
        glyph: rand() < 0.3 ? gIdx("✦") : gIdx("·"),
        alpha: 0.45 + rand() * 0.55,
        phase: rand() * TAU,
      });
    }

    const moteGlyphs = ["✦", "*", "·", "·"].map(gIdx);
    this.motes = [];
    for (let i = 0; i < 42; i++) {
      const upper = i < 14;
      this.motes.push({
        u: rand(),
        v: upper ? 0.14 + rand() * 0.34 : 0.46 + rand() * 0.48,
        vu: (rand() - 0.52) * 0.013,
        vv: -0.004 + (rand() - 0.5) * 0.007,
        phase: rand() * TAU,
        speed: 1.5 + rand() * 2.4,
        glyph: moteGlyphs[i % moteGlyphs.length],
        warm: rand() < 0.72,
      });
    }

    this.gulls = [
      { u0: 0.22, v0: 0.24, speed: 0.011, phase: 0.4 },
      { u0: 0.27, v0: 0.265, speed: 0.0105, phase: 2.1 },
      { u0: 0.52, v0: 0.21, speed: 0.009, phase: 3.9 },
    ];

    this.fronds = [
      { x0: 0.76, y0: 0.23, x1: 0.6, y1: 0.125, x2: 0.44, y2: 0.21, droop: 0.072, lenBias: 1.0, phase: 0.2 },
      { x0: 0.76, y0: 0.235, x1: 0.62, y1: 0.195, x2: 0.505, y2: 0.315, droop: 0.066, lenBias: 0.92, phase: 1.1 },
      { x0: 0.76, y0: 0.225, x1: 0.66, y1: 0.085, x2: 0.54, y2: 0.105, droop: 0.062, lenBias: 0.88, phase: 2.0 },
      { x0: 0.762, y0: 0.22, x1: 0.75, y1: 0.07, x2: 0.66, y2: 0.035, droop: 0.056, lenBias: 0.8, phase: 2.8 },
      { x0: 0.765, y0: 0.225, x1: 0.84, y1: 0.095, x2: 0.92, y2: 0.155, droop: 0.06, lenBias: 0.86, phase: 0.8 },
      { x0: 0.765, y0: 0.235, x1: 0.88, y1: 0.185, x2: 0.99, y2: 0.285, droop: 0.064, lenBias: 0.9, phase: 1.7 },
      { x0: 0.765, y0: 0.24, x1: 0.85, y1: 0.27, x2: 0.93, y2: 0.39, droop: 0.055, lenBias: 0.8, phase: 3.4 },
      { x0: 0.76, y0: 0.24, x1: 0.68, y1: 0.275, x2: 0.635, y2: 0.395, droop: 0.052, lenBias: 0.78, phase: 4.1 },

      { x0: 0.895, y0: 0.13, x1: 0.8, y1: 0.055, x2: 0.715, y2: 0.105, droop: 0.052, lenBias: 0.8, phase: 0.5, isSecondary: true },
      { x0: 0.895, y0: 0.125, x1: 0.87, y1: 0.025, x2: 0.81, y2: 0.01, droop: 0.045, lenBias: 0.72, phase: 1.4, isSecondary: true },
      { x0: 0.898, y0: 0.13, x1: 0.96, y1: 0.065, x2: 1.03, y2: 0.14, droop: 0.05, lenBias: 0.78, phase: 2.3, isSecondary: true },

      { x0: -0.02, y0: 0.085, x1: 0.09, y1: 0.055, x2: 0.205, y2: 0.13, droop: 0.056, lenBias: 0.8, phase: 0.7, isTopLeft: true },
      { x0: -0.02, y0: 0.1, x1: 0.07, y1: 0.13, x2: 0.16, y2: 0.215, droop: 0.05, lenBias: 0.74, phase: 1.9, isTopLeft: true },
      { x0: -0.01, y0: 0.065, x1: 0.07, y1: 0.015, x2: 0.175, y2: 0.035, droop: 0.044, lenBias: 0.68, phase: 2.9, isTopLeft: true },
    ];
  }

  public setProgress(progress: number) {
    this.targetProgress = clamp(progress, 0, 1);
  }

  public setDragging(active: boolean) {
    this.dragging = active;
    if (active) this.lastInteract = performance.now() / 1000;
  }

  public panBy(dxFrac: number, dyFrac: number, rawDx: number) {
    this.userPanX = clamp(this.userPanX + dxFrac, -0.22, 0.22);
    this.userPanY = clamp(this.userPanY + dyFrac, -0.1, 0.1);
    this.velPanX = dxFrac * 0.45;
    this.velPanY = dyFrac * 0.45;
    this.breezeImpulse = clamp(this.breezeImpulse + rawDx * 0.0012, -0.085, 0.085);
    this.lastInteract = performance.now() / 1000;
  }

  public zoomBy(scale: number) {
    this.userZoom = clamp(this.userZoom * scale, 0.84, 1.48);
    this.lastInteract = performance.now() / 1000;
  }

  public resetView() {
    this.userPanX = 0;
    this.userPanY = 0;
    this.velPanX = 0;
    this.velPanY = 0;
    this.userZoom = 1;
    this.lastInteract = -100;
  }

  public nudgeBreeze(power = 1.0) {
    this.breezeImpulse = clamp(this.breezeImpulse + 0.055 * power, -0.09, 0.09);
    this.spawnRipple(0.56, 0.68, 0.85);
  }

  public tapAt(u: number, v: number) {
    const horizonScreen = HORIZON + this.userPanY * 0.24;
    if (v >= horizonScreen - 0.02 && v <= shoreYAt(u) + 0.04) {
      this.spawnRipple(clamp(u, 0.06, 0.94), clamp(v, HORIZON + 0.015, shoreYAt(u) - 0.015), 1.05);
      this.totalRipples += 1;
    } else {
      this.nudgeBreeze(0.8);
    }
  }

  private spawnRipple(u: number, v: number, strength = 1.0) {
    const nowSec = (performance.now() - this.startTime) / 1000;
    this.ripples.push({
      u,
      v,
      bornSec: nowSec,
      maxRadius: 0.07 + strength * 0.048,
      lifeSec: 2.3,
      strength,
    });
    if (this.ripples.length > 10) this.ripples.shift();
  }

  public resize(cssWidth: number, cssHeight: number) {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const W = Math.max(1, Math.round(cssWidth * dpr));
    const H = Math.max(1, Math.round(cssHeight * dpr));
    if (Math.abs(W - this.W) < 2 && Math.abs(H - this.H) < 2) return;

    this.W = W;
    this.H = H;
    this.canvas.width = W;
    this.canvas.height = H;
    this.rawCanvas.width = W;
    this.rawCanvas.height = H;

    this.bloomA.width = Math.max(24, Math.floor(W / 4));
    this.bloomA.height = Math.max(24, Math.floor(H / 4));
    this.bloomB.width = Math.max(16, Math.floor(W / 9));
    this.bloomB.height = Math.max(16, Math.floor(H / 9));

    const targetCols = clamp(Math.round(cssWidth / 4.2), 76, 114);
    this.cw = Math.max(6, Math.floor(W / targetCols));
    this.cols = Math.max(1, Math.floor(W / this.cw));
    this.ch = Math.max(9, Math.round(this.cw * 1.48));
    this.rows = Math.max(1, Math.floor(H / this.ch));
    this.ox = Math.floor((W - this.cols * this.cw) / 2);
    this.oy = Math.floor((H - this.rows * this.ch) / 2);
    this.aspect = (this.cols * this.cw) / Math.max(1, this.rows * this.ch);

    const n = this.cols * this.rows;
    this.rBuf = new Uint8Array(n);
    this.gBuf = new Uint8Array(n);
    this.bBuf = new Uint8Array(n);
    this.washBuf = new Uint8Array(n);
    this.glowBuf = new Float32Array(n);
    this.grBuf = new Uint8Array(n);
    this.ggBuf = new Uint8Array(n);
    this.gbBuf = new Uint8Array(n);
    this.glyphBuf = new Int16Array(n);
    this.depthBuf = new Float32Array(n);

    this.img = this.ctx.createImageData(W, H);
    this.buf = new Uint32Array(this.img.data.buffer);
    this.buf.fill(0xff000000);

    this.buildMasks();
    this.ctx.putImageData(this.img, 0, 0);
  }

  private buildMasks() {
    const key = `${this.cw}x${this.ch}`;
    if (key === this.maskKey) return;
    this.maskKey = key;

    const { cw, ch } = this;
    const off = document.createElement("canvas");
    off.width = cw;
    off.height = ch;
    const g = off.getContext("2d", { willReadFrequently: true });
    if (!g) return;

    const size = Math.max(8, Math.round(ch * 0.92));
    g.font = `700 ${size}px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace`;
    g.textAlign = "center";
    g.textBaseline = "middle";

    this.masks = [];
    for (let i = 0; i < CHARS.length; i++) {
      const c = CHARS[i];
      g.clearRect(0, 0, cw, ch);
      if (c !== " ") {
        g.fillStyle = "#fff";
        g.fillText(c, cw / 2, ch / 2 + 0.35);
      }
      const data = g.getImageData(0, 0, cw, ch).data;
      const mask = new Uint8Array(cw * ch);
      for (let p = 0; p < mask.length; p++) {
        const raw = data[p * 4 + 3];
        mask[p] = raw < 18 ? 0 : Math.min(255, Math.round(raw * 1.24));
      }
      this.masks.push(mask);
    }
  }

  private paintCell(
    col: number,
    row: number,
    depth: number,
    glyph: number,
    r: number,
    g: number,
    b: number,
    glow = 0,
    wash = 0.28,
  ) {
    if (col < 0 || col >= this.cols || row < 0 || row >= this.rows) return;
    const k = row * this.cols + col;
    if (depth <= this.depthBuf[k]) {
      this.depthBuf[k] = depth;
      this.glyphBuf[k] = glyph;
      this.rBuf[k] = clamp(Math.round(r), 0, 255);
      this.gBuf[k] = clamp(Math.round(g), 0, 255);
      this.bBuf[k] = clamp(Math.round(b), 0, 255);
      this.washBuf[k] = clamp(Math.round(wash * 255), 0, 255);
    }

    if (glow > 0.02) {
      for (let dr = -1; dr <= 1; dr++) {
        const rr = row + dr;
        if (rr < 0 || rr >= this.rows) continue;
        for (let dc = -1; dc <= 1; dc++) {
          const cc = col + dc;
          if (cc < 0 || cc >= this.cols) continue;
          const nk = rr * this.cols + cc;
          const fall = dr === 0 && dc === 0 ? 0.55 : dr === 0 || dc === 0 ? 0.24 : 0.12;
          const add = glow * fall;
          if (add > 0.025) {
            this.glowBuf[nk] += add;
            this.grBuf[nk] = clamp(Math.round(r), 0, 255);
            this.ggBuf[nk] = clamp(Math.round(g), 0, 255);
            this.gbBuf[nk] = clamp(Math.round(b), 0, 255);
          }
        }
      }
    }
  }

  private drawSegmentUV(
    u0: number,
    v0: number,
    u1: number,
    v1: number,
    radiusU: number,
    depth: number,
    glyph: number,
    baseRgb: Rgb,
    rimRgb: Rgb,
    sunU: number,
    alphaMul: number,
    wash = 0.22,
  ) {
    const steps = Math.max(2, Math.ceil(Math.hypot((u1 - u0) * this.cols, (v1 - v0) * this.rows) * 1.45));
    const halfCols = Math.max(0, Math.round(radiusU * this.cols));
    for (let s = 0; s <= steps; s++) {
      const f = s / steps;
      const su = lerp(u0, u1, f);
      const sv = lerp(v0, v1, f);
      const cc = Math.round(su * this.cols - 0.5);
      const rr = Math.round(sv * this.rows - 0.5);
      for (let dc = -halfCols; dc <= halfCols; dc++) {
        const col = cc + dc;
        if (col < 0 || col >= this.cols || rr < 0 || rr >= this.rows) continue;
        const leftRim = halfCols === 0 ? (su > sunU ? 0.45 : 0.2) : dc === -halfCols ? 0.88 : 0.1;
        const rgb = mixRgb(baseRgb, rimRgb, leftRim);
        this.paintCell(col, rr, depth, glyph, rgb[0] * alphaMul, rgb[1] * alphaMul, rgb[2] * alphaMul, 0, wash);
      }
    }
  }

  public getStatsSnapshot(): SunsetStats {
    const nowSec = (performance.now() - this.startTime) / 1000;
    const mh = 0.5 + 0.5 * Math.sin(nowSec * 0.25 - 0.7);
    const phaseLabel =
      mh < 0.28 ? "gold dusk" : mh < 0.58 ? "coral dusk" : mh < 0.82 ? "rose pink" : "orchid";
    return {
      phaseLabel,
      sparklesCount: this.lastSparklesCount,
      ripplesCount: this.totalRipples,
      swingDeg: this.lastSwingDeg,
      timeSec: nowSec,
      fps: this.fps,
    };
  }

  public render(timestamp: number): SunsetStats {
    const dt = Math.min(0.05, Math.max(0.001, (timestamp - this.lastFrameTime) / 1000));
    this.lastFrameTime = timestamp;

    this.frameCount++;
    if (timestamp - this.fpsTimer >= 450) {
      this.fps = Math.round((this.frameCount * 1000) / (timestamp - this.fpsTimer));
      this.frameCount = 0;
      this.fpsTimer = timestamp;
    }

    const nowSec = (timestamp - this.startTime) / 1000;
    const kSmooth = 1 - Math.pow(1 - 0.16, dt * 60);
    this.buildProgress += (this.targetProgress - this.buildProgress) * kSmooth;
    const bp = this.buildProgress;

    if (!this.dragging) {
      this.userPanX = clamp(this.userPanX + this.velPanX, -0.22, 0.22);
      this.userPanY = clamp(this.userPanY + this.velPanY, -0.1, 0.1);
      this.velPanX *= 0.9;
      this.velPanY *= 0.9;
      if (performance.now() / 1000 - this.lastInteract > 6) {
        this.userPanX *= 0.985;
        this.userPanY *= 0.985;
        this.userZoom += (1 - this.userZoom) * 0.016;
      }
    }
    this.breezeImpulse *= Math.pow(0.55, dt);

    const { cols, rows, cw, ch, ox, oy, aspect } = this;
    this.depthBuf.fill(1e9);
    this.glyphBuf.fill(-1);
    this.rBuf.fill(0);
    this.gBuf.fill(0);
    this.bBuf.fill(0);
    this.washBuf.fill(0);
    this.glowBuf.fill(0);
    this.buf.fill(0xff000000);

    this.ripples = this.ripples.filter((rp) => nowSec - rp.bornSec < rp.lifeSec);

    const skyPop = smooth(bp / 0.16);
    const pierPop = smooth((bp - 0.14) / 0.18);
    const waterPop = smooth((bp - 0.1) / 0.16);
    const palmPop = smooth((bp - 0.34) / 0.22);
    const swingPop = smooth((bp - 0.56) / 0.18);
    const beamPop = smooth((bp - 0.64) / 0.18);
    const lifePop = smooth((bp - 0.72) / 0.16);

    const zoom = this.userZoom;
    const mh = 0.5 + 0.5 * Math.sin(nowSec * 0.25 - 0.7);
    const breeze = Math.sin(nowSec * 1.15) * 0.011 + Math.cos(nowSec * 0.72) * 0.005 + this.breezeImpulse * 0.25;

    const sunU = 0.41 + this.userPanX * 0.05;
    const sunV = HORIZON - 0.044 + this.userPanY * 0.15;
    const horizonV = HORIZON + this.userPanY * 0.24;

    const evalSkyAt = (su: number, sv: number): [Rgb, number] => {
      const ny = clamp(sv / Math.max(0.01, horizonV), 0, 1);
      let col = sampleSkyRamp(ny, mh);

      if (sv < horizonV - 0.015) {
        const cWarp = fbm(su * 3.8 - nowSec * 0.011, sv * 11.0 + 1.4);
        const streaks = smooth((cWarp - 0.43) / 0.28);
        const altFade = smooth(sv / 0.12) * (1 - smooth((sv - horizonV * 0.8) / (horizonV * 0.18)));
        const sunNear = Math.exp(-Math.pow((su - sunU) * aspect * 2.1, 2));
        const cloudLit = mixRgb([152, 62, 138], [255, 178, 192], 0.38 + 0.62 * sunNear);
        const cloudHot = mixRgb(cloudLit, [255, 228, 196], sunNear * 0.72);
        col = mixRgb(col, cloudHot, streaks * altFade * 0.58);
      }

      const ds = Math.hypot((su - sunU) * aspect, sv - sunV);
      const wideHalo = Math.exp(-(ds * ds) * 12.0);
      const tightGlow = Math.exp(-(ds * ds) * 118.0);
      const haloRgb: Rgb = mixRgb([255, 168, 148], [255, 140, 182], mh * 0.55);
      col = [
        clamp(col[0] + wideHalo * haloRgb[0] * 0.34 + tightGlow * 125, 0, 255),
        clamp(col[1] + wideHalo * haloRgb[1] * 0.28 + tightGlow * 96, 0, 255),
        clamp(col[2] + wideHalo * haloRgb[2] * 0.22 + tightGlow * 66, 0, 255),
      ];

      const sunR = 0.044;
      let sunCore = 0;
      if (ds < sunR) {
        const rimSoft = 1 - smooth((ds - sunR * 0.72) / (sunR * 0.28));
        sunCore = rimSoft;
        const sunRgb = mixRgb([255, 176, 142], [255, 246, 214], Math.pow(clamp(1 - ds / sunR, 0, 1), 0.55));
        col = mixRgb(col, sunRgb, rimSoft);
      }

      return [col, Math.max(sunCore, tightGlow * 0.42)];
    };

    const swingAngle = (0.064 + Math.abs(this.breezeImpulse) * 0.85) * Math.sin(nowSec * 1.18 + this.breezeImpulse * 4);
    this.lastSwingDeg = (swingAngle * 180) / Math.PI;
    const seatSwungU = 0.59 + this.userPanX * 0.12 + Math.sin(swingAngle) * 0.36;

    const dolphinCycle = nowSec % 6.2;
    const dolphinActive = lifePop > 0.25 && dolphinCycle < 1.65;
    if (dolphinActive && dolphinCycle < 0.2 && nowSec - this.lastDolphinExitStamp > 3.5) {
      this.lastDolphinExitStamp = nowSec;
      this.spawnRipple(0.42 + this.userPanX * 0.07, horizonV + 0.055, 0.9);
      this.totalRipples += 1;
    }
    if (dolphinActive && dolphinCycle > 1.46 && nowSec - this.lastDolphinEntryStamp > 3.5) {
      this.lastDolphinEntryStamp = nowSec;
      this.spawnRipple(0.51 + this.userPanX * 0.07, horizonV + 0.065, 1.05);
      this.totalRipples += 1;
    }

    let sparkleCount = 0;

    for (let row = 0; row < rows; row++) {
      const vRaw = (row + 0.5) / rows;
      const v = 0.5 + (vRaw - 0.5) / zoom;

      for (let col = 0; col < cols; col++) {
        const uRaw = (col + 0.5) / cols;
        const u = 0.5 + (uRaw - 0.5) / zoom;

        let beamBoost = 0;
        if (beamPop > 0.02) {
          const rayProj = (u - sunU) * 0.78 - (v - sunV) * 0.62;
          const beamSin =
            (0.5 + 0.5 * Math.sin(rayProj * 32.0 + 1.2 + nowSec * 0.12)) *
            (0.5 + 0.5 * Math.sin(rayProj * 61.0 - 0.4));
          const rayFade =
            smooth((beamSin - 0.32) / 0.48) *
            Math.exp(-Math.pow(Math.hypot((u - sunU) * 0.85, (v - sunV) * 0.55) * 1.4, 2));
          beamBoost = rayFade * beamPop * 0.42;
        }

        const shoreV = shoreYAt(u - this.userPanX * 0.09) + this.userPanY * 0.24;

        if (v < horizonV) {
          const mU = u - this.userPanX * 0.03;
          const mH = mountainHeightAt(mU) * pierPop;
          if (mH > 0 && v >= horizonV - mH) {
            const ridgeTint = mixRgb([56, 24, 72], [108, 46, 98], smooth((horizonV - v) / 0.04));
            const r = ridgeTint[0] + beamBoost * 95;
            const g = ridgeTint[1] + beamBoost * 58;
            const b = ridgeTint[2] + beamBoost * 68;
            this.paintCell(col, row, 900, gIdx(v > horizonV - mH + 0.008 ? ":" : "·"), r * pierPop, g * pierPop, b * pierPop, 0, 0.35);
            continue;
          }

          if (skyPop <= 0.01) continue;
          const [skyCol, sunBright] = evalSkyAt(u, v);
          const dither = hash2(col * 0.7 + Math.floor(nowSec * 3) * 0.01, row) * 0.14;
          const lum = (skyCol[0] * 0.3 + skyCol[1] * 0.45 + skyCol[2] * 0.25) / 255;
          const skyG =
            sunBright > 0.65
              ? gIdx("@")
              : sunBright > 0.32
                ? gIdx("#")
                : SKY_GLYPHS[clamp(Math.floor((lum * 0.85 + dither) * (SKY_GLYPHS.length - 1)), 1, SKY_GLYPHS.length - 2)];

          const r = clamp(skyCol[0] + beamBoost * 155, 0, 255) * skyPop;
          const g = clamp(skyCol[1] + beamBoost * 108, 0, 255) * skyPop;
          const b = clamp(skyCol[2] + beamBoost * 104, 0, 255) * skyPop;
          this.paintCell(col, row, 1000, skyG, r, g, b, sunBright > 0.42 ? sunBright * 0.36 * skyPop : 0, 0.42);
        } else if (v < shoreV) {
          if (waterPop <= 0.01) continue;

          const waterDepth = clamp((v - horizonV) / Math.max(0.05, shoreV - horizonV), 0, 1);
          const freqScale = 1.0 + (1.0 - waterDepth) * 2.1;
          const wave1 = Math.sin(v * 155 * freqScale - nowSec * 2.7 + u * 19);
          const wave2 = Math.cos(u * 42 + v * 92 - nowSec * 1.9);
          const waveDx = (0.012 * wave1 + 0.007 * wave2) * (0.25 + 0.75 * waterDepth);

          const refV = clamp(horizonV - (v - horizonV) * 0.88, 0.02, horizonV - 0.005);
          const [refCol] = evalSkyAt(u + waveDx, refV);

          const trough = 0.54 + 0.4 * (0.5 + 0.5 * wave1);
          let wRgb: Rgb = [
            refCol[0] * (0.58 + 0.32 * trough),
            refCol[1] * (0.44 + 0.3 * trough),
            refCol[2] * (0.62 + 0.28 * trough) + 14,
          ];

          const pathWidth = 0.036 + waterDepth * 0.2;
          const distFromSunAxis = Math.abs(u - (sunU + waveDx * 0.7));
          const coneMask = Math.exp(-Math.pow(distFromSunAxis / pathWidth, 2));
          const sparkWave =
            (0.5 + 0.5 * Math.sin(u * 98 + nowSec * 4.1 + v * 46)) *
            (0.5 + 0.5 * Math.cos(v * 140 - nowSec * 3.6 - u * 31));
          const jitter = hash2(col * 3 + Math.floor(nowSec * 7), row * 5);
          const sparkleHit = coneMask * (sparkWave * 0.85 + jitter * 0.35);

          let rippleStrength = 0;
          for (let ri = 0; ri < this.ripples.length; ri++) {
            const rp = this.ripples[ri];
            const age = (nowSec - rp.bornSec) / rp.lifeSec;
            if (age <= 0 || age >= 1) continue;
            const rCur = 0.008 + age * rp.maxRadius;
            const dx = (u - rp.u) * aspect;
            const dy = v - rp.v;
            const ellDist = Math.hypot(dx / rCur, dy / (rCur * 0.34));
            const ringBand = Math.exp(-Math.pow((ellDist - 1.0) * 6.5, 2));
            const ringEcho = Math.exp(-Math.pow((ellDist - 0.62) * 8.0, 2)) * 0.55;
            const fade = (1 - age) * (1 - age) * rp.strength;
            rippleStrength = Math.max(rippleStrength, (ringBand + ringEcho) * fade);
          }

          const surfDist = shoreV - v - 0.006 * Math.sin(u * 26 - nowSec * 1.9);
          const surfMask = Math.exp(-Math.pow(surfDist / 0.013, 2)) * (0.58 + 0.42 * Math.sin(u * 18 + nowSec * 2.2));

          const isGlint = sparkleHit > 0.54;
          const isHighRipple = rippleStrength > 0.26;
          if (isGlint) sparkleCount++;

          let glyph = WATER_GLYPHS[clamp(Math.floor((0.25 + trough * 0.55) * 4), 1, 5)];
          if (isGlint) {
            glyph = sparkleHit > 0.72 ? gIdx("✦") : gIdx("*");
            const glintRgb: Rgb = sparkleHit > 0.72 ? [255, 242, 218] : [255, 174, 212];
            wRgb = mixRgb(wRgb, glintRgb, clamp((sparkleHit - 0.46) * 1.9, 0.3, 0.98));
          } else if (isHighRipple) {
            glyph = rippleStrength > 0.6 ? gIdx("*") : gIdx("~");
            wRgb = mixRgb(wRgb, [255, 204, 198], clamp(rippleStrength, 0, 0.92));
          } else if (surfMask > 0.36) {
            glyph = surfMask > 0.64 ? gIdx("~") : gIdx("-");
            wRgb = mixRgb(wRgb, [255, 202, 228], clamp((surfMask - 0.28) * 0.9, 0, 0.78));
          }

          const r = clamp(wRgb[0] + beamBoost * 135, 0, 255) * waterPop;
          const g = clamp(wRgb[1] + beamBoost * 92, 0, 255) * waterPop;
          const b = clamp(wRgb[2] + beamBoost * 98, 0, 255) * waterPop;
          const glow = isGlint ? 0.36 * waterPop : isHighRipple ? 0.28 * waterPop : 0;
          this.paintCell(col, row, 900, glyph, r, g, b, glow, 0.36);
        } else {
          const groundPop = smooth((bp - 0.2) / 0.2);
          if (groundPop <= 0.01) continue;

          const coveDepth = clamp((v - shoreV) / (1 - shoreV), 0, 1);
          const wetSand = Math.exp(-Math.pow((v - shoreV) / 0.042, 2));
          const patchNoise = fbm(u * 11.5, v * 15.0);

          const shadowSand: Rgb = [58, 26, 56];
          const litSand: Rgb = mixRgb([184, 92, 124], [242, 146, 146], 0.45 + 0.55 * (1 - coveDepth));
          let sandCol = mixRgb(litSand, shadowSand, smooth((patchNoise - 0.36) / 0.45) * 0.48 + coveDepth * 0.32);

          if (wetSand > 0.14) {
            sandCol = mixRgb(sandCol, [252, 158, 188], wetSand * 0.62);
          }

          const palmShadowX = 0.78 - (v - shoreV) * 0.14 + this.userPanX * 0.12;
          const dTrunkShadow = Math.abs(u - palmShadowX) / 0.095;
          const dCanopyShadow = Math.hypot((u - (0.71 + this.userPanX * 0.12)) * 1.45, (v - 0.87) * 3.8);
          const swingShadow =
            swingPop > 0.2
              ? Math.exp(-Math.pow((u - (seatSwungU + 0.032)) / 0.068, 2) - Math.pow((v - (shoreV + 0.055)) / 0.025, 2)) *
                swingPop
              : 0;
          const shadowAmount = clamp(
            Math.max(
              Math.exp(-(dTrunkShadow * dTrunkShadow) * 2.3) * 0.62,
              Math.exp(-(dCanopyShadow * dCanopyShadow) * 2.6) * 0.68,
              swingShadow * 0.68,
            ),
            0,
            0.8,
          );
          sandCol = mixRgb(sandCol, [24, 10, 28], shadowAmount);

          const tex = hash2(col * 1.3, row * 2.1);
          const gChar =
            wetSand > 0.5
              ? gIdx("~")
              : patchNoise > 0.6 && tex > 0.58
                ? gIdx("*")
                : SHORE_GLYPHS[clamp(Math.floor((tex * 0.55 + (1 - shadowAmount) * 0.45) * (SHORE_GLYPHS.length - 1)), 0, SHORE_GLYPHS.length - 1)];

          const r = clamp(sandCol[0] + beamBoost * 110 * (1 - shadowAmount * 0.5), 0, 255) * groundPop;
          const g = clamp(sandCol[1] + beamBoost * 75 * (1 - shadowAmount * 0.5), 0, 255) * groundPop;
          const b = clamp(sandCol[2] + beamBoost * 82 * (1 - shadowAmount * 0.5), 0, 255) * groundPop;
          this.paintCell(col, row, 850, gChar, r, g, b, 0, 0.34 * (1 - shadowAmount * 0.6));
        }
      }
    }

    if (skyPop > 0.2) {
      for (let i = 0; i < this.stars.length; i++) {
        const s = this.stars[i];
        const su = s.u + this.userPanX * 0.015;
        const sv = s.v + this.userPanY * 0.08;
        const col = Math.floor(su * cols);
        const row = Math.floor(sv * rows);
        if (col < 0 || col >= cols || row < 0 || row >= rows) continue;
        const tw = 0.45 + 0.55 * Math.sin(nowSec * 1.6 + s.phase);
        const lum = s.alpha * tw * skyPop;
        if (lum < 0.36) continue;
        this.paintCell(col, row, 940, s.glyph, 255 * lum, 220 * lum, 248 * lum, lum > 0.72 ? 0.25 : 0, 0.35);
      }
    }

    if (lifePop > 0.2) {
      for (let gi = 0; gi < this.gulls.length; gi++) {
        const gull = this.gulls[gi];
        const gu = ((gull.u0 + nowSec * gull.speed) % 1.15) - 0.08 + this.userPanX * 0.05;
        const gv = gull.v0 + Math.sin(nowSec * 1.4 + gull.phase) * 0.008 + this.userPanY * 0.16;
        const flap = Math.sin(nowSec * 5.2 + gull.phase);
        const col = Math.round(gu * cols);
        const row = Math.round(gv * rows);
        const gRgb: Rgb = [40, 14, 38];
        this.paintCell(col, row, 780, gIdx("·"), gRgb[0] * lifePop, gRgb[1] * lifePop, gRgb[2] * lifePop, 0, 0.15);
        const wingRow = flap > 0.2 ? row - 1 : flap < -0.2 ? row + 1 : row;
        this.paintCell(col - 1, wingRow, 780, gIdx(flap >= 0 ? "\\" : "/"), gRgb[0] * lifePop, gRgb[1] * lifePop, gRgb[2] * lifePop, 0, 0.15);
        this.paintCell(col + 1, wingRow, 780, gIdx(flap >= 0 ? "/" : "\\"), gRgb[0] * lifePop, gRgb[1] * lifePop, gRgb[2] * lifePop, 0, 0.15);
      }
    }

    if (pierPop > 0.02) {
      const pShiftX = this.userPanX * 0.04;
      const pHorizon = horizonV;
      const deckEndU = 0.225 + pShiftX;
      const deckV = pHorizon - 0.011;
      const pierSil: Rgb = [28, 12, 38];
      const warmLight: Rgb = [255, 214, 152];
      const pinkLight: Rgb = [255, 118, 192];

      this.drawSegmentUV(0, deckV, deckEndU, deckV, 0.004, 720, gIdx("="), pierSil, warmLight, sunU, pierPop, 0.15);

      for (let p = 0; p < 8; p++) {
        const pu = 0.016 + p * 0.027 + pShiftX;
        if (pu < 0 || pu > 1) continue;
        this.drawSegmentUV(pu, deckV, pu, pHorizon + 0.004, 0.002, 722, gIdx("|"), pierSil, pierSil, sunU, pierPop, 0.12);
        if (p % 2 === 1) {
          const pc = Math.round(pu * cols);
          const pr = Math.round((deckV - 0.007) * rows);
          this.paintCell(pc, pr, 718, gIdx("·"), warmLight[0] * pierPop, warmLight[1] * pierPop, warmLight[2] * pierPop, 0.28 * pierPop, 0.35);
        }
      }

      const wU = 0.145 + pShiftX;
      const wV = pHorizon - 0.062;
      const wR = 0.048;
      const rot = nowSec * 0.28;

      this.drawSegmentUV(wU - 0.022, deckV, wU, wV, 0.002, 721, gIdx("/"), pierSil, pierSil, sunU, pierPop, 0.12);
      this.drawSegmentUV(wU + 0.022, deckV, wU, wV, 0.002, 721, gIdx("\\"), pierSil, pierSil, sunU, pierPop, 0.12);

      for (let sp = 0; sp < 8; sp++) {
        const ang = (sp / 8) * TAU + rot;
        const ex = wU + (Math.cos(ang) * wR) / aspect;
        const ey = wV + Math.sin(ang) * wR;
        const spokeGlyph =
          Math.abs(Math.cos(ang)) > 0.85
            ? gIdx("-")
            : Math.abs(Math.sin(ang)) > 0.85
              ? gIdx("|")
              : Math.sin(ang * 2) > 0
                ? gIdx("\\")
                : gIdx("/");
        this.drawSegmentUV(wU, wV, ex, ey, 0.001, 719, spokeGlyph, [38, 16, 52], pinkLight, sunU, pierPop, 0.16);
      }

      const rimSteps = 30;
      for (let rs = 0; rs < rimSteps; rs++) {
        const ang = (rs / rimSteps) * TAU + rot * 0.5;
        const rx = wU + (Math.cos(ang) * wR) / aspect;
        const ry = wV + Math.sin(ang) * wR;
        const col = Math.round(rx * cols);
        const row = Math.round(ry * rows);
        const isPod = rs % 3 === 0;
        const pulse = 0.68 + 0.32 * Math.sin(nowSec * 2.8 + rs * 0.9);
        const ledRgb = rs % 2 === 0 ? pinkLight : warmLight;
        const drawRgb = isPod ? mixRgb(ledRgb, [255, 248, 228], pulse * 0.4) : [52, 24, 68];
        this.paintCell(
          col,
          row,
          715,
          isPod ? gIdx("✦") : gIdx("o"),
          drawRgb[0] * pierPop,
          drawRgb[1] * pierPop,
          drawRgb[2] * pierPop,
          isPod ? 0.28 * pulse * pierPop : 0.06 * pierPop,
          0.25,
        );

        if (isPod && ry < pHorizon) {
          const refY = pHorizon + (pHorizon - ry) * 0.9;
          if (refY < shoreYAt(rx)) {
            const wWave = 0.008 * Math.sin(refY * 140 - nowSec * 2.8 + rs);
            const rCol = Math.round((rx + wWave) * cols);
            const rRow = Math.round(refY * rows);
            this.paintCell(
              rCol,
              rRow,
              880,
              gIdx(pulse > 0.78 ? "*" : "~"),
              ledRgb[0] * 0.65 * pulse * pierPop * waterPop,
              ledRgb[1] * 0.65 * pulse * pierPop * waterPop,
              ledRgb[2] * 0.65 * pulse * pierPop * waterPop,
              0.18 * pierPop * waterPop,
              0.38,
            );
          }
        }
      }
    }

    if (dolphinActive) {
      const uT = dolphinCycle / 1.65;
      const du0 = 0.42 + this.userPanX * 0.07;
      const du1 = 0.51 + this.userPanX * 0.07;
      const peakH = 0.072;
      const arcU = lerp(du0, du1, uT);
      const arcV = horizonV + 0.055 - 4 * peakH * uT * (1 - uT);

      const pitchAng = Math.atan2(-(1 - 2 * uT) * 4 * peakH, du1 - du0);
      for (let seg = -2; seg <= 2; seg++) {
        const su = arcU + (seg * 0.009 * Math.cos(pitchAng)) / aspect;
        const sv = arcV + seg * 0.009 * Math.sin(pitchAng);
        if (sv > horizonV + 0.055) continue;
        const c = Math.round(su * cols);
        const r = Math.round(sv * rows);
        const dCol: Rgb = seg === 0 ? [28, 10, 36] : [48, 20, 56];
        this.paintCell(c, r, 620, gIdx(seg === 0 ? "#" : "*"), dCol[0], dCol[1], dCol[2], 0, 0.14);
        if (seg === 0) {
          this.paintCell(c, r - 1, 619, gIdx("/"), 36, 14, 44, 0, 0.14);
          this.paintCell(c, r + 1, 621, gIdx("·"), 255, 174, 196, 0.25, 0.35);
        }
      }
    }

    if (palmPop > 0.02) {
      const pShift = this.userPanX * 0.1;
      const pShiftY = this.userPanY * 0.24;

      const palmDark: Rgb = [14, 4, 20];
      const palmRim: Rgb = [196, 90, 122];

      const heroBaseU = 0.89 + pShift;
      const heroBaseV = 0.94 + pShiftY;
      const heroCrownU = 0.76 + pShift + breeze * 0.35;
      const heroCrownV = 0.23 + pShiftY;
      const heroSteps = Math.max(96, Math.ceil(rows * 1.35));
      for (let i = 0; i <= heroSteps; i++) {
        const f = i / heroSteps;
        const [bx, by] = qBez(heroBaseU, heroBaseV, 0.865 + pShift, 0.56 + pShiftY, heroCrownU, heroCrownV, f);
        const halfRad = 0.025 * Math.pow(1 - f * 0.56, 0.85) + (f < 0.12 ? 0.012 * (1 - f / 0.12) : 0);
        const cStart = Math.floor((bx - halfRad) * cols);
        const cEnd = Math.ceil((bx + halfRad) * cols);
        const rr = Math.round(by * rows);
        if (rr < 0 || rr >= rows) continue;
        for (let cc = cStart; cc <= cEnd; cc++) {
          if (cc < 0 || cc >= cols) continue;
          const rel = (cc - cStart) / Math.max(1, cEnd - cStart);
          const ring = Math.sin(f * 85) > 0.55;
          const rim = Math.pow(clamp(1 - rel * 1.45, 0, 1), 1.5) * 0.78;
          const bCol = mixRgb(palmDark, palmRim, rim + (ring && rel < 0.5 ? 0.16 : 0));
          this.paintCell(cc, rr, 410, gIdx(rel < 0.15 ? "|" : ring ? "=" : "#"), bCol[0] * palmPop, bCol[1] * palmPop, bCol[2] * palmPop, 0, 0.1);
        }
      }

      const secBaseU = 0.955 + pShift * 0.75;
      const secBaseV = 0.84 + pShiftY;
      const secCrownU = 0.895 + pShift * 0.75 + breeze * 0.4;
      const secCrownV = 0.13 + pShiftY;
      let prevSecX = secBaseU;
      let prevSecY = secBaseV;
      for (let i = 1; i <= 32; i++) {
        const f = i / 32;
        const [bx, by] = qBez(secBaseU, secBaseV, 0.938 + pShift * 0.75, 0.48 + pShiftY, secCrownU, secCrownV, f);
        this.drawSegmentUV(prevSecX, prevSecY, bx, by, 0.011 * (1 - f * 0.55), 460, gIdx(i % 2 === 0 ? "|" : "#"), palmDark, [164, 74, 108], sunU, palmPop, 0.1);
        prevSecX = bx;
        prevSecY = by;
      }

      const limbP0x = 0.835 + pShift;
      const limbP0y = 0.435 + pShiftY;
      const limbP1x = 0.685 + pShift;
      const limbP1y = 0.345 + pShiftY;
      const limbP2x = 0.485 + pShift;
      const limbP2y = 0.365 + pShiftY;

      const limbSteps = 44;
      for (let i = 0; i <= limbSteps; i++) {
        const f = i / limbSteps;
        const [lx, ly] = qBez(limbP0x, limbP0y, limbP1x, limbP1y, limbP2x, limbP2y, f);
        const thick = 0.014 * (1 - f * 0.62);
        const rTop = Math.floor((ly - thick) * rows);
        const rBot = Math.ceil((ly + thick) * rows);
        const cc = Math.round(lx * cols);
        if (cc < 0 || cc >= cols) continue;
        for (let rr = rTop; rr <= rBot; rr++) {
          if (rr < 0 || rr >= rows) continue;
          const underRim = rr === rBot ? 0.78 : 0.12;
          const bCol = mixRgb(palmDark, [242, 134, 152], underRim);
          this.paintCell(cc, rr, 390, gIdx(rr === rBot ? "=" : "#"), bCol[0] * palmPop, bCol[1] * palmPop, bCol[2] * palmPop, 0, 0.1);
        }
      }

      if (swingPop > 0.02) {
        const anchorT1 = 0.62;
        const anchorT2 = 0.8;
        const [a1x, a1y] = qBez(limbP0x, limbP0y, limbP1x, limbP1y, limbP2x, limbP2y, anchorT1);
        const [a2x, a2y] = qBez(limbP0x, limbP0y, limbP1x, limbP1y, limbP2x, limbP2y, anchorT2);
        const ropeLen = 0.345;
        const e1x = a1x + (Math.sin(swingAngle) * ropeLen) / aspect;
        const e1y = a1y + Math.cos(swingAngle) * ropeLen;
        const e2x = a2x + (Math.sin(swingAngle) * ropeLen) / aspect;
        const e2y = a2y + Math.cos(swingAngle) * ropeLen;

        const ropeBase: Rgb = [148, 86, 114];
        const ropeGold: Rgb = [255, 224, 178];
        const ropeGlyph = swingAngle > 0.03 ? gIdx("/") : swingAngle < -0.03 ? gIdx("\\") : gIdx("|");
        this.drawSegmentUV(a1x, a1y + 0.008, e1x, e1y, 0.001, 350, ropeGlyph, ropeBase, ropeGold, sunU, swingPop, 0.25);
        this.drawSegmentUV(a2x, a2y + 0.008, e2x, e2y, 0.001, 350, ropeGlyph, ropeBase, ropeGold, sunU, swingPop, 0.25);

        this.drawSegmentUV(
          e2x - 0.016,
          e2y,
          e1x + 0.016,
          e1y,
          0.005,
          345,
          gIdx("="),
          [238, 146, 146],
          [255, 232, 192],
          sunU,
          swingPop,
          0.3,
        );
      }

      const leafDark: Rgb = [14, 4, 20];
      const leafRoseRim: Rgb = [212, 88, 134];
      const leafGoldTip: Rgb = [255, 190, 152];

      for (let fi = 0; fi < this.fronds.length; fi++) {
        const fr = this.fronds[fi];
        const swShift = Math.sin(nowSec * 1.45 + fr.phase) * 0.011 + breeze * (fr.isTopLeft ? 0.55 : 0.95);
        const shiftX = fr.isTopLeft ? this.userPanX * 0.14 : fr.isSecondary ? pShift * 0.75 : pShift;
        const shiftY = pShiftY;

        const x0 = fr.x0 + shiftX;
        const y0 = fr.y0 + shiftY;
        const x1 = fr.x1 + shiftX + swShift * 0.45;
        const y1 = fr.y1 + shiftY + swShift * 0.2;
        const x2 = fr.x2 + shiftX + swShift;
        const y2 = fr.y2 + shiftY + Math.abs(swShift) * 0.22;

        const spineSteps = 30;
        for (let s = 1; s <= spineSteps; s++) {
          const t = s / spineSteps;
          const [sx, sy] = qBez(x0, y0, x1, y1, x2, y2, t);
          const sc = Math.round(sx * cols);
          const sr = Math.round(sy * rows);
          this.paintCell(sc, sr, 370, gIdx(t > 0.55 ? "-" : "="), leafDark[0], leafDark[1], leafDark[2], 0, 0.1);

          const bladeLen = fr.droop * Math.sin(Math.pow(t, 0.7) * Math.PI) * fr.lenBias;
          const subSteps = Math.max(2, Math.round(bladeLen * rows * 1.25));
          const flareAngle = (fr.x2 - fr.x0 >= 0 ? 1 : -1) * 0.28 + swShift * 2.0;

          for (let b = 1; b <= subSteps; b++) {
            const bf = b / subSteps;
            const lx = sx + (flareAngle * bf * bladeLen * 0.52) / aspect;
            const ly = sy + bf * bladeLen;
            const lc = Math.round(lx * cols);
            const lr = Math.round(ly * rows);
            if (lc < 0 || lc >= cols || lr < 0 || lr >= rows) continue;

            const leafletGap = Math.sin(t * 26.0 + fi * 1.4);
            if (bf > 0.48 && leafletGap < -0.25) continue;

            const isTip = bf > 0.76;
            const lCol = isTip ? mixRgb(leafRoseRim, leafGoldTip, t * 0.65) : mixRgb(leafDark, leafRoseRim, bf * 0.28);
            const lGlyph = isTip ? gIdx("·") : bf < 0.4 ? gIdx("#") : gIdx(flareAngle >= 0 ? "\\" : "/");
            this.paintCell(lc, lr, 375, lGlyph, lCol[0] * palmPop, lCol[1] * palmPop, lCol[2] * palmPop, isTip ? 0.08 * palmPop : 0, 0.08);
          }
        }
      }

      for (let gt = 0; gt < 6; gt++) {
        const gu = 0.78 + gt * 0.036 + pShift;
        const gv = shoreYAt(gu - this.userPanX * 0.09) + pShiftY + 0.028 + (gt % 2) * 0.018;
        this.drawSegmentUV(gu, gv, gu - 0.01, gv - 0.028, 0.001, 360, gIdx("\\"), leafDark, leafRoseRim, sunU, palmPop, 0.1);
        this.drawSegmentUV(gu, gv, gu + 0.012, gv - 0.032, 0.001, 360, gIdx("/"), leafDark, leafRoseRim, sunU, palmPop, 0.1);
      }
    }

    if (lifePop > 0.05) {
      for (let mi = 0; mi < this.motes.length; mi++) {
        const m = this.motes[mi];
        m.u = (m.u + (m.vu + breeze * 0.15) * dt + 1) % 1;
        m.v += (m.vv + Math.sin(nowSec * m.speed + m.phase) * 0.004) * dt;
        if (m.v < 0.05) m.v = 0.94;
        if (m.v > 0.96) m.v = 0.08;

        const c = Math.round(m.u * cols);
        const r = Math.round(m.v * rows);
        const pulse = 0.5 + 0.5 * Math.sin(nowSec * m.speed + m.phase);
        if (pulse < 0.25) continue;
        const mRgb: Rgb = m.warm ? [255, 228, 184] : [255, 154, 214];
        const amp = (0.55 + 0.45 * pulse) * lifePop;
        this.paintCell(c, r, 250, m.glyph, mRgb[0] * amp, mRgb[1] * amp, mRgb[2] * amp, 0.34 * amp, 0.35);
      }
    }

    this.lastSparklesCount = sparkleCount;

    for (let row = 0; row < rows; row++) {
      const py = oy + row * ch;
      const base = row * cols;
      for (let col = 0; col < cols; col++) {
        const k = base + col;
        let glyph = this.glyphBuf[k];
        let r = this.rBuf[k];
        let g = this.gBuf[k];
        let b = this.bBuf[k];
        let wash = this.washBuf[k] / 255;

        const gw = this.glowBuf[k];
        if (glyph < 0) {
          if (gw < 0.14) continue;
          glyph = gw > 0.38 ? gIdx(":") : gIdx("·");
          const f = clamp(gw, 0, 1);
          r = Math.round(this.grBuf[k] * f);
          g = Math.round(this.ggBuf[k] * f);
          b = Math.round(this.gbBuf[k] * f);
          wash = 0.25 * f;
        } else if (gw > 0.05) {
          const boost = clamp(gw * 0.36, 0, 0.55);
          r = clamp(Math.round(r + this.grBuf[k] * boost), 0, 255);
          g = clamp(Math.round(g + this.ggBuf[k] * boost), 0, 255);
          b = clamp(Math.round(b + this.gbBuf[k] * boost), 0, 255);
        }

        this.blitRgb(glyph, r, g, b, wash, ox + col * cw, py);
      }
    }

    this.compositeBloom();
    return this.getStatsSnapshot();
  }

  private blitRgb(glyphIndex: number, r: number, g: number, b: number, wash: number, px: number, py: number) {
    const { cw, ch, W, buf } = this;
    const mask = this.masks[glyphIndex];
    if (!mask) return;

    const wInt = (wash * 255) | 0;
    const bgR = (r * wInt) >> 8;
    const bgG = (g * wInt) >> 8;
    const bgB = (b * wInt) >> 8;
    const fr = Math.min(255, r + (r >> 3));
    const fg = Math.min(255, g + (g >> 3));
    const fb = Math.min(255, b + (b >> 3));
    const bgCell = (255 << 24) | (bgB << 16) | (bgG << 8) | bgR;
    const bgEdge = (255 << 24) | ((bgB >> 1) << 16) | ((bgG >> 1) << 8) | (bgR >> 1);
    const cwM1 = cw - 1;
    const chM1 = ch - 1;

    for (let gy = 0; gy < ch; gy++) {
      const mrow = gy * cw;
      const base = (py + gy) * W + px;
      const edgeRow = gy === chM1;
      for (let gx = 0; gx < cw; gx++) {
        const a = mask[mrow + gx];
        if (a === 0) {
          buf[base + gx] = edgeRow || gx === cwM1 ? bgEdge : bgCell;
          continue;
        }
        const inv = 255 - a;
        const bR = edgeRow || gx === cwM1 ? bgR >> 1 : bgR;
        const bG = edgeRow || gx === cwM1 ? bgG >> 1 : bgG;
        const bB = edgeRow || gx === cwM1 ? bgB >> 1 : bgB;
        const pr = (bR * inv + fr * a) >> 8;
        const pg = (bG * inv + fg * a) >> 8;
        const pb = (bB * inv + fb * a) >> 8;
        buf[base + gx] = (255 << 24) | (pb << 16) | (pg << 8) | pr;
      }
    }
  }

  private compositeBloom() {
    const { W, H, ctx, rawCtx, rawCanvas, bloomA, bloomACtx, bloomB, bloomBCtx } = this;
    rawCtx.putImageData(this.img, 0, 0);

    bloomACtx.imageSmoothingEnabled = true;
    bloomACtx.clearRect(0, 0, bloomA.width, bloomA.height);
    bloomACtx.drawImage(rawCanvas, 0, 0, bloomA.width, bloomA.height);

    bloomBCtx.imageSmoothingEnabled = true;
    bloomBCtx.clearRect(0, 0, bloomB.width, bloomB.height);
    bloomBCtx.drawImage(bloomA, 0, 0, bloomB.width, bloomB.height);

    ctx.globalCompositeOperation = "source-over";
    ctx.globalAlpha = 1;
    ctx.drawImage(rawCanvas, 0, 0);

    ctx.globalCompositeOperation = "lighter";
    ctx.imageSmoothingEnabled = true;
    ctx.globalAlpha = 0.24;
    ctx.drawImage(bloomA, 0, 0, W, H);
    ctx.globalAlpha = 0.14;
    ctx.drawImage(bloomB, 0, 0, W, H);

    ctx.globalCompositeOperation = "source-over";
    ctx.globalAlpha = 1;
  }
}
