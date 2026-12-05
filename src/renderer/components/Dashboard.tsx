import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { Icon, Crown, Logo } from '../icons'
import { actions, useAll, Screen } from '../store'
import { tr } from '../i18n'
import { api } from '../api'
import { fmtBytes, fmtDur, Pills, Check } from './ui'
import { FX_DEFS, newFx, FX_PRESETS } from '../../engine/effects'
import { Compositor } from '../../engine/compositor'
import { newClip, newProject, newTrack } from '../../shared/model'
import { TEMPLATES, TEMPLATE_CATEGORIES } from '../templates'
import { PREMIUM_FX, PREMIUM_TEMPLATES, allowed } from '../premium'
import { applyTemplate, applyPreset } from '../applyTemplate'
import { importViaDialog } from '../media'
import { ShortcutsEditor } from './Dialogs'
import { addTrack } from '../../engine/timeline'
import type { AppSettings } from '../../shared/types'
import { Project } from '../../shared/model'

const NAV: { id: Screen; icon: string; label: string }[] = [
  { id: 'home', icon: 'home', label: 'Beranda' }, { id: 'projects', icon: 'folder', label: 'Proyek' }, { id: 'templates', icon: 'template', label: 'Template' },
  { id: 'assets', icon: 'asset', label: 'Asset' }, { id: 'effects', icon: 'effects', label: 'Efek' }, { id: 'presets', icon: 'sticker', label: 'Presets' }, { id: 'downloads', icon: 'download', label: 'Unduhan' }
]

export function Sidebar() {
  const s = useAll()
  return (
    <div className="sidebar">
      <div className="row" style={{ padding: '4px 6px 14px' }}><Logo size={34} /><div><b style={{ fontSize: 16 }}>Jayden <span style={{ color: 'var(--blue2)' }}>Edit</span></b><div className="dim small">Edit Without Limits</div></div></div>
      {NAV.map(n => <button key={n.id} className={'nav' + (s.screen === n.id ? ' on' : '')} onClick={() => actions.go(n.id)}><Icon n={n.icon} />{tr(n.label)}</button>)}
      <div className="grow" />
      <button className={'nav' + (s.screen === 'premium' ? ' on' : '')} onClick={() => actions.go('premium')}><Crown size={20} />{tr('Premium')}{!s.settings?.pro && <span className="badge" style={{ marginLeft: 'auto' }}>PRO</span>}</button>
      <button className={'nav' + (s.screen === 'settings' ? ' on' : '')} onClick={() => actions.go('settings')}><Icon n="settings" />{tr('Pengaturan')}</button>
    </div>
  )
}

function ProjectCard({ id, list }: { id: string; list?: boolean }) {
  const s = useAll(); const m = s.projects.find(p => p.id === id)!
  const [ren, setRen] = useState(false); const [name, setName] = useState(m.name)
  const done = () => { setRen(false); if (name.trim() && name !== m.name) void actions.renameProject(name.trim(), id) }
  return (
    <div className="glass pcard" style={list ? { display: 'flex', alignItems: 'center', gap: 12, padding: 8 } : undefined} onDoubleClick={() => void actions.openProject(id)} onClick={() => !ren && void actions.openProject(id)}>
      <div className="pthumb" style={list ? { width: 120, aspectRatio: '16/9', flex: 'none', borderRadius: 8, overflow: 'hidden' } : undefined}>{m.thumb ? <img src={m.thumb} /> : <Icon n="video" size={34} />}</div>
      <div style={{ padding: list ? 0 : 10 }} className="grow" onClick={e => ren && e.stopPropagation()}>
        {ren ? <input autoFocus value={name} onChange={e => setName(e.target.value)} onBlur={done} onKeyDown={e => e.key === 'Enter' && done()} /> : <b>{m.name}</b>}
        <div className="dim small">{m.width}×{m.height} · {m.fps} fps · {fmtDur(m.durationMs)}</div>
        <div className="dim small">Diubah {new Date(m.updatedAt).toLocaleString()}</div>
      </div>
      <div className="row" style={list ? {} : { position: 'absolute', top: 6, right: 6 }} onClick={e => e.stopPropagation()}>
        <button className="btn sm icon-only" title="Ganti nama" onClick={() => setRen(true)}><Icon n="pencil" size={14} /></button>
        <button className="btn sm icon-only" title="Duplikat" onClick={() => void actions.duplicateProject(id)}><Icon n="duplicate" size={14} /></button>
        <button className="btn sm icon-only danger" title="Hapus" onClick={() => confirm(`Hapus proyek "${m.name}"? Tindakan ini tidak bisa dibatalkan.`) && void actions.deleteProject(id)}><Icon n="trash" size={14} /></button>
      </div>
    </div>
  )
}

function Home() {
  const s = useAll()
  return (
    <div className="page">
      <h1>Selamat datang di Jayden Edit</h1><p className="dim" style={{ margin: '4px 0 22px' }}>Edit tanpa batas — motion graphics, keyframe, dan efek dalam satu aplikasi.</p>
      <div className="row" style={{ gap: 22, marginBottom: 28, flexWrap: 'wrap' }}>
        <button className="create3d" onClick={() => actions.openDialog('newProject')}><Icon n="plus" size={22} />{tr('Buat Proyek Baru')}</button>
        <button className="btn" onClick={() => actions.go('projects')}><Icon n="folder" />{tr('Buka Proyek')}</button>
        <button className="btn" onClick={() => void actions.importProjectFile()}><Icon n="import" />Impor File Proyek</button>
        <button className="btn" onClick={() => { actions.openDialog('newProject') }}><Icon n="video" />{tr('Impor Media')}</button>
      </div>
      <h2 style={{ marginBottom: 12 }}>{tr('Proyek Terbaru')}</h2>
      {s.projects.length === 0 ? <div className="glass" style={{ padding: 30, textAlign: 'center' }} ><Icon n="video" size={40} /><p className="dim" style={{ marginTop: 8 }}>Belum ada proyek. Klik "Buat Proyek Baru" untuk memulai.</p></div>
        : <div className="cards">{s.projects.slice(0, 8).map(p => <ProjectCard key={p.id} id={p.id} />)}</div>}
    </div>
  )
}

function Projects() {
  const s = useAll(); const [q, setQ] = useState(''); const [sort, setSort] = useState('date'); const [list, setList] = useState(false)
  const items = useMemo(() => s.projects.filter(p => p.name.toLowerCase().includes(q.toLowerCase())).sort((a, b) => sort === 'name' ? a.name.localeCompare(b.name) : sort === 'dur' ? b.durationMs - a.durationMs : b.updatedAt - a.updatedAt), [s.projects, q, sort])
  return (
    <div className="page">
      <div className="row" style={{ marginBottom: 18, flexWrap: 'wrap' }}><h1 className="grow">{tr('Proyek')}</h1>
        <div className="row"><Icon n="search" /><input placeholder={tr('Cari proyek...')} value={q} onChange={e => setQ(e.target.value)} style={{ width: 220 }} /></div>
        <select value={sort} onChange={e => setSort(e.target.value)}><option value="date">Terbaru</option><option value="name">Nama</option><option value="dur">Durasi</option></select>
        <button className={'btn icon-only' + (!list ? ' on' : '')} onClick={() => setList(false)}><Icon n="grid" /></button><button className={'btn icon-only' + (list ? ' on' : '')} onClick={() => setList(true)}><Icon n="list" /></button>
        <button className="btn" onClick={() => void actions.importProjectFile()}><Icon n="import" />Impor</button>
        <button className="btn primary" onClick={() => actions.openDialog('newProject')}><Icon n="plus" />Baru</button></div>
      {items.length === 0 ? <p className="dim">{q ? 'Tidak ada proyek yang cocok.' : 'Belum ada proyek.'}</p>
        : <div className={list ? 'col' : 'cards'}>{items.map(p => <ProjectCard key={p.id} id={p.id} list={list} />)}</div>}
    </div>
  )
}

function Templates() {
  const s = useAll(); const [cat, setCat] = useState('Semua')
  const use = async (id: string) => {
    const t = TEMPLATES.find(x => x.id === id)!; if (!allowed('tpl', id)) return
    if (!s.project) { actions.newProject(newProject('Dari template ' + t.name)) }
    await applyTemplate(t); actions.go('editor'); actions.toast(`Template "${t.name}" diterapkan`, 'ok')
  }
  return (
    <div className="page"><h1 style={{ marginBottom: 12 }}>{tr('Template')}</h1>
      <Pills value={cat} onChange={setCat} options={[{ v: 'Semua', label: 'Semua' }, ...TEMPLATE_CATEGORIES.map(c => ({ v: c, label: c }))]} />
      <div className="cards" style={{ marginTop: 16 }}>{TEMPLATES.filter(t => cat === 'Semua' || t.category === cat).map(t => (
        <div key={t.id} className="glass pcard" onClick={() => void use(t.id)}>
          <div className="pthumb"><Icon n="template" size={36} />{PREMIUM_TEMPLATES.has(t.id) && !s.settings?.pro && <span className="badge" style={{ position: 'absolute', top: 8, right: 8 }}>PRO</span>}</div>
          <div style={{ padding: 10 }}><b>{t.name}</b> <span className="chip" style={{ cursor: 'default' }}>{t.category}</span><div className="dim small" style={{ marginTop: 4 }}>{t.desc}</div><div className="dim small">{fmtDur(t.durMs)}</div></div></div>))}</div>
      <p className="dim small" style={{ marginTop: 14 }}>Template menambahkan klip teks/shape/adjustment ber-keyframe ke timeline. Anda bisa mengeditnya bebas, lalu menyimpannya sebagai preset.</p>
    </div>
  )
}

let sampleCanvas: HTMLCanvasElement | null = null
function sample() {
  if (sampleCanvas) return sampleCanvas
  const c = document.createElement('canvas'); c.width = 320; c.height = 180; const g = c.getContext('2d')!
  const gr = g.createLinearGradient(0, 0, 320, 180); gr.addColorStop(0, '#ff3d77'); gr.addColorStop(.5, '#2bd8a0'); gr.addColorStop(1, '#2a6bff'); g.fillStyle = gr; g.fillRect(0, 0, 320, 180)
  g.fillStyle = '#fff'; g.fillRect(120, 50, 80, 80); g.fillStyle = '#000'; g.fillRect(145, 75, 30, 30); g.beginPath(); g.arc(60, 140, 22, 0, 7); g.fill(); return (sampleCanvas = c)
}
function FxThumb({ type }: { type: string }) {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    let p: Project = newProject('x', 320, 180, 30, '#0a1020'); const t = p.tracks.find(t => t.kind === 'video')!.id
    const clip = newClip('image', { src: 's', outMs: 4000, effects: [newFx(type)] }); p = { ...p, tracks: p.tracks.map(x => (x.id === t ? { ...x, clips: [clip] } : x)) }
    const comp = new Compositor(320, 180, 0.5); const img = sample()
    comp.render(p, 400, { visual: () => ({ img, w: 320, h: 180 }) }); ref.current!.getContext('2d')!.drawImage(comp.canvas, 0, 0, 160, 90)
  }, [type])
  return <canvas ref={ref} width={160} height={90} style={{ width: '100%', borderRadius: 8 }} />
}

function Effects() {
  const s = useAll(); const [cat, setCat] = useState('Semua')
  const [favs, setFavs] = useState<string[]>(() => JSON.parse(localStorage.getItem('jayden.favfx') ?? '[]'))
  const togg = (t: string) => { const n = favs.includes(t) ? favs.filter(x => x !== t) : [...favs, t]; setFavs(n); localStorage.setItem('jayden.favfx', JSON.stringify(n)) }
  const cats = ['Semua', 'Favorit', 'Blur', 'Lighting', 'Distortion', 'Stylize', 'Color']
  const list = FX_DEFS.filter(d => cat === 'Semua' || (cat === 'Favorit' ? favs.includes(d.type) : d.category === cat))
  return (
    <div className="page"><h1 style={{ marginBottom: 12 }}>{tr('Efek')}</h1><Pills value={cat} onChange={setCat} options={cats.map(c => ({ v: c, label: c }))} />
      <div className="cards" style={{ marginTop: 16 }}>{list.map(d => (
        <div key={d.type} className="glass" style={{ padding: 10, position: 'relative' }}><FxThumb type={d.type} />
          <div className="row" style={{ marginTop: 6 }}><b className="grow">{d.label}</b>{PREMIUM_FX.has(d.type) && !s.settings?.pro && <span className="badge">PRO</span>}
            <button className="kfbtn" onClick={() => togg(d.type)}><Icon n="star" size={15} style={{ fill: favs.includes(d.type) ? 'var(--gold)' : 'none', color: favs.includes(d.type) ? 'var(--gold)' : undefined }} /></button></div>
          <div className="dim small">{d.category} · {d.params.length} parameter</div></div>))}</div>
      <p className="dim small" style={{ marginTop: 14 }}>Terapkan efek dari panel Efek di editor (klik atau seret ke klip). Semua efek dapat diatur parameter, di-enable/disable, dan di-reset.</p>
    </div>
  )
}

function Presets() {
  const [list, setList] = useState<{ name: string; json: string }[]>([])
  const load = () => api().listPresets().then(setList); useEffect(() => { void load() }, [])
  const imp = async () => { const j = await api().importPresetFile(); if (!j) return; try { const o = JSON.parse(j); if (o.format !== 'jayden-edit-preset') throw new Error('Bukan file preset Jayden'); await api().savePreset(o.name, j); await load() } catch (e: any) { actions.toast(e.message, 'error') } }
  return (
    <div className="page"><div className="row" style={{ marginBottom: 14 }}><h1 className="grow">Presets</h1><button className="btn" onClick={() => void imp()}><Icon n="import" />Impor preset</button></div>
      <h3 style={{ marginBottom: 8 }}>Preset efek bawaan</h3>
      <div className="cards" style={{ marginBottom: 22 }}>{Object.entries(FX_PRESETS).map(([k, p]) => <div key={k} className="glass" style={{ padding: 12 }}><b>{p.label}</b><div className="dim small">{p.fx.map(f => f.type).join(' + ')}</div></div>)}</div>
      <h3 style={{ marginBottom: 8 }}>Preset saya (klip)</h3>
      {list.length === 0 ? <p className="dim">Belum ada. Di editor: pilih klip → menu Project → "Simpan sebagai preset".</p> :
        <div className="cards">{list.map(p => { const o = JSON.parse(p.json); return (
          <div key={p.name} className="glass" style={{ padding: 12 }}><b>{o.name}</b><div className="dim small">{o.items?.length ?? 0} klip</div>
            <div className="row" style={{ marginTop: 8 }}><button className="btn sm primary" onClick={() => { if (!actionsHasProject()) return actions.toast('Buka proyek dulu', 'error'); void applyPreset(o); actions.go('editor') }}>Terapkan</button>
              <button className="btn sm" onClick={() => void api().exportPresetFile(o.name, p.json)}>Ekspor</button>
              <button className="btn sm danger" onClick={async () => { await api().deletePreset(p.name); await load() }}>Hapus</button></div></div>) })}</div>}
    </div>
  )
}
const actionsHasProject = () => !!(window as any).__hasProject?.()

function Downloads() {
  const [list, setList] = useState<any[]>(() => JSON.parse(localStorage.getItem('jayden.exports') ?? '[]'))
  return (
    <div className="page"><div className="row" style={{ marginBottom: 14 }}><h1 className="grow">{tr('Unduhan')}</h1><button className="btn" onClick={() => { localStorage.removeItem('jayden.exports'); setList([]) }}>Bersihkan riwayat</button></div>
      {list.length === 0 ? <p className="dim">Belum ada export. Hasil export akan muncul di sini.</p> : <table className="table"><tbody>{list.map((e, i) => (
        <tr key={i}><td><b>{e.name}</b><div className="small dim" style={{ wordBreak: 'break-all' }}>{e.path}</div></td><td>{e.w}×{e.h}</td><td>{fmtBytes(e.size ?? 0)}</td><td>{new Date(e.at).toLocaleString()}</td>
          <td><button className="btn sm" onClick={() => void api().showInFolder(e.path)}>Buka folder</button></td></tr>))}</tbody></table>}</div>
  )
}

function Assets() {
  const s = useAll()
  return (
    <div className="page"><h1 style={{ marginBottom: 14 }}>{tr('Asset')}</h1>
      <h3 style={{ marginBottom: 8 }}>Font</h3>
      <div className="row" style={{ marginBottom: 10 }}><button className="btn" onClick={async () => { const f = await api().importFont(); if (f) { await actions.updateSettings({ fonts: [...new Set([...(s.settings?.fonts ?? []), f])] }); window.dispatchEvent(new Event('jayden:fonts')); actions.toast('Font diimpor', 'ok') } }}><Icon n="plus" />Impor font (.ttf/.otf/.woff)</button></div>
      {(s.settings?.fonts ?? []).length === 0 ? <p className="dim">Belum ada font kustom. Font diimpor disalin ke folder aman aplikasi dan tersedia di editor teks.</p> :
        <div className="col">{s.settings!.fonts.map(f => <div key={f} className="glass row" style={{ padding: 8 }}><Icon n="text" /><span className="grow">{f.split(/[\\/]/).pop()}</span></div>)}</div>}
      <h3 style={{ margin: '22px 0 8px' }}>Shapes & stiker bawaan</h3>
      <div className="row" style={{ flexWrap: 'wrap' }}>{['rect', 'ellipse', 'triangle', 'star', 'line'].map(x => <span key={x} className="chip" style={{ cursor: 'default' }}>{x}</span>)}</div>
      <p className="dim small" style={{ marginTop: 10 }}>Tambahkan shapes dari panel Shapes di editor. Media proyek (video/audio/gambar) dikelola di panel Media setiap proyek.</p>
    </div>
  )
}

function Premium() {
  const s = useAll()
  const feats = ['Premium Effects (Bloom, Lens Flare, Light Rays, Displacement, Chromatic)', 'Premium Transitions (3D Flip, Smooth Camera, Glitch)', 'Premium Templates (AMV, Velocity, Intro)', 'Advanced Keyframes', 'Advanced Motion Graphics', 'Exclusive Assets', 'Export 4K']
  return (
    <div className="page" style={{ maxWidth: 760 }}>
      <div className="row" style={{ gap: 18 }}><Crown size={72} /><div><h1>Jayden Edit Premium</h1><p className="dim">{s.settings?.pro ? 'Premium aktif (mode lokal).' : 'Buka semua fitur lanjutan.'}</p></div></div>
      <div className="glass" style={{ padding: 18, margin: '20px 0' }}>{feats.map(f => <div key={f} className="row" style={{ margin: '6px 0' }}><Icon n="check" style={{ color: 'var(--green)' }} />{f}</div>)}</div>
      <div className="glass" style={{ padding: 16, borderColor: 'var(--gold)' }}>
        <b>Mode Premium lokal (mock)</b>
        <p className="dim small" style={{ margin: '6px 0 12px' }}>Pada versi awal ini tidak ada pembayaran, akun, atau server. Tombol di bawah hanya menyalakan/mematikan flag Premium di perangkat ini untuk menguji fitur. Pembayaran sungguhan memerlukan backend dan persetujuan Anda, dan belum diimplementasikan.</p>
        <button className={'btn ' + (s.settings?.pro ? '' : 'primary')} onClick={() => void actions.updateSettings({ pro: !s.settings?.pro })}>{s.settings?.pro ? 'Matikan Premium (mock)' : 'Aktifkan Premium (mock lokal)'}</button></div>
    </div>
  )
}

const SET_TABS = ['Umum', 'Tampilan', 'Bahasa', 'Performa', 'Export', 'Autosave', 'Cache', 'Pintasan', 'Notifikasi', 'Tentang']
function SettingsPage() {
  const s = useAll(); const st = s.settings!; const [tab, setTab] = useState('Umum'); const [cache, setCache] = useState<{ bytes: number; dir: string; projectsDir: string } | null>(null)
  useEffect(() => { void api().cacheInfo().then(setCache) }, [tab])
  const up = (p: Partial<AppSettings>) => void actions.updateSettings(p)
  return (
    <div className="page"><h1 style={{ marginBottom: 14 }}>{tr('Pengaturan')}</h1>
      <div className="row" style={{ flexWrap: 'wrap', marginBottom: 18 }}>{SET_TABS.map(t => <button key={t} className={'tab' + (tab === t ? ' on' : '')} onClick={() => setTab(t)}>{tr(t === 'Pintasan' ? 'Pintasan Keyboard' : t)}</button>)}</div>
      <div className="glass" style={{ padding: 20, maxWidth: 760 }}>
        {tab === 'Umum' && <div className="col"><span>Folder proyek: <span className="dim">{cache?.projectsDir}</span></span><button className="btn" style={{ alignSelf: 'flex-start' }} onClick={() => cache && void api().openPath(cache.projectsDir)}>Buka folder proyek</button></div>}
        {tab === 'Tampilan' && <div className="col"><div className="row"><span className="dim">Warna aksen</span><input type="color" value={st.accent} onChange={e => { up({ accent: e.target.value }); document.documentElement.style.setProperty('--blue', e.target.value) }} /></div><p className="dim small">Tema bawaan: hitam, navy, biru elektrik. Warna aksen mengubah elemen utama UI.</p></div>}
        {tab === 'Bahasa' && <div className="col"><Pills value={st.language} onChange={v => up({ language: v })} options={[{ v: 'id', label: 'Bahasa Indonesia' }, { v: 'en', label: 'English' }]} /><p className="dim small">English menerjemahkan label utama (menu, sidebar, tombol inti); teks lain tetap berbahasa Indonesia untuk saat ini.</p></div>}
        {tab === 'Performa' && <div className="col"><label className="row"><span className="dim">Kualitas preview</span><select value={st.previewQuality} onChange={e => up({ previewQuality: e.target.value as any })}><option value="full">Penuh</option><option value="half">Sedang (1/2)</option><option value="quarter">Ringan (1/4)</option></select></label>
          <Check label="Akselerasi hardware (GPU) Chromium" value={st.hardwareAcceleration} onChange={v => up({ hardwareAcceleration: v })} />
          <div className="row small dim">Perubahan GPU berlaku setelah restart. <button className="btn sm" onClick={() => void api().relaunch()}>Restart sekarang</button></div>
          <p className="dim small">Catatan: efek dan compositing memakai Canvas 2D (dipercepat GPU oleh Chromium bila tersedia); tidak ada pipeline WebGL/WebGPU khusus. Bila GPU bermasalah, matikan opsi di atas — aplikasi tetap berjalan di CPU.</p></div>}
        {tab === 'Export' && <div className="col"><p className="dim small">Default saat membuka dialog Export (ubah juga lewat tombol "Simpan preset" di dialog Export).</p><div>Format: <b>{st.exportDefaults.format.toUpperCase()}</b> · Codec: <b>{st.exportDefaults.vcodec}</b> · {st.exportDefaults.bitrateKbps} kbps · {st.exportDefaults.fps} fps</div></div>}
        {tab === 'Autosave' && <label className="row"><span className="dim">Interval autosave (detik)</span><input type="number" min={5} max={600} value={st.autosaveSec} onChange={e => up({ autosaveSec: Math.max(5, +e.target.value || 30) })} /></label>}
        {tab === 'Cache' && <div className="col"><div>Cache (proxy & thumbnail): <b>{fmtBytes(cache?.bytes ?? 0)}</b></div><div className="row"><button className="btn danger" onClick={async () => { await api().clearCache(); setCache(await api().cacheInfo()); actions.toast('Cache dibersihkan', 'ok') }}>Bersihkan cache</button>
          <button className="btn" onClick={() => cache && void api().openPath(cache.dir)}>Buka folder cache</button></div><p className="dim small">Proxy akan dibuat ulang otomatis bila dibutuhkan (impor ulang media non-H.264).</p></div>}
        {tab === 'Pintasan' && <ShortcutsEditor />}
        {tab === 'Notifikasi' && <Check label="Notifikasi desktop saat export selesai" value={st.notifications} onChange={v => up({ notifications: v })} />}
        {tab === 'Tentang' && <div className="col"><div className="row"><Logo size={48} /><div><b>Jayden Edit PC v{api().version}</b><div className="dim small">Electron · React · TypeScript · FFmpeg · Canvas 2D</div></div></div></div>}
      </div>
    </div>
  )
}

export function DashboardView() {
  const s = useAll()
  useEffect(() => { (window as any).__hasProject = () => !!s.project }, [s.project])
  const pages: Record<string, ReactNode> = { home: <Home />, projects: <Projects />, templates: <Templates />, assets: <Assets />, effects: <Effects />, presets: <Presets />, downloads: <Downloads />, premium: <Premium />, settings: <SettingsPage /> }
  const page = pages[s.screen]
  return <div className="shell"><Sidebar />{page}</div>
}
void newTrack; void addTrack
