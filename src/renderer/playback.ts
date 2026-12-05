import { Compositor } from '../engine/compositor'
import { activeClips, totalMs } from '../engine/timeline'
import { resolve } from '../engine/keyframes'
import { clipDur, Project, Clip, Track } from '../shared/model'
import { sharedAssets } from './assets'
import { actions, getState } from './store'

const QUALITY: Record<string, number> = { full: 1, half: 0.5, quarter: 0.25 }

export function audible(p: Project, tr: Track, c: Clip): boolean {
  if (tr.muted || c.muted) return false
  const solo = p.tracks.some(t => t.solo)
  return !solo || tr.solo
}

export function fadeGain(c: Clip, tMs: number): number {
  const rel = tMs - c.startMs, dur = clipDur(c); let g = 1
  if (c.fadeInMs > 0 && rel < c.fadeInMs) g *= Math.max(0, rel / c.fadeInMs)
  if (c.fadeOutMs > 0 && dur - rel < c.fadeOutMs) g *= Math.max(0, (dur - rel) / c.fadeOutMs)
  return g
}

export class Playback {
  comp: Compositor | null = null
  host: HTMLElement | null = null
  private raf = 0
  private wall = 0
  private t0 = 0
  private token = 0
  private playingIds = new Set<string>()
  private lastGc = 0
  /** 0 = muat layar; selain itu persen ukuran asli proyek. */
  zoom = 0

  attach(host: HTMLElement) { this.host = host; if (this.comp && this.comp.canvas.parentElement !== host) host.appendChild(this.comp.canvas) }

  ensureComp(p: Project) {
    const q = QUALITY[getState().settings?.previewQuality ?? 'half'] ?? 0.5
    // batasi sisi terpanjang preview agar tetap ringan
    const maxSide = Math.max(p.width, p.height), scale = Math.min(q, 1920 / maxSide)
    if (!this.comp) this.comp = new Compositor(p.width, p.height, scale)
    else if (this.comp.width !== p.width || this.comp.height !== p.height || Math.abs(this.comp.scale - scale) > 1e-3) this.comp.resize(p.width, p.height, scale)
    const c = this.comp.canvas
    c.style.cssText = this.zoom ? `width:${(p.width * this.zoom) / 100}px;height:${(p.height * this.zoom) / 100}px;display:block;background:#000;flex:none` : 'max-width:100%;max-height:100%;object-fit:contain;display:block;background:#000;border-radius:6px'
    if (this.host && c.parentElement !== this.host) this.host.appendChild(c)
    return this.comp
  }

  /** Render frame diam (paused/scrub) dengan seek tepat. Latest-wins. */
  async renderAt(t: number): Promise<void> {
    const p = getState().project; if (!p) return
    const my = ++this.token
    sharedAssets.setProject(p)
    const comp = this.ensureComp(p)
    const vis = activeClips(p, t).map(x => x.clip).filter(c => c.kind !== 'audio')
    try { await sharedAssets.prepare(vis, t) } catch (e: any) { if (my === this.token) actions.toast(e.message, 'error') }
    if (my !== this.token) return
    comp.render(p, t, sharedAssets)
  }

  play() {
    const s = getState(); if (!s.project || s.playing) return
    const end = totalMs(s.project); if (end === 0) return
    let t = s.playhead; if (t >= end - 30) t = 0
    this.token++ ; this.t0 = t; this.wall = performance.now(); actions.set({ playing: true, playhead: t })
    const tick = (now: number) => {
      const st = getState(); const p = st.project
      if (!p || !st.playing) return
      const t = this.t0 + (now - this.wall), end = totalMs(p)
      if (t >= end) { this.pause(); actions.setPlayhead(end); this.comp?.render(p, Math.max(0, end - 1), sharedAssets); return }
      sharedAssets.setProject(p)
      this.syncMedia(p, t)
      this.ensureComp(p).render(p, t, sharedAssets)
      actions.setPlayhead(t)
      if (now - this.lastGc > 5000) { this.lastGc = now; sharedAssets.gc(p, t) }
      this.raf = requestAnimationFrame(tick)
    }
    this.raf = requestAnimationFrame(tick)
  }

  pause() {
    cancelAnimationFrame(this.raf); actions.setPlaying(false)
    for (const id of this.playingIds) { const e = sharedAssets.elementFor(id); if (e instanceof HTMLMediaElement) e.pause() }
    this.playingIds.clear()
    const p = getState().project; if (p) this.renderAt(getState().playhead)
  }
  toggle() { getState().playing ? this.pause() : this.play() }

  private syncMedia(p: Project, t: number) {
    const act = new Map(activeClips(p, t).map(x => [x.clip.id, x]))
    for (const id of [...this.playingIds]) if (!act.has(id)) { const e = sharedAssets.elementFor(id); if (e instanceof HTMLMediaElement) e.pause(); this.playingIds.delete(id) }
    for (const { track, clip } of act.values()) {
      if (!clip.src || clip.kind === 'image') continue
      const e = sharedAssets.get(clip); if (!(e instanceof HTMLMediaElement)) continue
      const expected = (clip.inMs + (t - clip.startMs) * clip.speed) / 1000
      const speed = Math.min(16, Math.max(0.0625, clip.speed))
      const vol = audible(p, track, clip) && !sharedAssets.muteAll ? Math.min(1, resolve(clip, t).volume * fadeGain(clip, t)) : 0
      e.volume = vol; e.muted = vol === 0
      if (e.playbackRate !== speed) e.playbackRate = speed
      if (!this.playingIds.has(clip.id) || e.paused) {
        if (e.readyState >= 1) { e.currentTime = expected }
        e.play().catch(() => { /* autoplay dicegah: abaikan */ }); this.playingIds.add(clip.id)
      } else if (Math.abs(e.currentTime - expected) > 0.25) e.currentTime = expected
    }
  }

  async screenshot(): Promise<Blob | null> { const c = this.comp?.canvas; return c ? new Promise(r => c.toBlob(r, 'image/png')) : null }
}

export const playback = new Playback()
