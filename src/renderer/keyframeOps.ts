import { actions, getState } from './store'
import { findClip } from '../engine/timeline'
import { AnimProp } from '../shared/model'
import { ANIM_PROPS, isFxProp, parseFxProp, kf, nearest, removeNear, propValue, upsert } from '../engine/keyframes'

/** Nilai terkini properti (dengan animasi) pada playhead. */
export function currentValue(id: string, prop: AnimProp): number {
  const s = getState(); const c = findClip(s.project!, id); if (!c) return 0
  return propValue(c, prop, s.playhead)
}

export function hasKeyframeNow(id: string, prop: AnimProp): boolean {
  const s = getState(); const c = findClip(s.project!, id); if (!c) return false
  return !!nearest(c.keyframes[prop], s.playhead - c.startMs, 40)
}

export function toggleKeyframe(id: string, prop: AnimProp) {
  const s = getState(); const c = findClip(s.project!, id); if (!c) return
  const t = Math.round(s.playhead - c.startMs)
  const list = c.keyframes[prop]
  if (nearest(list, t, 40)) actions.updateClip(id, x => ({ ...x, keyframes: { ...x.keyframes, [prop]: removeNear(list, t, 40) } }))
  else {
    const v = propValue(c, prop, s.playhead)
    actions.updateClip(id, x => ({ ...x, keyframes: { ...x.keyframes, [prop]: upsert(x.keyframes[prop], kf(t, v, 'easeInOut')) } }))
  }
}

/** Set nilai properti: jika sudah dianimasikan -> buat/ubah keyframe di playhead, selain itu ubah nilai dasar. */
export function setProp(id: string, prop: AnimProp, v: number, live = false) {
  const s = getState(); const c = findClip(s.project!, id); if (!c) return
  const animated = (c.keyframes[prop]?.length ?? 0) > 0
  if (animated && s.autoKey) {
    const t = Math.round(s.playhead - c.startMs)
    const ex = nearest(c.keyframes[prop], t, 40)
    actions.updateClip(id, x => ({ ...x, keyframes: { ...x.keyframes, [prop]: upsert(x.keyframes[prop], kf(ex?.t ?? t, v, ex?.easing ?? 'easeInOut')) } }), live)
  } else if (isFxProp(prop)) {
    const { id: fid, key } = parseFxProp(prop)
    actions.updateClip(id, x => ({ ...x, effects: x.effects.map(f => (f.id === fid ? { ...f, params: { ...f.params, [key]: v } } : f)) }), live)
  } else actions.updateClip(id, x => ({ ...x, [prop]: v }), live)
}

export function addKeyframeAtPlayhead() {
  const s = getState(); if (s.selection.length !== 1) return
  const id = s.selection[0]
  for (const p of ['x', 'y', 'scaleX', 'scaleY', 'rotation', 'opacity'] as AnimProp[]) if (!hasKeyframeNow(id, p)) toggleKeyframe(id, p)
}
void ANIM_PROPS
