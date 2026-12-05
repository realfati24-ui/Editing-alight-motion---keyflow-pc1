import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import fs from 'node:fs'
import { probe, needsProxy, makeProxy, analyze, thumbnail } from '../electron/ffmpeg'
process.env.JAYDEN_FFMPEG = process.env.JAYDEN_FFMPEG || 'ffmpeg'
process.env.JAYDEN_FFPROBE = process.env.JAYDEN_FFPROBE || 'ffprobe'
const D = '/tmp/media'; fs.rmSync(D, { recursive: true, force: true }); fs.mkdirSync(D, { recursive: true })
const ff = (...a: string[]) => execFileSync('ffmpeg', ['-v', 'error', '-y', ...a])

;(async () => {
  // klik tiap 0.5 dtk (beat 120 BPM) selama 6 dtk
  ff('-f', 'lavfi', '-i', 'aevalsrc=0.9*sin(2*PI*1000*t)*lt(mod(t\\,0.5)\\,0.04):s=44100:d=6', `${D}/beats.wav`)
  const a = await analyze(`${D}/beats.wav`)
  assert.ok(a.peaks.length > 250, 'peaks ' + a.peaks.length)
  assert.ok(a.beats.length >= 9 && a.beats.length <= 13, 'beats ' + a.beats.length + ' ' + a.beats.join(','))
  const gaps = a.beats.slice(1).map((b, i) => b - a.beats[i]); const avg = gaps.reduce((x, y) => x + y, 0) / gaps.length
  assert.ok(Math.abs(avg - 500) < 60, 'avg gap ' + avg)
  console.log(`  ok  analyze: ${a.peaks.length} puncak waveform, ${a.beats.length} beat, rata-rata jarak ${Math.round(avg)} ms`)

  ff('-f', 'lavfi', '-i', 'testsrc2=size=640x360:rate=30:duration=2', '-f', 'lavfi', '-i', 'sine=f=440:d=2', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-shortest', `${D}/ok.mp4`)
  const p = await probe(`${D}/ok.mp4`)
  assert.equal(p.width, 640); assert.equal(p.height, 360); assert.ok(p.hasAudio && p.hasVideo); assert.ok(Math.abs(p.durationMs - 2000) < 100); assert.equal(p.fps, 30)
  assert.equal(needsProxy(p), false)
  console.log('  ok  probe mp4 h264 + needsProxy=false')

  ff('-f', 'lavfi', '-i', 'testsrc2=size=640x360:rate=25:duration=2', '-c:v', 'mpeg4', `${D}/old.avi`)
  const q = await probe(`${D}/old.avi`); assert.equal(needsProxy(q), true)
  const prox = await makeProxy(`${D}/old.avi`, `${D}/cache`); const pp = await probe(prox)
  assert.equal(pp.vcodec, 'h264'); assert.equal(needsProxy(pp), false)
  assert.equal(await makeProxy(`${D}/old.avi`, `${D}/cache`), prox) // cache hit
  console.log('  ok  avi/mpeg4 -> proxy h264 (di-cache)')

  ff('-f', 'lavfi', '-i', 'testsrc2=size=640x360:rate=30:duration=2', '-c:v', 'libx264', '-pix_fmt', 'yuv444p', `${D}/p444.mp4`)
  assert.equal(needsProxy(await probe(`${D}/p444.mp4`)), true)
  console.log('  ok  h264 4:4:4 terdeteksi butuh proxy')

  ff('-f', 'lavfi', '-i', 'color=c=red:s=100x100', '-frames:v', '1', `${D}/i.png`)
  const im = await probe(`${D}/i.png`); assert.ok(im.isImage); assert.equal(im.durationMs, 0)
  console.log('  ok  probe gambar')

  const th = await thumbnail(`${D}/ok.mp4`, 0.5, `${D}/cache`); assert.ok(fs.statSync(th).size > 500)
  console.log('  ok  thumbnail')

  fs.writeFileSync(`${D}/bad.mp4`, 'bukan video')
  await assert.rejects(() => probe(`${D}/bad.mp4`))
  await assert.rejects(() => probe(`${D}/tidakada.mp4`), /tidak ditemukan/)
  console.log('  ok  file rusak / hilang -> error jelas')
  console.log('\nmedia test lulus')
})().catch(e => { console.error('GAGAL', e); process.exit(1) })
