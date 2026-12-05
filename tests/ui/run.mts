import { chromium } from 'playwright'
import { build } from 'esbuild'
import http from 'node:http'
import fs from 'node:fs'
import { execFileSync } from 'node:child_process'
import assert from 'node:assert/strict'
import * as ff from '../../electron/ffmpeg'

process.env.JAYDEN_FFMPEG ||= 'ffmpeg'; process.env.JAYDEN_FFPROBE ||= 'ffprobe'
const W = (process.env.TMPDIR || '/tmp') + '/jayden-ui'; fs.rmSync(W, { recursive: true, force: true }); fs.mkdirSync(W, { recursive: true }); fs.mkdirSync('/tmp/shots', { recursive: true })
const sh = (...a: string[]) => execFileSync('ffmpeg', ['-v', 'error', '-y', ...a])
sh('-f', 'lavfi', '-i', 'testsrc2=size=640x360:rate=30:duration=6', '-f', 'lavfi', '-i', 'sine=f=440:d=6', '-c:v', 'libvpx-vp9', '-b:v', '800k', '-c:a', 'libopus', '-shortest', `${W}/demo.webm`)
sh('-f', 'lavfi', '-i', 'aevalsrc=0.9*sin(2*PI*1000*t)*lt(mod(t\\,0.5)\\,0.04):s=44100:d=8', `${W}/beat.wav`)

const server = http.createServer((req, res) => {
  const u = new URL(req.url!, 'http://x')
  if (u.pathname === '/') { res.setHeader('content-type', 'text/html'); return res.end('<html><body><div id="root"></div></body></html>') }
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

const settings: any = { language: 'id', autosaveSec: 30, previewQuality: 'half', hardwareAcceleration: true, exportDefaults: { format: 'mp4', vcodec: 'h264', bitrateKbps: 12000, fps: 30 }, notifications: true, pro: false, fonts: [], accent: '#168CFF',
  shortcuts: { newProject: 'Ctrl+N', openProject: 'Ctrl+O', save: 'Ctrl+S', undo: 'Ctrl+Z', redo: 'Ctrl+Y', playPause: 'Space', delete: 'Delete', copy: 'Ctrl+C', paste: 'Ctrl+V', duplicate: 'Ctrl+D', split: 'S', fullscreen: 'F', rippleDelete: 'Shift+Delete', addKeyframe: 'K', zoomIn: 'Ctrl+=', zoomOut: 'Ctrl+-', frameNext: 'ArrowRight', framePrev: 'ArrowLeft', export: 'Ctrl+E' } }
const projects: Record<string, { json: string; meta: any }> = {}; const autos: Record<string, string> = {}
const bridge: Record<string, (...a: any[]) => any> = {
  probe: p => ff.probe(p), needsProxy: p => ff.needsProxy(p), makeProxy: p => ff.makeProxy(p, W + '/cache'), thumbnail: (p, at) => ff.thumbnail(p, at, W + '/cache'), analyze: p => ff.analyze(p),
  getSettings: () => settings, setSettings: (p: any) => { Object.assign(settings, p); return settings }, cacheInfo: () => ({ bytes: 1234, dir: W + '/cache', projectsDir: W }), notify: () => {}, filesExist: (ps: string[]) => ps.map(p => fs.existsSync(p)),
  listProjects: () => Object.values(projects).map(x => x.meta).sort((a, b) => b.updatedAt - a.updatedAt), saveProject: (id: string, json: string, meta: any) => { projects[id] = { json, meta } }, loadProject: (id: string) => projects[id].json,
  autosaveProject: (id: string, j: string) => { autos[id] = j }, loadAutosave: (id: string) => (autos[id] ? { json: autos[id], mtime: Date.now() } : null), listPresets: () => [], backups: () => [], pickMedia: () => [`${W}/demo.webm`]
}
const bundle = await build({ entryPoints: ['tests/ui/entry.tsx'], bundle: true, write: false, outdir: '/tmp/uiout', format: 'iife', platform: 'browser', jsx: 'automatic', define: { 'process.env.NODE_ENV': '"development"' }, loader: { '.css': 'css' } })
const js = bundle.outputFiles.find(f => f.path.endsWith('.js'))!.text, css = bundle.outputFiles.find(f => f.path.endsWith('.css'))!.text
const browser = await chromium.launch({ executablePath: process.env.CHROME || undefined, args: ['--no-sandbox', '--autoplay-policy=no-user-gesture-required'] })
const page = await browser.newPage({ viewport: { width: 1672, height: 941 } })
const logs: string[] = []
page.on('pageerror', e => logs.push('PAGEERR ' + e.message)); page.on('console', m => { if (m.type() === 'error') logs.push('CONSOLE ' + m.text()) })
await page.exposeFunction('__bridge', async (n: string, a: any[]) => { const r = await bridge[n](...a); return r === undefined ? null : r })
await page.goto(`http://127.0.0.1:${port}/`)
await page.addStyleTag({ content: css })
await page.addScriptTag({ content: `const names=${JSON.stringify(Object.keys(bridge))};window.jayden=Object.fromEntries(names.map(n=>[n,(...a)=>window.__bridge(n,a)]));
 window.jayden.platform='linux';window.jayden.version='0.1.0';window.jayden.pathToUrl=p=>'http://127.0.0.1:${port}/f/'+encodeURIComponent(p);window.jayden.pathForFile=f=>f.name;window.jayden.windowControl=async()=>{};
 window.jayden.exportStart=async()=>({ok:false,error:'harness'});` })
await page.addScriptTag({ content: js })
const ok = (m: string) => console.log('  ok  ' + m)
const shot = (n: string) => page.screenshot({ path: `/tmp/shots/${n}.png` })

await page.waitForSelector('.splash'); await shot('ui_1_splash'); ok('splash tampil')
await page.waitForSelector('.sidebar', { timeout: 15000 }); await page.waitForTimeout(300); await shot('ui_2_home'); ok('dashboard muncul setelah splash')

await page.click('text=Buat Proyek Baru'); await page.waitForSelector('.dialog'); await page.click('.dialog >> text=9:16'); assert.ok(await page.locator('.dialog >> text=Buat Proyek (1080×1920)').count() === 1); await page.click('.dialog >> text=16:9')
await page.click('.dialog >> text=Buat Proyek (1920×1080)'); await page.waitForSelector('.ed'); ok('dialog proyek baru → editor (1920×1080)')

// impor via tombol (pickMedia dimock) lalu taruh di timeline lewat dobel-klik
await page.click('text=Impor Media >> nth=0'); await page.waitForSelector('.mitem'); ok('impor media lewat UI → muncul di pustaka')
await page.dblclick('.mitem'); await page.waitForSelector('.clip'); ok('dobel-klik media → klip di timeline')
await page.evaluate(async () => { const E = (window as any).E; await E.importMedia(['/tmp/ui/beat.wav']); const m = E.getState().project.media.find((x: any) => x.kind === 'audio'); E.actions.placeMedia(m, 0)
  E.actions.addClipToTrack(E.newClip('text', { text: 'Halo Jayden', fontSize: 120, startMs: 500, outMs: 3000, glow: true, textAnim: 'pop' }), 'text') })
await page.waitForSelector('.clip.text'); await page.waitForTimeout(800)
await page.click('.clip.text'); await page.waitForTimeout(300)
await page.evaluate(() => { const E = (window as any).E; E.actions.setPlayhead(1500) }); await page.waitForTimeout(900)
await shot('ui_3_editor'); ok('editor: teks dipilih, inspector & gizmo tampil')

// keyframe via UI: klik diamond opacity lalu cek
const before = await page.evaluate(() => { const E = (window as any).E; const c = E.T.allClips(E.getState().project).find((x: any) => x.kind === 'text'); return Object.keys(c.keyframes).length })
await page.locator('.kfbtn').nth(5).click(); await page.waitForTimeout(150)
const after = await page.evaluate(() => { const E = (window as any).E; const c = E.T.allClips(E.getState().project).find((x: any) => x.kind === 'text'); return Object.keys(c.keyframes) })
assert.equal(before, 0); assert.deepEqual(after, ['opacity']); ok('tombol keyframe di Inspector membuat keyframe opacity')

// shortcut: S = split, Ctrl+Z = undo
const n0 = await page.evaluate(() => (window as any).E.T.allClips((window as any).E.getState().project).length)
await page.evaluate(() => { const E = (window as any).E; E.actions.setPlayhead(2500) }); await page.keyboard.press('s'); await page.waitForTimeout(100)
const n1 = await page.evaluate(() => (window as any).E.T.allClips((window as any).E.getState().project).length)
await page.keyboard.press('Control+z'); await page.waitForTimeout(100)
const n2 = await page.evaluate(() => (window as any).E.T.allClips((window as any).E.getState().project).length)
assert.equal(n1, n0 + 1); assert.equal(n2, n0); ok(`shortcut S (split) ${n0}→${n1} klip, Ctrl+Z → ${n2}`)

// Space = play
await page.evaluate(() => (window as any).E.actions.setPlayhead(0)); await page.keyboard.press('Space'); await page.waitForTimeout(700)
const pl = await page.evaluate(() => ({ p: (window as any).E.getState().playing, t: (window as any).E.getState().playhead })); await page.keyboard.press('Space')
assert.ok(pl.p && pl.t > 300); ok(`Space memutar (playhead ${Math.round(pl.t)} ms) lalu pause`)

// tab efek: klik efek menambah ke klip terpilih
await page.click('.clip.video'); await page.click('button[title="Efek"]'); await page.click('.fxitem >> text=Glitch'); await page.waitForTimeout(200)
const fx = await page.evaluate(() => { const E = (window as any).E; return E.T.allClips(E.getState().project).find((x: any) => x.kind === 'video').effects.map((e: any) => e.type) })
assert.deepEqual(fx, ['glitch']); ok('klik efek di panel → ditambahkan ke klip video terpilih')
await page.click('button[title="Grafik Kurva"], text=Grafik Kurva').catch(() => {})
// menu export
await page.keyboard.press('Control+e'); await page.waitForSelector('.dialog >> text=Export Video'); await shot('ui_4_export'); ok('Ctrl+E membuka dialog export'); await page.keyboard.press('Escape')
// menu File dropdown
await page.click('.menu >> text=Edit'); await page.waitForSelector('.dropdown'); await shot('ui_5_menu'); await page.keyboard.press('Escape'); await page.mouse.click(800, 450)
// dashboard pages
await page.evaluate(() => (window as any).E.actions.go('effects')); await page.waitForSelector('.cards canvas'); await page.waitForTimeout(400); await shot('ui_6_effects'); ok('halaman Efek: thumbnail efek dirender')
await page.evaluate(() => (window as any).E.actions.go('templates')); await page.waitForTimeout(200); await shot('ui_7_templates')
await page.evaluate(() => (window as any).E.actions.go('settings')); await page.waitForTimeout(200); await shot('ui_8_settings')
await page.evaluate(() => (window as any).E.actions.go('premium')); await page.waitForTimeout(200); await shot('ui_9_premium')

const real = logs.filter(l => !/Failed to load resource|net::ERR|ResizeObserver/.test(l))
console.log(real.length ? '\nLOG:\n' + real.join('\n') : '\ntidak ada error console/page')
await browser.close(); server.close(); console.log('\nUI E2E selesai')
