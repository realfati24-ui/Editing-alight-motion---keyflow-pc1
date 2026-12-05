import { actions, getState } from './store'
import { findClip, trackOf } from '../engine/timeline'
import { api } from './api'

export async function savePresetFromSelection() {
  const s = getState(); const p = s.project; if (!p || !s.selection.length) return
  const clips = s.selection.map(id => findClip(p, id)!).filter(Boolean)
  const base = Math.min(...clips.map(c => c.startMs))
  const name = prompt('Nama preset', 'Preset ' + new Date().toLocaleTimeString())?.trim(); if (!name) return
  const items = clips.map(c => ({ kind: trackOf(p, c.id)!.kind, clip: { ...c, src: c.src }, rel: c.startMs - base }))
  await api().savePreset(name, JSON.stringify({ format: 'jayden-edit-preset', name, items }, null, 2))
  actions.toast(`Preset "${name}" disimpan (lihat halaman Presets)`, 'ok')
}
