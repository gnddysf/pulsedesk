import { type ReactNode, useEffect, useId, useState } from 'react'
import type { Palette } from '../../shared/settings.ts'
import { usePanel } from './state.ts'

export function Switch(props: {
  checked: boolean
  onChange(on: boolean): void
  label: string
  disabled?: boolean
}) {
  return (
    <button
      type="button"
      role="switch"
      className="switch"
      aria-checked={props.checked}
      aria-label={props.label}
      disabled={props.disabled}
      onClick={() => props.onChange(!props.checked)}
    />
  )
}

export function Row(props: { label: string; hint?: string; children: ReactNode }) {
  return (
    <div className="row">
      <div>
        <div>{props.label}</div>
        {props.hint && <div className="hint">{props.hint}</div>}
      </div>
      {props.children}
    </div>
  )
}

export function Slider(props: {
  label: string
  value: number
  range: readonly [number, number]
  onChange(value: number): void
}) {
  const id = useId()
  const [min, max] = props.range
  const fill = ((props.value - min) / (max - min)) * 100
  return (
    <div className="slider">
      <label htmlFor={id}>{props.label}</label>
      <output htmlFor={id}>{Math.round(props.value * 100)}%</output>
      <input
        id={id}
        type="range"
        min={min}
        max={max}
        step={0.05}
        value={props.value}
        style={{ '--fill': `${fill}%` }}
        onChange={(e) => props.onChange(Number(e.target.value))}
      />
    </div>
  )
}

export function PaletteEditor(props: { value: Palette; onChange(p: Palette): void }) {
  const { t } = usePanel()
  return (
    <div className="palette-editor">
      {props.value.map((color, i) => (
        <input
          key={i}
          type="color"
          aria-label={`${t('themes.color')} ${i + 1}`}
          value={color}
          onChange={(e) =>
            props.onChange(props.value.map((c, j) => (j === i ? e.target.value : c)) as Palette)
          }
        />
      ))}
    </div>
  )
}

/** Deleting needs a second click, which replaces a modal dialog. */
export function DeleteButton({ onDelete }: { onDelete(): void }) {
  const { t } = usePanel()
  const [armed, setArmed] = useState(false)
  useEffect(() => {
    if (!armed) return
    const timer = setTimeout(() => setArmed(false), 3000)
    return () => clearTimeout(timer)
  }, [armed])
  return (
    <button
      type="button"
      className={armed ? 'quiet danger' : 'quiet'}
      onClick={() => (armed ? onDelete() : setArmed(true))}
    >
      {t(armed ? 'common.confirmDelete' : 'common.delete')}
    </button>
  )
}

export function SaveForm(props: { label: string; action: string; onSave(name: string): void }) {
  const [name, setName] = useState('')
  return (
    <form
      className="save-form"
      onSubmit={(e) => {
        e.preventDefault()
        if (!name.trim()) return
        props.onSave(name.trim())
        setName('')
      }}
    >
      <input
        type="text"
        maxLength={60}
        placeholder={props.label}
        aria-label={props.label}
        value={name}
        onChange={(e) => setName(e.target.value)}
      />
      <button type="submit" className="primary" disabled={!name.trim()}>
        {props.action}
      </button>
    </form>
  )
}
