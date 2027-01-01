/**
 * ============================================================================
 * BACKEND SERVER LISENSI & PROXY AI - ASISTEN GURU (APK KOMERSIAL)
 * ============================================================================
 * Pasang di Google Sheet "Lisensi_Asisten_Guru" -> Ekstensi -> Apps Script.
 * Simpan GEMINI_API_KEY di: Setelan Proyek -> Properti Skrip -> GEMINI_API_KEY
 * Deploy sebagai Web App: Jalankan sebagai "Saya (Me)", Akses "Siapa saja (Anyone)".
 * ============================================================================
 */

const INACTIVE_EXPIRE_DAYS = 30;
const MAX_DEVICE_SWAPS_PER_30D = 3;

const LIC_CONFIG = {
  SHEET_LISENSI: 'Lisensi',
  SHEET_CONFIG: 'Config',
  SHEET_TRIAL: 'Trial',
  TIMEZONE: 'Asia/Jakarta',
  DEFAULT_AI_QUOTA: 20,
  DEFAULT_MAX_DEVICE: 1,
  DEFAULT_MAX_SCHOOLS: 3,
  DEFAULT_TRIAL_DAYS: 14,
  DEFAULT_TRIAL_AI_QUOTA: 3,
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
    'Expired', 'AI_Quota_Harian', 'AI_Used_Today', 'AI_Last_Date',
    'Activated_At', 'Max_Device', 'Swap_Log', 'Max_Sekolah'
  ];
  if (shLic.getLastRow() === 0) {
    shLic.getRange(1, 1, 1, licHeaders.length).setValues([licHeaders]).setFontWeight('bold');
    shLic.setFrozenRows(1);
  } else {
    ensureLicenseColumns_(shLic);
  }

  let shCfg = ss.getSheetByName(LIC_CONFIG.SHEET_CONFIG);
  if (!shCfg) shCfg = ss.insertSheet(LIC_CONFIG.SHEET_CONFIG);
  if (shCfg.getLastRow() === 0) {
    shCfg.getRange(1, 1, 6, 2).setValues([
      ['Key', 'Value'],
      ['Versi_Terbaru', '1.0.0'],
      ['Link_APK', ''],
      ['Catatan_Update', 'Rilis perdana Asisten Guru Offline-First'],
      ['Trial_Days', String(LIC_CONFIG.DEFAULT_TRIAL_DAYS)],
      ['Trial_AI_Quota', String(LIC_CONFIG.DEFAULT_TRIAL_AI_QUOTA)]
    ]);
    shCfg.getRange(1, 1, 1, 2).setFontWeight('bold');
  } else {
    ensureConfigDefaults_(shCfg);
  }

  ensureTrialSheet_(ss);

  SpreadsheetApp.getUi().alert('Tab Lisensi, Trial & Config berhasil disiapkan!');
}

function ensureTrialSheet_(ss) {
  let sh = ss.getSheetByName(LIC_CONFIG.SHEET_TRIAL);
  if (!sh) sh = ss.insertSheet(LIC_CONFIG.SHEET_TRIAL);
  const headers = ['Device_ID', 'Device_Label', 'Started_At', 'Expires_At', 'AI_Used', 'Status', 'Converted_Code'];
  if (sh.getLastRow() === 0) {
    sh.getRange(1, 1, 1, headers.length).setValues([headers]).setFontWeight('bold');
    if (typeof sh.setFrozenRows === 'function') sh.setFrozenRows(1);
  }
  return sh;
}

function ensureConfigDefaults_(shCfg) {
  if (!shCfg || shCfg.getLastRow() === 0) return;
  const vals = shCfg.getDataRange().getValues();
  const keys = {};
  for (let i = 1; i < vals.length; i++) {
    const k = String(vals[i][0] || '').trim();
    if (k) keys[k] = true;
  }
  const defaults = [
    ['Trial_Days', String(LIC_CONFIG.DEFAULT_TRIAL_DAYS)],
    ['Trial_AI_Quota', String(LIC_CONFIG.DEFAULT_TRIAL_AI_QUOTA)],
    ['Pengumuman_Aktif', 'TIDAK'],
    ['Pengumuman_Judul', ''],
    ['Pengumuman_Pesan', ''],
    ['Pengumuman_ID', '']
  ];
  for (let i = 0; i < defaults.length; i++) {
    if (!keys[defaults[i][0]]) {
      shCfg.getRange(shCfg.getLastRow() + 1, 1, 1, 2).setValues([defaults[i]]);
    }
  }
}

function ensureLicenseColumns_(sh) {
  if (!sh || sh.getLastRow() === 0) return;
  const h11 = String(sh.getRange(1, 11).getValue() || '').trim();
  const h12 = String(sh.getRange(1, 12).getValue() || '').trim();
  const h13 = String(sh.getRange(1, 13).getValue() || '').trim();
  if (!h11) sh.getRange(1, 11).setValue('Max_Device').setFontWeight('bold');
  if (!h12) sh.getRange(1, 12).setValue('Swap_Log').setFontWeight('bold');
  if (!h13) sh.getRange(1, 13).setValue('Max_Sekolah').setFontWeight('bold');
}

function generateUniqueLicenseCode_(prefix, existingSet) {
  const cleanPrefix = String(prefix || 'AG26').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6) || 'AG26';
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const randBlock = () => {
    let s = '';
    for (let i = 0; i < 4; i++) s += chars.charAt(Math.floor(Math.random() * chars.length));
    return s;
  };
  let code = '';
  let guard = 0;
  do {
    code = cleanPrefix + '-' + randBlock() + '-' + randBlock();
    guard++;
  } while (existingSet && existingSet[code] && guard < 30);
  if (existingSet) existingSet[code] = true;
  return code;
}

function generateBatchCodes() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let sheet = ss.getSheetByName(LIC_CONFIG.SHEET_LISENSI);
  if (!sheet) {
    setupLicenseSheets();
    sheet = ss.getSheetByName(LIC_CONFIG.SHEET_LISENSI);
  } else {
    ensureLicenseColumns_(sheet);
  }
  const existingSet = {};
  const vals = sheet.getDataRange().getValues();
  for (let i = 1; i < vals.length; i++) {
    const c = String(vals[i][0] || '').trim().toUpperCase();
    if (c) existingSet[c] = true;
  }
  const rows = [];
  for (let i = 0; i < 10; i++) {
    const code = generateUniqueLicenseCode_('AG26', existingSet);
    rows.push([code, '', '', 'AKTIF', '', 'SEUMUR_HIDUP', LIC_CONFIG.DEFAULT_AI_QUOTA, 0, '', '', LIC_CONFIG.DEFAULT_MAX_DEVICE, '', LIC_CONFIG.DEFAULT_MAX_SCHOOLS]);
  }
  sheet.getRange(sheet.getLastRow() + 1, 1, rows.length, 13).setValues(rows);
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
  sheet.getRange(row, 12).setValue('');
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
  if (action === 'geminiParseFile') {
    return handleGeminiParseFile_(req);
  }
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(15000)) {
    return jsonResp(false, { error: 'Server sibuk, coba beberapa saat lagi.' });
  }

  try {
    if (action === 'activateLicense') return handleActivateLicense_(req);
    if (action === 'verifyLicense') return handleVerifyLicense_(req);
    if (action === 'replaceLicenseDevice') return handleReplaceLicenseDevice_(req);
    if (action === 'deactivateLicense') return handleDeactivateLicense_(req);
    if (action === 'startTrial') return handleStartTrial_(req);
    if (action === 'verifyTrial') return handleVerifyTrial_(req);
    if (action === 'updateReleaseConfig') return handleUpdateReleaseConfig_(req);
    if (action === 'adminPing') return handleAdminPing_(req);
    if (action === 'adminListLicenses') return handleAdminListLicenses_(req);
    if (action === 'adminCreateLicenses') return handleAdminCreateLicenses_(req);
    if (action === 'adminUpdateLicense') return handleAdminUpdateLicense_(req);
    if (action === 'adminDeleteLicense') return handleAdminDeleteLicense_(req);
    if (action === 'adminListTrials') return handleAdminListTrials_(req);
    if (action === 'adminUpdateTrial') return handleAdminUpdateTrial_(req);
    if (action === 'adminUpdateConfig') return handleAdminUpdateConfig_(req);
    return jsonResp(false, { error: 'Action tidak dikenal: ' + action });
  } catch (err) {
    return jsonResp(false, { error: err.message || 'Kesalahan server.' });
  } finally {
    lock.releaseLock();
  }
}

function getConfigMap_(ss) {
  const sh = ss.getSheetByName(LIC_CONFIG.SHEET_CONFIG);
  const out = {
    latestVersion: '1.0.0',
    apkUrl: '',
    releaseNote: '',
    trialDays: LIC_CONFIG.DEFAULT_TRIAL_DAYS,
    trialAiQuota: LIC_CONFIG.DEFAULT_TRIAL_AI_QUOTA,
    announcementActive: false,
    announcementTitle: '',
    announcementMessage: '',
    announcementId: ''
  };
  if (!sh) return out;
  const vals = sh.getDataRange().getValues();
  for (let i = 1; i < vals.length; i++) {
    const k = String(vals[i][0] || '').trim();
    const v = String(vals[i][1] || '').trim();
    if (k === 'Versi_Terbaru' && v) out.latestVersion = v;
    if (k === 'Link_APK') out.apkUrl = v;
    if (k === 'Catatan_Update') out.releaseNote = v;
    if (k === 'Trial_Days' && v !== '') {
      const n = Number(v);
      if (!isNaN(n) && n >= 1) out.trialDays = Math.min(365, Math.floor(n));
    }
    if (k === 'Trial_AI_Quota' && v !== '') {
      const n = Number(v);
      if (!isNaN(n) && n >= 0) out.trialAiQuota = Math.min(50, Math.floor(n));
    }
    if (k === 'Pengumuman_Aktif') {
      const u = v.toUpperCase();
      out.announcementActive = (u === 'YA' || u === 'TRUE' || u === '1' || u === 'AKTIF');
    }
    if (k === 'Pengumuman_Judul') out.announcementTitle = v;
    if (k === 'Pengumuman_Pesan') out.announcementMessage = v;
    if (k === 'Pengumuman_ID') out.announcementId = v;
  }
  return out;
}

function buildPublicAnnouncement_(cfg) {
  if (!cfg || !cfg.announcementActive) return null;
  const title = String(cfg.announcementTitle || '').trim();
  const message = String(cfg.announcementMessage || '').trim();
  if (!title && !message) return null;
  return {
    id: String(cfg.announcementId || '1').trim() || '1',
    title: title,
    message: message
  };
}

function upsertConfigRow_(sh, keyName, val) {
  const vals = sh.getDataRange().getValues();
  for (let i = 1; i < vals.length; i++) {
    if (String(vals[i][0] || '').trim() === keyName) {
      sh.getRange(i + 1, 2).setValue(val);
      return;
    }
  }
  sh.getRange(sh.getLastRow() + 1, 1, 1, 2).setValues([[keyName, val]]);
}

function parseTrialDateMs_(val) {
  if (!val) return 0;
  if (Object.prototype.toString.call(val) === '[object Date]') {
    const t = val.getTime();
    return isNaN(t) ? 0 : t;
  }
  if (typeof val === 'number' && !isNaN(val)) return val;
  const s = String(val).trim();
  if (!s) return 0;
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) {
    const t = Date.parse(s + 'T23:59:59+07:00');
    return isNaN(t) ? 0 : t;
  }
  return parseTimestampFallback_(s);
}

function findTrialRow_(sh, deviceId) {
  const target = String(deviceId || '').trim();
  if (!target || !sh) return null;
  const vals = sh.getDataRange().getValues();
  for (let i = 1; i < vals.length; i++) {
    const rowDev = String(vals[i][0] || '').trim();
    if (rowDev === target) {
      return {
        rowNum: i + 1,
        deviceId: rowDev,
        deviceLabel: String(vals[i][1] || '').trim() || 'Perangkat',
        startedAtStr: String(vals[i][2] || '').trim(),
        startedAtMs: parseTrialDateMs_(vals[i][2]),
        expiresAtStr: String(vals[i][3] || '').trim(),
        expiresAtMs: parseTrialDateMs_(vals[i][3]),
        aiUsed: Math.max(0, Number(vals[i][4]) || 0),
        status: String(vals[i][5] || '').trim().toUpperCase() || 'AKTIF',
        convertedCode: String(vals[i][6] || '').trim()
      };
    }
  }
  return null;
}

function markTrialConverted_(ss, deviceId, licenseCode) {
  const sh = ss.getSheetByName(LIC_CONFIG.SHEET_TRIAL);
  if (!sh) return;
  const existing = findTrialRow_(sh, deviceId);
  if (!existing) return;
  sh.getRange(existing.rowNum, 6).setValue('CONVERTED');
  sh.getRange(existing.rowNum, 7).setValue(String(licenseCode || '').trim().toUpperCase());
}

function findLicenseRow_(sh, codeInput) {
  const target = String(codeInput || '').trim().toUpperCase();
  if (!target) return null;
  const vals = sh.getDataRange().getValues();
  for (let i = 1; i < vals.length; i++) {
    const rowCode = String(vals[i][0] || '').trim().toUpperCase();
    if (rowCode === target) {
      const maxDevRaw = Number(vals[i][10]);
      const maxSchRaw = Number(vals[i][12]);
      return {
        rowNum: i + 1,
        code: rowCode,
        buyerName: String(vals[i][1] || '').trim(),
        wa: String(vals[i][2] || '').trim(),
        status: String(vals[i][3] || '').trim().toUpperCase(),
        deviceIdRaw: String(vals[i][4] || '').trim(),
        expired: String(vals[i][5] || '').trim(),
        aiQuota: Number(vals[i][6]) || LIC_CONFIG.DEFAULT_AI_QUOTA,
        aiUsed: Number(vals[i][7]) || 0,
        aiLastDate: String(vals[i][8] || '').trim(),
        activatedAt: String(vals[i][9] || '').trim(),
        maxDevice: (!isNaN(maxDevRaw) && maxDevRaw >= 1) ? Math.floor(maxDevRaw) : LIC_CONFIG.DEFAULT_MAX_DEVICE,
        swapLogRaw: String(vals[i][11] || '').trim(),
        maxSchools: (!isNaN(maxSchRaw) && maxSchRaw >= 1) ? Math.min(20, Math.floor(maxSchRaw)) : LIC_CONFIG.DEFAULT_MAX_SCHOOLS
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

function parseTimestampFallback_(strVal) {
  if (!strVal) return 0;
  const s = String(strVal).trim();
  const isoTry = Date.parse(s.replace(' ', 'T') + (s.indexOf('T') < 0 ? '+07:00' : ''));
  return !isNaN(isoTry) ? isoTry : 0;
}

function parseActiveDevices_(rawCell, fallbackActivatedStr, nowMs) {
  const tsNow = nowMs || Date.now();
  const raw = String(rawCell || '').trim();
  if (!raw) return [];

  if (raw.charAt(0) === '[') {
    try {
      const arr = JSON.parse(raw);
      if (Array.isArray(arr)) {
        const seen = {};
        const out = [];
        for (let i = 0; i < arr.length; i++) {
          const item = arr[i];
          if (!item || typeof item !== 'object') continue;
          const id = String(item.id || '').trim();
          if (!id || seen[id]) continue;
          seen[id] = true;
          out.push({
            id: id,
            label: String(item.label || 'Perangkat').trim() || 'Perangkat',
            lastSeenAt: Number(item.lastSeenAt) || tsNow,
            activatedAt: Number(item.activatedAt) || tsNow
          });
        }
        return out;
      }
    } catch (e) {}
  }

  // Backward-compatible legacy string IDs separated by comma, semicolon, or newline
  const parts = raw.split(/[,;\r\n]+/);
  const legacyActMs = parseTimestampFallback_(fallbackActivatedStr) || tsNow;
  const seen = {};
  const legacyOut = [];
  for (let i = 0; i < parts.length; i++) {
    const id = String(parts[i] || '').trim();
    if (!id || seen[id]) continue;
    seen[id] = true;
    legacyOut.push({
      id: id,
      label: 'Perangkat Terdaftar',
      lastSeenAt: tsNow,
      activatedAt: legacyActMs
    });
  }
  return legacyOut;
}

function pruneExpiredDevices_(devices, nowMs) {
  const cutoff = (nowMs || Date.now()) - INACTIVE_EXPIRE_DAYS * 24 * 60 * 60 * 1000;
  return (devices || []).filter(function (d) {
    return (Number(d.lastSeenAt) || 0) >= cutoff;
  });
}

function parseSwapLog_(rawCell, nowMs) {
  const cutoff = (nowMs || Date.now()) - 30 * 24 * 60 * 60 * 1000;
  const raw = String(rawCell || '').trim();
  if (!raw) return [];
  let arr = [];
  if (raw.charAt(0) === '[') {
    try {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) arr = parsed;
    } catch (e) {}
  } else {
    arr = raw.split(/[,;\s]+/);
  }
  return arr
    .map(function (v) { return Number(v) || 0; })
    .filter(function (ts) { return ts >= cutoff; });
}

function getSwapsRemaining_(swapLog) {
  return Math.max(0, MAX_DEVICE_SWAPS_PER_30D - (swapLog ? swapLog.length : 0));
}

function writeActiveDevicesCell_(sh, rowNum, devices) {
  const val = devices && devices.length ? JSON.stringify(devices) : '';
  sh.getRange(rowNum, 5).setValue(val);
}

function makeDeviceSlotKey_(code, deviceId) {
  const bytes = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, 'SLOT:' + String(code || '') + ':' + String(deviceId || ''));
  let hex = '';
  for (let i = 0; i < bytes.length; i++) {
    const v = (bytes[i] + 256) % 256;
    hex += (v < 16 ? '0' : '') + v.toString(16);
  }
  return hex.slice(0, 16);
}

function formatPublicDevices_(devices, code) {
  return (devices || []).map(function (d) {
    return {
      id: code ? makeDeviceSlotKey_(code, d.id) : d.id,
      label: d.label || 'Perangkat',
      lastSeenAt: Number(d.lastSeenAt) || 0
    };
  });
}

function handleActivateLicense_(req) {
  const code = String(req.licenseCode || '').trim().toUpperCase();
  const deviceId = String(req.deviceId || '').trim();
  const deviceLabel = String(req.deviceLabel || '').trim() || 'Perangkat';
  if (!code || !deviceId) return jsonResp(false, { error: 'Kode lisensi dan ID Perangkat wajib diisi.' });

  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sh = ss.getSheetByName(LIC_CONFIG.SHEET_LISENSI);
  if (!sh) return jsonResp(false, { error: 'Tab Lisensi belum disiapkan.' });

  const lic = findLicenseRow_(sh, code);
  if (!lic) return jsonResp(false, { error: 'Kode lisensi tidak ditemukan.' });
  if (lic.status !== 'AKTIF') return jsonResp(false, { error: 'Kode lisensi berstatus ' + (lic.status || 'NONAKTIF') + '.' });
  if (isExpired_(lic.expired)) return jsonResp(false, { error: 'Masa berlaku lisensi telah berakhir (' + lic.expired + ').' });

  const nowMs = Date.now();
  const nowStr = Utilities.formatDate(new Date(nowMs), LIC_CONFIG.TIMEZONE, 'yyyy-MM-dd HH:mm:ss');
  let devices = parseActiveDevices_(lic.deviceIdRaw, lic.activatedAt, nowMs);

  let existingIdx = -1;
  for (let i = 0; i < devices.length; i++) {
    if (devices[i].id === deviceId) {
      existingIdx = i;
      break;
    }
  }

  if (existingIdx >= 0) {
    devices[existingIdx].lastSeenAt = nowMs;
    if (deviceLabel && deviceLabel !== 'Perangkat') {
      devices[existingIdx].label = deviceLabel;
    }
    writeActiveDevicesCell_(sh, lic.rowNum, devices);
    if (!lic.activatedAt) sh.getRange(lic.rowNum, 10).setValue(nowStr);
  } else {
    const beforePruneLen = devices.length;
    devices = pruneExpiredDevices_(devices, nowMs);
    if (devices.length !== beforePruneLen) {
      writeActiveDevicesCell_(sh, lic.rowNum, devices);
    }

    if (devices.length >= lic.maxDevice) {
      const swapLog = parseSwapLog_(lic.swapLogRaw, nowMs);
      return jsonResp(false, {
        code: 'DEVICE_LIMIT_REACHED',
        error: 'Kuota perangkat aktif penuh.',
        devices: formatPublicDevices_(devices, lic.code),
        maxDevice: lic.maxDevice,
        swapsRemaining: getSwapsRemaining_(swapLog)
      });
    }

    devices.push({
      id: deviceId,
      label: deviceLabel,
      lastSeenAt: nowMs,
      activatedAt: nowMs
    });
    writeActiveDevicesCell_(sh, lic.rowNum, devices);
    if (!lic.activatedAt) sh.getRange(lic.rowNum, 10).setValue(nowStr);
  }

  markTrialConverted_(ss, deviceId, lic.code);

  const cfg = getConfigMap_(ss);
  return jsonResp(true, {
    licenseCode: lic.code,
    buyerName: lic.buyerName,
    status: lic.status,
    maxDevice: lic.maxDevice,
    maxSchools: lic.maxSchools,
    activeCount: devices.length,
    latestVersion: cfg.latestVersion,
    apkUrl: cfg.apkUrl,
    releaseNote: cfg.releaseNote,
    announcement: buildPublicAnnouncement_(cfg)
  });
}

function handleVerifyLicense_(req) {
  const code = String(req.licenseCode || '').trim().toUpperCase();
  const deviceId = String(req.deviceId || '').trim();
  const deviceLabel = String(req.deviceLabel || '').trim();
  if (!code || !deviceId) return jsonResp(false, { error: 'Data verifikasi tidak lengkap.' });

  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sh = ss.getSheetByName(LIC_CONFIG.SHEET_LISENSI);
  if (!sh) return jsonResp(false, { error: 'Tab Lisensi tidak ditemukan.' });

  const lic = findLicenseRow_(sh, code);
  if (!lic) return jsonResp(false, { error: 'Kode lisensi tidak valid.' });
  if (lic.status !== 'AKTIF') return jsonResp(false, { status: lic.status, error: 'Lisensi ' + lic.status + '.' });
  if (isExpired_(lic.expired)) return jsonResp(false, { status: 'EXPIRED', error: 'Lisensi kedaluwarsa.' });

  const nowMs = Date.now();
  const devices = parseActiveDevices_(lic.deviceIdRaw, lic.activatedAt, nowMs);
  let foundIdx = -1;
  for (let i = 0; i < devices.length; i++) {
    if (devices[i].id === deviceId) {
      foundIdx = i;
      break;
    }
  }

  if (foundIdx < 0) {
    return jsonResp(false, {
      code: 'DEVICE_REPLACED',
      error: 'Lisensi telah dipindahkan ke perangkat lain.'
    });
  }

  const prevLastSeen = Number(devices[foundIdx].lastSeenAt) || 0;
  const labelChanged = Boolean(deviceLabel && deviceLabel !== devices[foundIdx].label);
  if ((nowMs - prevLastSeen) > 86400000 || labelChanged) {
    devices[foundIdx].lastSeenAt = nowMs;
    if (deviceLabel) devices[foundIdx].label = deviceLabel;
    writeActiveDevicesCell_(sh, lic.rowNum, devices);
  }

  const cfg = getConfigMap_(ss);
  return jsonResp(true, {
    buyerName: lic.buyerName,
    status: lic.status,
    maxDevice: lic.maxDevice,
    maxSchools: lic.maxSchools,
    activeCount: devices.length,
    activeDeviceIds: devices.map(function (d) { return d.id; }),
    latestVersion: cfg.latestVersion,
    apkUrl: cfg.apkUrl,
    releaseNote: cfg.releaseNote,
    announcement: buildPublicAnnouncement_(cfg)
  });
}

function handleReplaceLicenseDevice_(req) {
  const code = String(req.licenseCode || '').trim().toUpperCase();
  const deviceId = String(req.deviceId || '').trim();
  const deviceLabel = String(req.deviceLabel || '').trim() || 'Perangkat';
  const replaceDeviceId = String(req.replaceDeviceId || '').trim();
  if (!code || !deviceId || !replaceDeviceId) {
    return jsonResp(false, { error: 'Kode lisensi, ID perangkat baru, dan perangkat lama wajib diisi.' });
  }

  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sh = ss.getSheetByName(LIC_CONFIG.SHEET_LISENSI);
  if (!sh) return jsonResp(false, { error: 'Tab Lisensi belum disiapkan.' });
  ensureLicenseColumns_(sh);

  const lic = findLicenseRow_(sh, code);
  if (!lic) return jsonResp(false, { error: 'Kode lisensi tidak ditemukan.' });
  if (lic.status !== 'AKTIF') return jsonResp(false, { error: 'Kode lisensi berstatus ' + (lic.status || 'NONAKTIF') + '.' });
  if (isExpired_(lic.expired)) return jsonResp(false, { error: 'Masa berlaku lisensi telah berakhir (' + lic.expired + ').' });

  const nowMs = Date.now();
  const nowStr = Utilities.formatDate(new Date(nowMs), LIC_CONFIG.TIMEZONE, 'yyyy-MM-dd HH:mm:ss');
  const swapLog = parseSwapLog_(lic.swapLogRaw, nowMs);
  if (swapLog.length >= MAX_DEVICE_SWAPS_PER_30D) {
    return jsonResp(false, {
      code: 'SWAP_LIMIT_REACHED',
      error: 'Batas pindah perangkat mandiri (' + MAX_DEVICE_SWAPS_PER_30D + 'x dalam 30 hari) telah tercapai. Hubungi admin untuk bantuan.',
      swapsRemaining: 0
    });
  }

  let devices = pruneExpiredDevices_(parseActiveDevices_(lic.deviceIdRaw, lic.activatedAt, nowMs), nowMs);
  const matchesTarget = function (d) {
    return d.id === replaceDeviceId || makeDeviceSlotKey_(code, d.id) === replaceDeviceId;
  };
  const replacedExists = devices.some(matchesTarget);
  devices = devices.filter(function (d) { return !matchesTarget(d) && d.id !== deviceId; });

  if (!replacedExists && devices.length >= lic.maxDevice) {
    return jsonResp(false, {
      code: 'DEVICE_LIMIT_REACHED',
      error: 'Daftar perangkat berubah. Pilih kembali perangkat yang ingin diganti.',
      devices: formatPublicDevices_(devices, lic.code),
      maxDevice: lic.maxDevice,
      swapsRemaining: getSwapsRemaining_(swapLog)
    });
  }

  devices.push({
    id: deviceId,
    label: deviceLabel,
    lastSeenAt: nowMs,
    activatedAt: nowMs
  });

  swapLog.push(nowMs);
  writeActiveDevicesCell_(sh, lic.rowNum, devices);
  sh.getRange(lic.rowNum, 12).setValue(JSON.stringify(swapLog));
  if (!lic.activatedAt) sh.getRange(lic.rowNum, 10).setValue(nowStr);

  markTrialConverted_(ss, deviceId, lic.code);

  const cfg = getConfigMap_(ss);
  return jsonResp(true, {
    licenseCode: lic.code,
    buyerName: lic.buyerName,
    status: lic.status,
    maxDevice: lic.maxDevice,
    maxSchools: lic.maxSchools,
    activeCount: devices.length,
    swapsRemaining: getSwapsRemaining_(swapLog),
    latestVersion: cfg.latestVersion,
    apkUrl: cfg.apkUrl,
    releaseNote: cfg.releaseNote,
    announcement: buildPublicAnnouncement_(cfg)
  });
}

function handleDeactivateLicense_(req) {
  const code = String(req.licenseCode || '').trim().toUpperCase();
  const deviceId = String(req.deviceId || '').trim();
  if (!code || !deviceId) {
    return jsonResp(false, { error: 'Kode lisensi dan ID Perangkat wajib diisi.' });
  }

  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sh = ss.getSheetByName(LIC_CONFIG.SHEET_LISENSI);
  if (!sh) return jsonResp(false, { error: 'Tab Lisensi belum disiapkan.' });
  ensureLicenseColumns_(sh);

  const lic = findLicenseRow_(sh, code);
  if (!lic) return jsonResp(false, { error: 'Kode lisensi tidak ditemukan.' });

  const nowMs = Date.now();
  const parsedDevices = parseActiveDevices_(lic.deviceIdRaw, lic.activatedAt, nowMs);
  const wasActive = parsedDevices.some(function (d) { return d.id === deviceId; });
  const swapLog = parseSwapLog_(lic.swapLogRaw, nowMs);
  if (wasActive && swapLog.length >= MAX_DEVICE_SWAPS_PER_30D) {
    return jsonResp(false, {
      code: 'SWAP_LIMIT_REACHED',
      error: 'Batas pindah atau lepas perangkat mandiri (' + MAX_DEVICE_SWAPS_PER_30D + 'x dalam 30 hari) telah tercapai. Hubungi admin untuk bantuan.',
      swapsRemaining: 0
    });
  }

  const devices = parsedDevices.filter(function (d) {
    return d.id !== deviceId;
  });
  writeActiveDevicesCell_(sh, lic.rowNum, devices);
  if (wasActive) {
    swapLog.push(nowMs);
    sh.getRange(lic.rowNum, 12).setValue(JSON.stringify(swapLog));
  }

  return jsonResp(true, {
    licenseCode: lic.code,
    activeCount: devices.length,
    maxDevice: lic.maxDevice,
    swapsRemaining: getSwapsRemaining_(swapLog)
  });
}

function handleStartTrial_(req) {
  const deviceId = String(req.deviceId || '').trim();
  const deviceLabel = String(req.deviceLabel || '').trim() || 'Perangkat';
  if (!deviceId || deviceId.length < 4) {
    return jsonResp(false, { error: 'ID Perangkat tidak valid untuk uji coba.' });
  }

  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sh = ensureTrialSheet_(ss);
  const cfg = getConfigMap_(ss);
  const nowMs = Date.now();
  const existing = findTrialRow_(sh, deviceId);

  if (existing) {
    if (existing.status === 'BLOKIR') {
      return jsonResp(false, {
        code: 'TRIAL_BLOCKED',
        error: 'Uji coba tidak tersedia untuk perangkat ini.'
      });
    }
    if (existing.status === 'CONVERTED') {
      return jsonResp(false, {
        code: 'TRIAL_EXPIRED',
        serverNow: nowMs,
        trialStartedAt: existing.startedAtMs,
        trialExpiresAt: existing.expiresAtMs,
        error: 'Masa uji coba pada perangkat ini telah selesai. Silakan masukkan kode lisensi Anda.'
      });
    }
    if (existing.status === 'EXPIRED' || (existing.expiresAtMs > 0 && nowMs >= existing.expiresAtMs)) {
      if (existing.status !== 'EXPIRED') {
        sh.getRange(existing.rowNum, 6).setValue('EXPIRED');
      }
      return jsonResp(false, {
        code: 'TRIAL_EXPIRED',
        serverNow: nowMs,
        trialStartedAt: existing.startedAtMs,
        trialExpiresAt: existing.expiresAtMs,
        error: 'Masa uji coba gratis pada perangkat ini telah berakhir.'
      });
    }

    if (deviceLabel !== 'Perangkat' && deviceLabel !== existing.deviceLabel) {
      sh.getRange(existing.rowNum, 2).setValue(deviceLabel);
    }

    return jsonResp(true, {
      isTrial: true,
      resumed: true,
      status: 'AKTIF',
      trialStartedAt: existing.startedAtMs,
      trialExpiresAt: existing.expiresAtMs,
      serverNow: nowMs,
      trialDays: cfg.trialDays,
      aiQuota: cfg.trialAiQuota,
      aiUsed: existing.aiUsed,
      maxSchools: 1,
      latestVersion: cfg.latestVersion,
      apkUrl: cfg.apkUrl,
      releaseNote: cfg.releaseNote,
      announcement: buildPublicAnnouncement_(cfg)
    });
  }

  const expiresAtMs = nowMs + cfg.trialDays * 24 * 60 * 60 * 1000;
  const startedStr = Utilities.formatDate(new Date(nowMs), LIC_CONFIG.TIMEZONE, 'yyyy-MM-dd HH:mm:ss');
  const expiresStr = Utilities.formatDate(new Date(expiresAtMs), LIC_CONFIG.TIMEZONE, 'yyyy-MM-dd HH:mm:ss');
  const nextRow = sh.getLastRow() + 1;
  const range = sh.getRange(nextRow, 1, 1, 7);
  range.setValues([[deviceId, deviceLabel, startedStr, expiresStr, 0, 'AKTIF', '']]);
  if (typeof sh.getRange(nextRow, 3, 1, 2).setNumberFormat === 'function') {
    sh.getRange(nextRow, 3, 1, 2).setNumberFormat('@');
  }

  return jsonResp(true, {
    isTrial: true,
    resumed: false,
    status: 'AKTIF',
    trialStartedAt: nowMs,
    trialExpiresAt: expiresAtMs,
    serverNow: nowMs,
    trialDays: cfg.trialDays,
    aiQuota: cfg.trialAiQuota,
    aiUsed: 0,
    maxSchools: 1,
    latestVersion: cfg.latestVersion,
    apkUrl: cfg.apkUrl,
    releaseNote: cfg.releaseNote,
    announcement: buildPublicAnnouncement_(cfg)
  });
}

function handleVerifyTrial_(req) {
  const deviceId = String(req.deviceId || '').trim();
  const deviceLabel = String(req.deviceLabel || '').trim();
  if (!deviceId) {
    return jsonResp(false, { error: 'Data verifikasi uji coba tidak lengkap.' });
  }

  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sh = ss.getSheetByName(LIC_CONFIG.SHEET_TRIAL);
  const existing = sh ? findTrialRow_(sh, deviceId) : null;
  if (!existing) {
    return jsonResp(false, {
      code: 'TRIAL_NOT_FOUND',
      error: 'Data uji coba tidak ditemukan.'
    });
  }

  const nowMs = Date.now();
  if (existing.status === 'BLOKIR') {
    return jsonResp(false, {
      code: 'TRIAL_BLOCKED',
      error: 'Akses uji coba perangkat ini dinonaktifkan.'
    });
  }
  if (existing.status === 'CONVERTED' || existing.status === 'EXPIRED' || (existing.expiresAtMs > 0 && nowMs >= existing.expiresAtMs)) {
    if (existing.status === 'AKTIF') {
      sh.getRange(existing.rowNum, 6).setValue('EXPIRED');
    }
    return jsonResp(false, {
      code: 'TRIAL_EXPIRED',
      serverNow: nowMs,
      trialStartedAt: existing.startedAtMs,
      trialExpiresAt: existing.expiresAtMs,
      error: 'Masa uji coba gratis telah berakhir.'
    });
  }

  if (deviceLabel && deviceLabel !== existing.deviceLabel) {
    sh.getRange(existing.rowNum, 2).setValue(deviceLabel);
  }

  const cfg = getConfigMap_(ss);
  return jsonResp(true, {
    isTrial: true,
    status: 'AKTIF',
    trialStartedAt: existing.startedAtMs,
    trialExpiresAt: existing.expiresAtMs,
    serverNow: nowMs,
    trialDays: cfg.trialDays,
    aiQuota: cfg.trialAiQuota,
    aiUsed: existing.aiUsed,
    maxSchools: 1,
    latestVersion: cfg.latestVersion,
    apkUrl: cfg.apkUrl,
    releaseNote: cfg.releaseNote,
    announcement: buildPublicAnnouncement_(cfg)
  });
}

function handleGeminiParseFile_(req) {
  const code = String(req.licenseCode || '').trim().toUpperCase();
  const deviceId = String(req.deviceId || '').trim();
  const isTrialMode = !code && Boolean(req.isTrial);
  if (!deviceId || (!code && !isTrialMode)) {
    return jsonResp(false, { error: 'Aktifkan lisensi atau mulai uji coba terlebih dahulu untuk memakai AI.' });
  }

  const allowedMimes = ['image/jpeg', 'image/png', 'image/webp', 'application/pdf'];
  const mimeType = String(req.mimeType || 'image/jpeg').trim().toLowerCase();
  if (allowedMimes.indexOf(mimeType) < 0) {
    return jsonResp(false, { error: 'Format berkas tidak didukung AI. Gunakan JPG, PNG, WebP, atau PDF.' });
  }

  const rawBase64 = String(req.base64 || '');
  const cleanB64 = rawBase64.indexOf(',') >= 0 ? rawBase64.split(',')[1] : rawBase64;
  if (!cleanB64) return jsonResp(false, { error: 'Berkas kosong.' });
  if (cleanB64.length > 5600000) {
    return jsonResp(false, { error: 'Ukuran berkas terlalu besar (maksimal ~4 MB).' });
  }

  const apiKey = PropertiesService.getScriptProperties().getProperty('GEMINI_API_KEY');
  if (!apiKey) {
    return jsonResp(false, { error: 'GEMINI_API_KEY belum diatur di Script Properties server.' });
  }

  const today = Utilities.formatDate(new Date(), LIC_CONFIG.TIMEZONE, 'yyyy-MM-dd');
  let rowNum = 0;
  let reservedUsed = 0;
  let reservedQuota = 0;
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(10000)) {
    return jsonResp(false, { error: 'Server sibuk, coba beberapa saat lagi.' });
  }
  try {
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    if (isTrialMode) {
      const shTrial = ss.getSheetByName(LIC_CONFIG.SHEET_TRIAL);
      const trial = shTrial ? findTrialRow_(shTrial, deviceId) : null;
      const nowMs = Date.now();
      if (!trial || trial.status !== 'AKTIF' || (trial.expiresAtMs > 0 && nowMs >= trial.expiresAtMs)) {
        return jsonResp(false, { error: 'Masa uji coba tidak aktif atau telah berakhir.' });
      }
      const cfg = getConfigMap_(ss);
      const trialAiQuota = cfg.trialAiQuota;
      if (trialAiQuota <= 0) {
        return jsonResp(false, { error: 'Fitur Impor Foto/PDF AI tersedia setelah aktivasi lisensi.' });
      }
      if (trial.aiUsed >= trialAiQuota) {
        return jsonResp(false, { error: 'Jatah Impor AI masa uji coba (' + trialAiQuota + 'x) telah habis. Masukkan kode lisensi untuk kuota harian atau impor lewat Excel/CSV.' });
      }
      rowNum = trial.rowNum;
      reservedUsed = trial.aiUsed + 1;
      reservedQuota = trialAiQuota;
      shTrial.getRange(rowNum, 5).setValue(reservedUsed);
    } else {
      const sh = ss.getSheetByName(LIC_CONFIG.SHEET_LISENSI);
      const lic = sh ? findLicenseRow_(sh, code) : null;
      const activeDevices = lic ? parseActiveDevices_(lic.deviceIdRaw, lic.activatedAt, Date.now()) : [];
      const isDeviceAllowed = activeDevices.some(function (d) { return d.id === deviceId; });
      if (!lic || lic.status !== 'AKTIF' || isExpired_(lic.expired) || !isDeviceAllowed) {
        return jsonResp(false, { error: 'Lisensi tidak aktif atau tidak terdaftar pada perangkat ini.' });
      }
      const usedToday = lic.aiLastDate === today ? lic.aiUsed : 0;
      if (usedToday >= lic.aiQuota) {
        return jsonResp(false, { error: 'Kuota AI harian tercapai (' + lic.aiQuota + '/hari). Coba lagi besok atau impor via Excel/CSV.' });
      }
      rowNum = lic.rowNum;
      reservedUsed = usedToday + 1;
      reservedQuota = lic.aiQuota;
      sh.getRange(rowNum, 8).setValue(reservedUsed);
      sh.getRange(rowNum, 9).setValue(today);
    }
  } finally {
    lock.releaseLock();
  }

  const refundAiQuota_ = function () {
    const refundLock = LockService.getScriptLock();
    if (!refundLock.tryLock(5000)) return;
    try {
      const ss2 = SpreadsheetApp.getActiveSpreadsheet();
      if (isTrialMode) {
        const shT = ss2.getSheetByName(LIC_CONFIG.SHEET_TRIAL);
        if (shT && rowNum > 0) {
          const curUsed = Number(shT.getRange(rowNum, 5).getValue()) || 0;
          if (curUsed > 0) shT.getRange(rowNum, 5).setValue(curUsed - 1);
        }
      } else {
        const sh2 = ss2.getSheetByName(LIC_CONFIG.SHEET_LISENSI);
        if (sh2 && rowNum > 0) {
          const curUsed = Number(sh2.getRange(rowNum, 8).getValue()) || 0;
          if (curUsed > 0) sh2.getRange(rowNum, 8).setValue(curUsed - 1);
        }
      }
    } catch (e) {} finally {
      refundLock.releaseLock();
    }
  };

  const mode = req.mode === 'siswa' ? 'siswa' : 'nilai';
  const promptText = mode === 'siswa'
    ? 'Ekstrak daftar siswa dari gambar/dokumen ini menjadi JSON array murni tanpa markdown: [{"nama":"...","nisn":"...","ortu":"...","wa":"..."}]. Isi "-" jika tidak ada.'
    : 'Ekstrak daftar nilai siswa dari gambar/dokumen ini menjadi JSON array murni tanpa markdown: [{"nama":"...","nilai":85}]. Pastikan nilai berupa angka 0-100.';

  const endpoint = 'https://generativelanguage.googleapis.com/v1beta/models/' + LIC_CONFIG.GEMINI_MODEL + ':generateContent?key=' + encodeURIComponent(apiKey);
  const payload = {
    contents: [{
      parts: [
        { text: promptText },
        { inline_data: { mime_type: mimeType, data: cleanB64 } }
      ]
    }],
    generationConfig: { temperature: 0.1 }
  };

  try {
    const resp = UrlFetchApp.fetch(endpoint, {
      method: 'post',
      contentType: 'application/json',
      payload: JSON.stringify(payload),
      muteHttpExceptions: true
    });
    const body = JSON.parse(resp.getContentText() || '{}');
    if (resp.getResponseCode() >= 400) {
      refundAiQuota_();
      return jsonResp(false, { error: (body.error && body.error.message) || 'Gagal memproses Gemini API.' });
    }

    const textOut = (((body.candidates || [])[0] || {}).content && body.candidates[0].content.parts && body.candidates[0].content.parts[0] && body.candidates[0].content.parts[0].text) || '[]';
    const cleaned = textOut.replace(/```json|```/gi, '').trim();
    const sIdx = cleaned.indexOf('[');
    const eIdx = cleaned.lastIndexOf(']');
    const jsonSlice = (sIdx >= 0 && eIdx > sIdx) ? cleaned.slice(sIdx, eIdx + 1) : cleaned;
    const rows = JSON.parse(jsonSlice);
    return jsonResp(true, {
      rows: Array.isArray(rows) ? rows : [],
      aiUsed: reservedUsed,
      aiQuota: reservedQuota
    });
  } catch (err) {
    refundAiQuota_();
    return jsonResp(false, { error: 'Gagal membaca hasil AI dari berkas tersebut. Coba foto lebih jelas atau impor Excel/CSV.' });
  }
}

function safeEqualStr_(a, b) {
  const sa = String(a || '');
  const sb = String(b || '');
  if (!sa || !sb || sa.length !== sb.length) return false;
  let diff = 0;
  for (let i = 0; i < sa.length; i++) {
    diff |= sa.charCodeAt(i) ^ sb.charCodeAt(i);
  }
  return diff === 0;
}

function verifyAdminKey_(req) {
  const props = PropertiesService.getScriptProperties();
  const relKey = String(props.getProperty('ADMIN_RELEASE_KEY') || '').trim();
  const panelKey = String(props.getProperty('ADMIN_PANEL_KEY') || '').trim();
  const provided = String((req && req.adminKey) || '').trim();
  if (!provided || (!relKey && !panelKey)) {
    return jsonResp(false, {
      code: 'UNAUTHORIZED',
      error: 'Kunci admin tidak valid atau belum diatur di Properti Skrip.'
    });
  }
  const okRel = relKey ? safeEqualStr_(provided, relKey) : false;
  const okPanel = panelKey ? safeEqualStr_(provided, panelKey) : false;
  if (!okRel && !okPanel) {
    return jsonResp(false, {
      code: 'UNAUTHORIZED',
      error: 'Kunci admin tidak valid.'
    });
  }
  return null;
}

function ensureConfigSheet_(ss) {
  let sh = ss.getSheetByName(LIC_CONFIG.SHEET_CONFIG);
  if (!sh) {
    sh = ss.insertSheet(LIC_CONFIG.SHEET_CONFIG);
    sh.getRange(1, 1, 1, 2).setValues([['Key', 'Value']]).setFontWeight('bold');
  }
  return sh;
}

function handleAdminPing_(req) {
  const authErr = verifyAdminKey_(req);
  if (authErr) return authErr;
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  return jsonResp(true, { config: getConfigMap_(ss) });
}

function handleAdminListLicenses_(req) {
  const authErr = verifyAdminKey_(req);
  if (authErr) return authErr;
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sh = ss.getSheetByName(LIC_CONFIG.SHEET_LISENSI);
  const summary = { total: 0, unused: 0, active: 0, expired: 0, blocked: 0 };
  if (!sh || sh.getLastRow() <= 1) {
    return jsonResp(true, { summary: summary, items: [] });
  }
  const vals = sh.getDataRange().getValues();
  const nowMs = Date.now();
  const items = [];
  for (let i = 1; i < vals.length; i++) {
    const code = String(vals[i][0] || '').trim().toUpperCase();
    if (!code) continue;
    const buyerName = String(vals[i][1] || '').trim();
    const wa = String(vals[i][2] || '').trim();
    const status = String(vals[i][3] || '').trim().toUpperCase() || 'AKTIF';
    const deviceIdRaw = String(vals[i][4] || '').trim();
    const expired = String(vals[i][5] || '').trim() || 'SEUMUR_HIDUP';
    const aiQuota = Number(vals[i][6]) || LIC_CONFIG.DEFAULT_AI_QUOTA;
    const aiUsed = Number(vals[i][7]) || 0;
    const aiLastDate = String(vals[i][8] || '').trim();
    const activatedAt = String(vals[i][9] || '').trim();
    const maxDevRaw = Number(vals[i][10]);
    const swapLogRaw = String(vals[i][11] || '').trim();
    const maxSchRaw = Number(vals[i][12]);
    const maxDevice = (!isNaN(maxDevRaw) && maxDevRaw >= 1) ? Math.floor(maxDevRaw) : LIC_CONFIG.DEFAULT_MAX_DEVICE;
    const maxSchools = (!isNaN(maxSchRaw) && maxSchRaw >= 1) ? Math.min(20, Math.floor(maxSchRaw)) : LIC_CONFIG.DEFAULT_MAX_SCHOOLS;
    const devices = parseActiveDevices_(deviceIdRaw, activatedAt, nowMs);
    const swapLog = parseSwapLog_(swapLogRaw, nowMs);
    const expFlag = isExpired_(expired);

    summary.total++;
    if (status !== 'AKTIF') summary.blocked++;
    else if (expFlag) summary.expired++;
    else if (devices.length > 0) summary.active++;
    else summary.unused++;

    items.push({
      code: code,
      buyerName: buyerName,
      wa: wa,
      status: status,
      activeCount: devices.length,
      maxDevice: maxDevice,
      maxSchools: maxSchools,
      devices: formatPublicDevices_(devices, code),
      expired: expired,
      isExpired: expFlag,
      aiQuota: aiQuota,
      aiUsed: aiUsed,
      aiLastDate: aiLastDate,
      activatedAt: activatedAt,
      swapsUsed: swapLog.length
    });
  }
  items.reverse();
  return jsonResp(true, { summary: summary, items: items });
}

function handleAdminCreateLicenses_(req) {
  const authErr = verifyAdminKey_(req);
  if (authErr) return authErr;
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let sh = ss.getSheetByName(LIC_CONFIG.SHEET_LISENSI);
  if (!sh) {
    setupLicenseSheets();
    sh = ss.getSheetByName(LIC_CONFIG.SHEET_LISENSI);
  } else {
    ensureLicenseColumns_(sh);
  }

  const count = Math.min(20, Math.max(1, Math.floor(Number(req.count) || 1)));
  const prefix = String(req.prefix || 'AG26').trim();
  const buyerName = String(req.buyerName || '').trim();
  const wa = String(req.wa || '').trim();
  const expRaw = String(req.expired || 'SEUMUR_HIDUP').trim();
  const expired = /^\d{4}-\d{2}-\d{2}$/.test(expRaw) ? expRaw : 'SEUMUR_HIDUP';
  const maxDevice = Math.min(10, Math.max(1, Math.floor(Number(req.maxDevice) || LIC_CONFIG.DEFAULT_MAX_DEVICE)));
  const maxSchools = Math.min(20, Math.max(1, Math.floor(Number(req.maxSchools) || LIC_CONFIG.DEFAULT_MAX_SCHOOLS)));
  const aiQuotaRaw = req.aiQuota !== undefined && req.aiQuota !== '' ? Number(req.aiQuota) : LIC_CONFIG.DEFAULT_AI_QUOTA;
  const aiQuota = (!isNaN(aiQuotaRaw) && aiQuotaRaw >= 0) ? Math.min(100, Math.floor(aiQuotaRaw)) : LIC_CONFIG.DEFAULT_AI_QUOTA;

  const existingSet = {};
  const vals = sh.getDataRange().getValues();
  for (let i = 1; i < vals.length; i++) {
    const c = String(vals[i][0] || '').trim().toUpperCase();
    if (c) existingSet[c] = true;
  }

  const rows = [];
  const created = [];
  for (let i = 0; i < count; i++) {
    const code = generateUniqueLicenseCode_(prefix, existingSet);
    rows.push([code, buyerName, wa, 'AKTIF', '', expired, aiQuota, 0, '', '', maxDevice, '', maxSchools]);
    created.push({
      code: code,
      buyerName: buyerName,
      wa: wa,
      status: 'AKTIF',
      expired: expired,
      maxDevice: maxDevice,
      maxSchools: maxSchools,
      aiQuota: aiQuota
    });
  }
  const startRow = sh.getLastRow() + 1;
  sh.getRange(startRow, 1, rows.length, 13).setValues(rows);
  return jsonResp(true, { created: created });
}

function handleAdminUpdateLicense_(req) {
  const authErr = verifyAdminKey_(req);
  if (authErr) return authErr;
  const code = String(req.licenseCode || '').trim().toUpperCase();
  if (!code) return jsonResp(false, { error: 'Kode lisensi wajib diisi.' });

  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sh = ss.getSheetByName(LIC_CONFIG.SHEET_LISENSI);
  if (!sh) return jsonResp(false, { error: 'Tab Lisensi tidak ditemukan.' });
  ensureLicenseColumns_(sh);

  const lic = findLicenseRow_(sh, code);
  if (!lic) return jsonResp(false, { error: 'Kode lisensi tidak ditemukan.' });

  if (req.buyerName !== undefined) sh.getRange(lic.rowNum, 2).setValue(String(req.buyerName || '').trim());
  if (req.wa !== undefined) sh.getRange(lic.rowNum, 3).setValue(String(req.wa || '').trim());
  if (req.status !== undefined) {
    const st = String(req.status || '').trim().toUpperCase();
    if (['AKTIF', 'NONAKTIF', 'BLOKIR'].indexOf(st) >= 0) {
      sh.getRange(lic.rowNum, 4).setValue(st);
    }
  }
  if (req.expired !== undefined) {
    const expRaw = String(req.expired || '').trim();
    const expVal = /^\d{4}-\d{2}-\d{2}$/.test(expRaw) ? expRaw : 'SEUMUR_HIDUP';
    sh.getRange(lic.rowNum, 6).setValue(expVal);
  }
  if (req.aiQuota !== undefined && req.aiQuota !== '') {
    const q = Math.min(100, Math.max(0, Math.floor(Number(req.aiQuota) || 0)));
    sh.getRange(lic.rowNum, 7).setValue(q);
  }
  if (req.maxDevice !== undefined && req.maxDevice !== '') {
    const md = Math.min(10, Math.max(1, Math.floor(Number(req.maxDevice) || 1)));
    sh.getRange(lic.rowNum, 11).setValue(md);
  }
  if (req.maxSchools !== undefined && req.maxSchools !== '') {
    const ms = Math.min(20, Math.max(1, Math.floor(Number(req.maxSchools) || 1)));
    sh.getRange(lic.rowNum, 13).setValue(ms);
  }
  if (req.resetDevices === true) {
    sh.getRange(lic.rowNum, 5).setValue('');
    sh.getRange(lic.rowNum, 10).setValue('');
    sh.getRange(lic.rowNum, 12).setValue('');
  }
  return jsonResp(true, { licenseCode: lic.code });
}

function handleAdminDeleteLicense_(req) {
  const authErr = verifyAdminKey_(req);
  if (authErr) return authErr;
  const code = String(req.licenseCode || '').trim().toUpperCase();
  if (!code) return jsonResp(false, { error: 'Kode lisensi wajib diisi.' });

  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sh = ss.getSheetByName(LIC_CONFIG.SHEET_LISENSI);
  if (!sh) return jsonResp(false, { error: 'Tab Lisensi tidak ditemukan.' });

  const lic = findLicenseRow_(sh, code);
  if (!lic) return jsonResp(false, { error: 'Kode lisensi tidak ditemukan.' });
  sh.deleteRow(lic.rowNum);
  return jsonResp(true, { deleted: lic.code });
}

function handleAdminListTrials_(req) {
  const authErr = verifyAdminKey_(req);
  if (authErr) return authErr;
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const cfg = getConfigMap_(ss);
  const sh = ss.getSheetByName(LIC_CONFIG.SHEET_TRIAL);
  const summary = { total: 0, active: 0, expired: 0, converted: 0, blocked: 0 };
  if (!sh || sh.getLastRow() <= 1) {
    return jsonResp(true, { aiQuota: cfg.trialAiQuota, summary: summary, items: [] });
  }
  const vals = sh.getDataRange().getValues();
  const nowMs = Date.now();
  const items = [];
  for (let i = 1; i < vals.length; i++) {
    const deviceId = String(vals[i][0] || '').trim();
    if (!deviceId) continue;
    const deviceLabel = String(vals[i][1] || '').trim() || 'Perangkat';
    const startedAt = String(vals[i][2] || '').trim();
    const expiresAt = String(vals[i][3] || '').trim();
    const expiresAtMs = parseTrialDateMs_(vals[i][3]);
    const aiUsed = Math.max(0, Number(vals[i][4]) || 0);
    const status = String(vals[i][5] || '').trim().toUpperCase() || 'AKTIF';
    const convertedCode = String(vals[i][6] || '').trim();
    const isExp = status === 'EXPIRED' || (status === 'AKTIF' && expiresAtMs > 0 && nowMs >= expiresAtMs);
    const daysLeft = (status === 'AKTIF' && !isExp && expiresAtMs > nowMs)
      ? Math.max(1, Math.ceil((expiresAtMs - nowMs) / 86400000))
      : 0;

    summary.total++;
    if (status === 'BLOKIR') summary.blocked++;
    else if (status === 'CONVERTED') summary.converted++;
    else if (isExp) summary.expired++;
    else summary.active++;

    items.push({
      deviceId: deviceId,
      deviceLabel: deviceLabel,
      startedAt: startedAt,
      expiresAt: expiresAt,
      expiresAtMs: expiresAtMs,
      daysLeft: daysLeft,
      aiUsed: aiUsed,
      status: isExp && status === 'AKTIF' ? 'EXPIRED' : status,
      isExpired: isExp,
      convertedCode: convertedCode
    });
  }
  items.reverse();
  return jsonResp(true, { aiQuota: cfg.trialAiQuota, summary: summary, items: items });
}

function handleAdminUpdateTrial_(req) {
  const authErr = verifyAdminKey_(req);
  if (authErr) return authErr;
  const deviceId = String(req.deviceId || '').trim();
  const op = String(req.op || '').trim();
  if (!deviceId || !op) return jsonResp(false, { error: 'ID perangkat dan operasi wajib diisi.' });

  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sh = ss.getSheetByName(LIC_CONFIG.SHEET_TRIAL);
  if (!sh) return jsonResp(false, { error: 'Tab Trial belum ada.' });

  const existing = findTrialRow_(sh, deviceId);
  if (!existing) return jsonResp(false, { error: 'Data uji coba perangkat tidak ditemukan.' });

  if (op === 'extend') {
    const days = Math.min(90, Math.max(1, Math.floor(Number(req.days) || 7)));
    const baseMs = Math.max(Date.now(), existing.expiresAtMs || 0);
    const nextExpMs = baseMs + days * 24 * 60 * 60 * 1000;
    const nextExpStr = Utilities.formatDate(new Date(nextExpMs), LIC_CONFIG.TIMEZONE, 'yyyy-MM-dd HH:mm:ss');
    sh.getRange(existing.rowNum, 4).setValue(nextExpStr);
    if (typeof sh.getRange(existing.rowNum, 4).setNumberFormat === 'function') {
      sh.getRange(existing.rowNum, 4).setNumberFormat('@');
    }
    sh.getRange(existing.rowNum, 6).setValue('AKTIF');
    return jsonResp(true, { deviceId: deviceId, status: 'AKTIF', expiresAt: nextExpStr, expiresAtMs: nextExpMs });
  }
  if (op === 'block') {
    sh.getRange(existing.rowNum, 6).setValue('BLOKIR');
    return jsonResp(true, { deviceId: deviceId, status: 'BLOKIR' });
  }
  if (op === 'unblock') {
    sh.getRange(existing.rowNum, 6).setValue('AKTIF');
    return jsonResp(true, { deviceId: deviceId, status: 'AKTIF' });
  }
  if (op === 'resetAi') {
    sh.getRange(existing.rowNum, 5).setValue(0);
    return jsonResp(true, { deviceId: deviceId, aiUsed: 0 });
  }
  if (op === 'delete') {
    sh.deleteRow(existing.rowNum);
    return jsonResp(true, { deleted: deviceId });
  }
  return jsonResp(false, { error: 'Operasi trial tidak dikenal: ' + op });
}

function handleAdminUpdateConfig_(req) {
  const authErr = verifyAdminKey_(req);
  if (authErr) return authErr;
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sh = ensureConfigSheet_(ss);
  const prev = getConfigMap_(ss);

  if (req.latestVersion !== undefined) {
    const v = String(req.latestVersion || '').replace(/^v/i, '').trim();
    if (v) upsertConfigRow_(sh, 'Versi_Terbaru', v);
  }
  if (req.apkUrl !== undefined) {
    upsertConfigRow_(sh, 'Link_APK', String(req.apkUrl || '').trim());
  }
  if (req.releaseNote !== undefined) {
    upsertConfigRow_(sh, 'Catatan_Update', String(req.releaseNote || '').trim());
  }
  if (req.trialDays !== undefined && req.trialDays !== '') {
    const td = Math.min(365, Math.max(1, Math.floor(Number(req.trialDays) || LIC_CONFIG.DEFAULT_TRIAL_DAYS)));
    upsertConfigRow_(sh, 'Trial_Days', String(td));
  }
  if (req.trialAiQuota !== undefined && req.trialAiQuota !== '') {
    const aq = Math.min(50, Math.max(0, Math.floor(Number(req.trialAiQuota) || 0)));
    upsertConfigRow_(sh, 'Trial_AI_Quota', String(aq));
  }

  let annChanged = false;
  if (req.announcementActive !== undefined) {
    const nextAct = Boolean(req.announcementActive);
    upsertConfigRow_(sh, 'Pengumuman_Aktif', nextAct ? 'YA' : 'TIDAK');
    if (nextAct && !prev.announcementActive) annChanged = true;
  }
  if (req.announcementTitle !== undefined) {
    const nextTitle = String(req.announcementTitle || '').trim();
    upsertConfigRow_(sh, 'Pengumuman_Judul', nextTitle);
    if (nextTitle !== prev.announcementTitle) annChanged = true;
  }
  if (req.announcementMessage !== undefined) {
    const nextMsg = String(req.announcementMessage || '').trim();
    upsertConfigRow_(sh, 'Pengumuman_Pesan', nextMsg);
    if (nextMsg !== prev.announcementMessage) annChanged = true;
  }
  if (annChanged || !prev.announcementId) {
    upsertConfigRow_(sh, 'Pengumuman_ID', String(Date.now()));
  }

  return jsonResp(true, { config: getConfigMap_(ss) });
}

function handleUpdateReleaseConfig_(req) {
  const expectedKey = String(PropertiesService.getScriptProperties().getProperty('ADMIN_RELEASE_KEY') || '').trim();
  const providedKey = String(req.adminKey || '').trim();
  if (!expectedKey || !providedKey || !safeEqualStr_(providedKey, expectedKey)) {
    return jsonResp(false, { error: 'Admin key tidak valid atau belum dikonfigurasi.' });
  }

  const version = String(req.version || '').replace(/^v/i, '').trim();
  if (!version) {
    return jsonResp(false, { error: 'Parameter version wajib diisi.' });
  }
  const releaseNote = String(req.releaseNote || '').trim();

  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sh = ensureConfigSheet_(ss);

  upsertConfigRow_(sh, 'Versi_Terbaru', version);
  if (releaseNote) {
    upsertConfigRow_(sh, 'Catatan_Update', releaseNote);
  }

  return jsonResp(true, { version: version });
}

function jsonResp(ok, extra) {
  const payload = Object.assign({ ok: Boolean(ok) }, extra || {});
  return ContentService.createTextOutput(JSON.stringify(payload)).setMimeType(ContentService.MimeType.JSON);
}
