/**
 * ============================================================================
 * ROUTER LISENSI ASISTEN GURU v2 - Master_Lisensi_AsistenGuru
 * ============================================================================
 * Fungsi:
 * 1. Menerima request verifikasi lisensi dari aplikasi klien.
 * 2. Memeriksa keberadaan kode lisensi dan status aktif.
 * 3. Memeriksa dan membatasi jumlah perangkat aktif (max_device).
 * 4. Mengembalikan url_apps_script database klien untuk sinkronisasi.
 *
 * Header POST: 'Content-Type': 'text/plain;charset=utf-8' (Bebas CORS)
 * ============================================================================
 */

const ROUTER_CONFIG = {
  SHEET_NAME: 'Master_Lisensi',
  FALLBACK_SHEET_INDEX: 0
};

function doGet(e) {
  try {
    const params = (e && e.parameter) || {};
    const action = String(params.action || 'ping').trim();

    if (action === 'ping') {
      return makeJsonResponse(true, { status: 'online', time: new Date().toISOString() }, 'Router Lisensi aktif.');
    }

    if (action === 'verify') {
      return handleVerifyLicense_(params.kode, params.deviceId);
    }

    return makeJsonResponse(false, null, 'Aksi GET tidak didukung.');
  } catch (err) {
    return makeJsonResponse(false, null, 'Error: ' + err.message);
  }
}

function doPost(e) {
  try {
    const raw = (e && e.postData && e.postData.contents) ? e.postData.contents : '{}';
    let data = {};
    try {
      data = JSON.parse(raw);
    } catch (parseErr) {
      data = (e && e.parameter) || {};
    }

    const action = String(data.action || 'verify').trim();
    if (action === 'verify') {
      return handleVerifyLicense_(data.kode, data.deviceId);
    }

    if (action === 'ping') {
      return makeJsonResponse(true, { status: 'online' }, 'Router Lisensi aktif.');
    }

    return makeJsonResponse(false, null, 'Aksi POST tidak dikenal: ' + action);
  } catch (err) {
    return makeJsonResponse(false, null, 'Error router: ' + err.message);
  }
}

function handleVerifyLicense_(kodeInput, deviceIdInput) {
  const kode = String(kodeInput || '').trim().toUpperCase();
  const deviceId = String(deviceIdInput || '').trim();

  if (!kode) {
    return makeJsonResponse(false, null, 'Kode lisensi wajib diisi.');
  }

  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let sheet = ss.getSheetByName(ROUTER_CONFIG.SHEET_NAME);
  if (!sheet) {
    sheet = ss.getSheets()[ROUTER_CONFIG.FALLBACK_SHEET_INDEX];
  }

  if (!sheet) {
    return makeJsonResponse(false, null, 'Sheet database lisensi tidak ditemukan.');
  }

  const data = sheet.getDataRange().getValues();
  if (data.length <= 1) {
    return makeJsonResponse(false, null, 'Database lisensi masih kosong.');
  }

  const headers = data[0].map(h => String(h || '').trim().toLowerCase());
  const colMap = {
    kode: headers.indexOf('kode_lisensi') >= 0 ? headers.indexOf('kode_lisensi') : headers.indexOf('kode'),
    status: headers.indexOf('status'),
    maxDevice: headers.indexOf('max_device'),
    devices: headers.indexOf('registered_devices') >= 0 ? headers.indexOf('registered_devices') : headers.indexOf('devices'),
    apiUrl: headers.indexOf('url_apps_script') >= 0 ? headers.indexOf('url_apps_script') : headers.indexOf('url_api'),
    guru: headers.indexOf('nama_guru'),
    sekolah: headers.indexOf('nama_sekolah') >= 0 ? headers.indexOf('nama_sekolah') : headers.indexOf('sekolah')
  };

  if (colMap.kode < 0) {
    return makeJsonResponse(false, null, 'Kolom kode_lisensi tidak ditemukan pada sheet.');
  }

  let targetRowIndex = -1;
  let targetRow = null;

  for (let r = 1; r < data.length; r++) {
    const rowKode = String(data[r][colMap.kode] || '').trim().toUpperCase();
    if (rowKode === kode) {
      targetRowIndex = r + 1;
      targetRow = data[r];
      break;
    }
  }

  if (!targetRow) {
    return makeJsonResponse(false, null, 'Kode lisensi "' + kode + '" tidak terdaftar.');
  }

  // Cek status
  const statusVal = colMap.status >= 0 ? String(targetRow[colMap.status] || '').trim().toLowerCase() : 'active';
  if (statusVal && statusVal !== 'active' && statusVal !== 'aktif') {
    return makeJsonResponse(false, null, 'Status lisensi ini tidak aktif (' + statusVal + ').');
  }

  // Cek URL API database
  const apiUrl = colMap.apiUrl >= 0 ? String(targetRow[colMap.apiUrl] || '').trim() : '';
  if (!apiUrl) {
    return makeJsonResponse(false, null, 'URL Apps Script database klien belum diatur untuk lisensi ini.');
  }

  // Cek batas perangkat
  const maxDevice = colMap.maxDevice >= 0 ? (Number(targetRow[colMap.maxDevice]) || 1) : 3;
  let rawDevices = colMap.devices >= 0 ? String(targetRow[colMap.devices] || '').trim() : '';
  let deviceList = [];

  if (rawDevices) {
    try {
      deviceList = JSON.parse(rawDevices);
      if (!Array.isArray(deviceList)) deviceList = [];
    } catch (e) {
      deviceList = rawDevices.split(',').map(s => s.trim()).filter(Boolean);
    }
  }

  if (deviceId) {
    if (!deviceList.includes(deviceId)) {
      if (deviceList.length >= maxDevice) {
        return makeJsonResponse(false, null, 'Batas maksimal perangkat tercapai (' + maxDevice + ' perangkat). Hubungi administrator untuk reset perangkat.');
      }
      deviceList.push(deviceId);
      if (colMap.devices >= 0) {
        sheet.getRange(targetRowIndex, colMap.devices + 1).setValue(JSON.stringify(deviceList));
      }
    }
  }

  return makeJsonResponse(true, {
    apiUrl: apiUrl,
    kode: kode,
    namaGuru: colMap.guru >= 0 ? targetRow[colMap.guru] : '',
    sekolah: colMap.sekolah >= 0 ? targetRow[colMap.sekolah] : '',
    maxDevice: maxDevice,
    activeDevicesCount: deviceList.length
  }, 'Lisensi valid. Menghubungkan ke database...');
}

function makeJsonResponse(ok, data, message) {
  const payload = {
    ok: Boolean(ok),
    success: Boolean(ok),
    data: data || null,
    apiUrl: (data && data.apiUrl) || '',
    message: String(message || '')
  };
  return ContentService.createTextOutput(JSON.stringify(payload))
    .setMimeType(ContentService.MimeType.JSON);
}
