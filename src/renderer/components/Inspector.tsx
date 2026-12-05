import { useEffect, useState } from 'react'
import { Icon } from '../icons'
import { actions, selectedClip, useAll } from '../store'
import { Check, NumField, Pills, Section } from './ui'
import { currentValue, hasKeyframeNow, setProp, toggleKeyframe } from '../keyframeOps'
import { AnimProp, BlendMode, Clip } from '../../shared/model'
import { fxDef } from '../../engine/effects'
import { TRANSITIONS } from '../../engine/compositor'
import { allowed, PREMIUM_TR } from '../premium'
import { setTransition } from './LeftPanel'
import * as T from '../../engine/timeline'
import { detectBeats } from '../beatOps'
import { api } from '../api'
import { tr } from '../i18n'

const BASE_FONTS = ['Segoe UI', 'Arial', 'Impact', 'Georgia', 'Courier New', 'Verdana', 'Trebuchet MS', 'Times New Roman']
const BLENDS: BlendMode[] = ['normal', 'screen', 'multiply', 'overlay', 'lighten', 'darken', 'difference']

function PF({ id, prop, label, min, max, step, unit }: { id: string; prop: AnimProp; label: string; min: number; max: number; step?: number; unit?: string }) {
  useAll()
  return <NumField label={label} value={currentValue(id, prop)} min={min} max={max} step={step} unit={unit}
    onLive={v => setProp(id, prop, v, true)} kf={{ has: hasKeyframeNow(id, prop), toggle: () => toggleKeyframe(id, prop) }} />
}

/** Field non-animasi: langsung ubah properti klip. */
function CF<K extends keyof Clip>({ c, k, label, min, max, step }: { c: Clip; k: K; label: string; min: number; max: number; step?: number }) {
  return <NumField label={label} value={c[k] as number} min={min} max={max} step={step} onLive={v => actions.updateClip(c.id, x => ({ ...x, [k]: v }), true)} />
}

export function Inspector() {
  const s = useAll(); const p = s.project!; const c = selectedClip(s)
  const [link, setLink] = useState(true)
  const [fonts, setFonts] = useState<string[]>([])
  useEffect(() => {
    const load = async () => {
      const list: string[] = []
      for (const f of s.settings?.fonts ?? []) {
        const name = 'Custom ' + (f.split(/[\\/]/).pop() ?? '').replace(/\.[^.]+$/, '')
        try { if (!document.fonts.check(`12px "${name}"`)) { const ff = new FontFace(name, `url(${api().pathToUrl(f)})`); await ff.load(); document.fonts.add(ff) } list.push(name) } catch { /* font rusak diabaikan */ }
      }
      setFonts(list)
    }
    void load(); window.addEventListener('jayden:fonts', load); return () => window.removeEventListener('jayden:fonts', load)
  }, [s.settings?.fonts])

  if (s.selection.length === 0) return (
    <div className="pbody"><h3 style={{ marginBottom: 8 }}>Proyek</h3>
      <div className="col"><div>{p.width}×{p.height} · {p.fps} fps</div><label className="row"><span className="dim">Warna latar</span><input type="color" value={p.bg} onChange={e => actions.commit(q => ({ ...q, bg: e.target.value }))} /></label>
        <div className="dim small">{T.allClips(p).length} klip · {p.tracks.length} track · {p.media.length} media</div>
        <div className="dim small" style={{ marginTop: 10 }}>Pilih klip di timeline untuk mengedit properti, efek, dan animasinya.</div></div></div>)
  if (!c) return (
    <div className="pbody"><b>{s.selection.length} klip dipilih</b>
      <div className="col" style={{ marginTop: 10 }}>
        <button className="btn" onClick={() => actions.commit(q => T.groupClips(q, s.selection))}><Icon n="group" />Kelompokkan</button><button className="btn" onClick={() => actions.commit(q => T.ungroup(q, s.selection))}>Pisahkan kelompok</button>
        <button className="btn" onClick={() => actions.duplicateSelected()}><Icon n="duplicate" />Duplikat</button><button className="btn danger" onClick={() => actions.deleteSelected()}><Icon n="trash" />Hapus</button>
        <NumField label="Opacity" value={1} min={0} max={1} step={0.05} onLive={v => actions.updateSelected(x => ({ ...x, opacity: v }), true)} /></div></div>)

  const visual = c.kind !== 'audio'; const media = !!c.src && (c.kind === 'video' || c.kind === 'audio'); const isText = c.kind === 'text' || !!c.text
  const set = (f: (x: Clip) => Clip) => actions.updateClip(c.id, f)
  return (
    <div className="pbody">
      <div className="row" style={{ marginBottom: 6 }}><b className="grow" style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{c.name || c.kind}</b><span className="chip" style={{ cursor: 'default' }}>{c.kind}</span></div>
      {visual && c.kind !== 'adjustment' && <>
        <h3>Transform</h3>
        <PF id={c.id} prop="x" label="Posisi X" min={-p.width} max={p.width} step={1} /><PF id={c.id} prop="y" label="Posisi Y" min={-p.height} max={p.height} step={1} />
        <div className="row"><div className="grow"><PF id={c.id} prop="scaleX" label="Skala X" min={0} max={5} step={0.01} /><PF id={c.id} prop="scaleY" label="Skala Y" min={0} max={5} step={0.01} /></div>
          <button className={'btn icon-only sm' + (link ? ' on' : '')} title="Skala proporsional" onClick={() => setLink(!link)}><Icon n="link" size={14} /></button></div>
        {link && <button className="btn sm" onClick={() => { const v = currentValue(c.id, 'scaleX'); setProp(c.id, 'scaleY', v); actions.endLive() }}>Samakan Y dengan X</button>}
        <PF id={c.id} prop="rotation" label="Rotasi" min={-360} max={360} step={0.5} unit="°" /><PF id={c.id} prop="opacity" label="Opacity" min={0} max={1} step={0.01} />
        <PF id={c.id} prop="anchorX" label="Anchor X" min={-p.width / 2} max={p.width / 2} step={1} /><PF id={c.id} prop="anchorY" label="Anchor Y" min={-p.height / 2} max={p.height / 2} step={1} />
        <PF id={c.id} prop="blur" label="Blur" min={0} max={60} step={0.5} />
      </>}
      {visual && c.kind === 'adjustment' && <PF id={c.id} prop="opacity" label="Opacity" min={0} max={1} step={0.01} />}
      {visual && <Section title="Blending & Warna">
        {c.kind !== 'adjustment' && <label className="row" style={{ marginBottom: 6 }}><span className="dim" style={{ width: 72 }}>Mode</span><select className="grow" value={c.blend} onChange={e => set(x => ({ ...x, blend: e.target.value as BlendMode }))}>{BLENDS.map(b => <option key={b}>{b}</option>)}</select></label>}
        <CF c={c} k="brightness" label="Brightness" min={-1} max={1} step={0.02} /><CF c={c} k="contrast" label="Contrast" min={-1} max={1} step={0.02} /><CF c={c} k="saturation" label="Saturation" min={-1} max={1} step={0.02} /><CF c={c} k="hue" label="Hue" min={-180} max={180} step={1} />
        <button className="btn sm" onClick={() => set(x => ({ ...x, brightness: 0, contrast: 0, saturation: 0, hue: 0 }))}>Reset warna</button></Section>}
      {media && <Section title="Audio & Kecepatan">
        <CF c={c} k="speed" label="Kecepatan" min={0.25} max={4} step={0.05} />
        <PF id={c.id} prop="volume" label="Volume" min={0} max={2} step={0.01} />
        <CF c={c} k="fadeInMs" label="Fade in (ms)" min={0} max={5000} step={50} /><CF c={c} k="fadeOutMs" label="Fade out (ms)" min={0} max={5000} step={50} />
        <div className="row"><Check label="Bisukan klip" value={c.muted} onChange={v => set(x => ({ ...x, muted: v }))} /><span className="grow" />
          <button className="btn sm" onClick={() => void detectBeats()}><Icon n="music" size={14} />Deteksi beat</button></div>
        {c.beats.length > 0 && <div className="small dim" style={{ marginTop: 4 }}>{c.beats.length} beat ditandai · <button className="btn sm ghost" onClick={() => set(x => ({ ...x, beats: [] }))}>hapus</button></div>}
        {c.speed !== 1 && <div className="small dim">Catatan: pratinjau suara dibatasi pitch browser; export memakai tempo FFmpeg.</div>}
      </Section>}
      {isText && <Section title="Teks">
        <textarea rows={3} style={{ width: '100%', resize: 'vertical' }} value={c.text} onChange={e => actions.updateClip(c.id, x => ({ ...x, text: e.target.value }), true)} onBlur={() => actions.endLive()} />
        <label className="row" style={{ margin: '6px 0' }}><span className="dim" style={{ width: 72 }}>Font</span><select className="grow" value={c.font} onChange={e => set(x => ({ ...x, font: e.target.value }))}>{[...BASE_FONTS, ...fonts].map(f => <option key={f} style={{ fontFamily: f }}>{f}</option>)}</select></label>
        <CF c={c} k="fontSize" label="Ukuran" min={8} max={400} step={1} />
        <div className="row" style={{ margin: '6px 0' }}><input type="color" value={c.color} onChange={e => actions.updateClip(c.id, x => ({ ...x, color: e.target.value }), true)} onBlur={() => actions.endLive()} />
          <button className={'btn sm icon-only' + (c.bold ? ' on' : '')} onClick={() => set(x => ({ ...x, bold: !x.bold }))}><b>B</b></button>
          <button className={'btn sm icon-only' + (c.italic ? ' on' : '')} onClick={() => set(x => ({ ...x, italic: !x.italic }))}><i>I</i></button>
          <button className={'btn sm icon-only' + (c.underline ? ' on' : '')} onClick={() => set(x => ({ ...x, underline: !x.underline }))}><u>U</u></button>
          <Pills value={c.align} onChange={v => set(x => ({ ...x, align: v }))} options={[{ v: 'left', label: '⟸' }, { v: 'center', label: '⟺' }, { v: 'right', label: '⟹' }]} /></div>
        <CF c={c} k="letterSpacing" label="Spasi huruf" min={-10} max={60} step={0.5} />
        <CF c={c} k="strokeWidth" label="Stroke" min={0} max={40} step={0.5} />
        <div className="row"><span className="dim">Warna stroke</span><input type="color" value={c.strokeColor} onChange={e => actions.updateClip(c.id, x => ({ ...x, strokeColor: e.target.value }), true)} onBlur={() => actions.endLive()} />
          <span className="dim">Latar</span><input type="color" value={c.bgColor.startsWith('#') ? c.bgColor : '#000000'} onChange={e => actions.updateClip(c.id, x => ({ ...x, bgColor: e.target.value }), true)} onBlur={() => actions.endLive()} /><button className="btn sm ghost" onClick={() => set(x => ({ ...x, bgColor: '' }))}>×</button></div>
        <div className="row" style={{ margin: '6px 0' }}><Check label="Shadow" value={c.shadow} onChange={v => set(x => ({ ...x, shadow: v }))} /><Check label="Glow" value={c.glow} onChange={v => set(x => ({ ...x, glow: v }))} /></div>
        <label className="row"><span className="dim" style={{ width: 72 }}>Animasi</span><select className="grow" value={c.textAnim} onChange={e => set(x => ({ ...x, textAnim: e.target.value as Clip['textAnim'] }))}><option value="none">Tanpa</option><option value="fade">Fade</option><option value="slideUp">Slide up</option><option value="typewriter">Typewriter (subtitle)</option><option value="pop">Pop</option></select></label>
      </Section>}
      {c.shape !== '' && c.kind !== 'text' && <Section title="Shape"><label className="row"><span className="dim">Warna isi</span><input type="color" value={c.fill} onChange={e => actions.updateClip(c.id, x => ({ ...x, fill: e.target.value }), true)} onBlur={() => actions.endLive()} /></label></Section>}
      {visual && <Section title="Efek" right={<span className="dim small">{c.effects.length}</span>}>
        {c.effects.length === 0 && <div className="dim small">Belum ada efek. Pilih dari panel Efek.</div>}
        {c.effects.map(f => { const d = fxDef(f.type); if (!d) return null; return (
          <div key={f.id} className="glass" style={{ padding: 8, marginBottom: 8 }}>
            <div className="row"><input type="checkbox" checked={f.enabled} onChange={e => set(x => ({ ...x, effects: x.effects.map(y => (y.id === f.id ? { ...y, enabled: e.target.checked } : y)) }))} /><b className="grow">{d.label}</b>
              <button className="btn sm ghost icon-only" title="Reset" onClick={() => set(x => ({ ...x, effects: x.effects.map(y => (y.id === f.id ? { ...y, params: Object.fromEntries(d.params.map(q => [q.key, q.def])) } : y)) }))}><Icon n="undo" size={13} /></button>
              <button className="btn sm ghost icon-only" title="Hapus" onClick={() => set(x => ({ ...x, effects: x.effects.filter(y => y.id !== f.id) }))}><Icon n="trash" size={13} /></button></div>
            {d.params.map(q => <PF key={q.key} id={c.id} prop={`fx:${f.id}:${q.key}`} label={q.label.length > 10 ? q.label.slice(0, 9) + '…' : q.label} min={q.min} max={q.max} step={q.step} />)}</div>) })}</Section>}
      {visual && c.kind !== 'adjustment' && <Section title="Transisi (masuk)">
        <label className="row"><span className="dim" style={{ width: 72 }}>Jenis</span><select className="grow" value={c.transitionIn?.type ?? ''} onChange={e => e.target.value ? setTransition(e.target.value, [c.id]) : set(x => ({ ...x, transitionIn: null }))}><option value="">Tanpa</option>{TRANSITIONS.map(t => <option key={t.type} value={t.type}>{t.label}{PREMIUM_TR.has(t.type) ? ' (PRO)' : ''}</option>)}</select></label>
        {c.transitionIn && <>
          <NumField label="Durasi (ms)" value={c.transitionIn.durMs} min={100} max={4000} step={50} onLive={v => actions.updateClip(c.id, x => ({ ...x, transitionIn: { ...x.transitionIn!, durMs: v } }), true)} />
          <NumField label="Intensitas" value={c.transitionIn.intensity} min={0} max={2} step={0.05} onLive={v => actions.updateClip(c.id, x => ({ ...x, transitionIn: { ...x.transitionIn!, intensity: v } }), true)} />
          <label className="row"><span className="dim" style={{ width: 72 }}>Arah</span><select className="grow" value={c.transitionIn.direction} onChange={e => set(x => ({ ...x, transitionIn: { ...x.transitionIn!, direction: e.target.value as any } }))}><option value="left">Kiri</option><option value="right">Kanan</option><option value="up">Atas</option><option value="down">Bawah</option></select></label></>}
      </Section>}
    </div>
  )
}
void allowed; void tr
