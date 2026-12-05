import { newClip, newProject } from '../src/shared/model'
import { addClip } from '../src/engine/timeline'
import { Compositor } from '../src/engine/compositor'
import { newFx, FX_DEFS } from '../src/engine/effects'
import { kf } from '../src/engine/keyframes'

const W = 640, H = 360
function testImage(): HTMLCanvasElement {
  const c = document.createElement('canvas'); c.width = 400; c.height = 400
  const g = c.getContext('2d')!
  const gr = g.createLinearGradient(0, 0, 400, 400); gr.addColorStop(0, '#ff3355'); gr.addColorStop(0.5, '#22cc88'); gr.addColorStop(1, '#2266ff')
  g.fillStyle = gr; g.fillRect(0, 0, 400, 400)
  g.fillStyle = '#fff'; g.fillRect(150, 150, 100, 100); g.fillStyle = '#000'; g.fillRect(180, 180, 40, 40)
  return c
}
const img = testImage()
const assets = { visual: () => ({ img, w: 400, h: 400 }) }

function base() {
  let p = newProject('T', W, H, 30, '#101820')
  const vid = p.tracks.filter(t => t.kind === 'video')[1].id
  p = addClip(p, vid, newClip('image', { src: 'x.png', outMs: 4000, srcLenMs: 0 }))
  return { p, vid }
}

;(window as any).run = () => {
  const out: Record<string, any> = {}
  const comp = new Compositor(W, H)
  const px = (x: number, y: number) => Array.from(comp.canvas.getContext('2d')!.getImageData(x, y, 1, 1).data)

  let { p, vid } = base()
  comp.render(p, 100, assets)
  out.imageCenter = px(W / 2, H / 2)          // pusat kotak hitam kecil
  out.imageTopLeftOfFit = px(W / 2 - 170, H / 2 - 170) // gradien merah
  out.bgCorner = px(5, 5)                      // di luar gambar -> bg

  // Opacity keyframe
  const op = newClip('image', { outMs: 2000, keyframes: { opacity: [kf(0, 0), kf(1000, 1)] } })
  let p2 = newProject('O', W, H, 30, '#000000'); p2 = addClip(p2, p2.tracks.filter(t => t.kind === 'video')[1].id, op)
  comp.render(p2, 0, assets); out.opAt0 = px(W / 2 - 170, H / 2 - 170)
  comp.render(p2, 500, assets); out.opAt500 = px(W / 2 - 170, H / 2 - 170)
  comp.render(p2, 1500, assets); out.opAt1500 = px(W / 2 - 170, H / 2 - 170)

  // Teks
  let p3 = newProject('Tx', W, H, 30, '#000000')
  p3 = addClip(p3, p3.tracks.find(t => t.kind === 'text')!.id, newClip('text', { text: 'Jayden Edit', fontSize: 80, outMs: 2000, color: '#ffffff' }))
  comp.render(p3, 500, assets)
  const d = comp.canvas.getContext('2d')!.getImageData(0, 0, W, H).data; let white = 0
  for (let i = 0; i < d.length; i += 4) if (d[i] > 200) white++
  out.textWhitePixels = white
  const textShot = comp.canvas.toDataURL('image/png')

  // Shape
  let p4 = newProject('Sh', W, H, 30, '#000000')
  p4 = addClip(p4, p4.tracks.find(t => t.kind === 'overlay')!.id, newClip('overlay', { shape: 'ellipse', fill: '#168CFF', outMs: 2000 }))
  comp.render(p4, 100, assets); out.shapeCenter = px(W / 2, H / 2)

  // Transisi fade: klip, alpha di awal ~0
  let p5 = base().p
  const c5 = p5.tracks.flatMap(t => t.clips)[0]
  p5 = { ...p5, tracks: p5.tracks.map(t => ({ ...t, clips: t.clips.map(c => c.id === c5.id ? { ...c, transitionIn: { type: 'fade', durMs: 1000, intensity: 1, direction: 'left' as const } } : c) })) }
  comp.render(p5, 10, assets); out.fadeStart = px(W / 2 - 170, H / 2 - 170)
  comp.render(p5, 1500, assets); out.fadeEnd = px(W / 2 - 170, H / 2 - 170)

  // Semua efek tidak melempar error dan menghasilkan canvas
  const errors: string[] = []
  const sheet = document.createElement('canvas'); const cols = 6, cw = 213, ch = 120
  sheet.width = cols * cw; sheet.height = Math.ceil(FX_DEFS.length / cols) * ch
  const sg = sheet.getContext('2d')!; sg.fillStyle = '#000'; sg.fillRect(0, 0, sheet.width, sheet.height)
  const changed: Record<string, boolean> = {}
  FX_DEFS.forEach((def, i) => {
    try {
      let q = base().p
      const cid = q.tracks.flatMap(t => t.clips)[0].id
      q = { ...q, tracks: q.tracks.map(t => ({ ...t, clips: t.clips.map(c => c.id === cid ? { ...c, effects: [newFx(def.type)] } : c) })) }
      comp.render(base().p, 300, assets)
      const ref = comp.canvas.getContext('2d')!.getImageData(0, 0, W, H).data.slice()
      comp.render(q, 300, assets)
      const cur = comp.canvas.getContext('2d')!.getImageData(0, 0, W, H).data
      let diff = 0; for (let k = 0; k < cur.length; k += 16) if (Math.abs(cur[k] - ref[k]) + Math.abs(cur[k + 1] - ref[k + 1]) > 6) diff++
      changed[def.type] = diff > 20
      sg.drawImage(comp.canvas, (i % cols) * cw, Math.floor(i / cols) * ch, cw, ch)
      sg.fillStyle = '#fff'; sg.font = '11px sans-serif'; sg.fillText(def.label, (i % cols) * cw + 4, Math.floor(i / cols) * ch + 12)
    } catch (e: any) { errors.push(def.type + ': ' + e.message) }
  })
  out.fxErrors = errors; out.fxChanged = changed

  // Transisi sheet
  return { out, textShot, sheet: sheet.toDataURL('image/png') }
}
