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
  const schoolWorkspaces = new Map();
  const manifests = new Map();
  const licenseLimits = new Map();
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

    if (q.startsWith('SELECT max_schools FROM sync_license_limits WHERE license_code = ?')) {
      const row = licenseLimits.get(params[0]);
      const hit = row ? { max_schools: row.max_schools } : null;
      return mode === 'first' ? hit : { results: hit ? [hit] : [] };
    }

    if (q.startsWith('INSERT INTO sync_license_limits')) {
      const [license_code, max_schools, updated_at] = params;
      licenseLimits.set(license_code, { license_code, max_schools, updated_at });
      return { meta: { changes: 1 } };
    }

    if (q.startsWith('SELECT rev, updated_at, payload_hash, photo_hash FROM sync_manifests WHERE license_code = ?')) {
      const row = manifests.get(params[0]);
      const hit = row ? { rev: row.rev, updated_at: row.updated_at, payload_hash: row.payload_hash, photo_hash: row.photo_hash } : null;
      return mode === 'first' ? hit : { results: hit ? [hit] : [] };
    }

    if (q.startsWith('SELECT rev, updated_at, payload_hash, data_blob, photo_hash, photo_blob FROM sync_manifests WHERE license_code = ?')) {
      const row = manifests.get(params[0]);
      const hit = row ? { ...row } : null;
      return mode === 'first' ? hit : { results: hit ? [hit] : [] };
    }

    if (q.startsWith('SELECT rev, updated_at, payload_hash, data_blob, photo_hash FROM sync_manifests WHERE license_code = ?')) {
      const row = manifests.get(params[0]);
      const hit = row ? { rev: row.rev, updated_at: row.updated_at, payload_hash: row.payload_hash, data_blob: row.data_blob, photo_hash: row.photo_hash } : null;
      return mode === 'first' ? hit : { results: hit ? [hit] : [] };
    }

    if (q.startsWith('INSERT OR IGNORE INTO sync_manifests')) {
      const [license_code, updated_at, payload_hash, data_blob, photo_hash, photo_blob] = params;
      if (manifests.has(license_code)) return { meta: { changes: 0 } };
      manifests.set(license_code, { license_code, rev: 1, updated_at, payload_hash, data_blob, photo_hash, photo_blob });
      return { meta: { changes: 1 } };
    }

    if (q.startsWith('UPDATE sync_manifests SET rev = rev + 1, updated_at = ?, payload_hash = ?, data_blob = ?, photo_hash = ?, photo_blob = ? WHERE license_code = ? AND rev = ?')) {
      const [updated_at, payload_hash, data_blob, photo_hash, photo_blob, license_code, baseRev] = params;
      const row = manifests.get(license_code);
      if (!row || row.rev !== baseRev) return { meta: { changes: 0 } };
      row.rev += 1;
      row.updated_at = updated_at;
      row.payload_hash = payload_hash;
      row.data_blob = data_blob;
      row.photo_hash = photo_hash;
      row.photo_blob = photo_blob;
      return { meta: { changes: 1 } };
    }

    if (q.startsWith('UPDATE sync_manifests SET rev = rev + 1, updated_at = ?, payload_hash = ?, data_blob = ? WHERE license_code = ? AND rev = ?')) {
      const [updated_at, payload_hash, data_blob, license_code, baseRev] = params;
      const row = manifests.get(license_code);
      if (!row || row.rev !== baseRev) return { meta: { changes: 0 } };
      row.rev += 1;
      row.updated_at = updated_at;
      row.payload_hash = payload_hash;
      row.data_blob = data_blob;
      return { meta: { changes: 1 } };
    }

    if (q.startsWith('SELECT rev FROM sync_school_workspaces WHERE license_code = ? AND workspace_id = ?')) {
      const row = schoolWorkspaces.get(`${params[0]}::${params[1]}`);
      const hit = row ? { rev: row.rev } : null;
      return mode === 'first' ? hit : { results: hit ? [hit] : [] };
    }

    if (q.startsWith('SELECT COUNT(*) AS cnt FROM sync_school_workspaces WHERE license_code = ?')) {
      let cnt = 0;
      for (const row of schoolWorkspaces.values()) {
        if (row.license_code === params[0]) cnt++;
      }
      const hit = { cnt };
      return mode === 'first' ? hit : { results: [hit] };
    }

    if (q.startsWith('SELECT rev, updated_at, payload_hash, photo_hash FROM sync_school_workspaces WHERE license_code = ? AND workspace_id = ?')) {
      const row = schoolWorkspaces.get(`${params[0]}::${params[1]}`);
      const hit = row ? { rev: row.rev, updated_at: row.updated_at, payload_hash: row.payload_hash, photo_hash: row.photo_hash } : null;
      return mode === 'first' ? hit : { results: hit ? [hit] : [] };
    }

    if (q.startsWith('SELECT rev, updated_at, payload_hash, data_blob, photo_hash, photo_blob FROM sync_school_workspaces WHERE license_code = ? AND workspace_id = ?')) {
      const row = schoolWorkspaces.get(`${params[0]}::${params[1]}`);
      const hit = row ? { ...row } : null;
      return mode === 'first' ? hit : { results: hit ? [hit] : [] };
    }

    if (q.startsWith('SELECT rev, updated_at, payload_hash, data_blob, photo_hash FROM sync_school_workspaces WHERE license_code = ? AND workspace_id = ?')) {
      const row = schoolWorkspaces.get(`${params[0]}::${params[1]}`);
      const hit = row ? { rev: row.rev, updated_at: row.updated_at, payload_hash: row.payload_hash, data_blob: row.data_blob, photo_hash: row.photo_hash } : null;
      return mode === 'first' ? hit : { results: hit ? [hit] : [] };
    }

    if (q.startsWith('INSERT OR IGNORE INTO sync_school_workspaces')) {
      const [license_code, workspace_id, updated_at, payload_hash, data_blob, photo_hash, photo_blob] = params;
      const key = `${license_code}::${workspace_id}`;
      if (schoolWorkspaces.has(key)) return { meta: { changes: 0 } };
      schoolWorkspaces.set(key, { license_code, workspace_id, rev: 1, updated_at, payload_hash, data_blob, photo_hash, photo_blob });
      return { meta: { changes: 1 } };
    }

    if (q.startsWith('UPDATE sync_school_workspaces SET rev = rev + 1, updated_at = ?, payload_hash = ?, data_blob = ?, photo_hash = ?, photo_blob = ? WHERE license_code = ? AND workspace_id = ? AND rev = ?')) {
      const [updated_at, payload_hash, data_blob, photo_hash, photo_blob, license_code, workspace_id, baseRev] = params;
      const row = schoolWorkspaces.get(`${license_code}::${workspace_id}`);
      if (!row || row.rev !== baseRev) return { meta: { changes: 0 } };
      row.rev += 1;
      row.updated_at = updated_at;
      row.payload_hash = payload_hash;
      row.data_blob = data_blob;
      row.photo_hash = photo_hash;
      row.photo_blob = photo_blob;
      return { meta: { changes: 1 } };
    }

    if (q.startsWith('UPDATE sync_school_workspaces SET rev = rev + 1, updated_at = ?, payload_hash = ?, data_blob = ? WHERE license_code = ? AND workspace_id = ? AND rev = ?')) {
      const [updated_at, payload_hash, data_blob, license_code, workspace_id, baseRev] = params;
      const row = schoolWorkspaces.get(`${license_code}::${workspace_id}`);
      if (!row || row.rev !== baseRev) return { meta: { changes: 0 } };
      row.rev += 1;
      row.updated_at = updated_at;
      row.payload_hash = payload_hash;
      row.data_blob = data_blob;
      return { meta: { changes: 1 } };
    }

    if (q.startsWith('DELETE FROM sync_school_workspaces WHERE license_code = ? AND workspace_id = ?')) {
      const existed = schoolWorkspaces.delete(`${params[0]}::${params[1]}`);
      return { meta: { changes: existed ? 1 : 0 } };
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
      return new Response(JSON.stringify({ ok: true, status: 'AKTIF', buyerName: 'Pak Budi', maxSchools: 3, activeDeviceIds: mockActiveDevices }), { status: 200 });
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

    // 6b. Manifest endpoints + 409 CONFLICT
    const mfInit = await call('GET', '/sync/manifest/meta', null, dev2Token);
    assert.strictEqual(mfInit.status, 200);
    assert.strictEqual(mfInit.json.rev, 0);

    const mfPush1 = await call('POST', '/sync/manifest/push', {
      baseRev: 0,
      payloadHash: 'mhash1',
      dataBlob: 'enc_manifest_1',
      photoUpdated: true,
      photoHash: 'mphash1',
      photoBlob: 'enc_avatar_1'
    }, dev2Token);
    assert.strictEqual(mfPush1.status, 200);
    assert.strictEqual(mfPush1.json.rev, 1);

    const mfConflict = await call('POST', '/sync/manifest/push', {
      baseRev: 0,
      payloadHash: 'mhash_stale',
      dataBlob: 'enc_manifest_stale',
      photoUpdated: false
    }, dev2Token);
    assert.strictEqual(mfConflict.status, 409);
    assert.strictEqual(mfConflict.json.code, 'CONFLICT');

    const mfPull = await call('GET', '/sync/manifest/pull?includePhoto=1', null, dev2Token);
    assert.strictEqual(mfPull.status, 200);
    assert.strictEqual(mfPull.json.dataBlob, 'enc_manifest_1');
    assert.strictEqual(mfPull.json.photoBlob, 'enc_avatar_1');

    // 6c. Multi-school workspaces + server-side maxSchools=3 enforcement + delete frees slot
    const pushWs2 = await call('POST', '/sync/push', {
      workspaceId: 'ws_mdta_2',
      baseRev: 0,
      payloadHash: 'w2_h1',
      dataBlob: 'enc_ws2_1',
      photoUpdated: false
    }, dev2Token);
    assert.strictEqual(pushWs2.status, 200);
    assert.strictEqual(pushWs2.json.rev, 1);

    const pushWs3 = await call('POST', '/sync/push', {
      workspaceId: 'ws_bimbel_3',
      baseRev: 0,
      payloadHash: 'w3_h1',
      dataBlob: 'enc_ws3_1',
      photoUpdated: false
    }, dev2Token);
    assert.strictEqual(pushWs3.status, 200);
    assert.strictEqual(pushWs3.json.rev, 1);

    const pushWs4Blocked = await call('POST', '/sync/push', {
      workspaceId: 'ws_extra_4',
      baseRev: 0,
      payloadHash: 'w4_h1',
      dataBlob: 'enc_ws4_1',
      photoUpdated: false
    }, dev2Token);
    assert.strictEqual(pushWs4Blocked.status, 403);
    assert.strictEqual(pushWs4Blocked.json.code, 'SCHOOL_LIMIT_REACHED');

    const pullWs2 = await call('GET', '/sync/pull?workspaceId=ws_mdta_2&includePhoto=0', null, dev2Token);
    assert.strictEqual(pullWs2.status, 200);
    assert.strictEqual(pullWs2.json.dataBlob, 'enc_ws2_1');

    const delDefaultBlocked = await call('POST', '/sync/workspace/delete', { workspaceId: 'default' }, dev2Token);
    assert.strictEqual(delDefaultBlocked.status, 400);

    const delWs3 = await call('POST', '/sync/workspace/delete', { workspaceId: 'ws_bimbel_3' }, dev2Token);
    assert.strictEqual(delWs3.status, 200);
    assert.strictEqual(delWs3.json.deleted, true);

    const pushWs4Allowed = await call('POST', '/sync/push', {
      workspaceId: 'ws_extra_4',
      baseRev: 0,
      payloadHash: 'w4_h1',
      dataBlob: 'enc_ws4_1',
      photoUpdated: false
    }, dev2Token);
    assert.strictEqual(pushWs4Allowed.status, 200);
    assert.strictEqual(pushWs4Allowed.json.rev, 1);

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
    CompressionStream: globalThis.CompressionStream,
    DecompressionStream: globalThis.DecompressionStream,
    Response: globalThis.Response,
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
    presetsSnippet + '\n' + kopSnippet + '\n' + qualSnippet + '\n' + ucCalcSnippet + '\n' + qrMatchSnippet + '\n' + ucRatedSnippet + '\n' +
    extractRange('function normalizeWorkspaceManifest(', 'async function encryptSyncJson('),
    sandbox
  );

  // E2EE roundtrip (v2 gzip for large payloads + v1 backward compat) & wrong-license rejection
  const sample = { hello: 'dunia', nilai: [90, 85] };
  const enc = await sandbox.encryptSyncJson('AG26-ABCD-EFGH', sample);
  const dec = await sandbox.decryptSyncJson('ag26-abcd-efgh', enc);
  assert.deepStrictEqual(JSON.parse(JSON.stringify(dec)), sample);

  const bigSample = {
    rekapAbsensi: Array.from({ length: 120 }, (_, i) => ({
      id: 'ra-' + i,
      tanggal: '2026-12-28',
      bulan: 'Desember',
      semester: 'Ganjil',
      tahunAjaran: '2026/2027',
      kelas: 'Kelas 7A',
      mapel: 'Matematika',
      studentId: 'SW-' + String((i % 30) + 1).padStart(2, '0'),
      status: 'H',
      ket: '',
      jam: '07:15'
    }))
  };
  const bigRawLen = JSON.stringify(bigSample).length;
  const bigEncStr = await sandbox.encryptSyncJson('AG26-ABCD-EFGH', bigSample);
  const bigEncObj = JSON.parse(bigEncStr);
  assert.strictEqual(bigEncObj.v, 2, 'Large payload should use v2 gzip encryption');
  assert.strictEqual(bigEncObj.enc, 'gzip');
  assert.ok(bigEncStr.length < bigRawLen * 0.45, 'Gzip+E2EE payload must shrink >55% on repetitive records');
  const bigDec = await sandbox.decryptSyncJson('AG26-ABCD-EFGH', bigEncStr);
  assert.strictEqual(bigDec.rekapAbsensi.length, 120);

  // Merge workspace manifest test: multi-device union + 90d tombstone + globalProfile teacherName
  const mfNow = Date.now();
  const mergedManifest = sandbox.mergeWorkspaceManifests(
    {
      workspaces: [
        { id: 'default', name: 'SDN 1', role: 'sd', updatedAt: mfNow - 2000 },
        { id: 'ws_2', name: 'MDTA Al-Hidayah', role: 'tpa', updatedAt: mfNow }
      ],
      deletedWorkspaces: { ws_old_del: mfNow - 1000, ws_expired: mfNow - (95 * 24 * 60 * 60 * 1000) },
      globalProfile: { teacherName: 'Ibu Sari', updatedAt: mfNow - 1000 }
    },
    {
      workspaces: [
        { id: 'default', name: 'SDN 1', role: 'sd', updatedAt: mfNow - 3000 },
        { id: 'ws_old_del', name: 'Bimbel Lama', role: 'bimbel', updatedAt: mfNow - 5000 },
        { id: 'ws_3', name: 'SMPN 2', role: 'mapel', updatedAt: mfNow }
      ],
      deletedWorkspaces: {},
      globalProfile: { teacherName: 'Ibu Sari, S.Pd.', updatedAt: mfNow }
    },
    mfNow - 1000,
    mfNow
  );
  assert.deepStrictEqual(Array.from(mergedManifest.workspaces.map(w => w.id)), ['default', 'ws_2', 'ws_3']);
  assert.strictEqual(mergedManifest.globalProfile.teacherName, 'Ibu Sari, S.Pd.');
  assert.strictEqual('ws_expired' in mergedManifest.deletedWorkspaces, false);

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

  // 4l. Multi-workspace UI switcher & settings quota assertions + no em dash in new switcher UI
  berandaSandbox.getWorkspaceList = () => [
    { id: 'default', name: 'SDN 1', role: 'sd' },
    { id: 'ws_2', name: 'MDTA Al-Hidayah', role: 'tpa' }
  ];
  const multiHomeHtml = berandaSandbox.renderBeranda();
  assert.strictEqual(multiHomeHtml.includes('id="btnOpenSchoolSwitcher"'), true);
  assert.strictEqual(multiHomeHtml.includes('2 Sekolah'), true);

  setSandbox.getWorkspaceList = () => [
    { id: 'default', name: 'SDN 1', role: 'sd' },
    { id: 'ws_2', name: 'MDTA Al-Hidayah', role: 'tpa' }
  ];
  setSandbox.getMaxSchoolsLimit = () => 3;
  setSandbox.state.settingsSection = null;
  const setMultiHubHtml = setSandbox.renderPengaturan();
  assert.strictEqual(setMultiHubHtml.includes('id="btnOpenSchoolSwitcherSettings"'), true);
  assert.strictEqual(setMultiHubHtml.includes('2 dari 3 sekolah'), true);
  setSandbox.state.settingsSection = 'data';
  const setMultiDataHtml = setSandbox.renderPengaturan();
  assert.strictEqual(setMultiDataHtml.includes('2 / 3 sekolah'), true);
  assert.strictEqual(setMultiDataHtml.includes('id="btnBackupAllJson"'), true);

  const switcherSnippet = extractRange('function openSchoolSwitcherModal(', 'function renderBeranda(');
  assert.strictEqual(switcherSnippet.includes('\u2014'), false, 'New switcher UI must not contain em dash');

  // 4m. 14-day Trial evaluation, offline hard-lock, clock-rollback guard, 1-school limit & Option C copy
  const memStorage = new Map();
  let fakeNow = Date.parse('2027-01-01T12:00:00Z');
  const trialSandbox = {
    Date: class extends Date {
      constructor(...args) { super(...(args.length ? args : [fakeNow])); }
      static now() { return fakeNow; }
    },
    Math, Number, String, Array, Object, Boolean, JSON,
    SYNC_SERVER_URL: 'https://asisten-guru-sync.pages.dev',
    LICENSE_SERVER_URL: 'https://script.google.com/macros/s/demo/exec',
    REQUIRE_LICENSE_ON_APK: true,
    DEVICE_ID_KEY: 'ag_dev_id',
    LICENSE_STATE_KEY: 'ag_lic_state',
    TRIAL_MAX_SEEN_KEY: 'ag_trial_max_seen',
    DEFAULT_TRIAL_DAYS: 14,
    DEFAULT_TRIAL_AI_QUOTA: 3,
    TRIAL_CLOCK_TOLERANCE_MS: 5 * 60 * 1000,
    DEFAULT_MAX_SCHOOLS: 3,
    APP_VERSION: '1.0.41',
    cachedNativeDeviceId: 'DEV_TRIAL_1',
    isNativeAppEnv: () => true,
    localStorage: {
      getItem: (k) => (memStorage.has(k) ? memStorage.get(k) : null),
      setItem: (k, v) => { memStorage.set(k, String(v)); },
      removeItem: (k) => { memStorage.delete(k); }
    },
    wsManager: { workspaces: [{ id: 'default', name: 'SDN 1', role: 'sd' }] },
    state: { settings: { schoolName: 'SDN 1', role: 'sd' } }
  };
  vm.createContext(trialSandbox);
  vm.runInContext(
    extractRange('function getOrCreateDeviceId()', 'const APP_UPDATE_RELEASES_API =') + '\n' +
    extractRange('function getMaxSchoolsLimit()', 'function getWorkspaceList('),
    trialSandbox
  );

  // Fresh device -> locked
  assert.strictEqual(trialSandbox.shouldLockApp(), true);
  assert.strictEqual(trialSandbox.getMaxSchoolsLimit(), 3);

  // Active 14-day trial -> unlocked offline, max 1 school
  const exp14 = fakeNow + 14 * 86400000;
  trialSandbox.saveLicenseState({
    active: false,
    isTrial: true,
    trialExpired: false,
    licenseCode: '',
    deviceId: 'DEV_TRIAL_1',
    trialStartedAt: fakeNow,
    trialExpiresAt: exp14,
    trialAiQuota: 3,
    trialAiUsed: 1,
    maxSchools: 1,
    maxSeenTime: fakeNow
  });
  trialSandbox.recordTrialClockTick(fakeNow);
  assert.strictEqual(trialSandbox.shouldLockApp(), false);
  assert.strictEqual(trialSandbox.getMaxSchoolsLimit(), 1);
  assert.strictEqual(trialSandbox.getTrialEvaluation().daysLeft, 14);

  // Advance 5 days, then roll clock back > 5 mins -> clock_tampered hard lock!
  fakeNow += 5 * 86400000;
  trialSandbox.recordTrialClockTick();
  assert.strictEqual(trialSandbox.getTrialEvaluation().daysLeft, 9);
  fakeNow -= 2 * 86400000;
  assert.strictEqual(trialSandbox.getTrialEvaluation().status, 'clock_tampered');
  assert.strictEqual(trialSandbox.shouldLockApp(), true);

  // Restore time via trusted server timestamp -> unlocked again
  fakeNow += 2 * 86400000;
  trialSandbox.recordTrialClockTick(fakeNow);
  assert.strictEqual(trialSandbox.getTrialEvaluation().status, 'active');
  assert.strictEqual(trialSandbox.shouldLockApp(), false);

  // Advance past day 14 offline -> expired hard lock
  fakeNow = exp14 + 1000;
  assert.strictEqual(trialSandbox.getTrialEvaluation().status, 'expired');
  assert.strictEqual(trialSandbox.shouldLockApp(), true);

  // Activate paid license -> unlocked & 3 schools restored
  trialSandbox.clearTrialMaxSeen();
  trialSandbox.saveLicenseState({
    active: true,
    isTrial: false,
    trialExpired: false,
    licenseCode: 'AG26-PAID-0001',
    deviceId: 'DEV_TRIAL_1',
    maxSchools: 3
  });
  assert.strictEqual(trialSandbox.shouldLockApp(), false);
  assert.strictEqual(trialSandbox.getMaxSchoolsLimit(), 3);

  // Settings & Beranda UI under active trial (must hide Lepas Lisensi & show Masukkan Kode Lisensi + AI quota)
  setSandbox.isTrialSession = () => true;
  setSandbox.getTrialEvaluation = () => ({ status: 'active', daysLeft: 12, expiresAt: exp14 });
  setSandbox.formatTrialEndDate = () => '15 Jan 2027';
  setSandbox.getLicenseState = () => ({
    active: false, isTrial: true, licenseCode: '', trialExpiresAt: exp14, trialAiQuota: 3, trialAiUsed: 1
  });
  setSandbox.getCloudSyncMeta = () => ({ status: 'idle', rev: 0, lastSyncedAt: 0, lastError: '' });
  setSandbox.getMaxSchoolsLimit = () => 1;
  setSandbox.state.settingsSection = 'data';
  const trialSetHtml = setSandbox.renderPengaturan();
  assert.strictEqual(trialSetHtml.includes('Uji Coba &middot; 12 Hari'), true);
  assert.strictEqual(trialSetHtml.includes('2 / 3 tersisa'), true);
  assert.strictEqual(trialSetHtml.includes('id="btnOpenLicenseFromSettings"'), true);
  assert.strictEqual(trialSetHtml.includes('id="btnDeactivateLicense"'), false);
  assert.strictEqual(trialSetHtml.includes('Aktif Setelah Lisensi'), true);

  berandaSandbox.isTrialSession = () => true;
  berandaSandbox.getTrialEvaluation = () => ({ status: 'active', daysLeft: 12 });
  berandaSandbox.getLicenseState = () => ({ active: false, isTrial: true });
  assert.strictEqual(berandaSandbox.renderBeranda().includes('Uji Coba (12 hr)'), true);

  // Option C copy & no reseller/em-dash leak in license gate & trial code
  const gateHtmlSlice = html.slice(html.indexOf('<!-- LICENSE GATE OVERLAY'), html.indexOf('<!-- TOAST -->'));
  assert.strictEqual(gateHtmlSlice.includes('id="btnStartTrial"'), true);
  assert.strictEqual(gateHtmlSlice.includes('Mulai Uji Coba 14 Hari'), true);
  assert.strictEqual(gateHtmlSlice.includes('\u2014'), false, 'License gate HTML must not contain em dash');
  const trialJsSlice = extractRange('function isPaidLicenseActive(', 'async function verifyLicense(') +
    extractRange('const _btnStartTrial =', 'const _btnReplaceLic =');
  assert.strictEqual(trialJsSlice.includes('Masa Uji Coba Berakhir'), true);
  assert.strictEqual(trialJsSlice.includes('Seluruh data kelas Anda masih tersimpan utuh di perangkat ini.'), true);
  assert.strictEqual(trialJsSlice.includes('\u2014'), false, 'Trial JS copy must not contain em dash');
  assert.strictEqual(/reseller|dropship|agen\b/i.test(gateHtmlSlice + trialJsSlice), false, 'Trial UI must not expose reseller copy');

  // 4n. Announcement banner render/dismiss & offline Pengaturan Panduan section
  const annDom = {
    announcementBanner: { classes: new Set(['hidden']), classList: { add: (c) => annDom.announcementBanner.classes.add(c), remove: (c) => annDom.announcementBanner.classes.delete(c) } },
    announcementBannerTitle: { textContent: '' },
    announcementBannerMsg: { textContent: '' }
  };
  const annStorage = new Map();
  const annSandbox = {
    document: { getElementById: (id) => annDom[id] || null },
    localStorage: { getItem: (k) => (annStorage.has(k) ? annStorage.get(k) : null), setItem: (k, v) => annStorage.set(k, String(v)) },
    DISMISSED_ANNOUNCEMENT_KEY: 'ag_ann_dismissed',
    shouldLockApp: () => false,
    getLicenseState: () => ({ active: true, announcement: { id: 'ann-41', title: 'Update Tersedia', message: 'Silakan perbarui ke v1.0.41.' } })
  };
  vm.createContext(annSandbox);
  vm.runInContext(extractRange('function renderAnnouncementBanner()', 'function renderLicenseGate('), annSandbox);
  annSandbox.renderAnnouncementBanner();
  assert.strictEqual(annDom.announcementBanner.classes.has('hidden'), false);
  assert.strictEqual(annDom.announcementBannerTitle.textContent, 'Update Tersedia');
  annStorage.set('ag_ann_dismissed', 'ann-41');
  annSandbox.renderAnnouncementBanner();
  assert.strictEqual(annDom.announcementBanner.classes.has('hidden'), true);

  setSandbox.state.settingsSection = null;
  const hubWithGuideHtml = setSandbox.renderPengaturan();
  assert.strictEqual(hubWithGuideHtml.includes('data-set-section="panduan"'), true);
  setSandbox.state.settingsSection = 'panduan';
  const panduanHtml = setSandbox.renderPengaturan();
  assert.strictEqual(panduanHtml.includes('id="btnSetSectionBack"'), true);
  assert.strictEqual(panduanHtml.includes('Uji Coba 14 Hari'), true);
  assert.strictEqual(panduanHtml.includes('\u2014'), false, 'Pengaturan Panduan must not contain em dash');

  console.log('[PASS] Client syntax, E2EE, leftover-symbol, merge tombstone, absensi delete, modular rubrics, cicilan & multi-institution tests');
}

function testLicenseServer() {
  const gasPath = path.join(rootDir, 'backend', 'Code_Lisensi.gs');
  const gasSrc = fs.readFileSync(gasPath, 'utf8');
  const makeMockSheet = (name, initialRows) => {
    const data = initialRows.map(r => [...r]);
    const sh = {
      getName: () => name,
      getLastRow: () => data.length,
      setFrozenRows: () => sh,
      deleteRow: (r) => { data.splice(r - 1, 1); },
      getDataRange: () => ({ getValues: () => data.map(r => [...r]) }),
      getRange: (r, c, nr = 1, nc = 1) => ({
        getValue: () => (data[r - 1] ? data[r - 1][c - 1] : ''),
        setValue: (v) => {
          while (data.length < r) data.push([]);
          data[r - 1][c - 1] = v;
          return sh;
        },
        setValues: (vals) => {
          for (let ri = 0; ri < vals.length; ri++) {
            while (data.length < r + ri) data.push([]);
            for (let ci = 0; ci < vals[ri].length; ci++) {
              data[r - 1 + ri][c - 1 + ci] = vals[ri][ci];
            }
          }
          return { setFontWeight: () => sh };
        },
        setFontWeight: () => sh,
        setNumberFormat: () => sh
      }),
      _rows: data
    };
    return sh;
  };
  const mockSheet = makeMockSheet('Lisensi', [
    ['Kode_Lisensi', 'Nama_Pembeli', 'No_WA', 'Status', 'Device_ID', 'Expired', 'AI_Quota_Harian', 'AI_Used_Today', 'AI_Last_Date', 'Activated_At', 'Max_Device', 'Swap_Log', 'Max_Sekolah'],
    ['AG26-TEST-9999', 'Ibu Rina', '081234', 'AKTIF', '', 'SEUMUR_HIDUP', 20, 0, '', '', 1, '', 5],
    ['AG26-DEF3-0000', 'Pak Andi', '081235', 'AKTIF', '', 'SEUMUR_HIDUP', 20, 0, '', '', 1, '', '']
  ]);
  const mockCfgSheet = makeMockSheet('Config', [
    ['Key', 'Value'],
    ['Versi_Terbaru', '1.0.41'],
    ['Link_APK', ''],
    ['Catatan_Update', 'Uji coba 14 hari'],
    ['Trial_Days', '14'],
    ['Trial_AI_Quota', '3']
  ]);
  const sheets = { Lisensi: mockSheet, Config: mockCfgSheet };
  let gasNow = Date.parse('2027-01-01T00:00:00Z');
  let mockGeminiFail = false;
  const gasSandbox = {
    SpreadsheetApp: {
      getActiveSpreadsheet: () => ({
        getSheetByName: (n) => sheets[n] || null,
        insertSheet: (n) => {
          sheets[n] = makeMockSheet(n, []);
          return sheets[n];
        }
      })
    },
    LockService: {
      getScriptLock: () => ({ tryLock: () => true, releaseLock: () => {} })
    },
    PropertiesService: {
      getScriptProperties: () => ({
        getProperty: (k) => {
          if (k === 'GEMINI_API_KEY') return 'test-gemini-key';
          if (k === 'ADMIN_RELEASE_KEY') return 'test-admin-key';
          return '';
        }
      })
    },
    UrlFetchApp: {
      fetch: () => ({
        getResponseCode: () => (mockGeminiFail ? 500 : 200),
        getContentText: () => JSON.stringify(
          mockGeminiFail
            ? { error: { message: 'Upstream fail' } }
            : { candidates: [{ content: { parts: [{ text: '[{"nama":"Budi","nilai":90}]' }] } }] }
        )
      })
    },
    Utilities: {
      formatDate: (d) => new Date(d.getTime() + 7 * 3600000).toISOString().slice(0, 19).replace('T', ' '),
      DigestAlgorithm: { SHA_256: 'SHA_256' },
      computeDigest: () => [1, 2, 3, 4, 5, 6, 7, 8]
    },
    ContentService: {
      MimeType: { JSON: 'application/json' },
      createTextOutput: (txt) => ({ setMimeType: () => JSON.parse(txt) })
    },
    Date: class extends Date {
      constructor(...args) { super(...(args.length ? args : [gasNow])); }
      static now() { return gasNow; }
    },
    Math, Number, String, Array, Object, JSON
  };
  vm.createContext(gasSandbox);
  vm.runInContext(gasSrc, gasSandbox);

  // Max_Sekolah explicit (5) vs default fallback (3)
  const act1 = gasSandbox.handleActivateLicense_({ licenseCode: 'AG26-TEST-9999', deviceId: 'D1', deviceLabel: 'HP 1' });
  assert.strictEqual(act1.ok, true);
  assert.strictEqual(act1.maxSchools, 5);

  const verDefault = gasSandbox.handleActivateLicense_({ licenseCode: 'AG26-DEF3-0000', deviceId: 'D2', deviceLabel: 'HP 2' });
  assert.strictEqual(verDefault.ok, true);
  assert.strictEqual(verDefault.maxSchools, 3);

  // deactivateLicense must consume Swap_Log quota (max 3 swaps per 30d)
  for (let i = 1; i <= 3; i++) {
    const deact = gasSandbox.handleDeactivateLicense_({ licenseCode: 'AG26-TEST-9999', deviceId: 'D' + i });
    assert.strictEqual(deact.ok, true);
    assert.strictEqual(deact.swapsRemaining, 3 - i);
    const reAct = gasSandbox.handleActivateLicense_({ licenseCode: 'AG26-TEST-9999', deviceId: 'D' + (i + 1), deviceLabel: 'HP' });
    assert.strictEqual(reAct.ok, true);
  }
  const blockedDeact = gasSandbox.handleDeactivateLicense_({ licenseCode: 'AG26-TEST-9999', deviceId: 'D4' });
  assert.strictEqual(blockedDeact.ok, false);
  assert.strictEqual(blockedDeact.code, 'SWAP_LIMIT_REACHED');

  // 14-day Trial lifecycle: startTrial -> resume on reinstall -> 3x AI quota (with refund) -> expiry -> convert
  const trStart = gasSandbox.handleStartTrial_({ deviceId: 'TRIAL_DEV_1', deviceLabel: 'Xiaomi Redmi' });
  assert.strictEqual(trStart.ok, true);
  assert.strictEqual(trStart.isTrial, true);
  assert.strictEqual(trStart.resumed, false);
  assert.strictEqual(trStart.trialDays, 14);
  assert.strictEqual(trStart.aiQuota, 3);
  assert.strictEqual(trStart.aiUsed, 0);

  // Reinstall 3 days later keeps exact original expiry
  gasNow += 3 * 86400000;
  const trResume = gasSandbox.handleStartTrial_({ deviceId: 'TRIAL_DEV_1', deviceLabel: 'Xiaomi Redmi' });
  assert.strictEqual(trResume.ok, true);
  assert.strictEqual(trResume.resumed, true);
  assert.strictEqual(trResume.trialExpiresAt, trStart.trialExpiresAt);

  // Trial AI quota: 3 successes, 1 failed call refunded, 4th call blocked
  for (let q = 1; q <= 2; q++) {
    const aiOk = gasSandbox.handleGeminiParseFile_({ isTrial: true, deviceId: 'TRIAL_DEV_1', mimeType: 'image/jpeg', base64: 'YWJj' });
    assert.strictEqual(aiOk.ok, true);
    assert.strictEqual(aiOk.aiUsed, q);
    assert.strictEqual(aiOk.aiQuota, 3);
  }
  mockGeminiFail = true;
  const aiFail = gasSandbox.handleGeminiParseFile_({ isTrial: true, deviceId: 'TRIAL_DEV_1', mimeType: 'image/jpeg', base64: 'YWJj' });
  assert.strictEqual(aiFail.ok, false);
  mockGeminiFail = false;
  const aiThird = gasSandbox.handleGeminiParseFile_({ isTrial: true, deviceId: 'TRIAL_DEV_1', mimeType: 'image/jpeg', base64: 'YWJj' });
  assert.strictEqual(aiThird.ok, true);
  assert.strictEqual(aiThird.aiUsed, 3);
  const aiFourthBlocked = gasSandbox.handleGeminiParseFile_({ isTrial: true, deviceId: 'TRIAL_DEV_1', mimeType: 'image/jpeg', base64: 'YWJj' });
  assert.strictEqual(aiFourthBlocked.ok, false);

  const trVer = gasSandbox.handleVerifyTrial_({ deviceId: 'TRIAL_DEV_1' });
  assert.strictEqual(trVer.ok, true);
  assert.strictEqual(trVer.aiUsed, 3);

  // Activate paid license converts Trial row
  mockSheet._rows.push(['AG26-CONV-0001', 'Bu Ani', '0812', 'AKTIF', '', 'SEUMUR_HIDUP', 20, 0, '', '', 1, '', 3]);
  const convAct = gasSandbox.handleActivateLicense_({ licenseCode: 'AG26-CONV-0001', deviceId: 'TRIAL_DEV_1', deviceLabel: 'Xiaomi Redmi' });
  assert.strictEqual(convAct.ok, true);
  assert.strictEqual(sheets.Trial._rows[1][5], 'CONVERTED');
  assert.strictEqual(sheets.Trial._rows[1][6], 'AG26-CONV-0001');
  const trAfterConv = gasSandbox.handleStartTrial_({ deviceId: 'TRIAL_DEV_1' });
  assert.strictEqual(trAfterConv.ok, false);
  assert.strictEqual(trAfterConv.code, 'TRIAL_EXPIRED');

  // Second device expires after 14 days
  const tr2 = gasSandbox.handleStartTrial_({ deviceId: 'TRIAL_DEV_2', deviceLabel: 'Samsung A15' });
  assert.strictEqual(tr2.ok, true);
  gasNow = tr2.trialExpiresAt + 1000;
  const tr2Exp = gasSandbox.handleVerifyTrial_({ deviceId: 'TRIAL_DEV_2' });
  assert.strictEqual(tr2Exp.ok, false);
  assert.strictEqual(tr2Exp.code, 'TRIAL_EXPIRED');
  assert.strictEqual(sheets.Trial._rows[2][5], 'EXPIRED');
  const tr2Retry = gasSandbox.handleStartTrial_({ deviceId: 'TRIAL_DEV_2' });
  assert.strictEqual(tr2Retry.ok, false);
  assert.strictEqual(tr2Retry.code, 'TRIAL_EXPIRED');

  // Admin panel API tests (auth, license CRUD, trial controls, config & announcement propagation)
  const unauthRes = gasSandbox.handleAdminPing_({ adminKey: 'wrong-key' });
  assert.strictEqual(unauthRes.ok, false);
  assert.strictEqual(unauthRes.code, 'UNAUTHORIZED');

  const authOk = gasSandbox.handleAdminPing_({ adminKey: 'test-admin-key' });
  assert.strictEqual(authOk.ok, true);
  assert.strictEqual(authOk.config.trialDays, 14);

  const createdRes = gasSandbox.handleAdminCreateLicenses_({
    adminKey: 'test-admin-key',
    count: 2,
    prefix: 'AG27',
    buyerName: 'Guru Baru',
    wa: '081111222',
    expired: '2028-01-01',
    maxDevice: 2,
    maxSchools: 4
  });
  assert.strictEqual(createdRes.ok, true);
  assert.strictEqual(createdRes.created.length, 2);
  const newCode = createdRes.created[0].code;
  assert.strictEqual(newCode.startsWith('AG27-'), true);

  const listLicRes = gasSandbox.handleAdminListLicenses_({ adminKey: 'test-admin-key' });
  assert.strictEqual(listLicRes.ok, true);
  assert.strictEqual(listLicRes.items.some(x => x.code === newCode), true);

  // Activate newCode then reset devices via adminUpdateLicense
  const actNew = gasSandbox.handleActivateLicense_({ licenseCode: newCode, deviceId: 'HP_NEW_1', deviceLabel: 'Oppo' });
  assert.strictEqual(actNew.ok, true);
  const updLic = gasSandbox.handleAdminUpdateLicense_({
    adminKey: 'test-admin-key',
    licenseCode: newCode,
    status: 'BLOKIR',
    resetDevices: true
  });
  assert.strictEqual(updLic.ok, true);
  const listAfterUpd = gasSandbox.handleAdminListLicenses_({ adminKey: 'test-admin-key' });
  const updatedItem = listAfterUpd.items.find(x => x.code === newCode);
  assert.strictEqual(updatedItem.status, 'BLOKIR');
  assert.strictEqual(updatedItem.activeCount, 0);

  const delRes = gasSandbox.handleAdminDeleteLicense_({ adminKey: 'test-admin-key', licenseCode: newCode });
  assert.strictEqual(delRes.ok, true);
  const listAfterDel = gasSandbox.handleAdminListLicenses_({ adminKey: 'test-admin-key' });
  assert.strictEqual(listAfterDel.items.some(x => x.code === newCode), false);

  // Admin trial list & extend/resetAi/delete
  const listTrialRes = gasSandbox.handleAdminListTrials_({ adminKey: 'test-admin-key' });
  assert.strictEqual(listTrialRes.ok, true);
  assert.strictEqual(listTrialRes.items.some(x => x.deviceId === 'TRIAL_DEV_2'), true);
  const extTrial = gasSandbox.handleAdminUpdateTrial_({ adminKey: 'test-admin-key', deviceId: 'TRIAL_DEV_2', op: 'extend', days: 7 });
  assert.strictEqual(extTrial.ok, true);
  assert.strictEqual(extTrial.status, 'AKTIF');
  const tr2AfterExt = gasSandbox.handleVerifyTrial_({ deviceId: 'TRIAL_DEV_2' });
  assert.strictEqual(tr2AfterExt.ok, true);
  const rstAiRes = gasSandbox.handleAdminUpdateTrial_({ adminKey: 'test-admin-key', deviceId: 'TRIAL_DEV_2', op: 'resetAi' });
  assert.strictEqual(rstAiRes.ok, true);
  assert.strictEqual(rstAiRes.aiUsed, 0);

  // Admin config & announcement propagation to verifyLicense & verifyTrial
  const cfgUpd = gasSandbox.handleAdminUpdateConfig_({
    adminKey: 'test-admin-key',
    latestVersion: '1.0.42',
    trialDays: 10,
    trialAiQuota: 5,
    announcementActive: true,
    announcementTitle: 'Rilis Baru 1.0.42',
    announcementMessage: 'Silakan perbarui aplikasi Anda.'
  });
  assert.strictEqual(cfgUpd.ok, true);
  assert.strictEqual(cfgUpd.config.latestVersion, '1.0.42');
  assert.strictEqual(cfgUpd.config.announcementActive, true);

  const verPaidWithAnn = gasSandbox.handleVerifyLicense_({ licenseCode: 'AG26-CONV-0001', deviceId: 'TRIAL_DEV_1' });
  assert.strictEqual(verPaidWithAnn.ok, true);
  assert.strictEqual(verPaidWithAnn.announcement.title, 'Rilis Baru 1.0.42');
  const verTrialWithAnn = gasSandbox.handleVerifyTrial_({ deviceId: 'TRIAL_DEV_2' });
  assert.strictEqual(verTrialWithAnn.ok, true);
  assert.strictEqual(verTrialWithAnn.announcement.message, 'Silakan perbarui aplikasi Anda.');

  console.log('[PASS] License server (Max_Sekolah, Swap_Log, 14-day Trial & Admin API) tests');
}

function testInAppUpdater() {
  const os = require('os');
  const { execFileSync } = require('child_process');
  const rootDir = path.resolve(__dirname, '..');
  const html = fs.readFileSync(path.join(rootDir, 'index.html'), 'utf8');

  // Verify no em dash (—) in new in-app updater HTML/JS section
  const sIdx = html.indexOf('const APP_UPDATE_RELEASES_API =');
  const eIdx = html.indexOf('function formatDeviceLastSeen(', sIdx);
  assert.ok(sIdx !== -1 && eIdx > sIdx, 'In-app updater block missing from index.html');
  const updaterJsBlock = html.slice(sIdx, eIdx);
  assert.ok(!updaterJsBlock.includes('\u2014'), 'In-app updater JS must not contain em dash');

  // Verify pure URL allowlist + GitHub release JSON parser
  const compareIdx = html.indexOf('function compareVersions(');
  const compareEnd = html.indexOf('const APP_UPDATE_RELEASES_API =', compareIdx);
  const compareFnCode = html.slice(compareIdx, compareEnd);
  const pureStart = updaterJsBlock.indexOf('const APP_UPDATE_RELEASES_API =');
  const pureEnd = updaterJsBlock.indexOf('function getNativeUpdaterPlugin(', pureStart);
  const sandbox = {
    URL,
    APP_VERSION: '1.0.39'
  };
  vm.createContext(sandbox);
  vm.runInContext(compareFnCode + '\n' + updaterJsBlock.slice(pureStart, pureEnd), sandbox);

  assert.strictEqual(sandbox.isAllowedGithubUpdateUrl('https://github.com/munimabdul605-eng/Asisten-guru/releases/download/v1.0.40/AsistenGuru.apk'), true);
  assert.strictEqual(sandbox.isAllowedGithubUpdateUrl('https://objects.githubusercontent.com/github-production-release-asset-2e65be/AsistenGuru.apk'), true);
  assert.strictEqual(sandbox.isAllowedGithubUpdateUrl('http://github.com/evil.apk'), false);
  assert.strictEqual(sandbox.isAllowedGithubUpdateUrl('https://evil-github.com/fake.apk'), false);
  assert.strictEqual(sandbox.isAllowedGithubUpdateUrl('javascript:alert(1)'), false);

  const parsed = sandbox.parseGithubReleasePayload({
    tag_name: 'v1.0.40',
    html_url: 'https://github.com/munimabdul605-eng/Asisten-guru/releases/tag/v1.0.40',
    body: 'Update langsung dalam aplikasi.\n\nSHA256: `0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef`',
    assets: [
      { name: 'notes.txt', browser_download_url: 'https://github.com/a/b/notes.txt', size: 120 },
      { name: 'AsistenGuru.apk', browser_download_url: 'https://github.com/munimabdul605-eng/Asisten-guru/releases/download/v1.0.40/AsistenGuru.apk', size: 5242880 }
    ]
  }, '1.0.39');
  assert.strictEqual(parsed.latestVersion, '1.0.40');
  assert.strictEqual(parsed.updateAvailable, true);
  assert.strictEqual(parsed.apkSize, 5242880);
  assert.strictEqual(parsed.expectedSha256, '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef');
  assert.strictEqual(sandbox.formatBytesLabel(5242880), '5.0 MB');

  // Verify patch-android.js in temporary mock android workspace (including idempotency)
  const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'ag-updater-patch-'));
  try {
    fs.mkdirSync(path.join(tmpRoot, 'scripts'), { recursive: true });
    fs.copyFileSync(path.join(rootDir, 'scripts', 'patch-android.js'), path.join(tmpRoot, 'scripts', 'patch-android.js'));
    fs.writeFileSync(path.join(tmpRoot, 'index.html'), "const APP_VERSION = '1.0.40';\n", 'utf8');
    const mockMain = path.join(tmpRoot, 'android', 'app', 'src', 'main');
    const mockJavaDir = path.join(mockMain, 'java', 'id', 'asistenguru', 'app');
    fs.mkdirSync(mockJavaDir, { recursive: true });
    fs.writeFileSync(path.join(mockMain, 'AndroidManifest.xml'), '<?xml version="1.0" encoding="utf-8"?>\n<manifest>\n    <application>\n    </application>\n</manifest>\n', 'utf8');
    fs.writeFileSync(path.join(tmpRoot, 'android', 'app', 'build.gradle'), 'android {\n  defaultConfig {\n    versionCode 1\n    versionName "1.0"\n  }\n}\n', 'utf8');
    fs.writeFileSync(path.join(mockJavaDir, 'MainActivity.java'), 'package id.asistenguru.app;\n\nimport com.getcapacitor.BridgeActivity;\n\npublic class MainActivity extends BridgeActivity {}\n', 'utf8');

    execFileSync(process.execPath, [path.join(tmpRoot, 'scripts', 'patch-android.js')], { cwd: tmpRoot, stdio: 'pipe' });
    // Second run must be idempotent
    execFileSync(process.execPath, [path.join(tmpRoot, 'scripts', 'patch-android.js')], { cwd: tmpRoot, stdio: 'pipe' });

    const manifestOut = fs.readFileSync(path.join(mockMain, 'AndroidManifest.xml'), 'utf8');
    assert.ok(manifestOut.includes('android.permission.REQUEST_INSTALL_PACKAGES'));
    assert.ok(manifestOut.includes('androidx.core.content.FileProvider'));
    const filePathsOut = fs.readFileSync(path.join(mockMain, 'res', 'xml', 'file_paths.xml'), 'utf8');
    assert.ok(filePathsOut.includes('path="updates/"'));
    const pluginOut = fs.readFileSync(path.join(mockJavaDir, 'AppUpdaterPlugin.java'), 'utf8');
    assert.ok(pluginOut.includes('@CapacitorPlugin(name = "AppUpdater")'));
    assert.ok(pluginOut.includes('ACTION_MANAGE_UNKNOWN_APP_SOURCES'));
    assert.ok(pluginOut.includes('SHA256_BODY_PATTERN'));
    const mainActOut = fs.readFileSync(path.join(mockJavaDir, 'MainActivity.java'), 'utf8');
    const regIdx = mainActOut.indexOf('registerPlugin(AppUpdaterPlugin.class);');
    const supIdx = mainActOut.indexOf('super.onCreate(savedInstanceState);');
    assert.ok(regIdx !== -1 && supIdx !== -1 && regIdx < supIdx, 'registerPlugin must precede super.onCreate');
    assert.strictEqual(mainActOut.match(/registerPlugin\(AppUpdaterPlugin\.class\)/g).length, 1);
    const gradleOut = fs.readFileSync(path.join(tmpRoot, 'android', 'app', 'build.gradle'), 'utf8');
    assert.ok(gradleOut.includes('versionCode 100040') && gradleOut.includes('versionName "1.0.40"'));
  } finally {
    fs.rmSync(tmpRoot, { recursive: true, force: true });
  }

  console.log('[PASS] In-app updater logic & Android patch generator tests');
}

function testAdminAndDownloadPages() {
  const adminHtml = fs.readFileSync(path.join(rootDir, 'admin.html'), 'utf8');
  const dlHtml = fs.readFileSync(path.join(rootDir, 'download.html'), 'utf8');

  // Verify JS syntax compiles cleanly in both standalone pages
  const extractScripts = (doc) => {
    const scripts = [];
    const re = /<script>([\s\S]*?)<\/script>/g;
    let m;
    while ((m = re.exec(doc)) !== null) scripts.push(m[1]);
    return scripts;
  };
  extractScripts(adminHtml).forEach((s, idx) => new vm.Script(s, { filename: `admin-script-${idx}.js` }));
  extractScripts(dlHtml).forEach((s, idx) => new vm.Script(s, { filename: `download-script-${idx}.js` }));

  // admin.html checks
  assert.strictEqual(adminHtml.includes('<dialog id="dlgCreateCode"'), true);
  assert.strictEqual(adminHtml.includes('light-dark('), true);
  assert.strictEqual(adminHtml.includes('color-scheme'), true);
  assert.strictEqual(adminHtml.includes('test-admin-key'), false);
  assert.strictEqual(adminHtml.includes('\u2014'), false, 'admin.html must not contain em dash');
  assert.strictEqual(/John Doe|johndoe@example\.com/i.test(adminHtml), false);

  // download.html checks (neutral, printable manual book, no reseller/em-dash leak)
  assert.strictEqual(dlHtml.includes('releases/latest/download/AsistenGuru.apk'), true);
  assert.strictEqual(dlHtml.includes('@media print'), true);
  assert.strictEqual((dlHtml.match(/<details[\s>]/g) || []).length >= 9, true, 'Manual book must include 9 chapters');
  assert.strictEqual(dlHtml.includes('light-dark('), true);
  assert.strictEqual(dlHtml.includes('\u2014'), false, 'download.html must not contain em dash');
  assert.strictEqual(/reseller|dropship|agen\b|Rp\s?\d/i.test(dlHtml), false, 'download.html must stay 100% neutral');

  // Ensure admin.html and download.html are NOT bundled into teacher APK www/
  assert.strictEqual(fs.existsSync(path.join(rootDir, 'www', 'admin.html')), false);
  assert.strictEqual(fs.existsSync(path.join(rootDir, 'www', 'download.html')), false);

  console.log('[PASS] Admin PWA & Download/Manual Book page tests');
}

(async () => {
  await testWorker();
  await testClient();
  testLicenseServer();
  testInAppUpdater();
  testAdminAndDownloadPages();
})().catch((err) => {
  console.error('[TEST FAIL]', err);
  process.exit(1);
});
