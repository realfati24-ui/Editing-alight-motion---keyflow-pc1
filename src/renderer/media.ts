import { MediaRef, uid } from '../shared/model'
import { api } from './api'
import { actions, getState } from './store'
import { sharedAssets } from './assets'

const base = (p: string) => p.split(/[\\/]/).pop() ?? p

/** Impor file: probe -> proxy bila perlu -> thumbnail -> analisis audio. Error ditampilkan jelas per file. */
export async function importMedia(paths: string[]): Promise<MediaRef[]> {
  const out: MediaRef[] = []
  for (const path of paths) {
    try {
      const pr = await api().probe(path)
      const kind: MediaRef['kind'] = pr.isImage ? 'image' : pr.hasVideo ? 'video' : 'audio'
      let proxy: string | null = null
      if (await api().needsProxy(pr)) {
        actions.toast(`Membuat proxy untuk ${base(path)} (codec ${pr.vcodec || '?'} tidak didukung langsung)...`, 'info')
        proxy = await api().makeProxy(path)
      }
      let thumb = ''
      if (kind !== 'audio') { try { thumb = api().pathToUrl(await api().thumbnail(proxy ?? path, Math.min(1, pr.durationMs / 2000))) } catch { /* tanpa thumbnail */ } }
      out.push({
        id: uid('m_'), path, proxy, name: base(path), kind, durationMs: pr.durationMs, width: pr.width, height: pr.height, fps: pr.fps,
        hasAudio: pr.hasAudio, sizeBytes: pr.sizeBytes, favorite: false, thumb, addedAt: Date.now(), codec: pr.vcodec || pr.acodec
      })
      if (kind === 'audio' || pr.hasAudio) sharedAssets.analyze(path).catch(() => { /* waveform opsional */ })
    } catch (e: any) {
      actions.toast(`${base(path)}: ${String(e.message).split('\n')[0]}`, 'error')
    }
  }
  if (out.length && getState().project) actions.addMedia(out)
  return out
}

export async function importViaDialog(kind: 'video' | 'image' | 'audio' | 'any' = 'any') {
  const paths = await api().pickMedia(kind); if (!paths.length) return []
  return importMedia(paths)
}
