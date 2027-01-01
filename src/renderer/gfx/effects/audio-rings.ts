import { centreRegion, quadEffect } from '../quad-effect.ts'

/** Concentric rings whose outline is bent by the live spectrum, mirrored left to right. */
export default quadEffect({
  kind: 'center',
  regions: (ctx) => centreRegion(ctx, 0.47 * ctx.settings.size),
  fragment: `
void main() {
  vec2 p = centred() / uSize;
  float r = length(p);
  vec3 light = vec3(0);
  for (int i = 0; i < 4; i++) {
    float k = float(i);
    float spin = uTime * (.16 + .07 * k) * (i % 2 == 0 ? 1. : -1.);
    float angle = atan(p.x, p.y) + spin;
    float turn = abs(fract(angle / 6.28318 + .5) * 2. - 1.);
    float amp = spec(turn * .24 + k * .22);
    float radius = .12 + k * .068 + uBass * .03 + amp * .055;
    float d = abs(r - radius);
    float core = exp(-sq(d / (.0016 + .0022 * amp)));
    float glow = .0032 * (.35 + amp * 1.8) / (d + .005);
    vec3 c = pal(k * .22 + turn * .25 + uTime * .04);
    light += c * (glow + core * 1.1) + core * amp * .45;
  }
  emit(light * smoothstep(.46, .36, r) * smoothstep(0., .07, r));
}`,
})
