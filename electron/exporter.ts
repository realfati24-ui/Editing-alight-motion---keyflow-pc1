import { spawn, ChildProcessWithoutNullStreams } from 'node:child_process'
import fs from 'node:fs'
import { ffmpegPath } from './ffmpeg'
import type { AudioSource, ExportSettings } from '../src/shared/types'

/** atempo hanya menerima 0.5..2.0: rantai bila perlu. */
export function atempoChain(speed: number): string[] {
  const out: string[] = []; let s = speed
  while (s > 2) { out.push('atempo=2.0'); s /= 2 }
  while (s < 0.5) { out.push('atempo=0.5'); s /= 0.5 }
  if (Math.abs(s - 1) > 1e-4) out.push(`atempo=${s.toFixed(5)}`)
  return out
}

const sec = (ms: number) => (ms / 1000).toFixed(3)

/** Ekspresi volume piecewise-linear dari keyframe (t dalam detik, relatif awal klip). */
export function volumeExpr(kfs: { t: number; v: number }[]): string {
  const k = [...kfs].sort((a, b) => a.t - b.t)
  if (k.length === 1) return k[0].v.toFixed(4)
  const parts: string[] = [`lt(t,${sec(k[0].t)})*${k[0].v.toFixed(4)}`]
  for (let i = 0; i < k.length - 1; i++) {
    const t0 = k[i].t / 1000, t1 = k[i + 1].t / 1000, v0 = k[i].v, v1 = k[i + 1].v
    parts.push(`between(t,${t0.toFixed(3)},${t1.toFixed(3)})*(${v0.toFixed(4)}+(${(v1 - v0).toFixed(4)})*(t-${t0.toFixed(3)})/${Math.max(0.001, t1 - t0).toFixed(3)})`)
  }
  parts.push(`gte(t,${sec(k[k.length - 1].t)})*${k[k.length - 1].v.toFixed(4)}`)
  return parts.join('+')
}

export function buildAudioFilter(audio: AudioSource[], totalMs: number): { inputs: string[]; filter: string | null } {
  if (audio.length === 0) return { inputs: [], filter: null }
  const inputs: string[] = []; const chains: string[] = []
  audio.forEach((a, i) => {
    inputs.push(a.path)
    const outDurMs = Math.round((a.outMs - a.inMs) / a.speed)
    const f: string[] = [`atrim=start=${sec(a.inMs)}:end=${sec(a.outMs)}`, 'asetpts=PTS-STARTPTS', ...atempoChain(a.speed)]
    if (a.volumeKf && a.volumeKf.length) f.push(`volume='${volumeExpr(a.volumeKf).replace(/,/g, '\\,')}':eval=frame`)
    f.push(`volume=${a.volume.toFixed(4)}`)
    if (a.fadeInMs > 0) f.push(`afade=t=in:st=0:d=${sec(a.fadeInMs)}`)
    if (a.fadeOutMs > 0) f.push(`afade=t=out:st=${sec(Math.max(0, outDurMs - a.fadeOutMs))}:d=${sec(a.fadeOutMs)}`)
    f.push('aformat=sample_fmts=fltp:sample_rates=48000:channel_layouts=stereo')
    f.push(`adelay=${Math.max(0, Math.round(a.startMs))}|${Math.max(0, Math.round(a.startMs))}`)
    chains.push(`[${i + 1}:a]${f.join(',')}[a${i}]`)
  })
  const labels = audio.map((_, i) => `[a${i}]`).join('')
  const mix = audio.length === 1 ? `${labels}anull` : `${labels}amix=inputs=${audio.length}:normalize=0:dropout_transition=0`
  chains.push(`${mix},apad,atrim=end=${sec(totalMs)},alimiter=limit=0.97[aout]`)
  return { inputs, filter: chains.join(';') }
}

export function videoCodecArgs(s: ExportSettings): string[] {
  switch (s.vcodec) {
    case 'h264': return ['-c:v', 'libx264', '-preset', 'medium', '-b:v', `${s.bitrateKbps}k`, '-maxrate', `${Math.round(s.bitrateKbps * 1.5)}k`, '-bufsize', `${s.bitrateKbps * 2}k`, '-pix_fmt', 'yuv420p']
    case 'h265': return ['-c:v', 'libx265', '-preset', 'medium', '-b:v', `${s.bitrateKbps}k`, '-pix_fmt', 'yuv420p', '-tag:v', 'hvc1']
    case 'vp9': return ['-c:v', 'libvpx-vp9', '-b:v', `${s.bitrateKbps}k`, '-row-mt', '1', '-deadline', 'good', '-cpu-used', '2', '-pix_fmt', 'yuv420p']
    case 'prores': return ['-c:v', 'prores_ks', '-profile:v', '3', '-pix_fmt', 'yuv422p10le']
  }
}
export function audioCodecArgs(s: ExportSettings): string[] {
  switch (s.acodec) {
    case 'aac': return ['-c:a', 'aac', '-b:a', `${s.audioKbps}k`]
    case 'opus': return ['-c:a', 'libopus', '-b:a', `${s.audioKbps}k`]
    case 'pcm': return ['-c:a', 'pcm_s16le']
  }
}

export function validateCombo(s: ExportSettings): string | null {
  if (s.format === 'mp4' && !['h264', 'h265'].includes(s.vcodec)) return 'MP4 hanya mendukung H.264 atau H.265.'
  if (s.format === 'mp4' && s.acodec !== 'aac') return 'MP4 memakai audio AAC.'
  if (s.format === 'webm' && (s.vcodec !== 'vp9' || s.acodec !== 'opus')) return 'WebM memakai VP9 + Opus.'
  if (s.format === 'mov' && !['h264', 'prores'].includes(s.vcodec)) return 'MOV mendukung H.264 atau ProRes.'
  if (s.width % 2 || s.height % 2) return 'Lebar dan tinggi harus genap.'
  return null
}

export interface ExportJob { proc: ChildProcessWithoutNullStreams; stderr: string; outputPath: string; done: Promise<{ ok: boolean; error?: string }>; cancelled: boolean }

export function startFfmpeg(s: ExportSettings, audio: AudioSource[], totalMs: number): ExportJob {
  const bad = validateCombo(s)
  if (bad) throw new Error(bad)
  const { inputs, filter } = buildAudioFilter(audio, totalMs)
  const args = ['-y', '-hide_banner', '-f', 'image2pipe', '-framerate', String(s.fps), '-c:v', 'mjpeg', '-i', 'pipe:0']
  for (const i of inputs) args.push('-i', i)
  args.push('-map', '0:v')
  if (filter) args.push('-filter_complex', filter, '-map', '[aout]', ...audioCodecArgs(s))
  else args.push('-an')
  args.push(...videoCodecArgs(s), '-r', String(s.fps), '-s', `${s.width}x${s.height}`)
  if (filter) args.push('-t', sec(totalMs))
  if (s.format === 'mp4' || s.format === 'mov') args.push('-movflags', '+faststart')
  args.push(s.outputPath)
  const proc = spawn(ffmpegPath(), args, { windowsHide: true })
  const job: ExportJob = { proc, stderr: '', outputPath: s.outputPath, cancelled: false, done: null as any }
  proc.stderr.on('data', d => { job.stderr += d.toString(); if (job.stderr.length > 30000) job.stderr = job.stderr.slice(-30000) })
  job.done = new Promise(res => {
    proc.on('error', e => res({ ok: false, error: e.message }))
    proc.on('close', code => {
      if (job.cancelled) { try { fs.unlinkSync(s.outputPath) } catch { /* ignore */ } return res({ ok: false, error: 'Dibatalkan' }) }
      res(code === 0 ? { ok: true } : { ok: false, error: `FFmpeg gagal (kode ${code}):\n${job.stderr.split('\n').slice(-8).join('\n')}` })
    })
  })
  proc.stdin.on('error', () => { /* ditangani lewat done */ })
  return job
}

export function writeFrame(job: ExportJob, buf: Buffer): Promise<void> {
  return new Promise((resolve, reject) => {
    if (job.proc.exitCode !== null) return reject(new Error('FFmpeg sudah berhenti: ' + job.stderr.split('\n').slice(-3).join(' ')))
    const ok = job.proc.stdin.write(buf, err => err && reject(err))
    if (ok) resolve(); else job.proc.stdin.once('drain', () => resolve())
  })
}

export async function finish(job: ExportJob): Promise<{ ok: boolean; error?: string; sizeBytes?: number }> {
  job.proc.stdin.end()
  const r = await job.done
  if (r.ok) return { ...r, sizeBytes: fs.statSync(job.outputPath).size }
  return r
}

export function cancel(job: ExportJob) { job.cancelled = true; try { job.proc.stdin.destroy() } catch { /* */ } job.proc.kill('SIGKILL') }
