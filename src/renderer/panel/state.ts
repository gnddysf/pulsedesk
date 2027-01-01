import { createContext, useContext, useEffect, useMemo, useState } from 'react'
import type { EngineStatus, SettingsPatch, SystemInfo } from '../../shared/api.ts'
import { type MessageKey, resolveLanguage, translate } from '../../shared/i18n.ts'
import type { EffectId, EffectSettings, Scene, Settings } from '../../shared/settings.ts'

export interface Initial {
  settings: Settings
  system: SystemInfo
  status: EngineStatus
}

export function usePanelState(initial: Initial) {
  const [settings, setSettings] = useState(initial.settings)
  const [system, setSystem] = useState(initial.system)
  const [status, setStatus] = useState(initial.status)

  useEffect(() => {
    window.pulse.onSettings(setSettings)
    window.pulse.onSystem(setSystem)
    window.pulse.onStatus(setStatus)
    // Anything that changed between the first read and this subscription.
    void window.pulse.getStatus().then(setStatus)
  }, [])

  return useMemo(() => {
    /** Applied locally at once; the main process saves it and tells the other windows. */
    const update = (patch: SettingsPatch) => {
      setSettings((s) => ({ ...s, ...patch }))
      window.pulse.updateSettings(patch)
    }
    const updateScene = (patch: Partial<Scene>) =>
      update({ scene: { ...settings.scene, ...patch } })
    return {
      settings,
      system,
      status,
      update,
      updateScene,
      updateEffect: (id: EffectId, patch: Partial<EffectSettings>) =>
        updateScene({
          effects: { ...settings.scene.effects, [id]: { ...settings.scene.effects[id], ...patch } },
        }),
      language: resolveLanguage(settings.language, system.locale),
      t: (key: MessageKey) => translate(settings.language, key, system.locale),
    }
  }, [settings, system, status])
}

export type PanelState = ReturnType<typeof usePanelState>
export const PanelContext = createContext<PanelState>(null!)
export const usePanel = () => useContext(PanelContext)

export const effectName = (id: EffectId) =>
  id.replace(/(^|-)(\w)/g, (_m, dash: string, c: string) => (dash ? ' ' : '') + c.toUpperCase())
