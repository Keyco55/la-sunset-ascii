// 60fps Syntax-Highlighted Terminal Code Console for la_sunset.py

const PYTHON_LINES = [
  "# la_sunset.py — pink magic hour over santa monica bay",
  "import numpy as np, math",
  "",
  "HORIZON = 0.535",
  "SUN_POS = (0.39, 0.482)",
  "PIER_WHEEL = (0.205, 0.464, 0.056)",
  "GLYPHS = ' .·:-=+*ox%#@✦★◈/|\\\\~_'",
  "",
  "def magic_hour_sky(u, v, t, phase):",
  "    # cotton-candy rose sky blending into peach horizon & plum zenith",
  "    grad = blend_sunset_stops(v / HORIZON, phase)",
  "    clouds = fbm_ribbons(u * 5.8 - t * 0.014, v * 12.5)",
  "    halo = math.exp(-dist(u, v, SUN_POS) ** 2 * 14.0)",
  "    return grad + clouds * rose_gold + halo * coral_glow",
  "",
  "def santa_monica_pier(u, v, t):",
  "    # pacific wheel carnival spokes & twilight pier pilings",
  "    rot = t * 0.28",
  "    return render_wheel_spokes(PIER_WHEEL, rot) | deck_pilings(u, v)",
  "",
  "def pacific_mirror(u, v, t, ripples):",
  "    # mirrored sky & ferris glow, wave distortion, solar glitter path",
  "    depth = v - HORIZON",
  "    wave = 0.014 * math.sin(v * 150.0 - t * 2.8 + u * 18.0)",
  "    glitter = sparkle_cone(u + wave, depth, SUN_POS[0], t)",
  "    for cx, cy, age in ripples:",
  "        glitter += elliptical_ripple(u, v, cx, cy, age)",
  "    return sample_mirrored_sky(u + wave, HORIZON - depth) + glitter",
  "",
  "def california_palms_and_swing(u, v, t, breeze):",
  "    # swaying pinnate fronds, arched bough, pendulum swing & beach shadow",
  "    theta = (0.058 + breeze) * math.sin(t * 1.18)",
  "    fronds = bezier_pinnate_fronds(crown=(0.80, 0.16), t=t)",
  "    return fronds | rope_swing(anchor_x=(0.535, 0.625), theta=theta)",
  "",
  "def dolphin_leap(img, t):",
  "    # periodic arc over the glitter path with twin elliptical splashes",
  "    cycle = t % 8.5",
  "    if cycle < 1.85:",
  "        return splash_ripples_and_arc(img, cycle)",
  "",
  "for frame in range(9999):",
  "    t = frame * 0.016",
  "    render_la_sunset(t, pointer_ripples, breeze)",
  "",
  'print("Pink Sunset for Nara ♥")',
];

const TOTAL_MS = 18000;
const LINE_PX = 13;

const LINE_THRESHOLDS = (() => {
  const weights = PYTHON_LINES.map((l) => (l.length === 0 ? 4 : l.length + 3));
  const total = weights.reduce((a, b) => a + b, 0);
  let acc = 0;
  return weights.map((w) => {
    const start = acc / total;
    acc += w;
    return { start, end: acc / total };
  });
})();

const TOKEN_RE =
  /(#.*$|"(?:\\.|[^"])*"|'(?:\\.|[^'])*'|\b(?:import|from|def|class|for|in|range|if|else|return|while|and|or|not|True|False)\b|\b(?:print|math|np|sin|cos|exp|blend_sunset_stops|render_la_sunset)\b|\b\d+(?:\.\d+)?\b)/g;

function escapeHtml(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

function highlight(src: string): string {
  let out = "";
  let last = 0;
  for (const match of src.matchAll(TOKEN_RE)) {
    const idx = match.index ?? 0;
    const tok = match[0];
    if (idx > last) out += escapeHtml(src.slice(last, idx));

    let cls = "tok-n";
    if (tok.startsWith("#")) cls = "tok-c";
    else if (tok.startsWith('"') || tok.startsWith("'")) cls = "tok-s";
    else if (/^(import|from|def|class|for|in|range|if|else|return|while|and|or|not|True|False)$/.test(tok)) {
      cls = "tok-k";
    } else if (/^(print|math|np|sin|cos|exp|blend_sunset_stops|render_la_sunset)$/.test(tok)) {
      cls = "tok-f";
    }
    out += `<span class="${cls}">${escapeHtml(tok)}</span>`;
    last = idx + tok.length;
  }
  if (last < src.length) out += escapeHtml(src.slice(last));
  return out;
}

export class CodeConsole {
  private pane: HTMLElement;
  private body: HTMLElement;
  private startTime: number;
  private lineEls: HTMLDivElement[] = [];
  private prevLine = -1;
  private prevChar = -1;
  private paneHeight = 200;

  constructor(pane: HTMLElement, body: HTMLElement) {
    this.pane = pane;
    this.body = body;
    this.startTime = performance.now();

    const syncHeight = () => {
      this.paneHeight = this.pane.clientHeight || 200;
    };
    syncHeight();
    new ResizeObserver(syncHeight).observe(this.pane);
  }

  public tick(now: number): number {
    const elapsed = now - this.startTime;
    const progress = Math.min(1, elapsed / TOTAL_MS);

    let activeLine = PYTHON_LINES.length - 1;
    let activeChar = PYTHON_LINES[activeLine].length;

    for (let i = 0; i < LINE_THRESHOLDS.length; i++) {
      const th = LINE_THRESHOLDS[i];
      if (progress <= th.end || i === LINE_THRESHOLDS.length - 1) {
        activeLine = i;
        const span = Math.max(0.0001, th.end - th.start);
        const localP = Math.max(0, Math.min(1, (progress - th.start) / span));
        activeChar = Math.round(localP * PYTHON_LINES[i].length);
        break;
      }
    }

    if (activeLine !== this.prevLine || activeChar !== this.prevChar) {
      while (this.lineEls.length <= activeLine) {
        const idx = this.lineEls.length;
        const row = document.createElement("div");
        row.className = "ln";
        const no = document.createElement("span");
        no.className = "no";
        no.textContent = String(idx + 1).padStart(2, "0");
        const src = document.createElement("span");
        src.className = "src";
        row.append(no, src);
        this.body.appendChild(row);
        this.lineEls.push(row);
      }

      if (this.prevLine >= 0 && this.prevLine !== activeLine) {
        const oldRow = this.lineEls[this.prevLine];
        oldRow.classList.remove("active");
        const oldSrc = oldRow.querySelector(".src");
        if (oldSrc) oldSrc.innerHTML = highlight(PYTHON_LINES[this.prevLine]);
      }

      const curRow = this.lineEls[activeLine];
      curRow.classList.add("active");
      const curSrc = curRow.querySelector(".src");
      if (curSrc) {
        const visible = PYTHON_LINES[activeLine].slice(0, activeChar);
        curSrc.innerHTML = `${highlight(visible)}<span class="cursor" aria-hidden="true"></span>`;
      }

      this.prevLine = activeLine;
      this.prevChar = activeChar;

      const anchor = Math.min(this.paneHeight * 0.44, 8 * LINE_PX);
      const activeBottom = (activeLine + 1) * LINE_PX + 8;
      const offset = Math.max(0, activeBottom - anchor);
      this.body.style.transform = `translate3d(0, ${-offset}px, 0)`;
    }

    return progress;
  }
}
