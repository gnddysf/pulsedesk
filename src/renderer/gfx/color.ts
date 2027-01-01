import type { Palette } from '../../shared/settings.ts'
import type { Rgb } from './types.ts'

export const hexToRgb = (hex: string): Rgb => {
  const n = parseInt(hex.slice(1), 16)
  return [(n >> 16) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255]
}

/** Rotates hue around the grey axis; `turn` is 0..1. */
export function rotateHue([r, g, b]: Rgb, turn: number): Rgb {
  const c = Math.cos(turn * 2 * Math.PI)
  const s = Math.sin(turn * 2 * Math.PI) / Math.sqrt(3)
  const k = (1 - c) / 3
  const clamp = (x: number) => Math.min(1, Math.max(0, x))
  return [
    clamp(r * (c + k) + g * (k - s) + b * (k + s)),
    clamp(r * (k + s) + g * (c + k) + b * (k - s)),
    clamp(r * (k - s) + g * (k + s) + b * (c + k)),
  ]
}

export const paletteToRgb = (p: Palette, turn: number) =>
  p.map((hex) => (turn ? rotateHue(hexToRgb(hex), turn) : hexToRgb(hex))) as [Rgb, Rgb, Rgb]
