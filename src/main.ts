import "./styles.css";
import { LaSunsetRenderer } from "./renderer/sunset";
import { CodeConsole } from "./console";
import { BgmController, type AudioUiState } from "./audio";

function mustEl<T extends HTMLElement>(id: string): T {
  const el = document.getElementById(id);
  if (!el) throw new Error(`Missing required element #${id}`);
  return el as T;
}

const stageEl = mustEl<HTMLElement>("stage");
const skyStage = mustEl<HTMLElement>("sky-stage");
const skyCanvas = mustEl<HTMLCanvasElement>("sky-canvas");
const soundBtn = mustEl<HTMLButtonElement>("sound-btn");
const clockVal = mustEl<HTMLElement>("clock-val");
const hintEl = mustEl<HTMLElement>("hint");

const hudPhase = mustEl<HTMLElement>("hud-phase");
const hudSparkles = mustEl<HTMLElement>("hud-sparkles");
const hudLights = mustEl<HTMLElement>("hud-lights");
const hudRipples = mustEl<HTMLElement>("hud-ripples");
const hudStatus = mustEl<HTMLElement>("hud-status");

const consolePane = mustEl<HTMLElement>("console-pane");
const codeBody = mustEl<HTMLElement>("code-body");

const renderer = new LaSunsetRenderer(skyCanvas);
const codeConsole = new CodeConsole(consolePane, codeBody);

const syncSoundUi = (state: AudioUiState) => {
  if (state === "playing") {
    soundBtn.textContent = "♪ sound on";
    soundBtn.classList.add("playing");
  } else if (state === "muted") {
    soundBtn.textContent = "♪ muted";
    soundBtn.classList.remove("playing");
  } else {
    soundBtn.textContent = "♪ tap for sound";
    soundBtn.classList.remove("playing");
  }
};

const bgm = new BgmController("/audio/good-and-plenty.mp3", syncSoundUi);
// Attempt immediate gentle fade-in if browser policy permits; otherwise gesture unlock activates smoothly
void bgm.tryStart();

const unlockAudioOnce = () => {
  if (bgm.getState() === "waiting") {
    void bgm.tryStart();
  }
  window.removeEventListener("pointerdown", unlockAudioOnce);
  window.removeEventListener("touchstart", unlockAudioOnce);
  window.removeEventListener("keydown", unlockAudioOnce);
};
window.addEventListener("pointerdown", unlockAudioOnce, { passive: true });
window.addEventListener("touchstart", unlockAudioOnce, { passive: true });
window.addEventListener("keydown", unlockAudioOnce);

soundBtn.addEventListener("click", (e) => {
  e.stopPropagation();
  void bgm.toggleMute();
});

const syncSize = () => {
  const rect = skyStage.getBoundingClientRect();
  renderer.queueResize(rect.width, rect.height);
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
  if ((e.target as HTMLElement).closest("#sound-btn")) return;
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

  renderer.panBy(dx * 0.0022, dy * 0.0016);
});

const endPointer = (e: PointerEvent) => {
  if (e.pointerId !== activePointerId) return;
  activePointerId = null;
  skyStage.classList.remove("dragging");
  renderer.setDragging(false);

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

skyStage.addEventListener("dblclick", (e) => {
  if ((e.target as HTMLElement).closest("#sound-btn")) return;
  renderer.resetView();
});

const syncHud = (stats: ReturnType<typeof renderer.getStatsSnapshot>) => {
  hudPhase.textContent = stats.phaseLabel;
  hudPhase.className =
    stats.phaseLabel === "golden hour"
      ? "v warm"
      : stats.phaseLabel === "pink sunset" || stats.phaseLabel === "dawn"
        ? "v"
        : "v gold";

  hudSparkles.textContent = stats.sparklesCount.toLocaleString("en-US");
  hudLights.textContent = `${Math.round(stats.pierLightPct)}%`;
  hudRipples.textContent = String(stats.ripplesCount);

  const fpsVal = stats.fps > 0 ? stats.fps : 60;
  hudStatus.textContent = `ascii sunset · ${fpsVal} fps`;
};

let codeFinishedAt = -1;
let enteredFullscreen = false;
let lastHudSync = 0;

const loop = (now: number) => {
  bgm.tickFallbackVolume(now);

  const progress = codeConsole.tick(now);
  renderer.setProgress(progress);

  if (!enteredFullscreen && progress >= 1) {
    if (codeFinishedAt < 0) codeFinishedAt = now;
    if (now - codeFinishedAt >= 750) {
      enteredFullscreen = true;
      stageEl.classList.add("fullscreen");
    }
  }

  const stats = renderer.render(now);
  clockVal.textContent = `t ${stats.timeSec.toFixed(2).padStart(5, "0")}s`;

  if (!enteredFullscreen && now - lastHudSync >= 100) {
    lastHudSync = now;
    syncHud(stats);
  }

  requestAnimationFrame(loop);
};

requestAnimationFrame(loop);
