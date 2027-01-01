import { Analyzer, packFrame } from '../../shared/audio.ts'
import { AUDIO_PORT, NEEDS_INPUT_DEVICE } from '../../shared/api.ts'
import { createTestSignal } from './test-signal.ts'

/**
 * The audio engine: captures, analyses and streams frames to every subscribed window.
 * Nothing is recorded or stored; samples never leave this page.
 */
const FFT_SIZE = 2048
const TICK_MS = 1000 / 60
const RETRY_MIN_MS = 1000
const RETRY_MAX_MS = 30_000

const ports = new Set<MessagePort>()
let source = 'system'
let systemAudio = true
let testSignal = false
let volume = 1
let retryMs = RETRY_MIN_MS
let retryTimer: ReturnType<typeof setTimeout> | undefined
/** Bumped on every restart so a slow, superseded start cannot win. */
let generation = 0
let stopCurrent = () => {}

const RAW_AUDIO = { echoCancellation: false, noiseSuppression: false, autoGainControl: false }

async function openSource(): Promise<MediaStreamTrack> {
  if (source !== 'system') {
    const stream = await navigator.mediaDevices.getUserMedia({
      audio: { ...RAW_AUDIO, deviceId: { exact: source } },
    })
    return stream.getAudioTracks()[0]
  }
  const stream = await navigator.mediaDevices.getDisplayMedia({ video: true, audio: RAW_AUDIO })
  stream.getVideoTracks().forEach((track) => track.stop())
  const [track] = stream.getAudioTracks()
  if (!track) throw new Error('The system returned no audio track')
  return track
}

async function start() {
  const run = ++generation
  clearTimeout(retryTimer)
  stopCurrent()
  stopCurrent = () => {}
  if (source === 'system' && !systemAudio && !testSignal) {
    // Not a fault that retrying could fix: the user has to pick an input device first.
    window.pulse.reportStatus('error', NEEDS_INPUT_DEVICE)
    return
  }
  window.pulse.reportStatus('starting', '')

  let track: MediaStreamTrack | null = null
  // Nothing is ever played, so do not open (or depend on) an output device.
  const context = new AudioContext({ latencyHint: 'interactive', sinkId: { type: 'none' } })
  try {
    const analyser = new AnalyserNode(context, { fftSize: FFT_SIZE, smoothingTimeConstant: 0 })
    if (testSignal) {
      createTestSignal(context).connect(analyser)
    } else {
      track = await openSource()
      track.addEventListener(
        'ended',
        () => run === generation && fail(new Error('Audio device was lost')),
      )
      context.createMediaStreamSource(new MediaStream([track])).connect(analyser)
    }
    await context.resume()
    if (run !== generation) throw new Error('superseded')
    const stopTicking = tick(analyser)
    stopCurrent = () => {
      stopTicking()
      track?.stop()
      void context.close()
    }
    retryMs = RETRY_MIN_MS
    window.pulse.reportStatus('running', '')
  } catch (error) {
    track?.stop()
    void context.close()
    if (run === generation) fail(error)
  }
}

function fail(error: unknown) {
  stopCurrent()
  stopCurrent = () => {}
  const detail = error instanceof Error ? error.message || error.name : String(error)
  window.pulse.reportStatus('error', detail)
  clearTimeout(retryTimer)
  retryTimer = setTimeout(start, retryMs)
  retryMs = Math.min(RETRY_MAX_MS, retryMs * 2)
}

function tick(analyser: AnalyserNode) {
  const spectrum = new Float32Array(analyser.frequencyBinCount)
  const analyzer = new Analyzer(analyser.context.sampleRate, FFT_SIZE)
  let last = performance.now()
  let quietFrames = 0

  const timer = setInterval(() => {
    const now = performance.now()
    const dt = Math.min(0.1, (now - last) / 1000)
    last = now
    analyser.getFloatFrequencyData(spectrum)
    const frame = analyzer.update(spectrum, dt, source === 'system' && !testSignal ? volume : 1)
    // After ~2 s of silence every value has decayed to zero; stop waking the other windows.
    quietFrames = frame.silent ? quietFrames + 1 : 0
    if (quietFrames > 120 && quietFrames % 60 !== 0) return
    const packed = packFrame(frame)
    for (const port of ports) port.postMessage(packed)
  }, TICK_MS)
  return () => clearInterval(timer)
}

window.addEventListener('message', (e) => {
  if (e.source !== window || e.data !== AUDIO_PORT) return
  const port = e.ports[0]
  ports.add(port)
  port.addEventListener('close', () => ports.delete(port))
  port.start()
})

let deviceTimer: ReturnType<typeof setTimeout> | undefined
navigator.mediaDevices.addEventListener('devicechange', () => {
  // Headphones plugged in, output switched, ... Loopback stays on the old device unless reopened.
  clearTimeout(deviceTimer)
  deviceTimer = setTimeout(() => !testSignal && start(), 500)
})

window.pulse.onVolume((v) => (volume = v))
window.pulse.onTestSignal((on) => {
  if (on === testSignal) return
  testSignal = on
  void start()
})
window.pulse.onSettings((s) => {
  if (s.audioSource === source) return
  source = s.audioSource
  void start()
})
source = (await window.pulse.getSettings()).audioSource
systemAudio = (await window.pulse.getSystem()).systemAudio
void start()
