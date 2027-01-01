import type { AudioFrame } from '../../shared/audio.ts'
import type { EffectSettings } from '../../shared/settings.ts'

export type Rgb = [number, number, number]

/** Everything an effect may read while drawing one frame. */
export interface FrameContext {
  gl: WebGL2RenderingContext
  /** Drawing size in physical pixels. */
  width: number
  height: number
  dt: number
  /** Seconds of animation time, already scaled by the effect's speed setting. */
  time: number
  /** Audio with the effect's sensitivity applied. `bands` is not scaled; see `sensitivity`. */
  audio: AudioFrame
  settings: EffectSettings
  colors: [Rgb, Rgb, Rgb]
}

export interface EffectInstance {
  render(ctx: FrameContext): void
  dispose(): void
}

/**
 * An effect module. `create` compiles GPU resources; the renderer owns the instance's lifetime.
 * Output must be premultiplied alpha, because it is composited straight onto the desktop.
 */
export interface EffectDefinition {
  kind: 'edge' | 'center' | 'ambient'
  create(gl: WebGL2RenderingContext): EffectInstance
}

/** x, y, width, height in 0..1, origin bottom-left. */
export type Rect = [number, number, number, number]
