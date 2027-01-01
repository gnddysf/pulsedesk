import type { EffectId } from '../../shared/settings.ts'
import type { EffectDefinition } from './types.ts'
import ambientGlow from './effects/ambient-glow.ts'
import audioRings from './effects/audio-rings.ts'
import bottomVisualizer from './effects/bottom-visualizer.ts'
import edgeSpectrum from './effects/edge-spectrum.ts'
import flowMotion from './effects/flow-motion.ts'
import neonWaves from './effects/neon-waves.ts'
import particleStorm from './effects/particle-storm.ts'
import radialPulse from './effects/radial-pulse.ts'

/** Draw order, back to front. The Record type makes a missing effect a compile error. */
export const EFFECTS: Record<EffectId, EffectDefinition> = {
  'flow-motion': flowMotion,
  'ambient-glow': ambientGlow,
  'particle-storm': particleStorm,
  'neon-waves': neonWaves,
  'audio-rings': audioRings,
  'radial-pulse': radialPulse,
  'bottom-visualizer': bottomVisualizer,
  'edge-spectrum': edgeSpectrum,
}
export const DRAW_ORDER = Object.keys(EFFECTS) as EffectId[]
