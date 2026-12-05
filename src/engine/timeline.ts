import { Clip, Keyframe, Project, Track, TrackKind, clipDur, clipEnd, newTrack, uid } from '../shared/model'
import { valueAt } from './keyframes'

// Operasi murni (immutable) pada timeline multi-track bebas.

export const allClips = (p: Project): Clip[] => p.tracks.flatMap(t => t.clips)
export const findClip = (p: Project, id: string | null | undefined) => allClips(p).find(c => c.id === id)
export const trackOf = (p: Project, clipId: string) => p.tracks.find(t => t.clips.some(c => c.id === clipId))
export const totalMs = (p: Project) => allClips(p).reduce((m, c) => Math.max(m, clipEnd(c)), 0)

const touch = (p: Project): Project => ({ ...p, updatedAt: Date.now() })
const mapTrack = (p: Project, trackId: string, f: (t: Track) => Track): Project =>
  touch({ ...p, tracks: p.tracks.map(t => (t.id === trackId ? f(t) : t)) })

const sorted = (clips: Clip[]) => [...clips].sort((a, b) => a.startMs - b.startMs)

/** Cari start terdekat yang tidak bertabrakan di track (durasi dur, abaikan klip ignoreId). */
export function freeStart(track: Track, want: number, dur: number, ignoreId?: string): number {
  const others = sorted(track.clips.filter(c => c.id !== ignoreId))
  let start = Math.max(0, want)
  const overlaps = (s: number) => others.find(o => s < clipEnd(o) && s + dur > o.startMs)
  let guard = 0
  while (guard++ < 500) {
    const o = overlaps(start)
    if (!o) return start
    // pilih sisi terdekat: setelah o, atau sebelum o bila muat
    const after = clipEnd(o)
    const before = o.startMs - dur
    const prefBefore = before >= 0 && Math.abs(before - want) < Math.abs(after - want) && !overlaps(before)
    start = prefBefore ? before : after
  }
  return start
}

export function addClip(p: Project, trackId: string, clip: Clip): Project {
  return mapTrack(p, trackId, t => {
    const s = freeStart(t, clip.startMs, clipDur(clip))
    return { ...t, clips: sorted([...t.clips, { ...clip, startMs: s }]) }
  })
}

export function updateClip(p: Project, id: string, f: (c: Clip) => Clip): Project {
  return touch({ ...p, tracks: p.tracks.map(t => ({ ...t, clips: t.clips.map(c => (c.id === id ? f(c) : c)) })) })
}

export function removeClip(p: Project, id: string): Project {
  return touch({ ...p, tracks: p.tracks.map(t => ({ ...t, clips: t.clips.filter(c => c.id !== id) })) })
}

/** Ripple delete: hapus klip dan geser klip setelahnya di track yang sama ke kiri. */
export function rippleDelete(p: Project, id: string): Project {
  const tr = trackOf(p, id); const c = findClip(p, id)
  if (!tr || !c) return p
  const d = clipDur(c)
  return mapTrack(p, tr.id, t => ({
    ...t, clips: t.clips.filter(x => x.id !== id).map(x => (x.startMs >= clipEnd(c) ? { ...x, startMs: x.startMs - d } : x))
  }))
}

export function split(p: Project, id: string, at: number): Project {
  const tr = trackOf(p, id); const c = findClip(p, id)
  if (!tr || !c) return p
  if (at <= c.startMs + 30 || at >= clipEnd(c) - 30) return p
  const leftDur = at - c.startMs
  const cut = c.inMs + Math.round(leftDur * c.speed)
  const leftKf: Clip['keyframes'] = {}
  const rightKf: Clip['keyframes'] = {}
  for (const [k, list] of Object.entries(c.keyframes) as [keyof Clip['keyframes'], Keyframe[]][]) {
    if (!list || list.length === 0) continue
    const sortedKf = [...list].sort((a, b) => a.t - b.t)
    const v = valueAt(sortedKf, leftDur, sortedKf[0].v)
    // easing segmen yang dipotong diwarisi oleh keyframe batas di sisi kanan
    const seg = [...sortedKf].reverse().find(x => x.t <= leftDur) ?? sortedKf[0]
    const before = sortedKf.filter(x => x.t < leftDur)
    const after = sortedKf.filter(x => x.t > leftDur)
    leftKf[k] = [...before, { ...seg, t: leftDur, v }]
    rightKf[k] = [{ ...seg, t: 0, v }, ...after.map(x => ({ ...x, t: x.t - leftDur }))]
  }
  const left: Clip = { ...c, outMs: cut, keyframes: leftKf }
  const right: Clip = { ...c, id: uid('c_'), startMs: at, inMs: cut, transitionIn: null, fadeInMs: 0, keyframes: rightKf }
  return mapTrack(p, tr.id, t => ({ ...t, clips: sorted(t.clips.flatMap(x => (x.id === id ? [left, right] : [x]))) }))
}

export function duplicate(p: Project, id: string): Project {
  const tr = trackOf(p, id); const c = findClip(p, id)
  if (!tr || !c) return p
  const copy: Clip = { ...c, id: uid('c_'), startMs: clipEnd(c), transitionIn: null, groupId: null }
  return addClip(p, tr.id, copy)
}

export function moveClip(p: Project, id: string, newStart: number, toTrackId?: string): Project {
  const c = findClip(p, id); const from = trackOf(p, id)
  if (!c || !from) return p
  const dest = p.tracks.find(t => t.id === (toTrackId ?? from.id))!
  if (dest.locked || from.locked) return p
  const compatible = dest.kind === c.kind || (['video', 'image', 'overlay'].includes(dest.kind) && ['video', 'image', 'overlay', 'sticker'].includes(c.kind))
  if (!compatible) return p
  const s = freeStart(dest, newStart, clipDur(c), id)
  const moved = { ...c, startMs: s }
  return touch({
    ...p, tracks: p.tracks.map(t => {
      if (t.id === from.id && t.id === dest.id) return { ...t, clips: sorted(t.clips.map(x => (x.id === id ? moved : x))) }
      if (t.id === from.id) return { ...t, clips: t.clips.filter(x => x.id !== id) }
      if (t.id === dest.id) return { ...t, clips: sorted([...t.clips, moved]) }
      return t
    })
  })
}

/** Trim sisi kiri dengan delta (ms timeline). */
export function trimStart(p: Project, id: string, delta: number): Project {
  return updateClip(p, id, c => {
    const minD = -Math.round(c.inMs / c.speed)
    const maxD = clipDur(c) - 100
    const d = Math.min(maxD, Math.max(minD, delta))
    return { ...c, inMs: c.inMs + Math.round(d * c.speed), startMs: c.startMs + d }
  })
}
export function trimEnd(p: Project, id: string, delta: number): Project {
  return updateClip(p, id, c => {
    let out = c.outMs + Math.round(delta * c.speed)
    if (c.srcLenMs > 0 && c.kind !== 'image') out = Math.min(out, c.srcLenMs)
    return { ...c, outMs: Math.max(c.inMs + 100, out) }
  })
}

export function snap(p: Project, ms: number, playhead: number, thresholdMs: number, ignoreId?: string): number {
  const pts = [0, playhead, ...allClips(p).filter(c => c.id !== ignoreId).flatMap(c => [c.startMs, clipEnd(c)])]
  let best = ms, bd = thresholdMs + 1
  for (const pt of pts) { const d = Math.abs(pt - ms); if (d < bd) { bd = d; best = pt } }
  return bd <= thresholdMs ? best : ms
}

export function addTrack(p: Project, kind: TrackKind): Project {
  const n = p.tracks.filter(t => t.kind === kind).length + 1
  const t = newTrack(kind, n)
  // track baru (non-audio) di atas, audio di bawah
  const tracks = kind === 'audio' ? [...p.tracks, t] : [t, ...p.tracks]
  return touch({ ...p, tracks })
}
export function removeTrack(p: Project, id: string): Project { return touch({ ...p, tracks: p.tracks.filter(t => t.id !== id) }) }
export function updateTrack(p: Project, id: string, patch: Partial<Track>): Project {
  return touch({ ...p, tracks: p.tracks.map(t => (t.id === id ? { ...t, ...patch } : t)) })
}

export function groupClips(p: Project, ids: string[]): Project {
  const g = uid('g_')
  return touch({ ...p, tracks: p.tracks.map(t => ({ ...t, clips: t.clips.map(c => (ids.includes(c.id) ? { ...c, groupId: g } : c)) })) })
}
export function ungroup(p: Project, ids: string[]): Project {
  return touch({ ...p, tracks: p.tracks.map(t => ({ ...t, clips: t.clips.map(c => (ids.includes(c.id) ? { ...c, groupId: null } : c)) })) })
}
export const expandGroup = (p: Project, ids: string[]): string[] => {
  const groups = new Set(ids.map(i => findClip(p, i)?.groupId).filter(Boolean))
  return groups.size ? allClips(p).filter(c => ids.includes(c.id) || (c.groupId && groups.has(c.groupId))).map(c => c.id) : ids
}

/** Klip aktif pada waktu t, berurutan dari bawah (track terakhir) ke atas untuk compositing. */
export function activeClips(p: Project, t: number): { track: Track; clip: Clip }[] {
  const out: { track: Track; clip: Clip }[] = []
  for (let i = p.tracks.length - 1; i >= 0; i--) {
    const tr = p.tracks[i]
    if (tr.hidden) continue
    for (const c of tr.clips) if (t >= c.startMs && t < clipEnd(c)) out.push({ track: tr, clip: c })
  }
  return out
}

/** Undo/redo sederhana berbasis snapshot immutable. */
export class History<T> {
  private past: T[] = []
  private future: T[] = []
  constructor(public present: T, private limit = 200) {}
  push(next: T): T { this.past.push(this.present); if (this.past.length > this.limit) this.past.shift(); this.present = next; this.future = []; return next }
  undo(): T { const p = this.past.pop(); if (p !== undefined) { this.future.push(this.present); this.present = p } return this.present }
  redo(): T { const f = this.future.pop(); if (f !== undefined) { this.past.push(this.present); this.present = f } return this.present }
  /** Ganti present tanpa riwayat (untuk drag langsung); panggil commitFrom(base) saat selesai. */
  live(next: T) { this.present = next }
  commitFrom(base: T) { this.past.push(base); if (this.past.length > this.limit) this.past.shift(); this.future = [] }
  reset(v: T) { this.present = v; this.past = []; this.future = [] }
  get canUndo() { return this.past.length > 0 }
  get canRedo() { return this.future.length > 0 }
}

/** true bila rentang [start, start+dur) bertabrakan dengan klip di track. */
export function freeStart2(track: Track, start: number, dur: number): boolean {
  return track.clips.some(o => start < clipEnd(o) && start + dur > o.startMs)
}

const VISUAL = ['video', 'image', 'overlay', 'sticker']
/** Apakah klip jenis ini boleh berada di track jenis ini. */
export function trackAccepts(trackKind: TrackKind, clipKind: TrackKind): boolean {
  if (trackKind === clipKind) return true
  return VISUAL.includes(trackKind) && VISUAL.includes(clipKind) && trackKind !== 'sticker'
}

/** Pindahkan banyak klip sekaligus (delta ms), opsional primary ke track lain. Mengembalikan proyek baru. */
export function moveMany(base: Project, ids: string[], delta: number, primary?: string, destTrack?: string): Project {
  const clips = ids.map(id => ({ c: findClip(base, id)!, t: trackOf(base, id)! })).filter(x => x.c && x.t)
  if (clips.some(x => x.t.locked)) return base
  let q = clips.reduce((r, x) => removeClip(r, x.c.id), base)
  for (const { c, t } of clips) {
    let dest = t
    if (c.id === primary && destTrack) { const d = base.tracks.find(x => x.id === destTrack); if (d && !d.locked && trackAccepts(d.kind, c.kind)) dest = d }
    q = addClip(q, dest.id, { ...c, startMs: Math.max(0, c.startMs + delta) })
  }
  return q
}
