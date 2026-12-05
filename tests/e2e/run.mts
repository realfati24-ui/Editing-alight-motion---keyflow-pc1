import { chromium } from 'playwright'
import { build } from 'esbuild'
import http from 'node:http'
import fs from 'node:fs'
import path from 'node:path'
import assert from 'node:assert/strict'
import { execFileSync, spawnSync } from 'node:child_process'
import * as ff from '../../electron/ffmpeg'
import * as ex from '../../electron/exporter'

process.env.JAYDEN_FFMPEG ||= 'ffmpeg'; process.env.JAYDEN_FFPROBE ||= 'ffprobe'
const W = (process.env.TMPDIR || '/tmp') + '/jayden-e2e'; fs.rmSync(W, { recursive: true, force: true }); fs.mkdirSync(W, { recursive: true })
const sh = (...a: string[]) => execFileSync('ffmpeg', ['-v', 'error', '-y', ...a])
// sumber uji: VP9/webm (Chromium headless tanpa codec proprietari). Di Electron, H.264 juga didukung.
sh('-f', 'lavfi', '-i', 'testsrc2=size=640x360:rate=30:duration=4', '-f', 'lavfi', '-i', 'sine=f=440:d=4', '-c:v', 'libvpx-vp9', '-b:v', '800k', '-c:a', 'libopus', '-shortest', `${W}/clipA.webm`)
sh('-f', 'lavfi', '-i', 'smptebars=size=640x360:rate=30:duration=3', '-c:v', 'libvpx-vp9', '-b:v', '600k', `${W}/clipB.webm`)
sh('-f', 'lavfi', '-i', 'sine=f=660:d=5', `${W}/music.wav`)
sh('-f', 'lavfi', '-i', 'color=c=0x2266ff:s=500x500', '-frames:v', '1', `${W}/blue.png`)
sh('-f', 'lavfi', '-i', 'testsrc2=size=640x360:rate=25:duration=2', '-c:v', 'mpeg4', `${W}/legacy.avi`)

const server = http.createServer((req, res) => {
  const u = new URL(req.url!, 'http://x')
  if (u.pathname === '/') { res.setHeader('content-type', 'text/html'); return res.end('<html><body></body></html>') }
  if (u.pathname.startsWith('/f/')) {
    const f = decodeURIComponent(u.pathname.slice(3)); if (!fs.existsSync(f)) { res.statusCode = 404; return res.end() }
    const st = fs.statSync(f); res.setHeader('Access-Control-Allow-Origin', '*'); res.setHeader('Accept-Ranges', 'bytes')
    const m = /bytes=(\d*)-(\d*)/.exec(req.headers.range ?? '')
    if (m) { const s = m[1] ? +m[1] : 0, e = m[2] ? +m[2] : st.size - 1; res.statusCode = 206; res.setHeader('Content-Range', `bytes ${s}-${e}/${st.size}`); res.setHeader('Content-Length', e - s + 1); fs.createReadStream(f, { start: s, end: e }).pipe(res) }
    else { res.setHeader('Content-Length', st.size); fs.createReadStream(f).pipe(res) }
    return
  }
  res.statusCode = 404; res.end()
})
await new Promise<void>(r => server.listen(0, r)); const port = (server.address() as any).port

const jobs = new Map<string, ex.ExportJob>(); const store: Record<string, string> = {}
const bridge: Record<string, (...a: any[]) => any> = {
  probe: p => ff.probe(p), needsProxy: p => ff.needsProxy(p), makeProxy: p => ff.makeProxy(p, W + '/cache'),
  thumbnail: (p, at) => ff.thumbnail(p, at, W + '/cache'), analyze: p => ff.analyze(p),
  getSettings: () => ({ previewQuality: 'half' }), notify: () => {}, filesExist: (ps: string[]) => ps.map(p => fs.existsSync(p)),
  saveProject: (id: string, json: string) => { store[id] = json }, loadProject: (id: string) => store[id], listProjects: () => [], autosaveProject: () => {},
  exportStart: (s: any) => { try { jobs.set(s.jobId, ex.startFfmpeg(s.settings, s.audio, s.totalMs)); return { ok: true } } catch (e: any) { return { ok: false, error: e.message } } },
  exportFrame: async (id: string, arr: number[]) => { await ex.writeFrame(jobs.get(id)!, Buffer.from(arr)) },
  exportFinish: async (id: string) => { const r = await ex.finish(jobs.get(id)!); jobs.delete(id); return r },
  exportCancel: (id: string) => { const j = jobs.get(id); if (j) { ex.cancel(j); jobs.delete(id) } }
}

const bundle = await build({ entryPoints: ['tests/e2e/entry.ts'], bundle: true, write: false, format: 'iife', platform: 'browser', define: { 'process.env.NODE_ENV': '"test"' }, loader: {} })
const browser = await chromium.launch({ executablePath: process.env.CHROME || undefined, args: ['--no-sandbox', '--autoplay-policy=no-user-gesture-required'] })
const page = await browser.newPage()
const logs: string[] = []
page.on('pageerror', e => logs.push('PAGEERR ' + e.message)); page.on('console', m => { if (m.type() === 'error') logs.push('CONSOLE ' + m.text()) })
await page.exposeFunction('__bridge', async (name: string, args: any[]) => {
  const r = await bridge[name](...args); return r === undefined ? null : r
})
await page.goto(`http://127.0.0.1:${port}/`)
await page.addScriptTag({ content: `
  const names = ${JSON.stringify(Object.keys(bridge))};
  window.jayden = Object.fromEntries(names.map(n => [n, (...a) => window.__bridge(n, a)]));
  window.jayden.exportFrame = (id, buf) => window.__bridge('exportFrame', [id, Array.from(new Uint8Array(buf))]);
  window.jayden.pathToUrl = p => 'http://127.0.0.1:${port}/f/' + encodeURIComponent(p);
` })
await page.addScriptTag({ content: bundle.outputFiles[0].text })

const R = <T,>(fn: any, arg?: any): Promise<T> => page.evaluate(fn, arg)
const ok = (m: string) => console.log('  ok  ' + m)

// 1. Impor media (webm, wav, png, avi->proxy, file rusak)
await R(() => { const E = (window as any).E; E.actions.newProject(E.newProject('E2E', 640, 360, 30, '#101820')) })
const imported: any[] = await R(async (paths: string[]) => (window as any).E.importMedia(paths), [`${W}/clipA.webm`, `${W}/clipB.webm`, `${W}/music.wav`, `${W}/blue.png`, `${W}/legacy.avi`])
assert.equal(imported.length, 5)
assert.deepEqual(imported.map(m => m.kind), ['video', 'video', 'audio', 'image', 'video'])
assert.ok(imported[4].proxy, 'avi harus dapat proxy'); assert.ok(imported[0].thumb.includes('/f/'))
assert.ok(imported[0].hasAudio && !imported[1].hasAudio)
ok(`impor 5 media (video/audio/gambar/avi→proxy), thumbnail & metadata`)
await R(async () => { const E = (window as any).E; await E.importMedia(['/tmp/e2e/tidak_ada.mp4']) })
assert.ok(await R(() => (window as any).E.getState().toasts.some((t: any) => t.kind === 'error')), 'harus ada toast error untuk file hilang')
ok('file tidak ada → toast error jelas')

// 2. Susun timeline: A (4s) + B (3s) berurutan, gambar sebagai overlay animasi, teks, musik
const info: any = await R(() => {
  const E = (window as any).E, a = E.actions, g = E.getState
  const m = g().project.media
  a.placeMedia(m[0], 0); a.placeMedia(m[1], 4000)
  const vidId = g().project.tracks.flatMap((t: any) => t.clips).find((c: any) => c.name === 'clipA.webm').id
  // efek + keyframe + transisi pada klip B
  const bId = g().project.tracks.flatMap((t: any) => t.clips).find((c: any) => c.name === 'clipB.webm').id
  a.updateClip(bId, (c: any) => ({ ...c, effects: [E.newFx('rgbSplit')], transitionIn: { type: 'fade', durMs: 800, intensity: 1, direction: 'left' } }))
  a.updateClip(vidId, (c: any) => ({ ...c, keyframes: { scaleX: [E.kf(0, 1, 'easeInOut'), E.kf(2000, 1.5)], scaleY: [E.kf(0, 1, 'easeInOut'), E.kf(2000, 1.5)] } }))
  const txt = E.newClip('text', { text: 'Jayden Edit', fontSize: 70, startMs: 500, outMs: 3000, textAnim: 'pop' })
  a.addClipToTrack(txt, 'text')
  a.placeMedia(m[3], 1000)    // gambar biru di overlay/video
  a.placeMedia(m[2], 0)       // musik 5 dtk
  return { total: E.T.totalMs(g().project), tracks: g().project.tracks.filter((t: any) => t.clips.length).map((t: any) => t.kind + ':' + t.clips.length) }
})
console.log('     timeline:', JSON.stringify(info))
assert.equal(info.total, 7000)
ok('timeline tersusun, total 7000 ms')

// 3. Preview: seek tepat & piksel (klip A frame t=1s)
const px: any = await R(async () => {
  const E = (window as any).E; await E.playback.renderAt(1000)
  const c = E.playback.comp.canvas as HTMLCanvasElement; const d = c.getContext('2d')!.getImageData(0, 0, c.width, c.height).data
  let nonBg = 0; for (let i = 0; i < d.length; i += 40) if (Math.abs(d[i] - 16) + Math.abs(d[i + 1] - 24) > 30) nonBg++
  return { w: c.width, h: c.height, nonBg }
})
assert.equal(px.w, 320); assert.ok(px.nonBg > 300, 'preview harus berisi video: ' + px.nonBg)
ok(`preview menggambar frame video nyata (${px.w}x${px.h} @ kualitas half)`)

// 4. Playback nyata 800 ms: playhead maju, tidak error
const pb: any = await R(async () => {
  const E = (window as any).E; E.actions.setPlayhead(500); E.playback.play(); await new Promise(r => setTimeout(r, 900)); const mid = E.getState().playhead; const playing = E.getState().playing; E.playback.pause(); return { mid, playing, after: E.getState().playing }
})
assert.ok(pb.playing && pb.mid > 1100 && pb.mid < 1800, 'playhead ' + pb.mid); assert.equal(pb.after, false)
ok(`playback jalan (playhead 500→${Math.round(pb.mid)} ms) lalu pause`)

// 5. Simpan & buka kembali tanpa kehilangan data
const rt: any = await R(async () => {
  const E = (window as any).E, g = E.getState
  const orig = JSON.parse(JSON.stringify(g().project.tracks)); await E.actions.save(); const id = g().project.id
  const json = await (window as any).jayden.loadProject(id); const re = E.parseProject(json)
  return { orig, re: JSON.parse(JSON.stringify(re.tracks)), media: re.media.length, name: re.name }
})
assert.deepEqual(rt.re, rt.orig); assert.equal(rt.media, 5)
const clipsN = rt.re.reduce((n: number, t: any) => n + t.clips.length, 0); assert.equal(clipsN, 5)
const kfN = rt.re.flatMap((t: any) => t.clips).filter((c: any) => c.keyframes.scaleX).length; assert.equal(kfN, 1)
ok('simpan → buka kembali: 5 klip, efek & keyframe utuh')

// 6. Undo/redo
const ur: any = await R(() => { const E = (window as any).E, g = E.getState, a = E.actions; const n0 = E.T.allClips(g().project).length; a.select([g().project.tracks.flatMap((t: any) => t.clips)[0].id]); a.deleteSelected(); const n1 = E.T.allClips(g().project).length; a.undo(); const n2 = E.T.allClips(g().project).length; a.redo(); const n3 = E.T.allClips(g().project).length; a.undo(); return [n0, n1, n2, n3] })
assert.deepEqual(ur, [5, 4, 5, 4]); ok('hapus/undo/redo via store')

// 7. EXPORT: webm vp9+opus 640x360 @ 30fps, total 7 dtk (210 frame)
const t0 = Date.now()
const res: any = await R(async (out: string) => {
  const E = (window as any).E, g = E.getState
  const s = { format: 'webm', vcodec: 'vp9', acodec: 'opus', width: 640, height: 360, fps: 15, bitrateKbps: 1500, audioKbps: 128, outputPath: out, jpegQuality: 0.92 }
  const id = E.exportQueue.add(g().project, s)
  for (let i = 0; i < 600; i++) { await new Promise(r => setTimeout(r, 200)); const j = E.exportQueue.jobs.find((x: any) => x.id === id); if (['done', 'error', 'cancelled'].includes(j.status)) return j }
  return { status: 'timeout' }
}, `${W}/out.webm`)
console.log(`     export: status=${res.status} frames=${res.frame}/${res.totalFrames} ukuran=${res.sizeBytes} waktu=${((Date.now() - t0) / 1000).toFixed(1)}s ${res.error ?? ''}`)
assert.equal(res.status, 'done', res.error)
const pj = JSON.parse(execFileSync('ffprobe', ['-v', 'error', '-print_format', 'json', '-show_format', '-show_streams', `${W}/out.webm`]).toString())
const vs = pj.streams.find((s: any) => s.codec_type === 'video'), as = pj.streams.find((s: any) => s.codec_type === 'audio')
assert.equal(vs.codec_name, 'vp9'); assert.equal(vs.width, 640); assert.equal(vs.height, 360); assert.ok(as && as.codec_name === 'opus')
assert.ok(Math.abs(parseFloat(pj.format.duration) - 7) < 0.3, 'durasi ' + pj.format.duration)
ok(`export webm valid: vp9 640x360, opus, durasi ${parseFloat(pj.format.duration).toFixed(2)} s`)

// 8. Verifikasi isi: audio tidak senyap & frame 2.0 s memuat video (bukan hitam), frame 6.0 s memuat bars + RGB split
const vol = spawnSync('ffmpeg', ['-i', `${W}/out.webm`, '-af', 'volumedetect', '-f', 'null', '-'], { encoding: 'utf8' }).stderr
const mean = parseFloat(/mean_volume: (-?[\d.]+)/.exec(vol)?.[1] ?? '-99'); assert.ok(mean > -45, 'audio senyap ' + mean)
sh('-ss', '2', '-i', `${W}/out.webm`, '-frames:v', '1', `${W}/f2.png`); sh('-ss', '6', '-i', `${W}/out.webm`, '-frames:v', '1', `${W}/f6.png`)
const stat = (f: string) => { const o = spawnSync('ffmpeg', ['-i', f, '-vf', 'signalstats,metadata=print', '-f', 'null', '-'], { encoding: 'utf8' }).stderr; return { yavg: parseFloat(/YAVG=([\d.]+)/.exec(o)![1]), sat: parseFloat(/SATAVG=([\d.]+)/.exec(o)![1]) } }
const s2 = stat(`${W}/f2.png`), s6 = stat(`${W}/f6.png`)
assert.ok(s2.yavg > 40 && s2.sat > 10, JSON.stringify(s2)); assert.ok(s6.yavg > 40 && s6.sat > 10, JSON.stringify(s6))
ok(`isi export benar: audio mean ${mean} dB; frame@2s Y=${s2.yavg.toFixed(0)}, frame@6s Y=${s6.yavg.toFixed(0)} (bukan hitam)`)
fs.copyFileSync(`${W}/f2.png`, '/tmp/shots/export_f2.png'); fs.copyFileSync(`${W}/f6.png`, '/tmp/shots/export_f6.png')

// 9. Batalkan export di tengah jalan
const cx: any = await R(async (out: string) => {
  const E = (window as any).E, g = E.getState
  const id = E.exportQueue.add(g().project, { format: 'mp4', vcodec: 'h264', acodec: 'aac', width: 640, height: 360, fps: 30, bitrateKbps: 1500, audioKbps: 128, outputPath: out, jpegQuality: 0.9 })
  await new Promise(r => setTimeout(r, 1500)); E.exportQueue.pause(id); await new Promise(r => setTimeout(r, 400))
  const paused = E.exportQueue.jobs.find((x: any) => x.id === id).status; E.exportQueue.resume(id); await new Promise(r => setTimeout(r, 300)); await E.exportQueue.cancel(id)
  for (let i = 0; i < 50; i++) { await new Promise(r => setTimeout(r, 200)); const j = E.exportQueue.jobs.find((x: any) => x.id === id); if (j.status === 'cancelled' || j.status === 'error' || j.status === 'done') return { paused, status: j.status, frame: j.frame } }
  return { paused, status: 'timeout' }
}, `${W}/cancel.mp4`)
assert.equal(cx.paused, 'paused'); assert.equal(cx.status, 'cancelled'); assert.equal(fs.existsSync(`${W}/cancel.mp4`), false)
ok(`pause → resume → cancel berfungsi (berhenti di frame ${cx.frame}, file parsial dihapus)`)

const real = logs.filter(l => !/Failed to load resource|net::ERR/.test(l))
console.log(real.length ? '\nLOG PERINGATAN:\n' + real.join('\n') : '\ntidak ada error console/page')
await browser.close(); server.close(); console.log('\nE2E lulus')
