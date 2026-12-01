import "./styles.css";
import { LaSunsetRenderer } from "./renderer/sunset";
import { CodeConsole } from "./console";

function mustEl<T extends HTMLElement>(id: string): T {
  const el = document.getElementById(id);
  if (!el) throw new Error(`Missing required element #${id}`);
  return el as T;
}

const skyStage = mustEl<HTMLElement>("sky-stage");
const skyCanvas = mustEl<HTMLCanvasElement>("sky-canvas");
const clockVal = mustEl<HTMLElement>("clock-val");
const hintEl = mustEl<HTMLElement>("hint");

const hudPhase = mustEl<HTMLElement>("hud-phase");
const hudSparkles = mustEl<HTMLElement>("hud-sparkles");
const hudRipples = mustEl<HTMLElement>("hud-ripples");
const hudSwing = mustEl<HTMLElement>("hud-swing");
const hudStatus = mustEl<HTMLElement>("hud-status");

const consolePane = mustEl<HTMLElement>("console-pane");
const codeBody = mustEl<HTMLElement>("code-body");

const renderer = new LaSunsetRenderer(skyCanvas);
const codeConsole = new CodeConsole(consolePane, codeBody);

const syncSize = () => {
  const rect = skyStage.getBoundingClientRect();
  renderer.resize(rect.width, rect.height);
};
syncSize();
new ResizeObserver(syncSize).observe(skyStage);

let hasInteracted = false;
const fadeHint = () => {
  if (!hasInteracted) {
    hasInteracted = true;
    hintEl.classList.add("faded");
  }
};

let activePointerId: number | null = null;
let downX = 0;
let downY = 0;
let lastX = 0;
let lastY = 0;
let movedDist = 0;

skyStage.addEventListener("pointerdown", (e) => {
  activePointerId = e.pointerId;
  downX = e.clientX;
  downY = e.clientY;
  lastX = e.clientX;
  lastY = e.clientY;
  movedDist = 0;
  skyStage.classList.add("dragging");
  renderer.setDragging(true);
  skyStage.setPointerCapture(e.pointerId);
  fadeHint();
});

skyStage.addEventListener("pointermove", (e) => {
  if (e.pointerId !== activePointerId) return;
  const dx = e.clientX - lastX;
  const dy = e.clientY - lastY;
  lastX = e.clientX;
  lastY = e.clientY;
  movedDist += Math.hypot(dx, dy);

  renderer.panBy(dx * 0.0022, dy * 0.0016, dx);
});

const endPointer = (e: PointerEvent) => {
  if (e.pointerId !== activePointerId) return;
  activePointerId = null;
  skyStage.classList.remove("dragging");
  renderer.setDragging(false);

  // Clean tap / click spawns a shimmering pink-gold ocean ripple or nudges swing
  if (movedDist < 8) {
    const rect = skyStage.getBoundingClientRect();
    const u = (downX - rect.left) / Math.max(1, rect.width);
    const v = (downY - rect.top) / Math.max(1, rect.height);
    renderer.tapAt(u, v);
  }
};

skyStage.addEventListener("pointerup", endPointer);
skyStage.addEventListener("pointercancel", endPointer);

skyStage.addEventListener(
  "wheel",
  (e) => {
    e.preventDefault();
    renderer.zoomBy(1 - e.deltaY * 0.0007);
    fadeHint();
  },
  { passive: false },
);

skyStage.addEventListener("dblclick", () => {
  renderer.resetView();
});

window.addEventListener("keydown", (e) => {
  if (e.code === "Space") {
    e.preventDefault();
    fadeHint();
    renderer.nudgeBreeze(1.0);
  }
});

const syncHud = (stats: ReturnType<typeof renderer.getStatsSnapshot>) => {
  hudPhase.textContent = stats.phaseLabel;
  hudPhase.className =
    stats.phaseLabel === "coral dusk"
      ? "v warm"
      : stats.phaseLabel === "gold dusk"
        ? "v gold"
        : "v";

  hudSparkles.textContent = stats.sparklesCount.toLocaleString("en-US");
  hudRipples.textContent = String(stats.ripplesCount);
  const deg = stats.swingDeg;
  hudSwing.textContent = `${deg >= 0 ? "+" : ""}${deg.toFixed(1)}°`;

  const fpsVal = stats.fps > 0 ? stats.fps : 60;
  hudStatus.textContent = `ascii sunset · ${fpsVal} fps`;
};

let lastHudSync = 0;
const loop = (now: number) => {
  const progress = codeConsole.tick(now);
  renderer.setProgress(progress);
  const stats = renderer.render(now);

  clockVal.textContent = `t ${stats.timeSec.toFixed(2).padStart(5, "0")}s`;

  if (now - lastHudSync >= 100) {
    lastHudSync = now;
    syncHud(stats);
  }

  requestAnimationFrame(loop);
};

requestAnimationFrame(loop);
