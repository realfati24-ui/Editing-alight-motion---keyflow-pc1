import { actions, getState } from './store'
import { findClip } from '../engine/timeline'
import { sharedAssets } from './assets'

export async function detectBeats() {
  const s = getState(); const c = s.project && findClip(s.project, s.selection[0])
  if (!c || !c.src || (c.kind !== 'audio' && c.kind !== 'video')) { actions.toast('Pilih klip audio/video yang punya suara', 'error'); return }
  try {
    actions.toast('Menganalisis beat…', 'info'); const a = await sharedAssets.analyze(c.src)
    actions.updateClip(c.id, x => ({ ...x, beats: a.beats })); actions.toast(`${a.beats.length} beat terdeteksi (ditandai di timeline)`, 'ok')
  } catch (e: any) { actions.toast('Gagal analisis audio: ' + e.message, 'error') }
}
