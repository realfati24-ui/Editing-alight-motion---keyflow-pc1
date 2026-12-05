import { useEffect, useLayoutEffect, useRef, useState, type PointerEvent } from 'react'
import { Icon } from '../icons'
import { actions, selectedClip, useAll } from '../store'
import { playback } from '../playback'
import { sharedAssets } from '../assets'
import { resolve } from '../../engine/keyframes'
import { clipDur } from '../../shared/model'
import { totalMs } from '../../engine/timeline'
import { fmtTime } from './ui'
import { setProp } from '../keyframeOps'
import { stepFrame } from '../shortcuts'

export function Preview() {
  const s = useAll(); const p = s.project!
  const host = useRef<HTMLDivElement>(null); const wrap = useRef<HTMLDivElement>(null)
  const [safe, setSafe] = useState(false); const [zoom, setZoom] = useState(0); const [muted, setMuted] = useState(false)
  const [rect, setRect] = useState({ l: 0, t: 0, w: 0, h: 0 })
  const total = totalMs(p)

  useEffect(() => { playback.attach(host.current!); playback.ensureComp(p); return () => playback.pause() }, [])
  useEffect(() => { playback.zoom = zoom; playback.ensureComp(p); if (!s.playing) void playback.renderAt(s.playhead) }, [zoom])
  useEffect(() => { if (!s.playing) void playback.renderAt(s.playhead) }, [s.rev, s.playhead, s.playing, s.settings?.previewQuality, p.width, p.height])
  useEffect(() => { sharedAssets.muteAll = muted }, [muted])
  useEffect(() => {
    const fs = () => { const w = wrap.current!; if (document.fullscreenElement) void document.exitFullscreen(); else void w.requestFullscreen() }
    const sa = () => setSafe(v => !v)
    window.addEventListener('jayden:fullscreen', fs); window.addEventListener('jayden:safearea', sa)
    return () => { window.removeEventListener('jayden:fullscreen', fs); window.removeEventListener('jayden:safearea', sa) }
  }, [])
  const measure = () => {
    const c = playback.comp?.canvas, h = host.current; if (!c || !h) return
    const a = c.getBoundingClientRect(), b = h.getBoundingClientRect(); setRect({ l: a.left - b.left, t: a.top - b.top, w: a.width, h: a.height })
  }
  useLayoutEffect(() => { measure() }, [s.rev, zoom, p.width, p.height, s.settings?.previewQuality])
  useEffect(() => { const ro = new ResizeObserver(measure); ro.observe(host.current!); return () => ro.disconnect() }, [])

  const shot = async () => {
    const b = await playback.screenshot(); if (!b) return
    const a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = `${p.name}_${Math.round(s.playhead)}ms.png`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 4000)
  }
  const d = rect.w / p.width
  return (
    <div className="panel glass" style={{ height: '100%' }} ref={wrap}>
      <div className="phead">
        <b style={{ marginRight: 4 }}>{p.name}</b>
        <button className="btn sm ghost icon-only" title="Ganti nama" onClick={() => { const n = prompt('Nama proyek', p.name); if (n?.trim()) void actions.renameProject(n.trim()) }}><Icon n="pencil" size={14} /></button>
        <span className="grow" />
        <select value={s.settings?.previewQuality} onChange={e => void actions.updateSettings({ previewQuality: e.target.value as any })} title="Kualitas preview"><option value="full">Preview penuh</option><option value="half">Preview 1/2</option><option value="quarter">Preview 1/4</option></select>
        <select value={zoom} onChange={e => setZoom(+e.target.value)} title="Zoom"><option value={0}>Fit</option><option value={25}>25%</option><option value={50}>50%</option><option value={100}>100%</option><option value={200}>200%</option></select>
        <span className="chip" style={{ cursor: 'default' }}>{p.width}×{p.height}</span>
        <button className={'btn sm icon-only' + (safe ? ' on' : '')} title="Safe area" onClick={() => setSafe(!safe)}><Icon n="max" size={14} /></button>
      </div>
      <div className="pv" style={{ overflow: zoom ? 'auto' : 'hidden' }}>
        <div ref={host} className="pvwrap" style={{ overflow: zoom ? 'auto' : 'visible', alignItems: zoom ? 'flex-start' : 'center', justifyContent: zoom ? 'flex-start' : 'center' }}>
          {rect.w > 0 && <><Safe on={safe} rect={rect} /><Gizmo rect={rect} d={d} /></>}
        </div>
        {total === 0 && <div className="dim center" style={{ position: 'absolute', pointerEvents: 'none', textAlign: 'center' }}>Timeline kosong — tambahkan media atau teks</div>}
      </div>
      <div className="controls" style={{ flexDirection: 'column', alignItems: 'stretch', gap: 2 }}>
        <input type="range" min={0} max={Math.max(1, total)} value={Math.min(s.playhead, Math.max(1, total))} onChange={e => { if (s.playing) playback.pause(); actions.setPlayhead(+e.target.value) }} style={{ width: '100%' }} />
        <div className="row" style={{ justifyContent: 'space-between' }}>
          <span className="small" style={{ minWidth: 190 }}>{fmtTime(s.playhead, p.fps)} <span className="dim">/ {fmtTime(total, p.fps)}</span></span>
          <div className="row">
            <button className="btn ghost icon-only" title="Ke awal" onClick={() => { playback.pause(); actions.setPlayhead(0) }}><Icon n="skipStart" /></button>
            <button className="btn ghost icon-only" title="Frame sebelumnya" onClick={() => stepFrame(-1)}><Icon n="prev" /></button>
            <button className="btn primary icon-only" style={{ borderRadius: 99, padding: 10 }} title="Play/Pause" onClick={() => playback.toggle()}><Icon n={s.playing ? 'pause' : 'play'} size={20} /></button>
            <button className="btn ghost icon-only" title="Frame berikutnya" onClick={() => stepFrame(1)}><Icon n="next" /></button>
            <button className="btn ghost icon-only" title="Ke akhir" onClick={() => { playback.pause(); actions.setPlayhead(total) }}><Icon n="skipEnd" /></button></div>
          <div className="row" style={{ minWidth: 190, justifyContent: 'flex-end' }}>
            <button className="btn ghost icon-only" title={muted ? 'Suara aktif' : 'Bisukan'} onClick={() => setMuted(!muted)}><Icon n={muted ? 'mute' : 'volume'} /></button>
            <button className="btn ghost icon-only" title="Screenshot preview" onClick={() => void shot()}><Icon n="camera" /></button>
            <button className="btn ghost icon-only" title="Layar penuh (F)" onClick={() => window.dispatchEvent(new Event('jayden:fullscreen'))}><Icon n="fullscreen" /></button></div>
        </div>
      </div>
    </div>
  )
}

function Safe({ on, rect }: { on: boolean; rect: { l: number; t: number; w: number; h: number } }) {
  if (!on) return null
  const box = (k: number, col: string) => <div style={{ position: 'absolute', left: rect.l + rect.w * (1 - k) / 2, top: rect.t + rect.h * (1 - k) / 2, width: rect.w * k, height: rect.h * k, border: `1px dashed ${col}`, pointerEvents: 'none' }} />
  return <>{box(0.9, '#4debff')}{box(0.8, '#ffc44d')}</>
}

function Gizmo({ rect, d }: { rect: { l: number; t: number; w: number; h: number }; d: number }) {
  const s = useAll(); const p = s.project!; const c = selectedClip(s)
  if (!c || c.kind === 'audio' || c.kind === 'adjustment' || s.playhead < c.startMs || s.playhead >= c.startMs + clipDur(c)) return null
  const r = resolve(c, s.playhead)
  let cw = p.width, ch = p.height
  if (c.shape) { const b = Math.min(p.width, p.height) * 0.3; cw = c.shape === 'line' ? b * 2 : b; ch = c.shape === 'line' ? 12 : b }
  else if (c.kind === 'text' || c.text) { const lines = c.text.split('\n'); cw = Math.max(...lines.map(l => l.length)) * c.fontSize * 0.56 + 10; ch = lines.length * c.fontSize * 1.2 }
  else { const v = sharedAssets.visual(c); if (v) { const k = Math.min(p.width / v.w, p.height / v.h); cw = v.w * k; ch = v.h * k } }
  const bw = Math.abs(cw * r.scaleX) * d, bh = Math.abs(ch * r.scaleY) * d
  const cx = rect.l + (p.width / 2 + r.x) * d, cy = rect.t + (p.height / 2 + r.y) * d
  const drag = (mode: 'move' | 'scale' | 'rot') => (e: PointerEvent<HTMLElement>) => {
    e.stopPropagation(); e.preventDefault(); (e.target as HTMLElement).setPointerCapture(e.pointerId)
    const sx = e.clientX, sy = e.clientY, x0 = r.x, y0 = r.y, s0 = r.scaleX, parent = (e.currentTarget as HTMLElement).parentElement!.getBoundingClientRect()
    const ccx = parent.left + cx, ccy = parent.top + cy, dist0 = Math.hypot(sx - ccx, sy - ccy) || 1
    const move = (ev: globalThis.PointerEvent) => {
      if (mode === 'move') { setProp(c.id, 'x', x0 + (ev.clientX - sx) / d, true); setProp(c.id, 'y', y0 + (ev.clientY - sy) / d, true) }
      else if (mode === 'scale') { const k = Math.max(0.02, (s0 * Math.hypot(ev.clientX - ccx, ev.clientY - ccy)) / dist0); setProp(c.id, 'scaleX', k, true); setProp(c.id, 'scaleY', k * (r.scaleY / (r.scaleX || 1)), true) }
      else setProp(c.id, 'rotation', (Math.atan2(ev.clientY - ccy, ev.clientX - ccx) * 180) / Math.PI + 90, true)
    }
    const up = () => { window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up); actions.endLive() }
    window.addEventListener('pointermove', move); window.addEventListener('pointerup', up)
  }
  // motion path
  const pts: string[] = []
  if ((c.keyframes.x?.length ?? 0) > 1 || (c.keyframes.y?.length ?? 0) > 1) for (let t = 0; t <= clipDur(c); t += 100) { const q = resolve(c, c.startMs + t); pts.push(`${rect.l + (p.width / 2 + q.x) * d},${rect.t + (p.height / 2 + q.y) * d}`) }
  const corners: [number, number][] = [[0, 0], [1, 0], [1, 1], [0, 1]]
  return (
    <>
      {pts.length > 1 && <svg style={{ position: 'absolute', left: 0, top: 0, width: '100%', height: '100%', pointerEvents: 'none', overflow: 'visible' }}><polyline points={pts.join(' ')} fill="none" stroke="#ffc44d" strokeWidth="1.5" strokeDasharray="4 3" />
        {(c.keyframes.x ?? c.keyframes.y ?? []).map((k, i) => { const q = resolve(c, c.startMs + k.t); return <circle key={i} cx={rect.l + (p.width / 2 + q.x) * d} cy={rect.t + (p.height / 2 + q.y) * d} r={4} fill="#ffc44d" /> })}</svg>}
      <div className="gizmo" style={{ left: cx - bw / 2, top: cy - bh / 2, width: bw, height: bh, transform: `rotate(${r.rotation}deg)`, border: '1.5px solid var(--blue2)' }}>
        <div style={{ position: 'absolute', inset: 0, cursor: 'move' }} onPointerDown={drag('move')} />
        {corners.map(([x, y], i) => <div key={i} className="handle" style={{ left: x * bw, top: y * bh, cursor: 'nwse-resize' }} onPointerDown={drag('scale')} />)}
        <div style={{ position: 'absolute', left: bw / 2, top: -22, width: 1, height: 22, background: 'var(--blue2)' }} />
        <div className="handle" style={{ left: bw / 2, top: -22, borderRadius: '50%', cursor: 'grab' }} onPointerDown={drag('rot')} />
      </div>
    </>
  )
}
