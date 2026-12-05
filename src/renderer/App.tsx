import { useEffect, useState } from 'react'
import { actions, useAll } from './store'
import { TopBar } from './components/TopBar'
import { DashboardView } from './components/Dashboard'
import { Editor } from './components/Editor'
import { Logo } from './icons'
import { handleKey } from './shortcuts'
import { api } from './api'
import { NewProjectDialog, ExportDialog, RelinkDialog, RecoverDialog, AboutDialog, ShortcutsDialog, BackupsDialog } from './components/Dialogs'

function Splash({ done }: { done: () => void }) {
  const [step, setStep] = useState(0); const [err, setErr] = useState('')
  const steps = ['Menyiapkan antarmuka…', 'Memuat pengaturan…', 'Membaca daftar proyek…', 'Memeriksa engine FFmpeg…', 'Siap']
  useEffect(() => {
    let on = true
    ;(async () => {
      try {
        setStep(1); await actions.init()
        const st = actions_state(); if (st.settings) document.documentElement.style.setProperty('--blue', st.settings.accent)
        setStep(2); await new Promise(r => setTimeout(r, 350))
        setStep(3); await api().cacheInfo(); await new Promise(r => setTimeout(r, 350)); setStep(4)
        await new Promise(r => setTimeout(r, 450)); if (on) done()
      } catch (e: any) { setErr(e.message) }
    })()
    return () => { on = false }
  }, [])
  useEffect(() => {
    const cv = document.getElementById('particles') as HTMLCanvasElement; const g = cv.getContext('2d')!; let raf = 0
    const resize = () => { cv.width = innerWidth; cv.height = innerHeight }; resize()
    const ps = Array.from({ length: 90 }, () => ({ x: Math.random() * innerWidth, y: Math.random() * innerHeight, r: Math.random() * 2 + 0.5, v: Math.random() * 0.6 + 0.15, a: Math.random() }))
    const loop = () => { g.clearRect(0, 0, cv.width, cv.height); for (const p of ps) { p.y -= p.v; if (p.y < -5) { p.y = cv.height + 5; p.x = Math.random() * cv.width } g.beginPath(); g.fillStyle = `rgba(${60 + p.a * 40},${160 + p.a * 80},255,${0.25 + p.a * 0.6})`; g.shadowColor = '#3aa0ff'; g.shadowBlur = 8; g.arc(p.x, p.y, p.r, 0, 7); g.fill() } raf = requestAnimationFrame(loop) }
    loop(); return () => cancelAnimationFrame(raf)
  }, [])
  return (
    <div className="splash"><canvas id="particles" />
      <div style={{ animation: 'logoIn .9s cubic-bezier(.2,1.3,.4,1) both', position: 'relative' }}><Logo size={120} /></div>
      <h1 style={{ fontSize: 36, position: 'relative' }}>Jayden <span style={{ color: 'var(--blue2)' }}>Edit</span></h1>
      <div className="dim" style={{ position: 'relative' }}>Edit Without Limits</div>
      <div style={{ width: 320, position: 'relative' }}><div className="progress"><i style={{ width: (step / (steps.length - 1)) * 100 + '%' }} /></div>
        <div className="small dim" style={{ marginTop: 8, textAlign: 'center', color: err ? 'var(--red)' : undefined }}>{err || steps[step]}</div></div>
      <div className="small dim" style={{ position: 'absolute', bottom: 18 }}>v{api().version}</div>
    </div>
  )
}
import { getState as actions_state } from './store'

export default function App() {
  const s = useAll()
  useEffect(() => { window.addEventListener('keydown', handleKey); return () => window.removeEventListener('keydown', handleKey) }, [])
  useEffect(() => { const h = (e: ErrorEvent) => actions.toast('Kesalahan: ' + e.message, 'error'); window.addEventListener('error', h); return () => window.removeEventListener('error', h) }, [])
  // Ctrl+scroll / drop file di luar zona drop tidak boleh membuka file di jendela
  useEffect(() => { const p = (e: DragEvent) => e.preventDefault(); window.addEventListener('dragover', p); window.addEventListener('drop', p); return () => { window.removeEventListener('dragover', p); window.removeEventListener('drop', p) } }, [])
  if (s.screen === 'splash') return <Splash done={() => actions.go('home')} />
  return (
    <div className="app">
      <TopBar />
      {s.screen === 'editor' && s.project ? <Editor /> : <DashboardView />}
      {s.dialog === 'newProject' && <NewProjectDialog />}{s.dialog === 'export' && s.project && <ExportDialog />}{s.dialog === 'relink' && <RelinkDialog />}
      {s.dialog === 'recover' && <RecoverDialog />}{s.dialog === 'about' && <AboutDialog />}{s.dialog === 'shortcuts' && <ShortcutsDialog />}{s.dialog === 'backups' && s.project && <BackupsDialog />}
      <div className="toasts">{s.toasts.map(t => <div key={t.id} className={'toast ' + t.kind}>{t.text}</div>)}</div>
    </div>
  )
}
