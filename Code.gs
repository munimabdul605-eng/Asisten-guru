/**
 * ============================================================================
 * BACKEND GOOGLE APPS SCRIPT - ASISTEN DIGITAL WALI KELAS
 * Terhubung ke: Google Sheets + Google Drive + Gemini 2.5 Flash API
 *
 * Cara pemasangan singkat:
 * 1. Buat Google Sheets baru, lalu buka Ekstensi > Apps Script.
 * 2. Tempel seluruh kode ini ke Code.gs.
 * 3. Buka Setelan Proyek > Properti Skrip, tambahkan:
 *    - GEMINI_API_KEY : API key Google AI Studio (untuk Impor Nilai AI & Catatan Raport AI)
 *    - (Opsional jika standalone) SPREADSHEET_ID : ID Google Sheets Anda
 * 4. Terapkan > Deployment Baru > Aplikasi Web:
 *    - Jalankan sebagai: Saya (Me)
 *    - Yang memiliki akses: Siapa saja (Anyone)
 * 5. Salin URL Web App ke menu Pengaturan Kelas di aplikasi web.
 * ============================================================================
 */

const CONFIG = {
  SPREADSHEET_ID: '', // Opsional: isi ID Spreadsheet atau simpan di Script Property SPREADSHEET_ID
  DRIVE_FOLDER_NAME: 'Asisten Digital Wali Kelas - Arsip',
  GEMINI_MODEL: 'gemini-3.8-flash',
  GEMINI_FALLBACK_MODELS: ['gemini-3.8-flash', 'gemini-2.5-flash'],
  CACHE_TTL_SECONDS: 120,
  CACHE_KEY_PREFIX: 'AWK_BOOTSTRAP_V1',
  TIMEZONE: 'Asia/Jakarta'
};

const SHEET_SCHEMAS = {
  Pengaturan: [
    'jenjang',
    'nama_mapel',
    'nama_sekolah',
    'nama_wali_kelas',
    'nama_kelas',
    'semester',
    'tahun_ajaran',
    'kkm',
    'bobot_formatif',
    'bobot_sts',
    'bobot_sas',
    'bobot_tugas',
    'bobot_uts',
    'bobot_uas',
    'bobot_kehadiran',
    'nominal_kas_default',
    'extra_mapel_json'
  ],
  Siswa: [
    'id_siswa',
    'nis',
    'nama_lengkap',
    'jenis_kelamin',
    'nama_ortu',
    'no_wa_ortu',
    'qr_token',
    'status'
  ],
  Presensi: [
    'id_presensi',
    'tanggal',
    'waktu',
    'sesi',
    'id_siswa',
    'nama_siswa',
    'status',
    'metode',
    'catatan'
  ],
  Nilai_Leger: [
    'id_nilai',
    'id_siswa',
    'nama_siswa',
    'periode',
    'n_tugas',
    'n_uts',
    'n_uas',
    'n_kehadiran',
    'n_akhir',
    'predikat',
    'mapel_json',
    'catatan_raport'
  ],
  Jurnal_Siswa: [
    'id_jurnal',
    'tanggal',
    'id_siswa',
    'nama_siswa',
    'kategori',
    'judul',
    'catatan',
    'tindak_lanjut',
    'status_tindak_lanjut'
  ],
  Tabungan_Siswa: [
    'id_tabungan',
    'tanggal',
    'id_siswa',
    'nama_siswa',
    'jenis',
    'nominal',
    'keterangan'
  ],
  Kas_Kelas: [
    'id_kas',
    'tanggal',
    'jenis',
    'id_siswa',
    'nama_siswa',
    'keterangan',
    'nominal',
    'status'
  ],
  Checklist_Item: [
    'id_item',
    'judul',
    'kategori',
    'tenggat',
    'keterangan',
    'tanggal_dibuat',
    'status'
  ],
  Checklist_Status: [
    'id_status',
    'id_item',
    'id_siswa',
    'nama_siswa',
    'sudah_kumpul',
    'tanggal_kumpul',
    'catatan'
  ],
  Dokumen_Arsip: [
    'id_dokumen',
    'judul',
    'kategori',
    'drive_id',
    'drive_url',
    'diunggah_oleh',
    'tanggal'
  ]
};

const SYNC_TS_KEY = 'AWK_SYNC_VERSION_TS';
let _lastBumpTs = 0;

function getSyncVersionValue_() {
  try {
    const cache = CacheService.getScriptCache();
    return String((cache && cache.get(SYNC_TS_KEY)) || '0');
  } catch (err) {
    return '0';
  }
}

function bumpSyncVersion_() {
  const cache = CacheService.getScriptCache();
  const prevStored = cache ? Number(getSyncVersionValue_() || 0) : 0;
  const baseMs = Math.max(_lastBumpTs, isFinite(prevStored) ? prevStored : 0);
  const nowMs = Date.now();
  const nextMs = nowMs <= baseMs ? baseMs + 1 : nowMs;
  _lastBumpTs = nextMs;
  const ts = String(nextMs);
  if (cache) {
    try {
      cache.put(SYNC_TS_KEY, ts, 21600);
    } catch (err) {}
  }
  return ts;
}

const TEXT_FORMAT_COLUMNS = {
  nis: true,
  no_wa_ortu: true,
  tanggal: true,
  waktu: true,
  tenggat: true,
  tanggal_dibuat: true,
  tanggal_kumpul: true,
  qr_token: true
};

// ============================================================================
// ENTRY POINT WEB APP (doGet & doPost)
// ============================================================================

function doGet(e) {
  try {
    const params = (e && e.parameter) || {};
    const action = String(params.action || 'ping').trim();

    if (action === 'ping') {
      const ss = getSpreadsheet_();
      return jsonResponse(true, {
        status: 'online',
        spreadsheetName: ss.getName(),
        spreadsheetId: ss.getId(),
        geminiConfigured: Boolean(getGeminiApiKey_()),
        timezone: CONFIG.TIMEZONE
      }, 'Koneksi Apps Script aktif.');
    }

    if (action === 'getBootstrapData') {
      const data = handleGetBootstrapData_(params);
      return jsonResponse(true, data, 'Data awal berhasil dimuat.');
    }

    if (action === 'getSyncVersion') {
      const ts = getSyncVersionValue_();
      return jsonResponse(true, { ts: ts, last_sync_ts: ts }, 'OK');
    }

    if (action === 'getDokumenArsip') {
      const data = handleGetDokumenArsip_();
      return jsonResponse(true, data, 'Dokumen arsip berhasil dimuat.');
    }

    if (action === 'loadAll') {
      const data = handleLoadAll_(params);
      return jsonResponse(true, data, 'Data berhasil dimuat.');
    }

    return jsonResponse(false, null, 'Aksi GET tidak dikenal: ' + action);
  } catch (err) {
    return jsonResponse(false, null, 'Kesalahan server (GET): ' + err.message);
  }
}

function doPost(e) {
  let req = {};
  try {
    const rawBody = (e && e.postData && e.postData.contents) ? e.postData.contents : '{}';
    req = JSON.parse(rawBody);
  } catch (parseErr) {
    return jsonResponse(false, null, 'Format payload JSON tidak valid: ' + parseErr.message);
  }

  const action = String(req.action || '').trim();
  const payload = req.payload || req || {};

  if (!action) {
    return jsonResponse(false, null, 'Parameter action wajib diisi.');
  }

  if (action === 'loadAll') {
    try {
      const data = handleLoadAll_(payload);
      return jsonResponse(true, data, 'Data berhasil dimuat.');
    } catch (err) {
      return jsonResponse(false, null, 'Gagal memuat data: ' + err.message);
    }
  }

  // Aksi baca cepat tanpa lock
  if (action === 'ping') {
    try {
      const ss = getSpreadsheet_();
      return jsonResponse(true, {
        status: 'online',
        spreadsheetName: ss.getName(),
        spreadsheetId: ss.getId(),
        geminiConfigured: Boolean(getGeminiApiKey_())
      }, 'Koneksi Apps Script terverifikasi.');
    } catch (err) {
      return jsonResponse(false, null, 'Gagal mengakses Spreadsheet: ' + err.message);
    }
  }

  if (action === 'getBootstrapData') {
    try {
      const data = handleGetBootstrapData_(payload);
      return jsonResponse(true, data, 'Data berhasil dimuat.');
    } catch (err) {
      return jsonResponse(false, null, 'Gagal memuat bootstrap data: ' + err.message);
    }
  }

  if (action === 'getSyncVersion') {
    const ts = getSyncVersionValue_();
    return jsonResponse(true, { ts: ts, last_sync_ts: ts }, 'OK');
  }

  if (action === 'getDokumenArsip') {
    try {
      const data = handleGetDokumenArsip_();
      return jsonResponse(true, data, 'Dokumen arsip berhasil dimuat.');
    } catch (err) {
      return jsonResponse(false, null, 'Gagal memuat dokumen arsip: ' + err.message);
    }
  }

  if (action === 'aiParseNilai') {
    try {
      const parsed = handleAiParseNilai_(payload);
      return jsonResponse(true, parsed, 'Ekstraksi nilai AI selesai.');
    } catch (err) {
      return jsonResponse(false, null, 'Gagal memproses nilai dengan Gemini: ' + err.message);
    }
  }

  if (action === 'aiGenerateCatatanRaport') {
    try {
      const generated = handleAiGenerateCatatanRaport_(payload);
      return jsonResponse(true, generated, 'Catatan raport berhasil disusun.');
    } catch (err) {
      return jsonResponse(false, null, 'Gagal menyusun catatan raport: ' + err.message);
    }
  }

  // Semua aksi tulis memakai LockService agar bebas race condition
  const lock = LockService.getScriptLock();
  const acquired = lock.tryLock(15000);
  if (!acquired) {
    return jsonResponse(false, null, 'Server sedang sibuk memproses permintaan lain. Silakan coba beberapa detik lagi.');
  }

  try {
    let result = null;
    let message = 'Berhasil disimpan.';

    switch (action) {
      case 'seedDemoData':
        result = handleSeedDemoData_(Boolean(payload.forceReset));
        message = 'Data demo 10 siswa berhasil dimuat ke Spreadsheet.';
        break;
      case 'saveSettings':
        result = handleSaveSettings_(payload);
        message = 'Pengaturan kelas berhasil diperbarui.';
        break;
      case 'saveSiswa':
        result = handleSaveSiswa_(payload);
        message = 'Data siswa berhasil disimpan.';
        break;
      case 'deleteSiswa':
        result = handleDeleteSiswa_(payload);
        message = 'Data siswa berhasil dihapus.';
        break;
      case 'recordPresensi':
        result = handleRecordPresensi_(payload);
        message = 'Presensi berhasil dicatat.';
        break;
      case 'batchPresensi':
        result = handleBatchPresensi_(payload);
        message = 'Presensi kelas berhasil disimpan.';
        break;
      case 'saveNilai':
        result = handleSaveNilai_(payload);
        message = 'Nilai siswa berhasil disimpan.';
        break;
      case 'batchSaveNilai':
        result = handleBatchSaveNilai_(payload);
        message = 'Leger nilai berhasil diperbarui.';
        break;
      case 'saveNilaiMapelSd':
      case 'saveNilaiMatriksSmp':
        result = handleSaveNilaiMultiMapel_(payload);
        message = 'Nilai mata pelajaran siswa berhasil disimpan.';
        break;
      case 'batchSaveNilaiMapelSd':
      case 'batchSaveNilaiMatriksSmp':
        result = handleBatchSaveNilaiMultiMapel_(payload);
        message = 'Leger nilai multi-mapel berhasil diperbarui.';
        break;
      case 'saveJurnal':
        result = handleSaveJurnal_(payload);
        message = 'Catatan jurnal siswa berhasil disimpan.';
        break;
      case 'updateJurnalStatus':
        result = handleUpdateJurnalStatus_(payload);
        message = 'Status tindak lanjut jurnal diperbarui.';
        break;
      case 'deleteJurnal':
        result = handleDeleteJurnal_(payload);
        message = 'Catatan jurnal berhasil dihapus.';
        break;
      case 'saveTabungan':
        result = handleSaveTabungan_(payload);
        message = 'Transaksi tabungan siswa berhasil disimpan.';
        break;
      case 'deleteTabungan':
        result = handleDeleteTabungan_(payload);
        message = 'Transaksi tabungan siswa dihapus.';
        break;
      case 'saveKas':
        result = handleSaveKas_(payload);
        message = 'Transaksi kas kelas berhasil disimpan.';
        break;
      case 'toggleKasIuran':
        result = handleToggleKasIuran_(payload);
        message = 'Status iuran kas siswa diperbarui.';
        break;
      case 'deleteKas':
        result = handleDeleteKas_(payload);
        message = 'Transaksi kas dihapus.';
        break;
      case 'saveChecklistItem':
        result = handleSaveChecklistItem_(payload);
        message = 'Item checklist berhasil disimpan.';
        break;
      case 'deleteChecklistItem':
        result = handleDeleteChecklistItem_(payload);
        message = 'Item checklist beserta statusnya telah dihapus.';
        break;
      case 'toggleChecklistStatus':
        result = handleToggleChecklistStatus_(payload);
        message = 'Status pengumpulan siswa diperbarui.';
        break;
      case 'syncSnapshot':
        result = handleSyncSnapshot_(payload);
        message = 'Data buku kerja kelas berhasil disinkronkan ke Google Sheets.';
        break;
      case 'uploadToDrive':
        result = handleUploadToDrive_(payload);
        message = 'Berkas berhasil diarsipkan ke Google Drive.';
        break;
      case 'uploadDokumenDrive':
        result = handleUploadDokumenDrive_(payload);
        message = 'Dokumen berhasil diunggah ke Google Drive dan dicatat di Arsip.';
        break;
      case 'loadAll':
        result = handleLoadAll_(payload);
        message = 'Data berhasil dimuat.';
        break;
      case 'replaceTable':
        result = handleReplaceTable_(payload);
        message = 'Tabel ' + (payload.sheet || req.sheet || '') + ' berhasil diperbarui.';
        break;
      case 'appendRows':
        result = handleAppendRows_(payload);
        message = 'Data baris berhasil ditambahkan ke ' + (payload.sheet || req.sheet || '') + '.';
        break;
      case 'savePengaturan':
        result = handleSavePengaturanV2_(payload);
        message = 'Pengaturan kelas berhasil disimpan.';
        break;
      case 'uploadPhoto':
        result = handleUploadPhotoV2_(payload);
        message = 'Foto profil guru berhasil diunggah ke Google Drive.';
        break;
      case 'saveDriveReport':
        result = handleSaveDriveReportV2_(payload);
        message = 'Laporan berhasil disimpan ke Google Drive.';
        break;
      default:
        return jsonResponse(false, null, 'Aksi POST tidak dikenal: ' + action);
    }

    invalidateBootstrapCache_();
    const syncTs = bumpSyncVersion_();
    return jsonResponse(true, Object.assign({}, result || {}, { sync_version: syncTs }), message);
  } catch (err) {
    return jsonResponse(false, null, 'Kesalahan memproses ' + action + ': ' + err.message);
  } finally {
    lock.releaseLock();
  }
}

// ============================================================================
// HELPER SPREADSHEET & AUTO-SCHEMA (ensureSheet & ensureColumn)
// ============================================================================

function getSpreadsheet_() {
  const propId = PropertiesService.getScriptProperties().getProperty('SPREADSHEET_ID');
  const targetId = String(CONFIG.SPREADSHEET_ID || propId || '').trim();
  if (targetId) {
    return SpreadsheetApp.openById(targetId);
  }
  const active = SpreadsheetApp.getActiveSpreadsheet();
  if (active) {
    return active;
  }
  throw new Error('Spreadsheet tidak ditemukan. Pasang script ini di Google Sheets atau isi SPREADSHEET_ID di Properti Skrip.');
}

/**
 * Memastikan sheet tersedia dan memiliki seluruh kolom header wajib.
 */
function ensureSheet(ss, sheetName, requiredHeaders) {
  let sheet = ss.getSheetByName(sheetName);
  if (!sheet) {
    sheet = ss.insertSheet(sheetName);
  }

  const lastCol = sheet.getLastColumn();
  if (lastCol === 0 || sheet.getLastRow() === 0) {
    sheet.getRange(1, 1, 1, requiredHeaders.length).setValues([requiredHeaders]);
    formatHeaderRow_(sheet, requiredHeaders);
    return sheet;
  }

  for (let i = 0; i < requiredHeaders.length; i++) {
    ensureColumn(sheet, requiredHeaders[i]);
  }
  return sheet;
}

/**
 * Memastikan kolom header tertentu ada pada sheet; menambahkan di ujung kanan jika belum ada.
 */
function ensureColumn(sheet, columnName) {
  const lastCol = Math.max(sheet.getLastColumn(), 1);
  const headers = sheet.getRange(1, 1, 1, lastCol).getValues()[0].map(function (h) {
    return String(h || '').trim();
  });

  const existingIdx = headers.indexOf(columnName);
  if (existingIdx !== -1) {
    return existingIdx + 1;
  }

  const nonEmptyCount = headers.filter(function (h) { return h !== ''; }).length;
  const targetCol = nonEmptyCount + 1;
  const headerCell = sheet.getRange(1, targetCol);
  headerCell.setValue(columnName);
  headerCell
    .setBackground('#1E3A8A')
    .setFontColor('#FFFFFF')
    .setFontWeight('bold')
    .setVerticalAlignment('middle');
  if (TEXT_FORMAT_COLUMNS[columnName]) {
    sheet.getRange(2, targetCol, Math.max(sheet.getMaxRows() - 1, 1), 1).setNumberFormat('@');
  }
  return targetCol;
}

function formatHeaderRow_(sheet, headers) {
  const range = sheet.getRange(1, 1, 1, headers.length);
  range
    .setBackground('#1E3A8A')
    .setFontColor('#FFFFFF')
    .setFontWeight('bold')
    .setVerticalAlignment('middle');
  sheet.setFrozenRows(1);
  sheet.setRowHeight(1, 30);
  for (let i = 0; i < headers.length; i++) {
    if (TEXT_FORMAT_COLUMNS[headers[i]]) {
      sheet.getRange(2, i + 1, Math.max(sheet.getMaxRows() - 1, 1), 1).setNumberFormat('@');
    }
  }
}

function ensureAllSchemas_(ss) {
  const names = Object.keys(SHEET_SCHEMAS);
  for (let i = 0; i < names.length; i++) {
    ensureSheet(ss, names[i], SHEET_SCHEMAS[names[i]]);
  }
}

function readSheetObjects_(ss, sheetName) {
  const expected = SHEET_SCHEMAS[sheetName] || [];
  const sheet = ensureSheet(ss, sheetName, expected);
  const lastRow = sheet.getLastRow();
  const lastCol = sheet.getLastColumn();
  if (lastRow <= 1 || lastCol === 0) return [];

  const values = sheet.getRange(1, 1, lastRow, lastCol).getValues();
  const headers = values[0].map(function (h) { return String(h || '').trim(); });
  const rows = [];

  for (let r = 1; r < values.length; r++) {
    const rowArr = values[r];
    let hasValue = false;
    const obj = {};
    for (let c = 0; c < headers.length; c++) {
      const key = headers[c];
      if (!key) continue;
      let val = rowArr[c];
      if (val instanceof Date) {
        if (key === 'waktu') {
          val = Utilities.formatDate(val, CONFIG.TIMEZONE, 'HH:mm:ss');
        } else {
          val = Utilities.formatDate(val, CONFIG.TIMEZONE, 'yyyy-MM-dd');
        }
      } else if (val === null || val === undefined) {
        val = '';
      } else {
        val = sanitizeString_(String(val));
      }
      if (val !== '') hasValue = true;
      obj[key] = val;
    }
    if (hasValue) rows.push(obj);
  }
  return rows;
}

function writeSheetObjects_(ss, sheetName, rows) {
  const headers = SHEET_SCHEMAS[sheetName];
  const sheet = ensureSheet(ss, sheetName, headers);
  const currentLastCol = Math.max(sheet.getLastColumn(), headers.length);
  const sheetHeaders = sheet.getRange(1, 1, 1, currentLastCol).getValues()[0].map(function (h) {
    return String(h || '').trim();
  });

  // Bersihkan isi lama mulai baris 2
  const existingRows = sheet.getLastRow();
  if (existingRows > 1) {
    sheet.getRange(2, 1, existingRows - 1, currentLastCol).clearContent();
  }

  if (!rows || rows.length === 0) return;

  const matrix = rows.map(function (item) {
    return sheetHeaders.map(function (colName) {
      if (!colName) return '';
      const raw = item[colName] !== undefined && item[colName] !== null ? item[colName] : '';
      if (TEXT_FORMAT_COLUMNS[colName]) {
        return raw === '' ? '' : String(raw);
      }
      return raw;
    });
  });

  // Set format teks sebelum menulis kolom teks sensitif
  for (let c = 0; c < sheetHeaders.length; c++) {
    if (TEXT_FORMAT_COLUMNS[sheetHeaders[c]]) {
      sheet.getRange(2, c + 1, matrix.length, 1).setNumberFormat('@');
    }
  }

  sheet.getRange(2, 1, matrix.length, sheetHeaders.length).setValues(matrix);
}

// ============================================================================
// CACHE SERVICE CHUNKED (AMAN BATAS 100KB)
// ============================================================================

function getCacheChunked_(baseKey) {
  try {
    const cache = CacheService.getScriptCache();
    const metaRaw = cache.get(baseKey + '_META');
    if (!metaRaw) return null;
    const meta = JSON.parse(metaRaw);
    const parts = [];
    for (let i = 0; i < meta.chunks; i++) {
      const part = cache.get(baseKey + '_' + i);
      if (part === null) return null;
      parts.push(part);
    }
    return JSON.parse(parts.join(''));
  } catch (err) {
    return null;
  }
}

function setCacheChunked_(baseKey, data, ttlSeconds) {
  try {
    const cache = CacheService.getScriptCache();
    const json = JSON.stringify(data);
    const chunkSize = 80000;
    const totalChunks = Math.ceil(json.length / chunkSize);
    if (totalChunks > 20) return;

    const payload = {};
    payload[baseKey + '_META'] = JSON.stringify({ chunks: totalChunks });
    for (let i = 0; i < totalChunks; i++) {
      payload[baseKey + '_' + i] = json.slice(i * chunkSize, (i + 1) * chunkSize);
    }
    cache.putAll(payload, ttlSeconds || CONFIG.CACHE_TTL_SECONDS);
  } catch (err) {
    // Abaikan kegagalan cache agar tidak menghambat respons
  }
}

function invalidateBootstrapCache_() {
  try {
    const cache = CacheService.getScriptCache();
    const keys = [CONFIG.CACHE_KEY_PREFIX + '_META'];
    for (let i = 0; i < 20; i++) {
      keys.push(CONFIG.CACHE_KEY_PREFIX + '_' + i);
    }
    cache.removeAll(keys);
  } catch (err) {
    // Abaikan
  }
}

// ============================================================================
// BOOTSTRAP DATA & AUTO-SEED DEMO (10 SISWA)
// ============================================================================

function handleGetBootstrapData_(params) {
  const forceRefresh = params && (params.forceRefresh === true || params.forceRefresh === 'true');
  if (!forceRefresh) {
    const cached = getCacheChunked_(CONFIG.CACHE_KEY_PREFIX);
    if (cached && cached.siswa && cached.siswa.length > 0) {
      cached.fromCache = true;
      return cached;
    }
  }

  const ss = getSpreadsheet_();
  ensureAllSchemas_(ss);

  let siswaRows = readSheetObjects_(ss, 'Siswa');
  if (siswaRows.length === 0) {
    const lock = LockService.getScriptLock();
    if (lock.tryLock(15000)) {
      try {
        siswaRows = readSheetObjects_(ss, 'Siswa');
        if (siswaRows.length === 0) {
          seedDemoInternal_(ss, false);
        }
      } finally {
        lock.releaseLock();
      }
    }
  }

  const data = readAllDataFromSpreadsheet_(ss);
  data.fromCache = false;
  setCacheChunked_(CONFIG.CACHE_KEY_PREFIX, data, CONFIG.CACHE_TTL_SECONDS);
  return data;
}

function readAllDataFromSpreadsheet_(ss) {
  const settingsArr = readSheetObjects_(ss, 'Pengaturan');
  const rawSettings = settingsArr[0] || {};
  const pengaturan = normalizeSettings_(rawSettings);

  const siswa = readSheetObjects_(ss, 'Siswa').map(function (s) {
    return {
      id_siswa: s.id_siswa,
      nis: String(s.nis || ''),
      nama_lengkap: s.nama_lengkap || '',
      jenis_kelamin: s.jenis_kelamin || 'L',
      nama_ortu: s.nama_ortu || '',
      no_wa_ortu: String(s.no_wa_ortu || ''),
      qr_token: s.qr_token || ('QR-' + (s.id_siswa || s.nis)),
      status: s.status || 'Aktif'
    };
  });

  const presensi = readSheetObjects_(ss, 'Presensi').map(function (p) {
    return {
      id_presensi: p.id_presensi,
      tanggal: normalizeDateStr_(p.tanggal),
      waktu: normalizeTimeStr_(p.waktu),
      sesi: p.sesi || 'Harian',
      id_siswa: p.id_siswa,
      nama_siswa: p.nama_siswa,
      status: p.status || 'Hadir',
      metode: p.metode || 'Manual',
      catatan: p.catatan || ''
    };
  });

  const nilai = readSheetObjects_(ss, 'Nilai_Leger').map(function (n) {
    const t = parseNumSafe_(n.n_tugas, 0);
    const uts = parseNumSafe_(n.n_uts, 0);
    const uas = parseNumSafe_(n.n_uas, 0);
    const hdr = parseNumSafe_(n.n_kehadiran, 100);
    let parsedMapel = {};
    if (n.mapel_json) {
      try {
        parsedMapel = JSON.parse(String(n.mapel_json)) || {};
      } catch (e) {}
    }
    const akhir = n.n_akhir !== '' && n.n_akhir !== undefined
      ? parseNumSafe_(n.n_akhir, calcNilaiAkhir_(t, uts, uas, hdr, pengaturan))
      : calcNilaiAkhir_(t, uts, uas, hdr, pengaturan);
    return {
      id_nilai: n.id_nilai,
      id_siswa: n.id_siswa,
      nama_siswa: n.nama_siswa,
      periode: n.periode || (pengaturan.semester + ' ' + pengaturan.tahun_ajaran),
      n_tugas: t,
      n_uts: uts,
      n_uas: uas,
      n_kehadiran: hdr,
      n_akhir: akhir,
      predikat: calcPredikat_(akhir, pengaturan.kkm),
      mapel_scores: parsedMapel.mapel_scores || {},
      mapel_detail: parsedMapel.mapel_detail || {},
      catatan_raport: n.catatan_raport || ''
    };
  });

  const jurnal = readSheetObjects_(ss, 'Jurnal_Siswa').map(function (j) {
    return {
      id_jurnal: j.id_jurnal,
      tanggal: normalizeDateStr_(j.tanggal),
      id_siswa: j.id_siswa,
      nama_siswa: j.nama_siswa,
      kategori: j.kategori || 'Sikap Baik',
      judul: j.judul || '',
      catatan: j.catatan || '',
      tindak_lanjut: j.tindak_lanjut || '',
      status_tindak_lanjut: j.status_tindak_lanjut || 'Menunggu'
    };
  });

  const tabungan = readSheetObjects_(ss, 'Tabungan_Siswa').map(function (t) {
    return {
      id_tabungan: t.id_tabungan,
      tanggal: normalizeDateStr_(t.tanggal),
      id_siswa: t.id_siswa || '',
      nama_siswa: t.nama_siswa || '',
      jenis: t.jenis === 'Tarik' ? 'Tarik' : 'Setor',
      nominal: parseNumSafe_(t.nominal, 0),
      keterangan: t.keterangan || ''
    };
  });

  const kas = readSheetObjects_(ss, 'Kas_Kelas').map(function (k) {
    return {
      id_kas: k.id_kas,
      tanggal: normalizeDateStr_(k.tanggal),
      jenis: k.jenis || 'Masuk',
      id_siswa: k.id_siswa || '',
      nama_siswa: k.nama_siswa || '',
      keterangan: k.keterangan || '',
      nominal: parseNumSafe_(k.nominal, 0),
      status: k.status || 'Lunas'
    };
  });

  const checklist_item = readSheetObjects_(ss, 'Checklist_Item').map(function (item) {
    return {
      id_item: item.id_item,
      judul: item.judul || '',
      kategori: item.kategori || 'Berkas',
      tenggat: normalizeDateStr_(item.tenggat),
      keterangan: item.keterangan || '',
      tanggal_dibuat: normalizeDateStr_(item.tanggal_dibuat),
      status: item.status || 'Aktif'
    };
  });

  const checklist_status = readSheetObjects_(ss, 'Checklist_Status').map(function (st) {
    return {
      id_status: st.id_status,
      id_item: st.id_item,
      id_siswa: st.id_siswa,
      nama_siswa: st.nama_siswa,
      sudah_kumpul: String(st.sudah_kumpul).toLowerCase() === 'true' || st.sudah_kumpul === 'Ya' || st.sudah_kumpul === '1',
      tanggal_kumpul: normalizeDateStr_(st.tanggal_kumpul),
      catatan: st.catatan || ''
    };
  });

  return {
    pengaturan: pengaturan,
    siswa: siswa,
    presensi: presensi,
    nilai: nilai,
    jurnal: jurnal,
    tabungan: tabungan,
    kas: kas,
    checklist_item: checklist_item,
    checklist_status: checklist_status,
    serverTime: Utilities.formatDate(new Date(), CONFIG.TIMEZONE, 'yyyy-MM-dd HH:mm:ss')
  };
}

function handleSeedDemoData_(forceReset) {
  const ss = getSpreadsheet_();
  ensureAllSchemas_(ss);
  const existingSiswa = readSheetObjects_(ss, 'Siswa');
  if (existingSiswa.length > 0 && !forceReset) {
    return readAllDataFromSpreadsheet_(ss);
  }
  seedDemoInternal_(ss, forceReset);
  return readAllDataFromSpreadsheet_(ss);
}

function seedDemoInternal_(ss, forceReset) {
  const existingSettings = readSheetObjects_(ss, 'Pengaturan');
  const pengaturan = (existingSettings.length > 0 && !forceReset)
    ? normalizeSettings_(existingSettings[0])
    : {
        nama_sekolah: 'SMP Negeri 1 Harapan (Data Demo)',
        nama_wali_kelas: 'Ibu Ratna Sari, S.Pd.',
        nama_kelas: 'VIII-A',
        semester: 'Ganjil',
        tahun_ajaran: '2026/2027',
        kkm: 75,
        bobot_tugas: 30,
        bobot_uts: 25,
        bobot_uas: 35,
        bobot_kehadiran: 10,
        nominal_kas_default: 15000
      };

  const siswaDemo = [
    { id_siswa: 'SIS-001', nis: '2601', nama_lengkap: 'Ahmad Fauzi Ramadhan', jenis_kelamin: 'L', nama_ortu: 'Bapak Hendra Wijaya', no_wa_ortu: '6281234567001', qr_token: 'QR-VIIIA-2601', status: 'Aktif' },
    { id_siswa: 'SIS-002', nis: '2602', nama_lengkap: 'Aisyah Putri Maharani', jenis_kelamin: 'P', nama_ortu: 'Ibu Siti Aminah', no_wa_ortu: '6281234567002', qr_token: 'QR-VIIIA-2602', status: 'Aktif' },
    { id_siswa: 'SIS-003', nis: '2603', nama_lengkap: 'Bagas Pratama Putra', jenis_kelamin: 'L', nama_ortu: 'Bapak Agus Santoso', no_wa_ortu: '6281234567003', qr_token: 'QR-VIIIA-2603', status: 'Aktif' },
    { id_siswa: 'SIS-004', nis: '2604', nama_lengkap: 'Citra Lestari Dewi', jenis_kelamin: 'P', nama_ortu: 'Ibu Dewi Kartika', no_wa_ortu: '6281234567004', qr_token: 'QR-VIIIA-2604', status: 'Aktif' },
    { id_siswa: 'SIS-005', nis: '2605', nama_lengkap: 'Dimas Saputra Nugroho', jenis_kelamin: 'L', nama_ortu: 'Bapak Rudi Hartono', no_wa_ortu: '6281234567005', qr_token: 'QR-VIIIA-2605', status: 'Aktif' },
    { id_siswa: 'SIS-006', nis: '2606', nama_lengkap: 'Fathiya Zahra Nabila', jenis_kelamin: 'P', nama_ortu: 'Ibu Nurul Hidayah', no_wa_ortu: '6281234567006', qr_token: 'QR-VIIIA-2606', status: 'Aktif' },
    { id_siswa: 'SIS-007', nis: '2607', nama_lengkap: 'Gilang Surya Mahendra', jenis_kelamin: 'L', nama_ortu: 'Bapak Bambang Susilo', no_wa_ortu: '6281234567007', qr_token: 'QR-VIIIA-2607', status: 'Aktif' },
    { id_siswa: 'SIS-008', nis: '2608', nama_lengkap: 'Hana Permata Sari', jenis_kelamin: 'P', nama_ortu: 'Ibu Ratna Kusuma', no_wa_ortu: '6281234567008', qr_token: 'QR-VIIIA-2608', status: 'Aktif' },
    { id_siswa: 'SIS-009', nis: '2609', nama_lengkap: 'Ilham Maulana Hakim', jenis_kelamin: 'L', nama_ortu: 'Bapak Yusuf Hakim', no_wa_ortu: '6281234567009', qr_token: 'QR-VIIIA-2609', status: 'Aktif' },
    { id_siswa: 'SIS-010', nis: '2610', nama_lengkap: 'Nadia Khairunnisa', jenis_kelamin: 'P', nama_ortu: 'Ibu Wulan Dari', no_wa_ortu: '6281234567010', qr_token: 'QR-VIIIA-2610', status: 'Aktif' }
  ];

  // Tanggal sekolah dinamis relatif hari ini WIB
  const today = new Date();
  const todayIso = Utilities.formatDate(today, CONFIG.TIMEZONE, 'yyyy-MM-dd');
  const recentSchoolDates = [];
  let cursor = new Date(today.getTime());
  while (recentSchoolDates.length < 10) {
    cursor = new Date(cursor.getTime() - 24 * 3600 * 1000);
    const day = Number(Utilities.formatDate(cursor, CONFIG.TIMEZONE, 'u')); // 1=Mon .. 7=Sun
    if (day <= 5) {
      recentSchoolDates.unshift(Utilities.formatDate(cursor, CONFIG.TIMEZONE, 'yyyy-MM-dd'));
    }
  }

  const presensiDemo = [];
  let pCounter = 1;
  for (let dIdx = 0; dIdx < recentSchoolDates.length; dIdx++) {
    const tgl = recentSchoolDates[dIdx];
    for (let sIdx = 0; sIdx < siswaDemo.length; sIdx++) {
      const s = siswaDemo[sIdx];
      let st = 'Hadir';
      let cat = '';
      if (s.id_siswa === 'SIS-005' && (dIdx === 2 || dIdx === 6)) {
        st = 'Alpa';
        cat = 'Belum ada konfirmasi dari orang tua';
      } else if (s.id_siswa === 'SIS-009' && dIdx === 4) {
        st = 'Sakit';
        cat = 'Demam ringan, surat dokter diterima';
      } else if (s.id_siswa === 'SIS-003' && dIdx === 7) {
        st = 'Izin';
        cat = 'Acara keluarga di luar kota';
      } else if (s.id_siswa === 'SIS-007' && dIdx === 8) {
        st = 'Izin';
        cat = 'Lomba pramuka tingkat kecamatan';
      }
      presensiDemo.push({
        id_presensi: 'PRS-' + String(pCounter++).padStart(4, '0'),
        tanggal: tgl,
        waktu: st === 'Hadir' ? ('07:' + String(10 + sIdx).padStart(2, '0') + ':00') : '07:35:00',
        id_siswa: s.id_siswa,
        nama_siswa: s.nama_lengkap,
        status: st,
        metode: st === 'Hadir' ? 'QR' : 'Manual',
        catatan: cat
      });
    }
  }

  // Presensi hari ini (7 Hadir, 1 Sakit, 1 Izin, 1 SIS-010 sengaja belum absen untuk antrean demo)
  const todayStatuses = [
    { id: 'SIS-001', status: 'Hadir', metode: 'QR', waktu: '07:08:12', catatan: '' },
    { id: 'SIS-002', status: 'Hadir', metode: 'QR', waktu: '07:09:44', catatan: '' },
    { id: 'SIS-003', status: 'Hadir', metode: 'QR', waktu: '07:11:05', catatan: '' },
    { id: 'SIS-004', status: 'Hadir', metode: 'QR', waktu: '07:12:30', catatan: '' },
    { id: 'SIS-005', status: 'Sakit', metode: 'Manual', waktu: '07:25:00', catatan: 'Flu dan demam sejak kemarin malam' },
    { id: 'SIS-006', status: 'Hadir', metode: 'QR', waktu: '07:14:18', catatan: '' },
    { id: 'SIS-007', status: 'Hadir', metode: 'QR', waktu: '07:15:52', catatan: '' },
    { id: 'SIS-008', status: 'Hadir', metode: 'Manual', waktu: '07:19:10', catatan: '' },
    { id: 'SIS-009', status: 'Izin', metode: 'Manual', waktu: '07:28:00', catatan: 'Mengikuti kontrol kesehatan rutin' }
  ];
  for (let tIdx = 0; tIdx < todayStatuses.length; tIdx++) {
    const item = todayStatuses[tIdx];
    const siswaObj = siswaDemo.filter(function (s) { return s.id_siswa === item.id; })[0];
    if (!siswaObj) continue;
    presensiDemo.push({
      id_presensi: 'PRS-' + String(pCounter++).padStart(4, '0'),
      tanggal: todayIso,
      waktu: item.waktu,
      id_siswa: siswaObj.id_siswa,
      nama_siswa: siswaObj.nama_lengkap,
      status: item.status,
      metode: item.metode,
      catatan: item.catatan
    });
  }

  const nilaiSeeds = [
    { id: 'SIS-001', t: 88, uts: 84, uas: 86, hdr: 100, cat: 'Ahmad menunjukkan ketekunan belajar yang baik dan aktif membantu diskusi kelas.' },
    { id: 'SIS-002', t: 94, uts: 92, uas: 95, hdr: 100, cat: 'Aisyah konsisten mempertahankan capaian akademik sangat baik serta menjadi teladan kedisiplinan.' },
    { id: 'SIS-003', t: 78, uts: 75, uas: 77, hdr: 91, cat: '' },
    { id: 'SIS-004', t: 85, uts: 82, uas: 84, hdr: 100, cat: '' },
    { id: 'SIS-005', t: 68, uts: 64, uas: 66, hdr: 73, cat: 'Dimas perlu pendampingan rutin untuk menuntaskan tugas harian dan menjaga kehadiran tepat waktu.' },
    { id: 'SIS-006', t: 91, uts: 89, uas: 90, hdr: 100, cat: '' },
    { id: 'SIS-007', t: 80, uts: 76, uas: 79, hdr: 91, cat: '' },
    { id: 'SIS-008', t: 86, uts: 85, uas: 88, hdr: 100, cat: '' },
    { id: 'SIS-009', t: 70, uts: 68, uas: 69, hdr: 82, cat: '' },
    { id: 'SIS-010', t: 89, uts: 87, uas: 90, hdr: 100, cat: '' }
  ];

  const periodeLabel = pengaturan.semester + ' ' + pengaturan.tahun_ajaran;
  const nilaiDemo = nilaiSeeds.map(function (ns, idx) {
    const sObj = siswaDemo[idx];
    const akhir = calcNilaiAkhir_(ns.t, ns.uts, ns.uas, ns.hdr, pengaturan);
    return {
      id_nilai: 'NIL-' + String(idx + 1).padStart(3, '0'),
      id_siswa: sObj.id_siswa,
      nama_siswa: sObj.nama_lengkap,
      periode: periodeLabel,
      n_tugas: ns.t,
      n_uts: ns.uts,
      n_uas: ns.uas,
      n_kehadiran: ns.hdr,
      n_akhir: akhir,
      predikat: calcPredikat_(akhir, pengaturan.kkm),
      catatan_raport: ns.cat
    };
  });

  const dMinus1 = recentSchoolDates[recentSchoolDates.length - 1] || todayIso;
  const dMinus2 = recentSchoolDates[recentSchoolDates.length - 2] || todayIso;
  const dMinus4 = recentSchoolDates[recentSchoolDates.length - 4] || todayIso;
  const dMinus5 = recentSchoolDates[recentSchoolDates.length - 5] || todayIso;
  const dMinus7 = recentSchoolDates[recentSchoolDates.length - 7] || todayIso;

  const jurnalDemo = [
    { id_jurnal: 'JRN-001', tanggal: dMinus1, id_siswa: 'SIS-002', nama_siswa: 'Aisyah Putri Maharani', kategori: 'Prestasi', judul: 'Juara 2 Olimpiade IPA Tingkat Sekolah', catatan: 'Meraih peringkat dua seleksi olimpiade sains sekolah dan lolos ke tahap kota.', tindak_lanjut: 'Berikan apresiasi di apel pagi kelas.' },
    { id_jurnal: 'JRN-002', tanggal: dMinus2, id_siswa: 'SIS-005', nama_siswa: 'Dimas Saputra Nugroho', kategori: 'Keterlambatan', judul: 'Terlambat masuk jam pertama 15 menit', catatan: 'Tiba pukul 07.15 WIB karena ban sepeda bocor di perjalanan.', tindak_lanjut: 'Ingatkan menyiapkan perlengkapan malam sebelumnya dan kabari orang tua.' },
    { id_jurnal: 'JRN-003', tanggal: dMinus4, id_siswa: 'SIS-001', nama_siswa: 'Ahmad Fauzi Ramadhan', kategori: 'Sikap Baik', judul: 'Membantu piket dan merapikan proyektor', catatan: 'Berinisiatif membantu teman yang sedang sakit merapikan jadwal piket kelas.', tindak_lanjut: 'Catat sebagai poin keteladanan semester ini.' },
    { id_jurnal: 'JRN-004', tanggal: dMinus5, id_siswa: 'SIS-009', nama_siswa: 'Ilham Maulana Hakim', kategori: 'Konseling/Pembinaan', judul: 'Pendampingan tugas Matematika yang tertinggal', catatan: 'Ilham kesulitan memahami materi aljabar sehingga dua tugas belum dikumpulkan.', tindak_lanjut: 'Jadwalkan klinik belajar sepulang sekolah hari Kamis dan koordinasi dengan orang tua.' },
    { id_jurnal: 'JRN-005', tanggal: dMinus7, id_siswa: 'SIS-006', nama_siswa: 'Fathiya Zahra Nabila', kategori: 'Prestasi', judul: 'Pembaca puisi terbaik bulan bahasa', catatan: 'Menjadi perwakilan kelas VIII-A pada peringatan bulan bahasa.', tindak_lanjut: 'Apresiasi di grup kelas orang tua.' },
    { id_jurnal: 'JRN-006', tanggal: todayIso, id_siswa: 'SIS-005', nama_siswa: 'Dimas Saputra Nugroho', kategori: 'Konseling/Pembinaan', judul: 'Pemantauan nilai di bawah KKM', catatan: 'Nilai sementara masih 66, perlu dukungan jadwal belajar teratur di rumah.', tindak_lanjut: 'Kirim ringkasan materi remedial ke orang tua via WhatsApp.' }
  ];

  const kasDemo = [];
  for (let i = 0; i < siswaDemo.length; i++) {
    const s = siswaDemo[i];
    const isLunas = (i !== 2 && i !== 4 && i !== 8); // 7 Lunas, 3 Belum
    kasDemo.push({
      id_kas: 'KAS-' + String(i + 1).padStart(3, '0'),
      tanggal: recentSchoolDates[1] || todayIso,
      jenis: 'Masuk',
      id_siswa: s.id_siswa,
      nama_siswa: s.nama_lengkap,
      keterangan: 'Iuran Kas Kelas Bulanan',
      nominal: pengaturan.nominal_kas_default,
      status: isLunas ? 'Lunas' : 'Belum'
    });
  }
  kasDemo.push(
    { id_kas: 'KAS-011', tanggal: dMinus5, jenis: 'Keluar', id_siswa: '', nama_siswa: '', keterangan: 'Pembelian spidol papan tulis & penghapus', nominal: 24000, status: 'Lunas' },
    { id_kas: 'KAS-012', tanggal: dMinus2, jenis: 'Keluar', id_siswa: '', nama_siswa: '', keterangan: 'Fotokopi lembar kegiatan kelas VIII-A', nominal: 18000, status: 'Lunas' }
  );

  const checklistItemsDemo = [
    { id_item: 'CHK-001', judul: 'Fotokopi Kartu Keluarga (KK)', kategori: 'Berkas Administrasi', tenggat: todayIso, keterangan: 'Untuk verifikasi data Dapodik semester ini', tanggal_dibuat: dMinus7, status: 'Aktif' },
    { id_item: 'CHK-002', judul: 'Tugas Proyek IPA Bab 3', kategori: 'Tugas Akademik', tenggat: dMinus1, keterangan: 'Laporan pengamatan ekosistem dalam map biru', tanggal_dibuat: dMinus5, status: 'Aktif' }
  ];

  const checklistStatusDemo = [];
  let csCounter = 1;
  for (let i = 0; i < siswaDemo.length; i++) {
    const s = siswaDemo[i];
    const kumpulKK = (i !== 4 && i !== 8 && i !== 9);
    const kumpulIPA = (i !== 2 && i !== 4 && i !== 6 && i !== 8);
    checklistStatusDemo.push({
      id_status: 'CKS-' + String(csCounter++).padStart(4, '0'),
      id_item: 'CHK-001',
      id_siswa: s.id_siswa,
      nama_siswa: s.nama_lengkap,
      sudah_kumpul: kumpulKK ? 'true' : 'false',
      tanggal_kumpul: kumpulKK ? dMinus4 : '',
      catatan: ''
    });
    checklistStatusDemo.push({
      id_status: 'CKS-' + String(csCounter++).padStart(4, '0'),
      id_item: 'CHK-002',
      id_siswa: s.id_siswa,
      nama_siswa: s.nama_lengkap,
      sudah_kumpul: kumpulIPA ? 'true' : 'false',
      tanggal_kumpul: kumpulIPA ? dMinus2 : '',
      catatan: ''
    });
  }

  writeSheetObjects_(ss, 'Pengaturan', [pengaturan]);
  writeSheetObjects_(ss, 'Siswa', siswaDemo);
  writeSheetObjects_(ss, 'Presensi', presensiDemo);
  writeSheetObjects_(ss, 'Nilai_Leger', nilaiDemo);
  writeSheetObjects_(ss, 'Jurnal_Siswa', jurnalDemo);
  writeSheetObjects_(ss, 'Kas_Kelas', kasDemo);
  writeSheetObjects_(ss, 'Checklist_Item', checklistItemsDemo);
  writeSheetObjects_(ss, 'Checklist_Status', checklistStatusDemo);
}

// ============================================================================
// HANDLER CRUD MODUL 1 - 5 & PENGATURAN
// ============================================================================

function handleSaveSettings_(payload) {
  const ss = getSpreadsheet_();
  const normalized = normalizeSettings_(payload);
  writeSheetObjects_(ss, 'Pengaturan', [normalized]);

  // Hitung ulang nilai akhir & predikat sesuai bobot dan KKM baru
  const nilaiRows = readSheetObjects_(ss, 'Nilai_Leger').map(function (n) {
    const t = parseNumSafe_(n.n_tugas, 0);
    const uts = parseNumSafe_(n.n_uts, 0);
    const uas = parseNumSafe_(n.n_uas, 0);
    const hdr = parseNumSafe_(n.n_kehadiran, 100);
    const akhir = calcNilaiAkhir_(t, uts, uas, hdr, normalized);
    return {
      id_nilai: n.id_nilai,
      id_siswa: n.id_siswa,
      nama_siswa: n.nama_siswa,
      periode: normalized.semester + ' ' + normalized.tahun_ajaran,
      n_tugas: t,
      n_uts: uts,
      n_uas: uas,
      n_kehadiran: hdr,
      n_akhir: akhir,
      predikat: calcPredikat_(akhir, normalized.kkm),
      catatan_raport: n.catatan_raport || ''
    };
  });
  if (nilaiRows.length > 0) {
    writeSheetObjects_(ss, 'Nilai_Leger', nilaiRows);
  }
  return normalized;
}

function handleSaveSiswa_(payload) {
  const ss = getSpreadsheet_();
  const rows = readSheetObjects_(ss, 'Siswa');
  const idSiswa = String(payload.id_siswa || '').trim() || generateId_('SIS');
  const nis = String(payload.nis || '').trim();
  const nama = sanitizeString_(String(payload.nama_lengkap || '').trim());
  if (!nama) throw new Error('Nama lengkap siswa wajib diisi.');

  const settings = normalizeSettings_(readSheetObjects_(ss, 'Pengaturan')[0] || {});
  const prefixKelas = String(settings.nama_kelas || 'KLS').replace(/[^A-Za-z0-9]/g, '').toUpperCase() || 'KLS';
  const qrToken = String(payload.qr_token || '').trim() || ('QR-' + prefixKelas + '-' + (nis || idSiswa));

  const record = {
    id_siswa: idSiswa,
    nis: nis,
    nama_lengkap: nama,
    jenis_kelamin: payload.jenis_kelamin === 'P' ? 'P' : 'L',
    nama_ortu: sanitizeString_(String(payload.nama_ortu || '').trim()),
    no_wa_ortu: normalizeWa_(payload.no_wa_ortu || ''),
    qr_token: qrToken,
    status: payload.status === 'Nonaktif' ? 'Nonaktif' : 'Aktif'
  };

  let found = false;
  for (let i = 0; i < rows.length; i++) {
    if (rows[i].id_siswa === idSiswa) {
      rows[i] = record;
      found = true;
      break;
    }
  }
  if (!found) {
    rows.push(record);
    // Buat baris nilai leger awal & baris iuran kas bulanan agar siap dipakai
    const nilaiRows = readSheetObjects_(ss, 'Nilai_Leger');
    const hasNilai = nilaiRows.some(function (n) { return n.id_siswa === idSiswa; });
    if (!hasNilai) {
      nilaiRows.push({
        id_nilai: generateId_('NIL'),
        id_siswa: idSiswa,
        nama_siswa: nama,
        periode: settings.semester + ' ' + settings.tahun_ajaran,
        n_tugas: 0,
        n_uts: 0,
        n_uas: 0,
        n_kehadiran: 100,
        n_akhir: calcNilaiAkhir_(0, 0, 0, 100, settings),
        predikat: calcPredikat_(calcNilaiAkhir_(0, 0, 0, 100, settings), settings.kkm),
        catatan_raport: ''
      });
      writeSheetObjects_(ss, 'Nilai_Leger', nilaiRows);
    }
  }

  writeSheetObjects_(ss, 'Siswa', rows);
  return record;
}

function handleDeleteSiswa_(payload) {
  const ss = getSpreadsheet_();
  const idSiswa = String(payload.id_siswa || '').trim();
  if (!idSiswa) throw new Error('id_siswa wajib diisi.');

  const siswa = readSheetObjects_(ss, 'Siswa').filter(function (s) { return s.id_siswa !== idSiswa; });
  writeSheetObjects_(ss, 'Siswa', siswa);

  writeSheetObjects_(ss, 'Nilai_Leger', readSheetObjects_(ss, 'Nilai_Leger').filter(function (n) { return n.id_siswa !== idSiswa; }));
  writeSheetObjects_(ss, 'Checklist_Status', readSheetObjects_(ss, 'Checklist_Status').filter(function (c) { return c.id_siswa !== idSiswa; }));
  return { deletedId: idSiswa };
}

function handleRecordPresensi_(payload) {
  const ss = getSpreadsheet_();
  const siswaRows = readSheetObjects_(ss, 'Siswa');
  const presensiRows = readSheetObjects_(ss, 'Presensi');

  const tanggal = normalizeDateStr_(payload.tanggal) || Utilities.formatDate(new Date(), CONFIG.TIMEZONE, 'yyyy-MM-dd');
  const waktu = normalizeTimeStr_(payload.waktu) || Utilities.formatDate(new Date(), CONFIG.TIMEZONE, 'HH:mm:ss');
  const status = payload.status || 'Hadir';
  const metode = payload.metode || 'QR';
  const catatan = sanitizeString_(String(payload.catatan || '').trim());

  let targetSiswa = null;
  if (payload.qr_token) {
    const token = String(payload.qr_token).trim();
    targetSiswa = siswaRows.filter(function (s) {
      return s.qr_token === token || s.id_siswa === token || s.nis === token;
    })[0];
  } else if (payload.id_siswa) {
    targetSiswa = siswaRows.filter(function (s) { return s.id_siswa === payload.id_siswa; })[0];
  }

  if (!targetSiswa) {
    throw new Error('Siswa atau token QR tidak ditemukan di data kelas.');
  }

  let existingIdx = -1;
  const sesi = sanitizeString_(String(payload.sesi || 'Harian').trim()) || 'Harian';
  for (let i = 0; i < presensiRows.length; i++) {
    const rowSesi = presensiRows[i].sesi || 'Harian';
    if (presensiRows[i].tanggal === tanggal && presensiRows[i].id_siswa === targetSiswa.id_siswa && rowSesi === sesi) {
      existingIdx = i;
      break;
    }
  }

  const record = {
    id_presensi: existingIdx !== -1 ? presensiRows[existingIdx].id_presensi : generateId_('PRS'),
    tanggal: tanggal,
    waktu: waktu,
    sesi: sesi,
    id_siswa: targetSiswa.id_siswa,
    nama_siswa: targetSiswa.nama_lengkap,
    status: status,
    metode: metode,
    catatan: catatan
  };

  const duplicate = existingIdx !== -1 && presensiRows[existingIdx].status === status && metode === 'QR';
  if (existingIdx !== -1) {
    presensiRows[existingIdx] = record;
  } else {
    presensiRows.push(record);
  }

  writeSheetObjects_(ss, 'Presensi', presensiRows);
  return { record: record, siswa: targetSiswa, duplicate: duplicate };
}

function handleBatchPresensi_(payload) {
  const ss = getSpreadsheet_();
  const presensiRows = readSheetObjects_(ss, 'Presensi');
  const tanggal = normalizeDateStr_(payload.tanggal) || Utilities.formatDate(new Date(), CONFIG.TIMEZONE, 'yyyy-MM-dd');
  const waktu = normalizeTimeStr_(payload.waktu) || Utilities.formatDate(new Date(), CONFIG.TIMEZONE, 'HH:mm:ss');
  const entries = Array.isArray(payload.entries) ? payload.entries : [];

  if (entries.length === 0) throw new Error('Daftar presensi kosong.');

  const batchSesi = sanitizeString_(String(payload.sesi || 'Harian').trim()) || 'Harian';
  for (let eIdx = 0; eIdx < entries.length; eIdx++) {
    const item = entries[eIdx];
    if (!item.id_siswa) continue;
    const itemSesi = sanitizeString_(String(item.sesi || batchSesi).trim()) || 'Harian';
    let foundIdx = -1;
    for (let i = 0; i < presensiRows.length; i++) {
      const rowSesi = presensiRows[i].sesi || 'Harian';
      if (presensiRows[i].tanggal === tanggal && presensiRows[i].id_siswa === item.id_siswa && rowSesi === itemSesi) {
        foundIdx = i;
        break;
      }
    }
    const rec = {
      id_presensi: foundIdx !== -1 ? presensiRows[foundIdx].id_presensi : generateId_('PRS'),
      tanggal: tanggal,
      waktu: item.waktu || waktu,
      sesi: itemSesi,
      id_siswa: item.id_siswa,
      nama_siswa: sanitizeString_(item.nama_siswa || ''),
      status: item.status || 'Hadir',
      metode: item.metode || 'Manual',
      catatan: sanitizeString_(String(item.catatan || '').trim())
    };
    if (foundIdx !== -1) {
      presensiRows[foundIdx] = rec;
    } else {
      presensiRows.push(rec);
    }
  }

  writeSheetObjects_(ss, 'Presensi', presensiRows);
  return { tanggal: tanggal, count: entries.length };
}

function handleSaveNilai_(payload) {
  const ss = getSpreadsheet_();
  const settings = normalizeSettings_(readSheetObjects_(ss, 'Pengaturan')[0] || {});
  const rows = readSheetObjects_(ss, 'Nilai_Leger');

  const idSiswa = String(payload.id_siswa || '').trim();
  if (!idSiswa) throw new Error('id_siswa wajib diisi.');

  const t = clampScore_(payload.n_tugas);
  const uts = clampScore_(payload.n_uts);
  const uas = clampScore_(payload.n_uas);
  const hdr = clampScore_(payload.n_kehadiran !== undefined ? payload.n_kehadiran : 100);
  const akhir = calcNilaiAkhir_(t, uts, uas, hdr, settings);

  let foundIdx = -1;
  for (let i = 0; i < rows.length; i++) {
    if (rows[i].id_siswa === idSiswa) {
      foundIdx = i;
      break;
    }
  }

  const record = {
    id_nilai: foundIdx !== -1 ? rows[foundIdx].id_nilai : (payload.id_nilai || generateId_('NIL')),
    id_siswa: idSiswa,
    nama_siswa: sanitizeString_(payload.nama_siswa || (foundIdx !== -1 ? rows[foundIdx].nama_siswa : '')),
    periode: payload.periode || (settings.semester + ' ' + settings.tahun_ajaran),
    n_tugas: t,
    n_uts: uts,
    n_uas: uas,
    n_kehadiran: hdr,
    n_akhir: akhir,
    predikat: calcPredikat_(akhir, settings.kkm),
    catatan_raport: sanitizeString_(payload.catatan_raport !== undefined ? payload.catatan_raport : (foundIdx !== -1 ? rows[foundIdx].catatan_raport : ''))
  };

  if (foundIdx !== -1) {
    rows[foundIdx] = record;
  } else {
    rows.push(record);
  }

  writeSheetObjects_(ss, 'Nilai_Leger', rows);
  return record;
}

function handleBatchSaveNilai_(payload) {
  const ss = getSpreadsheet_();
  const settings = normalizeSettings_(readSheetObjects_(ss, 'Pengaturan')[0] || {});
  const rows = readSheetObjects_(ss, 'Nilai_Leger');
  const items = Array.isArray(payload.items) ? payload.items : [];

  for (let k = 0; k < items.length; k++) {
    const p = items[k];
    if (!p.id_siswa) continue;
    let foundIdx = -1;
    for (let i = 0; i < rows.length; i++) {
      if (rows[i].id_siswa === p.id_siswa) {
        foundIdx = i;
        break;
      }
    }
    const existing = foundIdx !== -1 ? rows[foundIdx] : {};
    const t = clampScore_(p.n_tugas !== undefined ? p.n_tugas : existing.n_tugas);
    const uts = clampScore_(p.n_uts !== undefined ? p.n_uts : existing.n_uts);
    const uas = clampScore_(p.n_uas !== undefined ? p.n_uas : existing.n_uas);
    const hdr = clampScore_(p.n_kehadiran !== undefined ? p.n_kehadiran : (existing.n_kehadiran !== undefined ? existing.n_kehadiran : 100));
    const akhir = calcNilaiAkhir_(t, uts, uas, hdr, settings);

    const record = {
      id_nilai: existing.id_nilai || generateId_('NIL'),
      id_siswa: p.id_siswa,
      nama_siswa: sanitizeString_(p.nama_siswa || existing.nama_siswa || ''),
      periode: settings.semester + ' ' + settings.tahun_ajaran,
      n_tugas: t,
      n_uts: uts,
      n_uas: uas,
      n_kehadiran: hdr,
      n_akhir: akhir,
      predikat: calcPredikat_(akhir, settings.kkm),
      catatan_raport: sanitizeString_(p.catatan_raport !== undefined ? p.catatan_raport : (existing.catatan_raport || ''))
    };

    if (foundIdx !== -1) {
      rows[foundIdx] = record;
    } else {
      rows.push(record);
    }
  }

  writeSheetObjects_(ss, 'Nilai_Leger', rows);
  return { updatedCount: items.length };
}

function handleSaveNilaiMultiMapel_(payload) {
  const ss = getSpreadsheet_();
  const settings = normalizeSettings_(readSheetObjects_(ss, 'Pengaturan')[0] || {});
  const rows = readSheetObjects_(ss, 'Nilai_Leger');
  const idSiswa = String(payload.id_siswa || '').trim();
  if (!idSiswa) throw new Error('id_siswa wajib diisi.');

  let foundIdx = -1;
  for (let i = 0; i < rows.length; i++) {
    if (rows[i].id_siswa === idSiswa) {
      foundIdx = i;
      break;
    }
  }
  const existing = foundIdx !== -1 ? rows[foundIdx] : {};
  let parsedMapel = { mapel_scores: {}, mapel_detail: {} };
  if (existing.mapel_json) {
    try {
      parsedMapel = Object.assign(parsedMapel, JSON.parse(String(existing.mapel_json)) || {});
    } catch (e) {}
  }

  if (payload.mapel_kode && (payload.formatif !== undefined || payload.sts !== undefined || payload.sas !== undefined)) {
    const kode = String(payload.mapel_kode).trim();
    const prev = (parsedMapel.mapel_detail && parsedMapel.mapel_detail[kode]) || { formatif: 80, sts: 80, sas: 80 };
    const f = clampScore_(payload.formatif !== undefined ? payload.formatif : prev.formatif);
    const sts = clampScore_(payload.sts !== undefined ? payload.sts : prev.sts);
    const sas = clampScore_(payload.sas !== undefined ? payload.sas : prev.sas);
    const hdr = parseNumSafe_(existing.n_kehadiran, 100);
    const akhirMapel = calcNilaiAkhir_(f, sts, sas, hdr, settings);
    parsedMapel.mapel_detail[kode] = { formatif: f, sts: sts, sas: sas, akhir: akhirMapel };
    parsedMapel.mapel_scores[kode] = akhirMapel;
  }

  if (payload.mapel_scores && typeof payload.mapel_scores === 'object') {
    const keys = Object.keys(payload.mapel_scores);
    for (let k = 0; k < keys.length; k++) {
      const kd = keys[k];
      parsedMapel.mapel_scores[kd] = clampScore_(payload.mapel_scores[kd]);
    }
  }

  const scoreVals = Object.keys(parsedMapel.mapel_scores || {}).map(function (kd) {
    return parseNumSafe_(parsedMapel.mapel_scores[kd], 0);
  });
  const avg = scoreVals.length > 0
    ? Math.round((scoreVals.reduce(function (a, b) { return a + b; }, 0) / scoreVals.length) * 10) / 10
    : parseNumSafe_(existing.n_akhir, 0);

  const record = {
    id_nilai: existing.id_nilai || generateId_('NIL'),
    id_siswa: idSiswa,
    nama_siswa: sanitizeString_(payload.nama_siswa || existing.nama_siswa || ''),
    periode: settings.semester + ' ' + settings.tahun_ajaran,
    n_tugas: parseNumSafe_(existing.n_tugas, avg),
    n_uts: parseNumSafe_(existing.n_uts, avg),
    n_uas: parseNumSafe_(existing.n_uas, avg),
    n_kehadiran: parseNumSafe_(existing.n_kehadiran, 100),
    n_akhir: avg,
    predikat: calcPredikat_(avg, settings.kkm),
    mapel_json: JSON.stringify(parsedMapel),
    catatan_raport: sanitizeString_(payload.catatan_raport !== undefined ? payload.catatan_raport : (existing.catatan_raport || ''))
  };

  if (foundIdx !== -1) rows[foundIdx] = record;
  else rows.push(record);
  writeSheetObjects_(ss, 'Nilai_Leger', rows);
  return record;
}

function handleBatchSaveNilaiMultiMapel_(payload) {
  const items = Array.isArray(payload.items) ? payload.items : [];
  const mapelKode = payload.mapel_kode || '';
  for (let i = 0; i < items.length; i++) {
    const it = Object.assign({}, items[i]);
    if (mapelKode && !it.mapel_kode) it.mapel_kode = mapelKode;
    handleSaveNilaiMultiMapel_(it);
  }
  return { updatedCount: items.length };
}

function handleSaveJurnal_(payload) {
  const ss = getSpreadsheet_();
  const rows = readSheetObjects_(ss, 'Jurnal_Siswa');
  const idJurnal = String(payload.id_jurnal || '').trim() || generateId_('JRN');
  const kat = payload.kategori || 'Sikap Baik';
  const defaultSt = /prestasi|kemajuan|kebiasaan/i.test(kat) ? 'Selesai' : 'Menunggu';
  const record = {
    id_jurnal: idJurnal,
    tanggal: normalizeDateStr_(payload.tanggal) || Utilities.formatDate(new Date(), CONFIG.TIMEZONE, 'yyyy-MM-dd'),
    id_siswa: String(payload.id_siswa || '').trim(),
    nama_siswa: sanitizeString_(String(payload.nama_siswa || '').trim()),
    kategori: kat,
    judul: sanitizeString_(String(payload.judul || '').trim()),
    catatan: sanitizeString_(String(payload.catatan || '').trim()),
    tindak_lanjut: sanitizeString_(String(payload.tindak_lanjut || '').trim()),
    status_tindak_lanjut: sanitizeString_(String(payload.status_tindak_lanjut || defaultSt).trim())
  };
  if (!record.id_siswa || !record.judul) {
    throw new Error('Siswa dan judul catatan jurnal wajib diisi.');
  }

  let found = false;
  for (let i = 0; i < rows.length; i++) {
    if (rows[i].id_jurnal === idJurnal) {
      rows[i] = record;
      found = true;
      break;
    }
  }
  if (!found) rows.unshift(record);
  writeSheetObjects_(ss, 'Jurnal_Siswa', rows);
  return record;
}

function handleUpdateJurnalStatus_(payload) {
  const ss = getSpreadsheet_();
  const rows = readSheetObjects_(ss, 'Jurnal_Siswa');
  const idJurnal = String(payload.id_jurnal || '').trim();
  let updated = null;
  for (let i = 0; i < rows.length; i++) {
    if (rows[i].id_jurnal === idJurnal) {
      rows[i].status_tindak_lanjut = sanitizeString_(String(payload.status_tindak_lanjut || 'Selesai').trim());
      updated = rows[i];
      break;
    }
  }
  if (updated) {
    writeSheetObjects_(ss, 'Jurnal_Siswa', rows);
  }
  return updated;
}

function handleSaveTabungan_(payload) {
  const ss = getSpreadsheet_();
  const rows = readSheetObjects_(ss, 'Tabungan_Siswa');
  const idTab = String(payload.id_tabungan || '').trim() || generateId_('TAB');
  const record = {
    id_tabungan: idTab,
    tanggal: normalizeDateStr_(payload.tanggal) || Utilities.formatDate(new Date(), CONFIG.TIMEZONE, 'yyyy-MM-dd'),
    id_siswa: String(payload.id_siswa || '').trim(),
    nama_siswa: sanitizeString_(String(payload.nama_siswa || '').trim()),
    jenis: payload.jenis === 'Tarik' ? 'Tarik' : 'Setor',
    nominal: Math.max(0, Math.round(parseNumSafe_(payload.nominal, 0))),
    keterangan: sanitizeString_(String(payload.keterangan || 'Tabungan siswa').trim())
  };
  let found = false;
  for (let i = 0; i < rows.length; i++) {
    if (rows[i].id_tabungan === idTab) {
      rows[i] = record;
      found = true;
      break;
    }
  }
  if (!found) rows.unshift(record);
  writeSheetObjects_(ss, 'Tabungan_Siswa', rows);
  return record;
}

function handleDeleteTabungan_(payload) {
  const ss = getSpreadsheet_();
  const idTab = String(payload.id_tabungan || '').trim();
  const rows = readSheetObjects_(ss, 'Tabungan_Siswa').filter(function (t) { return t.id_tabungan !== idTab; });
  writeSheetObjects_(ss, 'Tabungan_Siswa', rows);
  return { deletedId: idTab };
}

function handleSyncSnapshot_(payload) {
  const ss = getSpreadsheet_();
  ensureAllSchemas_(ss);
  const snap = (payload && payload.snapshot) || {};
  if (snap.pengaturan) {
    writeSheetObjects_(ss, 'Pengaturan', [normalizeSettings_(snap.pengaturan)]);
  }
  if (Array.isArray(snap.siswa)) {
    writeSheetObjects_(ss, 'Siswa', snap.siswa);
  }
  if (Array.isArray(snap.presensi)) {
    writeSheetObjects_(ss, 'Presensi', snap.presensi);
  }
  if (Array.isArray(snap.nilai)) {
    const nilaiRows = snap.nilai.map(function (n) {
      return Object.assign({}, n, {
        mapel_json: JSON.stringify({
          mapel_scores: n.mapel_scores || {},
          mapel_detail: n.mapel_detail || {}
        })
      });
    });
    writeSheetObjects_(ss, 'Nilai_Leger', nilaiRows);
  }
  if (Array.isArray(snap.jurnal)) {
    writeSheetObjects_(ss, 'Jurnal_Siswa', snap.jurnal);
  }
  if (Array.isArray(snap.tabungan)) {
    writeSheetObjects_(ss, 'Tabungan_Siswa', snap.tabungan);
  }
  if (Array.isArray(snap.kas)) {
    writeSheetObjects_(ss, 'Kas_Kelas', snap.kas);
  }
  if (Array.isArray(snap.checklist_item)) {
    writeSheetObjects_(ss, 'Checklist_Item', snap.checklist_item);
  }
  if (Array.isArray(snap.checklist_status)) {
    writeSheetObjects_(ss, 'Checklist_Status', snap.checklist_status);
  }
  return {
    syncedAt: Utilities.formatDate(new Date(), CONFIG.TIMEZONE, 'yyyy-MM-dd HH:mm:ss'),
    siswaCount: Array.isArray(snap.siswa) ? snap.siswa.length : 0
  };
}

function handleDeleteJurnal_(payload) {
  const ss = getSpreadsheet_();
  const idJurnal = String(payload.id_jurnal || '').trim();
  const rows = readSheetObjects_(ss, 'Jurnal_Siswa').filter(function (r) { return r.id_jurnal !== idJurnal; });
  writeSheetObjects_(ss, 'Jurnal_Siswa', rows);
  return { deletedId: idJurnal };
}

function handleSaveKas_(payload) {
  const ss = getSpreadsheet_();
  const rows = readSheetObjects_(ss, 'Kas_Kelas');
  const idKas = String(payload.id_kas || '').trim() || generateId_('KAS');
  const record = {
    id_kas: idKas,
    tanggal: normalizeDateStr_(payload.tanggal) || Utilities.formatDate(new Date(), CONFIG.TIMEZONE, 'yyyy-MM-dd'),
    jenis: payload.jenis === 'Keluar' ? 'Keluar' : 'Masuk',
    id_siswa: String(payload.id_siswa || '').trim(),
    nama_siswa: sanitizeString_(String(payload.nama_siswa || '').trim()),
    keterangan: sanitizeString_(String(payload.keterangan || '').trim()),
    nominal: Math.max(0, Math.round(parseNumSafe_(payload.nominal, 0))),
    status: payload.status === 'Belum' ? 'Belum' : 'Lunas'
  };
  if (!record.keterangan) throw new Error('Keterangan transaksi wajib diisi.');

  let found = false;
  for (let i = 0; i < rows.length; i++) {
    if (rows[i].id_kas === idKas) {
      rows[i] = record;
      found = true;
      break;
    }
  }
  if (!found) rows.push(record);
  writeSheetObjects_(ss, 'Kas_Kelas', rows);
  return record;
}

function handleToggleKasIuran_(payload) {
  const ss = getSpreadsheet_();
  const rows = readSheetObjects_(ss, 'Kas_Kelas');
  const settings = normalizeSettings_(readSheetObjects_(ss, 'Pengaturan')[0] || {});
  const idSiswa = String(payload.id_siswa || '').trim();
  const namaSiswa = sanitizeString_(String(payload.nama_siswa || '').trim());
  const nextStatus = payload.status === 'Lunas' ? 'Lunas' : 'Belum';
  const nominal = Math.max(0, Math.round(parseNumSafe_(payload.nominal, settings.nominal_kas_default)));
  const today = Utilities.formatDate(new Date(), CONFIG.TIMEZONE, 'yyyy-MM-dd');

  let updated = null;
  for (let i = 0; i < rows.length; i++) {
    if (rows[i].jenis === 'Masuk' && rows[i].id_siswa === idSiswa) {
      rows[i].status = nextStatus;
      if (nominal > 0) rows[i].nominal = nominal;
      if (nextStatus === 'Lunas') rows[i].tanggal = today;
      updated = rows[i];
      break;
    }
  }

  if (!updated) {
    updated = {
      id_kas: generateId_('KAS'),
      tanggal: today,
      jenis: 'Masuk',
      id_siswa: idSiswa,
      nama_siswa: namaSiswa,
      keterangan: payload.keterangan || 'Iuran Kas Kelas Bulanan',
      nominal: nominal,
      status: nextStatus
    };
    rows.push(updated);
  }

  writeSheetObjects_(ss, 'Kas_Kelas', rows);
  return updated;
}

function handleDeleteKas_(payload) {
  const ss = getSpreadsheet_();
  const idKas = String(payload.id_kas || '').trim();
  const rows = readSheetObjects_(ss, 'Kas_Kelas').filter(function (r) { return r.id_kas !== idKas; });
  writeSheetObjects_(ss, 'Kas_Kelas', rows);
  return { deletedId: idKas };
}

function handleSaveChecklistItem_(payload) {
  const ss = getSpreadsheet_();
  const items = readSheetObjects_(ss, 'Checklist_Item');
  const statuses = readSheetObjects_(ss, 'Checklist_Status');
  const siswaRows = readSheetObjects_(ss, 'Siswa').filter(function (s) { return s.status !== 'Nonaktif'; });

  const idItem = String(payload.id_item || '').trim() || generateId_('CHK');
  const today = Utilities.formatDate(new Date(), CONFIG.TIMEZONE, 'yyyy-MM-dd');
  const record = {
    id_item: idItem,
    judul: sanitizeString_(String(payload.judul || '').trim()),
    kategori: payload.kategori || 'Berkas Administrasi',
    tenggat: normalizeDateStr_(payload.tenggat) || today,
    keterangan: sanitizeString_(String(payload.keterangan || '').trim()),
    tanggal_dibuat: payload.tanggal_dibuat || today,
    status: payload.status || 'Aktif'
  };
  if (!record.judul) throw new Error('Judul checklist wajib diisi.');

  let found = false;
  for (let i = 0; i < items.length; i++) {
    if (items[i].id_item === idItem) {
      items[i] = record;
      found = true;
      break;
    }
  }
  if (!found) {
    items.unshift(record);
    for (let sIdx = 0; sIdx < siswaRows.length; sIdx++) {
      const s = siswaRows[sIdx];
      statuses.push({
        id_status: generateId_('CKS'),
        id_item: idItem,
        id_siswa: s.id_siswa,
        nama_siswa: s.nama_lengkap,
        sudah_kumpul: 'false',
        tanggal_kumpul: '',
        catatan: ''
      });
    }
    writeSheetObjects_(ss, 'Checklist_Status', statuses);
  }

  writeSheetObjects_(ss, 'Checklist_Item', items);
  return record;
}

function handleDeleteChecklistItem_(payload) {
  const ss = getSpreadsheet_();
  const idItem = String(payload.id_item || '').trim();
  writeSheetObjects_(ss, 'Checklist_Item', readSheetObjects_(ss, 'Checklist_Item').filter(function (i) { return i.id_item !== idItem; }));
  writeSheetObjects_(ss, 'Checklist_Status', readSheetObjects_(ss, 'Checklist_Status').filter(function (s) { return s.id_item !== idItem; }));
  return { deletedId: idItem };
}

function handleToggleChecklistStatus_(payload) {
  const ss = getSpreadsheet_();
  const statuses = readSheetObjects_(ss, 'Checklist_Status');
  const idItem = String(payload.id_item || '').trim();
  const idSiswa = String(payload.id_siswa || '').trim();
  const sudah = Boolean(payload.sudah_kumpul);
  const today = Utilities.formatDate(new Date(), CONFIG.TIMEZONE, 'yyyy-MM-dd');

  let updated = null;
  for (let i = 0; i < statuses.length; i++) {
    if (statuses[i].id_item === idItem && statuses[i].id_siswa === idSiswa) {
      statuses[i].sudah_kumpul = sudah ? 'true' : 'false';
      statuses[i].tanggal_kumpul = sudah ? today : '';
      if (payload.catatan !== undefined) {
        statuses[i].catatan = sanitizeString_(String(payload.catatan || ''));
      }
      updated = statuses[i];
      break;
    }
  }

  if (!updated) {
    updated = {
      id_status: generateId_('CKS'),
      id_item: idItem,
      id_siswa: idSiswa,
      nama_siswa: sanitizeString_(String(payload.nama_siswa || '')),
      sudah_kumpul: sudah ? 'true' : 'false',
      tanggal_kumpul: sudah ? today : '',
      catatan: sanitizeString_(String(payload.catatan || ''))
    };
    statuses.push(updated);
  }

  writeSheetObjects_(ss, 'Checklist_Status', statuses);
  return updated;
}

// ============================================================================
// GOOGLE DRIVE UPLOAD (3 SUBFOLDER: Arsip_Resmi, Upload_Nilai_AI, Ekspor_Laporan_PDF)
// ============================================================================

function getOrCreateFolder_(parent, name) {
  const iter = parent.getFoldersByName(name);
  if (iter.hasNext()) return iter.next();
  return parent.createFolder(name);
}

function resolveDriveTargetFolder_(kategori) {
  const rootFolder = getOrCreateFolder_(DriveApp.getRootFolder(), CONFIG.DRIVE_FOLDER_NAME);
  const kat = String(kategori || '').trim().toLowerCase();
  let subFolderName = 'Arsip_Resmi';
  if (kat.includes('ai') || kat.includes('impor') || kat.includes('upload')) {
    subFolderName = 'Upload_Nilai_AI';
  } else if (kat.includes('pdf') || kat.includes('ekspor') || kat.includes('laporan')) {
    subFolderName = 'Ekspor_Laporan_PDF';
  }
  return getOrCreateFolder_(rootFolder, subFolderName);
}

function handleUploadDokumenDrive_(payload) {
  const fileName = sanitizeString_(String(payload.fileName || payload.filename || ('Dokumen_' + Date.now() + '.pdf')).trim());
  const mimeType = String(payload.mimeType || 'application/pdf').trim();
  const kategori = String(payload.kategori || 'Arsip Resmi').trim();
  const judul = sanitizeString_(String(payload.judul || fileName).trim());
  const diunggahOleh = sanitizeString_(String(payload.diunggah_oleh || 'Wali Kelas').trim());
  const targetFolder = resolveDriveTargetFolder_(kategori);

  let blob;
  if (payload.base64Data || payload.base64Content) {
    const cleanB64 = String(payload.base64Data || payload.base64Content).replace(/^data:[^;]+;base64,/, '');
    const bytes = Utilities.base64Decode(cleanB64);
    blob = Utilities.newBlob(bytes, mimeType, fileName);
  } else if (payload.htmlContent && mimeType === 'application/pdf') {
    const htmlBlob = Utilities.newBlob(String(payload.htmlContent), 'text/html', fileName.replace(/\.pdf$/i, '.html'));
    blob = htmlBlob.getAs('application/pdf');
    blob.setName(fileName);
  } else if (payload.textContent) {
    blob = Utilities.newBlob(String(payload.textContent), mimeType, fileName);
  } else {
    throw new Error('Tidak ada data berkas untuk diunggah.');
  }

  const file = targetFolder.createFile(blob);
  const ss = getSpreadsheet_();
  const rows = readSheetObjects_(ss, 'Dokumen_Arsip') || [];
  const newId = generateId_('DOK');
  const today = Utilities.formatDate(new Date(), CONFIG.TIMEZONE, 'yyyy-MM-dd');

  const docRecord = {
    id_dokumen: newId,
    judul: judul,
    kategori: kategori,
    drive_id: file.getId(),
    drive_url: file.getUrl(),
    diunggah_oleh: diunggahOleh,
    tanggal: today
  };
  rows.unshift(docRecord);
  writeSheetObjects_(ss, 'Dokumen_Arsip', rows);

  return {
    id_dokumen: newId,
    drive_id: file.getId(),
    drive_url: file.getUrl(),
    fileId: file.getId(),
    fileName: file.getName(),
    folderName: targetFolder.getName(),
    url: file.getUrl()
  };
}

function handleGetDokumenArsip_() {
  const ss = getSpreadsheet_();
  return readSheetObjects_(ss, 'Dokumen_Arsip') || [];
}

function handleUploadToDrive_(payload) {
  return handleUploadDokumenDrive_(payload);
}

// ============================================================================
// GEMINI 2.5 FLASH API (IMPOR NILAI & CATATAN RAPORT)
// ============================================================================

function getGeminiApiKey_() {
  return String(PropertiesService.getScriptProperties().getProperty('GEMINI_API_KEY') || '').trim();
}

function getGeminiModels_() {
  const customModel = String(PropertiesService.getScriptProperties().getProperty('GEMINI_MODEL') || '').trim();
  const raw = [customModel, CONFIG.GEMINI_MODEL].concat(CONFIG.GEMINI_FALLBACK_MODELS || []);
  const seen = {};
  const list = [];
  for (let i = 0; i < raw.length; i++) {
    const m = String(raw[i] || '').trim();
    if (m && !seen[m]) {
      seen[m] = true;
      list.push(m);
    }
  }
  return list;
}

function callGemini_(parts, responseMimeType) {
  const apiKey = getGeminiApiKey_();
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY belum diisi di Apps Script > Setelan Proyek > Properti Skrip.');
  }

  const body = {
    contents: [{ role: 'user', parts: parts }],
    generationConfig: {
      temperature: 0.25
    }
  };
  if (responseMimeType) {
    body.generationConfig.responseMimeType = responseMimeType;
  }

  const models = getGeminiModels_();
  let lastCode = 0;
  let lastText = '';

  for (let i = 0; i < models.length; i++) {
    const modelName = models[i];
    const endpoint = 'https://generativelanguage.googleapis.com/v1beta/models/' +
      encodeURIComponent(modelName) + ':generateContent?key=' + encodeURIComponent(apiKey);

    const res = UrlFetchApp.fetch(endpoint, {
      method: 'post',
      contentType: 'application/json',
      payload: JSON.stringify(body),
      muteHttpExceptions: true
    });

    lastCode = res.getResponseCode();
    lastText = res.getContentText();

    if (lastCode >= 200 && lastCode < 300) {
      const parsed = JSON.parse(lastText);
      const candidate = parsed.candidates && parsed.candidates[0];
      const outputText = candidate && candidate.content && candidate.content.parts && candidate.content.parts[0] && candidate.content.parts[0].text;
      if (!outputText) {
        throw new Error('Respons Gemini kosong.');
      }
      return outputText;
    }

    // Jika model 404 (tidak tersedia/deprecated), coba model berikutnya
    if (lastCode !== 404) {
      break;
    }
  }

  throw new Error('Gemini API mengembalikan status ' + lastCode + ': ' + lastText.slice(0, 260));
}

function handleAiParseNilai_(payload) {
  const ss = getSpreadsheet_();
  const siswaRows = readSheetObjects_(ss, 'Siswa');
  const roster = siswaRows.map(function (s) {
    return { id_siswa: s.id_siswa, nis: s.nis, nama_lengkap: s.nama_lengkap };
  });
  const jenjang = payload.jenjang === 'sd' ? 'sd' : 'smp';
  const mapelKode = String(payload.mapelKode || (jenjang === 'sd' ? 'MTK' : 'AUTO')).trim();

  let driveArchive = null;
  if (payload.base64Data) {
    driveArchive = handleUploadDokumenDrive_({
      fileName: payload.fileName || ('Upload_Nilai_' + Date.now() + '.jpg'),
      mimeType: payload.mimeType || 'image/jpeg',
      base64Data: payload.base64Data,
      kategori: 'Upload Nilai AI',
      judul: 'Sumber Impor Nilai AI - ' + (payload.fileName || 'Berkas Nilai'),
      diunggah_oleh: 'Guru (AI)'
    });
  }

  const promptText = [
    'Anda adalah asisten pengolahan nilai untuk ' + (jenjang === 'sd' ? 'Guru Kelas SD/MI (Kurikulum Merdeka)' : 'Wali Kelas SMP/SMA (Leger Lintas Guru Mapel)') + ' di Indonesia.',
    'Target impor: jenjang=' + jenjang + ', mapelKode=' + mapelKode + '.',
    'Cocokkan data nilai dari lampiran/teks berikut ke daftar siswa resmi di bawah ini:',
    JSON.stringify(roster),
    '',
    'Aturan keluaran WAJIB:',
    '- Kembalikan JSON object valid dengan kunci "items" berupa array.',
    '- Setiap elemen array wajib memiliki: id_siswa, nis, nama_lengkap, catatan_ai (string singkat tanpa karakter em dash).',
    jenjang === 'sd'
      ? '- Untuk mode SD, sertakan: mapel_kode ("' + mapelKode + '"), formatif (0-100), sts (0-100), sas (0-100).'
      : '- Untuk mode SMP/SMA, sertakan object "mapel_scores" berisi pasangan kode mapel (PAI, PPKN, BIN, MTK, IPA, IPS, BIG, INF) dan nilai (0-100). Jika mapelKode bukan AUTO, isi mapel_scores["' + mapelKode + '"].',
    '- Jangan mengarang siswa yang tidak ada dalam data masukan.'
  ].join('\n');

  const parts = [{ text: promptText }];
  if (payload.csvText) {
    parts.push({ text: 'DATA TEKS / CSV:\n' + String(payload.csvText) });
  }
  if (payload.base64Data && payload.mimeType) {
    const cleanB64 = String(payload.base64Data).replace(/^data:[^;]+;base64,/, '');
    parts.push({
      inline_data: {
        mime_type: String(payload.mimeType),
        data: cleanB64
      }
    });
  }

  const rawJson = callGemini_(parts, 'application/json');
  const parsed = JSON.parse(rawJson.replace(/^```json\s*/i, '').replace(/```$/i, '').trim());
  const items = Array.isArray(parsed.items) ? parsed.items : (Array.isArray(parsed) ? parsed : []);

  return {
    items: items.map(function (it) {
      return {
        id_siswa: String(it.id_siswa || ''),
        nis: String(it.nis || ''),
        nama_lengkap: sanitizeString_(String(it.nama_lengkap || '')),
        mapel_kode: String(it.mapel_kode || mapelKode),
        formatif: it.formatif === null || it.formatif === undefined ? null : clampScore_(it.formatif),
        sts: it.sts === null || it.sts === undefined ? null : clampScore_(it.sts),
        sas: it.sas === null || it.sas === undefined ? null : clampScore_(it.sas),
        mapel_scores: it.mapel_scores || null,
        n_tugas: it.n_tugas === null || it.n_tugas === undefined ? null : clampScore_(it.n_tugas),
        n_uts: it.n_uts === null || it.n_uts === undefined ? null : clampScore_(it.n_uts),
        n_uas: it.n_uas === null || it.n_uas === undefined ? null : clampScore_(it.n_uas),
        n_kehadiran: it.n_kehadiran === null || it.n_kehadiran === undefined ? null : clampScore_(it.n_kehadiran),
        catatan_ai: sanitizeString_(String(it.catatan_ai || ''))
      };
    }),
    driveArchive: driveArchive
  };
}

function handleAiGenerateCatatanRaport_(payload) {
  const settings = payload.pengaturan || {};
  const jenjang = payload.jenjang === 'sd' ? 'sd' : 'smp';
  const kkm = parseNumSafe_(settings.kkm, jenjang === 'sd' ? 70 : 75);
  const siswaData = payload.siswaData || [];
  if (!Array.isArray(siswaData) || siswaData.length === 0) {
    throw new Error('Data siswa untuk penyusunan catatan raport kosong.');
  }

  const promptText = [
    'Anda adalah ' + (jenjang === 'sd' ? 'Guru Kelas SD/MI' : 'Wali Kelas SMP/SMA') + ' yang menulis catatan raport semester dalam Bahasa Indonesia yang santun, hangat, spesifik, dan memotivasi.',
    'KKM kelas adalah ' + kkm + '.',
    'Aturan penulisan WAJIB:',
    '- Gunakan 2 sampai 3 kalimat singkat per siswa.',
    '- DILARANG keras menggunakan karakter em dash (tanda pisah panjang) dalam teks.',
    '- WAJIB merujuk kekuatan pada mata pelajaran tertinggi (mapel_tertinggi), peringatan mata pelajaran yang masih di bawah KKM (mapel_remidi beserta nilainya), persentase kehadiran (kehadiran_persen), serta catatan jurnal/buku penghubung siswa jika tersedia.',
    '- Untuk siswa dengan nilai di bawah KKM (' + kkm + '), berikan dorongan konkret tanpa kalimat yang menjatuhkan.',
    '- Kembalikan JSON object valid dengan format: { "results": [ { "id_siswa": "...", "catatan_raport": "..." } ] }.',
    '',
    'DATA SISWA:',
    JSON.stringify(siswaData)
  ].join('\n');

  const rawJson = callGemini_([{ text: promptText }], 'application/json');
  const parsed = JSON.parse(rawJson.replace(/^```json\s*/i, '').replace(/```$/i, '').trim());
  const results = Array.isArray(parsed.results) ? parsed.results : [];

  return {
    results: results.map(function (r) {
      return {
        id_siswa: String(r.id_siswa || ''),
        catatan_raport: sanitizeString_(String(r.catatan_raport || '').trim())
      };
    })
  };
}

// ============================================================================
// UTILITAS KONVERSI, KALKULASI & SANITASI
// ============================================================================

function jsonResponse(success, data, message) {
  return ContentService
    .createTextOutput(JSON.stringify({
      success: Boolean(success),
      message: sanitizeString_(String(message || '')),
      data: data,
      timestamp: new Date().toISOString()
    }))
    .setMimeType(ContentService.MimeType.JSON);
}

function sanitizeString_(str) {
  return String(str || '')
    .replace(/\s*\u2014\s*/g, ', ')
    .replace(/\u2014/g, ', ');
}

function parseNumSafe_(val, fallback) {
  if (typeof val === 'number') return isFinite(val) ? val : (fallback || 0);
  if (val === null || val === undefined || val === '') return fallback || 0;
  const cleaned = String(val).trim().replace('%', '').replace(',', '.');
  const num = Number(cleaned);
  return isFinite(num) ? num : (fallback || 0);
}

function clampScore_(val) {
  const n = parseNumSafe_(val, 0);
  return Math.max(0, Math.min(100, Math.round(n * 10) / 10));
}

function normalizeSettings_(raw) {
  const r = raw || {};
  let extraMapel = [];
  if (Array.isArray(r.extra_mapel)) {
    extraMapel = r.extra_mapel;
  } else if (r.extra_mapel_json) {
    try {
      const parsed = JSON.parse(String(r.extra_mapel_json));
      if (Array.isArray(parsed)) extraMapel = parsed;
    } catch (e) {}
  }
  const bf = parseNumSafe_(r.bobot_formatif !== undefined ? r.bobot_formatif : r.bobot_tugas, 30);
  const bsts = parseNumSafe_(r.bobot_sts !== undefined ? r.bobot_sts : r.bobot_uts, 25);
  const bsas = parseNumSafe_(r.bobot_sas !== undefined ? r.bobot_sas : r.bobot_uas, 35);
  return {
    jenjang: sanitizeString_(String(r.jenjang || 'smp').trim()),
    nama_mapel: sanitizeString_(String(r.nama_mapel || 'Matematika').trim()),
    nama_sekolah: sanitizeString_(String(r.nama_sekolah || 'SMP Negeri 1 Harapan (Data Demo)').trim()),
    nama_wali_kelas: sanitizeString_(String(r.nama_wali_kelas || 'Ibu Ratna Sari, S.Pd.').trim()),
    nama_kelas: sanitizeString_(String(r.nama_kelas || 'VIII-A').trim()),
    semester: sanitizeString_(String(r.semester || 'Ganjil').trim()),
    tahun_ajaran: sanitizeString_(String(r.tahun_ajaran || '2026/2027').trim()),
    kkm: parseNumSafe_(r.kkm, 75),
    bobot_formatif: bf,
    bobot_sts: bsts,
    bobot_sas: bsas,
    bobot_tugas: parseNumSafe_(r.bobot_tugas, bf),
    bobot_uts: parseNumSafe_(r.bobot_uts, bsts),
    bobot_uas: parseNumSafe_(r.bobot_uas, bsas),
    bobot_kehadiran: parseNumSafe_(r.bobot_kehadiran, 10),
    nominal_kas_default: parseNumSafe_(r.nominal_kas_default, 15000),
    extra_mapel: extraMapel,
    extra_mapel_json: JSON.stringify(extraMapel)
  };
}

function calcNilaiAkhir_(t, uts, uas, hdr, settings) {
  const bt = parseNumSafe_(settings.bobot_tugas, 30);
  const buts = parseNumSafe_(settings.bobot_uts, 25);
  const buas = parseNumSafe_(settings.bobot_uas, 35);
  const bh = parseNumSafe_(settings.bobot_kehadiran, 10);
  const totalBobot = bt + buts + buas + bh || 100;
  const raw = ((t * bt) + (uts * buts) + (uas * buas) + (hdr * bh)) / totalBobot;
  return Math.round(raw * 10) / 10;
}

function calcPredikat_(nilaiAkhir, kkm) {
  const k = parseNumSafe_(kkm, 75);
  if (nilaiAkhir >= 90) return 'A';
  if (nilaiAkhir >= 80) return 'B';
  if (nilaiAkhir >= k) return 'C';
  return 'D';
}

function normalizeWa_(raw) {
  let digits = String(raw || '').replace(/\D/g, '');
  if (!digits) return '';
  if (digits.indexOf('0') === 0) {
    digits = '62' + digits.slice(1);
  } else if (digits.indexOf('8') === 0) {
    digits = '62' + digits;
  }
  return digits;
}

function normalizeDateStr_(val) {
  if (!val) return '';
  if (val instanceof Date) {
    return Utilities.formatDate(val, CONFIG.TIMEZONE, 'yyyy-MM-dd');
  }
  const s = String(val).trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
  const parsed = new Date(s);
  if (!isNaN(parsed.getTime())) {
    return Utilities.formatDate(parsed, CONFIG.TIMEZONE, 'yyyy-MM-dd');
  }
  return s;
}

function normalizeTimeStr_(val) {
  if (!val) return '';
  if (val instanceof Date) {
    return Utilities.formatDate(val, CONFIG.TIMEZONE, 'HH:mm:ss');
  }
  const s = String(val).trim();
  if (/^\d{2}:\d{2}(:\d{2})?$/.test(s)) {
    return s.length === 5 ? s + ':00' : s;
  }
  return s;
}

function generateId_(prefix) {
  const rand = Math.random().toString(36).slice(2, 6).toUpperCase();
  const stamp = Utilities.formatDate(new Date(), CONFIG.TIMEZONE, 'yyMMddHHmmss');
  return prefix + '-' + stamp + '-' + rand;
}

// ============================================================================
// ASISTEN GURU v2 - API COMPATIBILITY HANDLERS (loadAll, replaceTable, etc.)
// ============================================================================

function handleLoadAll_(params) {
  const ss = getSpreadsheet_();
  ensureAllSchemas_(ss);

  // Settings
  let settings = null;
  const pengRows = readSheetObjects_(ss, 'Pengaturan');
  if (pengRows && pengRows.length > 0) {
    const p = pengRows[0];
    let extraMapel = [];
    try {
      extraMapel = JSON.parse(p.extra_mapel_json || '[]');
    } catch (e) {}
    settings = {
      role: p.jenjang === 'sd' ? 'sd' : 'smp',
      schoolName: p.nama_sekolah || 'SDN Harapan Bangsa',
      teacherName: p.nama_wali_kelas || 'Ibu Siti Rahmawati, S.Pd.SD.',
      className: p.nama_kelas || 'Kelas 5A',
      semester: p.semester || 'Ganjil',
      tahunAjaran: p.tahun_ajaran || '2026/2027',
      kktp: Number(p.kkm) || 75,
      weights: {
        tugas: Number(p.bobot_tugas || p.bobot_formatif) || 30,
        sikap: 15,
        keterampilan: 15,
        uts: Number(p.bobot_uts || p.bobot_sts) || 20,
        uas: Number(p.bobot_uas || p.bobot_sas) || 20
      },
      mapel: extraMapel.length > 0 ? extraMapel : (p.jenjang === 'smp' ? ['Matematika', 'IPA', 'IPS', 'Bahasa Indonesia', 'Bahasa Inggris', 'Informatika', 'PJOK', 'PAI'] : ['Matematika', 'IPAS', 'Bahasa Indonesia', 'Pendidikan Pancasila', 'Seni Budaya', 'Bahasa Inggris'])
    };
  }

  // Students
  let students = [];
  const rawSiswa = readSheetObjects_(ss, 'Siswa');
  if (rawSiswa && rawSiswa.length > 0) {
    students = rawSiswa.map(s => {
      let customFields = [];
      let berkas = { b1: false, b2: false };
      try {
        if (s.custom_fields_json) customFields = JSON.parse(s.custom_fields_json);
      } catch (e) {}
      try {
        if (s.berkas_json) berkas = JSON.parse(s.berkas_json);
      } catch (e) {}
      return {
        id: s.id_siswa || s.id || ('SW-' + s.nis),
        nisn: s.nis || s.nisn || '',
        nama: s.nama_lengkap || s.nama || '',
        ortu: s.nama_ortu || s.ortu || '',
        wa: s.no_wa_ortu || s.wa || '',
        customFields: customFields,
        tabungan: Number(s.tabungan || s.saldo_tabungan) || 0,
        tabunganTx: Number(s.tabungan_tx || s.tabunganTx) || 0,
        kasLunas: s.kas_lunas === true || s.kas_lunas === 'true' || s.kas_lunas === 1 || s.kasLunas === true,
        kasNominal: Number(s.kas_nominal || s.kasNominal) || 15000,
        kasDate: s.kas_date || s.kasDate || 'Belum bayar',
        berkas: berkas
      };
    });
  }

  // Rekap Absensi
  let rekapAbsensi = [];
  const rawPresensi = readSheetObjects_(ss, 'Presensi');
  if (rawPresensi && rawPresensi.length > 0) {
    rekapAbsensi = rawPresensi.map(p => ({
      tanggal: normalizeDateStr_(p.tanggal),
      bulan: p.bulan || 'November',
      semester: p.semester || 'Ganjil',
      mapel: p.sesi || p.mapel || 'Seluruh Mapel',
      studentId: p.id_siswa || p.studentId,
      status: p.status === 'Hadir' ? 'H' : (p.status === 'Sakit' ? 'S' : (p.status === 'Izin' ? 'I' : (p.status === 'Alpa' ? 'A' : p.status))),
      ket: p.catatan || p.ket || '-'
    }));
  }

  // Rekap Nilai
  let rekapNilai = [];
  const rawNilai = readSheetObjects_(ss, 'Nilai_Leger');
  if (rawNilai && rawNilai.length > 0) {
    rekapNilai = rawNilai.map(n => ({
      tanggal: normalizeDateStr_(n.tanggal || new Date()),
      bulan: n.bulan || 'November',
      semester: n.semester || 'Ganjil',
      mapel: n.mapel || 'Matematika',
      metode: n.metode || 'Problem Based Learning',
      studentId: n.id_siswa || n.studentId,
      sikap: Number(n.sikap || n.n_sikap) || 85,
      keterampilan: Number(n.keterampilan || n.n_keterampilan) || 85,
      tugas: Number(n.tugas || n.n_tugas) || 85
    }));
  }

  // Rapor Rows
  let raporRows = {};
  if (rawNilai && rawNilai.length > 0) {
    rawNilai.forEach(n => {
      const sid = n.id_siswa || n.studentId;
      if (sid) {
        raporRows[sid] = {
          sikap: Number(n.n_sikap || n.sikap) || 85,
          keterampilan: Number(n.n_keterampilan || n.keterampilan) || 85,
          tugas: Number(n.n_tugas || n.tugas) || 85,
          uts: Number(n.n_uts || n.uts) || 85,
          uas: Number(n.n_uas || n.uas) || 85,
          hadir: Number(n.n_kehadiran || n.hadir) || 95,
          externalNote: n.catatan_raport || n.externalNote || ''
        };
      }
    });
  }

  // Kas Expenses
  let kasExpenses = [];
  const rawKas = readSheetObjects_(ss, 'Kas_Kelas');
  if (rawKas && rawKas.length > 0) {
    kasExpenses = rawKas.filter(k => String(k.jenis || '').toLowerCase().includes('keluar')).map(k => ({
      id: k.id_kas || ('EXP-' + k.id_siswa),
      ket: k.keterangan || k.ket || '',
      nominal: Number(k.nominal) || 0,
      tanggal: normalizeDateStr_(k.tanggal)
    }));
  }

  // Berkas Categories
  let berkasCategories = [];
  const rawChecklist = readSheetObjects_(ss, 'Checklist_Item');
  if (rawChecklist && rawChecklist.length > 0) {
    berkasCategories = rawChecklist.map(c => ({
      id: c.id_item || c.id,
      name: c.judul || c.name,
      kategori: c.kategori || 'Berkas Administrasi',
      tenggat: normalizeDateStr_(c.tenggat)
    }));
  }

  return {
    settings: settings,
    students: students,
    rekapAbsensi: rekapAbsensi,
    rekapNilai: rekapNilai,
    raporRows: raporRows,
    kasExpenses: kasExpenses,
    berkasCategories: berkasCategories
  };
}

function handleReplaceTable_(payload) {
  const sheetName = String(payload.sheet || payload.tableName || '').trim();
  const rows = payload.rows || [];
  if (!sheetName) throw new Error('Nama sheet wajib diisi untuk replaceTable.');

  const ss = getSpreadsheet_();
  let sheet = ss.getSheetByName(sheetName);
  if (!sheet) {
    sheet = ss.insertSheet(sheetName);
  }

  if (!Array.isArray(rows) || rows.length === 0) {
    sheet.clearContents();
    return { success: true, count: 0 };
  }

  let headers = [];
  let matrix = [];

  if (typeof rows[0] === 'object' && !Array.isArray(rows[0])) {
    headers = Object.keys(rows[0]);
    matrix.push(headers);
    rows.forEach(r => {
      const rowArr = headers.map(k => {
        const val = r[k];
        if (typeof val === 'object' && val !== null) return JSON.stringify(val);
        return val === undefined ? '' : val;
      });
      matrix.push(rowArr);
    });
  } else if (Array.isArray(rows[0])) {
    matrix = rows;
  }

  sheet.clearContents();
  if (matrix.length > 0 && matrix[0].length > 0) {
    sheet.getRange(1, 1, matrix.length, matrix[0].length).setValues(matrix);
  }

  return { success: true, count: rows.length };
}

function handleAppendRows_(payload) {
  const sheetName = String(payload.sheet || payload.tableName || '').trim();
  const rows = payload.rows || [];
  if (!sheetName) throw new Error('Nama sheet wajib diisi.');
  if (!Array.isArray(rows) || rows.length === 0) return { success: true, count: 0 };

  const ss = getSpreadsheet_();
  let sheet = ss.getSheetByName(sheetName);
  if (!sheet) sheet = ss.insertSheet(sheetName);

  const lastRow = sheet.getLastRow();
  let matrix = [];

  if (lastRow === 0) {
    if (typeof rows[0] === 'object' && !Array.isArray(rows[0])) {
      const headers = Object.keys(rows[0]);
      matrix.push(headers);
    }
  }

  if (typeof rows[0] === 'object' && !Array.isArray(rows[0])) {
    const headers = lastRow > 0 ? sheet.getRange(1, 1, 1, sheet.getLastColumn()).getValues()[0] : Object.keys(rows[0]);
    rows.forEach(r => {
      matrix.push(headers.map(k => {
        const val = r[k];
        if (typeof val === 'object' && val !== null) return JSON.stringify(val);
        return val === undefined ? '' : val;
      }));
    });
  } else if (Array.isArray(rows[0])) {
    matrix = rows;
  }

  if (matrix.length > 0 && matrix[0].length > 0) {
    sheet.getRange(lastRow + 1, 1, matrix.length, matrix[0].length).setValues(matrix);
  }

  return { success: true, count: rows.length };
}

function handleSavePengaturanV2_(payload) {
  const st = payload.settings || payload.data || payload || {};
  const ss = getSpreadsheet_();
  let sheet = ss.getSheetByName('Pengaturan');
  if (!sheet) sheet = ss.insertSheet('Pengaturan');

  const headers = [
    'jenjang', 'nama_mapel', 'nama_sekolah', 'nama_wali_kelas', 'nama_kelas',
    'semester', 'tahun_ajaran', 'kkm', 'bobot_formatif', 'bobot_sts', 'bobot_sas',
    'bobot_tugas', 'bobot_uts', 'bobot_uas', 'bobot_kehadiran', 'extra_mapel_json'
  ];

  const w = st.weights || {};
  const rowData = [
    st.role || 'sd',
    (st.mapel && st.mapel[0]) || 'Matematika',
    st.schoolName || '',
    st.teacherName || '',
    st.className || '',
    st.semester || 'Ganjil',
    st.tahunAjaran || '2026/2027',
    st.kktp || 75,
    w.tugas || 30,
    w.uts || 20,
    w.uas || 20,
    w.tugas || 30,
    w.uts || 20,
    w.uas || 20,
    10,
    JSON.stringify(st.mapel || [])
  ];

  sheet.clearContents();
  sheet.getRange(1, 1, 2, headers.length).setValues([headers, rowData]);
  return { success: true, settings: st };
}

function handleUploadPhotoV2_(payload) {
  const dataUrl = payload.dataUrl || payload.photoDataUrl || '';
  if (!dataUrl) throw new Error('dataUrl foto wajib disertakan.');

  const folder = resolveDriveTargetFolder_('Arsip_Resmi');
  const base64Data = dataUrl.split(',')[1] || dataUrl;
  const mimeMatch = dataUrl.match(/^data:([^;]+);/);
  const mimeType = mimeMatch ? mimeMatch[1] : 'image/jpeg';
  const ext = mimeType.includes('png') ? 'png' : 'jpg';
  const fileName = 'Foto_Profil_Guru_' + Utilities.formatDate(new Date(), CONFIG.TIMEZONE, 'yyyyMMdd_HHmmss') + '.' + ext;

  const blob = Utilities.newBlob(Utilities.base64Decode(base64Data), mimeType, fileName);
  const file = folder.createFile(blob);
  file.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);

  return {
    success: true,
    fileId: file.getId(),
    url: file.getUrl(),
    downloadUrl: file.getDownloadUrl()
  };
}

function handleSaveDriveReportV2_(payload) {
  const folderCategory = payload.folder || 'Ekspor_Laporan_PDF';
  const folder = resolveDriveTargetFolder_(folderCategory);
  const fileName = payload.fileName || ('Laporan_' + Date.now() + '.txt');
  const rawContent = payload.content || '';

  let blob;
  if (String(rawContent).startsWith('data:')) {
    const base64Data = rawContent.split(',')[1];
    const mimeMatch = rawContent.match(/^data:([^;]+);/);
    const mimeType = mimeMatch ? mimeMatch[1] : 'application/octet-stream';
    blob = Utilities.newBlob(Utilities.base64Decode(base64Data), mimeType, fileName);
  } else {
    blob = Utilities.newBlob(rawContent, 'text/plain;charset=utf-8', fileName);
  }

  const file = folder.createFile(blob);
  file.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);

  return {
    success: true,
    fileId: file.getId(),
    fileName: fileName,
    url: file.getUrl()
  };
}
