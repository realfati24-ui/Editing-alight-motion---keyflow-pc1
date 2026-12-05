import { useEffect, useRef, useState, type PointerEvent, type DragEvent } from 'react'
import { Icon } from '../icons'
import { actions, useAll, getState } from '../store'
import * as T from '../../engine/timeline'
import { Clip, TrackKind, TRACK_LABEL, clipDur, clipEnd } from '../../shared/model'
import { playback } from '../playback'
import { sharedAssets } from '../assets'
import { fmtTime } from './ui'
import { api } from '../api'
import { importMedia } from '../media'
import { newFx } from '../../engine/effects'
import { allowed } from '../premium'
import { setTransition } from './LeftPanel'
import { savePresetFromSelection } from '../presetOps'
import { detectBeats } from '../beatOps'

const RULER = 26, ROW = 46

export function Timeline() {
  const s = useAll(); const p = s.project!
  const scroll = useRef<HTMLDivElement>(null); const heads = useRef<HTMLDivElement>(null)
  const ppm = s.zoom / 1000
  const total = T.totalMs(p)
  const width = Math.max((total + 15000) * ppm, 800)
  const [ctx, setCtx] = useState<{ x: number; y: number; id: string } | null>(null)
  const [snapAt, setSnapAt] = useState<number | null>(null)
  const [dropTrack, setDropTrack] = useState<string | null>(null)

  useEffect(() => { const el = scroll.current; if (!el || !s.playing) return; const x = s.playhead * ppm; if (x > el.scrollLeft + el.clientWidth - 40 || x < el.scrollLeft) el.scrollLeft = Math.max(0, x - 60) }, [s.playhead, s.playing])
  useEffect(() => { const h = () => setCtx(null); window.addEventListener('pointerdown', h); return () => window.removeEventListener('pointerdown', h) }, [])
  useEffect(() => {
    const el = scroll.current!; const w = (e: WheelEvent) => { if (e.ctrlKey) { e.preventDefault(); actions.set({ zoom: Math.min(600, Math.max(8, getState().zoom * (e.deltaY < 0 ? 1.15 : 1 / 1.15))) }) } }
    el.addEventListener('wheel', w, { passive: false }); return () => el.removeEventListener('wheel', w)
  }, [])

  const xToMs = (clientX: number) => { const r = scroll.current!.getBoundingClientRect(); return Math.max(0, (clientX - r.left + scroll.current!.scrollLeft) / ppm) }
  const scrub = (e: PointerEvent) => {
    if (s.playing) playback.pause()
    const el = e.currentTarget as HTMLElement; el.setPointerCapture(e.pointerId); actions.setPlayhead(xToMs(e.clientX))
    const mv = (ev: globalThis.PointerEvent) => actions.setPlayhead(xToMs(ev.clientX)); const up = () => { window.removeEventListener('pointermove', mv); window.removeEventListener('pointerup', up) }
    window.addEventListener('pointermove', mv); window.addEventListener('pointerup', up)
  }

  // ---- drag klip
  const startMove = (e: PointerEvent, c: Clip) => {
    if (e.button !== 0) return
    e.stopPropagation(); const tr = T.trackOf(p, c.id)!; if (tr.locked) { actions.select([c.id]); return }
    if (e.shiftKey || e.ctrlKey || e.metaKey) { actions.toggleSelect(c.id); return }
    const ids = s.selection.includes(c.id) ? s.selection : T.expandGroup(p, [c.id]); if (!s.selection.includes(c.id)) actions.select([c.id])
    const base = p, sx = e.clientX, sy = e.clientY; let moved = false
    const mv = (ev: globalThis.PointerEvent) => {
      if (!moved && Math.hypot(ev.clientX - sx, ev.clientY - sy) < 4) return; moved = true
      let delta = (ev.clientX - sx) / ppm
      if (getState().snapping) {
        const th = 9 / ppm, sel = new Set(ids); let best: number | null = null, bd = th + 1
        for (const edge of [c.startMs + delta, clipEnd(c) + delta]) for (const pt of snapPoints(base, sel, getState().playhead)) { const dd = Math.abs(pt - edge); if (dd < bd) { bd = dd; best = pt; delta += pt - edge } }
        setSnapAt(best)
      }
      let destTrack: string | undefined
      if (ids.length === 1) { const r = scroll.current!.getBoundingClientRect(); const idx = Math.floor((ev.clientY - r.top - RULER + scroll.current!.scrollTop) / ROW); destTrack = base.tracks[Math.min(base.tracks.length - 1, Math.max(0, idx))]?.id }
      actions.live(() => T.moveMany(base, ids, Math.round(delta), c.id, destTrack))
    }
    const up = () => { window.removeEventListener('pointermove', mv); window.removeEventListener('pointerup', up); setSnapAt(null); actions.endLive() }
    window.addEventListener('pointermove', mv); window.addEventListener('pointerup', up)
  }
  const startTrim = (e: PointerEvent, c: Clip, side: 'l' | 'r') => {
    e.stopPropagation(); e.preventDefault(); if (T.trackOf(p, c.id)?.locked) return
    actions.select([c.id]); const base = p, sx = e.clientX
    const mv = (ev: globalThis.PointerEvent) => {
      let d = (ev.clientX - sx) / ppm
      if (getState().snapping) { const edge = side === 'l' ? c.startMs + d : clipEnd(c) + d; const sn = T.snap(base, edge, getState().playhead, 9 / ppm, c.id); setSnapAt(sn !== edge ? sn : null); d += sn - edge }
      actions.live(() => (side === 'l' ? T.trimStart(base, c.id, Math.round(d)) : T.trimEnd(base, c.id, Math.round(d))))
    }
    const up = () => { window.removeEventListener('pointermove', mv); window.removeEventListener('pointerup', up); setSnapAt(null); actions.endLive() }
    window.addEventListener('pointermove', mv); window.addEventListener('pointerup', up)
  }

  // ---- drop
  const onDrop = async (e: DragEvent, trackId?: string) => {
    e.preventDefault(); setDropTrack(null)
    const at = xToMs(e.clientX); const mid = e.dataTransfer.getData('application/jayden-media')
    if (mid) { const m = p.media.find(x => x.id === mid); if (m) actions.placeMedia(m, at, trackId); return }
    const files = [...e.dataTransfer.files].map(f => api().pathForFile(f)).filter(Boolean)
    if (files.length) { const refs = await importMedia(files); let t = at; for (const m of refs) { const id = actions.placeMedia(m, t, trackId); const c = T.findClip(getState().project!, id); t += c ? clipDur(c) : 0 } }
  }
  const dropOnClip = (e: DragEvent, c: Clip) => {
    const fx = e.dataTransfer.getData('application/jayden-fx'), tr = e.dataTransfer.getData('application/jayden-tr')
    if (!fx && !tr) return; e.preventDefault(); e.stopPropagation()
    if (fx && allowed('fx', fx) && c.kind !== 'audio') actions.updateClip(c.id, x => ({ ...x, effects: [...x.effects, newFx(fx)] }))
    if (tr && c.kind !== 'audio') setTransition(tr, [c.id])
  }

  const step = [100, 250, 500, 1000, 2000, 5000, 10000, 30000, 60000, 300000].find(v => v * ppm >= 72) ?? 300000
  const ticks: number[] = []; for (let t = 0; t <= width / ppm; t += step) ticks.push(t)
  const selSet = new Set(s.selection); const px = s.playhead * ppm

  return (
    <div className="panel glass tl" style={{ height: '100%', flex: 1, minWidth: 0 }}>
      <div className="tlbar">
        <Btn i="undo" label="Undo" on={actions.undo} dis={!s.canUndo} /><Btn i="redo" label="Redo" on={actions.redo} dis={!s.canRedo} /><span style={{ width: 8 }} />
        <Btn i="split" label="Split" on={actions.splitAtPlayhead} /><Btn i="cut" label="Cut" on={actions.cut} dis={!s.selection.length} /><Btn i="copy" label="Copy" on={actions.copy} dis={!s.selection.length} /><Btn i="paste" label="Paste" on={actions.paste} dis={!s.clipboard.length} />
        <Btn i="trash" label="Hapus" on={() => actions.deleteSelected(false)} dis={!s.selection.length} /><Btn i="ripple" label="Ripple" on={() => actions.deleteSelected(true)} dis={!s.selection.length} />
        <Btn i="group" label="Grup" on={() => actions.commit(q => T.groupClips(q, s.selection))} dis={s.selection.length < 2} />
        <Btn i="snap" label="Snap" on={() => actions.set({ snapping: !s.snapping })} active={s.snapping} />
        <select value="" onChange={e => { if (e.target.value) actions.commit(q => T.addTrack(q, e.target.value as TrackKind)) }} style={{ padding: '3px 4px', maxWidth: 92 }}><option value="">+ Track</option>{(Object.keys(TRACK_LABEL) as TrackKind[]).map(k => <option key={k} value={k}>{TRACK_LABEL[k]}</option>)}</select>
        <span className="grow" /><Icon n="zoom" size={15} />
        <input type="range" min={Math.log(8)} max={Math.log(600)} step={0.01} value={Math.log(s.zoom)} onChange={e => actions.set({ zoom: Math.exp(+e.target.value) })} style={{ width: 110 }} />
        <button className="btn sm" onClick={() => { const w = (scroll.current?.clientWidth ?? 800) - 40; actions.set({ zoom: Math.min(600, Math.max(8, (w / Math.max(1000, total)) * 1000)) }) }}>Fit</button>
        <span className="small dim" style={{ minWidth: 40 }}>{Math.round(s.zoom)}px/s</span>
      </div>
      <div className="tlmain">
        <div className="tracks-h" ref={heads}>
          <div style={{ height: RULER, borderBottom: '1px solid var(--line)' }} />
          {p.tracks.map(t => (
            <div key={t.id} className="th">
              <input value={t.name} onChange={e => actions.live(q => T.updateTrack(q, t.id, { name: e.target.value }))} onBlur={() => actions.endLive()} />
              <Btn i={t.hidden ? 'eyeOff' : 'eye'} label="Sembunyikan" small on={() => actions.commit(q => T.updateTrack(q, t.id, { hidden: !t.hidden }))} active={t.hidden} />
              <Btn i={t.locked ? 'lock' : 'unlock'} label="Kunci" small on={() => actions.commit(q => T.updateTrack(q, t.id, { locked: !t.locked }))} active={t.locked} />
              <Btn i={t.muted ? 'mute' : 'volume'} label="Mute" small on={() => actions.commit(q => T.updateTrack(q, t.id, { muted: !t.muted }))} active={t.muted} />
              <Btn i="solo" label="Solo" small on={() => actions.commit(q => T.updateTrack(q, t.id, { solo: !t.solo }))} active={t.solo} />
            </div>))}
        </div>
        <div className="tl-scroll" ref={scroll} onScroll={e => { if (heads.current) heads.current.scrollTop = (e.target as HTMLElement).scrollTop }}
          onDragOver={e => e.preventDefault()} onDrop={e => void onDrop(e)}>
          <div style={{ width, position: 'relative', minHeight: '100%' }}>
            <div className="ruler" onPointerDown={scrub}>{ticks.map(t => <div key={t} className="tick" style={{ left: t * ppm }}>{step < 1000 ? (t / 1000).toFixed(2) + 's' : fmtTime(t, p.fps).slice(3, 8)}</div>)}</div>
            {p.tracks.map(t => (
              <div key={t.id} className={'trow' + (dropTrack === t.id ? ' drop' : '')} style={{ opacity: t.hidden ? 0.45 : 1 }}
                onPointerDown={e => { if (e.target === e.currentTarget) actions.select([]) }}
                onDragOver={e => { e.preventDefault(); e.stopPropagation(); setDropTrack(t.id) }} onDragLeave={() => setDropTrack(null)} onDrop={e => { e.stopPropagation(); void onDrop(e, t.id) }}>
                {t.clips.map(c => <ClipView key={c.id} c={c} ppm={ppm} sel={selSet.has(c.id)} showKf={selSet.has(c.id) && s.selection.length === 1} onMove={startMove} onTrim={startTrim} onDrop={dropOnClip}
                  onCtx={(e, id) => { e.preventDefault(); if (!selSet.has(id)) actions.select([id]); setCtx({ x: e.clientX, y: e.clientY, id }) }} />)}
              </div>))}
            {snapAt !== null && <div className="snapline" style={{ left: snapAt * ppm }} />}
            <div className="playhead" style={{ left: px - 1 }} />
          </div>
        </div>
      </div>
      {ctx && <div className="dropdown" style={{ position: 'fixed', left: ctx.x, top: ctx.y }} onPointerDown={e => e.stopPropagation()}>
        {[['Split di playhead', actions.splitAtPlayhead], ['Duplikat', actions.duplicateSelected], ['Salin', actions.copy], ['Potong', actions.cut], ['Hapus', () => actions.deleteSelected(false)], ['Ripple delete', () => actions.deleteSelected(true)],
          ['Kelompokkan', () => actions.commit(q => T.groupClips(q, getState().selection))], ['Pisahkan kelompok', () => actions.commit(q => T.ungroup(q, getState().selection))], ['Deteksi beat', () => void detectBeats()], ['Simpan sebagai preset…', () => void savePresetFromSelection()]].map(([l, f]) => (
          <button key={l as string} className="it" onClick={() => { setCtx(null); (f as () => void)() }}>{l as string}</button>))}</div>}
    </div>
  )
}

function snapPoints(p: ReturnType<typeof getState>['project'], skip: Set<string>, playhead: number): number[] {
  return [0, playhead, ...T.allClips(p!).filter(c => !skip.has(c.id)).flatMap(c => [c.startMs, clipEnd(c)])]
}

function Btn({ i, label, on, dis, active, small }: { i: string; label: string; on: () => void; dis?: boolean; active?: boolean; small?: boolean }) {
  return <button className={'btn ghost' + (active ? ' on' : '')} title={label} disabled={dis} onClick={on} style={{ padding: small ? 3 : '5px 6px' }}><Icon n={i} size={small ? 14 : 16} />{!small && <span className="small" style={{ display: 'none' }}>{label}</span>}</button>
}

function ClipView({ c, ppm, sel, showKf, onMove, onTrim, onDrop, onCtx }: {
  c: Clip; ppm: number; sel: boolean; showKf: boolean
  onMove: (e: PointerEvent, c: Clip) => void; onTrim: (e: PointerEvent, c: Clip, side: 'l' | 'r') => void
  onDrop: (e: DragEvent, c: Clip) => void; onCtx: (e: any, id: string) => void
}) {
  const s = useAll(); const m = s.project!.media.find(x => x.path === c.src)
  const w = Math.max(6, clipDur(c) * ppm)
  const kfTimes = showKf ? [...new Set(Object.values(c.keyframes).flatMap(l => (l ?? []).map(k => k.t)))] : []
  return (
    <div className={`clip ${c.kind}` + (sel ? ' sel' : '')} style={{ left: c.startMs * ppm, width: w }} onPointerDown={e => onMove(e, c)} onContextMenu={e => onCtx(e, c.id)}
      onDragOver={e => { if (e.dataTransfer.types.includes('application/jayden-fx') || e.dataTransfer.types.includes('application/jayden-tr')) e.preventDefault() }} onDrop={e => onDrop(e, c)}>
      {m?.thumb && c.kind !== 'audio' && <div className="bg" style={{ backgroundImage: `url(${m.thumb})` }} />}
      {c.src && (c.kind === 'audio' || m?.hasAudio) && <Wave c={c} w={w} />}
      {c.transitionIn && <div style={{ position: 'absolute', left: 0, top: 0, bottom: 0, width: Math.min(w, c.transitionIn.durMs * ppm), background: 'linear-gradient(90deg,#ffffff55,transparent)', borderRight: '1px dashed #fff8' }} />}
      {c.beats.filter(b => b >= c.inMs && b <= c.outMs).map(b => <div key={b} className="beat" style={{ left: ((b - c.inMs) / c.speed) * ppm }} />)}
      <span className="lbl">{c.kind === 'text' ? c.text.split('\n')[0] || 'Teks' : c.name || c.kind}{c.effects.length ? ` · fx${c.effects.length}` : ''}{c.speed !== 1 ? ` · ${c.speed}x` : ''}{c.groupId ? ' ⛓' : ''}</span>
      {kfTimes.map(t => <div key={t} className="kfmark" style={{ left: t * ppm }} />)}
      <div className="trim l" onPointerDown={e => onTrim(e, c, 'l')} /><div className="trim r" onPointerDown={e => onTrim(e, c, 'r')} />
    </div>
  )
}

function Wave({ c, w }: { c: Clip; w: number }) {
  const ref = useRef<HTMLCanvasElement>(null); const [data, setData] = useState<{ peaks: number[]; pps: number } | null>(null)
  useEffect(() => { let on = true; sharedAssets.analyze(c.src).then(a => on && setData({ peaks: a.peaks, pps: a.peaksPerSec })).catch(() => { /* tanpa waveform */ }); return () => { on = false } }, [c.src])
  useEffect(() => {
    const cv = ref.current; if (!cv || !data) return
    const W = Math.min(4000, Math.max(8, Math.round(w))); cv.width = W; cv.height = 38; const g = cv.getContext('2d')!; g.clearRect(0, 0, W, 38); g.fillStyle = c.kind === 'audio' ? '#aaf5ee' : '#ffffffaa'
    for (let x = 0; x < W; x++) { const srcMs = c.inMs + (x / W) * (c.outMs - c.inMs); const i = Math.floor((srcMs / 1000) * data.pps); const v = data.peaks[i] ?? 0; const h = Math.max(1, v * 34); g.fillRect(x, 19 - h / 2, 1, h) }
  }, [data, w, c.inMs, c.outMs, c.kind])
  return <canvas ref={ref} style={{ opacity: c.kind === 'audio' ? 0.9 : 0.45 }} />
}
