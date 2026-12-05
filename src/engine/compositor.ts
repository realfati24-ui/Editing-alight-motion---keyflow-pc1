import { Clip, Project, TransitionSpec, clipDur } from '../shared/model'
import { resolve, fxAt } from './keyframes'
import { activeClips } from './timeline'
import { applyFx } from './effects'
import { ease } from './keyframes'

export interface Visual { img: CanvasImageSource; w: number; h: number }
export interface AssetResolver {
  /** Gambar/frame video untuk klip pada waktu sumber srcMs. null bila belum siap. */
  visual(clip: Clip, srcMs: number): Visual | null
}

const BLEND: Record<string, GlobalCompositeOperation> = {
  normal: 'source-over', screen: 'screen', multiply: 'multiply', overlay: 'overlay', lighten: 'lighten', darken: 'darken', difference: 'difference'
}

export const TRANSITIONS: { type: string; label: string }[] = [
  { type: 'fade', label: 'Fade' }, { type: 'zoom', label: 'Zoom' }, { type: 'slide', label: 'Slide' }, { type: 'wipe', label: 'Wipe' },
  { type: 'spin', label: 'Spin' }, { type: 'blur', label: 'Blur' }, { type: 'flash', label: 'Flash' }, { type: 'glitch', label: 'Glitch' },
  { type: 'smooth', label: 'Smooth Camera' }, { type: 'flip3d', label: '3D Flip' }
]

interface TrMod { alpha: number; dx: number; dy: number; scale: number; scaleX: number; rot: number; blur: number; reveal: [number, number, number, number] | null; flash: number; glitch: number }

function transitionMod(tr: TransitionSpec, tInClip: number, w: number, h: number): TrMod | null {
  if (tInClip >= tr.durMs) return null
  const m: TrMod = { alpha: 1, dx: 0, dy: 0, scale: 1, scaleX: 1, rot: 0, blur: 0, reveal: null, flash: 0, glitch: 0 }
  const raw = Math.max(0, Math.min(1, tInClip / Math.max(1, tr.durMs)))
  const p = ease('easeInOut', [0, 0, 1, 1], raw), q = 1 - p, k = tr.intensity
  const dir = { left: [-1, 0], right: [1, 0], up: [0, -1], down: [0, 1] }[tr.direction] ?? [-1, 0]
  switch (tr.type) {
    case 'fade': m.alpha = p; break
    case 'zoom': m.scale = 1 + q * 0.6 * k; m.alpha = p; break
    case 'slide': m.dx = dir[0] * q * w; m.dy = dir[1] * q * h; break
    case 'wipe': {
      if (dir[0] === -1) m.reveal = [0, 0, w * p, h]
      else if (dir[0] === 1) m.reveal = [w * q, 0, w * p, h]
      else if (dir[1] === -1) m.reveal = [0, 0, w, h * p]
      else m.reveal = [0, h * q, w, h * p]
      break
    }
    case 'spin': m.rot = q * 360 * k; m.scale = Math.max(0.01, p); m.alpha = p; break
    case 'blur': m.blur = q * 40 * k; m.alpha = p; break
    case 'flash': m.alpha = Math.min(1, raw * 2); m.flash = Math.sin(raw * Math.PI) * k; break
    case 'glitch': m.glitch = q * k; m.alpha = raw > 0.12 ? 1 : 0; break
    case 'smooth': m.dx = dir[0] * q * w * 0.3; m.dy = dir[1] * q * h * 0.3; m.scale = 1 + q * 0.15 * k; m.blur = q * 8; m.alpha = p; break
    case 'flip3d': m.scaleX = Math.max(0.01, Math.sin(raw * Math.PI / 2)); m.alpha = p; break
  }
  return m
}

function mk(w: number, h: number): HTMLCanvasElement { const c = document.createElement('canvas'); c.width = w; c.height = h; return c }

export class Compositor {
  readonly canvas: HTMLCanvasElement
  private a: HTMLCanvasElement
  private b: HTMLCanvasElement
  /** width/height = ukuran proyek (satuan layout); scale = faktor piksel render (preview kualitas rendah / export beda resolusi). */
  constructor(public width: number, public height: number, public scale = 1) {
    const pw = Math.max(2, Math.round(width * scale)), ph = Math.max(2, Math.round(height * scale))
    this.canvas = mk(pw, ph); this.a = mk(pw, ph); this.b = mk(pw, ph)
  }
  resize(w: number, h: number, scale = this.scale) {
    const pw = Math.max(2, Math.round(w * scale)), ph = Math.max(2, Math.round(h * scale))
    for (const c of [this.canvas, this.a, this.b]) { c.width = pw; c.height = ph }
    this.width = w; this.height = h; this.scale = scale
  }

  render(p: Project, tMs: number, assets: AssetResolver): HTMLCanvasElement {
    const { width: w, height: h } = this
    const cw = this.canvas.width, chh = this.canvas.height
    const g = this.canvas.getContext('2d')!
    g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 1; g.globalCompositeOperation = 'source-over'; g.filter = 'none'
    g.fillStyle = p.bg; g.fillRect(0, 0, cw, chh)
    const solo = p.tracks.some(t => t.solo && t.kind !== 'audio')
    let flash = 0

    for (const { track, clip } of activeClips(p, tMs)) {
      if (track.kind === 'audio' || clip.kind === 'audio') continue
      if (solo && !track.solo) continue
      const res = resolve(clip, tMs)
      const tr = clip.transitionIn ? transitionMod(clip.transitionIn, tMs - clip.startMs, w, h) : null
      if (tr) flash = Math.max(flash, tr.flash)
      const alpha = res.opacity * (tr?.alpha ?? 1)
      if (alpha <= 0.001) continue
      const colorFilter = this.colorFilter(clip)
      const fxs = fxAt(clip, tMs).filter(f => f.enabled)
      const blur = res.blur + (tr?.blur ?? 0)

      if (clip.kind === 'adjustment') {
        this.copy(this.canvas, this.a)
        this.finishScratch(clip, colorFilter, fxs, blur, tMs, tr)
        g.save(); g.globalAlpha = alpha; g.drawImage(this.a, 0, 0); g.restore(); continue
      }

      const needScratch = colorFilter !== 'none' || fxs.length > 0 || blur > 0.01 || (tr?.glitch ?? 0) > 0
      const target = needScratch ? this.a : this.canvas
      const tg = target.getContext('2d')!
      if (needScratch) { tg.setTransform(1, 0, 0, 1, 0, 0); tg.globalAlpha = 1; tg.globalCompositeOperation = 'source-over'; tg.filter = 'none'; tg.clearRect(0, 0, cw, chh) }

      tg.save()
      tg.scale(this.scale, this.scale)
      if (!needScratch) { tg.globalAlpha = alpha; tg.globalCompositeOperation = BLEND[clip.blend] ?? 'source-over' }
      if (tr?.reveal) { tg.beginPath(); tg.rect(...tr.reveal); tg.clip() }
      tg.translate(w / 2 + res.x + (tr?.dx ?? 0), h / 2 + res.y + (tr?.dy ?? 0))
      tg.rotate(((res.rotation + (tr?.rot ?? 0)) * Math.PI) / 180)
      const sc = tr?.scale ?? 1
      tg.scale(res.scaleX * sc * (tr?.scaleX ?? 1), res.scaleY * sc)
      tg.translate(-res.anchorX, -res.anchorY)
      this.drawContent(tg, clip, tMs, assets)
      tg.restore()

      if (needScratch) {
        this.finishScratch(clip, colorFilter, fxs, blur, tMs, tr)
        g.save(); g.globalAlpha = alpha; g.globalCompositeOperation = BLEND[clip.blend] ?? 'source-over'; g.drawImage(this.a, 0, 0); g.restore()
      }
    }
    if (flash > 0.001) { g.save(); g.globalAlpha = Math.min(1, flash); g.fillStyle = '#fff'; g.fillRect(0, 0, cw, chh); g.restore() }
    return this.canvas
  }

  private colorFilter(c: Clip): string {
    const f: string[] = []
    if (c.brightness) f.push(`brightness(${1 + c.brightness})`)
    if (c.contrast) f.push(`contrast(${1 + c.contrast})`)
    if (c.saturation) f.push(`saturate(${Math.max(0, 1 + c.saturation)})`)
    if (c.hue) f.push(`hue-rotate(${c.hue}deg)`)
    return f.length ? f.join(' ') : 'none'
  }

  private copy(src: HTMLCanvasElement, dst: HTMLCanvasElement) {
    const d = dst.getContext('2d')!; d.setTransform(1, 0, 0, 1, 0, 0); d.globalAlpha = 1; d.filter = 'none'; d.globalCompositeOperation = 'copy'; d.drawImage(src, 0, 0); d.globalCompositeOperation = 'source-over'
  }

  /** Terapkan filter warna, efek, blur & glitch transisi pada this.a (memakai this.b sebagai pembantu). */
  private finishScratch(_clip: Clip, colorFilter: string, fxs: Clip['effects'], blur: number, tMs: number, tr: TrMod | null) {
    const a = this.a, b = this.b, ag = a.getContext('2d')!
    if (colorFilter !== 'none') { this.copy(a, b); ag.save(); ag.setTransform(1, 0, 0, 1, 0, 0); ag.globalCompositeOperation = 'copy'; ag.filter = colorFilter; ag.drawImage(b, 0, 0); ag.restore() }
    for (const fx of fxs) applyFx(fx, a, b, tMs)
    if (tr && tr.glitch > 0) applyFx({ id: 'tg', type: 'glitch', enabled: true, params: { intensity: tr.glitch } }, a, b, tMs)
    if (blur > 0.01) { this.copy(a, b); ag.save(); ag.setTransform(1, 0, 0, 1, 0, 0); ag.globalCompositeOperation = 'copy'; ag.filter = `blur(${blur}px)`; ag.drawImage(b, 0, 0); ag.restore() }
    ag.filter = 'none'
  }

  private drawContent(g: CanvasRenderingContext2D, c: Clip, tMs: number, assets: AssetResolver) {
    const { width: w, height: h } = this
    switch (c.kind) {
      case 'video': case 'image': case 'overlay': case 'sticker': {
        if (c.shape) return this.drawShape(g, c)
        if (c.text) return this.drawText(g, c, tMs)
        const srcMs = c.inMs + (tMs - c.startMs) * c.speed
        const v = assets.visual(c, srcMs)
        if (!v || v.w === 0) return
        const s = Math.min(w / v.w, h / v.h)
        g.drawImage(v.img, -(v.w * s) / 2, -(v.h * s) / 2, v.w * s, v.h * s); return
      }
      case 'text': return this.drawText(g, c, tMs)
    }
  }

  private drawShape(g: CanvasRenderingContext2D, c: Clip) {
    const s = Math.min(this.width, this.height) * 0.3
    g.fillStyle = c.fill; g.strokeStyle = c.fill; g.lineWidth = Math.max(4, s * 0.03)
    g.beginPath()
    switch (c.shape) {
      case 'rect': g.rect(-s / 2, -s / 2, s, s); g.fill(); break
      case 'ellipse': g.ellipse(0, 0, s / 2, s / 2, 0, 0, Math.PI * 2); g.fill(); break
      case 'triangle': g.moveTo(0, -s / 2); g.lineTo(s / 2, s / 2); g.lineTo(-s / 2, s / 2); g.closePath(); g.fill(); break
      case 'star': for (let i = 0; i < 10; i++) { const r = i % 2 ? s * 0.22 : s * 0.5, a = (Math.PI * i) / 5 - Math.PI / 2; i ? g.lineTo(Math.cos(a) * r, Math.sin(a) * r) : g.moveTo(Math.cos(a) * r, Math.sin(a) * r) } g.closePath(); g.fill(); break
      case 'line': g.moveTo(-s, 0); g.lineTo(s, 0); g.stroke(); break
    }
  }

  private drawText(g: CanvasRenderingContext2D, c: Clip, tMs: number) {
    const tt = tMs - c.startMs
    let text = c.text, alpha = 1, dy = 0, sc = 1
    switch (c.textAnim) {
      case 'fade': alpha = Math.min(1, tt / 500); break
      case 'slideUp': { const e = ease('easeOut', [0, 0, 0.58, 1], Math.min(1, tt / 500)); dy = (1 - e) * 60; alpha = e; break }
      case 'typewriter': text = text.slice(0, Math.floor(Math.min(text.length, tt / 60))); break
      case 'pop': { const p = Math.min(1, tt / 400); sc = p < 0.6 ? (p / 0.6) * 1.15 : 1.15 - ((p - 0.6) / 0.4) * 0.15; alpha = Math.min(1, p * 3); break }
    }
    const lines = text.split('\n'), lh = c.fontSize * 1.2
    g.save(); g.globalAlpha *= alpha; g.translate(0, dy); g.scale(sc, sc)
    g.font = `${c.italic ? 'italic ' : ''}${c.bold ? 'bold ' : ''}${c.fontSize}px "${c.font}", "Segoe UI", sans-serif`
    g.textBaseline = 'middle'; g.textAlign = c.align
    ;(g as any).letterSpacing = `${c.letterSpacing}px`
    const widths = lines.map(l => g.measureText(l).width), maxW = Math.max(0, ...widths)
    const ax = c.align === 'center' ? 0 : c.align === 'left' ? -maxW / 2 : maxW / 2
    const y0 = -((lines.length - 1) * lh) / 2
    if (c.bgColor) { g.fillStyle = c.bgColor; g.fillRect(-maxW / 2 - 24, y0 - lh / 2 - 8, maxW + 48, lines.length * lh + 16) }
    lines.forEach((l, i) => {
      const y = y0 + i * lh
      if (c.glow) { g.save(); g.shadowColor = c.color; g.shadowBlur = c.fontSize * 0.5; g.fillStyle = c.color; g.fillText(l, ax, y); g.restore() }
      if (c.shadow) { g.save(); g.shadowColor = 'rgba(0,0,0,0.65)'; g.shadowBlur = c.fontSize * 0.15; g.shadowOffsetY = c.fontSize * 0.06; g.fillStyle = c.color; g.fillText(l, ax, y); g.restore() }
      if (c.strokeWidth > 0) { g.lineWidth = c.strokeWidth; g.strokeStyle = c.strokeColor; g.lineJoin = 'round'; g.strokeText(l, ax, y) }
      g.fillStyle = c.color; g.fillText(l, ax, y)
      if (c.underline) { const lw = widths[i]; const x0 = c.align === 'center' ? -lw / 2 : c.align === 'left' ? ax : ax - lw; g.fillRect(x0, y + c.fontSize * 0.5, lw, Math.max(2, c.fontSize * 0.05)) }
    })
    g.restore()
  }
}

export { clipDur }
