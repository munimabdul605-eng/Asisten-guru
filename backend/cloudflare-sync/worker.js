const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, Authorization'
};

const TOKEN_TTL_MS = 7 * 24 * 60 * 60 * 1000;
const MAX_DATA_BLOB_LEN = 1500000;
const MAX_PHOTO_BLOB_LEN = 524288;
const MAX_REQUEST_BYTES = 2200000;
const DEFAULT_MAX_SCHOOLS = 3;

function normalizeWorkspaceId(raw) {
  const s = String(raw || '').trim();
  if (!s || s === 'default') return 'default';
  return /^[a-zA-Z0-9_-]{2,48}$/.test(s) ? s : null;
}

function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      ...CORS_HEADERS
    }
  });
}

async function sha256Hex(str) {
  const bytes = new TextEncoder().encode(String(str || ''));
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

function randomTokenHex(byteLen = 32) {
  const buf = new Uint8Array(byteLen);
  crypto.getRandomValues(buf);
  return Array.from(buf)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

async function readJsonBody(request) {
  try {
    const contentLen = Number(request.headers.get('Content-Length') || 0);
    if (Number.isFinite(contentLen) && contentLen > MAX_REQUEST_BYTES) {
      return null;
    }
    const text = await request.text();
    if (text.length > MAX_REQUEST_BYTES) return null;
    return text ? JSON.parse(text) : {};
  } catch (e) {
    return null;
  }
}

async function authenticate(request, env) {
  const authHeader = request.headers.get('Authorization') || '';
  const m = /^Bearer\s+([a-zA-Z0-9._-]+)$/i.exec(authHeader.trim());
  if (!m) return null;
  const tokenHash = await sha256Hex(m[1]);
  const row = await env.DB.prepare(
    'SELECT token_hash, license_code, device_id, expires_at FROM sync_tokens WHERE token_hash = ? AND expires_at > ?'
  )
    .bind(tokenHash, Date.now())
    .first();
  if (!row) return null;
  return {
    tokenHash: row.token_hash,
    licenseCode: row.license_code,
    deviceId: row.device_id
  };
}

async function getWorkspaceMeta(env, licenseCode) {
  const row = await env.DB.prepare(
    'SELECT rev, updated_at, payload_hash, photo_hash FROM sync_workspaces WHERE license_code = ?'
  )
    .bind(licenseCode)
    .first();
  if (!row) {
    return { rev: 0, updatedAt: 0, payloadHash: '', photoHash: '' };
  }
  return {
    rev: Number(row.rev) || 0,
    updatedAt: Number(row.updated_at) || 0,
    payloadHash: String(row.payload_hash || ''),
    photoHash: String(row.photo_hash || '')
  };
}

async function getLicenseMaxSchools(env, licenseCode) {
  const row = await env.DB.prepare(
    'SELECT max_schools FROM sync_license_limits WHERE license_code = ?'
  )
    .bind(licenseCode)
    .first();
  const n = Number(row && row.max_schools);
  return Number.isFinite(n) && n >= 1 ? Math.min(20, Math.floor(n)) : DEFAULT_MAX_SCHOOLS;
}

async function upsertLicenseMaxSchools(env, licenseCode, maxSchools, now) {
  const clean = Math.min(20, Math.max(1, Math.floor(Number(maxSchools) || DEFAULT_MAX_SCHOOLS)));
  await env.DB.prepare(
    'INSERT INTO sync_license_limits (license_code, max_schools, updated_at) VALUES (?, ?, ?) ON CONFLICT(license_code) DO UPDATE SET max_schools = excluded.max_schools, updated_at = excluded.updated_at'
  )
    .bind(licenseCode, clean, now)
    .run();
  return clean;
}

function formatMetaRow(row) {
  if (!row) return { rev: 0, updatedAt: 0, payloadHash: '', photoHash: '' };
  return {
    rev: Number(row.rev) || 0,
    updatedAt: Number(row.updated_at) || 0,
    payloadHash: String(row.payload_hash || ''),
    photoHash: String(row.photo_hash || '')
  };
}

function formatPullRow(row, includePhoto) {
  if (!row) {
    return {
      ok: true,
      rev: 0,
      updatedAt: 0,
      payloadHash: '',
      dataBlob: '',
      photoHash: '',
      ...(includePhoto ? { photoBlob: '' } : {})
    };
  }
  return {
    ok: true,
    rev: Number(row.rev) || 0,
    updatedAt: Number(row.updated_at) || 0,
    payloadHash: String(row.payload_hash || ''),
    dataBlob: String(row.data_blob || ''),
    photoHash: String(row.photo_hash || ''),
    ...(includePhoto ? { photoBlob: String(row.photo_blob || '') } : {})
  };
}

async function getManifestMeta(env, licenseCode) {
  const row = await env.DB.prepare(
    'SELECT rev, updated_at, payload_hash, photo_hash FROM sync_manifests WHERE license_code = ?'
  )
    .bind(licenseCode)
    .first();
  return formatMetaRow(row);
}

async function getSchoolWorkspaceMeta(env, licenseCode, workspaceId) {
  if (workspaceId === 'default') return getWorkspaceMeta(env, licenseCode);
  const row = await env.DB.prepare(
    'SELECT rev, updated_at, payload_hash, photo_hash FROM sync_school_workspaces WHERE license_code = ? AND workspace_id = ?'
  )
    .bind(licenseCode, workspaceId)
    .first();
  return formatMetaRow(row);
}

async function pullBlobFromTable(env, table, whereClause, bindArgs, includePhoto) {
  const cols = includePhoto
    ? 'rev, updated_at, payload_hash, data_blob, photo_hash, photo_blob'
    : 'rev, updated_at, payload_hash, data_blob, photo_hash';
  const row = await env.DB.prepare(`SELECT ${cols} FROM ${table} WHERE ${whereClause}`)
    .bind(...bindArgs)
    .first();
  return json(formatPullRow(row, includePhoto));
}

function validatePushPayload(body) {
  if (!body || typeof body !== 'object') {
    return { error: 'Payload JSON tidak valid.' };
  }
  const baseRev = Number(body.baseRev);
  const payloadHash = String(body.payloadHash || '');
  const dataBlob = body.dataBlob;
  const photoUpdated = Boolean(body.photoUpdated);
  const photoHash = String(body.photoHash || '');
  const photoBlob = body.photoBlob === undefined ? '' : body.photoBlob;

  if (!Number.isInteger(baseRev) || baseRev < 0) {
    return { error: 'baseRev tidak valid.' };
  }
  if (typeof dataBlob !== 'string' || dataBlob.length === 0 || dataBlob.length > MAX_DATA_BLOB_LEN) {
    return { error: 'Ukuran data sinkronisasi tidak valid.' };
  }
  if (photoUpdated && (typeof photoBlob !== 'string' || photoBlob.length > MAX_PHOTO_BLOB_LEN)) {
    return { error: 'Ukuran foto profil melebihi batas.' };
  }
  return { baseRev, payloadHash, dataBlob, photoUpdated, photoHash, photoBlob };
}

export default {
  async fetch(request, env) {
    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: CORS_HEADERS });
    }

    const url = new URL(request.url);
    const path = url.pathname.replace(/\/+$/, '') || '/';

    if (request.method === 'GET' && path === '/health') {
      return json({ ok: true, service: 'asisten-guru-sync', ts: Date.now() });
    }

    if (request.method === 'POST' && path === '/auth') {
      const body = await readJsonBody(request);
      if (!body || typeof body !== 'object') {
        return json({ ok: false, error: 'Payload JSON tidak valid.' }, 400);
      }
      const licenseCode = String(body.licenseCode || '').trim().toUpperCase();
      const deviceId = String(body.deviceId || '').trim();
      const deviceLabel = String(body.deviceLabel || '').trim() || 'Perangkat';
      const appVersion = String(body.appVersion || '').trim();

      if (!licenseCode || !deviceId) {
        return json({ ok: false, error: 'Kode lisensi dan ID perangkat wajib diisi.' }, 400);
      }
      if (!/^[A-Z0-9_-]{4,48}$/.test(licenseCode)) {
        return json({ ok: false, error: 'Format kode lisensi tidak valid.' }, 400);
      }
      if (!env.LICENSE_SERVER_URL) {
        return json({ ok: false, error: 'LICENSE_SERVER_URL belum dikonfigurasi pada server.' }, 500);
      }

      let verJson = null;
      try {
        const verRes = await fetch(env.LICENSE_SERVER_URL, {
          method: 'POST',
          headers: { 'Content-Type': 'text/plain;charset=utf-8' },
          redirect: 'follow',
          body: JSON.stringify({
            action: 'verifyLicense',
            licenseCode,
            deviceId,
            deviceLabel,
            appVersion
          })
        });
        verJson = await verRes.json();
      } catch (err) {
        return json({ ok: false, error: 'Gagal menghubungi server verifikasi lisensi.' }, 502);
      }

      if (!verJson || !verJson.ok) {
        return json(
          {
            ok: false,
            code: (verJson && verJson.code) || 'LICENSE_INVALID',
            error: (verJson && verJson.error) || 'Lisensi tidak valid.'
          },
          403
        );
      }

      const token = randomTokenHex(32);
      const tokenHash = await sha256Hex(token);
      const now = Date.now();
      const expiresAt = now + TOKEN_TTL_MS;

      await env.DB.prepare(
        'DELETE FROM sync_tokens WHERE license_code = ? AND (expires_at <= ? OR device_id = ?)'
      )
        .bind(licenseCode, now, deviceId)
        .run();

      if (Array.isArray(verJson.activeDeviceIds) && verJson.activeDeviceIds.length > 0) {
        const cleanIds = verJson.activeDeviceIds.map((id) => String(id || '').trim()).filter(Boolean);
        if (cleanIds.length > 0) {
          const placeholders = cleanIds.map(() => '?').join(', ');
          await env.DB.prepare(
            `DELETE FROM sync_tokens WHERE license_code = ? AND device_id NOT IN (${placeholders})`
          )
            .bind(licenseCode, ...cleanIds)
            .run();
        }
      }

      await env.DB.prepare(
        'INSERT INTO sync_tokens (token_hash, license_code, device_id, created_at, expires_at) VALUES (?, ?, ?, ?, ?)'
      )
        .bind(tokenHash, licenseCode, deviceId, now, expiresAt)
        .run();

      const maxSchools = await upsertLicenseMaxSchools(env, licenseCode, verJson.maxSchools, now);
      const meta = await getWorkspaceMeta(env, licenseCode);
      const manifestMeta = await getManifestMeta(env, licenseCode);
      return json({
        ok: true,
        token,
        expiresAt,
        maxSchools,
        rev: meta.rev,
        updatedAt: meta.updatedAt,
        payloadHash: meta.payloadHash,
        photoHash: meta.photoHash,
        manifestRev: manifestMeta.rev,
        manifestUpdatedAt: manifestMeta.updatedAt
      });
    }

    if (request.method === 'POST' && path === '/logout') {
      const auth = await authenticate(request, env);
      if (!auth) {
        return json({ ok: false, code: 'UNAUTHORIZED', error: 'Sesi sync tidak valid.' }, 401);
      }
      await env.DB.prepare('DELETE FROM sync_tokens WHERE token_hash = ?').bind(auth.tokenHash).run();
      return json({ ok: true });
    }

    if (request.method === 'GET' && path === '/sync/manifest/meta') {
      const auth = await authenticate(request, env);
      if (!auth) return json({ ok: false, code: 'UNAUTHORIZED', error: 'Sesi sync tidak valid.' }, 401);
      const meta = await getManifestMeta(env, auth.licenseCode);
      return json({ ok: true, ...meta });
    }

    if (request.method === 'GET' && path === '/sync/manifest/pull') {
      const auth = await authenticate(request, env);
      if (!auth) return json({ ok: false, code: 'UNAUTHORIZED', error: 'Sesi sync tidak valid.' }, 401);
      const includePhoto = url.searchParams.get('includePhoto') === '1';
      return pullBlobFromTable(env, 'sync_manifests', 'license_code = ?', [auth.licenseCode], includePhoto);
    }

    if (request.method === 'POST' && path === '/sync/manifest/push') {
      const auth = await authenticate(request, env);
      if (!auth) return json({ ok: false, code: 'UNAUTHORIZED', error: 'Sesi sync tidak valid.' }, 401);
      const body = await readJsonBody(request);
      const parsed = validatePushPayload(body);
      if (parsed.error) return json({ ok: false, error: parsed.error }, 400);

      const { baseRev, payloadHash, dataBlob, photoUpdated, photoHash, photoBlob } = parsed;
      const updatedAt = Date.now();
      let changes = 0;

      if (baseRev === 0) {
        const res = await env.DB.prepare(
          'INSERT OR IGNORE INTO sync_manifests (license_code, rev, updated_at, payload_hash, data_blob, photo_hash, photo_blob) VALUES (?, 1, ?, ?, ?, ?, ?)'
        )
          .bind(auth.licenseCode, updatedAt, payloadHash, dataBlob, photoUpdated ? photoHash : '', photoUpdated ? photoBlob : '')
          .run();
        changes = (res && res.meta && Number(res.meta.changes)) || 0;
      } else if (photoUpdated) {
        const res = await env.DB.prepare(
          'UPDATE sync_manifests SET rev = rev + 1, updated_at = ?, payload_hash = ?, data_blob = ?, photo_hash = ?, photo_blob = ? WHERE license_code = ? AND rev = ?'
        )
          .bind(updatedAt, payloadHash, dataBlob, photoHash, photoBlob, auth.licenseCode, baseRev)
          .run();
        changes = (res && res.meta && Number(res.meta.changes)) || 0;
      } else {
        const res = await env.DB.prepare(
          'UPDATE sync_manifests SET rev = rev + 1, updated_at = ?, payload_hash = ?, data_blob = ? WHERE license_code = ? AND rev = ?'
        )
          .bind(updatedAt, payloadHash, dataBlob, auth.licenseCode, baseRev)
          .run();
        changes = (res && res.meta && Number(res.meta.changes)) || 0;
      }

      if (changes === 1) {
        const meta = await getManifestMeta(env, auth.licenseCode);
        return json({
          ok: true,
          rev: meta.rev || baseRev + 1,
          updatedAt: meta.updatedAt || updatedAt,
          payloadHash: meta.payloadHash || payloadHash,
          photoHash: meta.photoHash
        });
      }

      const current = await env.DB.prepare(
        'SELECT rev, updated_at, payload_hash, data_blob, photo_hash, photo_blob FROM sync_manifests WHERE license_code = ?'
      )
        .bind(auth.licenseCode)
        .first();
      return json(
        {
          ok: false,
          code: 'CONFLICT',
          rev: current ? Number(current.rev) || 0 : 0,
          updatedAt: current ? Number(current.updated_at) || 0 : 0,
          payloadHash: current ? String(current.payload_hash || '') : '',
          dataBlob: current ? String(current.data_blob || '') : '',
          photoHash: current ? String(current.photo_hash || '') : '',
          photoBlob: current ? String(current.photo_blob || '') : ''
        },
        409
      );
    }

    if (request.method === 'POST' && path === '/sync/workspace/delete') {
      const auth = await authenticate(request, env);
      if (!auth) return json({ ok: false, code: 'UNAUTHORIZED', error: 'Sesi sync tidak valid.' }, 401);
      const body = await readJsonBody(request);
      if (!body || typeof body !== 'object') return json({ ok: false, error: 'Payload JSON tidak valid.' }, 400);
      const wsId = normalizeWorkspaceId(body.workspaceId);
      if (!wsId || wsId === 'default') {
        return json({ ok: false, error: 'workspaceId tidak valid atau tidak dapat dihapus.' }, 400);
      }
      const res = await env.DB.prepare(
        'DELETE FROM sync_school_workspaces WHERE license_code = ? AND workspace_id = ?'
      )
        .bind(auth.licenseCode, wsId)
        .run();
      const deleted = ((res && res.meta && Number(res.meta.changes)) || 0) > 0;
      return json({ ok: true, workspaceId: wsId, deleted });
    }

    if (request.method === 'GET' && path === '/sync/meta') {
      const auth = await authenticate(request, env);
      if (!auth) {
        return json({ ok: false, code: 'UNAUTHORIZED', error: 'Sesi sync tidak valid.' }, 401);
      }
      const wsId = normalizeWorkspaceId(url.searchParams.get('workspaceId'));
      if (!wsId) return json({ ok: false, error: 'workspaceId tidak valid.' }, 400);
      const meta = await getSchoolWorkspaceMeta(env, auth.licenseCode, wsId);
      return json({ ok: true, workspaceId: wsId, ...meta });
    }

    if (request.method === 'GET' && path === '/sync/pull') {
      const auth = await authenticate(request, env);
      if (!auth) {
        return json({ ok: false, code: 'UNAUTHORIZED', error: 'Sesi sync tidak valid.' }, 401);
      }
      const wsId = normalizeWorkspaceId(url.searchParams.get('workspaceId'));
      if (!wsId) return json({ ok: false, error: 'workspaceId tidak valid.' }, 400);
      const includePhoto = url.searchParams.get('includePhoto') === '1';
      if (wsId === 'default') {
        return pullBlobFromTable(env, 'sync_workspaces', 'license_code = ?', [auth.licenseCode], includePhoto);
      }
      return pullBlobFromTable(env, 'sync_school_workspaces', 'license_code = ? AND workspace_id = ?', [auth.licenseCode, wsId], includePhoto);
    }

    if (request.method === 'POST' && path === '/sync/push') {
      const auth = await authenticate(request, env);
      if (!auth) {
        return json({ ok: false, code: 'UNAUTHORIZED', error: 'Sesi sync tidak valid.' }, 401);
      }
      const body = await readJsonBody(request);
      const parsed = validatePushPayload(body);
      if (parsed.error) {
        return json({ ok: false, error: parsed.error }, 400);
      }
      const wsId = normalizeWorkspaceId(body.workspaceId !== undefined ? body.workspaceId : url.searchParams.get('workspaceId'));
      if (!wsId) {
        return json({ ok: false, error: 'workspaceId tidak valid.' }, 400);
      }

      const { baseRev, payloadHash, dataBlob, photoUpdated, photoHash, photoBlob } = parsed;
      const updatedAt = Date.now();
      let changes = 0;

      if (wsId === 'default') {
        if (baseRev === 0) {
          const res = await env.DB.prepare(
            'INSERT OR IGNORE INTO sync_workspaces (license_code, rev, updated_at, payload_hash, data_blob, photo_hash, photo_blob) VALUES (?, 1, ?, ?, ?, ?, ?)'
          )
            .bind(
              auth.licenseCode,
              updatedAt,
              payloadHash,
              dataBlob,
              photoUpdated ? photoHash : '',
              photoUpdated ? photoBlob : ''
            )
            .run();
          changes = (res && res.meta && Number(res.meta.changes)) || 0;
        } else if (photoUpdated) {
          const res = await env.DB.prepare(
            'UPDATE sync_workspaces SET rev = rev + 1, updated_at = ?, payload_hash = ?, data_blob = ?, photo_hash = ?, photo_blob = ? WHERE license_code = ? AND rev = ?'
          )
            .bind(updatedAt, payloadHash, dataBlob, photoHash, photoBlob, auth.licenseCode, baseRev)
            .run();
          changes = (res && res.meta && Number(res.meta.changes)) || 0;
        } else {
          const res = await env.DB.prepare(
            'UPDATE sync_workspaces SET rev = rev + 1, updated_at = ?, payload_hash = ?, data_blob = ? WHERE license_code = ? AND rev = ?'
          )
            .bind(updatedAt, payloadHash, dataBlob, auth.licenseCode, baseRev)
            .run();
          changes = (res && res.meta && Number(res.meta.changes)) || 0;
        }
      } else {
        if (baseRev === 0) {
          const exists = await env.DB.prepare(
            'SELECT rev FROM sync_school_workspaces WHERE license_code = ? AND workspace_id = ?'
          )
            .bind(auth.licenseCode, wsId)
            .first();
          if (!exists) {
            const cntRow = await env.DB.prepare(
              'SELECT COUNT(*) AS cnt FROM sync_school_workspaces WHERE license_code = ?'
            )
              .bind(auth.licenseCode)
              .first();
            const maxSchools = await getLicenseMaxSchools(env, auth.licenseCode);
            // Slot 1 is always reserved for the default workspace.
            if ((Number(cntRow && cntRow.cnt) || 0) >= Math.max(0, maxSchools - 1)) {
              return json(
                {
                  ok: false,
                  code: 'SCHOOL_LIMIT_REACHED',
                  maxSchools,
                  error: `Batas maksimal sekolah aktif (${maxSchools}) telah tercapai.`
                },
                403
              );
            }
            const res = await env.DB.prepare(
              'INSERT OR IGNORE INTO sync_school_workspaces (license_code, workspace_id, rev, updated_at, payload_hash, data_blob, photo_hash, photo_blob) VALUES (?, ?, 1, ?, ?, ?, ?, ?)'
            )
              .bind(
                auth.licenseCode,
                wsId,
                updatedAt,
                payloadHash,
                dataBlob,
                photoUpdated ? photoHash : '',
                photoUpdated ? photoBlob : ''
              )
              .run();
            changes = (res && res.meta && Number(res.meta.changes)) || 0;
          }
        } else if (photoUpdated) {
          const res = await env.DB.prepare(
            'UPDATE sync_school_workspaces SET rev = rev + 1, updated_at = ?, payload_hash = ?, data_blob = ?, photo_hash = ?, photo_blob = ? WHERE license_code = ? AND workspace_id = ? AND rev = ?'
          )
            .bind(updatedAt, payloadHash, dataBlob, photoHash, photoBlob, auth.licenseCode, wsId, baseRev)
            .run();
          changes = (res && res.meta && Number(res.meta.changes)) || 0;
        } else {
          const res = await env.DB.prepare(
            'UPDATE sync_school_workspaces SET rev = rev + 1, updated_at = ?, payload_hash = ?, data_blob = ? WHERE license_code = ? AND workspace_id = ? AND rev = ?'
          )
            .bind(updatedAt, payloadHash, dataBlob, auth.licenseCode, wsId, baseRev)
            .run();
          changes = (res && res.meta && Number(res.meta.changes)) || 0;
        }
      }

      if (changes === 1) {
        const meta = await getSchoolWorkspaceMeta(env, auth.licenseCode, wsId);
        return json({
          ok: true,
          workspaceId: wsId,
          rev: meta.rev || baseRev + 1,
          updatedAt: meta.updatedAt || updatedAt,
          payloadHash: meta.payloadHash || payloadHash,
          photoHash: meta.photoHash
        });
      }

      const current = wsId === 'default'
        ? await env.DB.prepare(
            'SELECT rev, updated_at, payload_hash, data_blob, photo_hash, photo_blob FROM sync_workspaces WHERE license_code = ?'
          ).bind(auth.licenseCode).first()
        : await env.DB.prepare(
            'SELECT rev, updated_at, payload_hash, data_blob, photo_hash, photo_blob FROM sync_school_workspaces WHERE license_code = ? AND workspace_id = ?'
          ).bind(auth.licenseCode, wsId).first();
      return json(
        {
          ok: false,
          code: 'CONFLICT',
          workspaceId: wsId,
          rev: current ? Number(current.rev) || 0 : 0,
          updatedAt: current ? Number(current.updated_at) || 0 : 0,
          payloadHash: current ? String(current.payload_hash || '') : '',
          dataBlob: current ? String(current.data_blob || '') : '',
          photoHash: current ? String(current.photo_hash || '') : '',
          photoBlob: current ? String(current.photo_blob || '') : ''
        },
        409
      );
    }

    return json({ ok: false, error: 'Endpoint tidak ditemukan.' }, 404);
  }
};
