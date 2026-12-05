import { actions, getState } from './store'
import { playback } from './playback'
import { addKeyframeAtPlayhead } from './keyframeOps'

export const ACTIONS: Record<string, { label: string; run: () => void }> = {
  newProject: { label: 'Proyek baru', run: () => actions.openDialog('newProject') },
  openProject: { label: 'Buka proyek', run: () => actions.go('projects') },
  save: { label: 'Simpan', run: () => { void actions.save() } },
  undo: { label: 'Undo', run: () => actions.undo() },
  redo: { label: 'Redo', run: () => actions.redo() },
  playPause: { label: 'Play / Pause', run: () => playback.toggle() },
  delete: { label: 'Hapus klip', run: () => actions.deleteSelected(false) },
  rippleDelete: { label: 'Ripple delete', run: () => actions.deleteSelected(true) },
  copy: { label: 'Salin', run: () => actions.copy() },
  paste: { label: 'Tempel', run: () => actions.paste() },
  duplicate: { label: 'Duplikat', run: () => actions.duplicateSelected() },
  split: { label: 'Potong klip (split)', run: () => actions.splitAtPlayhead() },
  fullscreen: { label: 'Preview layar penuh', run: () => window.dispatchEvent(new Event('jayden:fullscreen')) },
  addKeyframe: { label: 'Tambah keyframe', run: () => addKeyframeAtPlayhead() },
  zoomIn: { label: 'Zoom timeline +', run: () => actions.set({ zoom: Math.min(600, getState().zoom * 1.25) }) },
  zoomOut: { label: 'Zoom timeline -', run: () => actions.set({ zoom: Math.max(8, getState().zoom / 1.25) }) },
  frameNext: { label: 'Frame berikutnya', run: () => stepFrame(1) },
  framePrev: { label: 'Frame sebelumnya', run: () => stepFrame(-1) },
  export: { label: 'Export', run: () => actions.openDialog('export') }
}

export function stepFrame(n: number) {
  const s = getState(); if (!s.project) return
  if (s.playing) playback.pause()
  actions.setPlayhead(s.playhead + (n * 1000) / s.project.fps)
}

export function comboOf(e: KeyboardEvent): string {
  let k = e.key
  if (k === ' ') k = 'Space'
  if (['Control', 'Shift', 'Alt', 'Meta'].includes(k)) return ''
  if (k.length === 1) k = k.toUpperCase()
  if (k === '+') k = '='
  return [e.ctrlKey || e.metaKey ? 'Ctrl' : '', e.altKey ? 'Alt' : '', e.shiftKey ? 'Shift' : '', k].filter(Boolean).join('+')
}

export function handleKey(e: KeyboardEvent) {
  const s = getState(); if (!s.settings) return
  const el = e.target as HTMLElement | null
  const typing = !!el && (['INPUT', 'TEXTAREA', 'SELECT'].includes(el.tagName) || el.isContentEditable) && !(el as HTMLInputElement).type?.match(/range|checkbox|color/)
  const combo = comboOf(e); if (!combo) return
  if (s.dialog === 'shortcuts' && s.dialogData?.capturing) return
  const id = Object.keys(s.settings.shortcuts).find(k => s.settings!.shortcuts[k].toUpperCase() === combo.toUpperCase())
  if (!id || !ACTIONS[id]) return
  if (typing && !combo.startsWith('Ctrl')) return
  const editorOnly = !['newProject', 'openProject'].includes(id)
  if (editorOnly && (s.screen !== 'editor' || s.dialog)) return
  e.preventDefault(); ACTIONS[id].run()
}
