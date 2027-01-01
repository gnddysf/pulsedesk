import { emptyFrame, unpackFrame } from '../shared/audio.ts'
import { AUDIO_PORT } from '../shared/api.ts'

/** The latest audio frame, updated in place. Calls `onFrame` after each update. */
export function connectAudio(onFrame?: () => void) {
  const frame = emptyFrame()
  let port: MessagePort | null = null
  window.addEventListener('message', (e) => {
    if (e.source !== window || e.data !== AUDIO_PORT) return
    port?.close() // The engine restarted; the old channel is dead.
    port = e.ports[0]
    port.onmessage = ({ data }) => {
      unpackFrame(data, frame)
      onFrame?.()
    }
  })
  window.pulse.subscribeAudio()
  return frame
}
