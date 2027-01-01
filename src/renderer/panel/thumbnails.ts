import { type AudioFrame, BAND_COUNT, emptyFrame } from '../../shared/audio.ts'
import { EFFECT_IDS, type EffectId, type Scene } from '../../shared/settings.ts'
import { Renderer } from '../gfx/renderer.ts'

const WIDTH = 440
const HEIGHT = 248

/** Made-up audio, used only for the small library pictures. */
function demoAudio(t: number, f: AudioFrame): AudioFrame {
  const beat = Math.exp(-(t % 0.55) * 7)
  for (let i = 0; i < BAND_COUNT; i++) {
    const wobble = 0.5 + 0.5 * Math.sin(i * 0.9 + t * 5) * Math.sin(i * 0.37 - t * 3)
    f.bands[i] = Math.min(1, (0.25 + 0.6 * wobble) * (1 - i / 110) + (i < 14 ? beat * 0.35 : 0))
  }
  f.bass = 0.35 + 0.5 * beat
  f.mid = 0.5 + 0.15 * Math.sin(t * 2)
  f.treble = 0.45
  f.level = 0.5
  f.beat = beat
  f.silent = false
  return f
}

/** One shared WebGL context draws every thumbnail; browsers limit how many contexts may exist. */
export class ThumbnailPainter {
  private readonly canvas = document.createElement('canvas')
  private readonly renderer = new Renderer(this.canvas)
  private readonly audio = emptyFrame()
  private time = 0

  constructor() {
    this.renderer.resize(WIDTH, HEIGHT)
  }

  private only(scene: Scene, id: EffectId): Scene {
    const effects = { ...scene.effects }
    for (const other of EFFECT_IDS) effects[other] = { ...effects[other], enabled: other === id }
    // Thumbnails show the effect's character, not the user's tuning.
    Object.assign(effects[id], { opacity: 1, size: 1.25, sensitivity: 1, speed: 1 })
    return { ...scene, effects }
  }

  paint(target: HTMLCanvasElement, scene: Scene, id: EffectId, dt: number) {
    this.time += dt
    this.renderer.render(this.only(scene, id), demoAudio(this.time, this.audio), dt)
    if (target.width !== WIDTH) target.width = WIDTH
    if (target.height !== HEIGHT) target.height = HEIGHT
    const ctx = target.getContext('2d')!
    ctx.clearRect(0, 0, WIDTH, HEIGHT)
    ctx.drawImage(this.canvas, 0, 0)
  }

  /** A still picture, taken after the effect has had a moment to develop. */
  still(target: HTMLCanvasElement, scene: Scene, id: EffectId) {
    this.time = 0
    const steps = id === 'particle-storm' ? 50 : id === 'radial-pulse' ? 24 : 2
    for (let i = 0; i < steps; i++) this.paint(target, scene, id, 1 / 30)
  }
}
