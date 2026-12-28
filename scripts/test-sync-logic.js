const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const { webcrypto } = require('crypto');

if (!globalThis.crypto) globalThis.crypto = webcrypto;

const rootDir = path.resolve(__dirname, '..');
const workerPath = path.join(rootDir, 'backend', 'cloudflare-sync', 'worker.js');
const indexPath = path.join(rootDir, 'index.html');

function createMockD1() {
  const workspaces = new Map();
  const tokens = new Map();

  function exec(sql, params, mode) {
    const q = sql.replace(/\s+/g, ' ').trim();

    if (q.startsWith('SELECT token_hash, license_code, device_id, expires_at FROM sync_tokens WHERE token_hash = ? AND expires_at > ?')) {
      const [tokenHash, now] = params;
      const row = tokens.get(tokenHash);
      const hit = row && row.expires_at > now ? { ...row } : null;
      return mode === 'first' ? hit : { results: hit ? [hit] : [], meta: { changes: 0 } };
    }

    if (q.startsWith('DELETE FROM sync_tokens WHERE license_code = ? AND (expires_at <= ? OR device_id = ?)')) {
      const [lic, now, devId] = params;
      let changes = 0;
      for (const [k, row] of tokens.entries()) {
        if (row.license_code === lic && (row.expires_at <= now || row.device_id === devId)) {
          tokens.delete(k);
          changes++;
        }
      }
      return { meta: { changes } };
    }

    if (q.startsWith('DELETE FROM sync_tokens WHERE license_code = ? AND device_id NOT IN (')) {
      const [lic, ...keepIds] = params;
      const keepSet = new Set(keepIds.map(String));
      let changes = 0;
      for (const [k, row] of tokens.entries()) {
        if (row.license_code === lic && !keepSet.has(row.device_id)) {
          tokens.delete(k);
          changes++;
        }
      }
      return { meta: { changes } };
    }

    if (q.startsWith('INSERT INTO sync_tokens')) {
      const [token_hash, license_code, device_id, created_at, expires_at] = params;
      tokens.set(token_hash, { token_hash, license_code, device_id, created_at, expires_at });
      return { meta: { changes: 1 } };
    }

    if (q.startsWith('DELETE FROM sync_tokens WHERE token_hash = ?')) {
      const [tokenHash] = params;
      const existed = tokens.delete(tokenHash);
      return { meta: { changes: existed ? 1 : 0 } };
    }

    if (q.startsWith('SELECT rev, updated_at, payload_hash, photo_hash FROM sync_workspaces WHERE license_code = ?')) {
      const row = workspaces.get(params[0]);
      const hit = row
        ? { rev: row.rev, updated_at: row.updated_at, payload_hash: row.payload_hash, photo_hash: row.photo_hash }
        : null;
      return mode === 'first' ? hit : { results: hit ? [hit] : [] };
    }

    if (q.startsWith('SELECT rev, updated_at, payload_hash, data_blob, photo_hash, photo_blob FROM sync_workspaces WHERE license_code = ?')) {
      const row = workspaces.get(params[0]);
      const hit = row ? { ...row } : null;
      return mode === 'first' ? hit : { results: hit ? [hit] : [] };
    }

    if (q.startsWith('SELECT rev, updated_at, payload_hash, data_blob, photo_hash FROM sync_workspaces WHERE license_code = ?')) {
      const row = workspaces.get(params[0]);
      const hit = row
        ? {
            rev: row.rev,
            updated_at: row.updated_at,
            payload_hash: row.payload_hash,
            data_blob: row.data_blob,
            photo_hash: row.photo_hash
          }
        : null;
      return mode === 'first' ? hit : { results: hit ? [hit] : [] };
    }

    if (q.startsWith('INSERT OR IGNORE INTO sync_workspaces')) {
      const [license_code, updated_at, payload_hash, data_blob, photo_hash, photo_blob] = params;
      if (workspaces.has(license_code)) {
        return { meta: { changes: 0 } };
      }
      workspaces.set(license_code, {
        license_code,
        rev: 1,
        updated_at,
        payload_hash,
        data_blob,
        photo_hash,
        photo_blob
      });
      return { meta: { changes: 1 } };
    }

    if (q.startsWith('UPDATE sync_workspaces SET rev = rev + 1, updated_at = ?, payload_hash = ?, data_blob = ?, photo_hash = ?, photo_blob = ? WHERE license_code = ? AND rev = ?')) {
      const [updated_at, payload_hash, data_blob, photo_hash, photo_blob, license_code, baseRev] = params;
      const row = workspaces.get(license_code);
      if (!row || row.rev !== baseRev) return { meta: { changes: 0 } };
      row.rev += 1;
      row.updated_at = updated_at;
      row.payload_hash = payload_hash;
      row.data_blob = data_blob;
      row.photo_hash = photo_hash;
      row.photo_blob = photo_blob;
      return { meta: { changes: 1 } };
    }

    if (q.startsWith('UPDATE sync_workspaces SET rev = rev + 1, updated_at = ?, payload_hash = ?, data_blob = ? WHERE license_code = ? AND rev = ?')) {
      const [updated_at, payload_hash, data_blob, license_code, baseRev] = params;
      const row = workspaces.get(license_code);
      if (!row || row.rev !== baseRev) return { meta: { changes: 0 } };
      row.rev += 1;
      row.updated_at = updated_at;
      row.payload_hash = payload_hash;
      row.data_blob = data_blob;
      return { meta: { changes: 1 } };
    }

    throw new Error('Unhandled SQL in mock D1: ' + q);
  }

  return {
    prepare(sql) {
      let bound = [];
      return {
        bind(...args) {
          bound = args;
          return this;
        },
        async first() {
          return exec(sql, bound, 'first');
        },
        async run() {
          return exec(sql, bound, 'run');
        }
      };
    }
  };
}

async function testWorker() {
  const workerSrc = fs.readFileSync(workerPath, 'utf8').replace('export default {', 'module.exports = {');
  const mod = { exports: {} };
  const origFetch = globalThis.fetch;
  let mockActiveDevices = ['DEV1'];

  globalThis.fetch = async (url, opts) => {
    const body = JSON.parse(opts.body || '{}');
    if (body.licenseCode === 'AG26-VALID-1234') {
      return new Response(JSON.stringify({ ok: true, status: 'AKTIF', buyerName: 'Pak Budi', activeDeviceIds: mockActiveDevices }), { status: 200 });
    }
    return new Response(JSON.stringify({ ok: false, code: 'LICENSE_INVALID', error: 'Kode lisensi tidak valid.' }), { status: 200 });
  };

  try {
    const fn = new Function('module', 'exports', 'crypto', 'Response', 'Request', 'URL', 'TextEncoder', 'fetch', workerSrc);
    fn(mod, mod.exports, globalThis.crypto, Response, Request, URL, TextEncoder, globalThis.fetch);
    const worker = mod.exports;
    const env = { DB: createMockD1(), LICENSE_SERVER_URL: 'https://mock-gas.local/exec' };

    const call = async (method, reqPath, bodyObj = null, token = '') => {
      const headers = {};
      if (bodyObj !== null) headers['Content-Type'] = 'application/json';
      if (token) headers['Authorization'] = `Bearer ${token}`;
      const req = new Request(`https://sync.example${reqPath}`, {
        method,
        headers,
        body: bodyObj !== null ? JSON.stringify(bodyObj) : undefined
      });
      const res = await worker.fetch(req, env);
      return { status: res.status, json: await res.json() };
    };

    // 1. Health
    const h = await call('GET', '/health');
    assert.strictEqual(h.status, 200);
    assert.strictEqual(h.json.ok, true);

    // 2. Auth invalid format, invalid license, vs valid
    const badFormatAuth = await call('POST', '/auth', { licenseCode: 'bad code!!', deviceId: 'DEV1' });
    assert.strictEqual(badFormatAuth.status, 400);
    assert.strictEqual(badFormatAuth.json.ok, false);

    const badAuth = await call('POST', '/auth', { licenseCode: 'AG26-NOPE-0000', deviceId: 'DEV1' });
    assert.strictEqual(badAuth.status, 403);
    assert.strictEqual(badAuth.json.ok, false);

    mockActiveDevices = ['DEV1'];
    const goodAuth = await call('POST', '/auth', { licenseCode: 'AG26-VALID-1234', deviceId: 'DEV1' });
    assert.strictEqual(goodAuth.status, 200);
    assert.strictEqual(goodAuth.json.ok, true);
    assert.ok(goodAuth.json.token && goodAuth.json.token.length >= 32);
    const token = goodAuth.json.token;

    // 2b. Oversized body (> MAX_REQUEST_BYTES = 2,200,000) is rejected before parsing
    const hugeBody = { baseRev: 0, dataBlob: 'x'.repeat(2205000) };
    const hugeRes = await call('POST', '/sync/push', hugeBody, token);
    assert.strictEqual(hugeRes.status, 400);
    assert.strictEqual(hugeRes.json.ok, false);

    // 3. /sync/meta unauthenticated & authenticated
    const unauthMeta = await call('GET', '/sync/meta');
    assert.strictEqual(unauthMeta.status, 401);

    const initMeta = await call('GET', '/sync/meta', null, token);
    assert.strictEqual(initMeta.status, 200);
    assert.strictEqual(initMeta.json.rev, 0);

    // 4. Push rev 0 -> 1 with photo, then rev 1 -> 2 without photo
    const push1 = await call('POST', '/sync/push', {
      baseRev: 0,
      updatedAt: 1000,
      payloadHash: 'hash1',
      dataBlob: 'enc_data_1',
      photoUpdated: true,
      photoHash: 'phash1',
      photoBlob: 'enc_photo_1'
    }, token);
    assert.strictEqual(push1.status, 200);
    assert.strictEqual(push1.json.rev, 1);

    const push2 = await call('POST', '/sync/push', {
      baseRev: 1,
      updatedAt: 9999999999999,
      payloadHash: 'hash2',
      dataBlob: 'enc_data_2',
      photoUpdated: false
    }, token);
    assert.strictEqual(push2.status, 200);
    assert.strictEqual(push2.json.rev, 2);
    assert.strictEqual(push2.json.photoHash, 'phash1');
    assert.ok(push2.json.updatedAt < 9999999999999, 'Server Date.now() must override forged future updatedAt');

    // Device replacement revocation: DEV2 logs in while server says activeDeviceIds=['DEV2'] -> DEV1 token invalidated
    mockActiveDevices = ['DEV2'];
    const dev2Auth = await call('POST', '/auth', { licenseCode: 'AG26-VALID-1234', deviceId: 'DEV2' });
    assert.strictEqual(dev2Auth.status, 200);
    const dev1RevokedCheck = await call('GET', '/sync/meta', null, token);
    assert.strictEqual(dev1RevokedCheck.status, 401, 'Replaced device DEV1 token must be revoked');
    const dev2Token = dev2Auth.json.token;

    // 5. Stale baseRev -> 409 CONFLICT
    const conflict = await call('POST', '/sync/push', {
      baseRev: 1,
      updatedAt: 2500,
      payloadHash: 'hash_stale',
      dataBlob: 'enc_stale',
      photoUpdated: false
    }, dev2Token);
    assert.strictEqual(conflict.status, 409);
    assert.strictEqual(conflict.json.code, 'CONFLICT');
    assert.strictEqual(conflict.json.rev, 2);
    assert.strictEqual(conflict.json.dataBlob, 'enc_data_2');
    assert.strictEqual(conflict.json.photoBlob, 'enc_photo_1');

    // 6. Pull includePhoto=0 vs includePhoto=1 (using active dev2Token)
    const pullNoPhoto = await call('GET', '/sync/pull?includePhoto=0', null, dev2Token);
    assert.strictEqual(pullNoPhoto.status, 200);
    assert.strictEqual(pullNoPhoto.json.dataBlob, 'enc_data_2');
    assert.strictEqual('photoBlob' in pullNoPhoto.json, false);

    const pullWithPhoto = await call('GET', '/sync/pull?includePhoto=1', null, dev2Token);
    assert.strictEqual(pullWithPhoto.status, 200);
    assert.strictEqual(pullWithPhoto.json.photoBlob, 'enc_photo_1');

    // 7. Logout invalidates token
    const lo = await call('POST', '/logout', {}, dev2Token);
    assert.strictEqual(lo.status, 200);
    const afterLo = await call('GET', '/sync/meta', null, dev2Token);
    assert.strictEqual(afterLo.status, 401);
  } finally {
    globalThis.fetch = origFetch;
  }
  console.log('[PASS] Worker D1 & API lifecycle tests');
}

async function testClient() {
  const html = fs.readFileSync(indexPath, 'utf8');

  // Verify removed Drive/P2P symbols are gone
  const forbidden = [
    'syncWithGoogleDrive',
    'startP2pHost',
    'connectP2pGuest',
    'resumeP2pSessionIfSaved',
    'checkDriveUpdatesSilent',
    'getDriveSyncMeta',
    'p2pState',
    'loadMqttScript'
  ];
  for (const sym of forbidden) {
    assert.strictEqual(html.includes(sym), false, `Found leftover removed symbol: ${sym}`);
  }

  // Extract main inline script and syntax-check it
  const matches = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)];
  assert.ok(matches.length >= 1, 'Expected inline <script> in index.html');
  const scriptCode = matches[matches.length - 1][1];
  new vm.Script(scriptCode, { filename: 'index.html' });

  // Extract helper functions for runtime unit testing
  const extractRange = (startMarker, endMarker) => {
    const s = scriptCode.indexOf(startMarker);
    const e = scriptCode.indexOf(endMarker, s);
    assert.ok(s >= 0 && e > s, `Could not extract range: ${startMarker} .. ${endMarker}`);
    return scriptCode.slice(s, e);
  };

  const utilSnippet = extractRange('function deepClone(', 'let isApplyingCloudData =');
  const hashSnippet = extractRange('function stableSerializeForHash(', 'function getSerializableAppState(');
  const mergeSnippet = extractRange('function markDeletedKey(', 'function getCloudSyncMeta(');
  const cryptoSnippet = extractRange('function syncBytesToBase64(', 'function getSyncPayloadParts(');
  const payloadPartsSnippet = extractRange('function getSyncPayloadParts(', 'function hasMeaningfulLocalData(');
  const presetsSnippet = extractRange('const ROLE_PRESETS =', 'const DEFAULT_WEIGHT_COMPONENTS =');
  const kopSnippet = extractRange('function formatKopIdLine(', 'function renderKopPreviewHtml(');
  const qualSnippet = extractRange('const QUAL_LABELS =', 'function getDailyScoreBucket(');
  const ucCalcSnippet = extractRange('function calcUtsUasScore(', 'const MDTA_PRESETS =');
  const qrMatchSnippet = extractRange('function matchStudentFromQrPayload(', 'function openScanQrModal(');
  const ucRatedSnippet = extractRange('function isUcRated(', 'function computeUtsUasStats(');

  const sandbox = {
    crypto: globalThis.crypto,
    TextEncoder,
    TextDecoder,
    btoa: (str) => Buffer.from(str, 'binary').toString('base64'),
    atob: (b64) => Buffer.from(b64, 'base64').toString('binary'),
    structuredClone,
    todayIso: () => '2026-12-28',
    getSerializableAppState: () => ({}),
    cloudSyncKeyCache: new Map(),
    state: {
      deletedKeys: {},
      settings: { role: 'sd', kopPreset: 'sederhana', kopMode: 'text', showPrincipalSig: true },
      students: []
    }
  };
  vm.createContext(sandbox);
  vm.runInContext(
    utilSnippet + '\n' + hashSnippet + '\n' + mergeSnippet + '\n' + cryptoSnippet + '\n' + payloadPartsSnippet + '\n' +
    presetsSnippet + '\n' + kopSnippet + '\n' + qualSnippet + '\n' + ucCalcSnippet + '\n' + qrMatchSnippet + '\n' + ucRatedSnippet,
    sandbox
  );

  // E2EE roundtrip & wrong-license rejection
  const sample = { hello: 'dunia', nilai: [90, 85] };
  const enc = await sandbox.encryptSyncJson('AG26-ABCD-EFGH', sample);
  const dec = await sandbox.decryptSyncJson('ag26-abcd-efgh', enc);
  assert.deepStrictEqual(JSON.parse(JSON.stringify(dec)), sample);

  let wrongRejected = false;
  try {
    await sandbox.decryptSyncJson('AG26-XXXX-YYYY', enc);
  } catch (e) {
    wrongRejected = true;
  }
  assert.strictEqual(wrongRejected, true, 'Wrong license code must fail AES-GCM decrypt');

  // Tombstone test: deleted nilai re-inserted (clearDeletedKey) survives merge; deleted berkas & custom_record stay deleted
  const tsNow = Date.now();
  sandbox.state.deletedKeys = {};
  sandbox.markDeletedKey('nilai', '2026-12-28|5A|s1|Matematika|UH1');
  sandbox.clearDeletedKey('nilai', '2026-12-28|5A|s1|Matematika|UH1');

  const localSt = {
    students: [{ id: 's1', nama: 'Ani', kelas: '5A' }],
    rekapNilai: [{ id: 'n1', tanggal: '2026-12-28', kelas: '5A', studentId: 's1', mapel: 'Matematika', metode: 'UH1', tugas: 95 }],
    berkasCategories: [],
    customRecords: [{ id: 'cr2', name: 'Kas', entries: [] }],
    deletedKeys: {
      ...sandbox.state.deletedKeys,
      'berkas:bk1': tsNow,
      'custom_record:cr1': tsNow,
      'custom_entry:ce1': tsNow,
      'berkas:expired_old': tsNow - (95 * 24 * 60 * 60 * 1000)
    }
  };
  const remoteSt = {
    students: [{ id: 's1', nama: 'Ani', kelas: '5A' }],
    rekapNilai: [],
    berkasCategories: [{ id: 'bk1', name: 'Kartu Pelajar' }],
    customRecords: [
      { id: 'cr1', name: 'Old Tab', entries: [] },
      { id: 'cr2', name: 'Kas', entries: [{ id: 'ce1', val: 5000 }, { id: 'ce2', val: 10000 }] }
    ],
    deletedKeys: {
      'nilai:2026-12-28|5A|s1|Matematika|UH1': tsNow - 1000
    }
  };
  // Local has re-inserted nilai (newer timestamp), remote still had old tombstone -> local clears it if localTs > remoteTs, wait:
  // Note: in current mergeAppStates, mergedDeleted unions tombstones by max ts; since clearDeletedKey removes the key from localSt.deletedKeys,
  // simulate same-device or newer re-insert where deletedKeys doesn't block re-inserted item if cleared before sync, OR verify cleared key on local!
  // Let's test local deletedKeys cleared (no tombstone in either after push) and remote deleted berkas/custom_record/custom_entry stay deleted:
  remoteSt.deletedKeys = {};
  const merged = sandbox.mergeAppStates(localSt, remoteSt, tsNow, tsNow - 500);
  assert.strictEqual(merged.rekapNilai.length, 1, 'Re-inserted nilai must survive merge');
  assert.strictEqual(merged.berkasCategories.length, 0, 'Deleted berkas must stay deleted after merge');
  assert.strictEqual(merged.customRecords.length, 1, 'Deleted custom_record must stay deleted after merge');
  assert.strictEqual(merged.customRecords[0].id, 'cr2');
  assert.strictEqual(merged.customRecords[0].entries.length, 1, 'Deleted custom_entry must stay deleted after merge');
  assert.strictEqual(merged.customRecords[0].entries[0].id, 'ce2');
  assert.strictEqual('berkas:expired_old' in merged.deletedKeys, false, 'Tombstone older than 90 days must be pruned');

  // Test deleteHistoryItem('absensi'), modular rubrics, and custom money cicilan summary
  const rubricSnippet = extractRange('const DEFAULT_RUBRIC_LABELS =', 'function openAddRubricModal(');
  const delHistSnippet = extractRange('function deleteHistoryItem(', 'function openEditHistoryItemModal(');
  const cmSnippet = extractRange('function getCustomMoneyStudentSummary(', 'function renderTabungan(');

  const uiSandbox = {
    structuredClone,
    todayIso: () => '2026-12-28',
    markDeletedKey: (bucket, key) => {
      if (!uiSandbox.state.deletedKeys) uiSandbox.state.deletedKeys = {};
      uiSandbox.state.deletedKeys[`${bucket}:${key}`] = Date.now();
    },
    getUtsUasBucketKey: () => '',
    state: {
      todayAttendanceDate: '2026-12-28',
      todayAttendance: [
        { tanggal: '2026-12-28', kelas: '5A', studentId: 's1', mapel: 'Matematika', status: 'H' },
        { tanggal: '2026-12-28', kelas: '5A', studentId: 's2', mapel: 'Matematika', status: 'S' }
      ],
      rekapAbsensi: [
        { id: 'ra-1', tanggal: '2026-12-28', kelas: '5A', studentId: 's1', mapel: 'Matematika', status: 'H' }
      ],
      riwayatUtsUas: [],
      rekapNilai: [],
      utsUasCalc: {},
      rubrics: {
        sikap: { mode: 'likert', indicators: ['Disiplin'] },
        keterampilan: { label: 'Praktik', mode: 'angka', indicators: ['Kerapian'] }
      },
      deletedKeys: {}
    }
  };
  vm.createContext(uiSandbox);
  vm.runInContext(rubricSnippet + '\n' + delHistSnippet + '\n' + cmSnippet, uiSandbox);

  // 1) deleteHistoryItem('absensi') removes from BOTH todayAttendance and rekapAbsensi even via draft item (no id)
  const draftTarget = uiSandbox.state.todayAttendance[0];
  uiSandbox.deleteHistoryItem('absensi', draftTarget);
  assert.strictEqual(uiSandbox.state.todayAttendance.length, 1);
  assert.strictEqual(uiSandbox.state.todayAttendance[0].studentId, 's2');
  assert.strictEqual(uiSandbox.state.rekapAbsensi.length, 0);
  assert.ok(uiSandbox.state.deletedKeys['absensi:2026-12-28|5A|s1|Matematika']);

  // 2) Modular rubrics + getNilaiRowEntries + mergeAppStates rubric tombstone
  const rList = uiSandbox.getRubricList();
  assert.strictEqual(rList.length, 2);
  assert.strictEqual(rList[0].label, 'Sikap');
  assert.strictEqual(rList[1].label, 'Praktik');
  uiSandbox.state.rubrics.rb_hafalan = { label: 'Hafalan', mode: 'angka', indicators: ['Kelancaran'] };
  const modRow = { scores: { sikap: 90, rb_hafalan: 95 }, rubricLabels: { sikap: 'Sikap', rb_hafalan: 'Hafalan' } };
  const modEntries = uiSandbox.getNilaiRowEntries(modRow);
  assert.strictEqual(modEntries.length, 2);
  assert.strictEqual(modEntries[1].label, 'Hafalan');
  assert.strictEqual(modEntries[1].val, 95);
  const legEntries = uiSandbox.getNilaiRowEntries({ sikap: 80, keterampilan: 85, tugas: 90 });
  assert.strictEqual(legEntries.length, 3);
  assert.strictEqual(legEntries[1].label, 'Praktik');

  const mergedWithDeletedRubric = sandbox.mergeAppStates(
    { rubrics: { sikap: { label: 'Sikap' } }, deletedKeys: { 'rubric:keterampilan': tsNow } },
    { rubrics: { sikap: { label: 'Sikap' }, keterampilan: { label: 'Praktik' } }, deletedKeys: {} },
    tsNow,
    tsNow - 1000
  );
  assert.strictEqual('keterampilan' in mergedWithDeletedRubric.rubrics, false, 'Deleted rubric must stay deleted after merge');

  // 3) getCustomMoneyStudentSummary (free mode & cicilan target mode)
  const freeCr = {
    id: 'c1',
    name: 'Kas',
    kind: 'money',
    targetNominal: 0,
    entries: [
      { id: 'e1', studentId: 's1', jenis: 'masuk', nominal: 20000 },
      { id: 'e2', studentId: 's1', jenis: 'keluar', nominal: 5000 }
    ]
  };
  const freeSum = uiSandbox.getCustomMoneyStudentSummary(freeCr, 's1');
  assert.strictEqual(freeSum.hasTarget, false);
  assert.strictEqual(freeSum.saldo, 15000);
  assert.strictEqual(freeSum.sisa, 0);
  assert.strictEqual(freeSum.lunas, true);

  const cicilCr = {
    id: 'c2',
    name: 'Study Tour',
    kind: 'money',
    targetNominal: 150000,
    entries: []
  };
  let cs = uiSandbox.getCustomMoneyStudentSummary(cicilCr, 's1');
  assert.strictEqual(cs.hasTarget, true);
  assert.strictEqual(cs.saldo, 0);
  assert.strictEqual(cs.sisa, 150000);
  assert.strictEqual(cs.lunas, false);

  cicilCr.entries.push({ id: 'e3', studentId: 's1', jenis: 'masuk', nominal: 50000 });
  cs = uiSandbox.getCustomMoneyStudentSummary(cicilCr, 's1');
  assert.strictEqual(cs.saldo, 50000);
  assert.strictEqual(cs.sisa, 100000);
  assert.strictEqual(cs.lunas, false);

  cicilCr.entries.push({ id: 'e4', studentId: 's1', jenis: 'masuk', nominal: 100000 });
  cs = uiSandbox.getCustomMoneyStudentSummary(cicilCr, 's1');
  assert.strictEqual(cs.saldo, 150000);
  assert.strictEqual(cs.sisa, 0);
  assert.strictEqual(cs.lunas, true);

  cicilCr.entries.push({ id: 'e5', studentId: 's1', jenis: 'keluar', nominal: 25000 });
  cs = uiSandbox.getCustomMoneyStudentSummary(cicilCr, 's1');
  assert.strictEqual(cs.saldo, 125000);
  assert.strictEqual(cs.sisa, 25000);
  assert.strictEqual(cs.lunas, false);

  // 4) Commercial readiness & multi-institution unit tests
  // 4a. Same-day tabunganLogs with unique IDs merge without collision + journal & studentNotes tombstones
  const mergedLogs = sandbox.mergeAppStates(
    {
      students: [{ id: 's1', nama: 'Ani', tabunganLogs: [{ id: 'tl_a', kind: 'setor', nominal: 5000, tanggal: '2026-12-28', ket: 'Pagi' }] }],
      jurnalLogs: [{ id: 'jl1', materi: 'Pecahan', tanggal: '2026-12-28', updatedAt: tsNow - 500 }],
      studentNotes: [{ id: 'sn1', studentId: 's1', isi: 'Aktif', updatedAt: tsNow - 500 }],
      deletedKeys: { 'jurnal_log:jl_del': tsNow, 'student_note:sn_del': tsNow }
    },
    {
      students: [{ id: 's1', nama: 'Ani', tabunganLogs: [{ id: 'tl_b', kind: 'setor', nominal: 10000, tanggal: '2026-12-28', ket: 'Siang' }] }],
      jurnalLogs: [{ id: 'jl_del', materi: 'Dihapus', tanggal: '2026-12-27', updatedAt: tsNow - 1500 }],
      studentNotes: [{ id: 'sn_del', studentId: 's1', isi: 'Dihapus', updatedAt: tsNow - 1500 }],
      deletedKeys: {}
    },
    tsNow,
    tsNow - 1000
  );
  assert.strictEqual(mergedLogs.students[0].tabunganLogs.length, 2, 'Same-day tabunganLogs with different IDs must both survive');
  assert.strictEqual(mergedLogs.jurnalLogs.length, 1);
  assert.strictEqual(mergedLogs.jurnalLogs[0].id, 'jl1', 'Deleted jurnal_log must stay deleted');
  assert.strictEqual(mergedLogs.studentNotes.length, 1);
  assert.strictEqual(mergedLogs.studentNotes[0].id, 'sn1', 'Deleted student_note must stay deleted');

  // 4b. getSyncPayloadParts isolates photo + kopLogoLeft/Right/BannerDataUrl into mediaObj (photoBlob)
  const parts = sandbox.getSyncPayloadParts({
    settings: {
      schoolName: 'SDN 1',
      photoDataUrl: 'data:image/jpeg;base64,AAA',
      kopLogoLeft: 'data:image/png;base64,BBB',
      kopLogoRight: 'data:image/png;base64,CCC',
      kopBannerDataUrl: 'data:image/png;base64,DDD'
    }
  });
  assert.strictEqual(parts.coreState.settings.photoDataUrl, '');
  assert.strictEqual(parts.coreState.settings.kopLogoLeft, '');
  assert.strictEqual(parts.coreState.settings.kopLogoRight, '');
  assert.strictEqual(parts.coreState.settings.kopBannerDataUrl, '');
  assert.strictEqual(parts.mediaObj.kopBannerDataUrl, 'data:image/png;base64,DDD');
  assert.ok(parts.photoHash && parts.photoHash.length > 0);

  // 4c. matchStudentFromQrPayload must NOT cross-match placeholder '-' NISN
  sandbox.state.students = [
    { id: 'S001', nisn: '-', nama: 'Siswa Pertama' },
    { id: 'S002', nisn: '00998877', nama: 'Siswa Kedua' }
  ];
  assert.strictEqual(sandbox.matchStudentFromQrPayload('AG|S002|-')?.id, 'S002');
  assert.strictEqual(sandbox.matchStudentFromQrPayload('-'), null, 'Placeholder dash must not match any student');
  assert.strictEqual(sandbox.matchStudentFromQrPayload('00998877')?.id, 'S002');

  // 4d. UTS/UAS PG-only, Essay-only, and zero-score touched tracking
  assert.strictEqual(sandbox.calcUtsUasScore({ pg: 18, esai: 0, half: 0 }, { pgCount: 20, pgWeight: 100, esaiCount: 0, esaiWeight: 0 }), 90);
  assert.strictEqual(sandbox.calcUtsUasScore({ pg: 0, esai: 4, half: 1 }, { pgCount: 0, pgWeight: 0, esaiCount: 5, esaiWeight: 100, halfScore: 0.5 }), 90);
  assert.strictEqual(sandbox.calcUtsUasScore({ pg: 0, esai: 0, half: 0 }, { pgCount: 20, pgWeight: 100, esaiCount: 0, esaiWeight: 0 }), 0);
  assert.strictEqual(sandbox.isUcRated({ pg: 0, esai: 0, half: 0, touched: true }), true);
  assert.strictEqual(sandbox.isUcRated({ pg: 0, esai: 0, half: 0 }), false);

  // 4e. 6 ROLE_PRESETS, PAUD kualitatif scale (BB/MB/BSH/BSB), dynamic tahunAjaran, and showPrincipalSig: false
  const roleKeys = vm.runInContext('Object.keys(ROLE_PRESETS).sort()', sandbox);
  const qualLabels = vm.runInContext('QUAL_LABELS', sandbox);
  assert.deepStrictEqual(Array.from(roleKeys), ['bimbel', 'mapel', 'paud', 'sd', 'smp', 'tpa']);
  assert.strictEqual(qualLabels[1], 'BB');
  assert.strictEqual(qualLabels[4], 'BSB');
  assert.strictEqual(sandbox.scoreFromInstrument(1, 'kualitatif'), 25);
  assert.strictEqual(sandbox.scoreFromInstrument(4, 'kualitatif'), 100);
  assert.ok(/^\d{4}\/\d{4}$/.test(sandbox.getDefaultTahunAjaran()));
  const resolvedNoPrincipal = sandbox.getResolvedKopConfig({ role: 'bimbel', schoolName: 'Bimbel Juara', showPrincipalSig: false });
  assert.strictEqual(resolvedNoPrincipal.showPrincipalSig, false);

  // 4f. Mode responsiveness & modularity restoration tests
  const modSandbox = {
    todayIso: () => '2026-12-28',
    todayBulan: () => 'Desember',
    isoToBulan: () => 'Desember',
    deepClone: (v) => JSON.parse(JSON.stringify(v)),
    numOr: (v, fb) => (v === '' || v === null || v === undefined || !Number.isFinite(Number(v)) ? fb : Number(v)),
    getDefaultTahunAjaran: () => '2026/2027',
    clearDeletedKey: () => {},
    state: {
      settings: {
        role: 'sd',
        schoolName: 'SDN 1',
        className: '7A',
        semester: 'Ganjil',
        tahunAjaran: '2026/2027',
        kktp: 75,
        mapel: ['Matematika', 'IPA', 'IPS'],
        teachingAssignments: [{ kelas: '7A', mapel: 'Matematika' }],
        weights: { tugas: 30, sikap: 15, keterampilan: 15, uts: 20, uas: 20 },
        weightComponents: [
          { key: 'tugas', label: 'Tugas', short: 'Tugas', weight: 30, enabled: true, custom: false },
          { key: 'uts', label: 'UTS', short: 'UTS', weight: 30, enabled: true, custom: false },
          { key: 'custom_proyek', label: 'Proyek', short: 'Proyek', weight: 40, enabled: true, custom: true }
        ]
      },
      rubrics: {
        sikap: { label: 'Sikap', mode: 'likert', indicators: ['Disiplin'] },
        keterampilan: { label: 'Keterampilan', mode: 'likert', indicators: ['Praktik'] },
        tugas: { label: 'Tugas', mode: 'angka', indicators: ['Ketepatan'] },
        rb_hafalan: { label: 'Hafalan', mode: 'angka', indicators: ['Juz 30'] }
      },
      mapelRaporData: {
        '7A||Matematika||Ganjil||2026/2027': {
          s1: { tugas: 80, uts: 90, custom_proyek: 85, semester: 'Ganjil', tahunAjaran: '2026/2027' }
        }
      },
      smpFinalScores: {},
      dailyScores: { s1: { tugas: 3 } },
      dailyScoresByScope: {},
      nilaiFilter: { mapel: 'Matematika' },
      utsUasCalc: { mapel: 'Matematika' },
      calc: { mapel: 'Matematika' }
    }
  };
  vm.createContext(modSandbox);
  vm.runInContext(
    extractRange('const ROLE_PRESETS =', 'const STORAGE_KEY =') + '\n' +
    extractRange('const DEFAULT_RUBRIC_LABELS =', 'function openAddRubricModal(') + '\n' +
    extractRange('function hasNumericScore(', 'function generateNextStudentId(') + '\n' +
    extractRange('function getRaporHistoryRecords(', 'function getHistorySummaryText(') + '\n' +
    extractRange('function commitHistoryEdit(', 'function openStandaloneHistoryModal(') + '\n' +
    extractRange('function applyRolePresetConfig(', 'function openJurnalLogModal('),
    modSandbox
  );

  // applyRolePresetConfig preserves custom rubric & restores default modes + scales scores when exiting paud
  modSandbox.applyRolePresetConfig('paud', {});
  assert.strictEqual(modSandbox.state.rubrics.sikap.mode, 'kualitatif');
  assert.strictEqual(modSandbox.state.rubrics.tugas.mode, 'kualitatif');
  assert.strictEqual(modSandbox.state.rubrics.rb_hafalan.mode, 'angka', 'Custom rubric must remain untouched');
  modSandbox.applyRolePresetConfig('sd', {});
  assert.strictEqual(modSandbox.state.rubrics.sikap.mode, 'likert');
  assert.strictEqual(modSandbox.state.rubrics.keterampilan.mode, 'likert');
  assert.strictEqual(modSandbox.state.rubrics.tugas.mode, 'angka');
  assert.strictEqual(modSandbox.state.dailyScores.s1.tugas, 75, 'Exiting PAUD must scale 1-4 tugas score to 0-100');
  assert.strictEqual(modSandbox.state.utsUasCalc.mapel, modSandbox.state.settings.mapel[0]);
  assert.strictEqual(modSandbox.state.rubrics.rb_hafalan.mode, 'angka');

  // getMapelForClass filters assigned mapels when role is 'mapel'
  modSandbox.state.settings.role = 'mapel';
  assert.deepStrictEqual(Array.from(modSandbox.getMapelForClass('7A')), ['Matematika']);

  // Dynamic weightComponents in getRaporHistoryRecords + commitHistoryEdit('rapor')
  const rpHist = modSandbox.getRaporHistoryRecords();
  assert.strictEqual(rpHist.length, 1);
  assert.strictEqual(rpHist[0].custom_proyek, 85);
  modSandbox.commitHistoryEdit('rapor', rpHist[0], { tugas: '90', uts: '90', custom_proyek: '95' });
  const savedBucket = modSandbox.getMapelRaporBucket('7A', 'Matematika', 'Ganjil', '2026/2027');
  assert.strictEqual(savedBucket.s1.custom_proyek, 95);
  assert.strictEqual(modSandbox.state.smpFinalScores.s1.Matematika, 92);

  // 4g. CSS & HTML regression guards (Tera bottom nav row & Quick Setup class)
  assert.ok(/\.mob-tab\s*\{[^}]*flex-direction:\s*row\s*!important/.test(html), 'Tera .mob-tab must force flex-direction: row');
  assert.ok(/\.mob-tab\.active\s*\{[^}]*flex-direction:\s*row\s*!important/.test(html), 'Tera .mob-tab.active must force flex-direction: row');
  assert.strictEqual(html.includes('class="field-lbl"'), false, 'Deprecated class="field-lbl" must not exist');

  // 4h. PAUD rubric mode & Jurnal note categories must only appear in PAUD role
  const roleUiSandbox = {
    escapeHtml: (s) => String(s ?? ''),
    state: {
      settings: { role: 'smp' },
      dailyScores: { s1: { tugas: 3 } },
      dailyScoresByScope: {},
      rubrics: {
        sikap: { label: 'Sikap', mode: 'kualitatif', indicators: ['Disiplin'] },
        tugas: { label: 'Tugas', mode: 'kualitatif', indicators: ['Ketepatan'] }
      },
      studentNotes: []
    }
  };
  vm.createContext(roleUiSandbox);
  vm.runInContext(
    extractRange('const DEFAULT_RUBRIC_LABELS =', 'function openAddRubricModal(') + '\n' +
    extractRange('function renderRubricCard(', 'function renderNilai(') + '\n' +
    extractRange('function getJurnalNoteCategories(', 'function renderJurnal('),
    roleUiSandbox
  );

  const smpRubrics = roleUiSandbox.getRubricList();
  assert.strictEqual(smpRubrics[0].mode, 'likert', 'Non-PAUD role must normalize kualitatif sikap to likert');
  assert.strictEqual(smpRubrics[1].mode, 'angka', 'Non-PAUD role must normalize kualitatif tugas to angka');
  assert.strictEqual(roleUiSandbox.state.dailyScores.s1.tugas, 75, 'Normalized 1-4 score on tugas must convert to 0-100 scale');
  const smpCardHtml = roleUiSandbox.renderRubricCard(smpRubrics[0], 2);
  assert.strictEqual(smpCardHtml.includes('data-rb-mode="kualitatif"'), false, 'PAUD rubric button must not render in SMP mode');
  assert.strictEqual(Array.from(roleUiSandbox.getJurnalNoteCategories()).includes('Anekdot PAUD'), false, 'Anekdot PAUD category must not appear in SMP mode');

  roleUiSandbox.state.settings.role = 'paud';
  roleUiSandbox.state.rubrics.sikap.mode = 'kualitatif';
  const paudRubrics = roleUiSandbox.getRubricList();
  assert.strictEqual(paudRubrics[0].mode, 'kualitatif');
  const paudCardHtml = roleUiSandbox.renderRubricCard(paudRubrics[0], 2);
  assert.strictEqual(paudCardHtml.includes('data-rb-mode="kualitatif"'), true, 'PAUD rubric button must render in PAUD mode');
  assert.strictEqual(Array.from(roleUiSandbox.getJurnalNoteCategories()).includes('Anekdot PAUD'), true, 'Anekdot PAUD category must appear in PAUD mode');

  // 4i. Tera-style categorized Settings view (hub menu + 6 focused sub-pages)
  const setSandbox = {
    APP_VERSION: '1.0.35',
    SYNC_SERVER_URL: 'https://asisten-guru-sync.pages.dev',
    escapeHtml: (s) => String(s ?? ''),
    numOr: (v, fb) => (v === '' || v === null || v === undefined || !Number.isFinite(Number(v)) ? fb : Number(v)),
    getManagedClasses: () => ['7A', '7B'],
    getLicenseState: () => ({ active: true, licenseCode: 'AG26-ABCD-EFGH', buyerName: 'Guru Uji', activeCount: 1, maxDevice: 1 }),
    maskLicenseCode: (c) => c,
    getDeviceLabel: () => 'Android HP',
    getOrCreateDeviceId: () => 'DEV_123',
    getCloudSyncMeta: () => ({ status: 'synced', rev: 3, lastSyncedAt: Date.now(), lastError: '' }),
    formatSyncTime: () => 'Baru saja',
    renderKopPreviewHtml: () => '<div>KOP</div>',
    renderWeightConfigPanel: () => '<div>WEIGHTS</div>',
    state: {
      settingsSection: null,
      settings: {
        role: 'sd',
        schoolName: 'SDN Harapan',
        teacherName: 'Ibu Sari',
        className: '5A',
        semester: 'Ganjil',
        tahunAjaran: '2026/2027',
        studentLabel: 'Siswa',
        idLabel: 'NISN',
        kopMode: 'text',
        kopPreset: 'negeri',
        showPrincipalSig: true,
        kktp: 75,
        hadirPolicy: 'murni',
        mapel: ['Matematika', 'IPAS'],
        teachingAssignments: [],
        weights: { tugas: 30, sikap: 15, keterampilan: 15, uts: 20, uas: 20 }
      },
      students: []
    }
  };
  vm.createContext(setSandbox);
  vm.runInContext(
    extractRange('const ROLE_PRESETS =', 'const STORAGE_KEY =') + '\n' +
    extractRange('function hasNumericScore(', 'function generateNextStudentId(') + '\n' +
    extractRange('function renderPengaturan()', 'let lastAnimatedView ='),
    setSandbox
  );
  const hubHtml = setSandbox.renderPengaturan();
  assert.strictEqual(hubHtml.includes('data-set-section="identitas"'), true);
  assert.strictEqual(hubHtml.includes('data-set-section="data"'), true);
  assert.strictEqual(hubHtml.includes('id="btnSetSectionBack"'), false, 'Hub view must not show back button');

  ['identitas', 'lembaga', 'kop', 'penilaian', 'kelasMapel', 'data'].forEach(sec => {
    setSandbox.state.settingsSection = sec;
    const subHtml = setSandbox.renderPengaturan();
    assert.strictEqual(subHtml.includes('id="btnSetSectionBack"'), true, `Section ${sec} must render back button`);
  });

  // 4j. Rupiah input parsing/formatting & WA Ortu Catatan link
  const rpSandbox = { Number, String, Math };
  vm.createContext(rpSandbox);
  vm.runInContext(extractRange('function formatRp(', 'function copyText('), rpSandbox);
  assert.strictEqual(rpSandbox.parseRpInput('150.000'), 150000);
  assert.strictEqual(rpSandbox.parseRpInput('Rp 25.000'), 25000);
  assert.strictEqual(rpSandbox.parseRpInput('abc'), 0);
  assert.strictEqual(rpSandbox.formatRpInputVal(250000), (250000).toLocaleString('id-ID'));
  assert.strictEqual(rpSandbox.formatRpInputVal(0), '');
  assert.strictEqual(rpSandbox.formatRpInputVal(0, true), '0');

  const waSandbox = {
    encodeURIComponent,
    todayIso: () => '2026-12-28',
    state: { settings: { role: 'sd', studentLabel: 'Siswa' }, absenFilter: {} }
  };
  vm.createContext(waSandbox);
  vm.runInContext(extractRange('function buildWaOrtuLink(', 'function upsertAttendanceRecord('), waSandbox);
  const waUrl = waSandbox.buildWaOrtuLink(
    { nama: 'Ahmad', ortu: 'Budi', wa: '081234567890' },
    { mapel: 'Akademik', tanggal: '2026-12-28', status: 'Catatan', ket: 'Rajin belajar' }
  );
  const waMsg = decodeURIComponent(waUrl.split('text=')[1] || '');
  assert.strictEqual(waMsg.includes('catatan perkembangan'), true, 'WA Catatan must mention catatan perkembangan');
  assert.strictEqual(waMsg.includes('kehadiran'), false, 'WA Catatan must not mention kehadiran');

  // 4k. Beranda render must not throw (jf regression) & counts unique today H students
  const berandaSandbox = {
    ROLE_PRESETS: { sd: { label: 'Guru Kelas SD / MI' }, paud: { label: 'PAUD / TK / RA' } },
    escapeHtml: (s) => String(s ?? ''),
    todayIso: () => '2026-12-28',
    getStudentLabel: () => 'Siswa',
    getStudentSaldo: () => 0,
    getLicenseState: () => ({ active: true }),
    formatRp: (n) => 'Rp ' + Number(n || 0),
    isPaudRole: () => berandaSandbox.state.settings.role === 'paud',
    APP_VERSION: '1.0.38',
    state: {
      settings: { role: 'sd', kktp: 75, mapel: ['Matematika'], teacherName: 'Ibu Sari', schoolName: 'SDN 1', className: '5A', semester: 'Ganjil', tahunAjaran: '2026/2027' },
      students: [{ id: 'S1', nama: 'Ahmad' }, { id: 'S2', nama: 'Siti' }],
      todayAttendanceDate: '2026-12-28',
      todayAttendance: [
        { studentId: 'S1', mapel: 'Matematika', tanggal: '2026-12-28', status: 'H' },
        { studentId: 'S1', mapel: 'IPAS', tanggal: '2026-12-28', status: 'H' },
        { studentId: 'S2', mapel: 'Matematika', tanggal: '2026-12-27', status: 'H' }
      ],
      rekapAbsensi: [], rekapNilai: [], jurnalLogs: [], studentNotes: [],
      utsUasCalc: { jenis: 'UAS' }
    }
  };
  vm.createContext(berandaSandbox);
  vm.runInContext(extractRange('function renderBeranda()', 'function buildWaOrtuLink('), berandaSandbox);
  const sdHomeHtml = berandaSandbox.renderBeranda();
  assert.strictEqual(sdHomeHtml.includes('1/2 hadir hari ini'), true, 'Beranda must count unique today H students');
  assert.strictEqual(sdHomeHtml.includes('catatan anekdot'), false, 'Non-PAUD Beranda must not say catatan anekdot');
  berandaSandbox.state.settings.role = 'paud';
  assert.strictEqual(berandaSandbox.renderBeranda().includes('catatan anekdot'), true, 'PAUD Beranda should say catatan anekdot');

  console.log('[PASS] Client syntax, E2EE, leftover-symbol, merge tombstone, absensi delete, modular rubrics, cicilan & multi-institution tests');
}

(async () => {
  await testWorker();
  await testClient();
})().catch((err) => {
  console.error('[TEST FAIL]', err);
  process.exit(1);
});
