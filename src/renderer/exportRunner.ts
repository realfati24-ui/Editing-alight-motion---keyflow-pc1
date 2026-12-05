import { Compositor } from '../engine/compositor'
import { activeClips, totalMs } from '../engine/timeline'
import { resolve } from '../engine/keyframes'
import { clipDur, Project, uid } from '../shared/model'
import type { AudioSource, ExportSettings } from '../shared/types'
import { AssetManager } from './assets'
import { api } from './api'
import { audible } from './playback'

export type JobStatus = 'queued' | 'running' | 'paused' | 'done' | 'error' | 'cancelled'
export interface ExportJobInfo {
  id: string; name: string; settings: ExportSettings; status: JobStatus; frame: number; totalFrames: number
  startedAt: number; etaMs: number; error?: string; sizeBytes?: number
}

export function buildAudioSources(p: Project): AudioSource[] {
  const out: AudioSource[] = []
  for (const tr of p.tracks) for (const c of tr.clips) {
    if (!c.src || !audible(p, tr, c)) continue
    const m = p.media.find(x => x.path === c.src)
    if (c.kind === 'audio' || ((c.kind === 'video' || c.kind === 'overlay') && m?.hasAudio)) {
      const kfs = c.keyframes.volume
      out.push({
        path: c.src, startMs: c.startMs, inMs: c.inMs, outMs: c.outMs, speed: c.speed,
        volume: kfs && kfs.length ? 1 : c.volume, fadeInMs: c.fadeInMs, fadeOutMs: c.fadeOutMs,
        volumeKf: kfs && kfs.length ? kfs.map(k => ({ t: k.t, v: k.v * (c.volume === 1 ? 1 : 1) })) : undefined
      })
    }
  }
  return out
}

export function estimateSizeBytes(s: ExportSettings, durMs: number): number {
  if (s.vcodec === 'prores') return Math.round((s.width * s.height * s.fps * 2.2 * durMs) / 1000 / 8 * 1.0)
  return Math.round(((s.bitrateKbps + s.audioKbps) * 1000 * (durMs / 1000)) / 8)
}

type Listener = (jobs: ExportJobInfo[]) => void

class ExportQueue {
  jobs: ExportJobInfo[] = []
  private snapshots = new Map<string, Project>()
  private paused = new Set<string>()
  private cancelled = new Set<string>()
  private running = false
  private listeners = new Set<Listener>()
  subscribe(l: Listener) { this.listeners.add(l); l(this.jobs); return () => { this.listeners.delete(l) } }
  private emit() { this.jobs = [...this.jobs]; this.listeners.forEach(l => l(this.jobs)) }

  add(p: Project, s: ExportSettings): string {
    const id = uid('x_'); const dur = totalMs(p)
    if (dur <= 0) throw new Error('Timeline kosong, tidak ada yang diekspor.')
    this.snapshots.set(id, JSON.parse(JSON.stringify(p)))
    this.jobs.push({ id, name: p.name, settings: s, status: 'queued', frame: 0, totalFrames: Math.ceil((dur / 1000) * s.fps), startedAt: 0, etaMs: 0 })
    this.emit(); void this.pump(); return id
  }
  pause(id: string) { this.paused.add(id); this.upd(id, { status: 'paused' }) }
  resume(id: string) { this.paused.delete(id); this.upd(id, { status: 'running' }) }
  async cancel(id: string) { this.cancelled.add(id); this.paused.delete(id); const j = this.jobs.find(x => x.id === id); if (j && j.status === 'queued') this.upd(id, { status: 'cancelled' }) }
  clearFinished() { this.jobs = this.jobs.filter(j => j.status === 'queued' || j.status === 'running' || j.status === 'paused'); this.emit() }
  private upd(id: string, patch: Partial<ExportJobInfo>) { this.jobs = this.jobs.map(j => (j.id === id ? { ...j, ...patch } : j)); this.emit() }

  private async pump() {
    if (this.running) return; this.running = true
    try { for (;;) { const next = this.jobs.find(j => j.status === 'queued'); if (!next) break; await this.runJob(next.id) } } finally { this.running = false }
  }

  private async runJob(id: string) {
    const job = this.jobs.find(j => j.id === id)!; const p = this.snapshots.get(id)!; const s = job.settings
    const assets = new AssetManager(); assets.setProject(p); assets.muteAll = true
    this.upd(id, { status: 'running', startedAt: Date.now() })
    const totalMsV = totalMs(p)
    try {
      const comp = new Compositor(p.width, p.height, s.width / p.width)
      const start = await api().exportStart({ jobId: id, settings: s, audio: buildAudioSources(p), totalMs: totalMsV })
      if (!start.ok) throw new Error(start.error)
      const t0 = Date.now()
      for (let i = 0; i < job.totalFrames; i++) {
        while (this.paused.has(id) && !this.cancelled.has(id)) await new Promise(r => setTimeout(r, 120))
        if (this.cancelled.has(id)) { await api().exportCancel(id); this.upd(id, { status: 'cancelled' }); return }
        const t = Math.min(totalMsV - 1, (i * 1000) / s.fps)
        await assets.prepare(activeClips(p, t).map(x => x.clip).filter(c => c.kind !== 'audio'), t)
        comp.render(p, t, assets)
        const blob: Blob = await new Promise((res, rej) => comp.canvas.toBlob(b => (b ? res(b) : rej(new Error('Gagal membuat frame (canvas tainted?)'))), 'image/jpeg', s.jpegQuality))
        await api().exportFrame(id, await blob.arrayBuffer())
        const done = i + 1, el = Date.now() - t0
        if (done % 3 === 0 || done === job.totalFrames) this.upd(id, { frame: done, etaMs: (el / done) * (job.totalFrames - done) })
        if (i % 4 === 0) await new Promise(r => setTimeout(r, 0)) // beri napas ke UI (export di latar belakang)
      }
      const r = await api().exportFinish(id)
      if (!r.ok) throw new Error(r.error)
      this.upd(id, { status: 'done', frame: job.totalFrames, etaMs: 0, sizeBytes: r.sizeBytes })
      void api().notify('Export selesai', `${p.name} → ${s.outputPath}`)
      try { const hist = JSON.parse(localStorage.getItem('jayden.exports') ?? '[]'); hist.unshift({ name: p.name, path: s.outputPath, size: r.sizeBytes, at: Date.now(), w: s.width, h: s.height }); localStorage.setItem('jayden.exports', JSON.stringify(hist.slice(0, 50))) } catch { /* */ }
    } catch (e: any) {
      try { await api().exportCancel(id) } catch { /* */ }
      this.upd(id, { status: 'error', error: e.message })
    } finally { assets.disposeAll(); this.snapshots.delete(id) }
  }
}
export const exportQueue = new ExportQueue()
void resolve; void clipDur
