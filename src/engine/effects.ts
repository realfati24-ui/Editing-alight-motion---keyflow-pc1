import type { FxInstance } from '../shared/model'
import { uid } from '../shared/model'

export interface ParamDef { key: string; label: string; min: number; max: number; step: number; def: number }
export interface FxDef { type: string; label: string; category: 'Blur' | 'Lighting' | 'Distortion' | 'Stylize' | 'Color'; params: ParamDef[] }

const P = (key: string, label: string, min: number, max: number, step: number, def: number): ParamDef => ({ key, label, min, max, step, def })

export const FX_DEFS: FxDef[] = [
  { type: 'gaussianBlur', label: 'Gaussian Blur', category: 'Blur', params: [P('radius', 'Radius', 0, 60, 0.5, 8)] },
  { type: 'motionBlur', label: 'Motion Blur', category: 'Blur', params: [P('length', 'Panjang', 0, 120, 1, 30), P('angle', 'Sudut', 0, 360, 1, 0)] },
  { type: 'zoomBlur', label: 'Zoom Blur', category: 'Blur', params: [P('amount', 'Jumlah', 0, 0.5, 0.01, 0.12)] },
  { type: 'radialBlur', label: 'Radial Blur', category: 'Blur', params: [P('angle', 'Sudut', 0, 30, 0.5, 6)] },
  { type: 'glow', label: 'Glow', category: 'Lighting', params: [P('intensity', 'Intensitas', 0, 2, 0.05, 0.8), P('radius', 'Radius', 1, 80, 1, 20)] },
  { type: 'bloom', label: 'Bloom', category: 'Lighting', params: [P('intensity', 'Intensitas', 0, 2, 0.05, 0.7), P('radius', 'Radius', 1, 80, 1, 30)] },
  { type: 'exposure', label: 'Exposure', category: 'Lighting', params: [P('ev', 'EV', -3, 3, 0.05, 0.5)] },
  { type: 'lensFlare', label: 'Lens Flare', category: 'Lighting', params: [P('x', 'Posisi X', -1, 1, 0.01, -0.5), P('y', 'Posisi Y', -1, 1, 0.01, -0.5), P('intensity', 'Intensitas', 0, 1.5, 0.05, 0.8)] },
  { type: 'lightRays', label: 'Light Rays', category: 'Lighting', params: [P('intensity', 'Intensitas', 0, 1, 0.02, 0.35), P('angle', 'Sudut', 0, 360, 1, 35)] },
  { type: 'waveWarp', label: 'Wave Warp', category: 'Distortion', params: [P('amp', 'Amplitudo', 0, 80, 1, 14), P('freq', 'Frekuensi', 0.5, 30, 0.5, 6), P('speed', 'Kecepatan', 0, 10, 0.1, 2)] },
  { type: 'ripple', label: 'Ripple', category: 'Distortion', params: [P('amp', 'Amplitudo', 0, 60, 1, 10), P('freq', 'Frekuensi', 0.5, 30, 0.5, 8), P('speed', 'Kecepatan', 0, 10, 0.1, 3)] },
  { type: 'displacement', label: 'Displacement', category: 'Distortion', params: [P('amount', 'Jumlah', 0, 120, 1, 30), P('block', 'Blok', 8, 200, 2, 48)] },
  { type: 'rgbSplit', label: 'RGB Split', category: 'Distortion', params: [P('amount', 'Jarak', 0, 60, 0.5, 8), P('angle', 'Sudut', 0, 360, 1, 0)] },
  { type: 'chromatic', label: 'Chromatic Aberration', category: 'Distortion', params: [P('amount', 'Jumlah', 0, 40, 0.5, 6)] },
  { type: 'glitch', label: 'Glitch', category: 'Stylize', params: [P('intensity', 'Intensitas', 0, 1, 0.02, 0.5)] },
  { type: 'pixelate', label: 'Pixelate', category: 'Stylize', params: [P('size', 'Ukuran', 2, 80, 1, 12)] },
  { type: 'mosaic', label: 'Mosaic', category: 'Stylize', params: [P('size', 'Ukuran', 6, 120, 1, 32)] },
  { type: 'sharpen', label: 'Sharpen', category: 'Stylize', params: [P('amount', 'Jumlah', 0, 2, 0.05, 0.6)] },
  { type: 'noise', label: 'Noise', category: 'Stylize', params: [P('amount', 'Jumlah', 0, 1, 0.02, 0.25)] },
  { type: 'vignette', label: 'Vignette', category: 'Stylize', params: [P('amount', 'Jumlah', 0, 1, 0.02, 0.6), P('size', 'Ukuran', 0.2, 1.2, 0.02, 0.7)] },
  { type: 'brightness', label: 'Brightness', category: 'Color', params: [P('v', 'Nilai', -1, 1, 0.02, 0.15)] },
  { type: 'contrast', label: 'Contrast', category: 'Color', params: [P('v', 'Nilai', -1, 1, 0.02, 0.2)] },
  { type: 'saturation', label: 'Saturation', category: 'Color', params: [P('v', 'Nilai', -1, 1, 0.02, 0.3)] },
  { type: 'hue', label: 'Hue', category: 'Color', params: [P('deg', 'Derajat', -180, 180, 1, 30)] },
  { type: 'colorBalance', label: 'Color Balance', category: 'Color', params: [P('r', 'Merah', -1, 1, 0.02, 0.1), P('g', 'Hijau', -1, 1, 0.02, 0), P('b', 'Biru', -1, 1, 0.02, 0.2)] },
  { type: 'lookPreset', label: 'Look Preset', category: 'Color', params: [P('preset', '1 TealOrange 2 Vintage 3 Noir 4 Cool 5 Warm', 1, 5, 1, 1)] }
]

export const fxDef = (type: string) => FX_DEFS.find(d => d.type === type)
export function newFx(type: string): FxInstance {
  const d = fxDef(type)!
  return { id: uid('fx_'), type, enabled: true, params: Object.fromEntries(d.params.map(p => [p.key, p.def])) }
}

export const FX_PRESETS: Record<string, { label: string; fx: { type: string; params: Record<string, number> }[] }> = {
  cinematic: { label: 'Cinematic', fx: [{ type: 'lookPreset', params: { preset: 1 } }, { type: 'vignette', params: { amount: 0.5, size: 0.75 } }, { type: 'contrast', params: { v: 0.15 } }] },
  neonGlow: { label: 'Neon Glow', fx: [{ type: 'bloom', params: { intensity: 1.1, radius: 34 } }, { type: 'saturation', params: { v: 0.4 } }] },
  cyberGlitch: { label: 'Cyber Glitch', fx: [{ type: 'glitch', params: { intensity: 0.6 } }, { type: 'rgbSplit', params: { amount: 10, angle: 0 } }] },
  retro: { label: 'Retro VHS', fx: [{ type: 'lookPreset', params: { preset: 2 } }, { type: 'noise', params: { amount: 0.3 } }, { type: 'chromatic', params: { amount: 5 } }] }
}

// ------------------------------------------------------------------ penerapan
type C = HTMLCanvasElement
const ctx2 = (c: C) => c.getContext('2d', { willReadFrequently: false })!

function copy(src: C, dst: C) { const d = ctx2(dst); d.setTransform(1, 0, 0, 1, 0, 0); d.globalAlpha = 1; d.globalCompositeOperation = 'copy'; d.drawImage(src, 0, 0); d.globalCompositeOperation = 'source-over' }
function clear(c: C) { const x = ctx2(c); x.setTransform(1, 0, 0, 1, 0, 0); x.globalAlpha = 1; x.globalCompositeOperation = 'source-over'; x.filter = 'none'; x.clearRect(0, 0, c.width, c.height) }
function seeded(n: number) { const s = Math.sin(n * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s) }

function filterPass(c: C, tmp: C, filter: string) {
  copy(c, tmp); clear(c); const x = ctx2(c); x.filter = filter; x.drawImage(tmp, 0, 0); x.filter = 'none'
}

function averaged(c: C, tmp: C, n: number, draw: (x: CanvasRenderingContext2D, i: number) => void) {
  copy(c, tmp); clear(c); const x = ctx2(c)
  for (let i = 0; i < n; i++) { x.save(); x.globalAlpha = 1 / (i + 1); draw(x, i); x.drawImage(tmp, 0, 0); x.restore() }
}

function pixelPass(c: C, fn: (src: Uint8ClampedArray, dst: Uint8ClampedArray, w: number, h: number) => void) {
  const x = ctx2(c); const img = x.getImageData(0, 0, c.width, c.height)
  const out = new Uint8ClampedArray(img.data.length); fn(img.data, out, c.width, c.height)
  x.putImageData(new ImageData(out, c.width, c.height), 0, 0)
}

let noiseCanvas: C | null = null
let noiseSeed = -1

export function applyFx(fx: FxInstance, c: C, tmp: C, tMs: number): void {
  if (!fx.enabled) return
  const w = c.width, h = c.height, p = fx.params, t = tMs / 1000, x = ctx2(c)
  switch (fx.type) {
    case 'gaussianBlur': filterPass(c, tmp, `blur(${p.radius}px)`); break
    case 'motionBlur': {
      const n = 12, a = (p.angle * Math.PI) / 180
      averaged(c, tmp, n, (g, i) => { const o = (i / (n - 1) - 0.5) * p.length; g.translate(Math.cos(a) * o, Math.sin(a) * o) }); break
    }
    case 'zoomBlur': averaged(c, tmp, 12, (g, i) => { const s = 1 + (i / 11) * p.amount; g.translate(w / 2, h / 2); g.scale(s, s); g.translate(-w / 2, -h / 2) }); break
    case 'radialBlur': averaged(c, tmp, 12, (g, i) => { const a = ((i / 11 - 0.5) * p.angle * Math.PI) / 180; g.translate(w / 2, h / 2); g.rotate(a); g.translate(-w / 2, -h / 2) }); break
    case 'glow': case 'bloom': {
      copy(c, tmp); x.save(); x.globalCompositeOperation = fx.type === 'glow' ? 'lighter' : 'screen'
      x.globalAlpha = Math.min(1, p.intensity); x.filter = fx.type === 'glow' ? `blur(${p.radius}px) brightness(1.2)` : `blur(${p.radius}px) brightness(1.6) contrast(1.4)`
      x.drawImage(tmp, 0, 0); if (p.intensity > 1) x.drawImage(tmp, 0, 0); x.restore(); break
    }
    case 'exposure': filterPass(c, tmp, `brightness(${Math.pow(2, p.ev)})`); break
    case 'lensFlare': {
      x.save(); x.globalCompositeOperation = 'lighter'
      const cx = w / 2 + (p.x * w) / 2, cy = h / 2 + (p.y * h) / 2
      const ring = (px: number, py: number, r: number, col: string, a: number) => { const g = x.createRadialGradient(px, py, 0, px, py, r); g.addColorStop(0, col.replace('A', String(a))); g.addColorStop(1, col.replace('A', '0')); x.fillStyle = g; x.beginPath(); x.arc(px, py, r, 0, Math.PI * 2); x.fill() }
      ring(cx, cy, Math.min(w, h) * 0.35, 'rgba(255,240,200,A)', 0.9 * p.intensity)
      for (let i = 1; i <= 4; i++) ring(w / 2 - (cx - w / 2) * (i * 0.45), h / 2 - (cy - h / 2) * (i * 0.45), Math.min(w, h) * (0.05 + i * 0.03), i % 2 ? 'rgba(120,180,255,A)' : 'rgba(255,160,120,A)', 0.35 * p.intensity)
      x.restore(); break
    }
    case 'lightRays': {
      x.save(); x.globalCompositeOperation = 'lighter'; const a0 = (p.angle * Math.PI) / 180; const R = Math.hypot(w, h)
      for (let i = 0; i < 9; i++) {
        const a = a0 + (i - 4) * 0.09 + Math.sin(t * 0.5 + i) * 0.02, wd = 0.03 + seeded(i) * 0.04
        const g = x.createLinearGradient(0, 0, Math.cos(a) * R, Math.sin(a) * R); g.addColorStop(0, `rgba(190,225,255,${p.intensity})`); g.addColorStop(1, 'rgba(190,225,255,0)')
        x.fillStyle = g; x.beginPath(); x.moveTo(0, 0); x.lineTo(Math.cos(a - wd) * R, Math.sin(a - wd) * R); x.lineTo(Math.cos(a + wd) * R, Math.sin(a + wd) * R); x.closePath(); x.fill()
      }
      x.restore(); break
    }
    case 'waveWarp': case 'ripple': {
      copy(c, tmp); clear(c); const step = 2
      for (let y = 0; y < h; y += step) { const dx = Math.sin((y / h) * p.freq * Math.PI * 2 + t * p.speed) * p.amp; x.drawImage(tmp, 0, y, w, step, dx, y, w, step) }
      if (fx.type === 'ripple') { copy(c, tmp); clear(c); for (let xx = 0; xx < w; xx += step) { const dy = Math.cos((xx / w) * p.freq * Math.PI * 2 + t * p.speed) * p.amp; x.drawImage(tmp, xx, 0, step, h, xx, dy, step, h) } }
      break
    }
    case 'displacement': {
      copy(c, tmp); clear(c); const b = Math.max(8, p.block), f = Math.floor(t * 12)
      for (let yy = 0; yy < h; yy += b) for (let xx = 0; xx < w; xx += b) { const dx = (seeded(xx * 3 + yy * 7 + f) - 0.5) * p.amount, dy = (seeded(xx * 5 + yy * 11 + f) - 0.5) * p.amount; x.drawImage(tmp, xx, yy, b, b, xx + dx, yy + dy, b, b) }
      break
    }
    case 'rgbSplit': {
      const a = (p.angle * Math.PI) / 180, ox = Math.round(Math.cos(a) * p.amount), oy = Math.round(Math.sin(a) * p.amount)
      pixelPass(c, (s, d, W, H) => { for (let y = 0; y < H; y++) for (let xx = 0; xx < W; xx++) {
        const i = (y * W + xx) * 4, rx = Math.min(W - 1, Math.max(0, xx - ox)), ry = Math.min(H - 1, Math.max(0, y - oy)), bx = Math.min(W - 1, Math.max(0, xx + ox)), by = Math.min(H - 1, Math.max(0, y + oy))
        d[i] = s[(ry * W + rx) * 4]; d[i + 1] = s[i + 1]; d[i + 2] = s[(by * W + bx) * 4 + 2]; d[i + 3] = Math.max(s[i + 3], s[(ry * W + rx) * 4 + 3]) } })
      break
    }
    case 'chromatic': {
      pixelPass(c, (s, d, W, H) => { const cx = W / 2, cy = H / 2, k = p.amount / Math.max(cx, cy)
        for (let y = 0; y < H; y++) for (let xx = 0; xx < W; xx++) {
          const i = (y * W + xx) * 4, dx = (xx - cx) * k, dy = (y - cy) * k
          const rx = Math.min(W - 1, Math.max(0, Math.round(xx - dx))), ry = Math.min(H - 1, Math.max(0, Math.round(y - dy)))
          const bx = Math.min(W - 1, Math.max(0, Math.round(xx + dx))), by = Math.min(H - 1, Math.max(0, Math.round(y + dy)))
          d[i] = s[(ry * W + rx) * 4]; d[i + 1] = s[i + 1]; d[i + 2] = s[(by * W + bx) * 4 + 2]; d[i + 3] = s[i + 3] } })
      break
    }
    case 'glitch': {
      copy(c, tmp); const f = Math.floor(t * 14), n = Math.round(4 + p.intensity * 14)
      for (let i = 0; i < n; i++) {
        if (seeded(f * 31 + i) > 0.35 + p.intensity * 0.4) continue
        const y = Math.floor(seeded(f * 17 + i * 3) * h), hh = Math.max(4, Math.floor(seeded(f * 13 + i * 5) * h * 0.08)), dx = (seeded(f * 7 + i * 11) - 0.5) * w * 0.15 * p.intensity * 2
        x.clearRect(0, y, w, hh); x.drawImage(tmp, 0, y, w, hh, dx, y, w, hh)
      }
      break
    }
    case 'pixelate': case 'mosaic': {
      const s = Math.max(2, Math.round(p.size)), sw = Math.max(1, Math.floor(w / s)), sh = Math.max(1, Math.floor(h / s))
      clear(tmp); const t2 = ctx2(tmp); t2.imageSmoothingEnabled = true; t2.drawImage(c, 0, 0, w, h, 0, 0, sw, sh)
      clear(c); x.imageSmoothingEnabled = false; x.drawImage(tmp, 0, 0, sw, sh, 0, 0, sw * s, sh * s); x.imageSmoothingEnabled = true
      if (fx.type === 'mosaic') { x.strokeStyle = 'rgba(0,0,0,0.25)'; x.lineWidth = 1; x.beginPath(); for (let i = 0; i <= w; i += s) { x.moveTo(i, 0); x.lineTo(i, h) } for (let j = 0; j <= h; j += s) { x.moveTo(0, j); x.lineTo(w, j) } x.stroke() }
      break
    }
    case 'sharpen': {
      const a = p.amount
      pixelPass(c, (s, d, W, H) => { for (let y = 0; y < H; y++) for (let xx = 0; xx < W; xx++) { const i = (y * W + xx) * 4
        for (let ch = 0; ch < 3; ch++) { const v = s[i + ch], l = s[(y * W + Math.max(0, xx - 1)) * 4 + ch], r = s[(y * W + Math.min(W - 1, xx + 1)) * 4 + ch], u = s[(Math.max(0, y - 1) * W + xx) * 4 + ch], dn = s[(Math.min(H - 1, y + 1) * W + xx) * 4 + ch]; d[i + ch] = v + a * (4 * v - l - r - u - dn) }
        d[i + 3] = s[i + 3] } })
      break
    }
    case 'noise': {
      const seed = Math.floor(t * 24)
      if (!noiseCanvas) { noiseCanvas = document.createElement('canvas'); noiseCanvas.width = noiseCanvas.height = 256 }
      if (seed !== noiseSeed) { noiseSeed = seed; const nx = ctx2(noiseCanvas); const im = nx.createImageData(256, 256); for (let i = 0; i < im.data.length; i += 4) { const v = Math.floor(seeded(i * 0.37 + seed) * 255); im.data[i] = im.data[i + 1] = im.data[i + 2] = v; im.data[i + 3] = 255 } nx.putImageData(im, 0, 0) }
      copy(c, tmp); x.save(); x.globalCompositeOperation = 'overlay'; x.globalAlpha = p.amount; x.fillStyle = x.createPattern(noiseCanvas, 'repeat')!; x.fillRect(0, 0, w, h); x.globalAlpha = 1; x.globalCompositeOperation = 'destination-in'; x.drawImage(tmp, 0, 0); x.restore(); break
    }
    case 'vignette': {
      x.save(); const g = x.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.25 * p.size, w / 2, h / 2, Math.hypot(w, h) * 0.5 * p.size + 1); g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, `rgba(0,0,0,${p.amount})`)
      x.globalCompositeOperation = 'source-atop'; x.fillStyle = g; x.fillRect(0, 0, w, h); x.restore(); break
    }
    case 'brightness': filterPass(c, tmp, `brightness(${1 + p.v})`); break
    case 'contrast': filterPass(c, tmp, `contrast(${1 + p.v})`); break
    case 'saturation': filterPass(c, tmp, `saturate(${Math.max(0, 1 + p.v)})`); break
    case 'hue': filterPass(c, tmp, `hue-rotate(${p.deg}deg)`); break
    case 'colorBalance': {
      const fr = 1 + p.r * 0.5, fg = 1 + p.g * 0.5, fb = 1 + p.b * 0.5
      pixelPass(c, (s, d) => { for (let i = 0; i < s.length; i += 4) { d[i] = s[i] * fr; d[i + 1] = s[i + 1] * fg; d[i + 2] = s[i + 2] * fb; d[i + 3] = s[i + 3] } }); break
    }
    case 'lookPreset': {
      const L: Record<number, string> = { 1: 'contrast(1.15) saturate(1.25) hue-rotate(-8deg) sepia(0.15)', 2: 'sepia(0.55) contrast(0.95) saturate(0.85) brightness(1.05)', 3: 'grayscale(1) contrast(1.35) brightness(0.95)', 4: 'hue-rotate(12deg) saturate(1.1) brightness(1.02)', 5: 'sepia(0.3) saturate(1.3) hue-rotate(-12deg)' }
      filterPass(c, tmp, L[Math.round(p.preset)] ?? 'none'); break
    }
  }
}
