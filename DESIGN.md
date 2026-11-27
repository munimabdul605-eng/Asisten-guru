# DESIGN.md: Asisten Digital Wali Kelas

## Design Read
Reading this as: Aplikasi administrasi harian wali kelas untuk guru sekolah di Indonesia, dalam gaya **Monochrome Studio (Mode Gelap Obsidian & Mode Cerah Alabaster)** yang mengikuti langsung referensi visual pengguna: split hero di kiri dan 6 kartu fitur berstruktur di kanan, dial `ENERGY 1 / RHYTHM 2 / MOTION 2`.

Dial: ENERGY 1 / RHYTHM 2 / MOTION 2

## Arah Identitas & Keputusan Pemilik Proyek (R-37)
- **Referensi Visual & Mode Default:** Pemilik proyek mengarahkan agar tema mengikuti referensi gambar gelap monokrom (`#050505` kanvas, `#121212` kartu, `#18181B` kotak ikon, CTA putih kontras tinggi), dengan tampilan awal langsung memperlihatkan kartu fitur utama aplikasi serta mendukung penuh **Mode Gelap (Obsidian)** dan **Mode Cerah (Alabaster)** (R-21).
- **Tipografi (R-06):** `Plus Jakarta Sans` (`400-800`) dengan skala ringkas seimbang: basis teks `14px` (`0.875rem`), header/tombol/tab/tabel `13px` (`0.8125rem`), input desktop `13.5px` (`16px` di mobile `<= 768px`), label kartu `14.5px`, judul modul `19.2px-23.2px`, judul hero `24px-34px`, serta angka `tabular-nums`.
- **Ikon & Arah Tombol (R-04, R-08):** Lucide Icons SVG di dalam kotak ikon `36x36px` berbatas tipis untuk tiap kartu modul, serta panah mikro `arrow-up-right` pada tombol CTA utama beranda dan penanda akses cepat kartu fitur.
- **Kartu Fitur Seragam (R-14, R-37):** Grid 2x3 kartu fitur di Beranda sengaja memakai ukuran seragam (`gap: 16px`, radius `12px`) mengikuti komposisi referensi yang diminta pemilik proyek, disertai badge data nyata dari Google Sheets per modul.

## Palet Warna (WCAG AA >= 4.5:1 Teks Normal, >= 3:1 Non-Teks)
- **Mode Gelap (Obsidian Monochrome, Default):**
  - Kanvas `#050505`, permukaan kartu `#121212`, sub-permukaan `#1B1B1E`, kotak ikon `#18181B`, batas tipis `#26262A`, batas kontrol `#71717A`.
  - Teks primer `#F4F4F5` (`17.04:1` di atas kartu), sekunder `#D4D4D8` (`12.67:1`), muted `#A1A1AA` (`7.31:1`).
  - Tombol CTA utama `#F4F4F5` bertulisan `#09090B` (`18.10:1`).
- **Mode Cerah (Alabaster Monochrome):**
  - Kanvas `#F5F5F7`, permukaan kartu `#FFFFFF`, sub-permukaan `#F0F0F3`, kotak ikon `#F0F0F3`, batas tipis `#E4E4E7`, batas kontrol `#71717A`.
  - Teks primer `#09090B` (`19.90:1` di atas kartu), sekunder `#3F3F46` (`10.44:1`), muted `#52525B` (`7.73:1`).
  - Tombol CTA utama `#09090B` bertulisan `#FFFFFF` (`19.90:1`).
- **Warna Semantik Data (Status Presensi, KKM, Kas, WhatsApp):**
  - Tetap memakai pasangan kontras tinggi untuk status `Hadir/Lunas` (hijau), `Izin` (biru), `Sakit/Peringatan` (amber), `Alpa/Di bawah KKM` (merah), dan tombol `WhatsApp` agar guru tetap cepat memindai kondisi kelas.

## Skala Radius & Elevasi
- **Radius:** `9999px` (pill penuh) untuk elemen persegi panjang tipis (`.badge`, `.sync-pill`, bar progres), `12px` tombol, input, tab, dan kotak ikon kartu, `14px` sub-kartu dan baris daftar, `18px` kartu fitur showcase, panel, dan kartu tabel mobile, serta `20px` dialog modal dan bottom sheet.
- **Elevasi:** Kartu dan panel menggunakan batas garis tegas (`1px solid`) tanpa bayangan kabur berlebih; bayangan hanya untuk elemen melayang (drawer, dropdown, bottom sheet, modal, toast).

## Spesifikasi Bahasa Motion (R-19 & R-31)
- **Kepribadian Motion:** *Calm-Sharp / Critically Damped* (adaptasi `prompt-motion.com`: `bounce: 0`, `--ease-morph`, `--ease-out-quart`, `--ease-exit`, `--ease-micro`).
- **Tujuan UX Setiap Efek Gerak:**
  - *Blur-to-sharp entrance* + stagger `40ms` pada split hero & 6 kartu fitur: memandu fokus dari intro kiri ke 6 modul kanan saat halaman dimuat atau berpindah rute.
  - *Hover kartu fitur*: pergeseran border kontras tinggi, pengangkatan halus `-2px`, dan pergeseran mikro ikon `arrow-up-right`.
  - *Shared-element FLIP modal*, *Sliding tab indicator*, *Dual-icon crossfade* tema Gelap/Cerah, serta kontrol **Kurangi Efek Motion** dan `@media (prefers-reduced-motion: reduce)`.
- **Alasan 1 Baris (R-31):**
  - **Mengapa Monokrom Obsidian & Alabaster:** Mengikuti referensi visual pilihan pemilik proyek agar kartu fitur tampil bersih tanpa distraksi warna berlebih, sementara status akademik tetap diberi warna semantik agar mudah dipindai.
  - **Mengapa Split Hero + 6 Kartu Fitur di Beranda:** Memperlihatkan seluruh 6 kemampuan inti aplikasi langsung saat dibuka seperti referensi, dengan tombol CTA dan antrean harian tepat di bawahnya.
  - **Mengapa Plus Jakarta Sans di kedua mode:** Menyamai ketegasan tipografi geometris referensi serta mendukung angka `tabular-nums` yang sejajar di tabel nilai dan kas.
