import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import fs from 'node:fs'
import { startFfmpeg, writeFrame, finish, cancel, buildAudioFilter, atempoChain, validateCombo, volumeExpr } from '../electron/exporter'
import type { ExportSettings } from '../src/shared/types'

process.env.JAYDEN_FFMPEG = process.env.JAYDEN_FFMPEG || 'ffmpeg'
const probe = (f: string) => JSON.parse(execFileSync('ffprobe', ['-v', 'error', '-print_format', 'json', '-show_format', '-show_streams', f]).toString())

function frame(i: number): Buffer {
  return execFileSync('ffmpeg', ['-v', 'error', '-f', 'lavfi', '-i', `testsrc2=size=320x180:rate=1`, '-vf', `hue=h=${i * 6}`, '-frames:v', '1', '-f', 'image2pipe', '-c:v', 'mjpeg', '-q:v', '3', '-'])
}
const base: ExportSettings = { format: 'mp4', vcodec: 'h264', acodec: 'aac', width: 320, height: 180, fps: 30, bitrateKbps: 1500, audioKbps: 128, outputPath: '', jpegQuality: 0.95 }

async function run(name: string, s: ExportSettings, audio: any[], frames: number) {
  s.outputPath = `/tmp/exp/${name}`
  const totalMs = Math.round((frames / s.fps) * 1000)
  const job = startFfmpeg(s, audio, totalMs)
  const f = frame(0)
  for (let i = 0; i < frames; i++) await writeFrame(job, f)
  const r = await finish(job)
  assert.ok(r.ok, r.error ?? ""); assert.ok((r.sizeBytes ?? 0) > 1000)
  return probe(s.outputPath)
}

;(async () => {
  const prod = (sp: number) => atempoChain(sp).reduce((m, a) => m * parseFloat(a.split('=')[1]), 1)
  assert.deepEqual(atempoChain(1), [])
  for (const sp of [0.25, 0.5, 1.5, 2, 3, 4]) { assert.ok(Math.abs(prod(sp) - sp) < 1e-3, 'speed ' + sp); atempoChain(sp).forEach(a => { const v = parseFloat(a.split('=')[1]); assert.ok(v >= 0.5 && v <= 2.0001) }) }
  assert.ok(validateCombo({ ...base, format: 'mp4', vcodec: 'vp9' })); assert.equal(validateCombo(base), null)
  assert.ok(validateCombo({ ...base, width: 321 }))
  assert.ok(volumeExpr([{ t: 0, v: 0 }, { t: 1000, v: 1 }]).includes('between'))
  assert.equal(buildAudioFilter([], 1000).filter, null)

  // 1) MP4 tanpa audio, 60 frame @30 = 2s
  let j = await run('noaudio.mp4', { ...base }, [], 60)
  assert.equal(j.streams.filter((s: any) => s.codec_type === 'audio').length, 0)
  const v = j.streams.find((s: any) => s.codec_type === 'video')
  assert.equal(v.codec_name, 'h264'); assert.equal(v.width, 320); assert.equal(v.height, 180)
  assert.ok(Math.abs(parseFloat(j.format.duration) - 2) < 0.1, 'dur ' + j.format.duration)
  console.log('  ok  mp4 tanpa audio, valid h264 320x180 2s')

  // 2) MP4 dengan 2 audio: mix, speed 2x, fade, delay; total 3s
  j = await run('mix.mp4', { ...base }, [
    { path: '/tmp/exp/a440.wav', startMs: 0, inMs: 1000, outMs: 4000, speed: 1, volume: 0.8, fadeInMs: 200, fadeOutMs: 300 },
    { path: '/tmp/exp/a880.wav', startMs: 1000, inMs: 0, outMs: 4000, speed: 2, volume: 1, fadeInMs: 0, fadeOutMs: 0, volumeKf: [{ t: 0, v: 0 }, { t: 1000, v: 1 }] }
  ], 90)
  const au = j.streams.find((s: any) => s.codec_type === 'audio'); assert.ok(au); assert.equal(au.codec_name, 'aac')
  assert.ok(Math.abs(parseFloat(j.format.duration) - 3) < 0.15, 'dur ' + j.format.duration)
  // audio benar-benar ada isinya (bukan senyap)
  const vol = execFileSync('ffmpeg', ['-v', 'info', '-i', '/tmp/exp/mix.mp4', '-af', 'volumedetect', '-f', 'null', '-'], { stdio: ['ignore', 'pipe', 'pipe'] })
  void vol
  const out = require('node:child_process').spawnSync('ffmpeg', ['-i', '/tmp/exp/mix.mp4', '-af', 'volumedetect', '-f', 'null', '-'], { encoding: 'utf8' }).stderr
  const mean = parseFloat(/mean_volume: (-?[\d.]+) dB/.exec(out)![1]); assert.ok(mean > -40, 'audio senyap? ' + mean)
  console.log(`  ok  mp4 + mix 2 audio (speed/fade/delay/keyframe volume), durasi ${j.format.duration}s, mean ${mean} dB`)

  // 3) WebM VP9+Opus
  j = await run('o.webm', { ...base, format: 'webm', vcodec: 'vp9', acodec: 'opus' }, [{ path: '/tmp/exp/a440.wav', startMs: 0, inMs: 0, outMs: 2000, speed: 1, volume: 1, fadeInMs: 0, fadeOutMs: 0 }], 60)
  assert.equal(j.streams.find((s: any) => s.codec_type === 'video').codec_name, 'vp9'); assert.equal(j.streams.find((s: any) => s.codec_type === 'audio').codec_name, 'opus')
  console.log('  ok  webm vp9 + opus')

  // 4) MOV ProRes
  j = await run('o.mov', { ...base, format: 'mov', vcodec: 'prores', acodec: 'pcm' }, [], 30)
  assert.equal(j.streams.find((s: any) => s.codec_type === 'video').codec_name, 'prores')
  console.log('  ok  mov prores')

  // 5) H.265
  j = await run('h265.mp4', { ...base, vcodec: 'h265' }, [], 30)
  assert.equal(j.streams.find((s: any) => s.codec_type === 'video').codec_name, 'hevc')
  console.log('  ok  mp4 h265')

  // 6) Batalkan: file parsial dihapus
  const s = { ...base, outputPath: '/tmp/exp/cancel.mp4' }
  const job = startFfmpeg(s, [], 5000); const f = frame(1)
  for (let i = 0; i < 10; i++) await writeFrame(job, f)
  cancel(job); const r = await job.done
  assert.equal(r.ok, false); assert.equal(fs.existsSync(s.outputPath), false)
  console.log('  ok  cancel menghapus file parsial')
  console.log('\nexport test lulus')
})().catch(e => { console.error('GAGAL', e); process.exit(1) })
