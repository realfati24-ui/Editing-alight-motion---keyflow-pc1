import { useEffect, useMemo, useState, type DragEvent } from 'react'
import { Icon } from '../icons'
import { actions, useAll } from '../store'
import { api } from '../api'
import { tr } from '../i18n'
import { fmtBytes, fmtDur, Pills } from './ui'
import { importViaDialog, importMedia } from '../media'
import { FX_DEFS, newFx, FX_PRESETS } from '../../engine/effects'
import { TRANSITIONS } from '../../engine/compositor'
import { allowed, PREMIUM_FX, PREMIUM_TR } from '../premium'
import { MediaRef, newClip, Clip } from '../../shared/model'
import * as T from '../../engine/timeline'
import { sharedAssets } from '../assets'
import { detectBeats } from '../beatOps'

const TABS = [['media', 'video', 'Media'], ['audio', 'music', 'Audio'], ['efek', 'effects', 'Efek'], ['transisi', 'transition', 'Transisi'], ['teks', 'text', 'Teks'], ['shapes', 'shapes', 'Shapes'], ['stiker', 'sticker', 'Stiker'], ['asset', 'asset', 'Asset']] as const

export function LeftPanel() {
  const [tab, setTab] = useState<string>('media')
  useEffect(() => { const h = (e: Event) => setTab((e as CustomEvent).detail); window.addEventListener('jayden:tab', h); return () => window.removeEventListener('jayden:tab', h) }, [])
  return (
    <div className="panel glass" style={{ height: '100%' }}>
      <div className="phead" style={{ gap: 2 }}>{TABS.map(([id, ic, label]) => <button key={id} className={'tab' + (tab === id ? ' on' : '')} style={{ padding: '5px 8px' }} title={label} onClick={() => setTab(id)}><Icon n={ic} size={16} /></button>)}<span className="grow" /><b className="small">{tr(TABS.find(t => t[0] === tab)![2])}</b></div>
      <div className="pbody" style={{ padding: 8 }}>
        {tab === 'media' && <MediaTab kind="all" />}{tab === 'audio' && <MediaTab kind="audio" />}
        {tab === 'efek' && <EffectsTab />}{tab === 'transisi' && <TransitionsTab />}{tab === 'teks' && <TextTab />}
        {tab === 'shapes' && <ShapesTab sticker={false} />}{tab === 'stiker' && <ShapesTab sticker />}{tab === 'asset' && <AssetTab />}
      </div>
    </div>
  )
}

function MediaTab({ kind }: { kind: 'all' | 'audio' }) {
  const s = useAll(); const p = s.project!; const [q, setQ] = useState(''); const [filter, setFilter] = useState(kind === 'audio' ? 'audio' : 'all'); const [sort, setSort] = useState('added'); const [grid, setGrid] = useState(true)
  const [prev, setPrev] = useState<MediaRef | null>(null)
  const items = useMemo(() => p.media.filter(m => (filter === 'all' || (filter === 'fav' ? m.favorite : m.kind === filter)) && m.name.toLowerCase().includes(q.toLowerCase()))
    .sort((a, b) => sort === 'name' ? a.name.localeCompare(b.name) : sort === 'dur' ? b.durationMs - a.durationMs : b.addedAt - a.addedAt), [p.media, q, filter, sort])
  const drop = (e: DragEvent) => {
    e.preventDefault(); const paths = [...e.dataTransfer.files].map(f => api().pathForFile(f)).filter(Boolean); if (paths.length) void importMedia(paths)
  }
  return (
    <div onDragOver={e => e.preventDefault()} onDrop={drop} style={{ height: '100%', display: 'flex', flexDirection: 'column', minHeight: 0 }}>
      <div className="row" style={{ marginBottom: 8 }}>
        <button className="btn grow" onClick={() => void importViaDialog(kind === 'audio' ? 'audio' : 'any')}><Icon n="import" />{tr('Impor Media')}</button>
      </div>
      <div className="row" style={{ marginBottom: 6 }}><Icon n="search" size={15} /><input className="grow" placeholder="Cari media…" value={q} onChange={e => setQ(e.target.value)} />
        <button className={'btn icon-only sm' + (grid ? ' on' : '')} onClick={() => setGrid(true)}><Icon n="grid" size={14} /></button><button className={'btn icon-only sm' + (!grid ? ' on' : '')} onClick={() => setGrid(false)}><Icon n="list" size={14} /></button></div>
      <div className="row" style={{ marginBottom: 8, flexWrap: 'wrap', gap: 4 }}>
        {kind === 'all' && <Pills value={filter} onChange={setFilter} options={[{ v: 'all', label: 'Semua' }, { v: 'video', label: 'Video' }, { v: 'image', label: 'Gambar' }, { v: 'audio', label: 'Audio' }, { v: 'fav', label: '★' }]} />}
        <select value={sort} onChange={e => setSort(e.target.value)} style={{ marginLeft: 'auto', padding: '2px 4px' }}><option value="added">Terbaru</option><option value="name">Nama</option><option value="dur">Durasi</option></select></div>
      <div style={{ flex: 1, minHeight: 0, overflow: 'auto' }}>
      {items.length === 0 ? <div className="dim small center" style={{ padding: 24, textAlign: 'center' }}>{p.media.length === 0 ? 'Belum ada media. Impor atau seret file ke sini.' : 'Tidak ada media yang cocok.'}</div> :
        <div className={grid ? 'media-grid' : 'col'} style={grid ? undefined : { gap: 5 }}>{items.map(m => (
          <div key={m.id} className="mitem" draggable onDragStart={e => { e.dataTransfer.setData('application/jayden-media', m.id); e.dataTransfer.effectAllowed = 'copy' }}
            onClick={() => setPrev(m)} onDoubleClick={() => actions.placeMedia(m, s.playhead)} title="Klik: pratinjau · Dobel-klik / seret: tambahkan ke timeline"
            style={grid ? undefined : { display: 'flex', alignItems: 'center', gap: 8 }}>
            <div className="t" style={grid ? undefined : { width: 64, aspectRatio: '16/10', flex: 'none' }}>{m.thumb ? <img src={m.thumb} /> : <Icon n={m.kind === 'audio' ? 'music' : 'video'} size={26} style={{ color: '#3d6bc8' }} />}
              {m.kind !== 'image' && <span className="dur">{fmtDur(m.durationMs)}</span>}</div>
            <button className={'fav' + (m.favorite ? ' on' : '')} onClick={e => { e.stopPropagation(); actions.toggleFavorite(m.id) }}><Icon n="star" size={13} style={{ fill: m.favorite ? 'currentColor' : 'none' }} /></button>
            <div className="n grow">{m.name}{m.proxy && <span className="dim small"> · proxy</span>}</div></div>))}</div>}
      </div>
      {prev && <div style={{ flex: 'none', marginTop: 8, maxHeight: '55%', overflow: 'auto' }}><MediaPreview m={prev} onClose={() => setPrev(null)} /></div>}
    </div>
  )
}

function MediaPreview({ m, onClose }: { m: MediaRef; onClose: () => void }) {
  const url = api().pathToUrl(m.proxy ?? m.path)
  return (
    <div className="glass" style={{ padding: 8, marginBottom: 10 }}>
      <div className="row" style={{ marginBottom: 6 }}><b className="grow" style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{m.name}</b>
        <button className="btn sm" onClick={() => actions.placeMedia(m, useAllPlayhead())}><Icon n="plus" size={14} />Timeline</button>
        <button className="btn sm danger icon-only" onClick={() => { actions.removeMedia(m.id); onClose() }}><Icon n="trash" size={14} /></button><button className="btn sm ghost icon-only" onClick={onClose}><Icon n="close" size={14} /></button></div>
      {m.kind === 'video' && <video src={url} controls crossOrigin="anonymous" style={{ width: '100%', borderRadius: 6, background: '#000' }} />}
      {m.kind === 'audio' && <audio src={url} controls style={{ width: '100%' }} />}
      {m.kind === 'image' && <img src={url} style={{ width: '100%', borderRadius: 6 }} />}
      <div className="dim small" style={{ marginTop: 6 }}>{m.kind.toUpperCase()} · {m.codec || '—'}{m.width ? ` · ${m.width}×${m.height}` : ''}{m.fps ? ` · ${m.fps} fps` : ''} · {fmtDur(m.durationMs)} · {fmtBytes(m.sizeBytes)}{m.hasAudio && m.kind === 'video' ? ' · ada audio' : ''}</div>
      <div className="dim small" style={{ wordBreak: 'break-all' }}>{m.path}</div>
    </div>
  )
}
import { getState } from '../store'
const useAllPlayhead = () => getState().playhead

/** Terapkan efek ke klip terpilih, atau buat adjustment layer bila tidak ada pilihan. */
export function addEffect(type: string, preset?: Record<string, number>) {
  if (!allowed('fx', type)) return
  const s = getState(); const fx = newFx(type); if (preset) fx.params = { ...fx.params, ...preset }
  const targets = s.selection.filter(id => { const c = T.findClip(s.project!, id); return c && c.kind !== 'audio' })
  if (targets.length) { actions.updateSelected(c => (c.kind === 'audio' ? c : { ...c, effects: [...c.effects, { ...fx, id: fx.id + c.id.slice(-3) }] })); actions.toast('Efek ditambahkan ke klip terpilih', 'ok') }
  else { actions.addClipToTrack(newClip('adjustment', { name: 'Adjustment', startMs: s.playhead, outMs: 5000, effects: [fx] }), 'adjustment'); actions.toast('Dibuat adjustment layer dengan efek', 'ok') }
}

function EffectsTab() {
  const s = useAll(); const [cat, setCat] = useState('Semua'); const [q, setQ] = useState('')
  const [favs, setFavs] = useState<string[]>(() => JSON.parse(localStorage.getItem('jayden.favfx') ?? '[]'))
  const togg = (t: string) => { const n = favs.includes(t) ? favs.filter(x => x !== t) : [...favs, t]; setFavs(n); localStorage.setItem('jayden.favfx', JSON.stringify(n)) }
  const list = FX_DEFS.filter(d => (cat === 'Semua' || (cat === 'Favorit' ? favs.includes(d.type) : d.category === cat)) && d.label.toLowerCase().includes(q.toLowerCase()))
  return (
    <div className="col" style={{ gap: 8 }}>
      <input placeholder="Cari efek…" value={q} onChange={e => setQ(e.target.value)} />
      <Pills value={cat} onChange={setCat} options={['Semua', 'Favorit', 'Blur', 'Lighting', 'Distortion', 'Stylize', 'Color'].map(c => ({ v: c, label: c }))} />
      <h3>Preset</h3>
      <div className="row" style={{ flexWrap: 'wrap' }}>{Object.entries(FX_PRESETS).map(([k, pr]) => <button key={k} className="chip" onClick={() => { for (const f of pr.fx) addEffect(f.type, f.params) }}>{pr.label}</button>)}</div>
      <h3>Efek</h3>
      {list.map(d => (
        <div key={d.type} className="fxitem" draggable onDragStart={e => { e.dataTransfer.setData('application/jayden-fx', d.type); e.dataTransfer.effectAllowed = 'copy' }} onClick={() => addEffect(d.type)} role="button">
          <Icon n={d.category === 'Blur' ? 'blur' : d.category === 'Lighting' ? 'bolt' : d.category === 'Color' ? 'adjust' : 'effects'} size={16} />
          <span className="grow">{d.label}<div className="dim small">{d.category}</div></span>{PREMIUM_FX.has(d.type) && !s.settings?.pro && <span className="badge">PRO</span>}
          <span className="kfbtn" onClick={e => { e.stopPropagation(); togg(d.type) }}><Icon n="star" size={14} style={{ fill: favs.includes(d.type) ? 'var(--gold)' : 'none', color: favs.includes(d.type) ? 'var(--gold)' : undefined }} /></span></div>))}
      <div className="dim small">Klik untuk menerapkan ke klip terpilih (atau adjustment layer), atau seret ke klip di timeline.</div>
    </div>
  )
}

export function setTransition(type: string, ids?: string[]) {
  if (!allowed('tr', type)) return
  const s = getState(); const targets = ids ?? s.selection
  if (!targets.length) { actions.toast('Pilih klip dulu (atau seret transisi ke klip)', 'info'); return }
  for (const id of targets) actions.updateClip(id, c => ({ ...c, transitionIn: { type, durMs: 800, intensity: 1, direction: 'left' } }))
}
function TransitionsTab() {
  const s = useAll()
  return (
    <div className="col" style={{ gap: 6 }}>{TRANSITIONS.map(t => (
      <div key={t.type} className="fxitem" draggable onDragStart={e => { e.dataTransfer.setData('application/jayden-tr', t.type); e.dataTransfer.effectAllowed = 'copy' }} onClick={() => setTransition(t.type)}>
        <Icon n="transition" size={16} /><span className="grow">{t.label}</span>{PREMIUM_TR.has(t.type) && !s.settings?.pro && <span className="badge">PRO</span>}</div>))}
      <div className="dim small">Transisi dipasang di awal klip terpilih. Atur durasi/intensitas/arah di Properti → Transisi. Untuk crossfade antar klip, letakkan klip berikutnya di track atas yang tumpang tindih sebagian.</div></div>
  )
}

const TEXT_PRESETS: { label: string; p: Partial<Clip> }[] = [
  { label: 'Judul', p: { text: 'Judul Anda', fontSize: 120, textAnim: 'pop', shadow: true } },
  { label: 'Subjudul', p: { text: 'Subjudul', fontSize: 64, bold: false, textAnim: 'fade' } },
  { label: 'Neon', p: { text: 'NEON', fontSize: 140, color: '#4debff', glow: true, strokeWidth: 0 } },
  { label: 'Subtitle', p: { text: 'Teks subtitle di sini', fontSize: 54, y: 400, bgColor: 'rgba(0,0,0,0.55)', bold: false, textAnim: 'typewriter' } },
  { label: 'Outline', p: { text: 'OUTLINE', fontSize: 130, color: '#ffffff', strokeColor: '#168CFF', strokeWidth: 10 } }
]
function TextTab() {
  const s = useAll()
  return (
    <div className="col" style={{ gap: 6 }}>{TEXT_PRESETS.map(t => (
      <button key={t.label} className="fxitem" onClick={() => actions.addClipToTrack(newClip('text', { ...t.p, startMs: s.playhead, outMs: 3000, name: t.label }), 'text')}><Icon n="text" size={16} /><span className="grow">{t.label}</span><Icon n="plus" size={14} /></button>))}
      <div className="dim small">Teks ditambahkan di playhead. Edit isi, font, warna, stroke, glow, dan animasi di panel Properti. Impor font di tab Asset.</div></div>
  )
}

const SHAPES = ['rect', 'ellipse', 'triangle', 'star', 'line'] as const
const STICKERS: { label: string; shape: Clip['shape']; fill: string; scale: number }[] = [
  { label: 'Lencana biru', shape: 'ellipse', fill: '#168CFF', scale: 0.6 }, { label: 'Bintang emas', shape: 'star', fill: '#ffc44d', scale: 0.8 },
  { label: 'Segitiga cyan', shape: 'triangle', fill: '#4debff', scale: 0.7 }, { label: 'Kotak merah', shape: 'rect', fill: '#ff3355', scale: 0.5 }
]
function ShapesTab({ sticker }: { sticker: boolean }) {
  const s = useAll()
  const add = (shape: Clip['shape'], fill = '#168CFF', sc = 1, name: string = shape) => actions.addClipToTrack(newClip(sticker ? 'sticker' : 'overlay', { shape, fill, scaleX: sc, scaleY: sc, startMs: s.playhead, outMs: 3000, name }), sticker ? 'sticker' : 'overlay')
  return (
    <div className="media-grid">{sticker ? STICKERS.map(x => <button key={x.label} className="fxitem" style={{ flexDirection: 'column' }} onClick={() => add(x.shape, x.fill, x.scale, x.label)}><Icon n="shapes" size={26} style={{ color: x.fill }} /><span className="small">{x.label}</span></button>)
      : SHAPES.map(x => <button key={x} className="fxitem" style={{ flexDirection: 'column' }} onClick={() => add(x)}><Icon n="shapes" size={26} /><span className="small">{x}</span></button>)}</div>
  )
}

function AssetTab() {
  const s = useAll()
  return (
    <div className="col"><button className="btn" onClick={async () => { const f = await api().importFont(); if (f) { await actions.updateSettings({ fonts: [...new Set([...(s.settings?.fonts ?? []), f])] }); window.dispatchEvent(new Event('jayden:fonts')); actions.toast('Font diimpor — tersedia di editor teks', 'ok') } }}><Icon n="text" />Impor font</button>
      <button className="btn" onClick={() => void importViaDialog('any')}><Icon n="import" />Impor aset media</button>
      <button className="btn" onClick={() => void detectBeats()} disabled={!s.selection.length}><Icon n="music" />Deteksi beat klip terpilih</button>
      <div className="dim small">{(s.settings?.fonts ?? []).length} font kustom terpasang.</div></div>
  )
}
void sharedAssets
