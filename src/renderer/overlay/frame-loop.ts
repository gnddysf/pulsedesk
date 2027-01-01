import type { Fps } from '../../shared/settings.ts'

/** Let tails and peaks finish falling before fading out. */
const HOLD_S = 0.7
const FADE_OUT_S = 0.6
const FADE_IN_S = 0.15

/**
 * Drives rendering at a capped rate and, in silence, fades out and then stops completely:
 * no timers, no frames, no GPU work until sound returns.
 */
export class FrameLoop {
  fps: Fps = 60
  fadeOnSilence = true
  active = true

  private running = false
  private paused = false
  private silent = true
  private quietFor = 0
  private visibility = 0
  private last = 0

  constructor(
    private readonly draw: (dt: number, visibility: number) => void,
    private readonly schedule: (cb: (now: number) => void) => void = (cb) =>
      requestAnimationFrame(cb),
  ) {}

  get sleeping() {
    return !this.running
  }

  setSilent(silent: boolean) {
    this.silent = silent
    if (!silent) this.wake()
  }

  /** Holds the last frame until resumed, whatever the audio does. */
  setPaused(paused: boolean) {
    this.paused = paused
    if (!paused) this.wake()
  }

  wake() {
    if (this.running || this.paused) return
    this.running = true
    this.last = 0
    this.schedule(this.step)
  }

  private readonly step = (now: number) => {
    if (this.paused) {
      this.running = false
      return
    }
    // A small tolerance keeps a 60 fps cap from skipping every other frame on a 60 Hz display.
    if (this.last && this.fps && now - this.last < 1000 / this.fps - 3) {
      this.schedule(this.step)
      return
    }
    const dt = this.last ? Math.min(0.1, (now - this.last) / 1000) : 1 / 60
    this.last = now

    this.quietFor = this.silent ? this.quietFor + dt : 0
    const hide = this.fadeOnSilence && this.quietFor > HOLD_S
    this.visibility = hide
      ? Math.max(0, this.visibility - dt / FADE_OUT_S)
      : Math.min(1, this.visibility + dt / FADE_IN_S)
    this.draw(dt, this.visibility)

    if (!this.active || (hide && this.visibility === 0)) this.running = false
    else this.schedule(this.step)
  }
}
