export interface ProbeResult {
  path: string; durationMs: number; hasVideo: boolean; hasAudio: boolean
  width: number; height: number; pixFmt?: string; fps: number; vcodec: string; acodec: string; format: string; sizeBytes: number
  isImage: boolean
}

export interface AnalyzeResult { peaks: number[]; beats: number[]; peaksPerSec: number }

export interface ExportSettings {
  format: 'mp4' | 'mov' | 'webm'
  vcodec: 'h264' | 'h265' | 'vp9' | 'prores'
  acodec: 'aac' | 'opus' | 'pcm'
  width: number; height: number; fps: number
  bitrateKbps: number; audioKbps: number
  outputPath: string
  jpegQuality: number
}

export interface AudioSource { path: string; startMs: number; inMs: number; outMs: number; speed: number; volume: number; fadeInMs: number; fadeOutMs: number; volumeKf?: { t: number; v: number }[] }

export interface ExportStart { jobId: string; settings: ExportSettings; audio: AudioSource[]; totalMs: number }

export interface AppSettings {
  language: 'id' | 'en'
  autosaveSec: number
  previewQuality: 'full' | 'half' | 'quarter'
  hardwareAcceleration: boolean
  exportDefaults: { format: ExportSettings['format']; vcodec: ExportSettings['vcodec']; bitrateKbps: number; fps: number }
  notifications: boolean
  shortcuts: Record<string, string>
  pro: boolean
  fonts: string[]
  accent: string
}

export interface ProjectMeta { id: string; name: string; width: number; height: number; fps: number; durationMs: number; updatedAt: number; thumb: string }

export interface JaydenAPI {
  platform: string
  version: string
  pickMedia(kind: 'video' | 'image' | 'audio' | 'any'): Promise<string[]>
  pickFolder(): Promise<string | null>
  pathForFile(f: File): string
  probe(path: string): Promise<ProbeResult>
  needsProxy(p: ProbeResult): Promise<boolean>
  makeProxy(path: string): Promise<string>
  thumbnail(path: string, atSec: number): Promise<string>
  analyze(path: string): Promise<AnalyzeResult>
  filesExist(paths: string[]): Promise<boolean[]>
  findByName(folder: string, names: string[]): Promise<Record<string, string>>
  pathToUrl(path: string): string
  importFont(): Promise<string | null>
  // project
  listProjects(): Promise<ProjectMeta[]>
  saveProject(id: string, json: string, meta: ProjectMeta): Promise<void>
  loadProject(id: string): Promise<string>
  autosaveProject(id: string, json: string): Promise<void>
  loadAutosave(id: string): Promise<{ json: string; mtime: number } | null>
  deleteProject(id: string): Promise<void>
  duplicateProject(id: string, newId: string, newName: string): Promise<void>
  importProject(): Promise<string | null>
  exportProjectFile(json: string, suggested: string): Promise<boolean>
  backups(id: string): Promise<{ file: string; mtime: number }[]>
  loadBackup(id: string, file: string): Promise<string>
  // presets
  listPresets(): Promise<{ name: string; json: string }[]>
  savePreset(name: string, json: string): Promise<void>
  deletePreset(name: string): Promise<void>
  importPresetFile(): Promise<string | null>
  exportPresetFile(name: string, json: string): Promise<boolean>
  // settings & cache
  getSettings(): Promise<AppSettings>
  setSettings(s: Partial<AppSettings>): Promise<AppSettings>
  cacheInfo(): Promise<{ bytes: number; dir: string; projectsDir: string }>
  clearCache(): Promise<void>
  openPath(p: string): Promise<void>
  showInFolder(p: string): Promise<void>
  relaunch(): Promise<void>
  pickSavePath(suggested: string, ext: string): Promise<string | null>
  notify(title: string, body: string): Promise<void>
  // export
  exportStart(s: ExportStart): Promise<{ ok: boolean; error?: string }>
  exportFrame(jobId: string, data: ArrayBuffer): Promise<void>
  exportFinish(jobId: string): Promise<{ ok: boolean; error?: string; sizeBytes?: number }>
  exportCancel(jobId: string): Promise<void>
  windowControl(a: 'min' | 'max' | 'close'): Promise<void>
  toggleFullscreen(): Promise<void>
  onMenu(cb: (cmd: string) => void): void
}
