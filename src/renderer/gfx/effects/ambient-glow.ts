import { edgeRegions, quadEffect } from '../quad-effect.ts'

/** Soft light spilling in from the screen border, like bias lighting behind a monitor. */
export default quadEffect({
  kind: 'edge',
  regions: (ctx) => edgeRegions(ctx, 0.3 * ctx.settings.size),
  fragment: `
void main() {
  vec2 p = centred();
  vec2 q = min(vUv, 1. - vUv) * uRes / min(uRes.x, uRes.y);
  // Smooth minimum, so the corners round off instead of showing a diagonal seam.
  float k = .07, h = max(k - abs(q.x - q.y), 0.) / k;
  float d = max(0., min(q.x, q.y) - h * h * k * .25);
  float angle = atan(p.y, p.x);
  vec2 ring = vec2(cos(angle), sin(angle));
  float drift = noise(ring * 1.6 + uTime * .22);
  float local = mix(uBass, uMid, smoothstep(.25, .75, drift));
  float depth = .3 * uSize;
  float reach = depth * (.1 + .16 * local + .07 * uBeat) * (.7 + .6 * drift);
  float glow = exp(-d / reach) * (.22 + 1.7 * local + .5 * uBeat);
  vec3 c = pal(angle / 6.28318 + drift * .25 + uTime * .035);
  emit(c * glow * smoothstep(depth, depth * .5, d));
}`,
})
