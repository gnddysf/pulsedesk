import { edgeRegions, quadEffect } from '../quad-effect.ts'

const DEPTH = 0.13

/** Segmented bars growing inwards from every edge; bass at bottom centre, treble at the top. */
export default quadEffect({
  kind: 'edge',
  regions: (ctx) => edgeRegions(ctx, DEPTH * 1.5 * ctx.settings.size),
  fragment: `
void main() {
  float side = min(uRes.x, uRes.y);
  vec2 p = vUv * uRes / side, size = uRes / side;
  vec2 q = min(p, size - p);
  bool horizontal = q.y < q.x;
  float d = horizontal ? q.y : q.x;

  // Distance along the perimeter from the bottom centre, 0..1 up to the top centre.
  float half_ = size.x + size.y;
  float cx = abs(p.x - size.x * .5);
  float along = !horizontal ? size.x * .5 + p.y : p.y < size.y * .5 ? cx : half_ - cx;
  float pitch = .0165;
  float id = (floor(along / pitch) + .5) * pitch / half_;
  float amp = spec(id * .96 + .01);
  float reach = ${DEPTH} * uSize * (.035 + amp * (.9 + .25 * uBeat));

  float across = abs(fract(along / pitch) - .5);
  float bar = smoothstep(.36, .28, across);
  float segment = .72 + .28 * smoothstep(.5, .32, abs(fract(d / .0085) - .5));
  float body = bar * segment * smoothstep(reach, reach - .003, d);
  float tip = bar * exp(-sq((d - reach) / .0035)) * smoothstep(.02, .15, amp);
  float halo = exp(-d / (.012 + reach * .55)) * (.1 + amp * .6);

  vec3 c = pal(id * .8 + uTime * .05);
  float fade = .45 + .55 * d / max(reach, .001);
  emit(c * (body * fade * 1.5 + halo) * 1.4 + mix(c, vec3(1), .6) * tip * 1.5);
}`,
})
