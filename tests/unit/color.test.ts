import { expect, it } from 'vitest'
import { hexToRgb, rotateHue } from '../../src/renderer/gfx/color.ts'

it('parses hex colours', () => expect(hexToRgb('#ff0080')).toEqual([1, 0, 128 / 255]))

it('a third of a turn maps red to green, and a full turn is the identity', () => {
  const close = (a: number[], b: number[]) => a.forEach((v, i) => expect(v).toBeCloseTo(b[i], 5))
  close(rotateHue([1, 0, 0], 1 / 3), [0, 1, 0])
  close(rotateHue([0.2, 0.5, 0.9], 1), [0.2, 0.5, 0.9])
})
