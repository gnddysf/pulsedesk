import { COMMON, FRAGMENT_HELPERS, Program } from '../glsl.ts'
import type { EffectDefinition, FrameContext } from '../types.ts'

const COUNT = 700
/** x, y, size, hue, alpha */
const STRIDE = 5

const VERTEX = `${COMMON}
layout(location = 0) in vec2 aPos;
layout(location = 1) in vec3 aLook;
out vec2 vUv;
out vec2 vLook;
void main() {
  float side = min(uRes.x, uRes.y);
  vUv = vec2(0);
  vLook = aLook.yz;
  gl_Position = vec4(aPos * side * 2. / uRes, 0., 1.);
  gl_PointSize = max(2., aLook.x * side * uSize);
}`

const FRAGMENT = `${COMMON}${FRAGMENT_HELPERS}
in vec2 vLook;
void main() {
  float r = length(gl_PointCoord - .5) * 2.;
  float core = exp(-r * r * 18.), halo = exp(-r * r * 3.5) * smoothstep(1., .6, r);
  emit((pal(vLook.x + uTime * .03) * (halo * .8 + core * 1.6) + core * .7) * vLook.y);
}`

/** Particles flung from the centre: bass sets the force, beats add bursts, mids add swirl. */
const effect: EffectDefinition = {
  kind: 'ambient',
  create(gl) {
    const program = new Program(gl, VERTEX, FRAGMENT)
    const vao = gl.createVertexArray()
    const buffer = gl.createBuffer()
    const vertices = new Float32Array(COUNT * STRIDE)
    gl.bindVertexArray(vao)
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer)
    gl.bufferData(gl.ARRAY_BUFFER, vertices.byteLength, gl.DYNAMIC_DRAW)
    gl.enableVertexAttribArray(0)
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, STRIDE * 4, 0)
    gl.enableVertexAttribArray(1)
    gl.vertexAttribPointer(1, 3, gl.FLOAT, false, STRIDE * 4, 8)
    gl.bindVertexArray(null)

    const px = new Float32Array(COUNT)
    const py = new Float32Array(COUNT)
    const vx = new Float32Array(COUNT)
    const vy = new Float32Array(COUNT)
    const life = new Float32Array(COUNT)
    const seed = Float32Array.from({ length: COUNT }, Math.random)
    let budget = 0

    function simulate({ dt, width, height, audio, settings }: FrameContext) {
      const step = dt * settings.speed
      const side = Math.min(width, height)
      const limitX = width / side / 2 + 0.05
      const limitY = height / side / 2 + 0.05
      budget = Math.min(
        COUNT,
        budget + step * (12 + 420 * audio.level ** 1.5 + 900 * audio.beat ** 3),
      )
      let live = 0
      for (let i = 0; i < COUNT; i++) {
        if (life[i] <= 0) {
          if (budget < 1) continue
          budget--
          const a = Math.random() * Math.PI * 2
          const force = (0.06 + 0.5 * audio.bass + 0.35 * audio.beat) * (0.35 + Math.random())
          px[i] = Math.cos(a) * 0.05
          py[i] = Math.sin(a) * 0.05
          vx[i] = Math.cos(a) * force
          vy[i] = Math.sin(a) * force
          life[i] = 1
        }
        const swirl = (0.25 + 1.6 * audio.mid) * step * (seed[i] < 0.5 ? 1 : -1)
        const push = 1 + (audio.bass * 1.1 - 0.35) * step
        const ox = vx[i]
        vx[i] = (ox - vy[i] * swirl) * push
        vy[i] = (vy[i] + ox * swirl) * push
        px[i] += vx[i] * step
        py[i] += vy[i] * step
        life[i] -= step * (0.16 + 0.22 * seed[i])
        if (Math.abs(px[i]) > limitX || Math.abs(py[i]) > limitY) life[i] = 0
        if (life[i] <= 0) continue

        const o = live++ * STRIDE
        vertices[o] = px[i]
        vertices[o + 1] = py[i]
        vertices[o + 2] = (0.014 + 0.034 * seed[i] ** 3) * (1 + audio.beat * 0.5)
        vertices[o + 3] = seed[i] * 0.6 + (1 - life[i]) * 0.4
        vertices[o + 4] = Math.min(1, (1 - life[i]) * 8) * life[i] * (0.55 + audio.treble * 0.9)
      }
      return live
    }

    return {
      render(ctx) {
        const live = simulate(ctx)
        if (!live) return
        program.use(ctx)
        gl.bindVertexArray(vao)
        gl.bindBuffer(gl.ARRAY_BUFFER, buffer)
        gl.bufferSubData(gl.ARRAY_BUFFER, 0, vertices, 0, live * STRIDE)
        gl.drawArrays(gl.POINTS, 0, live)
        gl.bindVertexArray(null)
      },
      dispose() {
        program.dispose()
        gl.deleteBuffer(buffer)
        gl.deleteVertexArray(vao)
      },
    }
  },
}
export default effect
