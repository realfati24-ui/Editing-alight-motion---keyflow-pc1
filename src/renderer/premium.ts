import { actions, getState } from './store'

export const PREMIUM_FX = new Set(['lensFlare', 'lightRays', 'displacement', 'chromatic', 'bloom'])
export const PREMIUM_TR = new Set(['flip3d', 'smooth', 'glitch'])
export const PREMIUM_TEMPLATES = new Set(['amv', 'velocity', 'intro'])

/** Premium lokal (mock): tidak ada pembayaran sungguhan. Mengembalikan true bila boleh dipakai. */
export function allowed(kind: 'fx' | 'tr' | 'tpl', id: string): boolean {
  const set = kind === 'fx' ? PREMIUM_FX : kind === 'tr' ? PREMIUM_TR : PREMIUM_TEMPLATES
  if (!set.has(id) || getState().settings?.pro) return true
  actions.toast('Fitur ini khusus Premium (mode mock lokal). Aktifkan di halaman Premium.', 'info')
  return false
}
