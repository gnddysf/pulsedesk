import { COMMON, FRAGMENT_HELPERS, Program, QUAD_VERTEX } from './glsl.ts'
import type { EffectDefinition, FrameContext, Rect } from './types.ts'

interface QuadEffect {
  kind: EffectDefinition['kind']
  /** GLSL with a `void main()` that calls `emit`. */
  fragment: string
  /** The parts of the screen the effect can touch. Only these pixels are shaded. */
  regions(ctx: FrameContext): Rect[]
  /** Creates per-instance state and returns a hook that uploads extra uniforms. */
  setup?(): (ctx: FrameContext, program: Program) => void
}

/** Builds an effect that is a fragment shader over one or more screen rectangles. */
export function quadEffect(def: QuadEffect): EffectDefinition {
  return {
    kind: def.kind,
    create(gl) {
      const program = new Program(gl, QUAD_VERTEX, COMMON + FRAGMENT_HELPERS + def.fragment)
      const update = def.setup?.()
      return {
        render(ctx) {
          program.use(ctx)
          update?.(ctx, program)
          for (const rect of def.regions(ctx)) {
            gl.uniform4fv(program.location('uRect'), rect)
            gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4)
          }
        },
        dispose: () => program.dispose(),
      }
    },
  }
}

/** Four non-overlapping strips, `depth` being a fraction of the shorter screen side. */
export function edgeRegions({ width, height }: FrameContext, depth: number): Rect[] {
  const px = Math.min(depth, 0.5) * Math.min(width, height)
  const x = px / width
  const y = px / height
  const sides = 1 - 2 * y
  return [
    [0, 0, 1, y],
    [0, 1 - y, 1, y],
    [0, y, x, sides],
    [1 - x, y, x, sides],
  ]
}

/** A centred square, `radius` being a fraction of the shorter screen side. */
export function centreRegion({ width, height }: FrameContext, radius: number): Rect[] {
  const side = Math.min(width, height)
  const x = Math.min(0.5, (radius * side) / width)
  const y = Math.min(0.5, (radius * side) / height)
  return [[0.5 - x, 0.5 - y, 2 * x, 2 * y]]
}
