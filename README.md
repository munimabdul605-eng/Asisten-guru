# Asisten Digital Guru (Adaptif 4 Status Mengajar)

Aplikasi web administrasi kelas adaptif berbasis **HTML5, CSS3, JavaScript modular** serta backend **Google Apps Script (`Code.gs`), Google Sheets, Google Drive, dan Gemini API**.

## 4 Status Mengajar dalam 1 Sistem
Melalui ikon **Pengaturan** di kanan atas atau menu **Pengaturan Kelas**, tampilan dan navigasi otomatis menyesuaikan dengan 4 peran guru:
1. **Guru Kelas SD (`sd`):** 1 kelas tetap, 6+ mata pelajaran (Formatif, STS, SAS), Buku Penghubung Orang Tua, Tabungan Siswa (Setor & Tarik), Kas Kelas, Checklist Berkas, dan Kartu QR Siswa.
2. **Guru Mapel (`mapel`):** Mengajar 1 mata pelajaran di banyak rombel (`10A`, `10B`, `10C`, atau tambah rombel baru), tanpa menu Kas/Tabungan, fokus pada Absensi per sesi jam pelajaran, Nilai Mapel & Remidi KKTP, serta Catatan Perkembangan.
3. **Wali Kelas SMP/SMA (`smp`):** Fokus 1 kelas binaan, Leger Lintas Mapel (8+ mata pelajaran) dengan peringkat kelas otomatis, Jurnal Pembinaan & Koordinasi BK, Kas Kelas, Checklist Berkas, dan Kartu QR Siswa.
4. **Wali Kelas + Guru Mapel (`dual`):** Dilengkapi switcher cepat di header untuk beralih instan antara **Kelas Binaan** (6 menu penuh) dan **Mengajar** (5 menu lintas rombel tanpa Kas).

## Pintu Masuk HTML
- `index.html`: Aplikasi utama adaptif 4 status mengajar.
- `guru-kelas-sd.html`: Edisi terkunci khusus Guru Kelas SD/MI.
- `guru-mapel.html`: Edisi terkunci khusus Guru Mata Pelajaran.
- `wali-kelas-smp-sma.html`: Edisi terkunci khusus Wali Kelas SMP/SMA.

## Cara Pemasangan Backend (`Code.gs`)
1. Buat file Google Sheets baru di Google Drive Anda.
2. Buka menu **Ekstensi > Apps Script**, hapus kode bawaan, lalu tempel seluruh isi `Code.gs`.
3. Buka **Setelan Proyek > Properti Skrip**, tambahkan (opsional):
   - `GEMINI_API_KEY`: API Key dari Google AI Studio (untuk Impor Nilai Foto/PDF AI & Catatan Rapor AI).
   - `SPREADSHEET_ID`: ID Google Sheets target jika skrip dipasang secara standalone.
4. Klik **Terapkan > Deployment Baru > Jenis: Aplikasi Web**:
   - **Jalankan sebagai:** Saya (Me)
   - **Yang memiliki akses:** Siapa saja (Anyone)
5. Salin **URL Web App** hasil deployment ke menu **Pengaturan Kelas > Koneksi Google Sheets**, lalu klik **Simpan URL** dan **Tes Koneksi**.

## Deployment ke GitHub Pages
Repositori ini sudah dilengkapi `.nojekyll` dan GitHub Actions workflow (`.github/workflows/deploy-pages.yml`) yang otomatis mempublikasikan aplikasi ke **GitHub Pages** setiap kali ada push ke branch `main`.
