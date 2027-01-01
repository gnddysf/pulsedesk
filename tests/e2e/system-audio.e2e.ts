import { spawn } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { launch, type Session, until } from './harness.ts'

/**
 * Plays real tones from a separate process and checks that they come back through the system mix.
 * Needs Windows, a working output device and no other sound playing, so CI machines skip it.
 */
const enabled = process.platform === 'win32' && !process.env.CI
let s: Session

function writeTone(file: string, hz: number, seconds: number) {
  const rate = 48000
  const samples = rate * seconds
  const wav = Buffer.alloc(44 + samples * 2)
  wav.write('RIFF', 0)
  wav.writeUInt32LE(36 + samples * 2, 4)
  wav.write('WAVEfmt ', 8)
  wav.writeUInt32LE(16, 16)
  wav.writeUInt16LE(1, 20)
  wav.writeUInt16LE(1, 22)
  wav.writeUInt32LE(rate, 24)
  wav.writeUInt32LE(rate * 2, 28)
  wav.writeUInt16LE(2, 32)
  wav.writeUInt16LE(16, 34)
  wav.write('data', 36)
  wav.writeUInt32LE(samples * 2, 40)
  for (let i = 0; i < samples; i++) {
    wav.writeInt16LE(Math.round(Math.sin((2 * Math.PI * hz * i) / rate) * 1300), 44 + i * 2)
  }
  fs.writeFileSync(file, wav)
}

const play = (file: string) =>
  new Promise<void>((resolve) =>
    spawn('powershell', [
      '-NoProfile',
      '-c',
      `(New-Object Media.SoundPlayer '${file}').PlaySync()`,
    ]).on('exit', () => resolve()),
  )

const meters = () =>
  s.panel.evaluate(() => {
    const read = (k: string) =>
      Number(
        document
          .querySelector<HTMLElement>(`.${k} .track > div`)!
          .style.transform.match(/[\d.]+/)?.[0],
      )
    return { bass: read('bass'), mid: read('mid'), treble: read('treble') }
  })

/** Animation frames the overlay requests during half a second. */
const overlayFrames = async () =>
  (await s.window('overlay')).evaluate(async () => {
    let frames = 0
    const original = window.requestAnimationFrame
    window.requestAnimationFrame = (cb) => (frames++, original.call(window, cb))
    await new Promise((r) => setTimeout(r, 500))
    window.requestAnimationFrame = original
    return frames
  })

/** Stands in for the system volume, so results do not depend on this machine's volume slider. */
const pretendVolume = (volume: number) =>
  s.app.evaluate(
    ({ BrowserWindow }, volume) =>
      BrowserWindow.getAllWindows()
        .find((w) => w.webContents.getURL().includes('/engine.html'))!
        .webContents.send('volume', volume),
    volume,
  )

describe.runIf(enabled)('captured system sound', () => {
  beforeAll(async () => {
    s = await launch({ settings: { layer: 'top' } })
    await s.window('overlay')
    await until('capture to start', () =>
      s.panel.evaluate(async () => (await window.pulse.getStatus()).state === 'running'),
    )
    await pretendVolume(1)
  })
  afterAll(() => s?.close())

  it.each([
    [100, 'bass'],
    [1000, 'mid'],
    [8000, 'treble'],
  ] as const)('a %i Hz tone from another program moves the %s meter', async (hz, name) => {
    const file = path.join(s.profileDir, `${hz}.wav`)
    writeTone(file, hz, 2)
    const done = play(file)
    await until(`${name} to lead`, async () => {
      const m = await meters()
      const others = (['bass', 'mid', 'treble'] as const).filter((k) => k !== name)
      return m[name] > 0.08 && others.every((k) => m[name] > m[k] * 1.3)
    })
    await done
  })

  it('goes quiet when the system is muted, even though sound is still captured', async () => {
    const done = play(path.join(s.profileDir, '1000.wav'))
    await until('the meter to rise', async () => (await meters()).mid > 0.08)
    // Simulates the volume reading instead of touching the real mute button.
    await pretendVolume(0)
    await until('the meter to drop', async () => (await meters()).mid < 0.01, 1000)
    await done
    await pretendVolume(1)
  })

  it('draws while sound plays, then clears the screen and stops rendering in silence', async () => {
    const done = play(path.join(s.profileDir, '1000.wav'))
    await until('the overlay to draw', async () => (await overlayFrames()) > 15)
    await done
    await until('rendering to stop', async () => (await overlayFrames()) === 0)
    const { data } = await s.overlayPixels()
    expect(data.every((byte) => byte === 0)).toBe(true)
    expect(s.errors).toEqual([])
  })
})
