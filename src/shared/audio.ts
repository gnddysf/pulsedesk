/** Turns FFT magnitudes into the smoothed, normalised values the effects are driven by. */

export const BAND_COUNT = 64
const MIN_HZ = 35
const MAX_HZ = 16000

/** Anything quieter than this is treated as silence (the loopback stream is digitally silent). */
const SILENCE_DB = -85
/** The loudest recent band and everything down to `RANGE_DB` below it make up the picture. */
const RANGE_DB = 42
const GAIN_FLOOR_DB = -62
const GAIN_RELEASE_DB_PER_S = 4
/**
 * How big that picture is drawn: full size for normally mastered music, nothing at all at the
 * quiet end. Turning a player down must visibly calm the effects.
 */
const LOUD_DB = -28
const QUIET_DB = -68
/** Listening at a quarter of the system volume is normal, so the slider acts gently until near 0. */
const VOLUME_CURVE = 0.3
/** Music has roughly -3 to -4 dB/octave slope; compensate so treble is visible too. */
const TILT_DB_PER_OCTAVE = 3

export interface AudioFrame {
  bands: Float32Array
  bass: number
  mid: number
  treble: number
  level: number
  /** Jumps up on a detected kick, to 1 at full loudness, then decays. */
  beat: number
  silent: boolean
}

export const emptyFrame = (): AudioFrame => ({
  bands: new Float32Array(BAND_COUNT),
  bass: 0,
  mid: 0,
  treble: 0,
  level: 0,
  beat: 0,
  silent: true,
})

export const bandFrequency = (i: number) => MIN_HZ * (MAX_HZ / MIN_HZ) ** (i / BAND_COUNT)

const clamp01 = (x: number) => Math.min(1, Math.max(0, x))
const follow = (from: number, to: number, attack: number, release: number, dt: number) =>
  to + (from - to) * Math.exp(-dt * (to > from ? attack : release))

export class Analyzer {
  readonly frame = emptyFrame()
  private readonly raw = new Float32Array(BAND_COUNT)
  private gainDb = GAIN_FLOOR_DB
  private bassAverage = 0
  private previousBass = 0
  private sinceBeat = 1

  constructor(
    private readonly sampleRate: number,
    private readonly fftSize: number,
  ) {}

  /**
   * `spectrumDb` is the output of AnalyserNode.getFloatFrequencyData with smoothing disabled.
   * `volume` is the system volume, 0..1, which captured audio does not reflect.
   */
  update(spectrumDb: Float32Array, dt: number, volume = 1): AudioFrame {
    const f = this.frame
    const binHz = this.sampleRate / this.fftSize
    let loudest = -Infinity

    for (let b = 0; b < BAND_COUNT; b++) {
      const lo = bandFrequency(b) / binHz
      const hi = bandFrequency(b + 1) / binHz
      let db = -Infinity
      if (hi - lo < 1) {
        // Low bands are narrower than one FFT bin: interpolate instead of repeating bins.
        const centre = (lo + hi) / 2
        const i = Math.floor(centre)
        const a = Math.max(-200, spectrumDb[i])
        const c = Math.max(-200, spectrumDb[i + 1])
        db = a + (c - a) * (centre - i)
      } else {
        const end = Math.min(spectrumDb.length, Math.ceil(hi))
        for (let i = Math.floor(lo); i < end; i++) if (spectrumDb[i] > db) db = spectrumDb[i]
      }
      if (db > loudest) loudest = db
      this.raw[b] = db + Math.log2(bandFrequency(b) / 1000) * TILT_DB_PER_OCTAVE
    }

    f.silent = loudest < SILENCE_DB || volume <= 0
    let peak = GAIN_FLOOR_DB
    for (const db of this.raw) if (db > peak) peak = db
    this.gainDb = Math.max(
      f.silent ? GAIN_FLOOR_DB : peak,
      this.gainDb - GAIN_RELEASE_DB_PER_S * dt,
    )

    const loudness = clamp01((this.gainDb - QUIET_DB) / (LOUD_DB - QUIET_DB))
    const scale = f.silent ? 0 : loudness * volume ** VOLUME_CURVE

    let bass = 0
    let mid = 0
    let treble = 0
    const count = [0, 0, 0]
    for (let b = 0; b < BAND_COUNT; b++) {
      const linear = f.silent ? 0 : clamp01((this.raw[b] - this.gainDb + RANGE_DB) / RANGE_DB)
      const target = linear ** 1.6
      f.bands[b] = follow(f.bands[b], target * scale, 45, 9, dt)
      const hz = bandFrequency(b + 0.5)
      if (hz < 250) ((bass += target ** 2), count[0]++)
      else if (hz < 4000) ((mid += target ** 2), count[1]++)
      else ((treble += target ** 2), count[2]++)
    }
    bass = Math.sqrt(bass / count[0])
    mid = Math.sqrt(mid / count[1])
    treble = Math.sqrt(treble / count[2])

    // Rhythm is judged at full size, so beats are found in quiet music too, just drawn smaller.
    this.detectBeat(bass, scale, dt)
    bass *= scale
    mid *= scale
    treble *= scale
    f.bass = follow(f.bass, bass, 40, 8, dt)
    f.mid = follow(f.mid, mid, 40, 8, dt)
    f.treble = follow(f.treble, treble, 40, 10, dt)
    f.level = follow(f.level, bass * 0.45 + mid * 0.35 + treble * 0.2, 30, 5, dt)
    return f
  }

  private detectBeat(bass: number, scale: number, dt: number) {
    this.sinceBeat += dt
    const rising = bass - this.previousBass > 0.04
    if (rising && bass > 0.3 && bass > this.bassAverage * 1.25 && this.sinceBeat > 0.2) {
      this.frame.beat = scale
      this.sinceBeat = 0
    } else {
      this.frame.beat *= Math.exp(-dt * 7)
    }
    this.previousBass = bass
    this.bassAverage += (bass - this.bassAverage) * (1 - Math.exp(-dt * 2.5))
  }
}

/** Frames cross process boundaries 60 times a second, so they travel as one flat array. */
export function packFrame(f: AudioFrame): Float32Array {
  const out = new Float32Array(BAND_COUNT + 6)
  out.set(f.bands)
  out.set([f.bass, f.mid, f.treble, f.level, f.beat, f.silent ? 1 : 0], BAND_COUNT)
  return out
}

export function unpackFrame(data: Float32Array, into: AudioFrame): void {
  into.bands.set(data.subarray(0, BAND_COUNT))
  into.bass = data[BAND_COUNT]
  into.mid = data[BAND_COUNT + 1]
  into.treble = data[BAND_COUNT + 2]
  into.level = data[BAND_COUNT + 3]
  into.beat = data[BAND_COUNT + 4]
  into.silent = data[BAND_COUNT + 5] === 1
}
