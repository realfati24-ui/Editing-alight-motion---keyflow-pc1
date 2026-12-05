import { useEffect, useState } from 'react'
import { Modal, Pills, fmtBytes, fmtDur } from './ui'
import { Icon, Crown } from '../icons'
import { actions, useAll } from '../store'
import { ASPECT_PRESETS, RES_PRESETS, Project, newProject, sizeFor } from '../../shared/model'
import { api } from '../api'
import { exportQueue, estimateSizeBytes, ExportJobInfo } from '../exportRunner'
import { totalMs } from '../../engine/timeline'
import type { ExportSettings } from '../../shared/types'
import { ACTIONS, comboOf } from '../shortcuts'
import { parseProject } from '../../engine/serialize'

export function NewProjectDialog() {
  const s = useAll()
  const [name, setName] = useState(`Project ${String(s.projects.length + 1).padStart(3, '0')}`)
  const [aspect, setAspect] = useState('16:9'); const [res, setRes] = useState('1080p'); const [fps, setFps] = useState(30)
  const [bg, setBg] = useState('#000000'); const [cw, setCw] = useState(1920); const [ch, setCh] = useState(1080)
  const [pq, setPq] = useState(s.settings?.previewQuality ?? 'half')
  const custom = aspect === 'Custom'
  const [w, h] = custom ? [cw, ch] : sizeFor(aspect, res)
  const valid = name.trim().length > 0 && w >= 64 && h >= 64 && w <= 7680 && h <= 7680 && w % 2 === 0 && h % 2 === 0
  const create = () => {
    void actions.updateSettings({ previewQuality: pq })
    actions.closeDialog(); actions.newProject(newProject(name.trim(), w, h, fps, bg)); void actions.save()
  }
  return (
    <Modal title="Proyek Baru" onClose={actions.closeDialog}>
      <div className="col" style={{ gap: 14 }}>
        <label className="col" style={{ gap: 4 }}><span className="dim">Nama proyek</span><input value={name} onChange={e => setName(e.target.value)} autoFocus /></label>
        <div className="col" style={{ gap: 6 }}><span className="dim">Rasio</span>
          <Pills value={aspect} onChange={setAspect} options={[...Object.keys(ASPECT_PRESETS), 'Custom'].map(v => ({ v, label: v }))} /></div>
        {!custom && <div className="col" style={{ gap: 6 }}><span className="dim">Resolusi</span>
          <Pills value={res} onChange={setRes} options={Object.keys(RES_PRESETS).map(v => ({ v, label: v }))} /></div>}
        <div className="row"><label className="col grow" style={{ gap: 4 }}><span className="dim">Lebar</span><input type="number" value={w} disabled={!custom} onChange={e => setCw(+e.target.value)} /></label>
          <label className="col grow" style={{ gap: 4 }}><span className="dim">Tinggi</span><input type="number" value={h} disabled={!custom} onChange={e => setCh(+e.target.value)} /></label>
          <label className="col grow" style={{ gap: 4 }}><span className="dim">Frame rate</span>
            <select value={fps} onChange={e => setFps(+e.target.value)}>{[24, 25, 30, 50, 60].map(f => <option key={f} value={f}>{f} fps</option>)}</select></label></div>
        <div className="row"><label className="row"><span className="dim">Warna latar</span><input type="color" value={bg} onChange={e => setBg(e.target.value)} /></label>
          <label className="row grow"><span className="dim">Kualitas preview</span>
            <select value={pq} onChange={e => setPq(e.target.value as any)}><option value="full">Penuh</option><option value="half">Sedang (1/2)</option><option value="quarter">Ringan (1/4)</option></select></label></div>
        {!valid && <div className="small" style={{ color: 'var(--red)' }}>Ukuran harus genap, antara 64 dan 7680 px.</div>}
        <div className="row" style={{ justifyContent: 'flex-end' }}><button className="btn" onClick={actions.closeDialog}>Batal</button><button className="btn primary" disabled={!valid} onClick={create}>Buat Proyek ({w}×{h})</button></div>
      </div>
    </Modal>
  )
}

export function exportSize(p: Project, res: string, customW: number): [number, number] {
  const even = (n: number) => Math.max(2, Math.round(n / 2) * 2)
  if (res === 'custom') return [even(customW), even((customW * p.height) / p.width)]
  const short = RES_PRESETS[res] ?? 1080
  return p.width >= p.height ? [even((short * p.width) / p.height), short] : [short, even((short * p.height) / p.width)]
}
const BITRATE: Record<string, number> = { '720p': 6000, '1080p': 12000, '1440p': 24000, '4K': 45000, custom: 12000 }
const VCODECS: Record<string, { v: ExportSettings['vcodec']; label: string }[]> = {
  mp4: [{ v: 'h264', label: 'H.264' }, { v: 'h265', label: 'H.265 (HEVC)' }], mov: [{ v: 'h264', label: 'H.264' }, { v: 'prores', label: 'ProRes 422 HQ' }], webm: [{ v: 'vp9', label: 'VP9' }]
}

export function ExportDialog() {
  const s = useAll(); const p = s.project!
  const d = s.settings!.exportDefaults
  const [format, setFormat] = useState<ExportSettings['format']>(d.format); const [vcodec, setVcodec] = useState<ExportSettings['vcodec']>(d.vcodec)
  const [res, setRes] = useState('1080p'); const [cw, setCw] = useState(p.width); const [fps, setFps] = useState(p.fps)
  const [br, setBr] = useState(d.bitrateKbps); const [abr, setAbr] = useState(192)
  const [fileName, setFileName] = useState(p.name.replace(/[^\w\- ]/g, '_')); const [out, setOut] = useState('')
  const [jobs, setJobs] = useState<ExportJobInfo[]>([])
  useEffect(() => exportQueue.subscribe(setJobs), [])
  useEffect(() => { if (!VCODECS[format].some(c => c.v === vcodec)) setVcodec(VCODECS[format][0].v) }, [format])
  const [w, h] = exportSize(p, res, cw)
  const acodec: ExportSettings['acodec'] = format === 'webm' ? 'opus' : vcodec === 'prores' ? 'pcm' : 'aac'
  const dur = totalMs(p), est = estimateSizeBytes({ format, vcodec, acodec, width: w, height: h, fps, bitrateKbps: br, audioKbps: abr, outputPath: '', jpegQuality: 0.95 }, dur)
  const needPro = h >= 2160 && !s.settings!.pro
  const pickOut = async () => { const f = await api().pickSavePath(`${fileName}.${format}`, format); if (f) { setOut(f); setFileName((f.split(/[\\/]/).pop() ?? '').replace(/\.[^.]+$/, '')) } return f }
  const start = async () => {
    let path = out; if (!path) { path = (await pickOut()) ?? ''; if (!path) return }
    if (!path.toLowerCase().endsWith('.' + format)) path += '.' + format
    try {
      exportQueue.add(p, { format, vcodec, acodec, width: w, height: h, fps, bitrateKbps: br, audioKbps: abr, outputPath: path, jpegQuality: 0.95 })
      actions.toast('Ditambahkan ke antrean export', 'ok')
    } catch (e: any) { actions.toast(e.message, 'error') }
  }
  const savePreset = () => { void actions.updateSettings({ exportDefaults: { format, vcodec, bitrateKbps: br, fps } }); actions.toast('Preset export disimpan sebagai default', 'ok') }
  return (
    <Modal title="Export Video" wide onClose={actions.closeDialog}>
      <div className="row" style={{ alignItems: 'flex-start', gap: 22 }}>
        <div className="col grow" style={{ gap: 12 }}>
          <div className="col" style={{ gap: 5 }}><span className="dim">Format</span><Pills value={format} onChange={setFormat} options={[{ v: 'mp4', label: 'MP4' }, { v: 'mov', label: 'MOV' }, { v: 'webm', label: 'WebM' }]} /></div>
          <div className="col" style={{ gap: 5 }}><span className="dim">Codec video</span><Pills value={vcodec} onChange={setVcodec} options={VCODECS[format].map(c => ({ v: c.v, label: c.label }))} /></div>
          <div className="col" style={{ gap: 5 }}><span className="dim">Resolusi</span>
            <Pills value={res} onChange={r => { setRes(r); setBr(BITRATE[r] ?? 12000) }} options={[...Object.keys(RES_PRESETS), 'custom'].map(v => ({ v, label: v === 'custom' ? 'Custom' : v }))} /></div>
          {res === 'custom' && <label className="row"><span className="dim">Lebar</span><input type="number" value={cw} onChange={e => setCw(+e.target.value)} /><span className="dim">→ {w}×{h}</span></label>}
          <div className="row"><label className="col grow" style={{ gap: 4 }}><span className="dim">Frame rate</span><select value={fps} onChange={e => setFps(+e.target.value)}>{[24, 25, 30, 50, 60].map(f => <option key={f} value={f}>{f}</option>)}</select></label>
            <label className="col grow" style={{ gap: 4 }}><span className="dim">Bitrate video (kbps)</span><input type="number" value={br} disabled={vcodec === 'prores'} onChange={e => setBr(+e.target.value)} /></label>
            <label className="col grow" style={{ gap: 4 }}><span className="dim">Audio (kbps)</span><input type="number" value={abr} disabled={acodec === 'pcm'} onChange={e => setAbr(+e.target.value)} /></label></div>
          <div className="row"><label className="col grow" style={{ gap: 4 }}><span className="dim">Nama file</span><input value={fileName} onChange={e => setFileName(e.target.value)} /></label>
            <button className="btn" style={{ alignSelf: 'flex-end' }} onClick={() => void pickOut()}><Icon n="folder" />{out ? 'Ubah lokasi' : 'Pilih lokasi'}</button></div>
          {out && <div className="small dim" style={{ wordBreak: 'break-all' }}>{out}</div>}
          <div className="row small"><span className="dim">Perkiraan ukuran:</span><b>{fmtBytes(est)}</b><span className="dim">· durasi {fmtDur(dur)} · {w}×{h} · audio {acodec.toUpperCase()}</span></div>
          {needPro && <div className="row small" style={{ color: 'var(--gold)' }}><Crown size={20} />Export 4K membutuhkan Premium. <button className="btn sm" onClick={() => { actions.closeDialog(); actions.go('premium') }}>Buka Premium</button></div>}
          <div className="row" style={{ justifyContent: 'flex-end' }}><button className="btn" onClick={savePreset}>Simpan preset</button>
            <button className="btn primary" disabled={needPro || dur === 0 || !fileName.trim()} onClick={() => void start()}><Icon n="export" />Export</button></div>
        </div>
        <div className="col" style={{ width: 300, gap: 8 }}>
          <div className="row"><h3 className="grow">Antrean</h3><button className="btn sm ghost" onClick={() => exportQueue.clearFinished()}>Bersihkan</button></div>
          {jobs.length === 0 && <div className="dim small">Belum ada export.</div>}
          {[...jobs].reverse().map(j => <JobRow key={j.id} j={j} />)}
        </div>
      </div>
    </Modal>
  )
}

function JobRow({ j }: { j: ExportJobInfo }) {
  const pct = j.totalFrames ? Math.round((j.frame / j.totalFrames) * 100) : 0
  const label = { queued: 'Menunggu', running: `Mengekspor ${pct}%`, paused: `Dijeda ${pct}%`, done: 'Selesai', error: 'Gagal', cancelled: 'Dibatalkan' }[j.status]
  return (
    <div className="glass" style={{ padding: 10 }}>
      <div className="row"><b className="grow" style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{j.name}</b><span className="small dim">{j.settings.width}×{j.settings.height}</span></div>
      <div className="progress" style={{ margin: '6px 0' }}><i style={{ width: pct + '%', background: j.status === 'error' ? 'var(--red)' : undefined }} /></div>
      <div className="row small"><span className="grow" style={{ color: j.status === 'error' ? 'var(--red)' : undefined }}>{label}{j.status === 'running' && j.etaMs > 0 ? ` · sisa ${fmtDur(j.etaMs)}` : ''}{j.status === 'done' && j.sizeBytes ? ` · ${fmtBytes(j.sizeBytes)}` : ''}</span>
        {j.status === 'running' && <button className="btn sm" onClick={() => exportQueue.pause(j.id)}>Jeda</button>}
        {j.status === 'paused' && <button className="btn sm" onClick={() => exportQueue.resume(j.id)}>Lanjut</button>}
        {(j.status === 'running' || j.status === 'paused' || j.status === 'queued') && <button className="btn sm danger" onClick={() => void exportQueue.cancel(j.id)}>Batal</button>}
        {j.status === 'done' && <button className="btn sm" onClick={() => void api().showInFolder(j.settings.outputPath)}>Buka folder</button>}
      </div>
      {j.error && <pre className="small" style={{ color: 'var(--red)', whiteSpace: 'pre-wrap', marginTop: 6, maxHeight: 90, overflow: 'auto' }}>{j.error}</pre>}
    </div>
  )
}

export function RelinkDialog() {
  const s = useAll(); const missing: string[] = s.dialogData.missing
  const [map, setMap] = useState<Record<string, string>>({})
  const base = (p: string) => p.split(/[\\/]/).pop() ?? p
  const folder = async () => {
    const f = await api().pickFolder(); if (!f) return
    const found = await api().findByName(f, missing.map(base)); const m: Record<string, string> = { ...map }
    for (const p of missing) { const hit = found[base(p).toLowerCase()]; if (hit) m[p] = hit }
    setMap(m); actions.toast(`${Object.keys(m).length} dari ${missing.length} file ditemukan`, Object.keys(m).length ? 'ok' : 'error')
  }
  const one = async (p: string) => { const r = await api().pickMedia('any'); if (r[0]) setMap({ ...map, [p]: r[0] }) }
  return (
    <Modal title="Media Hilang — Relink" wide onClose={actions.closeDialog}>
      <p className="dim" style={{ marginBottom: 10 }}>File berikut tidak ditemukan di lokasi asli. Pilih folder baru untuk pencarian otomatis, atau pilih per file.</p>
      <table className="table">{missing.map(p => <tr key={p}><td style={{ wordBreak: 'break-all' }}><b>{base(p)}</b><div className="small dim">{p}</div></td>
        <td>{map[p] ? <span style={{ color: 'var(--green)' }}><Icon n="check" /> ditemukan</span> : <span style={{ color: 'var(--red)' }}>hilang</span>}</td><td><button className="btn sm" onClick={() => void one(p)}>Pilih file…</button></td></tr>)}</table>
      <div className="row" style={{ justifyContent: 'flex-end', marginTop: 14 }}><button className="btn" onClick={() => void folder()}><Icon n="folder" />Cari di folder…</button>
        <button className="btn" onClick={actions.closeDialog}>Lewati</button><button className="btn primary" disabled={!Object.keys(map).length} onClick={() => void actions.relink(map)}>Terapkan</button></div>
    </Modal>
  )
}

export function RecoverDialog() {
  const s = useAll(); const { project, mtime } = s.dialogData as { project: Project; mtime: number }
  return (
    <Modal title="Pemulihan Proyek" onClose={actions.closeDialog}>
      <p>Ditemukan <b>autosave yang lebih baru</b> ({new Date(mtime).toLocaleString()}) — kemungkinan aplikasi tertutup sebelum Anda sempat menyimpan.</p>
      <div className="row" style={{ justifyContent: 'flex-end', marginTop: 16 }}><button className="btn" onClick={actions.closeDialog}>Abaikan</button><button className="btn primary" onClick={() => actions.recoverAutosave(project)}>Pulihkan</button></div>
    </Modal>
  )
}

export function BackupsDialog() {
  const s = useAll(); const p = s.project!; const [list, setList] = useState<{ file: string; mtime: number }[]>([])
  useEffect(() => { void api().backups(p.id).then(setList) }, [])
  const restore = async (f: string) => { try { const q = parseProject(await api().loadBackup(p.id, f)); actions.commit(() => ({ ...q, id: p.id })); actions.closeDialog(); actions.toast('Backup dipulihkan (bisa di-Undo)', 'ok') } catch (e: any) { actions.toast(e.message, 'error') } }
  return (
    <Modal title="Backup Proyek" onClose={actions.closeDialog}>
      {list.length === 0 ? <p className="dim">Belum ada backup. Backup dibuat otomatis setiap kali Anda menyimpan (maks 10).</p>
        : <table className="table">{list.map(b => <tr key={b.file}><td>{new Date(b.mtime).toLocaleString()}</td><td style={{ textAlign: 'right' }}><button className="btn sm" onClick={() => void restore(b.file)}>Pulihkan</button></td></tr>)}</table>}
    </Modal>
  )
}

export function AboutDialog() {
  return (
    <Modal title="Tentang Jayden Edit" onClose={actions.closeDialog}>
      <div className="col"><b>Jayden Edit PC v{api().version}</b><span className="dim">Editor video & motion desktop. Electron + React + TypeScript, render Canvas 2D, FFmpeg untuk decode proxy, analisis audio, dan export.</span>
        <span className="dim small">Preview & export dirender dengan Canvas 2D di CPU/GPU compositor Chromium — bukan WebGL/WebGPU khusus.</span></div>
    </Modal>
  )
}

export function ShortcutsEditor() {
  const s = useAll(); const sc = s.settings!.shortcuts; const [cap, setCap] = useState<string | null>(null)
  useEffect(() => {
    if (!cap) return
    const h = (e: KeyboardEvent) => {
      e.preventDefault(); e.stopPropagation(); if (e.key === 'Escape') return setCap(null)
      const c = comboOf(e); if (!c) return
      const clash = Object.keys(sc).find(k => k !== cap && sc[k].toUpperCase() === c.toUpperCase())
      if (clash) { actions.toast(`${c} sudah dipakai oleh "${ACTIONS[clash]?.label}"`, 'error'); return }
      void actions.updateSettings({ shortcuts: { ...sc, [cap]: c } }); setCap(null)
    }
    window.addEventListener('keydown', h, true); return () => window.removeEventListener('keydown', h, true)
  }, [cap, sc])
  return (
    <div>
      <table className="table">{Object.keys(ACTIONS).map(id => <tr key={id}><td>{ACTIONS[id].label}</td>
        <td style={{ textAlign: 'right' }}><button className="btn sm" onClick={() => { actions.set({ dialogData: { capturing: true } }); setCap(id) }}>{cap === id ? 'Tekan tombol… (Esc batal)' : <span className="kbd">{sc[id] ?? '—'}</span>}</button></td></tr>)}</table>
      <div className="row" style={{ justifyContent: 'flex-end', marginTop: 10 }}><button className="btn" onClick={() => void actions.updateSettings({ shortcuts: DEFAULT_SC })}>Reset ke default</button></div>
    </div>
  )
}
export const DEFAULT_SC: Record<string, string> = {
  newProject: 'Ctrl+N', openProject: 'Ctrl+O', save: 'Ctrl+S', undo: 'Ctrl+Z', redo: 'Ctrl+Y', playPause: 'Space', delete: 'Delete', copy: 'Ctrl+C', paste: 'Ctrl+V', duplicate: 'Ctrl+D', split: 'S', fullscreen: 'F',
  rippleDelete: 'Shift+Delete', addKeyframe: 'K', zoomIn: 'Ctrl+=', zoomOut: 'Ctrl+-', frameNext: 'ArrowRight', framePrev: 'ArrowLeft', export: 'Ctrl+E'
}
export function ShortcutsDialog() { return <Modal title="Pintasan Keyboard" onClose={actions.closeDialog}><ShortcutsEditor /></Modal> }
