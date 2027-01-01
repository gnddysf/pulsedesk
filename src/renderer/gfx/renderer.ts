import { type AudioFrame, BAND_COUNT, emptyFrame } from '../../shared/audio.ts'
import type { EffectId, Scene } from '../../shared/settings.ts'
import { paletteToRgb } from './color.ts'
import { DRAW_ORDER, EFFECTS } from './registry.ts'
import type { EffectInstance } from './types.ts'

/** Long enough to be rare, short enough that shader floats keep sub-pixel precision. */
const TIME_WRAP = 1200 * Math.PI
const PEAK_FALL_PER_S = 0.55

/** Draws a scene onto one transparent canvas. Used by the overlay and by the previews. */
export class Renderer {
  private readonly gl: WebGL2RenderingContext
  private readonly effects = new Map<EffectId, { instance: EffectInstance; time: number }>()
  private readonly failed = new Set<EffectId>()
  private spectrum: WebGLTexture | null = null
  private readonly pixels = new Uint8Array(BAND_COUNT * 2)
  private readonly peaks = new Float32Array(BAND_COUNT)
  private readonly scaled = emptyFrame()
  private hue = 0

  constructor(private readonly canvas: HTMLCanvasElement) {
    const gl = canvas.getContext('webgl2', {
      alpha: true,
      premultipliedAlpha: true,
      antialias: false,
      depth: false,
      stencil: false,
      powerPreference: 'low-power',
    })
    if (!gl) throw new Error('WebGL2 is not available on this system')
    this.gl = gl
    this.initialise()
    // The GPU process can restart (driver update, sleep). Rebuild everything when it does.
    canvas.addEventListener('webglcontextlost', (e) => {
      e.preventDefault()
      this.effects.clear()
    })
    canvas.addEventListener('webglcontextrestored', () => this.initialise())
  }

  private initialise() {
    const { gl } = this
    this.spectrum = gl.createTexture()
    gl.activeTexture(gl.TEXTURE0)
    gl.bindTexture(gl.TEXTURE_2D, this.spectrum)
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1)
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, BAND_COUNT, 2, 0, gl.RED, gl.UNSIGNED_BYTE, this.pixels)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
    gl.enable(gl.BLEND)
    // Screen blending: overlapping lights brighten each other but never exceed valid alpha.
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_COLOR)
  }

  resize(width: number, height: number) {
    const w = Math.max(1, Math.round(width))
    const h = Math.max(1, Math.round(height))
    if (this.canvas.width !== w) this.canvas.width = w
    if (this.canvas.height !== h) this.canvas.height = h
  }

  render(scene: Scene, audio: AudioFrame, dt: number) {
    const { gl } = this
    if (gl.isContextLost()) return
    const { width, height } = this.canvas
    gl.viewport(0, 0, width, height)
    gl.clearColor(0, 0, 0, 0)
    gl.clear(gl.COLOR_BUFFER_BIT)

    for (let i = 0; i < BAND_COUNT; i++) {
      this.peaks[i] = Math.max(audio.bands[i], this.peaks[i] - PEAK_FALL_PER_S * dt)
      this.pixels[i] = audio.bands[i] * 255
      this.pixels[BAND_COUNT + i] = this.peaks[i] * 255
    }
    gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, BAND_COUNT, 2, gl.RED, gl.UNSIGNED_BYTE, this.pixels)
    this.hue = scene.theme.cycle ? (this.hue + dt * 0.06) % 1 : 0

    for (const id of DRAW_ORDER) {
      const settings = scene.effects[id]
      let entry = this.effects.get(id)
      if (!settings.enabled) {
        if (entry) {
          entry.instance.dispose()
          this.effects.delete(id)
        }
        continue
      }
      if (this.failed.has(id)) continue
      if (!entry) {
        try {
          entry = { instance: EFFECTS[id].create(gl), time: 0 }
        } catch (error) {
          // One broken effect must not take the others down with it.
          this.failed.add(id)
          console.error(`Effect "${id}" is unavailable:`, error)
          continue
        }
        this.effects.set(id, entry)
      }
      entry.time = (entry.time + dt * settings.speed) % TIME_WRAP

      const a = this.scaled
      a.bands = audio.bands
      a.silent = audio.silent
      for (const k of ['bass', 'mid', 'treble', 'level'] as const) {
        a[k] = Math.min(1, audio[k] * settings.sensitivity)
      }
      a.beat = Math.min(1, audio.beat * Math.min(1.5, settings.sensitivity))
      entry.instance.render({
        gl,
        width,
        height,
        dt,
        time: entry.time,
        audio: a,
        settings,
        colors: paletteToRgb(settings.colors ?? scene.theme.colors, settings.colors ? 0 : this.hue),
      })
    }
  }

  get failedEffects(): EffectId[] {
    return [...this.failed]
  }

  dispose() {
    for (const { instance } of this.effects.values()) instance.dispose()
    this.effects.clear()
    this.gl.deleteTexture(this.spectrum)
  }
}
