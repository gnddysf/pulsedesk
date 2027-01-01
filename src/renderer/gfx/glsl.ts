import type { FrameContext } from './types.ts'

/** Uniforms and helpers shared by every shader. Row 0 of uSpec is the spectrum, row 1 its peaks. */
export const COMMON = `#version 300 es
precision highp float;
uniform vec2 uRes;
uniform float uTime, uBass, uMid, uTreble, uLevel, uBeat, uSens, uSize, uOpacity;
uniform vec3 uC0, uC1, uC2;
uniform sampler2D uSpec;
`

export const FRAGMENT_HELPERS = `
in vec2 vUv;
out vec4 outColor;

float spec(float x) { return min(1., texture(uSpec, vec2(x, .25)).r * uSens); }
float peak(float x) { return min(1., texture(uSpec, vec2(x, .75)).r * uSens); }

vec3 pal(float t) {
  t = fract(t) * 3.;
  return t < 1. ? mix(uC0, uC1, t) : t < 2. ? mix(uC1, uC2, t - 1.) : mix(uC2, uC0, t - 2.);
}
/** pow() is undefined for negative bases and really does return NaN on some drivers. */
float sq(float x) { return x * x; }
/** Integer hash: float hashes can round differently per call site and tear noise along a line. */
float hash(vec2 p) {
  uvec2 q = uvec2(ivec2(floor(p))) * uvec2(1597334673u, 3812015801u);
  return float(((q.x ^ q.y) * 1597334673u) >> 8) / 16777216.;
}
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3. - 2. * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x),
             mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
}
/** Screen-centred coordinates where 1.0 is the shorter screen side. */
vec2 centred() { return (vUv - .5) * uRes / min(uRes.x, uRes.y); }

/** Writes light as premultiplied colour; the dither hides banding in large soft gradients. */
void emit(vec3 light) {
  light = (1. - exp(-light * 1.25)) * uOpacity;
  light += light * (hash(gl_FragCoord.xy) - .5) * .06;
  light = clamp(light, 0., 1.);
  outColor = vec4(light, max(light.r, max(light.g, light.b)));
}
`

export const QUAD_VERTEX = `${COMMON}
uniform vec4 uRect;
out vec2 vUv;
void main() {
  vec2 corner = vec2(gl_VertexID & 1, gl_VertexID >> 1);
  vUv = uRect.xy + corner * uRect.zw;
  gl_Position = vec4(vUv * 2. - 1., 0., 1.);
}`

export class Program {
  private readonly handle: WebGLProgram
  private readonly locations = new Map<string, WebGLUniformLocation | null>()

  constructor(
    private readonly gl: WebGL2RenderingContext,
    vertex: string,
    fragment: string,
  ) {
    const compile = (type: number, source: string) => {
      const shader = gl.createShader(type)!
      gl.shaderSource(shader, source)
      gl.compileShader(shader)
      return shader
    }
    const vs = compile(gl.VERTEX_SHADER, vertex)
    const fs = compile(gl.FRAGMENT_SHADER, fragment)
    this.handle = gl.createProgram()
    gl.attachShader(this.handle, vs)
    gl.attachShader(this.handle, fs)
    gl.linkProgram(this.handle)
    if (!gl.getProgramParameter(this.handle, gl.LINK_STATUS) && !gl.isContextLost()) {
      const log = [
        gl.getShaderInfoLog(vs),
        gl.getShaderInfoLog(fs),
        gl.getProgramInfoLog(this.handle),
      ]
      throw new Error(`Shader failed to build: ${log.filter(Boolean).join('\n')}`)
    }
    gl.deleteShader(vs)
    gl.deleteShader(fs)
  }

  location(name: string) {
    let loc = this.locations.get(name)
    if (loc === undefined) {
      loc = this.gl.getUniformLocation(this.handle, name)
      this.locations.set(name, loc)
    }
    return loc
  }

  /** Activates the program and uploads the uniforms declared in COMMON. */
  use({ gl, width, height, time, audio, settings, colors }: FrameContext) {
    gl.useProgram(this.handle)
    gl.uniform2f(this.location('uRes'), width, height)
    gl.uniform1f(this.location('uTime'), time)
    gl.uniform1f(this.location('uBass'), audio.bass)
    gl.uniform1f(this.location('uMid'), audio.mid)
    gl.uniform1f(this.location('uTreble'), audio.treble)
    gl.uniform1f(this.location('uLevel'), audio.level)
    gl.uniform1f(this.location('uBeat'), audio.beat)
    gl.uniform1f(this.location('uSens'), settings.sensitivity)
    gl.uniform1f(this.location('uSize'), settings.size)
    gl.uniform1f(this.location('uOpacity'), settings.opacity)
    gl.uniform1i(this.location('uSpec'), 0)
    colors.forEach((c, i) => gl.uniform3fv(this.location(`uC${i}`), c))
  }

  dispose() {
    this.gl.deleteProgram(this.handle)
  }
}
