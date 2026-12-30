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
  TIMEZONE: 'Asia/Jakarta',
  DEFAULT_AI_QUOTA: 20,
  DEFAULT_MAX_DEVICE: 1,
  DEFAULT_MAX_SCHOOLS: 3,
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

function ensureLicenseColumns_(sh) {
  if (!sh || sh.getLastRow() === 0) return;
  const h11 = String(sh.getRange(1, 11).getValue() || '').trim();
  const h12 = String(sh.getRange(1, 12).getValue() || '').trim();
  const h13 = String(sh.getRange(1, 13).getValue() || '').trim();
  if (!h11) sh.getRange(1, 11).setValue('Max_Device').setFontWeight('bold');
  if (!h12) sh.getRange(1, 12).setValue('Swap_Log').setFontWeight('bold');
  if (!h13) sh.getRange(1, 13).setValue('Max_Sekolah').setFontWeight('bold');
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
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const randBlock = () => {
    let s = '';
    for (let i = 0; i < 4; i++) s += chars.charAt(Math.floor(Math.random() * chars.length));
    return s;
  };
  const rows = [];
  for (let i = 0; i < 10; i++) {
    const code = 'AG26-' + randBlock() + '-' + randBlock();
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
    releaseNote: cfg.releaseNote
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
    releaseNote: cfg.releaseNote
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
    releaseNote: cfg.releaseNote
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

function handleGeminiParseFile_(req) {
  const code = String(req.licenseCode || '').trim().toUpperCase();
  const deviceId = String(req.deviceId || '').trim();
  if (!code || !deviceId) return jsonResp(false, { error: 'Aktifkan lisensi terlebih dahulu untuk memakai AI.' });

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
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(10000)) {
    return jsonResp(false, { error: 'Server sibuk, coba beberapa saat lagi.' });
  }
  try {
    const ss = SpreadsheetApp.getActiveSpreadsheet();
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
    sh.getRange(rowNum, 8).setValue(reservedUsed);
    sh.getRange(rowNum, 9).setValue(today);
  } finally {
    lock.releaseLock();
  }

  const refundAiQuota_ = function () {
    const refundLock = LockService.getScriptLock();
    if (!refundLock.tryLock(5000)) return;
    try {
      const sh2 = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(LIC_CONFIG.SHEET_LISENSI);
      if (sh2 && rowNum > 0) {
        const curUsed = Number(sh2.getRange(rowNum, 8).getValue()) || 0;
        if (curUsed > 0) sh2.getRange(rowNum, 8).setValue(curUsed - 1);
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
    return jsonResp(true, { rows: Array.isArray(rows) ? rows : [] });
  } catch (err) {
    refundAiQuota_();
    return jsonResp(false, { error: 'Gagal membaca hasil AI dari berkas tersebut. Coba foto lebih jelas atau impor Excel/CSV.' });
  }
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
