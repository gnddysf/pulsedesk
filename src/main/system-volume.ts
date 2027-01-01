import { createRequire } from 'node:module'

/**
 * Reads the master volume of the default Windows output. Loopback capture taps the mix before the
 * volume control, so without this the effects would ignore the volume keys and the mute button.
 */

const CLSID_MMDeviceEnumerator = 'bcde0395-e52f-467c-8e3d-c4579291692e'
const IID_IMMDeviceEnumerator = 'a95664d2-9614-4f35-a746-de8db63617e6'
const IID_IAudioEndpointVolume = '5cdf2c82-841e-4546-9722-0cf74078229a'
const CLSCTX_ALL = 23
const RENDER = 0
const MULTIMEDIA = 1

/** Method positions in the COM interface tables, counting the three from IUnknown. */
const RELEASE = 2
const GET_DEFAULT_ENDPOINT = 4
const ACTIVATE = 3
const GET_SCALAR = 9
const GET_MUTE = 15

function guid(text: string): Buffer {
  const b = Buffer.from(text.replaceAll('-', ''), 'hex')
  b.subarray(0, 4).reverse()
  b.subarray(4, 6).reverse()
  b.subarray(6, 8).reverse()
  return b
}

function connect() {
  const koffi = createRequire(import.meta.url)('koffi') as typeof import('koffi')
  const ole32 = koffi.load('ole32.dll')
  // Harmless when the thread already uses COM, which Electron's main thread normally does.
  ole32.func('int32_t __stdcall CoInitializeEx(void *, uint32_t)')(null, 2)
  const create = ole32.func(
    'int32_t __stdcall CoCreateInstance(void *, void *, uint32_t, void *, _Out_ void **)',
  )
  const types = {
    release: koffi.proto('uint32_t __stdcall ComRelease(void *)'),
    endpoint: koffi.proto('int32_t __stdcall ComEndpoint(void *, int, int, _Out_ void **)'),
    activate: koffi.proto(
      'int32_t __stdcall ComActivate(void *, void *, uint32_t, void *, _Out_ void **)',
    ),
    scalar: koffi.proto('int32_t __stdcall ComScalar(void *, _Out_ float *)'),
    mute: koffi.proto('int32_t __stdcall ComMute(void *, _Out_ int *)'),
  }
  const call = (object: unknown, slot: number, type: keyof typeof types, ...args: unknown[]) => {
    const table = koffi.decode(object, 'void *')
    return koffi.call(
      koffi.decode(table, slot * 8, 'void *'),
      types[type],
      object,
      ...args,
    ) as number
  }
  const enumerator: unknown[] = [null]
  const result = create(
    guid(CLSID_MMDeviceEnumerator),
    null,
    CLSCTX_ALL,
    guid(IID_IMMDeviceEnumerator),
    enumerator,
  )
  if (result < 0) throw new Error(`CoCreateInstance failed: 0x${(result >>> 0).toString(16)}`)
  const iid = guid(IID_IAudioEndpointVolume)

  return (): number | null => {
    // Looked up every time, so switching to headphones needs no extra handling.
    const device: unknown[] = [null]
    if (call(enumerator[0], GET_DEFAULT_ENDPOINT, 'endpoint', RENDER, MULTIMEDIA, device) < 0)
      return null
    const volume: unknown[] = [null]
    try {
      if (call(device[0], ACTIVATE, 'activate', iid, CLSCTX_ALL, null, volume) < 0) return null
      const scalar = [0]
      const muted = [0]
      if (call(volume[0], GET_SCALAR, 'scalar', scalar) < 0) return null
      if (call(volume[0], GET_MUTE, 'mute', muted) < 0) return null
      return muted[0] ? 0 : scalar[0]
    } finally {
      if (volume[0]) call(volume[0], RELEASE, 'release')
      call(device[0], RELEASE, 'release')
    }
  }
}

let read: (() => number | null) | null | undefined

/** 0..1, where 0 also means muted. Returns 1 when the volume cannot be determined. */
export function systemVolume(): number {
  if (read === undefined) {
    try {
      read = connect()
    } catch (error) {
      console.error('System volume is unavailable:', error)
      read = null
    }
  }
  return read?.() ?? 1
}
