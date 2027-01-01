import { connectAudio } from '../audio-feed.ts'
import { Renderer } from '../gfx/renderer.ts'
import { FrameLoop } from './frame-loop.ts'

const canvas = document.querySelector('canvas')!
let settings = await window.pulse.getSettings()
const renderer = new Renderer(canvas)

const resize = () => {
  const scale = devicePixelRatio * settings.quality
  renderer.resize(innerWidth * scale, innerHeight * scale)
}
const loop = new FrameLoop((dt, visibility) => {
  canvas.style.opacity = visibility === 1 ? '' : String(visibility)
  renderer.render(settings.scene, audio, dt)
})
const configure = () => {
  loop.fps = settings.fps
  loop.fadeOnSilence = settings.fadeOnSilence
  loop.active = Object.values(settings.scene.effects).some((e) => e.enabled)
  resize()
  loop.wake()
}

const audio = connectAudio(() => loop.setSilent(audio.silent))
window.addEventListener('resize', () => {
  resize()
  loop.wake()
})
window.pulse.onCovered((covered) => loop.setPaused(covered))
window.pulse.onSettings((s) => {
  settings = s
  configure()
})
configure()
