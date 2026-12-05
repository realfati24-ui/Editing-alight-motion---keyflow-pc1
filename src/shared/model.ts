// Model data Jayden Edit PC. Semua waktu dalam milidetik (ms). JSON-serializable.

export type TrackKind = 'video' | 'image' | 'audio' | 'text' | 'sticker' | 'overlay' | 'adjustment'
export type Easing = 'linear' | 'easeIn' | 'easeOut' | 'easeInOut' | 'bezier'
export type BlendMode = 'normal' | 'screen' | 'multiply' | 'overlay' | 'lighten' | 'darken' | 'difference'

export interface Keyframe {
  t: number            // ms relatif terhadap awal klip
  v: number
  easing: Easing       // easing menuju keyframe berikutnya
  bz: [number, number, number, number]
}

export type AnimProp =
  | 'x' | 'y' | 'scaleX' | 'scaleY' | 'rotation' | 'opacity' | 'anchorX' | 'anchorY' | 'blur' | 'volume'
  | `fx:${string}:${string}`   // parameter efek: fx:<fxId>:<paramKey>

export interface FxInstance { id: string; type: string; enabled: boolean; params: Record<string, number> }
export interface TransitionSpec { type: string; durMs: number; intensity: number; direction: 'left' | 'right' | 'up' | 'down' }

export interface Clip {
  id: string
  kind: TrackKind
  name: string
  src: string               // path file di disk ('' untuk teks/shape/adjustment)
  srcLenMs: number          // 0 = tak terbatas (gambar/teks)
  startMs: number           // posisi di timeline
  inMs: number              // titik masuk di sumber
  outMs: number             // titik keluar di sumber
  speed: number
  volume: number
  fadeInMs: number
  fadeOutMs: number
  muted: boolean
  // transform (koordinat piksel project, pusat = (0,0))
  x: number; y: number
  scaleX: number; scaleY: number
  rotation: number          // derajat
  opacity: number           // 0..1
  anchorX: number; anchorY: number
  blend: BlendMode
  // teks
  text: string
  font: string; fontSize: number; color: string; bold: boolean; italic: boolean; underline: boolean
  align: 'left' | 'center' | 'right'
  letterSpacing: number; strokeColor: string; strokeWidth: number
  shadow: boolean; glow: boolean; bgColor: string
  textAnim: 'none' | 'fade' | 'slideUp' | 'typewriter' | 'pop'
  // shape/sticker
  shape: 'rect' | 'ellipse' | 'triangle' | 'star' | 'line' | ''
  fill: string
  // adjustment
  brightness: number; contrast: number; saturation: number; hue: number
  effects: FxInstance[]
  transitionIn: TransitionSpec | null
  keyframes: Partial<Record<AnimProp, Keyframe[]>>
  beats: number[]           // ms dalam waktu sumber
  groupId: string | null
}

export interface Track {
  id: string
  name: string
  kind: TrackKind
  locked: boolean
  hidden: boolean
  muted: boolean
  solo: boolean
  clips: Clip[]
}

export interface MediaRef {
  id: string; path: string; proxy: string | null; name: string; kind: 'video' | 'image' | 'audio'
  durationMs: number; width: number; height: number; fps: number; hasAudio: boolean; sizeBytes: number
  favorite: boolean; thumb: string; addedAt: number; codec: string
}

export interface Project {
  id: string
  name: string
  width: number
  height: number
  fps: number
  bg: string
  tracks: Track[]
  media: MediaRef[]
  version: number
  updatedAt: number
}

let counter = 0
export function uid(prefix = ''): string {
  counter++
  return prefix + Math.random().toString(36).slice(2, 8) + counter.toString(36)
}

export function newClip(kind: TrackKind, partial: Partial<Clip> = {}): Clip {
  return {
    id: uid('c_'), kind, name: '', src: '', srcLenMs: 0, startMs: 0, inMs: 0, outMs: 3000,
    speed: 1, volume: 1, fadeInMs: 0, fadeOutMs: 0, muted: false,
    x: 0, y: 0, scaleX: 1, scaleY: 1, rotation: 0, opacity: 1, anchorX: 0, anchorY: 0, blend: 'normal',
    text: '', font: 'Segoe UI', fontSize: 96, color: '#ffffff', bold: true, italic: false, underline: false,
    align: 'center', letterSpacing: 0, strokeColor: '#000000', strokeWidth: 0, shadow: false, glow: false,
    bgColor: '', textAnim: 'none', shape: '', fill: '#168CFF',
    brightness: 0, contrast: 0, saturation: 0, hue: 0,
    effects: [], transitionIn: null, keyframes: {}, beats: [], groupId: null,
    ...partial
  }
}

export function clipDur(c: Clip): number {
  return Math.max(1, Math.round((c.outMs - c.inMs) / c.speed))
}
export function clipEnd(c: Clip): number { return c.startMs + clipDur(c) }

export const TRACK_LABEL: Record<TrackKind, string> = {
  video: 'Video', image: 'Gambar', audio: 'Audio', text: 'Teks', sticker: 'Stiker', overlay: 'Overlay', adjustment: 'Adjustment'
}

export function newTrack(kind: TrackKind, n: number): Track {
  return { id: uid('t_'), name: `${TRACK_LABEL[kind]} ${n}`, kind, locked: false, hidden: false, muted: false, solo: false, clips: [] }
}

export function newProject(name = 'Project 001', width = 1920, height = 1080, fps = 30, bg = '#000000'): Project {
  return {
    id: uid('p_'), name, width, height, fps, bg, version: 1, updatedAt: Date.now(), media: [],
    tracks: [
      newTrack('text', 1), newTrack('overlay', 1), newTrack('video', 2), newTrack('video', 1),
      newTrack('audio', 1), newTrack('audio', 2)
    ]
  }
}

export const ASPECT_PRESETS: Record<string, [number, number]> = {
  '16:9': [16, 9], '9:16': [9, 16], '1:1': [1, 1], '4:3': [4, 3], '21:9': [21, 9]
}
export const RES_PRESETS: Record<string, number> = { '720p': 720, '1080p': 1080, '1440p': 1440, '4K': 2160 }

/** Hitung width/height dari rasio dan tinggi sisi pendek (genap). */
export function sizeFor(aspect: string, res: string): [number, number] {
  const [aw, ah] = ASPECT_PRESETS[aspect] ?? [16, 9]
  const short = RES_PRESETS[res] ?? 1080
  const even = (n: number) => Math.round(n / 2) * 2
  return aw >= ah ? [even(short * aw / ah), short] : [short, even(short * ah / aw)]
}
