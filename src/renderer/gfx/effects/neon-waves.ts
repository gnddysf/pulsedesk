import { quadEffect } from '../quad-effect.ts'

/** Overlapping neon strings across the middle of the screen, each tied to its own range. */
export default quadEffect({
  kind: 'center',
  regions: ({ settings }) => {
    const h = Math.min(0.5, 0.3 * settings.size)
    return [[0, 0.5 - h, 1, 2 * h]]
  },
  fragment: `
void main() {
  float x = vUv.x * uRes.x / uRes.y;
  float y = vUv.y - .5;
  float window = pow(max(0., sin(3.14159 * vUv.x)), 1.5);
  vec3 light = vec3(0);
  for (int i = 0; i < 5; i++) {
    float k = float(i);
    float energy = spec(.04 + k * .17);
    float amp = uSize * window * (.016 + energy * (.24 - k * .015));
    float f = 2.6 + k * 1.55, t = uTime * (1.1 + k * .23) * (i % 2 == 0 ? 1. : -1.);
    float a = x * f + t, b = x * f * 2.3 - t * 1.4 + k;
    float wave = sin(a) * .72 + sin(b) * .28;
    float slope = amp * f * (cos(a) * .72 + cos(b) * .28 * 2.3);
    float d = abs(y - amp * wave) / sqrt(1. + slope * slope);
    float core = exp(-sq(d / (.0016 + .0018 * energy)));
    float glow = .0045 * (.3 + energy) / (d + .006);
    light += pal(k * .2 + vUv.x * .3 + uTime * .03) * (glow + core * .8) + core * energy * .5;
  }
  // Fade to nothing at the region's border so the glow never shows a cut line.
  float limit = min(.5, .3 * uSize);
  emit(light * smoothstep(0., .12, vUv.x) * smoothstep(1., .88, vUv.x)
             * smoothstep(limit, limit * .45, abs(y)));
}`,
})
