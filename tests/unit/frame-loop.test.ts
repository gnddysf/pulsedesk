import { beforeEach, describe, expect, it } from 'vitest'
import { FrameLoop } from '../../src/renderer/overlay/frame-loop.ts'

describe('FrameLoop', () => {
  let pending: ((now: number) => void) | null
  let now: number
  let draws: number[]
  let loop: FrameLoop

  /** Plays display refreshes, as a browser would, for as long as the loop keeps asking. */
  function run(seconds: number, hz = 60) {
    for (let i = 0; i < seconds * hz && pending; i++) {
      now += 1000 / hz
      const cb = pending
      pending = null
      cb(now)
    }
  }

  beforeEach(() => {
    pending = null
    now = 1000
    draws = []
    loop = new FrameLoop(
      (_dt, visibility) => draws.push(visibility),
      (cb) => (pending = cb),
    )
  })

  it('stops scheduling frames after silence and resumes with sound', () => {
    loop.setSilent(false)
    run(1)
    loop.setSilent(true)
    run(5)
    expect(loop.sleeping).toBe(true)
    expect(draws.at(-1)).toBe(0)

    const before = draws.length
    loop.setSilent(false)
    run(1)
    expect(draws.length).toBeGreaterThan(before + 50)
    expect(draws.at(-1)).toBe(1)
  })

  it('keeps running in silence when fading is turned off', () => {
    loop.fadeOnSilence = false
    loop.wake()
    run(10)
    expect(loop.sleeping).toBe(false)
    expect(draws.at(-1)).toBe(1)
  })

  it.each([
    [30, 60, 30],
    [60, 60, 60],
    [60, 144, 72],
    [0, 144, 144],
  ] as const)('a %i fps cap on a %i Hz display draws %i fps', (fps, hz, expected) => {
    loop.fps = fps
    loop.setSilent(false)
    run(2, hz)
    expect(draws.length / 2).toBeGreaterThan(expected - 2)
    expect(draws.length / 2).toBeLessThan(expected + 2)
  })

  it('draws nothing while paused, even with sound, and resumes after', () => {
    loop.setSilent(false)
    run(1)
    loop.setPaused(true)
    run(1)
    const before = draws.length
    loop.setSilent(false)
    run(1)
    expect(draws.length).toBe(before)
    loop.setPaused(false)
    run(1)
    expect(draws.length).toBeGreaterThan(before + 50)
  })

  it('draws one last frame and stops when no effect is active', () => {
    loop.active = false
    loop.wake()
    run(1)
    expect(draws).toHaveLength(1)
    expect(loop.sleeping).toBe(true)
  })
})
