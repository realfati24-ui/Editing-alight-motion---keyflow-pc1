import { useEffect, useRef, useState } from 'react'
import { Icon, Logo } from '../icons'
import { actions, useAll } from '../store'
import { api } from '../api'
import { tr } from '../i18n'
import { importViaDialog } from '../media'
import { playback } from '../playback'
import * as T from '../../engine/timeline'
import { TRACK_LABEL, TrackKind } from '../../shared/model'
import { ACTIONS } from '../shortcuts'
import { savePresetFromSelection } from '../presetOps'
import { detectBeats } from '../beatOps'

interface Item { label?: string; run?: () => void; keys?: string; dis?: boolean; sep?: boolean }

export function TopBar() {
  const s = useAll(); const [open, setOpen] = useState<string | null>(null); const ref = useRef<HTMLDivElement>(null)
  useEffect(() => { const h = (e: MouseEvent) => { if (!ref.current?.contains(e.target as Node)) setOpen(null) }; window.addEventListener('mousedown', h); return () => window.removeEventListener('mousedown', h) }, [])
  const ed = s.screen === 'editor' && !!s.project; const sc = s.settings?.shortcuts ?? {}
  const k = (id: string) => sc[id]
  const sel = s.selection.length > 0
  const addTrack = (kind: TrackKind): Item => ({ label: `Tambah track ${TRACK_LABEL[kind]}`, run: () => actions.commit(p => T.addTrack(p, kind)), dis: !ed })
  const menus: Record<string, Item[]> = {
    File: [
      { label: 'Proyek baru…', run: ACTIONS.newProject.run, keys: k('newProject') }, { label: 'Buka proyek…', run: ACTIONS.openProject.run, keys: k('openProject') },
      { label: 'Impor file proyek…', run: () => void actions.importProjectFile() }, { sep: true },
      { label: 'Impor media…', run: () => void importViaDialog(), dis: !ed }, { sep: true },
      { label: 'Simpan', run: () => void actions.save(), keys: k('save'), dis: !ed }, { label: 'Simpan sebagai salinan', run: () => void actions.saveAsCopy(), dis: !ed },
      { label: 'Ekspor file proyek…', run: () => void actions.exportProjectFile(), dis: !ed }, { label: 'Backup & pemulihan…', run: () => actions.openDialog('backups'), dis: !ed }, { sep: true },
      { label: 'Tutup proyek', run: () => void actions.closeProject(), dis: !ed }, { label: 'Keluar', run: () => void api().windowControl('close') }],
    Edit: [
      { label: 'Undo', run: () => actions.undo(), keys: k('undo'), dis: !ed || !s.canUndo }, { label: 'Redo', run: () => actions.redo(), keys: k('redo'), dis: !ed || !s.canRedo }, { sep: true },
      { label: 'Potong (cut)', run: () => actions.cut(), dis: !sel }, { label: 'Salin', run: () => actions.copy(), keys: k('copy'), dis: !sel }, { label: 'Tempel', run: () => actions.paste(), keys: k('paste'), dis: !ed || !s.clipboard.length },
      { label: 'Duplikat', run: () => actions.duplicateSelected(), keys: k('duplicate'), dis: !sel }, { label: 'Hapus', run: () => actions.deleteSelected(false), keys: k('delete'), dis: !sel }, { label: 'Ripple delete', run: () => actions.deleteSelected(true), keys: k('rippleDelete'), dis: !sel }, { sep: true },
      { label: 'Pilih semua klip', run: () => actions.select(T.allClips(s.project!).map(c => c.id)), dis: !ed }],
    View: [
      { label: 'Preview layar penuh', run: ACTIONS.fullscreen.run, keys: k('fullscreen'), dis: !ed }, { label: 'Zoom timeline +', run: ACTIONS.zoomIn.run, keys: k('zoomIn'), dis: !ed }, { label: 'Zoom timeline −', run: ACTIONS.zoomOut.run, keys: k('zoomOut'), dis: !ed },
      { label: 'Safe area', run: () => window.dispatchEvent(new Event('jayden:safearea')), dis: !ed }, { label: 'Layar penuh aplikasi', run: () => void api().toggleFullscreen() }],
    Project: [
      { label: 'Ganti nama proyek…', run: () => { const n = prompt('Nama proyek', s.project!.name); if (n?.trim()) void actions.renameProject(n.trim()) }, dis: !ed },
      addTrack('video'), addTrack('image'), addTrack('audio'), addTrack('text'), addTrack('overlay'), addTrack('sticker'), addTrack('adjustment'), { sep: true },
      { label: 'Kelompokkan klip', run: () => actions.commit(p => T.groupClips(p, s.selection)), dis: s.selection.length < 2 }, { label: 'Pisahkan kelompok', run: () => actions.commit(p => T.ungroup(p, s.selection)), dis: !sel }, { sep: true },
      { label: 'Simpan sebagai preset…', run: () => void savePresetFromSelection(), dis: !sel }, { label: 'Periksa media hilang', run: () => void actions.checkMissing(), dis: !ed }],
    Tools: [
      { label: 'Split di playhead', run: ACTIONS.split.run, keys: k('split'), dis: !ed }, { label: 'Tambah keyframe', run: ACTIONS.addKeyframe.run, keys: k('addKeyframe'), dis: !sel },
      { label: 'Deteksi beat (klip audio terpilih)', run: () => void detectBeats(), dis: !sel }, { sep: true },
      { label: (s.snapping ? '✓ ' : '') + 'Snapping', run: () => actions.set({ snapping: !s.snapping }), dis: !ed }, { label: (s.autoKey ? '✓ ' : '') + 'Auto-keyframe saat mengubah nilai teranimasi', run: () => actions.set({ autoKey: !s.autoKey }), dis: !ed }],
    Effects: [{ label: 'Jelajahi semua efek', run: () => actions.go('effects') }, { label: 'Template', run: () => actions.go('templates') }, { label: 'Presets', run: () => actions.go('presets') }],
    Transitions: [{ label: 'Buka panel Transisi', run: () => window.dispatchEvent(new CustomEvent('jayden:tab', { detail: 'transisi' })), dis: !ed }],
    Export: [{ label: 'Export video…', run: () => actions.openDialog('export'), keys: k('export'), dis: !ed }, { label: 'Ekspor file proyek…', run: () => void actions.exportProjectFile(), dis: !ed }],
    Help: [{ label: 'Pintasan keyboard', run: () => actions.openDialog('shortcuts') }, { label: 'Tentang Jayden Edit', run: () => actions.openDialog('about') }]
  }
  const names = ed ? Object.keys(menus) : ['File', 'Help']
  const label: Record<string, string> = { File: 'File', Edit: 'Edit', View: 'View', Project: 'Project', Tools: 'Tools', Effects: 'Effects', Transitions: 'Transitions', Export: 'Export', Help: 'Help' }
  return (
    <div className="titlebar" ref={ref}>
      <Logo size={26} /><span className="brand">Jayden <span style={{ color: 'var(--blue2)' }}>Edit</span></span>
      <div className="menu nodrag">{names.map(n => (
        <div key={n} className="menuwrap"><button className={open === n ? 'on' : ''} onClick={() => setOpen(open === n ? null : n)} onMouseEnter={() => open && setOpen(n)}>{label[n]}</button>
          {open === n && <div className="dropdown">{menus[n].map((it, i) => it.sep ? <hr key={i} /> : <button key={i} className={'it' + (it.dis ? ' dis' : '')} onClick={() => { setOpen(null); it.run?.() }}><span>{tr(it.label ?? '')}</span>{it.keys && <span className="dim small">{it.keys}</span>}</button>)}</div>}</div>))}</div>
      <div className="grow" />
      {ed && <>{s.dirty ? <span className="small dim nodrag">● belum disimpan</span> : <span className="small dim nodrag">tersimpan</span>}
        <button className="btn primary nodrag" style={{ marginLeft: 8 }} onClick={() => actions.openDialog('export')}><Icon n="export" />Export</button></>}
      <button className="btn nodrag" style={{ marginLeft: 6, borderColor: 'var(--gold)', color: 'var(--gold)' }} onClick={() => actions.go('premium')}><Icon n="crown" />{s.settings?.pro ? 'Pro' : 'Premium'}</button>
      <button className="winbtn" onClick={() => void api().windowControl('min')}><Icon n="min" size={14} /></button>
      <button className="winbtn" onClick={() => void api().windowControl('max')}><Icon n="max" size={13} /></button>
      <button className="winbtn x" onClick={() => void api().windowControl('close')}><Icon n="close" size={14} /></button>
    </div>
  )
}
void playback
