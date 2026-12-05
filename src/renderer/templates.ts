import { Clip, TrackKind, newClip, clipDur } from '../shared/model'
import { kf, KEYFRAME_PRESETS } from '../engine/keyframes'
import { newFx } from '../engine/effects'

export interface TemplateDef { id: string; category: string; name: string; desc: string; durMs: number; build: (at: number, beats: number[]) => { kind: TrackKind; clip: Clip }[] }

const txt = (at: number, dur: number, text: string, p: Partial<Clip> = {}) => ({ kind: 'text' as TrackKind, clip: newClip('text', { text, startMs: at, outMs: dur, fontSize: 110, textAnim: 'pop', glow: true, color: '#ffffff', ...p }) })
const shape = (at: number, dur: number, shape: Clip['shape'], p: Partial<Clip> = {}) => ({ kind: 'overlay' as TrackKind, clip: newClip('overlay', { shape, startMs: at, outMs: dur, fill: '#168CFF', ...p }) })
const adj = (at: number, dur: number, p: Partial<Clip> = {}, fx: [string, Record<string, number>?][] = []) => ({
  kind: 'adjustment' as TrackKind,
  clip: newClip('adjustment', { startMs: at, outMs: dur, name: 'Adjustment', effects: fx.map(([t, pr]) => { const f = newFx(t); if (pr) f.params = { ...f.params, ...pr }; return f }), ...p })
})
const withKf = (c: Clip, preset: keyof typeof KEYFRAME_PRESETS): Clip => ({ ...c, keyframes: { ...c.keyframes, ...KEYFRAME_PRESETS[preset].build(clipDur(c)) } })

export const TEMPLATES: TemplateDef[] = [
  { id: 'anime', category: 'Anime Edit', name: 'Anime Vibe', desc: 'Warna jenuh, glow lembut, judul pop.', durMs: 5000, build: at => [
    adj(at, 5000, {}, [['saturation', { v: 0.35 }], ['contrast', { v: 0.15 }], ['glow', { intensity: 0.5, radius: 24 }]]),
    { kind: 'text', clip: withKf(txt(at, 5000, 'ANIME EDIT', { strokeWidth: 8, strokeColor: '#0b3a8c' }).clip, 'popIn') }] },
  { id: 'amv', category: 'AMV', name: 'AMV Pulse', desc: 'Bloom + chromatic aberration.', durMs: 5000, build: at => [
    adj(at, 5000, {}, [['bloom', { intensity: 0.8, radius: 30 }], ['chromatic', { amount: 6 }]]),
    { kind: 'text', clip: withKf(txt(at + 300, 4000, 'AMV', { fontSize: 160 }).clip, 'slideUp') }] },
  { id: 'velocity', category: 'Velocity', name: 'Velocity Zoom', desc: 'Zoom blur cepat + flash.', durMs: 4000, build: at => [
    adj(at, 4000, {}, [['zoomBlur', { amount: 0.2 }]]),
    { kind: 'text', clip: { ...txt(at, 4000, 'VELOCITY', { fontSize: 140, textAnim: 'none' }).clip, keyframes: { scaleX: [kf(0, 0.6, 'easeOut'), kf(400, 1.2, 'easeInOut'), kf(800, 1)], scaleY: [kf(0, 0.6, 'easeOut'), kf(400, 1.2, 'easeInOut'), kf(800, 1)] } } },
    shape(at, 500, 'ellipse', { fill: '#ffffff', keyframes: { scaleX: [kf(0, 0.2, 'easeOut'), kf(500, 8)], scaleY: [kf(0, 0.2, 'easeOut'), kf(500, 8)], opacity: [kf(0, 0.9, 'easeIn'), kf(500, 0)] } })] },
  { id: 'beatsync', category: 'Beat Sync', name: 'Beat Flash', desc: 'Kilat putih di setiap beat audio.', durMs: 8000, build: (at, beats) => {
    const bs = (beats.length ? beats : Array.from({ length: 12 }, (_, i) => i * 500)).filter(b => b < 12000).slice(0, 40)
    return bs.map(b => shape(at + b, 160, 'rect', { fill: '#ffffff', scaleX: 20, scaleY: 12, blend: 'screen', keyframes: { opacity: [kf(0, 0.8, 'easeOut'), kf(160, 0)] } }))
  } },
  { id: 'cinematic', category: 'Cinematic', name: 'Letterbox Film', desc: 'Bar sinematik, vignette, warna teal-orange.', durMs: 6000, build: at => [
    adj(at, 6000, {}, [['lookPreset', { preset: 1 }], ['vignette', { amount: 0.55, size: 0.75 }]]),
    shape(at, 6000, 'rect', { fill: '#000', scaleX: 20, scaleY: 1.3, y: -480, keyframes: { y: [kf(0, -700, 'easeOut'), kf(700, -480)] } }),
    shape(at, 6000, 'rect', { fill: '#000', scaleX: 20, scaleY: 1.3, y: 480, keyframes: { y: [kf(0, 700, 'easeOut'), kf(700, 480)] } }),
    { kind: 'text', clip: withKf(txt(at + 600, 4500, 'CINEMATIC', { fontSize: 90, letterSpacing: 18, bold: false, textAnim: 'fade', glow: false }).clip, 'fadeIn') }] },
  { id: 'gaming', category: 'Gaming', name: 'Glitch Game', desc: 'Glitch + RGB split, teks bergetar.', durMs: 4000, build: at => [
    adj(at, 4000, {}, [['glitch', { intensity: 0.5 }], ['rgbSplit', { amount: 8 }]]),
    { kind: 'text', clip: withKf(txt(at, 4000, 'GAME ON', { fontSize: 150, color: '#4debff', textAnim: 'none' }).clip, 'shake') }] },
  { id: 'aesthetic', category: 'Aesthetic', name: 'Soft Aesthetic', desc: 'Warna hangat, grain, vignette halus.', durMs: 6000, build: at => [
    adj(at, 6000, {}, [['lookPreset', { preset: 5 }], ['noise', { amount: 0.2 }], ['vignette', { amount: 0.4, size: 0.9 }]]),
    { kind: 'text', clip: txt(at + 400, 5000, 'soft memories', { fontSize: 100, italic: true, bold: false, textAnim: 'fade', letterSpacing: 6 }).clip }] },
  { id: 'travel', category: 'Travel', name: 'Travel Diary', desc: 'Warna cerah + judul geser naik.', durMs: 5000, build: at => [
    adj(at, 5000, {}, [['lookPreset', { preset: 4 }], ['saturation', { v: 0.25 }]]),
    { kind: 'text', clip: withKf(txt(at, 5000, 'Travel Diary', { fontSize: 120, textAnim: 'none' }).clip, 'slideUp') },
    shape(at + 300, 4500, 'line', { y: 90, fill: '#ffffff', keyframes: { scaleX: [kf(0, 0, 'easeOut'), kf(700, 1)] } })] },
  { id: 'social', category: 'Social Media', name: 'Follow Banner', desc: 'Banner bawah ala sosial media.', durMs: 5000, build: at => [
    shape(at, 5000, 'rect', { fill: '#168CFF', scaleX: 4, scaleY: 0.5, y: 400, keyframes: { y: [kf(0, 700, 'easeOut'), kf(500, 400)] } }),
    { kind: 'text', clip: txt(at + 200, 4600, 'Follow @jaydenedit', { fontSize: 56, y: 400, glow: false }).clip }] },
  { id: 'intro', category: 'Intro', name: 'Logo Intro', desc: 'Judul besar dengan bintang berputar + flash.', durMs: 4000, build: at => [
    shape(at, 4000, 'star', { fill: '#4debff', scaleX: 1.6, scaleY: 1.6, keyframes: { rotation: [kf(0, 0, 'linear'), kf(4000, 360)], opacity: [kf(0, 0, 'easeOut'), kf(600, 0.5)] } }),
    { kind: 'text', clip: withKf(txt(at + 300, 3500, 'JAYDEN EDIT', { fontSize: 150 }).clip, 'popIn') },
    shape(at, 400, 'rect', { fill: '#ffffff', scaleX: 20, scaleY: 12, keyframes: { opacity: [kf(0, 1, 'easeOut'), kf(400, 0)] } })] },
  { id: 'outro', category: 'Outro', name: 'Thanks For Watching', desc: 'Terima kasih + tombol subscribe.', durMs: 5000, build: at => [
    { kind: 'text', clip: { ...txt(at, 5000, 'Terima kasih\nsudah menonton!', { fontSize: 100, textAnim: 'none' }).clip, keyframes: { opacity: [kf(0, 0, 'easeOut'), kf(700, 1, 'linear'), kf(4300, 1, 'easeIn'), kf(5000, 0)] } } },
    shape(at + 900, 4000, 'rect', { fill: '#ff3355', scaleX: 1.6, scaleY: 0.45, y: 300, keyframes: { scaleX: [kf(0, 0, 'easeOut'), kf(400, 1.6)] } }),
    { kind: 'text', clip: txt(at + 1100, 3800, 'SUBSCRIBE', { fontSize: 46, y: 300, glow: false }).clip }] }
]
export const TEMPLATE_CATEGORIES = [...new Set(TEMPLATES.map(t => t.category))]
