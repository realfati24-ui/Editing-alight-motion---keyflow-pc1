import { newClip, newProject, Project } from '../shared/model'

export const FORMAT = 'jayden-edit-project'
export const CURRENT_VERSION = 1

export function serializeProject(p: Project): string {
  return JSON.stringify({ format: FORMAT, version: CURRENT_VERSION, project: p }, null, 2)
}

/** Parse + validasi + isi default agar proyek lama tetap terbuka. */
export function parseProject(json: string): Project {
  let raw: any
  try { raw = JSON.parse(json) } catch { throw new Error('File proyek rusak (bukan JSON valid).') }
  if (raw?.format !== FORMAT || !raw.project) throw new Error('Bukan file proyek Jayden Edit.')
  const base = newProject()
  const p = raw.project
  return {
    ...base, ...p,
    tracks: (p.tracks ?? []).map((t: any) => ({
      locked: false, hidden: false, muted: false, solo: false, ...t,
      clips: (t.clips ?? []).map((c: any) => ({ ...newClip(c.kind ?? t.kind), ...c }))
    }))
  }
}
