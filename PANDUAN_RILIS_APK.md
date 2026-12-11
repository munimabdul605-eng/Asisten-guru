# Panduan Rilis APK Komersial — Asisten Guru

Panduan ringkas langkah demi langkah untuk menyiapkan **Server Lisensi + Proxy AI**, **Keystore Permanen**, dan **Build APK Otomatis via GitHub Actions**.

---

## 1. Deploy Server Lisensi (`backend/Code_Lisensi.gs`)
1. Buat Google Sheet baru di Google Drive dengan nama **`Lisensi_Asisten_Guru`**.
2. Buka menu **Ekstensi -> Apps Script**.
3. Hapus kode bawaan, lalu salin seluruh isi file `backend/Code_Lisensi.gs` dan tempel ke editor Apps Script.
4. Simpan (`Ctrl+S`), lalu buka **Setelan Proyek** (ikon roda gigi di kiri) -> **Properti Skrip** -> **Tambahkan properti skrip**:
   - **Properti:** `GEMINI_API_KEY`
   - **Nilai:** API Key Google AI Studio Anda (untuk fitur Impor Foto/PDF AI).
5. Klik **Terapkan (Deploy) -> Deployment baru**:
   - Jenis: **Aplikasi Web (Web app)**
   - Jalankan sebagai: **Saya (Me)**
   - Yang memiliki akses: **Siapa saja (Anyone)**
6. Salin **URL Aplikasi Web** (`https://script.google.com/macros/s/.../exec`).

---

## 2. Pasang `LICENSE_SERVER_URL` di `index.html`
1. Buka file `index.html`, cari baris:
   ```js
   const LICENSE_SERVER_URL = '';
   ```
2. Tempel URL Web App hasil langkah 1 ke dalam tanda kutip:
   ```js
   const LICENSE_SERVER_URL = 'https://script.google.com/macros/s/XXXX/exec';
   ```
3. Commit & push perubahan tersebut ke GitHub.

---

## 3. Buat 1 Release Keystore Permanen (`.jks`) + 4 GitHub Secrets
Agar update APK versi `v1.1.0`, `v1.2.0`, dst. bisa langsung menimpa aplikasi lama di HP pembeli **tanpa menghapus data siswa**, semua APK harus ditandatangani dengan keystore yang sama:

1. Buat file keystore (jalankan 1x saja di komputer yang terpasang Java JDK):
   ```bash
   keytool -genkey -v -keystore asisten-guru-release.jks -keyalg RSA -keysize 2048 -validity 10000 -alias asistenguru
   ```
2. Ubah file `asisten-guru-release.jks` menjadi Base64 (di PowerShell Windows):
   ```powershell
   [Convert]::ToBase64String([IO.File]::ReadAllBytes("asisten-guru-release.jks")) | Set-Clipboard
   ```
3. Buka repositori GitHub Anda -> **Settings -> Secrets and variables -> Actions -> New repository secret**, lalu tambahkan 4 secret berikut:
   - `KEYSTORE_BASE64`: hasil teks Base64 dari langkah 2.
   - `KEYSTORE_PASSWORD`: password keystore yang Anda buat.
   - `KEY_ALIAS`: `asistenguru`
   - `KEY_PASSWORD`: password key alias.
4. Simpan file `.jks` di tempat aman (Google Drive pribadi / password manager). **Jangan pernah commit file `.jks` ke GitHub.**

---

## 4. Build APK via GitHub Actions
- **Build Manual (Tes/Rilis):** Buka tab **Actions -> Build Android APK -> Run workflow**.
- **Build Otomatis per Versi:** Push tag versi baru, misalnya:
  ```bash
  git tag v1.0.0
  git push origin v1.0.0
  ```
- Setelah workflow selesai (hijau), unduh file **`AsistenGuru-APK`** dari bagian **Artifacts**.

---

## 5. Kelola Kode Lisensi & Reset HP Pembeli di Google Sheet
1. Muat ulang Google Sheet **`Lisensi_Asisten_Guru`**, akan muncul menu **`🔑 Lisensi Asisten Guru`**.
2. Klik **`Setup Tab Lisensi & Config`** (cukup 1x) untuk membuat tab `Lisensi` dan `Config`.
3. Klik **`Generate 10 Kode Baru`** untuk membuat 10 kode format `AG26-XXXX-XXXX` siap jual.
4. Jika pembeli ganti HP atau reset perangkat:
   - Klik sel di baris kode lisensi milik pembeli pada tab `Lisensi`.
   - Klik menu **`🔑 Lisensi Asisten Guru -> Reset Device ID (Baris Dipilih)`**.
5. Untuk merilis update versi baru ke pembeli, ubah nilai `Versi_Terbaru`, `Link_APK`, dan `Catatan_Update` pada tab `Config`.
