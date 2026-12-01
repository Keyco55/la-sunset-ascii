// Interactive LA Day-to-Night Pink Sunset ASCII Engine
// Continuous 56s solar progression:
//   California Afternoon -> Golden Hour -> Extended LA Pink Sunset -> Starry Pier Night -> Dawn
// Features prominent Santa Monica Pier & gradual Ferris Wheel illumination, ocean mirror + glitter,
// interactive ripples, leaping California dolphin, and three swaying California palm silhouettes.

export interface SunsetStats {
  phaseLabel: string;
  sparklesCount: number;
  pierLightPct: number;
  ripplesCount: number;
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
  crownIdx: number;
}

const TAU = Math.PI * 2;
const CYCLE_SEC = 60.0;
const HORIZON = 0.485;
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
  return valueNoise(x, y) * 0.65 + valueNoise(x * 2.04 + 13.7, y * 2.02 + 7.1) * 0.35;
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

// Smooth right-sloping sandy beach cove shoreline
function shoreYAt(u: number): number {
  return 0.828 - 0.068 * smooth((u - 0.38) / 0.56) - 0.01 * Math.sin(u * 4.8);
}

// Low distant Malibu headland kept well left so Ferris Wheel silhouette stands cleanly over horizon
function mountainHeightAt(u: number): number {
  if (u > 0.24) return 0;
  const env = 1 - smooth((u - 0.04) / 0.19);
  const ridge = 0.018 * Math.sin(u * 16.0 + 0.3) + 0.009 * Math.cos(u * 34.0);
  return Math.max(0, (0.022 + ridge) * env);
}

type Rgb = [number, number, number];

function mixRgb(a: Rgb, b: Rgb, t: number): Rgb {
  const c = clamp(t, 0, 1);
  return [lerp(a[0], b[0], c), lerp(a[1], b[1], c), lerp(a[2], b[2], c)];
}

/**
 * Evaluates a single celestial ocean-glitter layer with density- and alpha-continuous fade.
 */
function evalGlintLayer(
  u: number,
  axisU: number,
  waveDx: number,
  pathWidth: number,
  shimmerBase: number,
  strength: number,
): number {
  if (strength <= 0.005) return 0;
  const dist = Math.abs(u - (axisU + waveDx * 0.7));
  const raw = Math.exp(-Math.pow(dist / pathWidth, 2)) * shimmerBase;
  const thresh = lerp(1.02, 0.5, smooth(strength));
  return smooth((raw - thresh) / 0.24) * smooth(strength / 0.3);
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

// Solar keyframe stops [zenith, midHigh, midLow, horizon]
interface SkyPalette {
  z: Rgb;
  mh: Rgb;
  ml: Rgb;
  h: Rgb;
  cloud: Rgb;
  cloudRim: Rgb;
  sandLit: Rgb;
  sandShadow: Rgb;
  palm: Rgb;
  palmRim: Rgb;
}

const PAL_DAY: SkyPalette = {
  z: [36, 122, 224],
  mh: [74, 162, 242],
  ml: [130, 204, 248],
  h: [194, 232, 252],
  cloud: [226, 240, 255],
  cloudRim: [255, 252, 240],
  sandLit: [218, 188, 152],
  sandShadow: [94, 88, 108],
  palm: [26, 48, 36],
  palmRim: [112, 168, 92],
};

const PAL_GOLD: SkyPalette = {
  z: [64, 92, 174],
  mh: [152, 110, 166],
  ml: [246, 154, 134],
  h: [255, 212, 146],
  cloud: [212, 132, 158],
  cloudRim: [255, 216, 162],
  sandLit: [224, 156, 132],
  sandShadow: [78, 46, 74],
  palm: [24, 18, 30],
  palmRim: [218, 142, 114],
};

const PAL_PINK: SkyPalette = {
  z: [52, 24, 94],
  mh: [152, 48, 140],
  ml: [250, 102, 168],
  h: [255, 182, 156],
  cloud: [168, 66, 142],
  cloudRim: [255, 196, 194],
  sandLit: [212, 104, 134],
  sandShadow: [46, 20, 52],
  palm: [14, 5, 22],
  palmRim: [242, 118, 156],
};

const PAL_NIGHT: SkyPalette = {
  z: [9, 12, 34],
  mh: [19, 24, 60],
  ml: [34, 34, 84],
  h: [68, 44, 98],
  cloud: [26, 28, 62],
  cloudRim: [88, 72, 132],
  sandLit: [56, 44, 84],
  sandShadow: [16, 12, 30],
  palm: [8, 6, 18],
  palmRim: [96, 86, 148],
};

const PAL_DAWN: SkyPalette = {
  z: [42, 54, 136],
  mh: [122, 88, 174],
  ml: [224, 138, 186],
  h: [255, 196, 182],
  cloud: [182, 128, 178],
  cloudRim: [255, 216, 204],
  sandLit: [176, 128, 144],
  sandShadow: [54, 40, 74],
  palm: [18, 14, 32],
  palmRim: [196, 144, 168],
};

function blendPalette(a: SkyPalette, b: SkyPalette, t: number): SkyPalette {
  const c = smooth(t);
  return {
    z: mixRgb(a.z, b.z, c),
    mh: mixRgb(a.mh, b.mh, c),
    ml: mixRgb(a.ml, b.ml, c),
    h: mixRgb(a.h, b.h, c),
    cloud: mixRgb(a.cloud, b.cloud, c),
    cloudRim: mixRgb(a.cloudRim, b.cloudRim, c),
    sandLit: mixRgb(a.sandLit, b.sandLit, c),
    sandShadow: mixRgb(a.sandShadow, b.sandShadow, c),
    palm: mixRgb(a.palm, b.palm, c),
    palmRim: mixRgb(a.palmRim, b.palmRim, c),
  };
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

  private pendingCssW = 390;
  private pendingCssH = 490;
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

  private totalRipples = 0;
  private lastSparklesCount = 0;
  private lastPhaseLabel = "afternoon";
  private lastPierLightPct = 0;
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
    this.pendingCssW = canvas.clientWidth || 390;
    this.pendingCssH = canvas.clientHeight || 490;
    this.applyResize();

    const now = performance.now();
    this.startTime = now;
    this.lastFrameTime = now;
    this.fpsTimer = now;
  }

  private initSceneObjects() {
    const rand = mulberry32(20261202);

    this.stars = [];
    for (let i = 0; i < 58; i++) {
      this.stars.push({
        u: rand(),
        v: 0.015 + Math.pow(rand(), 1.2) * 0.42,
        glyph: rand() < 0.28 ? gIdx("✦") : gIdx("·"),
        alpha: 0.42 + rand() * 0.58,
        phase: rand() * TAU,
      });
    }

    const moteGlyphs = ["✦", "*", "·", "·"].map(gIdx);
    this.motes = [];
    for (let i = 0; i < 36; i++) {
      this.motes.push({
        u: rand(),
        v: 0.45 + rand() * 0.48,
        vu: (rand() - 0.52) * 0.012,
        vv: -0.004 + (rand() - 0.5) * 0.007,
        phase: rand() * TAU,
        speed: 1.5 + rand() * 2.4,
        glyph: moteGlyphs[i % moteGlyphs.length],
        warm: rand() < 0.7,
      });
    }

    this.gulls = [
      { u0: 0.36, v0: 0.2, speed: 0.011, phase: 0.4 },
      { u0: 0.41, v0: 0.225, speed: 0.0105, phase: 2.1 },
      { u0: 0.58, v0: 0.17, speed: 0.009, phase: 3.9 },
    ];

    // Iconic 2-palm California grove on right bluff (Tall outer silhouette + curved hero palm)
    this.fronds = [
      // Crown 0: Hero curved palm at (0.815, 0.22)
      { x0: 0.815, y0: 0.22, x1: 0.69, y1: 0.14, x2: 0.57, y2: 0.215, droop: 0.066, lenBias: 0.94, phase: 0.2, crownIdx: 0 },
      { x0: 0.815, y0: 0.225, x1: 0.71, y1: 0.205, x2: 0.62, y2: 0.305, droop: 0.058, lenBias: 0.86, phase: 1.1, crownIdx: 0 },
      { x0: 0.815, y0: 0.215, x1: 0.735, y1: 0.105, x2: 0.65, y2: 0.13, droop: 0.054, lenBias: 0.82, phase: 2.0, crownIdx: 0 },
      { x0: 0.817, y0: 0.21, x1: 0.815, y1: 0.09, x2: 0.75, y2: 0.055, droop: 0.048, lenBias: 0.74, phase: 2.8, crownIdx: 0 },
      { x0: 0.82, y0: 0.218, x1: 0.89, y1: 0.12, x2: 0.96, y2: 0.185, droop: 0.054, lenBias: 0.8, phase: 0.9, crownIdx: 0 },
      { x0: 0.82, y0: 0.228, x1: 0.91, y1: 0.205, x2: 0.99, y2: 0.295, droop: 0.056, lenBias: 0.82, phase: 1.8, crownIdx: 0 },
      { x0: 0.817, y0: 0.23, x1: 0.88, y1: 0.28, x2: 0.95, y2: 0.38, droop: 0.048, lenBias: 0.74, phase: 3.4, crownIdx: 0 },

      // Crown 1: Tallest outer silhouette palm at (0.918, 0.135)
      { x0: 0.918, y0: 0.135, x1: 0.835, y1: 0.075, x2: 0.76, y2: 0.12, droop: 0.046, lenBias: 0.76, phase: 0.5, crownIdx: 1 },
      { x0: 0.918, y0: 0.13, x1: 0.895, y1: 0.04, x2: 0.835, y2: 0.025, droop: 0.04, lenBias: 0.7, phase: 1.4, crownIdx: 1 },
      { x0: 0.92, y0: 0.135, x1: 0.98, y1: 0.085, x2: 1.04, y2: 0.155, droop: 0.044, lenBias: 0.72, phase: 2.3, crownIdx: 1 },
      { x0: 0.92, y0: 0.142, x1: 0.97, y1: 0.17, x2: 1.03, y2: 0.245, droop: 0.042, lenBias: 0.68, phase: 3.1, crownIdx: 1 },
    ];
  }

  public queueResize(cssWidth: number, cssHeight: number) {
    this.pendingCssW = Math.max(1, cssWidth);
    this.pendingCssH = Math.max(1, cssHeight);
  }

  private applyResize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const W = Math.max(1, Math.round(this.pendingCssW * dpr));
    const H = Math.max(1, Math.round(this.pendingCssH * dpr));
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

    const targetCols = clamp(Math.round(this.pendingCssW / 4.2), 76, 114);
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

  public setProgress(progress: number) {
    this.targetProgress = clamp(progress, 0, 1);
  }

  public setDragging(active: boolean) {
    this.dragging = active;
    if (active) this.lastInteract = performance.now() / 1000;
  }

  public panBy(dxFrac: number, dyFrac: number) {
    this.userPanX = clamp(this.userPanX + dxFrac, -0.22, 0.22);
    this.userPanY = clamp(this.userPanY + dyFrac, -0.1, 0.1);
    this.velPanX = dxFrac * 0.45;
    this.velPanY = dyFrac * 0.45;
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

  public tapAt(u: number, v: number) {
    const horizonScreen = HORIZON + this.userPanY * 0.22;
    if (v >= horizonScreen - 0.02 && v <= shoreYAt(u) + 0.04) {
      this.spawnRipple(clamp(u, 0.06, 0.94), clamp(v, HORIZON + 0.015, shoreYAt(u) - 0.015), 1.05);
      this.totalRipples += 1;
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

  /**
   * Additive-safe overlay paint for stars, fireflies & water light reflections so bright twilight skies never get darkened.
   */
  private paintLightCell(
    col: number,
    row: number,
    depth: number,
    glyph: number,
    lr: number,
    lg: number,
    lb: number,
    glow = 0,
    wash = 0.36,
  ) {
    if (col < 0 || col >= this.cols || row < 0 || row >= this.rows) return;
    const k = row * this.cols + col;
    if (depth > this.depthBuf[k]) return;
    const hasBg = this.glyphBuf[k] >= 0;
    const r = hasBg ? clamp(Math.max(lr, this.rBuf[k] + lr * 0.68), 0, 255) : lr;
    const g = hasBg ? clamp(Math.max(lg, this.gBuf[k] + lg * 0.68), 0, 255) : lg;
    const b = hasBg ? clamp(Math.max(lb, this.bBuf[k] + lb * 0.68), 0, 255) : lb;
    this.paintCell(col, row, depth, glyph, r, g, b, glow, wash);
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
    return {
      phaseLabel: this.lastPhaseLabel,
      sparklesCount: this.lastSparklesCount,
      pierLightPct: this.lastPierLightPct,
      ripplesCount: this.totalRipples,
      timeSec: nowSec,
      fps: this.fps,
    };
  }

  public render(timestamp: number): SunsetStats {
    this.applyResize();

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

    // Quick cinematic opening reveal inside first ~3.2s so sunny afternoon is crisp immediately
    const sceneReveal = smooth(bp / 0.25 + nowSec * 0.18);
    const horizonV = HORIZON + this.userPanY * 0.22;

    // -------------------------------------------------------------------------
    // Solar Cycle State across 60s seamless loop (ultra brief day -> long dusk & night):
    //   0..2.8s  : Brief Sunny LA Afternoon intro
    //   2.8..7.8s: Golden Hour Descent (transitions to Pink Dusk as mist veil lifts!)
    //   7.8..34.5s: Extended 26.7s LA Pink Sunset + Pier & Wheel gradual ignition!
    //   34.5..55s: Extended 20.5s Starry Bay Night + Crescent Moon + Shooting Star
    //   55..60s  : Soft Dawn looping seamlessly back to Daylight
    // -------------------------------------------------------------------------
    const ct = nowSec % CYCLE_SEC;
    let pal: SkyPalette;
    let phaseLabel: string;
    let sunVNorm = 0.2;
    let sunAlpha = 1.0;
    let sunBeamAmp = 0.22;
    let sunGlitter = 0.78;
    let moonGlitter = 0.0;
    let starAlpha = 0.0;
    let moonAlpha = 0.0;
    let duskPower = 0.0; // gradual pier boardwalk + Ferris wheel lighting

    if (ct < 2.8) {
      const f = ct / 2.8;
      pal = blendPalette(PAL_DAY, PAL_GOLD, f * 0.22);
      phaseLabel = "afternoon";
      sunVNorm = lerp(0.19, 0.25, f);
      sunAlpha = 1.0;
      sunBeamAmp = lerp(0.18, 0.2, f);
      sunGlitter = lerp(0.78, 0.86, smooth(f));
      moonGlitter = 0.0;
      duskPower = 0.0;
    } else if (ct < 7.8) {
      const f = (ct - 2.8) / 5.0;
      pal = blendPalette(PAL_DAY, PAL_GOLD, 0.22 + 0.78 * f);
      phaseLabel = "golden hour";
      sunVNorm = lerp(0.25, 0.4, smooth(f));
      sunAlpha = 1.0;
      sunBeamAmp = lerp(0.2, 0.46, smooth(f));
      sunGlitter = lerp(0.86, 1.0, smooth(f));
      moonGlitter = 0.0;
      duskPower = smooth((f - 0.25) / 0.75) * 0.34;
    } else if (ct < 34.5) {
      const f = (ct - 7.8) / 26.7;
      const inPink = smooth(f / 0.2);
      const towardNight = smooth((f - 0.7) / 0.3);
      pal = blendPalette(blendPalette(PAL_GOLD, PAL_PINK, inPink), PAL_NIGHT, towardNight * 0.52);
      phaseLabel = "pink sunset";
      sunVNorm = lerp(0.4, horizonV + 0.055, f);
      sunAlpha = clamp(1 - smooth((sunVNorm - (horizonV - 0.01)) / 0.06), 0, 1);
      sunBeamAmp = lerp(0.46, 0.0, smooth((f - 0.5) / 0.45));
      // Solar glitter gradually thins out while lunar glitter swells across the late-sunset overlap
      sunGlitter = 1 - smooth((f - 0.56) / 0.4);
      starAlpha = smooth((f - 0.54) / 0.46) * 0.65;
      moonAlpha = smooth((f - 0.6) / 0.4) * 0.62;
      moonGlitter = smooth((f - 0.62) / 0.38) * 0.62;
      // Smooth progressive illumination of Santa Monica Pier & Pacific Wheel
      duskPower = lerp(0.34, 0.98, smooth(f / 0.78));
    } else if (ct < 55.0) {
      const f = (ct - 34.5) / 20.5;
      pal = blendPalette(PAL_PINK, PAL_NIGHT, 0.52 + 0.48 * smooth(f / 0.2));
      phaseLabel = "starry night";
      sunVNorm = horizonV + 0.055 + 0.035 * smooth(f / 0.2);
      sunAlpha = 0.0;
      sunBeamAmp = 0.0;
      sunGlitter = 0.0;
      starAlpha = 0.65 + 0.35 * smooth(f / 0.2);
      moonAlpha = 0.62 + 0.38 * smooth(f / 0.22);
      // Moonlight shimmer peaks gently in early night then dissolves smoothly into calm deep-night sea
      moonGlitter = (0.62 + 0.06 * smooth(f / 0.24)) * (1 - smooth((f - 0.24) / 0.56));
      duskPower = lerp(0.98, 1.0, smooth(f / 0.15));
    } else {
      const f = (ct - 55.0) / 5.0;
      const toDawn = smooth(f / 0.5);
      const toDay = smooth((f - 0.5) / 0.5);
      pal = blendPalette(blendPalette(PAL_NIGHT, PAL_DAWN, toDawn), PAL_DAY, toDay);
      phaseLabel = f < 0.6 ? "dawn" : "afternoon";
      sunVNorm = lerp(horizonV + 0.09, 0.19, smooth(f));
      sunAlpha = smooth((f - 0.35) / 0.5);
      sunBeamAmp = 0.18 * toDay;
      sunGlitter = 0.78 * smooth((f - 0.42) / 0.58);
      moonGlitter = 0.0;
      starAlpha = 1 - smooth(f / 0.55);
      moonAlpha = 1 - smooth(f / 0.45);
      duskPower = clamp(1 - smooth(f / 0.65), 0, 1);
    }

    this.lastPhaseLabel = phaseLabel;
    this.lastPierLightPct = duskPower * 100;

    const zoom = this.userZoom;
    const breeze = Math.sin(nowSec * 1.15) * 0.011 + Math.cos(nowSec * 0.72) * 0.005;

    const sunU = 0.52 + this.userPanX * 0.05;
    const sunV = sunVNorm + this.userPanY * 0.16;
    const moonU = 0.58 + this.userPanX * 0.03;
    const moonV = 0.15 + this.userPanY * 0.1;

    const sunColorCore: Rgb = mixRgb([255, 252, 232], [255, 212, 168], smooth((sunVNorm - 0.25) / 0.25));
    const sunColorHalo: Rgb = mixRgb([255, 238, 198], [255, 134, 178], smooth((sunVNorm - 0.25) / 0.25));

    const evalSkyAt = (su: number, sv: number): [Rgb, number] => {
      const ny = clamp(sv / Math.max(0.01, horizonV), 0, 1);
      let col: Rgb;
      if (ny < 0.26) col = mixRgb(pal.z, pal.mh, ny / 0.26);
      else if (ny < 0.62) col = mixRgb(pal.mh, pal.ml, (ny - 0.26) / 0.36);
      else col = mixRgb(pal.ml, pal.h, (ny - 0.62) / 0.38);

      // Soft drifting Pacific clouds tinted cleanly by current solar palette
      if (sv < horizonV - 0.015) {
        const cWarp = fbm(su * 3.6 - nowSec * 0.011, sv * 10.5 + 1.2);
        const streaks = smooth((cWarp - 0.44) / 0.27);
        const altFade = smooth(sv / 0.11) * (1 - smooth((sv - horizonV * 0.82) / (horizonV * 0.16)));
        const sunNear = sunAlpha * Math.exp(-Math.pow((su - sunU) * aspect * 2.0, 2));
        const cTint = mixRgb(pal.cloud, pal.cloudRim, 0.25 + 0.75 * sunNear);
        col = mixRgb(col, cTint, streaks * altFade * 0.58);
      }

      // Solar radial bloom + crisp setting Sun orb
      let sunCore = 0;
      if (sunAlpha > 0.01) {
        const ds = Math.hypot((su - sunU) * aspect, sv - sunV);
        const wideHalo = Math.exp(-(ds * ds) * 10.5) * sunAlpha;
        const tightGlow = Math.exp(-(ds * ds) * 115.0) * sunAlpha;
        col = [
          clamp(col[0] + wideHalo * sunColorHalo[0] * 0.34 + tightGlow * 120, 0, 255),
          clamp(col[1] + wideHalo * sunColorHalo[1] * 0.28 + tightGlow * 92, 0, 255),
          clamp(col[2] + wideHalo * sunColorHalo[2] * 0.22 + tightGlow * 62, 0, 255),
        ];

        const sunR = 0.044;
        if (ds < sunR) {
          const rimSoft = (1 - smooth((ds - sunR * 0.72) / (sunR * 0.28))) * sunAlpha;
          sunCore = rimSoft;
          const orbRgb = mixRgb(sunColorHalo, sunColorCore, Math.pow(clamp(1 - ds / sunR, 0, 1), 0.52));
          col = mixRgb(col, orbRgb, rimSoft);
        }
        sunCore = Math.max(sunCore, tightGlow * 0.42);
      }

      // Crescent Moon in Starry Night sky!
      if (moonAlpha > 0.01 && sv < horizonV - 0.05) {
        const dm = Math.hypot((su - moonU) * aspect, sv - moonV);
        const dmCut = Math.hypot((su - (moonU + 0.014)) * aspect, sv - (moonV - 0.008));
        const moonHalo = Math.exp(-(dm * dm) * 48.0) * moonAlpha;
        col = [
          clamp(col[0] + moonHalo * 92, 0, 255),
          clamp(col[1] + moonHalo * 84, 0, 255),
          clamp(col[2] + moonHalo * 128, 0, 255),
        ];
        if (dm < 0.029 && dmCut > 0.025) {
          col = mixRgb(col, [255, 242, 232], moonAlpha * 0.95);
          sunCore = Math.max(sunCore, moonAlpha * 0.75);
        }
      }

      return [col, sunCore];
    };

    // Leaping California Dolphin every ~6.5s
    const dolphinCycle = nowSec % 6.5;
    const dolphinActive = sceneReveal > 0.5 && dolphinCycle < 1.65;
    if (dolphinActive && dolphinCycle < 0.2 && nowSec - this.lastDolphinExitStamp > 3.5) {
      this.lastDolphinExitStamp = nowSec;
      this.spawnRipple(0.49 + this.userPanX * 0.07, horizonV + 0.06, 0.92);
      this.totalRipples += 1;
    }
    if (dolphinActive && dolphinCycle > 1.46 && nowSec - this.lastDolphinEntryStamp > 3.5) {
      this.lastDolphinEntryStamp = nowSec;
      this.spawnRipple(0.59 + this.userPanX * 0.07, horizonV + 0.07, 1.05);
      this.totalRipples += 1;
    }

    let sparkleCount = 0;

    // -------------------------------------------------------------------------
    // PASS A: Continuous Sky / Ocean Mirror / Shoreline Cove Shader
    // -------------------------------------------------------------------------
    for (let row = 0; row < rows; row++) {
      const vRaw = (row + 0.5) / rows;
      const v = 0.5 + (vRaw - 0.5) / zoom;

      for (let col = 0; col < cols; col++) {
        const uRaw = (col + 0.5) / cols;
        const u = 0.5 + (uRaw - 0.5) / zoom;

        let beamBoost = 0;
        if (sunBeamAmp > 0.02) {
          const rayProj = (u - sunU) * 0.78 - (v - sunV) * 0.62;
          const beamSin =
            (0.5 + 0.5 * Math.sin(rayProj * 30.0 + 1.1 + nowSec * 0.12)) *
            (0.5 + 0.5 * Math.sin(rayProj * 58.0 - 0.4));
          const rayFade =
            smooth((beamSin - 0.34) / 0.48) *
            Math.exp(-Math.pow(Math.hypot((u - sunU) * 0.8, (v - sunV) * 0.5) * 1.3, 2));
          beamBoost = rayFade * sunBeamAmp * sceneReveal;
        }

        const shoreV = shoreYAt(u - this.userPanX * 0.09) + this.userPanY * 0.22;

        if (v < horizonV) {
          const mU = u - this.userPanX * 0.03;
          const mH = mountainHeightAt(mU) * sceneReveal;
          if (mH > 0 && v >= horizonV - mH) {
            const ridgeTint = mixRgb(pal.palm, pal.h, 0.16);
            this.paintCell(
              col,
              row,
              900,
              gIdx(v > horizonV - mH + 0.008 ? ":" : "·"),
              (ridgeTint[0] + beamBoost * 75) * sceneReveal,
              (ridgeTint[1] + beamBoost * 50) * sceneReveal,
              (ridgeTint[2] + beamBoost * 58) * sceneReveal,
              0,
              0.32,
            );
            continue;
          }

          const [skyCol, sunBright] = evalSkyAt(u, v);
          // Delicate horizon mist softening transition between sea & sky
          const horizonMist = Math.exp(-Math.pow((horizonV - v) / 0.022, 2)) * 0.18;
          const mistedCol = mixRgb(skyCol, pal.h, horizonMist);
          const dither = hash2(col * 0.7 + Math.floor(nowSec * 3) * 0.01, row) * 0.14;
          const lum = (mistedCol[0] * 0.3 + mistedCol[1] * 0.45 + mistedCol[2] * 0.25) / 255;
          const skyG =
            sunBright > 0.65
              ? gIdx("@")
              : sunBright > 0.32
                ? gIdx("#")
                : SKY_GLYPHS[clamp(Math.floor((lum * 0.85 + dither) * (SKY_GLYPHS.length - 1)), 1, SKY_GLYPHS.length - 2)];

          const r = clamp(mistedCol[0] + beamBoost * sunColorHalo[0] * 0.62, 0, 255) * sceneReveal;
          const g = clamp(mistedCol[1] + beamBoost * sunColorHalo[1] * 0.5, 0, 255) * sceneReveal;
          const b = clamp(mistedCol[2] + beamBoost * sunColorHalo[2] * 0.48, 0, 255) * sceneReveal;
          this.paintCell(col, row, 1000, skyG, r, g, b, sunBright > 0.42 ? sunBright * 0.34 * sceneReveal : 0, 0.42);
        } else if (v < shoreV) {
          const waterDepth = clamp((v - horizonV) / Math.max(0.05, shoreV - horizonV), 0, 1);
          const freqScale = 1.0 + (1.0 - waterDepth) * 2.1;
          const wave1 = Math.sin(v * 150 * freqScale - nowSec * 2.6 + u * 18);
          const wave2 = Math.cos(u * 40 + v * 90 - nowSec * 1.9);
          const waveDx = (0.012 * wave1 + 0.007 * wave2) * (0.25 + 0.75 * waterDepth);

          const refV = clamp(horizonV - (v - horizonV) * 0.88, 0.02, horizonV - 0.005);
          const [refCol] = evalSkyAt(u + waveDx, refV);

          const trough = 0.52 + 0.42 * (0.5 + 0.5 * wave1);
          let wRgb: Rgb = [
            refCol[0] * (0.54 + 0.34 * trough),
            refCol[1] * (0.46 + 0.34 * trough),
            refCol[2] * (0.64 + 0.28 * trough) + 12,
          ];

          // Continuous dual-layer sun & moon glitter (zero abrupt cutoffs!)
          const pathWidth = 0.036 + waterDepth * 0.21;
          const sparkWave =
            (0.5 + 0.5 * Math.sin(u * 96 + nowSec * 4.0 + v * 46)) *
            (0.5 + 0.5 * Math.cos(v * 138 - nowSec * 3.5 - u * 31));
          const jitter = hash2(col * 3 + Math.floor(nowSec * 7), row * 5);
          const shimmerBase = sparkWave * 0.85 + jitter * 0.35;

          const sunGlint = evalGlintLayer(u, sunU, waveDx, pathWidth, shimmerBase, sunGlitter);
          const moonGlint = evalGlintLayer(u, moonU, waveDx, pathWidth, shimmerBase, moonGlitter);
          const glintTotal = clamp(sunGlint + moonGlint, 0, 1);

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
          const surfDist2 = shoreV - v - 0.028 - 0.005 * Math.cos(u * 21 - nowSec * 1.5);
          const surfMask = Math.max(
            Math.exp(-Math.pow(surfDist / 0.012, 2)) * (0.62 + 0.38 * Math.sin(u * 18 + nowSec * 2.2)),
            Math.exp(-Math.pow(surfDist2 / 0.01, 2)) * 0.46,
          );

          const isSparkle = glintTotal > 0.28;
          const isHighRipple = rippleStrength > 0.26;
          if (isSparkle) sparkleCount++;

          let glyph = WATER_GLYPHS[clamp(Math.floor((0.25 + trough * 0.55) * 4), 1, 5)];
          if (isSparkle) {
            glyph = glintTotal > 0.62 ? gIdx("✦") : gIdx("*");
          } else if (isHighRipple) {
            glyph = rippleStrength > 0.6 ? gIdx("*") : gIdx("~");
            wRgb = mixRgb(wRgb, pal.h, clamp(rippleStrength, 0, 0.92));
          } else if (surfMask > 0.36) {
            glyph = surfMask > 0.64 ? gIdx("~") : gIdx("-");
            wRgb = mixRgb(wRgb, mixRgb(pal.h, [255, 248, 252], 0.45), clamp((surfMask - 0.28) * 0.85, 0, 0.78));
          }

          if (glintTotal > 0.005) {
            const sunGlintCol = mixRgb(sunColorCore, sunColorHalo, 0.35);
            const moonGlintCol: Rgb = [214, 224, 255];
            const glintSum = sunGlint + moonGlint;
            const glintRgb = mixRgb(sunGlintCol, moonGlintCol, glintSum > 0.001 ? moonGlint / glintSum : 0);
            wRgb = mixRgb(wRgb, glintRgb, glintTotal * 0.94);
          }

          const r = clamp(wRgb[0] + beamBoost * sunColorHalo[0] * 0.5, 0, 255) * sceneReveal;
          const g = clamp(wRgb[1] + beamBoost * sunColorHalo[1] * 0.42, 0, 255) * sceneReveal;
          const b = clamp(wRgb[2] + beamBoost * sunColorHalo[2] * 0.42, 0, 255) * sceneReveal;
          const glintGlow = 0.34 * glintTotal * sceneReveal;
          const rippleGlow = isHighRipple ? 0.28 * sceneReveal : 0;
          const glow = Math.max(glintGlow, rippleGlow);
          this.paintCell(col, row, 900, glyph, r, g, b, glow, 0.36);
        } else {
          // Coastal sandy cove adapted cleanly to solar time + right bluff palm shadow
          const coveDepth = clamp((v - shoreV) / (1 - shoreV), 0, 1);
          const wetSand = Math.exp(-Math.pow((v - shoreV) / 0.044, 2));
          const patchNoise = fbm(u * 11.5, v * 15.0);

          let sandCol = mixRgb(pal.sandLit, pal.sandShadow, smooth((patchNoise - 0.36) / 0.45) * 0.45 + coveDepth * 0.34);
          if (wetSand > 0.14) {
            sandCol = mixRgb(sandCol, pal.ml, wetSand * 0.58);
          }

          const palmShadowX = 0.83 - (v - shoreV) * 0.14 + this.userPanX * 0.12;
          const dTrunkShadow = Math.abs(u - palmShadowX) / 0.1;
          const dCanopyShadow = Math.hypot((u - (0.78 + this.userPanX * 0.12)) * 1.4, (v - 0.87) * 3.8);
          // Wide foreground shade cast by hero parasol & beach loungers across lower-left sand
          const pSpotX = 0.3 + this.userPanX * 0.11;
          const pSpotV = shoreV + 0.108 + this.userPanY * 0.22;
          const dParasolShadow = Math.hypot((u - pSpotX) / 0.185, (v - pSpotV) / 0.052);
          const shadowAmount = clamp(
            Math.max(
              Math.exp(-(dTrunkShadow * dTrunkShadow) * 2.2) * 0.58,
              Math.exp(-(dCanopyShadow * dCanopyShadow) * 2.6) * 0.65,
              Math.exp(-(dParasolShadow * dParasolShadow) * 2.4) * 0.52,
            ) * (0.4 + 0.6 * sunAlpha),
            0,
            0.75,
          );
          sandCol = mixRgb(sandCol, pal.palm, shadowAmount);

          const tex = hash2(col * 1.3, row * 2.1);
          const gChar =
            wetSand > 0.5
              ? gIdx("~")
              : patchNoise > 0.6 && tex > 0.58
                ? gIdx("*")
                : SHORE_GLYPHS[clamp(Math.floor((tex * 0.55 + (1 - shadowAmount) * 0.45) * (SHORE_GLYPHS.length - 1)), 0, SHORE_GLYPHS.length - 1)];

          const r = clamp(sandCol[0] + beamBoost * sunColorHalo[0] * 0.4, 0, 255) * sceneReveal;
          const g = clamp(sandCol[1] + beamBoost * sunColorHalo[1] * 0.32, 0, 255) * sceneReveal;
          const b = clamp(sandCol[2] + beamBoost * sunColorHalo[2] * 0.34, 0, 255) * sceneReveal;
          this.paintCell(col, row, 850, gChar, r, g, b, 0, 0.34 * (1 - shadowAmount * 0.55));
        }
      }
    }

    // -------------------------------------------------------------------------
    // PASS B: Twinkling Stars (fade cleanly in at Dusk -> Starry Night) & Daylight Gulls
    // -------------------------------------------------------------------------
    if (starAlpha > 0.02) {
      for (let i = 0; i < this.stars.length; i++) {
        const s = this.stars[i];
        const su = s.u + this.userPanX * 0.015;
        const sv = s.v + this.userPanY * 0.08;
        if (sv >= horizonV - 0.03) continue;
        const col = Math.floor(su * cols);
        const row = Math.floor(sv * rows);
        if (col < 0 || col >= cols || row < 0 || row >= rows) continue;
        const tw = 0.42 + 0.58 * Math.sin(nowSec * 1.8 + s.phase);
        const lum = s.alpha * tw * starAlpha;
        if (lum < 0.25) continue;
        const sk = row * cols + col;
        const bgLum =
          this.glyphBuf[sk] >= 0 ? (this.rBuf[sk] * 0.3 + this.gBuf[sk] * 0.45 + this.bBuf[sk] * 0.25) / 255 : 0;
        const skyContrast = smooth((lum - bgLum * 0.72) / 0.36);
        if (skyContrast <= 0.04) continue;
        const starMul = lum * skyContrast;
        this.paintLightCell(col, row, 940, s.glyph, 245 * starMul, 232 * starMul, 255 * starMul, lum > 0.68 ? 0.28 * skyContrast : 0, 0.35);

        // Mirrored faint star sparkles on calm night water (smooth luminance-safe fade)
        if (i % 3 === 0 && lum > 0.45) {
          const refV = horizonV + (horizonV - sv) * 0.65;
          if (refV < shoreYAt(su)) {
            const refMul = lum * smooth((lum - 0.45) / 0.3) * skyContrast * 0.55;
            if (refMul > 0.06) {
              this.paintLightCell(col, Math.round(refV * rows), 890, gIdx("·"), 210 * refMul, 220 * refMul, 255 * refMul, 0.1 * refMul, 0.35);
            }
          }
        }
      }
    }

    const gullVis = clamp(1 - smooth((starAlpha - 0.15) / 0.5), 0, 1) * sceneReveal;
    if (gullVis > 0.15) {
      for (let gi = 0; gi < this.gulls.length; gi++) {
        const gull = this.gulls[gi];
        const gu = ((gull.u0 + nowSec * gull.speed) % 1.15) - 0.08 + this.userPanX * 0.05;
        const gv = gull.v0 + Math.sin(nowSec * 1.4 + gull.phase) * 0.008 + this.userPanY * 0.16;
        const flap = Math.sin(nowSec * 5.2 + gull.phase);
        const col = Math.round(gu * cols);
        const row = Math.round(gv * rows);
        this.paintCell(col, row, 780, gIdx("·"), pal.palm[0] * gullVis, pal.palm[1] * gullVis, pal.palm[2] * gullVis, 0, 0.15);
        const wingRow = flap > 0.2 ? row - 1 : flap < -0.2 ? row + 1 : row;
        this.paintCell(col - 1, wingRow, 780, gIdx(flap >= 0 ? "\\" : "/"), pal.palm[0] * gullVis, pal.palm[1] * gullVis, pal.palm[2] * gullVis, 0, 0.15);
        this.paintCell(col + 1, wingRow, 780, gIdx(flap >= 0 ? "/" : "\\"), pal.palm[0] * gullVis, pal.palm[1] * gullVis, pal.palm[2] * gullVis, 0, 0.15);
      }
    }

    // -------------------------------------------------------------------------
    // PASS C: Hero Santa Monica Pier & Large Gradually-Illuminated Pacific Wheel
    // -------------------------------------------------------------------------
    const pShiftX = this.userPanX * 0.04;
    const deckEndU = 0.44 + pShiftX;
    const deckV = horizonV - 0.006;
    const pierSteel = mixRgb(pal.palm, [48, 34, 68], 0.35);
    const steelRim = mixRgb(pal.palmRim, [188, 174, 212], 0.35);

    // Prominent 2-row thick boardwalk pier deck stretching out across the bay
    this.drawSegmentUV(0, deckV, deckEndU, deckV, 0.005, 720, gIdx("="), pierSteel, steelRim, sunU, sceneReveal, 0.16);
    this.drawSegmentUV(0, deckV + 0.005, deckEndU, deckV + 0.005, 0.003, 721, gIdx("-"), pierSteel, pierSteel, sunU, sceneReveal, 0.14);

    // Perspective wooden boardwalk pilings & gradually glowing pier lamps (turn on shore -> pier tip!)
    for (let p = 0; p < 12; p++) {
      const pu = 0.018 + p * 0.036 + pShiftX;
      if (pu < 0 || pu > deckEndU) continue;
      this.drawSegmentUV(pu, deckV + 0.004, pu, horizonV + 0.008, 0.0025, 722, gIdx("|"), pierSteel, pierSteel, sunU, sceneReveal, 0.12);

      // Pier boardwalk streetlamp post + gradual amber bulb ignition
      const lampOn = smooth((duskPower - p * 0.035) / 0.28);
      const pc = Math.round(pu * cols);
      const pr = Math.round((deckV - 0.009) * rows);
      this.paintCell(pc, pr + 1, 719, gIdx("|"), pierSteel[0] * sceneReveal, pierSteel[1] * sceneReveal, pierSteel[2] * sceneReveal, 0, 0.14);
      if (lampOn > 0.05) {
        const amb: Rgb = [255, 212, 128];
        this.paintLightCell(pc, pr, 716, gIdx(lampOn > 0.6 ? "✦" : "·"), amb[0] * lampOn * sceneReveal, amb[1] * lampOn * sceneReveal, amb[2] * lampOn * sceneReveal, 0.34 * lampOn * sceneReveal, 0.36);
        // Water column reflection beneath lit pier streetlamp
        const refV = horizonV + 0.025;
        if (refV < shoreYAt(pu)) {
          const wOff = Math.round(Math.sin(nowSec * 3.1 + p) * 0.5);
          this.paintLightCell(pc + wOff, Math.round(refV * rows), 885, gIdx("~"), amb[0] * lampOn * 0.5, amb[1] * lampOn * 0.5, amb[2] * lampOn * 0.5, 0.14 * lampOn, 0.3);
        }
      }
    }

    // Small classic Santa Monica Pier arcade roof / archway silhouette near pier entrance (u = 0.05..0.11)
    this.drawSegmentUV(0.035 + pShiftX, deckV - 0.015, 0.095 + pShiftX, deckV - 0.015, 0.004, 719, gIdx("="), pierSteel, steelRim, sunU, sceneReveal, 0.14);
    this.drawSegmentUV(0.042 + pShiftX, deckV - 0.005, 0.088 + pShiftX, deckV - 0.005, 0.004, 719, gIdx("#"), pierSteel, steelRim, sunU, sceneReveal, 0.14);
    if (duskPower > 0.15) {
      for (let al = 0; al < 4; al++) {
        const au = 0.044 + al * 0.015 + pShiftX;
        const lit = smooth((duskPower - 0.12 - al * 0.06) / 0.35);
        if (lit > 0.05) {
          this.paintCell(Math.round(au * cols), Math.round((deckV - 0.012) * rows), 717, gIdx("·"), 255 * lit, 198 * lit, 134 * lit, 0.22 * lit, 0.32);
        }
      }
    }

    // HERO PACIFIC WHEEL (2.2x bigger & aspect-balanced so spokes, hub & gondolas are unmistakable!)
    const wRU = clamp(0.145, 0.11, 0.165);
    const wRV = wRU * aspect;
    const wU = 0.255 + pShiftX;
    const wV = deckV - wRV - 0.01;
    const rot = nowSec * 0.22;

    // A-frame heavy steel towers resting solidly on boardwalk pier deck
    this.drawSegmentUV(wU - wRU * 0.42, deckV, wU, wV, 0.003, 720, gIdx("/"), pierSteel, steelRim, sunU, sceneReveal, 0.14);
    this.drawSegmentUV(wU + wRU * 0.42, deckV, wU, wV, 0.003, 720, gIdx("\\"), pierSteel, steelRim, sunU, sceneReveal, 0.14);

    // Inner & Outer Wheel LED colors (iconic Santa Monica Rainbow Sunset LEDs!)
    const ledColors: Rgb[] = [
      [255, 96, 178], // Hot Flamingo Pink
      [255, 206, 114], // Warm Gold
      [218, 122, 255], // Orchid Violet
      [112, 224, 255], // Laguna Cyan
    ];

    // 12 rotating steel spokes + chasing inner LED wave
    for (let sp = 0; sp < 12; sp++) {
      const ang = (sp / 12) * TAU + rot;
      const ex = wU + Math.cos(ang) * wRU;
      const ey = wV + Math.sin(ang) * wRV;
      const spokeOn = smooth((duskPower - 0.16 - sp * 0.025) / 0.28);
      const wave = 0.55 + 0.45 * Math.sin(nowSec * 3.0 - sp * 0.55);
      const led = ledColors[sp % ledColors.length];
      const spokeCol = mixRgb(pierSteel, led, spokeOn * (0.45 + 0.45 * wave));
      const spokeRim = mixRgb(steelRim, [255, 242, 226], spokeOn * 0.7);
      const spokeGlyph =
        Math.abs(Math.cos(ang)) > 0.86
          ? gIdx("-")
          : Math.abs(Math.sin(ang)) > 0.86
            ? gIdx("|")
            : Math.sin(ang * 2) > 0
              ? gIdx("\\")
              : gIdx("/");
      this.drawSegmentUV(wU, wV, ex, ey, 0.0012, 718, spokeGlyph, spokeCol, spokeRim, sunU, sceneReveal, 0.18 + spokeOn * 0.16);
    }

    // Inner bracing ring (0.64 * R) + Outer double rim & 12 illuminated Passenger Gondolas!
    const ringPoints = 48;
    for (let ri = 0; ri < ringPoints; ri++) {
      const ang = (ri / ringPoints) * TAU + rot;
      // Inner steel ring
      const ix = wU + Math.cos(ang) * wRU * 0.64;
      const iy = wV + Math.sin(ang) * wRV * 0.64;
      const innerLit = smooth((duskPower - 0.12) / 0.35);
      const inLed = ledColors[(ri + 1) % ledColors.length];
      const inCol = mixRgb(pierSteel, inLed, innerLit * 0.65);
      this.paintCell(Math.round(ix * cols), Math.round(iy * rows), 716, gIdx("·"), inCol[0], inCol[1], inCol[2], innerLit * 0.12, 0.22);

      // Outer structural rim & perimeter lights
      const rx = wU + Math.cos(ang) * wRU;
      const ry = wV + Math.sin(ang) * wRV;
      const col = Math.round(rx * cols);
      const row = Math.round(ry * rows);
      const isGondola = ri % 4 === 0;
      const gondolaSeq = (ri / 4) / 12;
      const podOn = smooth((duskPower - 0.22 - gondolaSeq * 0.32) / 0.28);
      const pulse = 0.65 + 0.35 * Math.sin(nowSec * 2.8 - ri * 0.4);
      const podColor = ledColors[Math.floor(ri / 4) % ledColors.length];
      const rimColor = isGondola
        ? mixRgb(pierSteel, mixRgb(podColor, [255, 248, 232], pulse * 0.42), 0.12 + 0.88 * podOn)
        : mixRgb(steelRim, podColor, podOn * 0.72);

      this.paintCell(
        col,
        row,
        712,
        isGondola ? (podOn > 0.5 ? gIdx("◈") : gIdx("#")) : gIdx("o"),
        rimColor[0] * sceneReveal,
        rimColor[1] * sceneReveal,
        rimColor[2] * sceneReveal,
        isGondola ? podOn * 0.42 * pulse * sceneReveal : podOn * 0.14 * sceneReveal,
        0.24 + podOn * 0.22,
      );

      // Hanging gondola car silhouette directly beneath outer vertex
      if (isGondola) {
        const gRow = row + 1;
        this.paintCell(
          col,
          gRow,
          713,
          gIdx("o"),
          rimColor[0] * 0.88 * sceneReveal,
          rimColor[1] * 0.88 * sceneReveal,
          rimColor[2] * 0.88 * sceneReveal,
          podOn * 0.25 * sceneReveal,
          0.22,
        );
      }

      // Rich Ocean Mirror Reflection of Pacific Wheel LEDs directly underneath pier!
      if ((isGondola || ri % 2 === 0) && ry < horizonV && podOn > 0.08) {
        const refY = horizonV + (horizonV - ry) * 0.82;
        if (refY < shoreYAt(rx)) {
          const wWave = 0.011 * Math.sin(refY * 140 - nowSec * 2.8 + ri);
          const rCol = Math.round((rx + wWave) * cols);
          const rRow = Math.round(refY * rows);
          const refFade = (1 - (refY - horizonV) / 0.3) * podOn * (isGondola ? 0.78 : 0.42);
          this.paintLightCell(
            rCol,
            rRow,
            880,
            gIdx(pulse > 0.75 ? "*" : "~"),
            podColor[0] * refFade,
            podColor[1] * refFade,
            podColor[2] * refFade,
            refFade * 0.26,
            0.38,
          );
        }
      }
    }

    // Periodic Diagonal Shooting Star across starry sky
    if (starAlpha > 0.35) {
      const meteorCycle = (nowSec + 3.0) % 10.5;
      if (meteorCycle <= 1.2) {
        const mu = meteorCycle / 1.2;
        const headU = 0.22 + mu * 0.56 + this.userPanX * 0.03;
        const headV = 0.08 + mu * 0.14 + this.userPanY * 0.08;
        const env = Math.sin(mu * Math.PI) * starAlpha;
        for (let tail = 0; tail < 9; tail++) {
          const mc = Math.round(headU * cols) - tail;
          const mr = Math.round(headV * rows) - Math.floor(tail * 0.35);
          if (mc < 0 || mc >= cols || mr < 0 || mr >= rows) continue;
          const fade = (1 - tail / 9) * env;
          this.paintCell(mc, mr, 930, tail === 0 ? gIdx("✦") : tail < 4 ? gIdx("*") : gIdx("·"), 255 * fade, 232 * fade, 248 * fade, tail === 0 ? 0.38 * fade : 0.12 * fade, 0.35);
        }
      }
    }

    // Center Pacific Wheel hub sunburst
    const hubOn = smooth((duskPower - 0.15) / 0.3);
    const hubCol = mixRgb(steelRim, [255, 224, 178], hubOn);
    this.paintCell(Math.round(wU * cols), Math.round(wV * rows), 710, gIdx(hubOn > 0.4 ? "✦" : "@"), hubCol[0], hubCol[1], hubCol[2], hubOn * 0.5, 0.36);

    // -------------------------------------------------------------------------
    // PASS D: Leaping California Dolphin Arc (Center Bay)
    // -------------------------------------------------------------------------
    if (dolphinActive) {
      const uT = dolphinCycle / 1.65;
      const du0 = 0.49 + this.userPanX * 0.07;
      const du1 = 0.59 + this.userPanX * 0.07;
      const peakH = 0.074;
      const arcU = lerp(du0, du1, uT);
      const arcV = horizonV + 0.06 - 4 * peakH * uT * (1 - uT);

      const pitchAng = Math.atan2(-(1 - 2 * uT) * 4 * peakH, du1 - du0);
      for (let seg = -2; seg <= 2; seg++) {
        const su = arcU + (seg * 0.009 * Math.cos(pitchAng)) / aspect;
        const sv = arcV + seg * 0.009 * Math.sin(pitchAng);
        if (sv > horizonV + 0.06) continue;
        const c = Math.round(su * cols);
        const r = Math.round(sv * rows);
        this.paintCell(c, r, 620, gIdx(seg === 0 ? "#" : "*"), pal.palm[0], pal.palm[1], pal.palm[2], 0, 0.14);
        if (seg === 0) {
          this.paintCell(c, r - 1, 619, gIdx("/"), pal.palm[0], pal.palm[1], pal.palm[2], 0, 0.14);
          this.paintCell(c, r + 1, 621, gIdx("·"), pal.h[0], pal.h[1], pal.h[2], 0.25, 0.35);
        }
      }
    }

    // -------------------------------------------------------------------------
    // PASS E: Clean Sculptural California Palm Grove on Right Headland (ZERO swing)
    // -------------------------------------------------------------------------
    if (sceneReveal > 0.02) {
      const pShift = this.userPanX * 0.1;
      const pShiftY = this.userPanY * 0.22;

      const crowns: [number, number][] = [
        [0.815 + pShift + breeze * 0.35, 0.22 + pShiftY],
        [0.918 + pShift * 0.75 + breeze * 0.4, 0.135 + pShiftY],
      ];

      // Trunk 0: Hero curved palm (proportionally anchored without excessive height)
      const heroSteps = Math.max(96, Math.ceil(rows * 1.35));
      for (let i = 0; i <= heroSteps; i++) {
        const f = i / heroSteps;
        const [bx, by] = qBez(0.905 + pShift, 0.91 + pShiftY, 0.88 + pShift, 0.56 + pShiftY, crowns[0][0], crowns[0][1], f);
        const halfRad = 0.019 * Math.pow(1 - f * 0.56, 0.85) + (f < 0.12 ? 0.009 * (1 - f / 0.12) : 0);
        const cStart = Math.floor((bx - halfRad) * cols);
        const cEnd = Math.ceil((bx + halfRad) * cols);
        const rr = Math.round(by * rows);
        if (rr < 0 || rr >= rows) continue;
        for (let cc = cStart; cc <= cEnd; cc++) {
          if (cc < 0 || cc >= cols) continue;
          const rel = (cc - cStart) / Math.max(1, cEnd - cStart);
          const ring = Math.sin(f * 85) > 0.55;
          const rim = Math.pow(clamp(1 - rel * 1.45, 0, 1), 1.5) * (0.35 + 0.5 * sunAlpha + 0.2 * duskPower);
          const bCol = mixRgb(pal.palm, pal.palmRim, rim + (ring && rel < 0.5 ? 0.15 : 0));
          this.paintCell(cc, rr, 410, gIdx(rel < 0.15 ? "|" : ring ? "=" : "#"), bCol[0] * sceneReveal, bCol[1] * sceneReveal, bCol[2] * sceneReveal, 0, 0.1);
        }
      }

      // Trunk 1: Tallest outer silhouette palm
      let p1x = 0.968 + pShift * 0.75;
      let p1y = 0.87 + pShiftY;
      for (let i = 1; i <= 44; i++) {
        const f = i / 44;
        const [bx, by] = qBez(0.968 + pShift * 0.75, 0.87 + pShiftY, 0.945 + pShift * 0.75, 0.48 + pShiftY, crowns[1][0], crowns[1][1], f);
        this.drawSegmentUV(p1x, p1y, bx, by, 0.011 * (1 - f * 0.55), 450, gIdx(i % 2 === 0 ? "|" : "#"), pal.palm, pal.palmRim, sunU, sceneReveal, 0.1);
        p1x = bx;
        p1y = by;
      }

      // Swaying feathered pinnate palm fronds for both right California palms
      for (let fi = 0; fi < this.fronds.length; fi++) {
        const fr = this.fronds[fi];
        const swShift = Math.sin(nowSec * 1.45 + fr.phase) * 0.01 + breeze * 0.85;
        const cShift = fr.crownIdx === 0 ? pShift : pShift * 0.75;

        const x0 = crowns[fr.crownIdx][0];
        const y0 = crowns[fr.crownIdx][1];
        const x1 = fr.x1 + cShift + swShift * 0.45;
        const y1 = fr.y1 + pShiftY + swShift * 0.2;
        const x2 = fr.x2 + cShift + swShift;
        const y2 = fr.y2 + pShiftY + Math.abs(swShift) * 0.22;

        const spineSteps = 26;
        for (let s = 1; s <= spineSteps; s++) {
          const t = s / spineSteps;
          const [sx, sy] = qBez(x0, y0, x1, y1, x2, y2, t);
          const sc = Math.round(sx * cols);
          const sr = Math.round(sy * rows);
          this.paintCell(sc, sr, 370, gIdx(t > 0.55 ? "-" : "="), pal.palm[0], pal.palm[1], pal.palm[2], 0, 0.1);

          const bladeLen = fr.droop * Math.sin(Math.pow(t, 0.7) * Math.PI) * fr.lenBias;
          const subSteps = Math.max(2, Math.round(bladeLen * rows * 1.2));
          const flareAngle = (fr.x2 - fr.x0 >= 0 ? 1 : -1) * 0.28 + swShift * 2.0;

          for (let b = 1; b <= subSteps; b++) {
            const bf = b / subSteps;
            const lx = sx + (flareAngle * bf * bladeLen * 0.52) / aspect;
            const ly = sy + bf * bladeLen;
            const lc = Math.round(lx * cols);
            const lr = Math.round(ly * rows);
            if (lc < 0 || lc >= cols || lr < 0 || lr >= rows) continue;

            const leafletGap = Math.sin(t * 25.0 + fi * 1.4);
            if (bf > 0.48 && leafletGap < -0.25) continue;

            const isTip = bf > 0.76;
            const lCol = isTip ? mixRgb(pal.palmRim, pal.cloudRim, t * 0.45) : mixRgb(pal.palm, pal.palmRim, bf * 0.28);
            const lGlyph = isTip ? gIdx("·") : bf < 0.4 ? gIdx("#") : gIdx(flareAngle >= 0 ? "\\" : "/");
            this.paintCell(lc, lr, 375, lGlyph, lCol[0] * sceneReveal, lCol[1] * sceneReveal, lCol[2] * sceneReveal, 0, 0.08);
          }
        }
      }

      // Coastal dune grasses along right beach bank
      for (let gt = 0; gt < 7; gt++) {
        const gu = 0.76 + gt * 0.035 + pShift;
        const gv = shoreYAt(gu - this.userPanX * 0.09) + pShiftY + 0.025 + (gt % 2) * 0.018;
        this.drawSegmentUV(gu, gv, gu - 0.01, gv - 0.026, 0.001, 360, gIdx("\\"), pal.palm, pal.palmRim, sunU, sceneReveal, 0.1);
        this.drawSegmentUV(gu, gv, gu + 0.012, gv - 0.03, 0.001, 360, gIdx("/"), pal.palm, pal.palmRim, sunU, sceneReveal, 0.1);
      }

      // Hero Foreground Beach Spot (~2.2x scale): Striped Beach Parasol + Perspective Mat + Lounge Chairs + Lantern
      const bu = 0.28 + pShift * 0.95;
      const bv = shoreYAt(bu - this.userPanX * 0.09) + 0.105 + pShiftY;
      const bc = Math.round(bu * cols);
      const br = Math.round(bv * rows);

      const lanternOn = smooth((duskPower - 0.18) / 0.4);
      const stripeCoral: Rgb = mixRgb(pal.cloudRim, [244, 92, 138], 0.58);
      const stripeCream: Rgb = mixRgb(pal.h, [255, 244, 222], 0.56);
      const chairWood: Rgb = mixRgb(pal.palm, [168, 102, 112], 0.36 + 0.28 * sunAlpha);
      const lanternWarm: Rgb = [255, 218, 136];

      // 1. Perspective Striped Beach Mat (27 cols wide x 4 rows deep)
      for (let dr = -1; dr <= 2; dr++) {
        const halfW = 10 + (dr + 1); // 10 -> 13 half-width perspective flare
        for (let dc = -halfW; dc <= halfW; dc++) {
          const ad = Math.abs(dc);
          const isFringe = ad === halfW;
          const isCreamStripe = Math.floor((dc + 15) / 3) % 2 === 0;
          const distLantern = Math.hypot(dc * 0.45, dr) / 6.0;
          const warmGlow = lanternOn * 0.26 * Math.max(0, 1 - distLantern);
          const baseTone = isFringe ? mixRgb(stripeCream, pal.sandShadow, 0.28) : isCreamStripe ? stripeCream : stripeCoral;
          const matCol = mixRgb(baseTone, lanternWarm, warmGlow);
          const edgeShadow = dr === 2 ? 0.72 : dr === -1 ? 0.84 : 1.0;
          const glyph = isFringe ? gIdx(":") : dr === 2 ? gIdx("-") : gIdx(isCreamStripe ? "=" : "#");
          this.paintCell(
            bc + dc,
            br + dr,
            348 + dr,
            glyph,
            matCol[0] * edgeShadow * sceneReveal,
            matCol[1] * edgeShadow * sceneReveal,
            matCol[2] * edgeShadow * sceneReveal,
            warmGlow * 0.35,
            isFringe ? 0.24 : 0.36,
          );
        }
      }

      // 2. Two Sculpted Angled Beach Lounge Chairs (each ~7 cols wide x 4 rows tall!)
      // Left Lounger (sloping backrest left -> seat center-left -> timber supports)
      for (let s = 0; s <= 4; s++) {
        // Reclined backrest sloping from (bc-11, br-4) down to (bc-7, br-1)
        const lc = bc - 11 + s;
        const lr = br - 4 + Math.floor(s * 0.75);
        this.paintCell(lc, lr, 343, gIdx("\\"), chairWood[0], chairWood[1], chairWood[2], 0, 0.22);
        this.paintCell(lc + 1, lr, 344, gIdx("#"), stripeCream[0] * 0.94, stripeCream[1] * 0.94, stripeCream[2] * 0.94, 0, 0.32);
      }
      for (let sc = -7; sc <= -4; sc++) {
        this.paintCell(bc + sc, br - 1, 343, gIdx("="), stripeCoral[0], stripeCoral[1], stripeCoral[2], 0, 0.34);
        this.paintCell(bc + sc, br, 344, gIdx("-"), chairWood[0], chairWood[1], chairWood[2], 0, 0.22);
      }
      this.paintCell(bc - 10, br, 345, gIdx("|"), chairWood[0], chairWood[1], chairWood[2], 0, 0.2);
      this.paintCell(bc - 4, br + 1, 345, gIdx("|"), chairWood[0], chairWood[1], chairWood[2], 0, 0.2);

      // Right Lounger (mirrored symmetrically)
      for (let s = 0; s <= 4; s++) {
        const rc = bc + 11 - s;
        const rr = br - 4 + Math.floor(s * 0.75);
        this.paintCell(rc, rr, 343, gIdx("/"), chairWood[0], chairWood[1], chairWood[2], 0, 0.22);
        this.paintCell(rc - 1, rr, 344, gIdx("#"), stripeCream[0] * 0.94, stripeCream[1] * 0.94, stripeCream[2] * 0.94, 0, 0.32);
      }
      for (let sc = 4; sc <= 7; sc++) {
        this.paintCell(bc + sc, br - 1, 343, gIdx("="), stripeCoral[0], stripeCoral[1], stripeCoral[2], 0, 0.34);
        this.paintCell(bc + sc, br, 344, gIdx("-"), chairWood[0], chairWood[1], chairWood[2], 0, 0.22);
      }
      this.paintCell(bc + 10, br, 345, gIdx("|"), chairWood[0], chairWood[1], chairWood[2], 0, 0.2);
      this.paintCell(bc + 4, br + 1, 345, gIdx("|"), chairWood[0], chairWood[1], chairWood[2], 0, 0.2);

      // 3. Low Timber Side Table & Glowing Dusk Lantern between chairs
      for (let tc = -1; tc <= 1; tc++) {
        this.paintCell(bc + tc, br - 1, 342, gIdx("="), chairWood[0], chairWood[1], chairWood[2], 0, 0.24);
      }
      this.paintCell(bc - 1, br, 343, gIdx("|"), chairWood[0] * 0.85, chairWood[1] * 0.85, chairWood[2] * 0.85, 0, 0.2);
      this.paintCell(bc + 1, br, 343, gIdx("|"), chairWood[0] * 0.85, chairWood[1] * 0.85, chairWood[2] * 0.85, 0, 0.2);

      const pulse = 0.84 + 0.16 * Math.sin(nowSec * 3.2);
      const glassCol = mixRgb(stripeCream, lanternWarm, lanternOn);
      this.paintCell(
        bc,
        br - 2,
        339,
        gIdx(lanternOn > 0.22 ? "✦" : "◈"),
        glassCol[0] * (0.45 + 0.55 * Math.max(sunAlpha, lanternOn)) * pulse,
        glassCol[1] * (0.45 + 0.55 * Math.max(sunAlpha, lanternOn)) * pulse,
        glassCol[2] * (0.45 + 0.55 * Math.max(sunAlpha, lanternOn)) * pulse,
        lanternOn * 0.48 * pulse,
        0.38,
      );

      // 4. Straight Vertical Timber Pole & Hero 27-Col Domed Striped Beach Parasol
      for (let pyOff = 1; pyOff <= 11; pyOff++) {
        const pRow = br - pyOff;
        const pRgb = mixRgb(chairWood, lanternWarm, lanternOn * 0.34 * (1 - pyOff / 12));
        this.paintCell(bc, pRow, 345, gIdx("|"), pRgb[0], pRgb[1], pRgb[2], 0, 0.24);
      }

      const umbC = bc;
      const umbBaseR = br - 11;
      for (let dc = -13; dc <= 13; dc++) {
        const ad = Math.abs(dc);
        const arch = Math.round(5.4 * Math.sqrt(Math.max(0, 1 - (ad / 13.6) * (ad / 13.6))));
        const isCreamGore = Math.floor((dc + 15) / 4) % 2 === 0;
        const sunRim = Math.exp(-Math.pow((dc + 4) / 7, 2)) * 0.38;
        let goreCol = mixRgb(isCreamGore ? stripeCream : stripeCoral, lanternWarm, lanternOn * 0.22 * (1 - ad / 14));
        goreCol = mixRgb(goreCol, pal.cloudRim, sunRim * (0.35 + 0.45 * sunAlpha));

        const topRow = umbBaseR - arch;
        for (let rFill = topRow; rFill <= umbBaseR; rFill++) {
          const isOuter = rFill === topRow;
          const isBottomBrim = rFill === umbBaseR;
          const isUnderside = !isOuter && rFill >= umbBaseR - 1;
          const colFill = isUnderside
            ? mixRgb(mixRgb(goreCol, pal.palm, isBottomBrim ? 0.42 : 0.26), lanternWarm, lanternOn * 0.38 * (1 - ad / 13))
            : goreCol;
          const glyph =
            isOuter && ad >= 11
              ? gIdx(dc < 0 ? "/" : "\\")
              : isBottomBrim
                ? gIdx("~")
                : isOuter
                  ? gIdx(isCreamGore ? "#" : "*")
                  : gIdx(isCreamGore ? "*" : "#");
          this.paintCell(
            umbC + dc,
            rFill,
            isOuter ? 335 : 337,
            glyph,
            colFill[0] * sceneReveal,
            colFill[1] * sceneReveal,
            colFill[2] * sceneReveal,
            lanternOn * (isUnderside ? 0.14 : 0.06),
            isUnderside ? 0.36 : 0.44,
          );
        }
      }
      // Subtle top wooden umbrella finial
      this.paintCell(umbC, umbBaseR - 6, 334, gIdx("*"), stripeCream[0], stripeCream[1], stripeCream[2], 0, 0.26);
    }

    // -------------------------------------------------------------------------
    // PASS F: Twilight / Night Fireflies & Glowing Dust Motes (dusk -> starry night only!)
    // -------------------------------------------------------------------------
    const moteVis = smooth((duskPower - 0.12) / 0.48) * sceneReveal;
    if (moteVis > 0.22) {
      for (let mi = 0; mi < this.motes.length; mi++) {
        const m = this.motes[mi];
        m.u = (m.u + (m.vu + breeze * 0.15) * dt + 1) % 1;
        m.v += (m.vv + Math.sin(nowSec * m.speed + m.phase) * 0.004) * dt;
        if (m.v < 0.35) m.v = 0.94;
        if (m.v > 0.96) m.v = 0.42;

        const c = Math.round(m.u * cols);
        const r = Math.round(m.v * rows);
        const pulse = 0.5 + 0.5 * Math.sin(nowSec * m.speed + m.phase);
        if (pulse < 0.35) continue;
        const mRgb: Rgb = m.warm ? [255, 224, 178] : [255, 146, 206];
        const amp = (0.62 + 0.38 * pulse) * moteVis;
        this.paintLightCell(c, r, 250, m.glyph, mRgb[0] * amp, mRgb[1] * amp, mRgb[2] * amp, 0.36 * amp, 0.36);
      }
    }

    this.lastSparklesCount = sparkleCount;

    // -------------------------------------------------------------------------
    // PASS G: Fast Integer 24-bit RGB Cell Blitting + Bloom Composite
    // -------------------------------------------------------------------------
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
