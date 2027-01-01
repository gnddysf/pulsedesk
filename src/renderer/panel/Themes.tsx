import { BUILTIN_THEMES, type Theme } from '../../shared/settings.ts'
import { DeleteButton, PaletteEditor, Row, SaveForm, Switch } from './controls.tsx'
import { Swatches } from './Profiles.tsx'
import { usePanel } from './state.ts'

export function Themes() {
  const { settings, update, updateScene, t } = usePanel()
  const { theme } = settings.scene
  const edit = (patch: Partial<Theme>) =>
    updateScene({ theme: { ...theme, id: 'custom', name: 'Custom', ...patch } })

  const row = (item: Theme, own: boolean) => (
    <li key={item.id} data-active={item.id === theme.id}>
      <button
        type="button"
        className="theme-pick"
        aria-pressed={item.id === theme.id}
        onClick={() => updateScene({ theme: item })}
      >
        <Swatches colors={item.colors} />
        <strong>{item.name}</strong>
      </button>
      {own && (
        <DeleteButton
          onDelete={() => update({ themes: settings.themes.filter((x) => x.id !== item.id) })}
        />
      )}
    </li>
  )

  return (
    <div className="page">
      <h1>{t('themes.title')}</h1>
      <p className="intro">{t('themes.intro')}</p>
      <ul className="list themes">
        {BUILTIN_THEMES.map((item) => row(item, false))}
        {settings.themes.map((item) => row(item, true))}
      </ul>
      <h2>{t('themes.current')}</h2>
      <div className="group">
        <PaletteEditor value={theme.colors} onChange={(colors) => edit({ colors })} />
        <Row label={t('themes.cycle')}>
          <Switch
            label={t('themes.cycle')}
            checked={theme.cycle}
            onChange={(cycle) => edit({ cycle })}
          />
        </Row>
        <SaveForm
          label={t('themes.name')}
          action={t('themes.save')}
          onSave={(name) => {
            const saved = { ...theme, id: crypto.randomUUID(), name }
            update({
              themes: [...settings.themes, saved],
              scene: { ...settings.scene, theme: saved },
            })
          }}
        />
      </div>
    </div>
  )
}
