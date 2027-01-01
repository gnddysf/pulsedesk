import { contextBridge, ipcRenderer } from 'electron'
import { AUDIO_PORT, type PulseApi } from '../shared/api.ts'

const on = (channel: string) => (cb: (value: never) => void) => {
  ipcRenderer.on(channel, (_e, value) => cb(value as never))
}

const api: PulseApi = {
  getSettings: () => ipcRenderer.invoke('settings:get'),
  updateSettings: (patch) => ipcRenderer.send('settings:update', patch),
  onSettings: on('settings'),
  getSystem: () => ipcRenderer.invoke('system:get'),
  onSystem: on('system'),
  setAutostart: (enabled) => ipcRenderer.send('autostart:set', enabled),
  getStatus: () => ipcRenderer.invoke('status:get'),
  onStatus: on('status'),
  setTestSignal: (enabled) => ipcRenderer.send('test-signal:set', enabled),
  exportProfile: (id) => ipcRenderer.invoke('profile:export', id),
  importProfile: () => ipcRenderer.invoke('profile:import'),
  subscribeAudio: () => ipcRenderer.send('audio:subscribe'),
  onCovered: on('covered'),
  reportStatus: (state, detail) => ipcRenderer.send('status:report', state, detail),
  onVolume: on('volume'),
  onTestSignal: on('test-signal'),
}
contextBridge.exposeInMainWorld('pulse', api)

// Ports cannot cross the context bridge, but they can be handed to the page's own window.
ipcRenderer.on('audio-port', (e) => window.postMessage(AUDIO_PORT, '*', e.ports))
