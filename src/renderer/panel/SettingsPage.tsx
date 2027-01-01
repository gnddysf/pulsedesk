import { useEffect, useState } from 'react'
import type { Fps, Language, Layer } from '../../shared/settings.ts'
import { Row, Slider, Switch } from './controls.tsx'
import { usePanel } from './state.ts'

function useAudioInputs() {
  const [inputs, setInputs] = useState<MediaDeviceInfo[]>([])
  useEffect(() => {
    const refresh = async () => {
      const devices = await navigator.mediaDevices.enumerateDevices()
      // "default" and "communications" are aliases of devices that are already listed.
      setInputs(
        devices.filter(
          (d) => d.kind === 'audioinput' && !['', 'default', 'communications'].includes(d.deviceId),
        ),
      )
    }
    void refresh()
    navigator.mediaDevices.addEventListener('devicechange', refresh)
    return () => navigator.mediaDevices.removeEventListener('devicechange', refresh)
  }, [])
  return inputs
}

export function SettingsPage() {
  const { settings, system, update, t } = usePanel()
  const inputs = useAudioInputs()
  const { disabledDisplays, audioSource } = settings
  const missing = audioSource !== 'system' && !inputs.some((d) => d.deviceId === audioSource)

  return (
    <div className="page">
      <h1>{t('settings.title')}</h1>

      <h2>{t('settings.displays')}</h2>
      <div className="group">
        <Row label={t('settings.layer')} hint={t('settings.layerHint')}>
          <select
            aria-label={t('settings.layer')}
            value={settings.layer}
            onChange={(e) => update({ layer: e.target.value as Layer })}
          >
            <option value="desktop">{t('settings.layerDesktop')}</option>
            <option value="top">{t('settings.layerTop')}</option>
          </select>
        </Row>
        {system.displays.map((d) => (
          <Row
            key={d.id}
            label={d.name}
            hint={`${d.width} × ${d.height}${d.primary ? `, ${t('settings.primary')}` : ''}`}
          >
            <Switch
              label={d.name}
              checked={!disabledDisplays.includes(d.id)}
              onChange={(on) =>
                update({
                  disabledDisplays: on
                    ? disabledDisplays.filter((id) => id !== d.id)
                    : [...disabledDisplays, d.id],
                })
              }
            />
          </Row>
        ))}
      </div>

      <h2>{t('settings.audio')}</h2>
      <div className="group">
        <Row
          label={t('settings.audio')}
          hint={system.systemAudio ? undefined : t('settings.audioNoSystem')}
        >
          <select
            aria-label={t('settings.audio')}
            value={audioSource}
            onChange={(e) => update({ audioSource: e.target.value })}
          >
            <option value="system" disabled={!system.systemAudio}>
              {t('settings.audioSystem')}
            </option>
            {missing && <option value={audioSource}>{t('settings.audioMissing')}</option>}
            <optgroup label={t('settings.audioInput')}>
              {inputs.map((d) => (
                <option key={d.deviceId} value={d.deviceId}>
                  {d.label || d.deviceId.slice(0, 8)}
                </option>
              ))}
            </optgroup>
          </select>
        </Row>
      </div>

      <h2>{t('settings.performance')}</h2>
      <div className="group">
        <Row label={t('settings.fps')}>
          <select
            aria-label={t('settings.fps')}
            value={settings.fps}
            onChange={(e) => update({ fps: Number(e.target.value) as Fps })}
          >
            <option value={30}>30</option>
            <option value={60}>60</option>
            <option value={0}>{t('settings.fpsDisplay')}</option>
          </select>
        </Row>
        <Slider
          label={t('settings.quality')}
          range={[0.25, 1]}
          value={settings.quality}
          onChange={(quality) => update({ quality })}
        />
        <p className="hint">{t('settings.qualityHint')}</p>
        <Row label={t('settings.fade')} hint={t('settings.fadeHint')}>
          <Switch
            label={t('settings.fade')}
            checked={settings.fadeOnSilence}
            onChange={(fadeOnSilence) => update({ fadeOnSilence })}
          />
        </Row>
      </div>

      <h2>{t('settings.startup')}</h2>
      <div className="group">
        <Row
          label={t('settings.autostart')}
          hint={system.autostart.supported ? undefined : t('settings.autostartDev')}
        >
          <Switch
            label={t('settings.autostart')}
            disabled={!system.autostart.supported}
            checked={system.autostart.enabled}
            onChange={window.pulse.setAutostart}
          />
        </Row>
        <Row label={t('settings.startHidden')}>
          <Switch
            label={t('settings.startHidden')}
            checked={settings.startHidden}
            onChange={(startHidden) => update({ startHidden })}
          />
        </Row>
        <Row label={t('settings.language')}>
          <select
            aria-label={t('settings.language')}
            value={settings.language}
            onChange={(e) => update({ language: e.target.value as Language })}
          >
            <option value="auto">{t('settings.languageAuto')}</option>
            <option value="en">English</option>
            <option value="tr">Türkçe</option>
          </select>
        </Row>
      </div>
      <p className="hint version">PulseDesk {system.version}</p>
    </div>
  )
}
