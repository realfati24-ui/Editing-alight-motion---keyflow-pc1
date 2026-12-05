import { spawn } from 'node:child_process'
import path from 'node:path'
import fs from 'node:fs'
import type { ProbeResult, AnalyzeResult } from '../src/shared/types'

function unpacked(p: string | null): string {
  if (!p) throw new Error('Binary ffmpeg tidak ditemukan. Jalankan: npm install')
  return p.replace('app.asar' + path.sep, 'app.asar.unpacked' + path.sep)
}

export function ffmpegPath(): string {
  if (process.env.JAYDEN_FFMPEG) return process.env.JAYDEN_FFMPEG
  // eslint-disable-next-line @typescript-eslint/no-var-requires
  return unpacked(require('ffmpeg-static') as string)
}
export function ffprobePath(): string {
  if (process.env.JAYDEN_FFPROBE) return process.env.JAYDEN_FFPROBE
  return unpacked((require('ffprobe-static') as { path: string }).path)
}

export function run(bin: string, args: string[], opts: { maxBuffer?: number } = {}): Promise<{ stdout: Buffer; stderr: string }> {
  return new Promise((resolve, reject) => {
    const p = spawn(bin, args, { windowsHide: true })
    const out: Buffer[] = []; let err = ''; let size = 0
    p.stdout.on('data', d => { size += d.length; if (size <= (opts.maxBuffer ?? 512 * 1024 * 1024)) out.push(d) })
    p.stderr.on('data', d => { err += d.toString(); if (err.length > 20000) err = err.slice(-20000) })
    p.on('error', reject)
    p.on('close', code => (code === 0 ? resolve({ stdout: Buffer.concat(out), stderr: err }) : reject(new Error(`ffmpeg gagal (kode ${code}): ${err.split('\n').slice(-6).join('\n')}`))))
  })
}

const IMAGE_EXT = new Set(['.png', '.jpg', '.jpeg', '.webp', '.bmp', '.gif'])
export const isImagePath = (p: string) => IMAGE_EXT.has(path.extname(p).toLowerCase())

export async function probe(file: string): Promise<ProbeResult> {
  if (!fs.existsSync(file)) throw new Error(`File tidak ditemukan: ${file}`)
  const { stdout } = await run(ffprobePath(), ['-v', 'error', '-print_format', 'json', '-show_format', '-show_streams', file])
  const j = JSON.parse(stdout.toString())
  const v = (j.streams ?? []).find((s: any) => s.codec_type === 'video' && s.disposition?.attached_pic !== 1) ?? (j.streams ?? []).find((s: any) => s.codec_type === 'video')
  const a = (j.streams ?? []).find((s: any) => s.codec_type === 'audio')
  const img = isImagePath(file)
  if (!v && !a) throw new Error('Format tidak didukung: tidak ada stream video/audio yang bisa dibaca.')
  let fps = 0
  if (v?.avg_frame_rate && v.avg_frame_rate !== '0/0') { const [n, d] = v.avg_frame_rate.split('/').map(Number); fps = d ? n / d : n }
  const dur = parseFloat(j.format?.duration ?? v?.duration ?? a?.duration ?? '0') || 0
  return {
    path: file, durationMs: img ? 0 : Math.round(dur * 1000), hasVideo: !!v, hasAudio: !!a,
    width: v?.width ?? 0, height: v?.height ?? 0, pixFmt: v?.pix_fmt ?? '', fps: Math.round(fps * 100) / 100,
    vcodec: v?.codec_name ?? '', acodec: a?.codec_name ?? '', format: j.format?.format_name ?? '', sizeBytes: Number(j.format?.size ?? 0), isImage: img
  }
}

/** Chromium (Electron) hanya memutar H.264/VP8/VP9/AV1 8-bit 4:2:0 di mp4/mov/webm/mkv. Selain itu butuh proxy. */
export function needsProxy(p: ProbeResult): boolean {
  if (p.isImage || !p.hasVideo) return false
  const codecOk = ['h264', 'vp8', 'vp9', 'av1'].includes(p.vcodec)
  const containerOk = /mp4|mov|webm|matroska/.test(p.format)
  const pixOk = !/10le|10be|12le|444|422|gbr/.test(p.pixFmt ?? '')
  return !(codecOk && containerOk && pixOk)
}

export async function makeProxy(file: string, cacheDir: string): Promise<string> {
  fs.mkdirSync(cacheDir, { recursive: true })
  const st = fs.statSync(file)
  const key = Buffer.from(file + st.size + st.mtimeMs).toString('base64url').slice(-24)
  const out = path.join(cacheDir, `${path.basename(file, path.extname(file))}_${key}.proxy.mp4`)
  if (fs.existsSync(out) && fs.statSync(out).size > 1000) return out
  await run(ffmpegPath(), ['-y', '-i', file, '-vf', 'scale=-2:min(1080\\,ih),format=yuv420p', '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '20', '-g', '15', '-c:a', 'aac', '-b:a', '160k', '-movflags', '+faststart', out])
  return out
}

export async function thumbnail(file: string, atSec: number, cacheDir: string): Promise<string> {
  fs.mkdirSync(cacheDir, { recursive: true })
  const key = Buffer.from(file + atSec).toString('base64url').slice(-28)
  const out = path.join(cacheDir, `th_${key}.jpg`)
  if (fs.existsSync(out)) return out
  await run(ffmpegPath(), ['-y', '-ss', String(Math.max(0, atSec)), '-i', file, '-frames:v', '1', '-vf', 'scale=320:-2', '-q:v', '4', out])
  return out
}

/** Waveform (puncak per 1/50 dtk) + deteksi beat (spectral-flux sederhana dari energi). */
export async function analyze(file: string): Promise<AnalyzeResult> {
  const { stdout } = await run(ffmpegPath(), ['-v', 'error', '-i', file, '-vn', '-ac', '1', '-ar', '11025', '-f', 's16le', '-'])
  const n = stdout.length >> 1, sr = 11025, pps = 50, win = Math.floor(sr / pps)
  const peaks: number[] = []
  const energy: number[] = []
  for (let i = 0; i + win <= n; i += win) {
    let mx = 0, sum = 0
    for (let j = 0; j < win; j++) { const v = Math.abs(stdout.readInt16LE((i + j) * 2)) / 32768; if (v > mx) mx = v; sum += v * v }
    peaks.push(Math.round(mx * 1000) / 1000); energy.push(Math.sqrt(sum / win))
  }
  // onset: energi naik tajam dibanding rata-rata lokal
  const beats: number[] = []; const lw = 25; let last = -1e9
  for (let i = lw; i < energy.length; i++) {
    let avg = 0; for (let k = i - lw; k < i; k++) avg += energy[k]; avg /= lw
    const flux = energy[i] - energy[i - 1]
    if (energy[i] > avg * 1.45 + 0.02 && flux > 0.015 && i * 20 - last > 280) { beats.push(i * 20); last = i * 20 }
  }
  return { peaks, beats, peaksPerSec: pps }
}
