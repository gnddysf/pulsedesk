import { quadEffect } from '../quad-effect.ts'

const HEIGHT = 0.26

/** Rounded bars along the bottom edge with falling peak caps; bass in the middle. */
export default quadEffect({
  kind: 'edge',
  regions: ({ settings, width, height }) => [
    [0, 0, 1, Math.min(1, (HEIGHT * 1.2 * settings.size * Math.min(width, height)) / height)],
  ],
  fragment: `
void main() {
  float side = min(uRes.x, uRes.y);
  float width = uRes.x / side, y = vUv.y * uRes.y / side;
  float x = (vUv.x - .5) * width;
  float pitch = .019;
  float bars = floor(width * .5 / pitch);
  float id = (floor(abs(x) / pitch) + .5) / bars;
  float cell = (fract(abs(x) / pitch) - .5) * pitch;
  float amp = spec(id * .95), cap = peak(id * .95);
  float h = ${HEIGHT} * uSize, top = .006 + amp * h, w = pitch * .31;

  // Signed distance to a bar with a rounded top.
  float d = length(vec2(cell, max(0., y - (top - w)))) - w;
  float body = smoothstep(.0012, -.0012, d);
  float halo = exp(-max(d, 0.) / .007) * (1. - body) * amp * .5;
  float capY = .012 + cap * h;
  float mark = smoothstep(w, w - .0012, abs(cell)) * smoothstep(.0024, .0012, abs(y - capY))
             * smoothstep(.03, .1, cap);

  vec3 c = pal(id * .6 + y / h * .22 + uTime * .03);
  float shade = .35 + .9 * y / max(top, .01);
  float edge = smoothstep(1., .9, id);
  emit((c * (body * shade * 1.3 + halo) + mix(c, vec3(1), .5) * mark * 1.3) * edge);
}`,
})
