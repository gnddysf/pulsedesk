import { useState } from 'react'
import { BUILTIN_PROFILES, EFFECT_IDS, type Profile } from '../../shared/settings.ts'
import { DeleteButton, SaveForm } from './controls.tsx'
import { effectName, usePanel } from './state.ts'

export function Profiles() {
  const { settings, update, t } = usePanel()
  const { profiles, scene } = settings
  const [error, setError] = useState<string | null>(null)

  const save = (name: string) => {
    const profile = { id: crypto.randomUUID(), name, scene }
    update({ profiles: [...profiles, profile], activeProfileId: profile.id })
  }

  return (
    <div className="page">
      <h1>{t('profiles.title')}</h1>
      <p className="intro">{t('profiles.intro')}</p>
      <div className="toolbar">
        <SaveForm label={t('profiles.name')} action={t('profiles.saveNew')} onSave={save} />
        <button type="button" onClick={async () => setError(await window.pulse.importProfile())}>
          {t('profiles.import')}
        </button>
      </div>
      {error && <p role="alert" className="error">{`${t('profiles.importFailed')} ${error}`}</p>}

      <h2>{t('profiles.mine')}</h2>
      {profiles.length ? (
        <ul className="list">
          {profiles.map((p) => (
            <ProfileRow key={p.id} profile={p} own />
          ))}
        </ul>
      ) : (
        <p className="empty">{t('profiles.empty')}</p>
      )}
      <h2>{t('profiles.builtin')}</h2>
      <ul className="list">
        {BUILTIN_PROFILES.map((p) => (
          <ProfileRow key={p.id} profile={p} />
        ))}
      </ul>
    </div>
  )
}

function ProfileRow({ profile, own }: { profile: Profile; own?: boolean }) {
  const { settings, update, t } = usePanel()
  const active = settings.activeProfileId === profile.id
  const modified = active && JSON.stringify(settings.scene) !== JSON.stringify(profile.scene)
  const names = EFFECT_IDS.filter((id) => profile.scene.effects[id].enabled).map(effectName)

  return (
    <li data-active={active}>
      <Swatches colors={profile.scene.theme.colors} />
      <div className="grow">
        <strong>{profile.name}</strong>
        <span>{names.join(', ')}</span>
      </div>
      {active && <em>{t(modified ? 'profiles.modified' : 'profiles.applied')}</em>}
      {own && modified && (
        <button
          type="button"
          onClick={() =>
            update({
              profiles: settings.profiles.map((p) =>
                p.id === profile.id ? { ...p, scene: settings.scene } : p,
              ),
            })
          }
        >
          {t('profiles.update')}
        </button>
      )}
      {(!active || modified) && (
        <button
          type="button"
          onClick={() => update({ scene: profile.scene, activeProfileId: profile.id })}
        >
          {t('profiles.apply')}
        </button>
      )}
      <button
        type="button"
        className="quiet"
        onClick={() => window.pulse.exportProfile(profile.id)}
      >
        {t('profiles.export')}
      </button>
      {own && (
        <DeleteButton
          onDelete={() =>
            update({
              profiles: settings.profiles.filter((p) => p.id !== profile.id),
              activeProfileId: active ? null : settings.activeProfileId,
            })
          }
        />
      )}
    </li>
  )
}

export const Swatches = ({ colors }: { colors: readonly string[] }) => (
  <span className="swatches" aria-hidden>
    {colors.map((c, i) => (
      <i key={i} style={{ background: c }} />
    ))}
  </span>
)
