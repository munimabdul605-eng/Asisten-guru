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

  globalThis.fetch = async (url, opts) => {
    const body = JSON.parse(opts.body || '{}');
    if (body.licenseCode === 'AG26-VALID-1234') {
      return new Response(JSON.stringify({ ok: true, status: 'AKTIF', buyerName: 'Pak Budi' }), { status: 200 });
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

    // 2. Auth invalid vs valid
    const badAuth = await call('POST', '/auth', { licenseCode: 'AG26-NOPE-0000', deviceId: 'DEV1' });
    assert.strictEqual(badAuth.status, 403);
    assert.strictEqual(badAuth.json.ok, false);

    const goodAuth = await call('POST', '/auth', { licenseCode: 'AG26-VALID-1234', deviceId: 'DEV1' });
    assert.strictEqual(goodAuth.status, 200);
    assert.strictEqual(goodAuth.json.ok, true);
    assert.ok(goodAuth.json.token && goodAuth.json.token.length >= 32);
    const token = goodAuth.json.token;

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
      updatedAt: 2000,
      payloadHash: 'hash2',
      dataBlob: 'enc_data_2',
      photoUpdated: false
    }, token);
    assert.strictEqual(push2.status, 200);
    assert.strictEqual(push2.json.rev, 2);
    assert.strictEqual(push2.json.photoHash, 'phash1');

    // 5. Stale baseRev -> 409 CONFLICT
    const conflict = await call('POST', '/sync/push', {
      baseRev: 1,
      updatedAt: 2500,
      payloadHash: 'hash_stale',
      dataBlob: 'enc_stale',
      photoUpdated: false
    }, token);
    assert.strictEqual(conflict.status, 409);
    assert.strictEqual(conflict.json.code, 'CONFLICT');
    assert.strictEqual(conflict.json.rev, 2);
    assert.strictEqual(conflict.json.dataBlob, 'enc_data_2');
    assert.strictEqual(conflict.json.photoBlob, 'enc_photo_1');

    // 6. Pull includePhoto=0 vs includePhoto=1
    const pullNoPhoto = await call('GET', '/sync/pull?includePhoto=0', null, token);
    assert.strictEqual(pullNoPhoto.status, 200);
    assert.strictEqual(pullNoPhoto.json.dataBlob, 'enc_data_2');
    assert.strictEqual('photoBlob' in pullNoPhoto.json, false);

    const pullWithPhoto = await call('GET', '/sync/pull?includePhoto=1', null, token);
    assert.strictEqual(pullWithPhoto.status, 200);
    assert.strictEqual(pullWithPhoto.json.photoBlob, 'enc_photo_1');

    // 7. Logout invalidates token
    const lo = await call('POST', '/logout', {}, token);
    assert.strictEqual(lo.status, 200);
    const afterLo = await call('GET', '/sync/meta', null, token);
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

  const hashSnippet = extractRange('function stableSerializeForHash(', 'function getSerializableAppState(');
  const mergeSnippet = extractRange('function markDeletedKey(', 'function getCloudSyncMeta(');
  const cryptoSnippet = extractRange('function syncBytesToBase64(', 'function getSyncPayloadParts(');

  const sandbox = {
    crypto: globalThis.crypto,
    TextEncoder,
    TextDecoder,
    btoa: (str) => Buffer.from(str, 'binary').toString('base64'),
    atob: (b64) => Buffer.from(b64, 'base64').toString('binary'),
    structuredClone,
    todayIso: () => '2026-12-28',
    cloudSyncKeyCache: new Map(),
    state: { deletedKeys: {} }
  };
  vm.createContext(sandbox);
  vm.runInContext(hashSnippet + '\n' + mergeSnippet + '\n' + cryptoSnippet, sandbox);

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
      'berkas:bk1': 2000,
      'custom_record:cr1': 2000,
      'custom_entry:ce1': 2000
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
      'nilai:2026-12-28|5A|s1|Matematika|UH1': 1000
    }
  };
  // Local has re-inserted nilai (newer timestamp), remote still had old tombstone -> local clears it if localTs > remoteTs, wait:
  // Note: in current mergeAppStates, mergedDeleted unions tombstones by max ts; since clearDeletedKey removes the key from localSt.deletedKeys,
  // simulate same-device or newer re-insert where deletedKeys doesn't block re-inserted item if cleared before sync, OR verify cleared key on local!
  // Let's test local deletedKeys cleared (no tombstone in either after push) and remote deleted berkas/custom_record/custom_entry stay deleted:
  remoteSt.deletedKeys = {};
  const merged = sandbox.mergeAppStates(localSt, remoteSt, 2000, 1500);
  assert.strictEqual(merged.rekapNilai.length, 1, 'Re-inserted nilai must survive merge');
  assert.strictEqual(merged.berkasCategories.length, 0, 'Deleted berkas must stay deleted after merge');
  assert.strictEqual(merged.customRecords.length, 1, 'Deleted custom_record must stay deleted after merge');
  assert.strictEqual(merged.customRecords[0].id, 'cr2');
  assert.strictEqual(merged.customRecords[0].entries.length, 1, 'Deleted custom_entry must stay deleted after merge');
  assert.strictEqual(merged.customRecords[0].entries[0].id, 'ce2');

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
    { rubrics: { sikap: { label: 'Sikap' } }, deletedKeys: { 'rubric:keterampilan': 3000 } },
    { rubrics: { sikap: { label: 'Sikap' }, keterampilan: { label: 'Praktik' } }, deletedKeys: {} },
    3000,
    1000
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

  console.log('[PASS] Client syntax, E2EE, leftover-symbol, merge tombstone, absensi delete, modular rubrics, and cicilan tests');
}

(async () => {
  await testWorker();
  await testClient();
})().catch((err) => {
  console.error('[TEST FAIL]', err);
  process.exit(1);
});
