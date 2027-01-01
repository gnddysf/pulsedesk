import { describe, expect, it } from 'vitest'
import {
  Analyzer,
  BAND_COUNT,
  bandFrequency,
  emptyFrame,
  packFrame,
  unpackFrame,
} from '../../src/shared/audio.ts'

const RATE = 48000
const FFT = 2048
const DT = 1 / 60

/** Same maths as AnalyserNode: Blackman window, |X|/N, in dB. Real samples in, no shortcuts. */
function spectrum(sample: (t: number) => number): Float32Array {
  const x = new Float64Array(FFT)
  for (let n = 0; n < FFT; n++) {
    const a = (2 * Math.PI * n) / FFT
    x[n] = sample(n / RATE) * (0.42 - 0.5 * Math.cos(a) + 0.08 * Math.cos(2 * a))
  }
  const out = new Float32Array(FFT / 2)
  for (let k = 0; k < out.length; k++) {
    let re = 0
    let im = 0
    for (let n = 0; n < FFT; n++) {
      const a = (2 * Math.PI * ((k * n) % FFT)) / FFT
      re += x[n] * Math.cos(a)
      im -= x[n] * Math.sin(a)
    }
    out[k] = 20 * Math.log10(Math.hypot(re, im) / FFT)
  }
  return out
}
const tone = (hz: number, amp = 0.3) => spectrum((t) => amp * Math.sin(2 * Math.PI * hz * t))
const SILENCE = new Float32Array(FFT / 2).fill(-Infinity)

function settle(spec: Float32Array, frames = 60) {
  const a = new Analyzer(RATE, FFT)
  for (let i = 0; i < frames; i++) a.update(spec, DT)
  return a.frame
}

describe('frequency split', () => {
  it.each([
    [80, 'bass'],
    [1000, 'mid'],
    [8000, 'treble'],
  ] as const)('a %i Hz tone drives %s the most', (hz, name) => {
    const f = settle(tone(hz))
    const others = (['bass', 'mid', 'treble'] as const).filter((n) => n !== name)
    for (const o of others) expect(f[name]).toBeGreaterThan(f[o] * 1.5)
  })

  it.each([60, 440, 3000, 12000])('the peak band matches a %i Hz tone', (hz) => {
    const { bands } = settle(tone(hz))
    const peak = bands.indexOf(Math.max(...bands))
    const octavesOff = Math.abs(Math.log2(bandFrequency(peak + 0.5) / hz))
    expect(octavesOff).toBeLessThan(0.35)
  })
})

describe('levels', () => {
  it('stays at exactly zero for digital silence', () => {
    const f = settle(SILENCE)
    expect(f.silent).toBe(true)
    expect([f.bass, f.mid, f.treble, f.level, f.beat, ...f.bands].every((v) => v === 0)).toBe(true)
  })

  it('decays back to near zero when the sound stops', () => {
    const a = new Analyzer(RATE, FFT)
    const loud = tone(1000)
    for (let i = 0; i < 30; i++) a.update(loud, DT)
    expect(a.frame.mid).toBeGreaterThan(0.2)
    for (let i = 0; i < 90; i++) a.update(SILENCE, DT)
    expect(a.frame.silent).toBe(true)
    expect(a.frame.level).toBeLessThan(0.01)
  })

  it('shrinks steadily as the music is turned down, to nothing at the end', () => {
    // Each step is 12 dB quieter.
    const mids = [0.5, 0.125, 0.031, 0.0078, 0.002, 0.0005].map(
      (amp) => settle(tone(440, amp), 1200).mid,
    )
    for (let i = 1; i < mids.length; i++)
      expect(mids[i]).toBeLessThanOrEqual(mids[i - 1] * 0.95 + 1e-9)
    expect(mids[2]).toBeLessThan(mids[0] * 0.75)
    expect(mids.at(-1)).toBeLessThan(mids[0] * 0.1)
  })

  it('follows the system volume, and treats mute as silence', () => {
    const at = (volume: number) => {
      const a = new Analyzer(RATE, FFT)
      const spec = tone(440)
      for (let i = 0; i < 60; i++) a.update(spec, DT, volume)
      return a.frame
    }
    expect(at(0.25).mid).toBeLessThan(at(1).mid * 0.75)
    expect(at(0.25).mid).toBeGreaterThan(at(1).mid * 0.5)
    expect(at(0.02).mid).toBeLessThan(at(0.25).mid * 0.6)
    expect(at(0)).toMatchObject({ silent: true, mid: 0, level: 0 })
  })

  it('keeps every output within 0..1', () => {
    const f = settle(spectrum((t) => Math.sign(Math.sin(2 * Math.PI * 100 * t))))
    for (const v of [f.bass, f.mid, f.treble, f.level, ...f.bands]) {
      expect(v).toBeGreaterThanOrEqual(0)
      expect(v).toBeLessThanOrEqual(1)
    }
  })
})

describe('beat detection', () => {
  function countBeats(kick: Float32Array, rest: Float32Array, period: number, seconds: number) {
    const a = new Analyzer(RATE, FFT)
    let beats = 0
    let last = 0
    for (let i = 0; i < seconds * 60; i++) {
      a.update(i % period < 6 ? kick : rest, DT)
      if (a.frame.beat > last) beats++
      last = a.frame.beat
    }
    return beats
  }

  it('counts one beat per kick at 120 BPM', () => {
    const beats = countBeats(tone(60, 0.5), tone(2000, 0.05), 30, 8)
    expect(beats).toBeGreaterThanOrEqual(15)
    expect(beats).toBeLessThanOrEqual(16)
  })

  it('does not fire repeatedly on a sustained bass note', () => {
    const drone = tone(60, 0.5)
    expect(countBeats(drone, drone, 30, 8)).toBeLessThanOrEqual(1)
  })
})

it('frames survive packing', () => {
  const f = {
    ...emptyFrame(),
    bass: 0.25,
    mid: 0.5,
    treble: 0.75,
    level: 0.125,
    beat: 1,
    silent: false,
  }
  f.bands[BAND_COUNT - 1] = 0.5
  const out = emptyFrame()
  unpackFrame(packFrame(f), out)
  expect(out).toEqual(f)
})
