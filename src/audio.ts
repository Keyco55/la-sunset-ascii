// Gentle Web Audio fade-in music controller for BGM (/audio/good-and-plenty.mp3)
// Uses Web Audio GainNode so smooth volume ramping works on iOS Safari as well as desktop browsers.

export type AudioUiState = "waiting" | "playing" | "muted";

const TARGET_GAIN = 0.72;
const FADE_IN_SEC = 7.5;

export class BgmController {
  private audio: HTMLAudioElement;
  private ctx: AudioContext | null = null;
  private gainNode: GainNode | null = null;
  private state: AudioUiState = "waiting";
  private userMuted = false;
  private startedFade = false;
  private fadeStartMs = 0;
  private onStateChange?: (state: AudioUiState) => void;

  constructor(src: string, onStateChange?: (state: AudioUiState) => void) {
    this.onStateChange = onStateChange;
    this.audio = new Audio(src);
    this.audio.loop = true;
    this.audio.preload = "auto";
    // Start silent; GainNode (or fallback HTMLAudio volume) drives natural slow fade-in
    this.audio.volume = 0;
  }

  public getState(): AudioUiState {
    return this.state;
  }

  private setState(next: AudioUiState) {
    if (this.state === next) return;
    this.state = next;
    this.onStateChange?.(next);
  }

  private ensureGraph() {
    if (this.ctx) return;
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;

    try {
      const ctx = new AudioCtx();
      const source = ctx.createMediaElementSource(this.audio);
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.0001, ctx.currentTime);
      source.connect(gain);
      gain.connect(ctx.destination);
      this.ctx = ctx;
      this.gainNode = gain;
      this.audio.volume = 1;
    } catch {
      // Fallback to element volume if AudioContext creation is restricted
      this.ctx = null;
      this.gainNode = null;
    }
  }

  public async tryStart(): Promise<boolean> {
    if (this.userMuted) return false;
    this.ensureGraph();

    if (this.ctx && this.ctx.state === "suspended") {
      try {
        await this.ctx.resume();
      } catch {
        // Ignore resume errors until valid gesture
      }
    }

    try {
      await this.audio.play();
      if (!this.startedFade) {
        this.startedFade = true;
        this.fadeStartMs = performance.now();
        this.rampGain(TARGET_GAIN, FADE_IN_SEC);
      }
      this.setState("playing");
      return true;
    } catch {
      this.setState("waiting");
      return false;
    }
  }

  private rampGain(target: number, durationSec: number) {
    if (this.ctx && this.gainNode) {
      const now = this.ctx.currentTime;
      this.gainNode.gain.cancelScheduledValues(now);
      this.gainNode.gain.setValueAtTime(Math.max(0.0001, this.gainNode.gain.value), now);
      // Smooth exponential/ease-in feel: 2-stage ramp (quiet mist -> rich swell)
      if (target > 0.01 && durationSec >= 4) {
        this.gainNode.gain.linearRampToValueAtTime(target * 0.24, now + durationSec * 0.42);
        this.gainNode.gain.linearRampToValueAtTime(target, now + durationSec);
      } else {
        this.gainNode.gain.linearRampToValueAtTime(Math.max(0.0001, target), now + durationSec);
      }
    }
  }

  // Called in rAF loop as fallback for browsers without Web Audio GainNode
  public tickFallbackVolume(nowMs: number) {
    if (this.gainNode || this.state !== "playing" || !this.startedFade) return;
    const elapsed = (nowMs - this.fadeStartMs) / 1000;
    const t = Math.max(0, Math.min(1, elapsed / FADE_IN_SEC));
    const eased = t * t * (3 - 2 * t);
    this.audio.volume = eased * TARGET_GAIN;
  }

  public async toggleMute() {
    if (this.state === "waiting") {
      this.userMuted = false;
      await this.tryStart();
      return;
    }

    if (this.state === "playing") {
      this.userMuted = true;
      this.setState("muted");
      this.rampGain(0.0001, 0.55);
      if (!this.gainNode) this.audio.volume = 0;
      window.setTimeout(() => {
        if (this.userMuted) this.audio.pause();
      }, 600);
    } else {
      this.userMuted = false;
      this.ensureGraph();
      if (this.ctx && this.ctx.state === "suspended") {
        await this.ctx.resume().catch(() => {});
      }
      await this.audio.play().catch(() => {});
      this.setState("playing");
      this.rampGain(TARGET_GAIN, 1.4);
      if (!this.gainNode) this.audio.volume = TARGET_GAIN;
    }
  }
}
