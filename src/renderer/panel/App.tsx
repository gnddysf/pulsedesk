import { useEffect, useState } from 'react'
import { NEEDS_INPUT_DEVICE } from '../../shared/api.ts'
import { connectAudio } from '../audio-feed.ts'
import { Switch } from './controls.tsx'
import { Profiles } from './Profiles.tsx'
import { SettingsPage } from './SettingsPage.tsx'
import { type Initial, PanelContext, type PanelState, usePanelState } from './state.ts'
import { Studio } from './Studio.tsx'
import { Themes } from './Themes.tsx'

const PAGES = ['studio', 'profiles', 'themes', 'settings'] as const
type Page = (typeof PAGES)[number]

const audio = connectAudio()

export function App({ initial }: { initial: Initial }) {
  const state = usePanelState(initial)
  const [page, setPage] = useState<Page>('studio')
  const { settings, system, language, t } = state
  const [c0, c1, c2] = settings.scene.theme.colors

  useEffect(() => {
    document.documentElement.lang = language
  }, [language])

  return (
    <PanelContext value={state}>
      <div
        className="app"
        data-platform={system.platform}
        style={{ '--c0': c0, '--c1': c1, '--c2': c2 }}
      >
        <div className="titlebar" />
        <nav className="rail">
          <div className="wordmark">
            Pulse<b>Desk</b>
          </div>
          {PAGES.map((p) => (
            <button
              key={p}
              type="button"
              aria-current={page === p ? 'page' : undefined}
              onClick={() => setPage(p)}
            >
              {t(`nav.${p}`)}
            </button>
          ))}
          <div className="rail-foot">
            <div className="row">
              <strong>{t('overlay.label')}</strong>
              <Switch
                label={t('overlay.label')}
                checked={settings.overlayEnabled}
                onChange={(overlayEnabled) => state.update({ overlayEnabled })}
              />
            </div>
            <AudioStatus state={state} />
            <p className="hint">
              {t(system.hotkey.registered ? 'overlay.hotkey' : 'settings.hotkeyFailed')}{' '}
              <kbd>
                {system.hotkey.accelerator.replace(
                  'CommandOrControl',
                  system.platform === 'darwin' ? 'Cmd' : 'Ctrl',
                )}
              </kbd>
            </p>
          </div>
        </nav>
        <main>
          {page === 'studio' && <Studio audio={audio} />}
          {page === 'profiles' && <Profiles />}
          {page === 'themes' && <Themes />}
          {page === 'settings' && <SettingsPage />}
        </main>
      </div>
    </PanelContext>
  )
}

function AudioStatus({ state: { status, t } }: { state: PanelState }) {
  const needsDevice = status.detail === NEEDS_INPUT_DEVICE
  return (
    <div className="status" data-state={status.state} role="status">
      <span>
        {status.state === 'running' && status.testSignal
          ? t('status.test')
          : needsDevice
            ? t('status.needs-device')
            : t(`status.${status.state}`)}
      </span>
      {status.state === 'error' && !needsDevice && <small>{status.detail}</small>}
    </div>
  )
}
