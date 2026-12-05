import { useSyncExternalStore } from 'react'
import { Clip, MediaRef, Project, clipDur, clipEnd, newClip, newProject, uid } from '../shared/model'
import * as T from '../engine/timeline'
import { History } from '../engine/timeline'
import { serializeProject, parseProject } from '../engine/serialize'
import { AppSettings, ProjectMeta } from '../shared/types'
import { api } from './api'

export type Screen = 'splash' | 'home' | 'projects' | 'templates' | 'assets' | 'effects' | 'presets' | 'downloads' | 'premium' | 'settings' | 'editor'

export interface Toast { id: string; text: string; kind: 'info' | 'error' | 'ok' }
export interface State {
  screen: Screen
  settings: AppSettings | null
  projects: ProjectMeta[]
  project: Project | null
  dirty: boolean
  savedAt: number
  selection: string[]
  playhead: number
  playing: boolean
  snapping: boolean
  zoom: number                  // px per detik
  clipboard: Clip[]
  toasts: Toast[]
  dialog: null | 'newProject' | 'export' | 'relink' | 'recover' | 'about' | 'shortcuts' | 'backups'
  dialogData: any
  rev: number                   // naik tiap perubahan project (untuk memoization)
  canUndo: boolean
  canRedo: boolean
  autoKey: boolean
}

let state: State = {
  screen: 'splash', settings: null, projects: [], project: null, dirty: false, savedAt: 0, selection: [], playhead: 0, playing: false,
  snapping: true, zoom: 80, clipboard: [], toasts: [], dialog: null, dialogData: null, rev: 0, canUndo: false, canRedo: false, autoKey: true
}
const listeners = new Set<() => void>()
let history: History<Project> | null = null

function set(patch: Partial<State>) { state = { ...state, ...patch }; listeners.forEach(l => l()) }
export const getState = () => state
export function useStore<S>(sel: (s: State) => S): S { return useSyncExternalStore(cb => { listeners.add(cb); return () => listeners.delete(cb) }, () => sel(state)) }
export const useAll = () => useStore(s => s)

const histFlags = () => ({ canUndo: !!history?.canUndo, canRedo: !!history?.canRedo })

export const actions = {
  set,
  go(screen: Screen) { set({ screen }) },
  toast(text: string, kind: Toast['kind'] = 'info') {
    const t = { id: uid('n_'), text, kind }
    set({ toasts: [...state.toasts, t] })
    setTimeout(() => set({ toasts: state.toasts.filter(x => x.id !== t.id) }), kind === 'error' ? 7000 : 3500)
  },
  openDialog(d: State['dialog'], data: any = null) { set({ dialog: d, dialogData: data }) },
  closeDialog() { set({ dialog: null, dialogData: null }) },

  async init() {
    const settings = await api().getSettings()
    set({ settings })
    await actions.refreshProjects()
  },
  async refreshProjects() { set({ projects: await api().listProjects() }) },
  async updateSettings(p: Partial<AppSettings>) { set({ settings: await api().setSettings(p) }) },

  // ------------------------------------------------------------ project lifecycle
  newProject(p: Project) {
    history = new History(p)
    set({ project: p, dirty: true, selection: [], playhead: 0, playing: false, screen: 'editor', rev: state.rev + 1, ...histFlags() })
  },
  async openProject(id: string) {
    try {
      let json = await api().loadProject(id)
      let p = parseProject(json)
      const auto = await api().loadAutosave(id)
      history = new History(p)
      set({ project: p, dirty: false, selection: [], playhead: 0, playing: false, screen: 'editor', rev: state.rev + 1, savedAt: Date.now(), ...histFlags() })
      if (auto) { const ap = parseProject(auto.json); if (ap.updatedAt > p.updatedAt) set({ dialog: 'recover', dialogData: { project: ap, mtime: auto.mtime } }) }
      await actions.checkMissing()
    } catch (e: any) { actions.toast('Gagal membuka proyek: ' + e.message, 'error') }
  },
  recoverAutosave(p: Project) { history!.push(p); set({ project: p, dirty: true, rev: state.rev + 1, dialog: null, ...histFlags() }) },
  async importProjectFile() {
    const json = await api().importProject(); if (!json) return
    try {
      const p = parseProject(json); const np = { ...p, id: uid('p_'), name: p.name + ' (impor)' }
      actions.newProject(np); await actions.save(); await actions.checkMissing()
      actions.toast('Proyek diimpor', 'ok')
    } catch (e: any) { actions.toast(e.message, 'error') }
  },
  metaFor(p: Project, thumb = ''): ProjectMeta {
    return { id: p.id, name: p.name, width: p.width, height: p.height, fps: p.fps, durationMs: T.totalMs(p), updatedAt: Date.now(), thumb }
  },
  async save(thumb?: string) {
    const p = state.project; if (!p) return
    const prev = state.projects.find(x => x.id === p.id)
    const saved = { ...p, updatedAt: Date.now() }
    try {
      await api().saveProject(p.id, serializeProject(saved), actions.metaFor(saved, thumb ?? prev?.thumb ?? ''))
      set({ dirty: false, savedAt: Date.now() }); await actions.refreshProjects()
    } catch (e: any) { actions.toast('Gagal menyimpan: ' + e.message, 'error') }
  },
  async autosave() { const p = state.project; if (p && state.dirty) { try { await api().autosaveProject(p.id, serializeProject(p)) } catch { /* diam */ } } },
  async closeProject() { if (state.dirty) await actions.save(); history = null; set({ project: null, screen: 'home', selection: [], playing: false }) },
  async saveAsCopy() {
    const p = state.project; if (!p) return
    const np = { ...p, id: uid('p_'), name: p.name + ' (salinan)' }; await api().saveProject(np.id, serializeProject(np), actions.metaFor(np)); await actions.refreshProjects(); actions.toast('Disimpan sebagai salinan', 'ok')
  },
  async exportProjectFile() { const p = state.project; if (p && (await api().exportProjectFile(serializeProject(p), p.name))) actions.toast('Proyek diekspor', 'ok') },
  async duplicateProject(id: string) { const m = state.projects.find(x => x.id === id); if (!m) return; await api().duplicateProject(id, uid('p_'), m.name + ' (salinan)'); await actions.refreshProjects() },
  async deleteProject(id: string) { await api().deleteProject(id); await actions.refreshProjects() },
  async renameProject(name: string, id?: string) {
    if (!id || id === state.project?.id) { actions.commit(p => ({ ...p, name })); return }
    const json = parseProject(await api().loadProject(id)); const np = { ...json, name }; await api().saveProject(id, serializeProject(np), actions.metaFor(np, state.projects.find(x => x.id === id)?.thumb)); await actions.refreshProjects()
  },
  async checkMissing() {
    const p = state.project; if (!p) return
    const paths = [...new Set(p.media.map(m => m.path))]
    const ex = await api().filesExist(paths)
    const missing = paths.filter((_, i) => !ex[i])
    if (missing.length) set({ dialog: 'relink', dialogData: { missing } })
  },
  async relink(map: Record<string, string>) {
    const p = state.project; if (!p) return
    actions.commit(pr => ({
      ...pr,
      media: pr.media.map(m => (map[m.path] ? { ...m, path: map[m.path], proxy: null } : m)),
      tracks: pr.tracks.map(t => ({ ...t, clips: t.clips.map(c => (map[c.src] ? { ...c, src: map[c.src] } : c)) }))
    }))
    actions.closeDialog()
  },

  // ------------------------------------------------------------ edit (dengan riwayat)
  commit(fn: (p: Project) => Project) {
    if (!state.project || !history) return
    const next = fn(state.project); if (next === state.project) return
    history.push(next)
    set({ project: next, dirty: true, rev: state.rev + 1, ...histFlags() })
  },
  /** Untuk drag/slider: perubahan langsung tanpa riwayat; panggil endLive() sekali. */
  liveBase: null as Project | null,
  live(fn: (p: Project) => Project) {
    if (!state.project || !history) return
    if (!actions.liveBase) actions.liveBase = state.project
    const next = fn(state.project); history.live(next)
    set({ project: next, dirty: true, rev: state.rev + 1 })
  },
  endLive() {
    if (actions.liveBase && history && state.project !== actions.liveBase) history.commitFrom(actions.liveBase)
    actions.liveBase = null; set(histFlags())
  },
  undo() { if (history?.canUndo) { const p = history.undo(); set({ project: p, dirty: true, rev: state.rev + 1, ...histFlags() }) } },
  redo() { if (history?.canRedo) { const p = history.redo(); set({ project: p, dirty: true, rev: state.rev + 1, ...histFlags() }) } },

  select(ids: string[], additive = false) {
    const p = state.project; if (!p) return
    let next = additive ? [...new Set([...state.selection, ...ids])] : ids
    next = T.expandGroup(p, next); set({ selection: next })
  },
  toggleSelect(id: string) { const s = state.selection; set({ selection: s.includes(id) ? s.filter(x => x !== id) : [...s, id] }) },
  setPlayhead(ms: number) { set({ playhead: Math.max(0, Math.round(ms)) }) },
  setPlaying(b: boolean) { set({ playing: b }) },

  // ------------------------------------------------------------ operasi timeline
  deleteSelected(ripple = false) {
    const ids = state.selection; if (!ids.length) return
    actions.commit(p => ids.reduce((q, id) => (ripple ? T.rippleDelete(q, id) : T.removeClip(q, id)), p)); set({ selection: [] })
  },
  splitAtPlayhead() {
    const p = state.project; if (!p) return
    const targets = state.selection.length ? state.selection : T.allClips(p).filter(c => state.playhead > c.startMs && state.playhead < clipEnd(c)).map(c => c.id)
    actions.commit(q => targets.reduce((r, id) => T.split(r, id, state.playhead), q))
  },
  duplicateSelected() { const ids = state.selection; actions.commit(p => ids.reduce((q, id) => T.duplicate(q, id), p)) },
  copy() { const p = state.project; if (!p) return; set({ clipboard: state.selection.map(id => T.findClip(p, id)!).filter(Boolean) }) },
  cut() { actions.copy(); actions.deleteSelected() },
  paste() {
    const p = state.project; if (!p || !state.clipboard.length) return
    const base = Math.min(...state.clipboard.map(c => c.startMs)); const newIds: string[] = []
    actions.commit(q => state.clipboard.reduce((r, c) => {
      const src = T.allClips(r).find(x => x.id === c.id); const tr = (src && T.trackOf(r, c.id)) || r.tracks.find(t => t.kind === c.kind) || r.tracks[0]
      const nc = { ...c, id: uid('c_'), startMs: state.playhead + (c.startMs - base), groupId: null }; newIds.push(nc.id); return T.addClip(r, tr.id, nc)
    }, q)); set({ selection: newIds })
  },
  updateClip(id: string, f: (c: Clip) => Clip, live = false) { (live ? actions.live : actions.commit)(p => T.updateClip(p, id, f)) },
  updateSelected(f: (c: Clip) => Clip, live = false) { const ids = state.selection; (live ? actions.live : actions.commit)(p => ids.reduce((q, id) => T.updateClip(q, id, f), p)) },

  // ------------------------------------------------------------ media
  addMedia(refs: MediaRef[]) { actions.commit(p => ({ ...p, media: [...p.media, ...refs.filter(r => !p.media.some(m => m.path === r.path))] })) },
  toggleFavorite(id: string) { actions.commit(p => ({ ...p, media: p.media.map(m => (m.id === id ? { ...m, favorite: !m.favorite } : m)) })) },
  removeMedia(id: string) { actions.commit(p => ({ ...p, media: p.media.filter(m => m.id !== id) })) },

  /** Taruh media ke timeline pada track (atau track kompatibel pertama). */
  placeMedia(m: MediaRef, at: number, trackId?: string) {
    const kind = m.kind === 'audio' ? 'audio' : m.kind === 'image' ? 'image' : 'video'
    const clip = newClip(kind, {
      src: m.path, name: m.name, srcLenMs: m.durationMs, startMs: at, inMs: 0, outMs: m.kind === 'image' ? 5000 : m.durationMs || 5000
    })
    let id = ''
    actions.commit(p => {
      let tr = p.tracks.find(t => t.id === trackId && compat(t.kind, clip.kind) && !t.locked)
      // utamakan track berjenis sama persis, baru track visual lain yang kompatibel
      if (!tr) tr = p.tracks.find(t => t.kind === clip.kind && !t.locked && !T.freeStart2(t, at, clipDur(clip)))
      if (!tr) tr = p.tracks.find(t => compat(t.kind, clip.kind) && !t.locked && !T.freeStart2(t, at, clipDur(clip)))
      let q = p
      if (!tr) { q = T.addTrack(p, kind === 'audio' ? 'audio' : 'video'); tr = kind === 'audio' ? q.tracks[q.tracks.length - 1] : q.tracks[0] }
      id = clip.id; return T.addClip(q, tr.id, clip)
    })
    set({ selection: [id] }); return id
  },
  addClipToTrack(clip: Clip, trackKind: Clip['kind'], trackId?: string) {
    actions.commit(p => {
      let tr = p.tracks.find(t => t.id === trackId) ?? p.tracks.find(t => t.kind === trackKind)
      let q = p
      if (!tr) { q = T.addTrack(p, trackKind); tr = q.tracks.find(t => t.kind === trackKind)! }
      return T.addClip(q, tr.id, clip)
    })
    set({ selection: [clip.id] })
  }
}

function compat(trackKind: string, clipKind: string) {
  if (trackKind === clipKind) return true
  const vis = ['video', 'image', 'overlay', 'sticker']
  return vis.includes(trackKind) && vis.includes(clipKind) && trackKind !== 'sticker'
}

export const selectedClip = (s: State): Clip | undefined => (s.project && s.selection.length === 1 ? T.findClip(s.project, s.selection[0]) : undefined)
export { newProject }
