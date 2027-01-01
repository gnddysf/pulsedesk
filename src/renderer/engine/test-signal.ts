/**
 * A small looping groove for trying effects without music. It is fed to the analyser only, never
 * to the speakers, and takes exactly the same path as captured audio.
 */
export function createTestSignal(context: AudioContext): AudioNode {
  const rate = context.sampleRate
  const beat = 0.5
  const length = Math.round(rate * beat * 4)
  const buffer = context.createBuffer(1, length, rate)
  const out = buffer.getChannelData(0)
  const notes = [220, 277.2, 329.6, 440, 329.6, 277.2, 369.9, 493.9]

  for (let n = 0; n < length; n++) {
    const t = n / rate
    const inBeat = t % beat
    const inEighth = t % (beat / 2)
    const kick =
      Math.sin(2 * Math.PI * (48 * inBeat + 9 * (1 - Math.exp(-inBeat * 28)))) *
      Math.exp(-inBeat * 9)
    const hz = notes[Math.floor(t / (beat / 2)) % notes.length]
    const lead = (((t * hz) % 1) * 2 - 1) * Math.exp(-inEighth * 7)
    const hat = (Math.random() * 2 - 1) * Math.exp(-((t + beat / 2) % beat) * 40)
    out[n] = kick * 0.5 + lead * 0.09 + hat * 0.12
  }
  const source = new AudioBufferSourceNode(context, { buffer, loop: true })
  source.start()
  return source
}
