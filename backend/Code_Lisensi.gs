/**
 * ============================================================================
 * BACKEND SERVER LISENSI & PROXY AI - ASISTEN GURU (APK KOMERSIAL)
 * ============================================================================
 * Pasang di Google Sheet "Lisensi_Asisten_Guru" -> Ekstensi -> Apps Script.
 * Simpan GEMINI_API_KEY di: Setelan Proyek -> Properti Skrip -> GEMINI_API_KEY
 * Deploy sebagai Web App: Jalankan sebagai "Saya (Me)", Akses "Siapa saja (Anyone)".
 * ============================================================================
 */

const LIC_CONFIG = {
  SHEET_LISENSI: 'Lisensi',
  SHEET_CONFIG: 'Config',
  TIMEZONE: 'Asia/Jakarta',
  DEFAULT_AI_QUOTA: 20,
  GEMINI_MODEL: 'gemini-2.5-flash'
};

function onOpen() {
  SpreadsheetApp.getUi()
    .createMenu('🔑 Lisensi Asisten Guru')
    .addItem('Setup Tab Lisensi & Config', 'setupLicenseSheets')
    .addItem('Generate 10 Kode Baru', 'generateBatchCodes')
    .addItem('Reset Device ID (Baris Dipilih)', 'resetSelectedDeviceId')
    .addToUi();
}

function setupLicenseSheets() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();

  let shLic = ss.getSheetByName(LIC_CONFIG.SHEET_LISENSI);
  if (!shLic) shLic = ss.insertSheet(LIC_CONFIG.SHEET_LISENSI);
  const licHeaders = [
    'Kode_Lisensi', 'Nama_Pembeli', 'No_WA', 'Status', 'Device_ID',
    'Expired', 'AI_Quota_Harian', 'AI_Used_Today', 'AI_Last_Date', 'Activated_At'
  ];
  if (shLic.getLastRow() === 0) {
    shLic.getRange(1, 1, 1, licHeaders.length).setValues([licHeaders]).setFontWeight('bold');
    shLic.setFrozenRows(1);
  }

  let shCfg = ss.getSheetByName(LIC_CONFIG.SHEET_CONFIG);
  if (!shCfg) shCfg = ss.insertSheet(LIC_CONFIG.SHEET_CONFIG);
  if (shCfg.getLastRow() === 0) {
    shCfg.getRange(1, 1, 4, 2).setValues([
      ['Key', 'Value'],
      ['Versi_Terbaru', '1.0.0'],
      ['Link_APK', ''],
      ['Catatan_Update', 'Rilis perdana Asisten Guru Offline-First']
    ]);
    shCfg.getRange(1, 1, 1, 2).setFontWeight('bold');
  }

  SpreadsheetApp.getUi().alert('Tab Lisensi & Config berhasil disiapkan!');
}

function generateBatchCodes() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sh = ss.getSheetByName(LIC_CONFIG.SHEET_LISENSI);
  if (!sh) {
    setupLicenseSheets();
  }
  const sheet = ss.getSheetByName(LIC_CONFIG.SHEET_LISENSI);
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const randBlock = () => {
    let s = '';
    for (let i = 0; i < 4; i++) s += chars.charAt(Math.floor(Math.random() * chars.length));
    return s;
  };
  const rows = [];
  for (let i = 0; i < 10; i++) {
    const code = 'AG26-' + randBlock() + '-' + randBlock();
    rows.push([code, '', '', 'AKTIF', '', 'SEUMUR_HIDUP', LIC_CONFIG.DEFAULT_AI_QUOTA, 0, '', '']);
  }
  sheet.getRange(sheet.getLastRow() + 1, 1, rows.length, 10).setValues(rows);
  SpreadsheetApp.getUi().alert('10 kode lisensi baru berhasil dibuat!');
}

function resetSelectedDeviceId() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sheet = ss.getActiveSheet();
  if (sheet.getName() !== LIC_CONFIG.SHEET_LISENSI) {
    SpreadsheetApp.getUi().alert('Pilih baris pada tab "Lisensi" terlebih dahulu.');
    return;
  }
  const row = sheet.getActiveRange().getRow();
  if (row <= 1) {
    SpreadsheetApp.getUi().alert('Pilih baris data pembeli (bukan baris header).');
    return;
  }
  sheet.getRange(row, 5).setValue('');
  sheet.getRange(row, 10).setValue('');
  SpreadsheetApp.getUi().alert('Device_ID pada baris ' + row + ' berhasil direset. Pembeli dapat mengaktifkan ulang di HP baru.');
}

function doGet(e) {
  const params = (e && e.parameter) || {};
  const action = String(params.action || 'ping').trim();
  if (action === 'ping') {
    return jsonResp(true, { status: 'online', service: 'Asisten Guru License Server' });
  }
  return jsonResp(false, { error: 'Gunakan method POST untuk endpoint lisensi.' });
}

function doPost(e) {
  let req = {};
  try {
    const raw = (e && e.postData && e.postData.contents) ? e.postData.contents : '{}';
    req = JSON.parse(raw);
  } catch (err) {
    return jsonResp(false, { error: 'Payload JSON tidak valid.' });
  }

  const action = String(req.action || '').trim();
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(15000)) {
    return jsonResp(false, { error: 'Server sibuk, coba beberapa saat lagi.' });
  }

  try {
    if (action === 'activateLicense') return handleActivateLicense_(req);
    if (action === 'verifyLicense') return handleVerifyLicense_(req);
    if (action === 'geminiParseFile') return handleGeminiParseFile_(req);
    if (action === 'updateReleaseConfig') return handleUpdateReleaseConfig_(req);
    return jsonResp(false, { error: 'Action tidak dikenal: ' + action });
  } catch (err) {
    return jsonResp(false, { error: err.message || 'Kesalahan server.' });
  } finally {
    lock.releaseLock();
  }
}

function getConfigMap_(ss) {
  const sh = ss.getSheetByName(LIC_CONFIG.SHEET_CONFIG);
  const out = { latestVersion: '1.0.0', apkUrl: '', releaseNote: '' };
  if (!sh) return out;
  const vals = sh.getDataRange().getValues();
  for (let i = 1; i < vals.length; i++) {
    const k = String(vals[i][0] || '').trim();
    const v = String(vals[i][1] || '').trim();
    if (k === 'Versi_Terbaru' && v) out.latestVersion = v;
    if (k === 'Link_APK') out.apkUrl = v;
    if (k === 'Catatan_Update') out.releaseNote = v;
  }
  return out;
}

function findLicenseRow_(sh, codeInput) {
  const target = String(codeInput || '').trim().toUpperCase();
  if (!target) return null;
  const vals = sh.getDataRange().getValues();
  for (let i = 1; i < vals.length; i++) {
    const rowCode = String(vals[i][0] || '').trim().toUpperCase();
    if (rowCode === target) {
      return {
        rowNum: i + 1,
        code: rowCode,
        buyerName: String(vals[i][1] || '').trim(),
        wa: String(vals[i][2] || '').trim(),
        status: String(vals[i][3] || '').trim().toUpperCase(),
        deviceId: String(vals[i][4] || '').trim(),
        expired: String(vals[i][5] || '').trim(),
        aiQuota: Number(vals[i][6]) || LIC_CONFIG.DEFAULT_AI_QUOTA,
        aiUsed: Number(vals[i][7]) || 0,
        aiLastDate: String(vals[i][8] || '').trim(),
        activatedAt: String(vals[i][9] || '').trim()
      };
    }
  }
  return null;
}

function isExpired_(expStr) {
  const s = String(expStr || '').trim().toUpperCase();
  if (!s || s === 'SEUMUR_HIDUP' || s === 'LIFETIME') return false;
  const today = Utilities.formatDate(new Date(), LIC_CONFIG.TIMEZONE, 'yyyy-MM-dd');
  return /^\d{4}-\d{2}-\d{2}$/.test(s) && today > s;
}

function handleActivateLicense_(req) {
  const code = String(req.licenseCode || '').trim().toUpperCase();
  const deviceId = String(req.deviceId || '').trim();
  if (!code || !deviceId) return jsonResp(false, { error: 'Kode lisensi dan ID Perangkat wajib diisi.' });

  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sh = ss.getSheetByName(LIC_CONFIG.SHEET_LISENSI);
  if (!sh) return jsonResp(false, { error: 'Tab Lisensi belum disiapkan.' });

  const lic = findLicenseRow_(sh, code);
  if (!lic) return jsonResp(false, { error: 'Kode lisensi tidak ditemukan.' });
  if (lic.status !== 'AKTIF') return jsonResp(false, { error: 'Kode lisensi berstatus ' + (lic.status || 'NONAKTIF') + '.' });
  if (isExpired_(lic.expired)) return jsonResp(false, { error: 'Masa berlaku lisensi telah berakhir (' + lic.expired + ').' });

  if (lic.deviceId && lic.deviceId !== deviceId) {
    return jsonResp(false, { error: 'Kode lisensi sudah digunakan di perangkat lain.' });
  }

  if (!lic.deviceId) {
    const nowStr = Utilities.formatDate(new Date(), LIC_CONFIG.TIMEZONE, 'yyyy-MM-dd HH:mm:ss');
    sh.getRange(lic.rowNum, 5).setValue(deviceId);
    sh.getRange(lic.rowNum, 10).setValue(nowStr);
  }

  const cfg = getConfigMap_(ss);
  return jsonResp(true, {
    licenseCode: lic.code,
    buyerName: lic.buyerName,
    status: lic.status,
    latestVersion: cfg.latestVersion,
    apkUrl: cfg.apkUrl,
    releaseNote: cfg.releaseNote
  });
}

function handleVerifyLicense_(req) {
  const code = String(req.licenseCode || '').trim().toUpperCase();
  const deviceId = String(req.deviceId || '').trim();
  if (!code || !deviceId) return jsonResp(false, { error: 'Data verifikasi tidak lengkap.' });

  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sh = ss.getSheetByName(LIC_CONFIG.SHEET_LISENSI);
  if (!sh) return jsonResp(false, { error: 'Tab Lisensi tidak ditemukan.' });

  const lic = findLicenseRow_(sh, code);
  if (!lic) return jsonResp(false, { error: 'Kode lisensi tidak valid.' });
  if (lic.status !== 'AKTIF') return jsonResp(false, { status: lic.status, error: 'Lisensi ' + lic.status + '.' });
  if (isExpired_(lic.expired)) return jsonResp(false, { status: 'EXPIRED', error: 'Lisensi kedaluwarsa.' });
  if (lic.deviceId && lic.deviceId !== deviceId) {
    return jsonResp(false, { error: 'Perangkat tidak cocok dengan lisensi terdaftar.' });
  }

  const cfg = getConfigMap_(ss);
  return jsonResp(true, {
    buyerName: lic.buyerName,
    status: lic.status,
    latestVersion: cfg.latestVersion,
    apkUrl: cfg.apkUrl,
    releaseNote: cfg.releaseNote
  });
}

function handleGeminiParseFile_(req) {
  const code = String(req.licenseCode || '').trim().toUpperCase();
  const deviceId = String(req.deviceId || '').trim();
  if (!code || !deviceId) return jsonResp(false, { error: 'Aktifkan lisensi terlebih dahulu untuk memakai AI.' });

  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sh = ss.getSheetByName(LIC_CONFIG.SHEET_LISENSI);
  const lic = sh ? findLicenseRow_(sh, code) : null;
  if (!lic || lic.status !== 'AKTIF' || isExpired_(lic.expired) || (lic.deviceId && lic.deviceId !== deviceId)) {
    return jsonResp(false, { error: 'Lisensi tidak aktif atau tidak cocok dengan perangkat ini.' });
  }

  const today = Utilities.formatDate(new Date(), LIC_CONFIG.TIMEZONE, 'yyyy-MM-dd');
  let usedToday = lic.aiLastDate === today ? lic.aiUsed : 0;
  if (usedToday >= lic.aiQuota) {
    return jsonResp(false, { error: 'Kuota AI harian tercapai (' + lic.aiQuota + '/hari). Coba lagi besok atau impor via Excel/CSV.' });
  }

  const apiKey = PropertiesService.getScriptProperties().getProperty('GEMINI_API_KEY');
  if (!apiKey) {
    return jsonResp(false, { error: 'GEMINI_API_KEY belum diatur di Script Properties server.' });
  }

  const rawBase64 = String(req.base64 || '');
  const cleanB64 = rawBase64.indexOf(',') >= 0 ? rawBase64.split(',')[1] : rawBase64;
  if (!cleanB64) return jsonResp(false, { error: 'Berkas kosong.' });

  const mode = req.mode === 'siswa' ? 'siswa' : 'nilai';
  const promptText = mode === 'siswa'
    ? 'Ekstrak daftar siswa dari gambar/dokumen ini menjadi JSON array murni tanpa markdown: [{"nama":"...","nisn":"...","ortu":"...","wa":"..."}]. Isi "-" jika tidak ada.'
    : 'Ekstrak daftar nilai siswa dari gambar/dokumen ini menjadi JSON array murni tanpa markdown: [{"nama":"...","nilai":85}]. Pastikan nilai berupa angka 0-100.';

  const endpoint = 'https://generativelanguage.googleapis.com/v1beta/models/' + LIC_CONFIG.GEMINI_MODEL + ':generateContent?key=' + encodeURIComponent(apiKey);
  const payload = {
    contents: [{
      parts: [
        { text: promptText },
        { inline_data: { mime_type: req.mimeType || 'image/jpeg', data: cleanB64 } }
      ]
    }],
    generationConfig: { temperature: 0.1 }
  };

  const resp = UrlFetchApp.fetch(endpoint, {
    method: 'post',
    contentType: 'application/json',
    payload: JSON.stringify(payload),
    muteHttpExceptions: true
  });
  const body = JSON.parse(resp.getContentText() || '{}');
  if (resp.getResponseCode() >= 400) {
    return jsonResp(false, { error: (body.error && body.error.message) || 'Gagal memproses Gemini API.' });
  }

  const textOut = (((body.candidates || [])[0] || {}).content && body.candidates[0].content.parts && body.candidates[0].content.parts[0] && body.candidates[0].content.parts[0].text) || '[]';
  const cleaned = textOut.replace(/```json|```/gi, '').trim();
  const rows = JSON.parse(cleaned);

  sh.getRange(lic.rowNum, 8).setValue(usedToday + 1);
  sh.getRange(lic.rowNum, 9).setValue(today);

  return jsonResp(true, { rows: Array.isArray(rows) ? rows : [] });
}

function handleUpdateReleaseConfig_(req) {
  const expectedKey = String(PropertiesService.getScriptProperties().getProperty('ADMIN_RELEASE_KEY') || '').trim();
  const providedKey = String(req.adminKey || '').trim();
  if (!expectedKey || !providedKey || providedKey !== expectedKey) {
    return jsonResp(false, { error: 'Admin key tidak valid atau belum dikonfigurasi.' });
  }

  const version = String(req.version || '').replace(/^v/i, '').trim();
  if (!version) {
    return jsonResp(false, { error: 'Parameter version wajib diisi.' });
  }
  const releaseNote = String(req.releaseNote || '').trim();

  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let sh = ss.getSheetByName(LIC_CONFIG.SHEET_CONFIG);
  if (!sh) {
    sh = ss.insertSheet(LIC_CONFIG.SHEET_CONFIG);
    sh.getRange(1, 1, 1, 2).setValues([['Key', 'Value']]).setFontWeight('bold');
  }

  const upsertConfigRow = (keyName, val) => {
    const vals = sh.getDataRange().getValues();
    for (let i = 1; i < vals.length; i++) {
      if (String(vals[i][0] || '').trim() === keyName) {
        sh.getRange(i + 1, 2).setValue(val);
        return;
      }
    }
    sh.getRange(sh.getLastRow() + 1, 1, 1, 2).setValues([[keyName, val]]);
  };

  upsertConfigRow('Versi_Terbaru', version);
  if (releaseNote) {
    upsertConfigRow('Catatan_Update', releaseNote);
  }

  return jsonResp(true, { version: version });
}

function jsonResp(ok, extra) {
  const payload = Object.assign({ ok: Boolean(ok) }, extra || {});
  return ContentService.createTextOutput(JSON.stringify(payload)).setMimeType(ContentService.MimeType.JSON);
}
