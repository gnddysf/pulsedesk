import { centreRegion, quadEffect } from '../quad-effect.ts'

const MAX_PULSES = 6
const LIFETIME = 1.5

/** A core that breathes with the bass and throws a shockwave on every detected beat. */
export default quadEffect({
  kind: 'center',
  regions: (ctx) => centreRegion(ctx, 0.5 * ctx.settings.size),
  setup() {
    // Ages in seconds; anything past LIFETIME is drawn as nothing.
    const ages = new Float32Array(MAX_PULSES).fill(LIFETIME)
    let next = 0
    let previousBeat = 0
    return ({ gl, dt, audio, settings }, program) => {
      for (let i = 0; i < MAX_PULSES; i++) {
        ages[i] = Math.min(LIFETIME, ages[i] + dt * settings.speed)
      }
      if (audio.beat > previousBeat + 0.2) {
        ages[next] = 0
        next = (next + 1) % MAX_PULSES
      }
      previousBeat = audio.beat
      gl.uniform1fv(program.location('uAges'), ages)
    }
  },
  fragment: `
uniform float uAges[${MAX_PULSES}];
void main() {
  vec2 p = centred() / uSize;
  float r = length(p);
  vec3 light = vec3(0);
  for (int i = 0; i < ${MAX_PULSES}; i++) {
    // GPUs may round x/x above 1, and pow() of a negative base is NaN, which blanks the frame.
    float age = min(1., uAges[i] / ${LIFETIME.toFixed(1)});
    float radius = .05 + .42 * (1. - pow(max(0., 1. - age), 2.5));
    float fade = pow(max(0., 1. - age), 1.6);
    float d = r - radius;
    float front = exp(-sq(d / (.003 + .006 * age)));
    float wake = d < 0. ? exp(d / .045) * .45 : 0.;
    light += pal(.1 + age * .6 + uTime * .03) * (front * 1.3 + wake) * fade;
  }
  float core = .035 + .05 * uBass + .015 * uBeat;
  light += mix(pal(uTime * .05), vec3(1), .25) * exp(-sq(r / core)) * (.25 + uBass);
  float ray = spec(abs(atan(p.x, p.y)) / 3.14159 * .8);
  light += pal(.5 + uTime * .05) * ray * ray * exp(-r / (.03 + .07 * ray)) * smoothstep(.02, .06, r) * .9;
  emit(light * smoothstep(.5, .42, r));
}`,
})
