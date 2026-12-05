import type { Clip, MediaRef, Project } from '../shared/model'
import { clipEnd } from '../shared/model'
import type { AssetResolver, Visual } from '../engine/compositor'
import type { AnalyzeResult } from '../shared/types'
import { api } from './api'

type El = HTMLVideoElement | HTMLImageElement | HTMLAudioElement

export class AssetManager implements AssetResolver {
  private els = new Map<string, { el: El; key: string }>()
  private analysis = new Map<string, Promise<AnalyzeResult>>()
  private project: Project | null = null
  /** Dipakai export: elemen video dibisukan (audio di-mix oleh ffmpeg). */
  muteAll = false
  urlOf: (path: string) => string = p => api().pathToUrl(p)

  setProject(p: Project) { this.project = p }
  media(path: string): MediaRef | undefined { return this.project?.media.find(m => m.path === path) }
  srcUrl(clip: Clip): string { const m = this.media(clip.src); return this.urlOf(m?.proxy ?? clip.src) }

  get(clip: Clip): El | null {
    if (!clip.src) return null
    const url = this.srcUrl(clip)
    const cur = this.els.get(clip.id)
    if (cur && cur.key === url) return cur.el
    if (cur) this.release(cur.el)
    let el: El
    if (clip.kind === 'audio') { const a = new Audio(); a.crossOrigin = 'anonymous'; a.preload = 'auto'; a.src = url; el = a }
    else if (clip.kind === 'image' || this.media(clip.src)?.kind === 'image') { const i = new Image(); i.crossOrigin = 'anonymous'; i.src = url; el = i }
    else { const v = document.createElement('video'); v.crossOrigin = 'anonymous'; v.preload = 'auto'; v.playsInline = true; v.muted = false; v.src = url; el = v }
    this.els.set(clip.id, { el, key: url })
    return el
  }

  private release(el: El) { if (el instanceof HTMLMediaElement) { el.pause(); el.removeAttribute('src'); el.load() } }

  /** Buang elemen untuk klip yang sudah tidak ada atau jauh dari playhead. */
  gc(p: Project, tMs: number, keepMs = 20000) {
    const live = new Map<string, Clip>(); for (const t of p.tracks) for (const c of t.clips) live.set(c.id, c)
    for (const [id, { el }] of this.els) {
      const c = live.get(id)
      if (!c || (tMs < c.startMs - keepMs || tMs > clipEnd(c) + keepMs)) { this.release(el); this.els.delete(id) }
    }
  }
  disposeAll() { for (const { el } of this.els.values()) this.release(el); this.els.clear() }

  visual(clip: Clip): Visual | null {
    const e = this.get(clip); if (!e) return null
    if (e instanceof HTMLVideoElement) return e.readyState >= 2 && e.videoWidth ? { img: e, w: e.videoWidth, h: e.videoHeight } : null
    if (e instanceof HTMLImageElement) return e.complete && e.naturalWidth ? { img: e, w: e.naturalWidth, h: e.naturalHeight } : null
    return null
  }

  /** Tunggu elemen siap (metadata + frame pertama). Lempar error jelas bila gagal. */
  async ready(clip: Clip, timeoutMs = 15000): Promise<void> {
    const e = this.get(clip); if (!e) return
    if (e instanceof HTMLImageElement) {
      if (e.complete && e.naturalWidth) return
      await new Promise<void>((res, rej) => { e.onload = () => res(); e.onerror = () => rej(new Error(`Gambar tidak bisa dimuat: ${clip.name || clip.src}`)) }); return
    }
    const m = e as HTMLMediaElement
    if (m.readyState >= 2) return
    await new Promise<void>((res, rej) => {
      const to = setTimeout(() => rej(new Error(`Waktu habis memuat media: ${clip.name || clip.src}`)), timeoutMs)
      const ok = () => { clearTimeout(to); cleanup(); res() }
      const bad = () => { clearTimeout(to); cleanup(); rej(new Error(`Format/codec tidak didukung untuk pratinjau: ${clip.name || clip.src}. Coba impor ulang agar dibuat proxy.`)) }
      const cleanup = () => { m.removeEventListener('loadeddata', ok); m.removeEventListener('error', bad) }
      m.addEventListener('loadeddata', ok); m.addEventListener('error', bad)
    })
  }

  async seek(el: HTMLMediaElement, sec: number, tol = 0.012, timeoutMs = 4000): Promise<void> {
    sec = Math.max(0, Math.min(sec, (isFinite(el.duration) ? el.duration : sec) - 0.001))
    if (Math.abs(el.currentTime - sec) < tol && el.readyState >= 2 && !el.seeking) return
    await new Promise<void>(res => {
      const to = setTimeout(() => { el.removeEventListener('seeked', done); res() }, timeoutMs)
      const done = () => { clearTimeout(to); el.removeEventListener('seeked', done); res() }
      el.addEventListener('seeked', done); el.currentTime = sec
    })
  }

  /** Siapkan frame tepat untuk klip visual aktif pada tMs (mode scrub/export). */
  async prepare(clips: Clip[], tMs: number): Promise<void> {
    await Promise.all(clips.map(async c => {
      if (c.kind === 'audio' || !c.src) return
      await this.ready(c)
      const e = this.get(c)
      if (e instanceof HTMLVideoElement) {
        if (this.media(c.src)?.kind === 'image') return
        e.pause(); e.muted = true
        await this.seek(e, (c.inMs + (tMs - c.startMs) * c.speed) / 1000)
      }
    }))
  }

  analyze(path: string): Promise<AnalyzeResult> {
    let p = this.analysis.get(path)
    if (!p) { p = api().analyze(path); this.analysis.set(path, p); p.catch(() => this.analysis.delete(path)) }
    return p
  }
  cachedAnalysis(path: string) { return this.analysis.get(path) }

  allElements(): IterableIterator<{ el: El; key: string }> { return this.els.values() }
  elementFor(id: string) { return this.els.get(id)?.el }
}

export const sharedAssets = new AssetManager()
