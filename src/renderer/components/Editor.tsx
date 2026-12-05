import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Icon } from '../icons'
import { actions, useAll } from '../store'
import { LeftPanel } from './LeftPanel'
import { Preview } from './Preview'
import { Inspector } from './Inspector'
import { Timeline } from './Timeline'
import { KeyframePanel } from './KeyframePanel'
import { playback } from '../playback'
import { sharedAssets } from '../assets'

interface Layout { leftW: number; rightW: number; bottomH: number; kfW: number; leftOpen: boolean; rightOpen: boolean; kfOpen: boolean; swap: boolean }
const DEF: Layout = { leftW: 320, rightW: 310, bottomH: 330, kfW: 340, leftOpen: true, rightOpen: true, kfOpen: true, swap: false }

function Split({ dir, onDelta }: { dir: 'v' | 'h'; onDelta: (d: number) => void }) {
  const [drag, setDrag] = useState(false)
  return <div className={`split-${dir}` + (drag ? ' drag' : '')} onPointerDown={e => {
    e.preventDefault(); setDrag(true); let last = dir === 'v' ? e.clientX : e.clientY
    const mv = (ev: PointerEvent) => { const c = dir === 'v' ? ev.clientX : ev.clientY; onDelta(c - last); last = c }
    const up = () => { setDrag(false); window.removeEventListener('pointermove', mv); window.removeEventListener('pointerup', up) }
    window.addEventListener('pointermove', mv); window.addEventListener('pointerup', up)
  }} />
}

function Collapsed({ onOpen, label, side }: { onOpen: () => void; label: string; side: 'l' | 'r' }) {
  return <button className="glass center" style={{ width: 34, flex: 'none', flexDirection: 'column', gap: 10, writingMode: 'vertical-rl' }} onClick={onOpen} title={'Buka ' + label}><Icon n={side === 'l' ? 'chevron' : 'chevron'} size={14} style={{ transform: side === 'r' ? 'rotate(180deg)' : undefined }} />{label}</button>
}

export function Editor() {
  const s = useAll(); const p = s.project!
  const [L, setL] = useState<Layout>(() => { try { return { ...DEF, ...JSON.parse(localStorage.getItem('jayden.layout') ?? '{}') } } catch { return DEF } })
  const up = (patch: Partial<Layout>) => setL(l => { const n = { ...l, ...patch }; localStorage.setItem('jayden.layout', JSON.stringify(n)); return n })
  const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v))

  // autosave + thumbnail saat keluar
  const sec = s.settings?.autosaveSec ?? 30
  useEffect(() => { const t = setInterval(() => void actions.autosave(), sec * 1000); return () => clearInterval(t) }, [sec])
  useEffect(() => () => { void actions.autosave(); playback.pause(); sharedAssets.disposeAll() }, [])
  useEffect(() => { const h = (e: BeforeUnloadEvent) => { if (actions && s.dirty) { void actions.autosave(); e.preventDefault() } }; window.addEventListener('beforeunload', h); return () => window.removeEventListener('beforeunload', h) }, [s.dirty])

  const inspector = L.rightOpen || L.swap ? null : null; void inspector
  const leftNode = (
    <PanelBox open={L.leftOpen} w={L.leftW} label="Pustaka" side="l" onToggle={() => up({ leftOpen: !L.leftOpen })} onDock={() => up({ swap: !L.swap })} title="Pustaka"><LeftPanel /></PanelBox>)
  const rightNode = (
    <PanelBox open={L.rightOpen} w={L.rightW} label="Properti" side="r" onToggle={() => up({ rightOpen: !L.rightOpen })} onDock={() => up({ swap: !L.swap })} title="Properti"><div className="panel glass" style={{ height: '100%' }}><div className="phead"><b>Properti</b></div><Inspector /></div></PanelBox>)
  const first = L.swap ? rightNode : leftNode, last = L.swap ? leftNode : rightNode
  const firstW = L.swap ? L.rightW : L.leftW, lastW = L.swap ? L.leftW : L.rightW
  const firstOpen = L.swap ? L.rightOpen : L.leftOpen, lastOpen = L.swap ? L.leftOpen : L.rightOpen
  const setFirst = (d: number) => up(L.swap ? { rightW: clamp(L.rightW + d, 220, 560) } : { leftW: clamp(L.leftW + d, 220, 560) })
  const setLast = (d: number) => up(L.swap ? { leftW: clamp(L.leftW - d, 220, 560) } : { rightW: clamp(L.rightW - d, 220, 560) })
  return (
    <div className="ed" style={{ flexDirection: 'column' }}>
      <div style={{ display: 'flex', flex: 1, minHeight: 0 }}>
        {first}{firstOpen && <Split dir="v" onDelta={setFirst} />}
        <div style={{ flex: 1, minWidth: 260, display: 'flex' }}><div style={{ flex: 1, minWidth: 0 }}><Preview /></div></div>
        {lastOpen && <Split dir="v" onDelta={setLast} />}{last}
      </div>
      <Split dir="h" onDelta={d => up({ bottomH: clamp(L.bottomH - d, 160, 640) })} />
      <div style={{ display: 'flex', height: L.bottomH, minHeight: 0 }}>
        <Timeline />
        {L.kfOpen && <><Split dir="v" onDelta={d => up({ kfW: clamp(L.kfW - d, 240, 560) })} /><div style={{ width: L.kfW, flex: 'none' }}><KeyframePanel /></div></>}
        {!L.kfOpen && <Collapsed side="r" onOpen={() => up({ kfOpen: true })} label="Keyframe" />}
        {L.kfOpen && <button className="btn sm ghost icon-only" style={{ position: 'absolute', display: 'none' }} onClick={() => up({ kfOpen: false })} />}
      </div>
      <div className="row small dim" style={{ padding: '2px 10px', justifyContent: 'space-between' }}>
        <span>{s.dirty ? '● Perubahan belum disimpan' : '✓ Proyek tersimpan'} · autosave tiap {sec} dtk</span>
        <span className="row" style={{ gap: 10 }}>
          <button className="btn sm ghost" onClick={() => up({ kfOpen: !L.kfOpen })}>{L.kfOpen ? 'Sembunyikan' : 'Tampilkan'} panel keyframe</button>
          <button className="btn sm ghost" onClick={() => up(DEF)}>Reset layout</button>
          <span>{p.width}×{p.height} · {p.fps} fps · {p.tracks.reduce((n, t) => n + t.clips.length, 0)} klip</span></span>
      </div>
    </div>
  )
}

function PanelBox({ open, w, children, label, side, onToggle, onDock }: { open: boolean; w: number; children: ReactNode; label: string; side: 'l' | 'r'; onToggle: () => void; onDock: () => void; title: string }) {
  if (!open) return <Collapsed onOpen={onToggle} label={label} side={side} />
  return (
    <div style={{ width: w, flex: 'none', position: 'relative', minHeight: 0 }}>{children}
      <div className="row" style={{ position: 'absolute', top: 5, [side === 'l' ? 'right' : 'right']: 6, gap: 0 }}>
        <button className="btn sm ghost icon-only" title="Pindah sisi (dock)" onClick={onDock}><Icon n="grip" size={13} /></button>
        <button className="btn sm ghost icon-only" title="Lipat panel" onClick={onToggle}><Icon n="minus" size={13} /></button></div>
    </div>
  )
}
void useRef
