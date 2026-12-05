import assert from 'node:assert/strict'
import { newClip, newProject, clipDur, clipEnd, sizeFor } from '../src/shared/model'
import { valueAt, kf, resolve, bezier, fxAt, propValue } from '../src/engine/keyframes'
import { newFx } from '../src/engine/effects'
import * as T from '../src/engine/timeline'
import { serializeProject, parseProject } from '../src/engine/serialize'

let n = 0
const test = (name: string, fn: () => void) => { fn(); n++; console.log('  ok  ' + name) }

test('sizeFor presets', () => {
  assert.deepEqual(sizeFor('16:9', '1080p'), [1920, 1080])
  assert.deepEqual(sizeFor('9:16', '1080p'), [1080, 1920])
  assert.deepEqual(sizeFor('16:9', '4K'), [3840, 2160])
  assert.deepEqual(sizeFor('1:1', '720p'), [720, 720])
})

test('keyframe linear + clamp', () => {
  const k = [kf(0, 0), kf(1000, 100)]
  assert.equal(valueAt(k, -50, 7), 0)
  assert.equal(valueAt(k, 500, 7), 50)
  assert.equal(valueAt(k, 2000, 7), 100)
  assert.equal(valueAt(undefined, 10, 7), 7)
})

test('bezier endpoints & easeInOut symmetry', () => {
  assert.ok(Math.abs(bezier(0.42, 0, 0.58, 1, 0)) < 1e-3)
  assert.ok(Math.abs(bezier(0.42, 0, 0.58, 1, 1) - 1) < 1e-3)
  assert.ok(Math.abs(bezier(0.42, 0, 0.58, 1, 0.5) - 0.5) < 1e-2)
})

test('resolve uses keyframes relative to clip start', () => {
  const c = newClip('image', { startMs: 2000, outMs: 2000, keyframes: { opacity: [kf(0, 0), kf(1000, 1)] } })
  assert.equal(resolve(c, 2000).opacity, 0)
  assert.ok(Math.abs(resolve(c, 2500).opacity - 0.5) < 1e-6)
})

test('addClip avoids overlap on same track', () => {
  let p = newProject(); const tid = p.tracks.find(t => t.kind === 'video')!.id
  p = T.addClip(p, tid, newClip('video', { startMs: 0, outMs: 3000 }))
  p = T.addClip(p, tid, newClip('video', { startMs: 1000, outMs: 2000 }))
  const cs = p.tracks.find(t => t.id === tid)!.clips
  assert.equal(cs.length, 2)
  assert.ok(cs[1].startMs >= clipEnd(cs[0]))
})

test('split preserves total duration & keyframes', () => {
  let p = newProject(); const tid = p.tracks.find(t => t.kind === 'video')!.id
  const c = newClip('video', { startMs: 0, outMs: 4000, srcLenMs: 10000, keyframes: { x: [kf(0, 0), kf(4000, 400)] } })
  p = T.addClip(p, tid, c)
  p = T.split(p, c.id, 1500)
  const cs = p.tracks.find(t => t.id === tid)!.clips
  assert.equal(cs.length, 2)
  assert.equal(clipDur(cs[0]) + clipDur(cs[1]), 4000)
  assert.equal(cs[1].startMs, 1500)
  assert.equal(cs[1].inMs, 1500)
  assert.equal(cs[1].keyframes.x![0].t, 0)
})

test('split with speed 2x maps source correctly', () => {
  let p = newProject(); const tid = p.tracks.find(t => t.kind === 'video')!.id
  const c = newClip('video', { startMs: 0, outMs: 4000, speed: 2, srcLenMs: 4000 })
  p = T.addClip(p, tid, c)           // dur 2000
  p = T.split(p, c.id, 500)
  const cs = p.tracks.find(t => t.id === tid)!.clips
  assert.equal(cs[0].outMs, 1000); assert.equal(cs[1].inMs, 1000)
})

test('trim clamps to source length', () => {
  let p = newProject(); const tid = p.tracks.find(t => t.kind === 'video')!.id
  const c = newClip('video', { startMs: 0, inMs: 0, outMs: 3000, srcLenMs: 5000 })
  p = T.addClip(p, tid, c)
  p = T.trimEnd(p, c.id, 9999)
  assert.equal(T.findClip(p, c.id)!.outMs, 5000)
  p = T.trimStart(p, c.id, 1000)
  const t = T.findClip(p, c.id)!
  assert.equal(t.inMs, 1000); assert.equal(t.startMs, 1000)
})

test('ripple delete shifts later clips', () => {
  let p = newProject(); const tid = p.tracks.find(t => t.kind === 'video')!.id
  const a = newClip('video', { outMs: 2000 }), b = newClip('video', { outMs: 2000 }), d = newClip('video', { outMs: 2000 })
  p = T.addClip(p, tid, { ...a, startMs: 0 }); p = T.addClip(p, tid, { ...b, startMs: 2000 }); p = T.addClip(p, tid, { ...d, startMs: 4000 })
  p = T.rippleDelete(p, b.id)
  assert.equal(T.findClip(p, d.id)!.startMs, 2000)
  assert.equal(T.findClip(p, b.id), undefined)
})

test('move across tracks & lock respected', () => {
  let p = newProject(); const vids = p.tracks.filter(t => t.kind === 'video')
  const c = newClip('video', { outMs: 2000 })
  p = T.addClip(p, vids[0].id, c)
  p = T.moveClip(p, c.id, 500, vids[1].id)
  assert.equal(T.trackOf(p, c.id)!.id, vids[1].id)
  p = T.updateTrack(p, vids[1].id, { locked: true })
  const q = T.moveClip(p, c.id, 9000, vids[0].id)
  assert.equal(T.trackOf(q, c.id)!.id, vids[1].id)
  const audio = p.tracks.find(t => t.kind === 'audio')!
  const r = T.moveClip(T.updateTrack(p, vids[1].id, { locked: false }), c.id, 0, audio.id)
  assert.equal(T.trackOf(r, c.id)!.kind, 'video') // video tidak boleh pindah ke track audio
})

test('snap to edges & playhead', () => {
  let p = newProject(); const tid = p.tracks.find(t => t.kind === 'video')!.id
  p = T.addClip(p, tid, newClip('video', { startMs: 1000, outMs: 2000 }))
  assert.equal(T.snap(p, 2960, 5000, 100), 3000)
  assert.equal(T.snap(p, 4950, 5000, 100), 5000)
  assert.equal(T.snap(p, 3500, 5000, 100), 3500)
})

test('group expands selection', () => {
  let p = newProject(); const tid = p.tracks.find(t => t.kind === 'video')!.id
  const a = newClip('video', { startMs: 0, outMs: 1000 }), b = newClip('video', { startMs: 1000, outMs: 1000 })
  p = T.addClip(p, tid, a); p = T.addClip(p, tid, b)
  p = T.groupClips(p, [a.id, b.id])
  assert.deepEqual(new Set(T.expandGroup(p, [a.id])), new Set([a.id, b.id]))
})

test('activeClips order bottom->top', () => {
  let p = newProject(); const v = p.tracks.filter(t => t.kind === 'video')
  const lo = newClip('video', { outMs: 2000 }), hi = newClip('video', { outMs: 2000 })
  p = T.addClip(p, v[0].id, hi) // v[0] = track atas
  p = T.addClip(p, v[1].id, lo)
  const act = T.activeClips(p, 500)
  assert.equal(act[0].clip.id, lo.id); assert.equal(act[1].clip.id, hi.id)
})

test('undo/redo history', () => {
  const h = new T.History(newProject('A'))
  h.push(newProject('B')); h.push(newProject('C'))
  assert.equal(h.undo().name, 'B'); assert.equal(h.undo().name, 'A')
  assert.equal(h.redo().name, 'B')
  h.push(newProject('D')); assert.equal(h.canRedo, false)
})

test('serialize round-trip & old project fills defaults', () => {
  let p = newProject('Roundtrip', 1280, 720, 24); const tid = p.tracks[0].id
  p = T.addClip(p, tid, newClip('text', { text: 'Halo', keyframes: { opacity: [kf(0, 0), kf(500, 1, 'easeInOut')] } }))
  const q = parseProject(serializeProject(p))
  assert.deepEqual(q.tracks[0].clips[0].keyframes, p.tracks[0].clips[0].keyframes)
  assert.equal(q.width, 1280)
  const old = JSON.stringify({ format: 'jayden-edit-project', version: 1, project: { name: 'Lama', tracks: [{ id: 't', kind: 'text', name: 'x', clips: [{ id: 'c', kind: 'text', text: 'hi' }] }] } })
  const o = parseProject(old)
  assert.equal(o.tracks[0].clips[0].opacity, 1); assert.equal(o.fps, 30)
  assert.throws(() => parseProject('{bad'))
  assert.throws(() => parseProject('{"a":1}'))
})

test('moveMany moves group together, respects lock & non-selected obstacles', () => {
  let p = newProject(); const tid = p.tracks.find(t => t.kind === 'video')!.id
  const a = newClip('video', { startMs: 0, outMs: 1000 }), b = newClip('video', { startMs: 1000, outMs: 1000 }), o = newClip('video', { startMs: 5000, outMs: 1000 })
  p = T.addClip(p, tid, a); p = T.addClip(p, tid, b); p = T.addClip(p, tid, o)
  const q = T.moveMany(p, [a.id, b.id], 2000)
  assert.equal(T.findClip(q, a.id)!.startMs, 2000); assert.equal(T.findClip(q, b.id)!.startMs, 3000)
  const r = T.moveMany(p, [a.id, b.id], -500); assert.equal(T.findClip(r, a.id)!.startMs, 0) // dijepit di 0
  const locked = T.updateTrack(p, tid, { locked: true }); assert.equal(T.moveMany(locked, [a.id], 100), locked)
})

test('trackAccepts rules', () => {
  assert.ok(T.trackAccepts('video', 'image')); assert.ok(T.trackAccepts('overlay', 'video'))
  assert.ok(!T.trackAccepts('audio', 'video')); assert.ok(!T.trackAccepts('text', 'video')); assert.ok(T.trackAccepts('audio', 'audio'))
})

test('effect parameter keyframes animate params (fxAt / propValue)', () => {
  const fx = newFx('gaussianBlur'); const c = newClip('image', { startMs: 1000, outMs: 2000, effects: [fx], keyframes: { [`fx:${fx.id}:radius`]: [kf(0, 0), kf(1000, 20)] } as any })
  assert.equal(fxAt(c, 1000)[0].params.radius, 0)
  assert.ok(Math.abs(fxAt(c, 1500)[0].params.radius - 10) < 1e-6)
  assert.equal(propValue(c, `fx:${fx.id}:radius` as any, 2000), 20)
  const plain = newClip('image', { effects: [newFx('glow')] }); assert.equal(fxAt(plain, 0)[0], plain.effects[0]) // tanpa keyframe: instance sama
})

test('split keeps effect-param keyframes continuous', () => {
  let p = newProject(); const tid = p.tracks.find(t => t.kind === 'video')!.id; const fx = newFx('glow')
  const c = newClip('video', { startMs: 0, outMs: 4000, srcLenMs: 4000, effects: [fx], keyframes: { [`fx:${fx.id}:intensity`]: [kf(0, 0), kf(4000, 2)] } as any })
  p = T.addClip(p, tid, c); p = T.split(p, c.id, 2000)
  const [l, r] = p.tracks.find(t => t.id === tid)!.clips; const key = `fx:${fx.id}:intensity` as any
  assert.ok(Math.abs(propValue(l, key, 2000 - 1) - 1) < 0.01); assert.ok(Math.abs(propValue(r, key, 2000) - 1) < 1e-6)
})

console.log(`\n${n} test lulus`)
