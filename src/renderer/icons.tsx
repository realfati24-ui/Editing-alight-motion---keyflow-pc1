import type { CSSProperties } from 'react'

const P: Record<string, string> = {
  home: 'M3 11l9-8 9 8M5 10v10h5v-6h4v6h5V10',
  folder: 'M3 7a2 2 0 012-2h4l2 2h8a2 2 0 012 2v8a2 2 0 01-2 2H5a2 2 0 01-2-2z',
  template: 'M4 4h7v9H4zM13 4h7v5h-7zM13 11h7v9h-7zM4 15h7v5H4z',
  asset: 'M12 3l8 4.5v9L12 21l-8-4.5v-9zM12 12l8-4.5M12 12v9M12 12L4 7.5',
  effects: 'M12 3l2 5 5 2-5 2-2 5-2-5-5-2 5-2zM19 15l.8 2 2 .8-2 .8-.8 2-.8-2-2-.8 2-.8z',
  transition: 'M4 5l7 7-7 7zM20 5l-7 7 7 7z',
  text: 'M5 6V4h14v2M12 4v16M9 20h6',
  audio: 'M9 18V5l11-2v13M9 18a3 3 0 11-6 0 3 3 0 016 0zM20 16a3 3 0 11-6 0 3 3 0 016 0z',
  sticker: 'M12 3a9 9 0 109 9l-6 6a9 9 0 01-3-15zM9 10h.01M15 10h.01M8.5 14.5c1.8 2 5.2 2 7 0',
  shapes: 'M8 3l5 8H3zM14 13h7v7h-7zM7 21a4 4 0 100-8 4 4 0 000 8z',
  crown: 'M3 8l4.5 4L12 5l4.5 7L21 8l-2 11H5z',
  settings: 'M12 15a3 3 0 100-6 3 3 0 000 6zM19.4 15a1.7 1.7 0 00.3 1.8l.1.1a2 2 0 11-2.8 2.8l-.1-.1a1.7 1.7 0 00-1.8-.3 1.7 1.7 0 00-1 1.5V21a2 2 0 01-4 0v-.1a1.7 1.7 0 00-1.1-1.5 1.7 1.7 0 00-1.8.3l-.1.1a2 2 0 11-2.8-2.8l.1-.1a1.7 1.7 0 00.3-1.8 1.7 1.7 0 00-1.5-1H3a2 2 0 010-4h.1a1.7 1.7 0 001.5-1.1 1.7 1.7 0 00-.3-1.8l-.1-.1a2 2 0 112.8-2.8l.1.1a1.7 1.7 0 001.8.3H9a1.7 1.7 0 001-1.5V3a2 2 0 014 0v.1a1.7 1.7 0 001 1.5 1.7 1.7 0 001.8-.3l.1-.1a2 2 0 112.8 2.8l-.1.1a1.7 1.7 0 00-.3 1.8V9a1.7 1.7 0 001.5 1H21a2 2 0 010 4h-.1a1.7 1.7 0 00-1.5 1z',
  plus: 'M12 5v14M5 12h14', minus: 'M5 12h14',
  import: 'M12 3v12M7 10l5 5 5-5M4 19h16',
  export: 'M12 15V3M7 8l5-5 5 5M4 19h16',
  record: 'M12 12m-8 0a8 8 0 1016 0 8 8 0 10-16 0M12 12m-3 0a3 3 0 106 0 3 3 0 10-6 0',
  search: 'M11 4a7 7 0 100 14 7 7 0 000-14zM21 21l-5-5',
  grid: 'M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z', list: 'M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01',
  play: 'M7 4l13 8-13 8z', pause: 'M7 4h3v16H7zM14 4h3v16h-3z',
  prev: 'M19 5v14L8 12zM5 5v14', next: 'M5 5v14l11-7zM19 5v14',
  skipStart: 'M6 5v14M19 5L9 12l10 7z', skipEnd: 'M18 5v14M5 5l10 7-10 7z',
  volume: 'M11 5L6 9H3v6h3l5 4zM15.5 8.5a5 5 0 010 7M18.5 5.5a9 9 0 010 13', mute: 'M11 5L6 9H3v6h3l5 4zM22 9l-6 6M16 9l6 6',
  camera: 'M3 8a2 2 0 012-2h2l2-2h6l2 2h2a2 2 0 012 2v9a2 2 0 01-2 2H5a2 2 0 01-2-2zM12 17a4 4 0 100-8 4 4 0 000 8z',
  fullscreen: 'M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5',
  undo: 'M9 14L4 9l5-5M4 9h11a5 5 0 010 10h-3', redo: 'M15 14l5-5-5-5M20 9H9a5 5 0 000 10h3',
  split: 'M12 3v18M7 8l-4 4 4 4M17 8l4 4-4 4', cut: 'M6 6a3 3 0 100 6 3 3 0 000-6zM6 12a3 3 0 100 6 3 3 0 000-6zM20 4L8.5 14M20 20L8.5 10',
  copy: 'M9 9h11v11H9zM5 15V5h10', paste: 'M9 4h6v3H9zM7 5H5v15h7M14 11h6v9h-6z', ripple: 'M4 12h6M14 12h6M10 7l-3 5 3 5M14 7l3 5-3 5',
  snap: 'M5 3v8a7 7 0 0014 0V3h-4v8a3 3 0 01-6 0V3z', zoom: 'M11 4a7 7 0 100 14 7 7 0 000-14zM21 21l-5-5M8 11h6M11 8v6',
  eye: 'M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12zM12 15a3 3 0 100-6 3 3 0 000 6z', eyeOff: 'M3 3l18 18M10.6 6.1A9.8 9.8 0 0112 6c6 0 10 6 10 6a17 17 0 01-3 3.6M6.5 7.5A17 17 0 002 12s4 7 10 7a9.6 9.6 0 004-.9',
  lock: 'M6 11h12v9H6zM8 11V7a4 4 0 018 0v4', unlock: 'M6 11h12v9H6zM8 11V7a4 4 0 017.5-2',
  solo: 'M12 3l2.6 5.6 6.1.7-4.5 4.2 1.2 6L12 16.5 6.6 19.5l1.2-6L3.3 9.3l6.1-.7z',
  trash: 'M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v6M14 11v6', duplicate: 'M8 8h12v12H8zM4 16V4h12',
  diamond: 'M12 3l8 9-8 9-8-9z', link: 'M10 14a4 4 0 005.7 0l3-3a4 4 0 00-5.7-5.7l-1 1M14 10a4 4 0 00-5.7 0l-3 3a4 4 0 005.7 5.7l1-1',
  close: 'M5 5l14 14M19 5L5 19', max: 'M5 5h14v14H5z', min: 'M5 12h14', check: 'M5 13l4 4L19 7',
  download: 'M12 3v12M7 10l5 5 5-5M4 19h16', star: 'M12 3l2.6 5.6 6.1.7-4.5 4.2 1.2 6L12 16.5 6.6 19.5l1.2-6L3.3 9.3l6.1-.7z',
  chevron: 'M9 6l6 6-6 6', chevD: 'M6 9l6 6 6-6', more: 'M5 12h.01M12 12h.01M19 12h.01', pencil: 'M4 20l4-1L19 8l-3-3L5 16zM14 7l3 3',
  image: 'M4 5h16v14H4zM4 15l5-5 4 4 3-3 4 4M9 9h.01', video: 'M3 6h12v12H3zM15 10l6-3v10l-6-3z', music: 'M9 18V5l11-2v13M9 18a3 3 0 11-6 0 3 3 0 016 0z',
  group: 'M4 4h6v6H4zM14 14h6v6h-6zM10 7h4v4M14 17h-4v-4', graph: 'M3 20h18M4 17C9 17 8 5 13 5s4 12 9 12', rec: 'M12 12m-6 0a6 6 0 1012 0 6 6 0 10-12 0',
  grip: 'M9 5h.01M9 12h.01M9 19h.01M15 5h.01M15 12h.01M15 19h.01', info: 'M12 8h.01M11 12h1v5h1M12 3a9 9 0 100 18 9 9 0 000-18z', key: 'M14 10a4 4 0 11-3 3.9L3 22v-3h3v-3h3l2-2.1A4 4 0 0114 10z',
  adjust: 'M4 7h10M18 7h2M4 17h2M10 17h10M14 4v6M6 14v6', blur: 'M12 3s6 6.5 6 11a6 6 0 11-12 0c0-4.5 6-11 6-11z', bolt: 'M13 2L4 14h7l-1 8 9-12h-7z'
}

export function Icon({ n, size, style, className = '' }: { n: keyof typeof P | string; size?: number; style?: CSSProperties; className?: string }) {
  return (
    <svg className={'icon ' + className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round"
      style={{ width: size, height: size, ...style }}><path d={P[n] ?? P.info} /></svg>
  )
}
export const iconNames = Object.keys(P)

export function Logo({ size = 40 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" style={{ filter: 'drop-shadow(0 4px 10px #168cffaa)' }}>
      <defs>
        <linearGradient id="lg1" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#7fd2ff" /><stop offset=".5" stopColor="#168cff" /><stop offset="1" stopColor="#0a3fa8" /></linearGradient>
        <linearGradient id="lg2" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stopColor="#4debff" /><stop offset="1" stopColor="#168cff" /></linearGradient>
      </defs>
      <path d="M8 8l40 24L8 56z" fill="url(#lg1)" stroke="#bfe6ff" strokeWidth="1.5" strokeLinejoin="round" />
      <path d="M22 24l22 8-22 8z" fill="#fff" opacity=".92" />
      <path d="M30 14l26 18-26 18" fill="none" stroke="url(#lg2)" strokeWidth="5" strokeLinecap="round" strokeLinejoin="round" opacity=".85" />
    </svg>
  )
}

export function Crown({ size = 40 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" style={{ filter: 'drop-shadow(0 3px 8px #ffc44d88)' }}>
      <defs><linearGradient id="cg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#fff2b0" /><stop offset=".5" stopColor="#ffc44d" /><stop offset="1" stopColor="#c47f0a" /></linearGradient></defs>
      <path d="M6 22l12 12 14-20 14 20 12-12-5 30H11z" fill="url(#cg)" stroke="#fff3c0" strokeWidth="1.5" strokeLinejoin="round" />
      <circle cx="32" cy="42" r="4" fill="#168cff" stroke="#bfe6ff" /><circle cx="18" cy="44" r="2.5" fill="#4debff" /><circle cx="46" cy="44" r="2.5" fill="#4debff" />
    </svg>
  )
}
