import { useState, type PointerEvent } from 'react'
import { Icon } from '../icons'
import { actions, selectedClip, useAll } from '../store'
import { AnimProp, Clip, Easing, Keyframe, clipDur } from '../../shared/model'
import { ease, isFxProp, kf, KEYFRAME_PRESETS, nearest, parseFxProp, propValue, upsert, valueAt } from '../../engine/keyframes'
import { fxDef } from '../../engine/effects'
import { hasKeyframeNow, toggleKeyframe } from '../keyframeOps'

const BASE: [AnimProp, string][] = [['x', 'Posisi X'], ['y', 'Posisi Y'], ['scaleX', 'Skala X'], ['scaleY', 'Skala Y'], ['rotation', 'Rotasi'], ['opacity', 'Opacity'], ['anchorX', 'Anchor X'], ['anchorY', 'Anchor Y'], ['blur', 'Blur'], ['volume', 'Volume']]
const EASE: { v: Easing; label: string; bz: [number, number, number, number] }[] = [
  { v: 'linear', label: 'Linear', bz: [0.25, 0.25, 0.75, 0.75] }, { v: 'easeIn', label: 'Ease In', bz: [0.42, 0, 1, 1] }, { v: 'easeOut', label: 'Ease Out', bz: [0, 0, 0.58, 1] }, { v: 'easeInOut', label: 'Ease In Out', bz: [0.42, 0, 0.58, 1] }
]
let kfClip: { prop: string; list: Keyframe[] } | null = null

export function propList(c: Clip): [AnimProp, string][] {
  const out = [...BASE] as [AnimProp, string][]
  for (const f of c.effects) { const d = fxDef(f.type); if (d) for (const p of d.params) out.push([`fx:${f.id}:${p.key}`, `${d.label}: ${p.label}`]) }
  return out
}

export function KeyframePanel() {
  const s = useAll(); const c = selectedClip(s); const [tab, setTab] = useState<'kf' | 'graph'>('kf'); const [prop, setProp] = useState<AnimProp>('opacity'); const [idx, setIdx] = useState(0)
  const props = c ? propList(c) : BASE
  const cur: AnimProp = props.some(p => p[0] === prop) ? prop : 'opacity'
  const list = c?.keyframes[cur] ?? []
  const t = c ? s.playhead - c.startMs : 0
  const setList = (f: (l: Keyframe[]) => Keyframe[], live = false) => c && actions.updateClip(c.id, x => ({ ...x, keyframes: { ...x.keyframes, [cur]: f(x.keyframes[cur] ?? []) } }), live)
  const sorted = [...list].sort((a, b) => a.t - b.t); const sel = sorted[Math.min(idx, sorted.length - 1)]
  const here = c ? nearest(list, t, 40) : undefined
  const target = here ?? sel
  const setEase = (e: Easing, bz?: [number, number, number, number]) => target && setList(l => l.map(k => (k.t === target.t ? { ...k, easing: e, bz: bz ?? k.bz } : k)))

  if (!c) return <Shell tab={tab} setTab={setTab}><div className="dim small" style={{ padding: 14 }}>Pilih satu klip untuk mengedit keyframe.</div></Shell>
  return (
    <Shell tab={tab} setTab={setTab}>
      <div className="row" style={{ padding: '6px 8px', borderBottom: '1px solid var(--line)' }}>
        <select className="grow" value={cur} onChange={e => { setProp(e.target.value as AnimProp); setIdx(0) }}>{props.map(([k, l]) => <option key={k} value={k}>{l}{(c.keyframes[k]?.length ?? 0) ? ` (${c.keyframes[k]!.length})` : ''}</option>)}</select>
        <button className="btn sm" title="Tambah/hapus keyframe di playhead (K)" onClick={() => toggleKeyframe(c.id, cur)}><Icon n="diamond" size={13} style={{ fill: hasKeyframeNow(c.id, cur) ? 'var(--gold)' : 'none', color: hasKeyframeNow(c.id, cur) ? 'var(--gold)' : undefined }} />{hasKeyframeNow(c.id, cur) ? 'Hapus' : 'Tambah'}</button>
      </div>
      {tab === 'kf' ? (
        <div className="pbody" style={{ padding: 8 }}>
          <div className="row" style={{ marginBottom: 8, flexWrap: 'wrap' }}>
            <button className="btn sm" disabled={!sorted.some(k => k.t < t - 20)} onClick={() => { const k = [...sorted].reverse().find(k => k.t < t - 20); if (k) actions.setPlayhead(c.startMs + k.t) }}>◀ Prev</button>
            <button className="btn sm" disabled={!sorted.some(k => k.t > t + 20)} onClick={() => { const k = sorted.find(k => k.t > t + 20); if (k) actions.setPlayhead(c.startMs + k.t) }}>Next ▶</button>
            <button className="btn sm" disabled={!list.length} onClick={() => { kfClip = { prop: cur, list: list.map(k => ({ ...k })) }; actions.toast('Keyframe disalin', 'ok') }}>Salin</button>
            <button className="btn sm" disabled={!kfClip} onClick={() => { if (!kfClip) return; const off = kfClip.list.length ? t - Math.min(...kfClip.list.map(k => k.t)) : 0; setList(l => kfClip!.list.reduce((a, k) => upsert(a, { ...k, t: Math.max(0, k.t + off) }), l)) }}>Tempel</button>
            <button className="btn sm danger" disabled={!list.length} onClick={() => setList(() => [])}>Hapus semua</button></div>
          <h3 style={{ marginBottom: 4 }}>Interpolasi{target ? ` @ ${Math.round(target.t)} ms` : ''}</h3>
          <div className="row" style={{ flexWrap: 'wrap', gap: 4, marginBottom: 10 }}>{EASE.map(e => <button key={e.v} disabled={!target} className={'chip' + (target?.easing === e.v ? ' on' : '')} onClick={() => setEase(e.v, e.bz)}>{e.label}</button>)}
            <button disabled={!target} className={'chip' + (target?.easing === 'bezier' ? ' on' : '')} onClick={() => setEase('bezier')}>Bezier</button></div>
          {!target && <div className="dim small">Letakkan playhead di keyframe untuk mengubah interpolasinya.</div>}
          <h3 style={{ margin: '10px 0 4px' }}>Preset animasi</h3>
          <div className="row" style={{ flexWrap: 'wrap', gap: 4 }}>{Object.entries(KEYFRAME_PRESETS).map(([k, pr]) => <button key={k} className="chip" onClick={() => actions.updateClip(c.id, x => ({ ...x, keyframes: { ...x.keyframes, ...pr.build(clipDur(x)) } }))}>{pr.label}</button>)}</div>
          <div className="dim small" style={{ marginTop: 10 }}>Diamond di Properti menambah keyframe pada nilai saat ini. Mengubah properti yang sudah dianimasikan otomatis membuat keyframe di playhead.</div>
        </div>
      ) : (
        <div className="pbody" style={{ padding: 8 }}>
          <Graph c={c} prop={cur} list={sorted} idx={Math.min(idx, sorted.length - 1)} setIdx={setIdx} playhead={t} setList={setList} />
          {sel && <Bezier k={sel} onChange={(bz) => setList(l => l.map(k => (k.t === sel.t ? { ...k, easing: 'bezier', bz } : k)), true)} onEnd={() => actions.endLive()} />}
          <div className="row" style={{ marginTop: 6 }}>{EASE.map(e => <button key={e.v} disabled={!sel} className="btn sm icon-only" title={e.label} onClick={() => sel && setList(l => l.map(k => (k.t === sel.t ? { ...k, easing: e.v, bz: e.bz } : k)))}>
            <svg width="22" height="22" viewBox="0 0 22 22"><path d={`M2 20 C ${2 + e.bz[0] * 18} ${20 - e.bz[1] * 18}, ${2 + e.bz[2] * 18} ${20 - e.bz[3] * 18}, 20 2`} fill="none" stroke="currentColor" strokeWidth="2" /></svg></button>)}
            <span className="grow" /><button className="btn sm" disabled={!sel} onClick={() => sel && setList(l => l.map(k => (k.t === sel.t ? { ...k, easing: 'easeInOut', bz: [0.42, 0, 0.58, 1] } : k)))}>Reset</button></div>
        </div>
      )}
    </Shell>
  )
}

function Shell({ tab, setTab, children }: { tab: 'kf' | 'graph'; setTab: (t: 'kf' | 'graph') => void; children: any }) {
  return <div className="panel glass" style={{ height: '100%', width: '100%' }}><div className="phead"><button className={'tab' + (tab === 'kf' ? ' on' : '')} onClick={() => setTab('kf')}>Keyframe</button><button className={'tab' + (tab === 'graph' ? ' on' : '')} onClick={() => setTab('graph')}>Grafik Kurva</button></div>{children}</div>
}

function Graph({ c, prop, list, idx, setIdx, playhead, setList }: { c: Clip; prop: AnimProp; list: Keyframe[]; idx: number; setIdx: (i: number) => void; playhead: number; setList: (f: (l: Keyframe[]) => Keyframe[], live?: boolean) => void }) {
  const W = 300, H = 150, P = 14, dur = clipDur(c)
  const base = propValue(c, prop, c.startMs)
  const vals = list.length ? list.map(k => k.v) : [base]
  let lo = Math.min(...vals), hi = Math.max(...vals); if (hi - lo < 1e-6) { lo -= 1; hi += 1 }; const pad = (hi - lo) * 0.15; lo -= pad; hi += pad
  const X = (t: number) => P + (t / dur) * (W - 2 * P), Y = (v: number) => H - P - ((v - lo) / (hi - lo)) * (H - 2 * P)
  const path: string[] = []; for (let i = 0; i <= 80; i++) { const t = (i / 80) * dur; path.push(`${i ? 'L' : 'M'}${X(t).toFixed(1)} ${Y(valueAt(list, t, base)).toFixed(1)}`) }
  const drag = (i: number) => (e: PointerEvent<SVGElement>) => {
    e.stopPropagation(); setIdx(i); const svg = (e.currentTarget.ownerSVGElement as SVGSVGElement), r = svg.getBoundingClientRect(); const k0 = list[i]
    const mv = (ev: globalThis.PointerEvent) => {
      const px = ((ev.clientX - r.left) / r.width) * W, py = ((ev.clientY - r.top) / r.height) * H
      const t = Math.round(Math.min(dur, Math.max(0, ((px - P) / (W - 2 * P)) * dur))), v = lo + ((H - P - py) / (H - 2 * P)) * (hi - lo)
      setList(l => l.map(k => (k.t === k0.t ? { ...k, t: i === 0 || i === list.length - 1 ? k.t : t, v: Math.round(v * 1000) / 1000 } : k)).sort((a, b) => a.t - b.t), true); k0.t = i === 0 || i === list.length - 1 ? k0.t : t
    }
    const up = () => { window.removeEventListener('pointermove', mv); window.removeEventListener('pointerup', up); actions.endLive() }
    window.addEventListener('pointermove', mv); window.addEventListener('pointerup', up)
  }
  return (
    <svg viewBox={`0 0 ${W} ${H}`} style={{ width: '100%', background: '#050c1c', borderRadius: 8, border: '1px solid var(--line)' }}>
      {[0.25, 0.5, 0.75].map(f => <line key={f} x1={P} x2={W - P} y1={P + f * (H - 2 * P)} y2={P + f * (H - 2 * P)} stroke="#12264f" />)}
      <path d={path.join(' ')} fill="none" stroke="#4debff" strokeWidth="2" />
      {playhead >= 0 && playhead <= dur && <line x1={X(playhead)} x2={X(playhead)} y1={0} y2={H} stroke="#3aa0ff" strokeDasharray="3 3" />}
      {list.map((k, i) => <circle key={i} cx={X(k.t)} cy={Y(k.v)} r={i === idx ? 6.5 : 5} fill={i === idx ? '#ffc44d' : '#168cff'} stroke="#fff" strokeWidth="1.5" style={{ cursor: 'grab' }} onPointerDown={drag(i)} />)}
      <text x={P} y={10} fill="#8fa3c4" fontSize="9">{hi.toFixed(2)}</text><text x={P} y={H - 3} fill="#8fa3c4" fontSize="9">{lo.toFixed(2)}</text>
      {list.length === 0 && <text x={W / 2} y={H / 2} fill="#8fa3c4" fontSize="11" textAnchor="middle">Belum ada keyframe — tambahkan lewat tombol ◇</text>}
    </svg>
  )
}

function Bezier({ k, onChange, onEnd }: { k: Keyframe; onChange: (bz: [number, number, number, number]) => void; onEnd: () => void }) {
  const S = 130, P = 12; const X = (v: number) => P + v * (S - 2 * P), Y = (v: number) => S - P - v * (S - 2 * P)
  const bz = k.easing === 'bezier' ? k.bz : EASE.find(e => e.v === k.easing)?.bz ?? k.bz
  const pts: string[] = []; for (let i = 0; i <= 40; i++) pts.push(`${X(i / 40).toFixed(1)},${Y(ease(k.easing === 'bezier' ? 'bezier' : k.easing, bz, i / 40)).toFixed(1)}`)
  const drag = (which: 0 | 1) => (e: PointerEvent<SVGElement>) => {
    e.stopPropagation(); const r = (e.currentTarget.ownerSVGElement as SVGSVGElement).getBoundingClientRect()
    const mv = (ev: globalThis.PointerEvent) => {
      const x = Math.min(1, Math.max(0, (((ev.clientX - r.left) / r.width) * S - P) / (S - 2 * P))), y = Math.min(1.5, Math.max(-0.5, (S - P - ((ev.clientY - r.top) / r.height) * S) / (S - 2 * P)))
      const n: [number, number, number, number] = [...bz] as any; if (which === 0) { n[0] = x; n[1] = y } else { n[2] = x; n[3] = y }; onChange(n)
    }
    const up = () => { window.removeEventListener('pointermove', mv); window.removeEventListener('pointerup', up); onEnd() }
    window.addEventListener('pointermove', mv); window.addEventListener('pointerup', up)
  }
  return (
    <div className="row" style={{ marginTop: 8, alignItems: 'flex-start' }}>
      <svg width={S} height={S} style={{ background: '#050c1c', borderRadius: 8, border: '1px solid var(--line)', flex: 'none' }}>
        <line x1={X(0)} y1={Y(0)} x2={X(bz[0])} y2={Y(bz[1])} stroke="#3aa0ff" /><line x1={X(1)} y1={Y(1)} x2={X(bz[2])} y2={Y(bz[3])} stroke="#3aa0ff" />
        <polyline points={pts.join(' ')} fill="none" stroke="#4debff" strokeWidth="2" />
        <circle cx={X(bz[0])} cy={Y(bz[1])} r={6} fill="#168cff" stroke="#fff" style={{ cursor: 'grab' }} onPointerDown={drag(0)} /><circle cx={X(bz[2])} cy={Y(bz[3])} r={6} fill="#168cff" stroke="#fff" style={{ cursor: 'grab' }} onPointerDown={drag(1)} /></svg>
      <div className="small dim">Kurva easing segmen ini<br />(keyframe @ {Math.round(k.t)} ms).<br />Seret dua titik biru untuk bezier kustom.<br /><span className="kbd">{bz.map(v => v.toFixed(2)).join(', ')}</span></div>
    </div>
  )
}
void kf; void isFxProp; void parseFxProp
