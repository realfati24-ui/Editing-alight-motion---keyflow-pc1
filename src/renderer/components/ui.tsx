import { ReactNode, useEffect, useState } from 'react'
import { Icon } from '../icons'
import { actions } from '../store'

export function Modal({ title, onClose, wide, children }: { title: string; onClose: () => void; wide?: boolean; children: ReactNode }) {
  useEffect(() => { const h = (e: KeyboardEvent) => e.key === 'Escape' && onClose(); window.addEventListener('keydown', h); return () => window.removeEventListener('keydown', h) }, [onClose])
  return (
    <div className="overlay" onMouseDown={e => e.target === e.currentTarget && onClose()}>
      <div className={'dialog' + (wide ? ' wide' : '')}>
        <div className="row" style={{ marginBottom: 14 }}><h2 className="grow">{title}</h2><button className="btn ghost icon-only" onClick={onClose}><Icon n="close" /></button></div>
        {children}
      </div>
    </div>
  )
}

export function Section({ title, children, right }: { title: string; children: ReactNode; right?: ReactNode }) {
  return <div className="sect"><div className="hd"><h3>{title}</h3>{right}</div>{children}</div>
}

/** Slider + angka. onLive dipanggil saat menggeser; onEnd saat dilepas. */
export function NumField({ label, value, min, max, step = 1, onLive, onEnd, kf, unit }: {
  label: string; value: number; min: number; max: number; step?: number; unit?: string
  onLive: (v: number) => void; onEnd?: () => void; kf?: { has: boolean; toggle: () => void }
}) {
  const shown = Math.round(value * 1000) / 1000
  return (
    <div className="field">
      <span className="dim">{label}</span>
      <div className="rng">
        <input type="range" min={min} max={max} step={step} value={Math.min(max, Math.max(min, value))}
          onChange={e => onLive(+e.target.value)} onPointerUp={() => { (onEnd ?? actions.endLive)() }} />
        <input type="number" step={step} value={shown} onChange={e => { const v = parseFloat(e.target.value); if (!isNaN(v)) onLive(v) }} onBlur={() => (onEnd ?? actions.endLive)()}
          onKeyDown={e => e.key === 'Enter' && (e.target as HTMLInputElement).blur()} />{unit && <span className="dim small">{unit}</span>}
      </div>
      {kf ? <button className={'kfbtn' + (kf.has ? ' has' : '')} title="Keyframe di playhead" onClick={kf.toggle}><Icon n="diamond" size={13} style={{ fill: kf.has ? 'currentColor' : 'none' }} /></button> : <span />}
    </div>
  )
}

export function Check({ label, value, onChange }: { label: string; value: boolean; onChange: (v: boolean) => void }) {
  return <label className="row" style={{ cursor: 'pointer' }}><input type="checkbox" checked={value} onChange={e => onChange(e.target.checked)} />{label}</label>
}

export function Pills<T extends string | number>({ value, options, onChange }: { value: T; options: { v: T; label: string }[]; onChange: (v: T) => void }) {
  return <div className="row" style={{ flexWrap: 'wrap', gap: 6 }}>{options.map(o => <button key={String(o.v)} className={'chip' + (o.v === value ? ' on' : '')} onClick={() => onChange(o.v)}>{o.label}</button>)}</div>
}

export function useDebounced<T>(v: T, ms = 200): T { const [d, setD] = useState(v); useEffect(() => { const t = setTimeout(() => setD(v), ms); return () => clearTimeout(t) }, [v, ms]); return d }

export const fmtTime = (ms: number, fps = 30) => {
  const t = Math.max(0, ms), s = Math.floor(t / 1000), f = Math.floor(((t % 1000) / 1000) * fps)
  return `${String(Math.floor(s / 3600)).padStart(2, '0')}:${String(Math.floor((s % 3600) / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}.${String(f).padStart(2, '0')}`
}
export const fmtDur = (ms: number) => { const s = Math.round(ms / 1000); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}` }
export const fmtBytes = (b: number) => (b > 1e9 ? (b / 1e9).toFixed(2) + ' GB' : b > 1e6 ? (b / 1e6).toFixed(1) + ' MB' : Math.round(b / 1e3) + ' KB')
