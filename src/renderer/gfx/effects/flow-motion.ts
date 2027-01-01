import { quadEffect } from '../quad-effect.ts'

/** Silky filaments in a slow fluid field that the bass stretches and the treble lights up. */
export default quadEffect({
  kind: 'ambient',
  regions: () => [[0, 0, 1, 1]],
  fragment: `
void main() {
  vec2 p = centred() * 2.1 / uSize;
  float t = uTime * .16;
  vec2 q = vec2(noise(p + vec2(t, -t * .7)), noise(p + vec2(5.2 - t * .8, 1.3 + t)));
  float n = noise(p * 1.3 + q * (2.2 + uBass * .9) + vec2(-t, t * .6));
  float f = n * 5. + q.x * 2.;
  float ridge = 1. - abs(fract(f) * 2. - 1.);
  float thread = pow(ridge, 14.) , veil = pow(ridge, 3.);
  float drive = spec(.05 + n * .7);
  float light = thread * (.18 + drive * 2.) + veil * (.03 + .5 * uLevel * drive);
  // Keep the middle of the screen calm enough to read through.
  float vignette = mix(.35, 1., smoothstep(.1, .65, length((vUv - .5) * vec2(1.1, 1.))));
  emit(pal(q.y * .8 + n * .5 + uTime * .025) * light * vignette + thread * uTreble * .25 * vignette);
}`,
})
