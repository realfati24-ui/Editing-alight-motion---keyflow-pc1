import { getState } from './store'

// Terjemahan Inggris untuk label UI utama. Teks tanpa entri tetap dalam Bahasa Indonesia.
const EN: Record<string, string> = {
  Beranda: 'Home', Proyek: 'Projects', Template: 'Templates', Asset: 'Assets', Efek: 'Effects', Transisi: 'Transitions', Teks: 'Text', Audio: 'Audio',
  Stiker: 'Stickers', Shapes: 'Shapes', Premium: 'Premium', Pengaturan: 'Settings', 'Buat Proyek Baru': 'Create New Project', 'Buka Proyek': 'Open Project',
  'Impor Media': 'Import Media', 'Proyek Terbaru': 'Recent Projects', 'Cari proyek...': 'Search projects...', Simpan: 'Save', Batal: 'Cancel', Hapus: 'Delete',
  Properti: 'Properties', Animasi: 'Animation', Posisi: 'Position', Skala: 'Scale', Rotasi: 'Rotation', Gambar: 'Images', Video: 'Video', Media: 'Media',
  Umum: 'General', Tampilan: 'Appearance', Bahasa: 'Language', Performa: 'Performance', Penyimpanan: 'Storage', Notifikasi: 'Notifications',
  'Tentang Jayden Edit': 'About Jayden Edit', 'Pintasan Keyboard': 'Keyboard Shortcuts', Ekspor: 'Export', Unduhan: 'Downloads', Presets: 'Presets',
  'Proyek baru': 'New project', 'Buka proyek': 'Open project', 'Potong klip (split)': 'Split clip', Salin: 'Copy', Tempel: 'Paste', Duplikat: 'Duplicate'
}
export const tr = (s: string): string => (getState().settings?.language === 'en' ? EN[s] ?? s : s)
