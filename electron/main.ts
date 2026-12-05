import { app, BrowserWindow, ipcMain, dialog, protocol, net, shell, Notification, Menu } from 'electron'
import path from 'node:path'
import fs from 'node:fs'
import { pathToFileURL } from 'node:url'
import * as ff from './ffmpeg'
import * as ex from './exporter'
import type { AppSettings, ExportStart, ProjectMeta } from '../src/shared/types'

const DEFAULT_SHORTCUTS: Record<string, string> = {
  newProject: 'Ctrl+N', openProject: 'Ctrl+O', save: 'Ctrl+S', undo: 'Ctrl+Z', redo: 'Ctrl+Y', playPause: 'Space',
  delete: 'Delete', copy: 'Ctrl+C', paste: 'Ctrl+V', duplicate: 'Ctrl+D', split: 'S', fullscreen: 'F',
  rippleDelete: 'Shift+Delete', addKeyframe: 'K', zoomIn: 'Ctrl+=', zoomOut: 'Ctrl+-', frameNext: 'ArrowRight', framePrev: 'ArrowLeft', export: 'Ctrl+E'
}
const DEFAULT_SETTINGS: AppSettings = {
  language: 'id', autosaveSec: 30, previewQuality: 'half', hardwareAcceleration: true,
  exportDefaults: { format: 'mp4', vcodec: 'h264', bitrateKbps: 12000, fps: 30 },
  notifications: true, shortcuts: DEFAULT_SHORTCUTS, pro: false, fonts: [], accent: '#168CFF'
}

const dir = (n: string) => { const d = path.join(app.getPath('userData'), n); fs.mkdirSync(d, { recursive: true }); return d }
const settingsFile = () => path.join(app.getPath('userData'), 'settings.json')
function readSettings(): AppSettings {
  try { const s = JSON.parse(fs.readFileSync(settingsFile(), 'utf8')); return { ...DEFAULT_SETTINGS, ...s, shortcuts: { ...DEFAULT_SHORTCUTS, ...(s.shortcuts ?? {}) }, exportDefaults: { ...DEFAULT_SETTINGS.exportDefaults, ...(s.exportDefaults ?? {}) } } } catch { return { ...DEFAULT_SETTINGS } }
}
function writeAtomic(file: string, data: string | Buffer) { const tmp = file + '.tmp'; fs.writeFileSync(tmp, data); fs.renameSync(tmp, file) }

if (!readSettings().hardwareAcceleration) app.disableHardwareAcceleration()
protocol.registerSchemesAsPrivileged([{ scheme: 'jmedia', privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true, bypassCSP: false, corsEnabled: true } }])

let win: BrowserWindow | null = null
const jobs = new Map<string, ex.ExportJob>()

function createWindow() {
  win = new BrowserWindow({
    width: 1600, height: 960, minWidth: 1100, minHeight: 680, frame: false, backgroundColor: '#050914', show: false, title: 'Jayden Edit',
    icon: path.join(__dirname, '..', 'build', 'icon.png'),
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, nodeIntegration: false, sandbox: true, backgroundThrottling: false }
  })
  win.once('ready-to-show', () => win!.show())
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }))
  win.webContents.on('will-navigate', e => e.preventDefault())
  win.webContents.on('before-input-event', (_e, i) => { if (i.type === 'keyDown' && i.key === 'F12') win!.webContents.toggleDevTools() })
  const dev = process.env.VITE_DEV_SERVER_URL
  if (dev) win.loadURL(dev); else win.loadFile(path.join(__dirname, '..', 'dist', 'index.html'))
}

const gotLock = app.requestSingleInstanceLock()
if (!gotLock) app.quit()
else {
  app.on('second-instance', () => { if (win) { if (win.isMinimized()) win.restore(); win.focus() } })
  app.whenReady().then(() => {
    Menu.setApplicationMenu(null)
    protocol.handle('jmedia', async req => {
      const u = new URL(req.url)
      const file = decodeURIComponent(u.pathname.slice(1))
      if (!path.isAbsolute(file) || !fs.existsSync(file)) return new Response('Not found', { status: 404 })
      // Header CORS wajib: tanpa ini canvas "tainted" dan export frame (toBlob) gagal.
      const r = await net.fetch(pathToFileURL(file).toString(), { headers: req.headers })
      const h = new Headers(r.headers); h.set('Access-Control-Allow-Origin', '*'); h.set('Accept-Ranges', 'bytes')
      return new Response(r.body, { status: r.status, statusText: r.statusText, headers: h })
    })
    registerIpc(); createWindow()
  })
  app.on('window-all-closed', () => { for (const j of jobs.values()) ex.cancel(j); app.quit() })
}

const projFile = (id: string) => path.join(dir('projects'), `${id}.jedit`)
const metaFile = (id: string) => path.join(dir('projects'), `${id}.meta.json`)
const safeId = (id: string) => { if (!/^[\w-]+$/.test(id)) throw new Error('ID proyek tidak valid'); return id }
const safeName = (n: string) => n.replace(/[^\w\- .()]/g, '_').slice(0, 80) || 'preset'

function registerIpc() {
  const H = (ch: string, fn: (...a: any[]) => any) => ipcMain.handle(ch, async (_e, ...a) => fn(...a))

  H('pick:media', async (kind: string) => {
    const filters = {
      video: [{ name: 'Video', extensions: ['mp4', 'mov', 'mkv', 'webm', 'avi', 'm4v', 'wmv', 'flv', 'ts'] }],
      image: [{ name: 'Gambar', extensions: ['png', 'jpg', 'jpeg', 'webp', 'bmp', 'gif'] }],
      audio: [{ name: 'Audio', extensions: ['mp3', 'wav', 'ogg', 'm4a', 'aac', 'flac', 'opus'] }],
      any: [{ name: 'Semua media', extensions: ['mp4', 'mov', 'mkv', 'webm', 'avi', 'm4v', 'png', 'jpg', 'jpeg', 'webp', 'bmp', 'gif', 'mp3', 'wav', 'ogg', 'm4a', 'aac', 'flac', 'opus'] }]
    } as any
    const r = await dialog.showOpenDialog(win!, { properties: ['openFile', 'multiSelections'], filters: filters[kind] ?? filters.any })
    return r.canceled ? [] : r.filePaths
  })
  H('pick:folder', async () => { const r = await dialog.showOpenDialog(win!, { properties: ['openDirectory'] }); return r.canceled ? null : r.filePaths[0] })
  H('media:probe', (p: string) => ff.probe(p))
  H('media:needsProxy', (p: any) => ff.needsProxy(p))
  H('media:proxy', (p: string) => ff.makeProxy(p, dir('cache')))
  H('media:thumb', (p: string, at: number) => ff.thumbnail(p, at, dir('cache')))
  H('media:analyze', (p: string) => ff.analyze(p))
  H('fs:exists', (ps: string[]) => ps.map(p => fs.existsSync(p)))
  H('fs:findByName', (folder: string, names: string[]) => {
    const want = new Set(names.map(n => n.toLowerCase())); const found: Record<string, string> = {}
    const walk = (d: string, depth: number) => {
      if (depth > 6 || Object.keys(found).length === want.size) return
      let ents: fs.Dirent[] = []; try { ents = fs.readdirSync(d, { withFileTypes: true }) } catch { return }
      for (const e of ents) {
        const full = path.join(d, e.name)
        if (e.isDirectory()) { if (!e.name.startsWith('.') && e.name !== 'node_modules') walk(full, depth + 1) }
        else if (want.has(e.name.toLowerCase())) found[e.name.toLowerCase()] = full
      }
    }
    walk(folder, 0); return found
  })
  H('font:import', async () => {
    const r = await dialog.showOpenDialog(win!, { properties: ['openFile'], filters: [{ name: 'Font', extensions: ['ttf', 'otf', 'woff', 'woff2'] }] })
    if (r.canceled) return null
    const dest = path.join(dir('fonts'), path.basename(r.filePaths[0])); fs.copyFileSync(r.filePaths[0], dest)
    const s = readSettings(); if (!s.fonts.includes(dest)) writeAtomic(settingsFile(), JSON.stringify({ ...s, fonts: [...s.fonts, dest] }, null, 2))
    return dest
  })

  // ---- proyek
  H('project:list', (): ProjectMeta[] => {
    const out: ProjectMeta[] = []
    for (const f of fs.readdirSync(dir('projects'))) if (f.endsWith('.meta.json')) { try { out.push(JSON.parse(fs.readFileSync(path.join(dir('projects'), f), 'utf8'))) } catch { /* abaikan */ } }
    return out.sort((a, b) => b.updatedAt - a.updatedAt)
  })
  H('project:save', (id: string, json: string, meta: ProjectMeta) => {
    safeId(id); JSON.parse(json)
    const file = projFile(id)
    if (fs.existsSync(file)) { // backup versi sebelumnya (maks 10)
      const bd = path.join(dir('backups'), id); fs.mkdirSync(bd, { recursive: true })
      fs.copyFileSync(file, path.join(bd, `${Date.now()}.jedit`))
      const all = fs.readdirSync(bd).sort(); while (all.length > 10) fs.unlinkSync(path.join(bd, all.shift()!))
    }
    writeAtomic(file, json); writeAtomic(metaFile(id), JSON.stringify(meta))
    try { fs.unlinkSync(path.join(dir('autosave'), `${id}.jedit`)) } catch { /* tidak ada */ }
  })
  H('project:load', (id: string) => fs.readFileSync(projFile(safeId(id)), 'utf8'))
  H('project:autosave', (id: string, json: string) => writeAtomic(path.join(dir('autosave'), `${safeId(id)}.jedit`), json))
  H('project:loadAutosave', (id: string) => { const f = path.join(dir('autosave'), `${safeId(id)}.jedit`); return fs.existsSync(f) ? { json: fs.readFileSync(f, 'utf8'), mtime: fs.statSync(f).mtimeMs } : null })
  H('project:delete', (id: string) => { safeId(id); for (const f of [projFile(id), metaFile(id), path.join(dir('autosave'), `${id}.jedit`)]) try { fs.unlinkSync(f) } catch { /* */ }; fs.rmSync(path.join(dir('backups'), id), { recursive: true, force: true }) })
  H('project:duplicate', (id: string, newId: string, newName: string) => {
    safeId(id); safeId(newId)
    const j = JSON.parse(fs.readFileSync(projFile(id), 'utf8')); j.project.id = newId; j.project.name = newName
    const m = JSON.parse(fs.readFileSync(metaFile(id), 'utf8')); m.id = newId; m.name = newName; m.updatedAt = Date.now()
    writeAtomic(projFile(newId), JSON.stringify(j, null, 2)); writeAtomic(metaFile(newId), JSON.stringify(m))
  })
  H('project:import', async () => {
    const r = await dialog.showOpenDialog(win!, { properties: ['openFile'], filters: [{ name: 'Proyek Jayden Edit', extensions: ['jedit', 'json'] }] })
    return r.canceled ? null : fs.readFileSync(r.filePaths[0], 'utf8')
  })
  H('project:exportFile', async (json: string, suggested: string) => {
    const r = await dialog.showSaveDialog(win!, { defaultPath: suggested + '.jedit', filters: [{ name: 'Proyek Jayden Edit', extensions: ['jedit'] }] })
    if (r.canceled || !r.filePath) return false
    writeAtomic(r.filePath, json); return true
  })
  H('project:backups', (id: string) => { const bd = path.join(dir('backups'), safeId(id)); if (!fs.existsSync(bd)) return []; return fs.readdirSync(bd).sort().reverse().map(f => ({ file: f, mtime: fs.statSync(path.join(bd, f)).mtimeMs })) })
  H('project:loadBackup', (id: string, file: string) => fs.readFileSync(path.join(dir('backups'), safeId(id), path.basename(file)), 'utf8'))

  // ---- preset
  H('preset:list', () => fs.readdirSync(dir('presets')).filter(f => f.endsWith('.json')).map(f => ({ name: f.slice(0, -5), json: fs.readFileSync(path.join(dir('presets'), f), 'utf8') })))
  H('preset:save', (name: string, json: string) => writeAtomic(path.join(dir('presets'), safeName(name) + '.json'), json))
  H('preset:delete', (name: string) => { try { fs.unlinkSync(path.join(dir('presets'), safeName(name) + '.json')) } catch { /* */ } })
  H('preset:import', async () => { const r = await dialog.showOpenDialog(win!, { properties: ['openFile'], filters: [{ name: 'Preset Jayden', extensions: ['jpreset', 'json'] }] }); return r.canceled ? null : fs.readFileSync(r.filePaths[0], 'utf8') })
  H('preset:exportFile', async (name: string, json: string) => { const r = await dialog.showSaveDialog(win!, { defaultPath: safeName(name) + '.jpreset', filters: [{ name: 'Preset Jayden', extensions: ['jpreset'] }] }); if (r.canceled || !r.filePath) return false; writeAtomic(r.filePath, json); return true })

  // ---- pengaturan & cache
  H('settings:get', () => readSettings())
  H('settings:set', (p: Partial<AppSettings>) => { const s = { ...readSettings(), ...p }; writeAtomic(settingsFile(), JSON.stringify(s, null, 2)); return s })
  H('cache:info', () => {
    let bytes = 0; const c = dir('cache')
    for (const f of fs.readdirSync(c)) { try { bytes += fs.statSync(path.join(c, f)).size } catch { /* */ } }
    return { bytes, dir: c, projectsDir: dir('projects') }
  })
  H('cache:clear', () => { const c = dir('cache'); for (const f of fs.readdirSync(c)) try { fs.rmSync(path.join(c, f), { force: true, recursive: true }) } catch { /* */ } })
  H('shell:open', (p: string) => shell.openPath(p))
  H('shell:show', (p: string) => shell.showItemInFolder(p))
  H('app:relaunch', () => { app.relaunch(); app.exit(0) })
  H('pick:save', async (suggested: string, ext: string) => {
    const r = await dialog.showSaveDialog(win!, { defaultPath: suggested, filters: [{ name: ext.toUpperCase(), extensions: [ext] }] })
    return r.canceled ? null : r.filePath ?? null
  })
  H('notify', (title: string, body: string) => { if (readSettings().notifications && Notification.isSupported()) new Notification({ title, body }).show() })
  H('win:control', (a: string) => { if (!win) return; if (a === 'min') win.minimize(); else if (a === 'max') (win.isMaximized() ? win.unmaximize() : win.maximize()); else win.close() })
  H('win:fullscreen', () => win?.setFullScreen(!win.isFullScreen()))

  // ---- export
  H('export:start', (s: ExportStart) => {
    try {
      if (jobs.has(s.jobId)) throw new Error('Job sudah berjalan')
      fs.mkdirSync(path.dirname(s.settings.outputPath), { recursive: true })
      jobs.set(s.jobId, ex.startFfmpeg(s.settings, s.audio, s.totalMs)); return { ok: true }
    } catch (e: any) { return { ok: false, error: e.message } }
  })
  H('export:frame', async (id: string, data: ArrayBuffer) => { const j = jobs.get(id); if (!j) throw new Error('Job tidak ada'); await ex.writeFrame(j, Buffer.from(data)) })
  H('export:finish', async (id: string) => { const j = jobs.get(id); if (!j) return { ok: false, error: 'Job tidak ada' }; const r = await ex.finish(j); jobs.delete(id); return r })
  H('export:cancel', (id: string) => { const j = jobs.get(id); if (j) { ex.cancel(j); jobs.delete(id) } })
}
