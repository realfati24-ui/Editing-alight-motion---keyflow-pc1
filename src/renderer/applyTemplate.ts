import { Clip, TrackKind, uid } from '../shared/model'
import { actions, getState } from './store'
import { TemplateDef } from './templates'
import { sharedAssets } from './assets'
import { allClips } from '../engine/timeline'

export async function applyTemplate(t: TemplateDef) {
  const s = getState(); const p = s.project!; let beats: number[] = []
  const audio = allClips(p).find(c => c.kind === 'audio')
  if (audio) { try { const a = await sharedAssets.analyze(audio.src); beats = a.beats.filter(b => b >= audio.inMs).map(b => b - audio.inMs + audio.startMs - s.playhead) } catch { /* tanpa beat */ } }
  beats = beats.filter(b => b >= 0)
  for (const { kind, clip } of t.build(s.playhead, beats.length ? beats : [])) actions.addClipToTrack({ ...clip, id: uid('c_') }, kind)
}

export interface PresetFile { format: 'jayden-edit-preset'; name: string; items: { kind: TrackKind; clip: Clip; rel: number }[] }
export async function applyPreset(o: PresetFile) {
  const at = getState().playhead
  for (const it of o.items) actions.addClipToTrack({ ...it.clip, id: uid('c_'), startMs: at + it.rel, groupId: null }, it.kind)
}
