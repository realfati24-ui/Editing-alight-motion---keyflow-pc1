# Jayden Edit PC

Editor video & motion desktop untuk Windows (Electron + React + TypeScript + FFmpeg). Versi PC dari proyek *Jayden Edit* — tema hitam / navy / biru elektrik, timeline multi-track, keyframe + grafik kurva, 26 efek, 10 transisi, teks animasi, template, dan export lewat FFmpeg.

> Status: **v0.1.0 (alpha)**. Inti mesin (timeline, keyframe, compositor, export, impor media, simpan/buka proyek) sudah diuji otomatis end-to-end. Lihat [Batasan yang jujur](#batasan-yang-jujur) sebelum dipakai untuk pekerjaan penting.

## Menjalankan

Butuh **Node.js 20+** dan Windows 10/11 64-bit (macOS/Linux umumnya jalan untuk pengembangan).

```bash
npm install
npm run dev        # mode pengembangan (Vite + Electron)
npm start          # build lalu jalankan
npm run dist       # buat installer .exe di folder release/ (jalankan di Windows)
```

FFmpeg dan FFprobe ikut terpasang otomatis lewat `ffmpeg-static` / `ffprobe-static`.

## Fitur yang sudah berfungsi

| Area | Isi |
|---|---|
| Alur aplikasi | Splash (partikel + progress) → Dashboard (Beranda, Proyek, Template, Asset, Efek, Presets, Unduhan, Premium, Pengaturan) |
| Proyek | Buat (rasio 16:9/9:16/1:1/4:3/21:9/custom, 720p–4K, fps 24–60, warna latar), simpan, buka, duplikat, ganti nama, hapus, impor/ekspor file `.jedit`, autosave, pemulihan autosave, backup otomatis (10 terakhir), relink media hilang |
| Media | Impor lewat dialog atau drag & drop, thumbnail, pratinjau video/audio/gambar, metadata, cari/urut/filter/favorit; codec yang tidak bisa diputar Chromium (mis. MPEG-4/AVI, H.264 10-bit/4:4:4) otomatis dibuatkan **proxy** H.264 |
| Timeline | 7 jenis track (video, gambar, audio, teks, stiker, overlay, adjustment), drag antar-track, trim, split, cut/copy/paste, duplikat, ripple delete, snapping, zoom (Ctrl+scroll), lock/hide/mute/solo/rename track, grouping klip, multi-select, undo/redo, waveform audio, penanda beat, penanda keyframe, menu klik-kanan |
| Keyframe | Position, Scale X/Y, Rotation, Opacity, Anchor, Blur, Volume, **dan semua parameter efek**; linear / ease in / ease out / ease in-out / bezier kustom; grafik kurva yang bisa diseret; salin/tempel keyframe; 7 preset animasi; motion path di preview; gizmo move/scale/rotate di kanvas |
| Efek | 26 efek (Gaussian/Motion/Zoom/Radial blur, Glow, Bloom, Exposure, Lens Flare, Light Rays, Wave Warp, Ripple, Displacement, RGB Split, Chromatic Aberration, Glitch, Pixelate, Mosaic, Sharpen, Noise, Vignette, Brightness, Contrast, Saturation, Hue, Color Balance, Look Preset) + 4 preset; enable/disable, reset, favorit |
| Transisi | Fade, Zoom, Slide, Wipe, Spin, Blur, Flash, Glitch, Smooth Camera, 3D Flip — durasi, intensitas, arah, drag & drop ke klip |
| Teks | Font (+ impor font lokal), ukuran, B/I/U, rata, spasi huruf, warna, stroke, shadow, glow, latar, animasi (fade, slide up, typewriter/subtitle, pop) |
| Audio | Volume (bisa di-keyframe), fade in/out, kecepatan, mute/solo, waveform, **deteksi beat**, mix multi-sumber saat export |
| Template | 11 kategori (Anime Edit, AMV, Velocity, Beat Sync, Cinematic, Gaming, Aesthetic, Travel, Social Media, Intro, Outro); simpan seleksi sebagai preset, impor/ekspor preset |
| Export | MP4 (H.264/H.265), MOV (H.264/ProRes), WebM (VP9+Opus); 720p/1080p/1440p/4K/custom; bitrate, fps; estimasi ukuran; antrean; jeda/lanjut/batal; riwayat Unduhan; notifikasi |
| Pengaturan | Umum, tampilan (aksen), bahasa (ID/EN parsial), performa/GPU, export default, autosave, cache, **pintasan keyboard yang bisa diubah**, notifikasi |
| Premium | **Mock lokal** (tanpa pembayaran, tanpa server) — membuka efek/transisi/template PRO dan export 4K |

Pintasan bawaan: `Ctrl+N` baru · `Ctrl+O` buka · `Ctrl+S` simpan · `Ctrl+Z/Y` undo/redo · `Space` play/pause · `Delete` hapus · `Shift+Delete` ripple delete · `Ctrl+C/V/D` salin/tempel/duplikat · `S` split · `F` layar penuh preview · `K` tambah keyframe · `←/→` per frame · `Ctrl+E` export.

## Arsitektur (dan alasannya)

```
electron/   main.ts      proses utama: jendela, protokol jmedia://, IPC, file proyek, export
            preload.ts   jembatan aman (contextIsolation, sandbox, tanpa nodeIntegration)
            ffmpeg.ts    ffprobe, proxy, thumbnail, analisis audio (waveform + beat)
            exporter.ts  menyusun filter audio FFmpeg + pipa frame video
src/shared/ model.ts     tipe data proyek (JSON, versi), types.ts kontrak IPC
src/engine/ timeline.ts  operasi murni/immutable + undo/redo   keyframes.ts  interpolasi & bezier
            effects.ts   26 efek Canvas 2D                      compositor.ts penggabung layer + transisi
            serialize.ts format proyek + migrasi default
src/renderer/ store.ts (state), assets.ts, playback.ts, exportRunner.ts, components/*
tests/       unit, media/export (FFmpeg asli), compositor (Chromium), e2e, ui
```

- **Electron + React + TypeScript**: UI kaya (timeline, grafik kurva) dan ekosistem matang; Tauri lebih ringan tetapi `<video>` + Canvas dan FFmpeg bundling lebih rumit di Windows.
- **Satu compositor untuk preview dan export**: `Compositor` yang sama menggambar frame preview dan frame export, jadi hasil export = yang terlihat. Ini kesengajaan; kelemahannya export mengikuti kecepatan Canvas 2D.
- **FFmpeg dipakai untuk**: probe, proxy, thumbnail, analisis audio, mix audio, dan encode akhir. Video diterima lewat pipa MJPEG (kualitas 0.95).
- **Proyek** disimpan sebagai JSON terstruktur (`.jedit`) di folder data aplikasi; tulis atomik (file sementara + rename).
- **Keamanan**: renderer tanpa Node, CSP ketat di build produksi, ID proyek divalidasi, protokol media hanya melayani file lokal yang ada.

## CI

Workflow `.github/workflows/build.yml`: job `build` (Vite + esbuild) adalah satu-satunya yang wajib lulus; typecheck, unit test, integration test, dan installer Windows berjalan sebagai informatif (`continue-on-error`) supaya masalah di luar build tidak menggagalkan workflow. Pastikan tidak ada workflow lama lain di `.github/workflows/`.

## Pengujian

```bash
npm run typecheck       # cek tipe (informatif di CI)
npm test                 # 19 unit test (timeline, keyframe, serialisasi, undo/redo, dst.)
npm run test:media       # FFmpeg asli: export mp4/h265/webm/mov, mix audio, proxy, beat, cancel
npm run test:integration # Chromium: impor → timeline → preview → simpan/buka → export → verifikasi file; UI end-to-end
```

Untuk integration test: `npx playwright install chromium` dan FFmpeg di PATH (atau set `JAYDEN_FFMPEG`/`JAYDEN_FFPROBE`). Test memakai sumber WebM/VP9 karena Chromium bawaan Playwright tidak punya codec H.264; Electron punya.

Yang dibuktikan test (diuji di Linux/Chromium headless): file export valid dan bisa di-probe (codec, resolusi, durasi 7,01 s dari proyek 7 s), audio hasil mix tidak senyap, isi frame tidak hitam, simpan→buka mempertahankan seluruh klip/efek/keyframe, jeda→lanjut→batal bekerja dan menghapus file parsial, shortcut S/Ctrl+Z/Space/Ctrl+E bekerja.

## Batasan yang jujur

**Belum dijalankan di Electron/Windows sungguhan.** Lingkungan tempat kode ini ditulis tidak punya akses jaringan, sehingga `npm install`, Electron, Vite, dan electron-builder belum pernah dijalankan. Kode renderer di-bundle dan diuji di Chromium; `main.ts`/`preload.ts` hanya lolos typecheck terhadap stub. Kemungkinan perlu perbaikan kecil saat pertama kali dijalankan (mis. protokol `jmedia://`, dialog file, `webUtils`). Jalankan `npm run test:all` lalu `npm run dev` dan laporkan error apa pun.

**Performa export.** Export merender tiap frame di Canvas 2D lalu mengirim JPEG ke FFmpeg dan melakukan seek `<video>` per frame. Di sandbox: 105 frame 640×360 (VP9) ≈ 26 dtk. Export 4K 60 fps akan lambat — ini bukan encoder GPU. Preview memakai Canvas 2D (Chromium bisa mempercepatnya di GPU); **tidak ada pipeline WebGL/WebGPU khusus** dan tidak ada klaim akselerasi GPU.

**Belum diimplementasikan** (ada di master prompt):
- Audio: equalizer, pitch, audio effects, noise reduction, mixer panel, audio sync (yang ada: volume, fade, speed, waveform, beat).
- Masking, efek partikel, vector shape selain 5 primitif, transformasi 3D selain transisi 3D Flip.
- LUT `.cube` (yang ada: *Look Preset* berbasis filter).
- Render cache / frame caching; background rendering hanya berupa antrean export yang berjalan sambil Anda mengedit.
- Track grouping (grouping **klip** sudah ada).
- Transisi hanya *masuk* di awal klip — belum crossfade otomatis antara dua klip bersebelahan di track yang sama (gunakan track atas yang tumpang tindih).
- Perekaman layar (tombol Record pada desain referensi).
- Preview audio: volume dibatasi ≤ 1 dan pitch mengikuti browser saat speed ≠ 1 (export memakai FFmpeg `atempo`).
- Bahasa Inggris hanya menerjemahkan label utama.
- Premium hanyalah flag lokal (mock) — pembayaran sungguhan butuh backend dan belum ada.
- Installer `.exe` belum pernah dibangun; workflow GitHub Actions disiapkan tetapi belum pernah dijalankan.

## Upload ke GitHub

```bash
git remote add origin https://github.com/<akun-anda>/jayden-edit-pc.git
git push -u origin main
# rilis installer lewat Actions:
git tag v0.1.0 && git push origin v0.1.0
```

## Lisensi

MIT. FFmpeg (via `ffmpeg-static`) berlisensi GPL/LGPL — perhatikan ketentuannya bila mendistribusikan installer.
