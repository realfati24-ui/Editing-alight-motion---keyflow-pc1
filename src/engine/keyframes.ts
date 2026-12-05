import type { Clip, Keyframe, AnimProp, Easing } from '../shared/model'

export function bezier(x1: number, y1: number, x2: number, y2: number, p: number): number {
  const f = (a: number, b: number, s: number) => { const u = 1 - s; return 3 * u * u * s * a + 3 * u * s * s * b + s * s * s }
  let lo = 0, hi = 1
  for (let i = 0; i < 24; i++) { const m = (lo + hi) / 2; if (f(x1, x2, m) < p) lo = m; else hi = m }
  return f(y1, y2, (lo + hi) / 2)
}

export function ease(e: Easing, bz: [number, number, number, number], p: number): number {
  switch (e) {
    case 'linear': return p
    case 'easeIn': return bezier(0.42, 0, 1, 1, p)
    case 'easeOut': return bezier(0, 0, 0.58, 1, p)
    case 'easeInOut': return bezier(0.42, 0, 0.58, 1, p)
    case 'bezier': return bezier(bz[0], bz[1], bz[2], bz[3], p)
  }
}

/** Nilai properti pada waktu t (ms relatif klip). */
export function valueAt(kfs: Keyframe[] | undefined, t: number, fallback: number): number {
  if (!kfs || kfs.length === 0) return fallback
  const k = kfs.length > 1 ? [...kfs].sort((a, b) => a.t - b.t) : kfs
  if (t <= k[0].t) return k[0].v
  if (t >= k[k.length - 1].t) return k[k.length - 1].v
  let i = 0
  while (i < k.length - 2 && t >= k[i + 1].t) i++
  const a = k[i], b = k[i + 1]
  const p = (t - a.t) / Math.max(1, b.t - a.t)
  return a.v + (b.v - a.v) * ease(a.easing, a.bz, p)
}

export function upsert(list: Keyframe[] | undefined, kf: Keyframe): Keyframe[] {
  return [...(list ?? []).filter(k => k.t !== kf.t), kf].sort((a, b) => a.t - b.t)
}
export function removeNear(list: Keyframe[] | undefined, t: number, tol = 60): Keyframe[] {
  return (list ?? []).filter(k => Math.abs(k.t - t) > tol)
}
export function nearest(list: Keyframe[] | undefined, t: number, tol = 60): Keyframe | undefined {
  let best: Keyframe | undefined
  for (const k of list ?? []) if (Math.abs(k.t - t) <= tol && (!best || Math.abs(k.t - t) < Math.abs(best.t - t))) best = k
  return best
}

export const ANIM_PROPS: AnimProp[] = ['x', 'y', 'scaleX', 'scaleY', 'rotation', 'opacity', 'anchorX', 'anchorY', 'blur', 'volume']

export const isFxProp = (p: string): p is `fx:${string}:${string}` => p.startsWith('fx:')
export function parseFxProp(p: string): { id: string; key: string } { const [, id, key] = p.split(':'); return { id, key } }

export function baseValue(c: Clip, p: AnimProp): number {
  if (isFxProp(p)) { const { id, key } = parseFxProp(p); return c.effects.find(f => f.id === id)?.params[key] ?? 0 }
  if (p === 'blur') return 0
  return (c as any)[p] as number
}

/** Nilai properti apa pun (termasuk parameter efek) pada waktu timeline tMs. */
export function propValue(c: Clip, p: AnimProp, tMs: number): number {
  if (isFxProp(p)) return valueAt(c.keyframes[p], tMs - c.startMs, baseValue(c, p))
  return (resolve(c, tMs) as any)[p]
}

/** Salinan efek dengan parameter yang sudah dianimasikan pada tMs. */
export function fxAt(c: Clip, tMs: number) {
  return c.effects.map(f => {
    let params = f.params
    for (const key of Object.keys(f.params)) {
      const kfs = c.keyframes[`fx:${f.id}:${key}` as AnimProp]
      if (kfs && kfs.length) { if (params === f.params) params = { ...f.params }; params[key] = valueAt(kfs, tMs - c.startMs, f.params[key]) }
    }
    return params === f.params ? f : { ...f, params }
  })
}

export interface Resolved {
  x: number; y: number; scaleX: number; scaleY: number; rotation: number; opacity: number
  anchorX: number; anchorY: number; blur: number; volume: number
}

/** Semua properti teranimasi pada waktu timeline tMs. */
export function resolve(c: Clip, tMs: number): Resolved {
  const t = tMs - c.startMs
  const g = (p: AnimProp) => valueAt(c.keyframes[p], t, baseValue(c, p))
  return {
    x: g('x'), y: g('y'), scaleX: g('scaleX'), scaleY: g('scaleY'), rotation: g('rotation'),
    opacity: Math.min(1, Math.max(0, g('opacity'))), anchorX: g('anchorX'), anchorY: g('anchorY'),
    blur: Math.max(0, g('blur')), volume: Math.max(0, g('volume'))
  }
}

export const KEYFRAME_PRESETS: Record<string, { label: string; build: (durMs: number) => Partial<Record<AnimProp, Keyframe[]>> }> = {
  fadeIn: { label: 'Fade In', build: d => ({ opacity: [kf(0, 0, 'easeOut'), kf(Math.min(600, d), 1)] }) },
  fadeOut: { label: 'Fade Out', build: d => ({ opacity: [kf(Math.max(0, d - 600), 1, 'easeIn'), kf(d, 0)] }) },
  zoomIn: { label: 'Zoom In', build: d => ({ scaleX: [kf(0, 1, 'easeInOut'), kf(d, 1.3)], scaleY: [kf(0, 1, 'easeInOut'), kf(d, 1.3)] }) },
  popIn: { label: 'Pop In', build: () => ({ scaleX: [kf(0, 0, 'easeOut'), kf(250, 1.15, 'easeInOut'), kf(400, 1)], scaleY: [kf(0, 0, 'easeOut'), kf(250, 1.15, 'easeInOut'), kf(400, 1)] }) },
  slideUp: { label: 'Slide Up', build: () => ({ y: [kf(0, 200, 'easeOut'), kf(500, 0)], opacity: [kf(0, 0, 'easeOut'), kf(500, 1)] }) },
  spin: { label: 'Spin', build: d => ({ rotation: [kf(0, 0, 'linear'), kf(d, 360)] }) },
  shake: { label: 'Camera Shake', build: d => {
    const xs: Keyframe[] = [], ys: Keyframe[] = []
    for (let t = 0; t <= d; t += 60) { xs.push(kf(t, Math.sin(t * 0.37) * 18, 'linear')); ys.push(kf(t, Math.cos(t * 0.51) * 14, 'linear')) }
    return { x: xs, y: ys }
  } }
}

export function kf(t: number, v: number, easing: Easing = 'linear'): Keyframe {
  return { t, v, easing, bz: [0.25, 0.1, 0.25, 1] }
}
