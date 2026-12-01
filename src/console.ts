// Concise 60fps Syntax-Highlighted Terminal Intro for la_sunset.py

const PYTHON_LINES = [
  "# la_sunset.py — santa monica bay",
  "import numpy as np, math",
  "",
  "HORIZON = 0.485",
  "PIER_WHEEL = (0.255, HORIZON - 0.095, 0.145)",
  "",
  "def render_sunset(u, v, t, cycle):",
  "    sky = solar_atmosphere(u, v, cycle)",
  "    pier = santa_monica_wheel(PIER_WHEEL, t, cycle.dusk)",
  "    ocean = pacific_mirror(u, v, t, ripples)",
  "    return compose(sky, pier, ocean, palms_grove(t))",
  "",
  "for frame in range(9999):",
  "    render_sunset(u, v, frame * 0.016, lift_veil=True)",
];

const TOTAL_MS = 5600;
const LINE_PX = 13;

const LINE_THRESHOLDS = (() => {
  const weights = PYTHON_LINES.map((l) => (l.length === 0 ? 3 : l.length + 2));
  const total = weights.reduce((a, b) => a + b, 0);
  let acc = 0;
  return weights.map((w) => {
    const start = acc / total;
    acc += w;
    return { start, end: acc / total };
  });
})();

const TOKEN_RE =
  /(#.*$|"(?:\\.|[^"])*"|'(?:\\.|[^'])*'|\b(?:import|from|def|for|in|range|return|True|False)\b|\b(?:math|np|solar_atmosphere|santa_monica_wheel|pacific_mirror|render_sunset|compose|palms_grove)\b|\b\d+(?:\.\d+)?\b)/g;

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
    else if (/^(import|from|def|for|in|range|return|True|False)$/.test(tok)) {
      cls = "tok-k";
    } else if (
      /^(math|np|solar_atmosphere|santa_monica_wheel|pacific_mirror|render_sunset|compose|palms_grove)$/.test(tok)
    ) {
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
