// Web Audio GainNode controller for /audio/across-the-table.mp3
// Designed for a track with a built-in ~5s outro fade-out:
//   - Initial start swells smoothly over 4.5s from silence
//   - Loop restart on 'ended' gently swells back in over 2.8s so transitions stay seamless
//   - Keep UI strictly minimal (mute/unmute toggle button only)

export type AudioUiState = "playing" | "muted" | "standby";

const TARGET_GAIN = 0.72;
const INITIAL_FADE_SEC = 4.5;
const LOOP_FADE_SEC = 2.8;

export class BgmController {
  private audio: HTMLAudioElement;
  private ctx: AudioContext | null = null;
  private gainNode: GainNode | null = null;
  private state: AudioUiState = "standby";
  private userMuted = false;
  private fading = false;
  private fadeStartMs = 0;
  private fadeDurationSec = INITIAL_FADE_SEC;
  private onStateChange?: (state: AudioUiState) => void;

  constructor(src: string, onStateChange?: (state: AudioUiState) => void) {
    this.onStateChange = onStateChange;
    this.audio = new Audio(src);
    // Manual loop handling on 'ended' ensures smooth post-fadeout re-entry at 0:00
    this.audio.loop = false;
    this.audio.preload = "auto";
    this.audio.volume = 0;

    this.audio.addEventListener("ended", () => {
      if (this.userMuted) return;
      void this.restartWithSwell();
    });
  }

  public getState(): AudioUiState {
    return this.state;
  }

  public isUserMuted(): boolean {
    return this.userMuted;
  }

  private setState(next: AudioUiState) {
    if (this.state === next) return;
    this.state = next;
    this.onStateChange?.(next);
  }

  private ensureGraph() {
    if (this.ctx) return;
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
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
      this.ctx = null;
      this.gainNode = null;
    }
  }

  private async restartWithSwell() {
    this.ensureGraph();
    if (this.ctx && this.ctx.state === "suspended") {
      await this.ctx.resume().catch(() => {});
    }
    this.audio.currentTime = 0;
    this.startFadeIn(LOOP_FADE_SEC);
    try {
      await this.audio.play();
      this.setState("playing");
    } catch {
      this.setState("standby");
    }
  }

  private startFadeIn(durationSec: number) {
    this.fading = true;
    this.fadeStartMs = performance.now();
    this.fadeDurationSec = durationSec;
    if (this.ctx && this.gainNode) {
      const now = this.ctx.currentTime;
      this.gainNode.gain.cancelScheduledValues(now);
      this.gainNode.gain.setValueAtTime(0.0001, now);
      this.gainNode.gain.linearRampToValueAtTime(TARGET_GAIN * 0.28, now + durationSec * 0.42);
      this.gainNode.gain.linearRampToValueAtTime(TARGET_GAIN, now + durationSec);
    }
  }

  private rampGainTo(target: number, durationSec: number) {
    this.fading = false;
    if (this.ctx && this.gainNode) {
      const now = this.ctx.currentTime;
      this.gainNode.gain.cancelScheduledValues(now);
      this.gainNode.gain.setValueAtTime(Math.max(0.0001, this.gainNode.gain.value), now);
      this.gainNode.gain.linearRampToValueAtTime(Math.max(0.0001, target), now + durationSec);
    }
  }

  public async tryStart(): Promise<boolean> {
    if (this.userMuted) return false;
    this.ensureGraph();

    if (this.ctx && this.ctx.state === "suspended") {
      try {
        await this.ctx.resume();
      } catch {
        // Defer until browser permits playback or first gesture arrives
      }
    }

    try {
      const isInitial = !this.fading && this.audio.currentTime < 0.1;
      if (isInitial) {
        this.startFadeIn(INITIAL_FADE_SEC);
      }
      await this.audio.play();
      this.setState("playing");
      return true;
    } catch {
      this.fading = false;
      this.setState("standby");
      return false;
    }
  }

  public tickFallbackVolume(nowMs: number) {
    if (this.gainNode || this.state !== "playing" || !this.fading) return;
    const elapsed = (nowMs - this.fadeStartMs) / 1000;
    const t = Math.max(0, Math.min(1, elapsed / this.fadeDurationSec));
    const eased = t * t * (3 - 2 * t);
    this.audio.volume = eased * TARGET_GAIN;
    if (t >= 1) this.fading = false;
  }

  public async toggleMute() {
    if (this.state === "playing") {
      this.userMuted = true;
      this.setState("muted");
      this.rampGainTo(0.0001, 0.55);
      if (!this.gainNode) this.audio.volume = 0;
      window.setTimeout(() => {
        if (this.userMuted) this.audio.pause();
      }, 600);
      return;
    }

    this.userMuted = false;
    this.ensureGraph();
    if (this.ctx && this.ctx.state === "suspended") {
      await this.ctx.resume().catch(() => {});
    }
    const atStart = this.audio.currentTime < 0.2;
    if (atStart) {
      this.startFadeIn(INITIAL_FADE_SEC);
    } else {
      this.rampGainTo(TARGET_GAIN, 1.2);
      if (!this.gainNode) this.audio.volume = TARGET_GAIN;
    }
    await this.audio.play().catch(() => {});
    this.setState("playing");
  }
}
