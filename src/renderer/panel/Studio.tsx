import { useEffect, useRef, useState } from 'react'
import type { AudioFrame } from '../../shared/audio.ts'
import { type EffectId, type EffectParam, EFFECT_IDS, RANGES } from '../../shared/settings.ts'
import { EFFECTS } from '../gfx/registry.ts'
import { Renderer } from '../gfx/renderer.ts'
import { FrameLoop } from '../overlay/frame-loop.ts'
import { PaletteEditor, Slider, Switch } from './controls.tsx'
import { effectName, usePanel } from './state.ts'
import { ThumbnailPainter } from './thumbnails.ts'

const METERS = ['bass', 'mid', 'treble'] as const

export function Studio({ audio }: { audio: AudioFrame }) {
  const [selected, setSelected] = useState<EffectId>('edge-spectrum')
  return (
    <div className="studio">
      <div className="studio-main">
        <Stage audio={audio} />
        <Library selected={selected} onSelect={setSelected} />
      </div>
      <Inspector id={selected} />
    </div>
  )
}

/** The live preview. It uses the overlay's own renderer and the same audio, so it cannot lie. */
function Stage({ audio }: { audio: AudioFrame }) {
  const { settings, status, t } = usePanel()
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const meters = useRef<Record<string, HTMLElement | null>>({})
  const sceneRef = useRef(settings.scene)
  const [silent, setSilent] = useState(true)
  sceneRef.current = settings.scene

  useEffect(() => {
    const canvas = canvasRef.current!
    const renderer = new Renderer(canvas)
    const observer = new ResizeObserver(([entry]) => {
      const { width, height } = entry.contentRect
      renderer.resize(width * devicePixelRatio, height * devicePixelRatio)
    })
    observer.observe(canvas)
    const loop = new FrameLoop((dt) => {
      renderer.render(sceneRef.current, audio, dt)
      for (const k of METERS) {
        const bar = meters.current[k]
        if (bar) bar.style.transform = `scaleX(${audio[k].toFixed(3)})`
      }
      setSilent(audio.silent)
    })
    loop.fadeOnSilence = false
    loop.wake()
    return () => {
      loop.active = false
      observer.disconnect()
      renderer.dispose()
    }
  }, [audio])

  const nothingOn = EFFECT_IDS.every((id) => !settings.scene.effects[id].enabled)
  const message = nothingOn
    ? t('stage.noEffects')
    : silent && status.state === 'running' && !status.testSignal
      ? t('stage.silent')
      : null

  return (
    <section>
      <div className="stage">
        <div className="desktop" aria-hidden>
          <i className="win a" />
          <i className="win b" />
          <i className="bar" />
        </div>
        <canvas ref={canvasRef} />
        {message && <p className="stage-message">{message}</p>}
      </div>
      <div className="stage-foot">
        {METERS.map((k) => (
          <div key={k} className={`meter ${k}`}>
            <span>{t(`meter.${k}`)}</span>
            <div className="track">
              <div ref={(el) => void (meters.current[k] = el)} />
            </div>
          </div>
        ))}
        <button
          type="button"
          className="chip"
          aria-pressed={status.testSignal}
          title={t('stage.testHint')}
          onClick={() => window.pulse.setTestSignal(!status.testSignal)}
        >
          {t('stage.test')}
        </button>
      </div>
    </section>
  )
}

function Library(props: { selected: EffectId; onSelect(id: EffectId): void }) {
  const { settings, updateEffect, t } = usePanel()
  const { scene } = settings
  const painter = useRef<ThumbnailPainter | null>(null)
  const canvases = useRef(new Map<EffectId, HTMLCanvasElement>())
  const [hovered, setHovered] = useState<EffectId | null>(null)

  // Stills depend only on colours, so tuning a slider does not repaint the library.
  const colorKey = JSON.stringify([
    scene.theme.colors,
    EFFECT_IDS.map((id) => scene.effects[id].colors),
  ])
  useEffect(() => {
    const timer = setTimeout(() => {
      painter.current ??= new ThumbnailPainter()
      for (const [id, canvas] of canvases.current) painter.current.still(canvas, scene, id)
    }, 120)
    return () => clearTimeout(timer)
  }, [colorKey])

  useEffect(() => {
    if (!hovered || matchMedia('(prefers-reduced-motion: reduce)').matches) return
    let handle = 0
    let last = performance.now()
    const step = (now: number) => {
      const canvas = canvases.current.get(hovered)
      if (canvas)
        painter.current?.paint(canvas, scene, hovered, Math.min(0.05, (now - last) / 1000))
      last = now
      handle = requestAnimationFrame(step)
    }
    handle = requestAnimationFrame(step)
    return () => cancelAnimationFrame(handle)
  }, [hovered, colorKey])

  const active = EFFECT_IDS.filter((id) => scene.effects[id].enabled).length
  return (
    <section>
      <h2>
        {t('library.title')} <small>{`${active} ${t('library.active')}`}</small>
      </h2>
      <div className="library">
        {EFFECT_IDS.map((id) => {
          const { enabled } = scene.effects[id]
          return (
            <div
              key={id}
              className="card"
              data-effect={id}
              data-selected={props.selected === id}
              data-enabled={enabled}
              onPointerEnter={() => setHovered(id)}
              onPointerLeave={() => setHovered(null)}
            >
              <button type="button" className="card-body" onClick={() => props.onSelect(id)}>
                <canvas ref={(el) => void (el && canvases.current.set(id, el))} />
                <strong>{effectName(id)}</strong>
                <span>{t(`kind.${EFFECTS[id].kind}`)}</span>
              </button>
              <Switch
                label={effectName(id)}
                checked={enabled}
                onChange={(on) => {
                  updateEffect(id, { enabled: on })
                  props.onSelect(id)
                }}
              />
            </div>
          )
        })}
      </div>
    </section>
  )
}

function Inspector({ id }: { id: EffectId }) {
  const { settings, updateEffect, t } = usePanel()
  const effect = settings.scene.effects[id]
  return (
    <aside className="inspector">
      <header>
        <h2>{effectName(id)}</h2>
        <Switch
          label={effectName(id)}
          checked={effect.enabled}
          onChange={(enabled) => updateEffect(id, { enabled })}
        />
      </header>
      <p>{t(`fx.${id}`)}</p>
      {(Object.keys(RANGES) as EffectParam[]).map((param) => (
        <Slider
          key={param}
          label={t(`param.${param}`)}
          range={RANGES[param]}
          value={effect[param]}
          onChange={(value) => updateEffect(id, { [param]: value })}
        />
      ))}
      <div className="row">
        <span>{t('param.customColors')}</span>
        <Switch
          label={t('param.customColors')}
          checked={effect.colors !== null}
          onChange={(on) => updateEffect(id, { colors: on ? settings.scene.theme.colors : null })}
        />
      </div>
      {effect.colors && (
        <PaletteEditor value={effect.colors} onChange={(colors) => updateEffect(id, { colors })} />
      )}
      <button
        type="button"
        className="quiet"
        onClick={() =>
          updateEffect(id, { sensitivity: 1, speed: 1, size: 1, opacity: 0.9, colors: null })
        }
      >
        {t('param.reset')}
      </button>
    </aside>
  )
}
