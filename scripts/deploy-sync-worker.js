const crypto = require('crypto');
const dns = require('dns');
const fs = require('fs');
const https = require('https');
const os = require('os');
const path = require('path');
const { execFileSync } = require('child_process');

const rootDir = path.resolve(__dirname, '..');
const backendDir = path.join(rootDir, 'backend', 'cloudflare-sync');
const workerPath = path.join(backendDir, 'worker.js');
const schemaPath = path.join(backendDir, 'schema.sql');
const wranglerPath = path.join(backendDir, 'wrangler.toml');
const indexPath = path.join(rootDir, 'index.html');

const PAGES_PROJECT_BASE = 'asisten-guru-sync';
const D1_NAME = 'asisten-guru-sync-db';
const CF_API_BASE = 'https://api.cloudflare.com/client/v4';

function parseEnvFile(filePath) {
  if (!fs.existsSync(filePath)) return {};
  const out = {};
  const lines = fs.readFileSync(filePath, 'utf8').split(/\r?\n/);
  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;
    const eqIdx = line.indexOf('=');
    if (eqIdx <= 0) continue;
    const key = line.slice(0, eqIdx).trim();
    let val = line.slice(eqIdx + 1).trim();
    if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
      val = val.slice(1, -1);
    }
    out[key] = val;
  }
  return out;
}

function loadConfig() {
  const homeEnv = parseEnvFile(path.join(os.homedir(), '.cloudflare-sync.env'));
  const localEnv = parseEnvFile(path.join(backendDir, '.env'));
  const merged = { ...homeEnv, ...localEnv };
  const token = (process.env.CLOUDFLARE_API_TOKEN || merged.CLOUDFLARE_API_TOKEN || '').trim();
  const accountId = (process.env.CLOUDFLARE_ACCOUNT_ID || merged.CLOUDFLARE_ACCOUNT_ID || '').trim();
  if (!token) {
    throw new Error(
      'CLOUDFLARE_API_TOKEN belum ditemukan.\n' +
        'Set via env CLOUDFLARE_API_TOKEN="..." atau simpan di ~/.cloudflare-sync.env atau backend/cloudflare-sync/.env'
    );
  }
  return { token, accountId };
}

async function cfRequest(token, apiPath, options = {}) {
  const headers = {
    Authorization: `Bearer ${token}`,
    ...(options.headers || {})
  };
  if (options.jsonBody !== undefined) {
    headers['Content-Type'] = 'application/json';
  }
  const res = await fetch(`${CF_API_BASE}${apiPath}`, {
    method: options.method || 'GET',
    headers,
    body: options.jsonBody !== undefined ? JSON.stringify(options.jsonBody) : options.body
  });
  const text = await res.text();
  let json = null;
  try {
    json = text ? JSON.parse(text) : {};
  } catch (e) {
    json = { success: false, errors: [{ message: text || `HTTP ${res.status}` }] };
  }
  return { status: res.status, ok: res.ok && json.success !== false, json };
}

function formatCfErrors(res) {
  const errs = res && res.json && Array.isArray(res.json.errors) ? res.json.errors : [];
  if (!errs.length) return `HTTP ${res ? res.status : 'unknown'}`;
  return errs.map((e) => `${e.code || ''} ${e.message || ''}`.trim()).join('; ');
}

function extractLicenseServerUrl() {
  const html = fs.readFileSync(indexPath, 'utf8');
  const m = /const\s+LICENSE_SERVER_URL\s*=\s*['"]([^'"]+)['"]/.exec(html);
  if (!m || !m[1]) {
    throw new Error('Tidak dapat menemukan LICENSE_SERVER_URL di index.html');
  }
  return m[1].trim();
}

function updateProjectFiles(syncUrl, dbId) {
  let html = fs.readFileSync(indexPath, 'utf8');
  const syncRegex = /(const\s+SYNC_SERVER_URL\s*=\s*)(['"][^'"]*['"])/;
  if (!syncRegex.test(html)) {
    throw new Error('Tidak menemukan const SYNC_SERVER_URL di index.html');
  }
  html = html.replace(syncRegex, `$1'${syncUrl}'`);
  fs.writeFileSync(indexPath, html, 'utf8');

  if (fs.existsSync(wranglerPath)) {
    let toml = fs.readFileSync(wranglerPath, 'utf8');
    toml = toml.replace(/(database_id\s*=\s*)(['"][^'"]*['"])/, `$1"${dbId}"`);
    fs.writeFileSync(wranglerPath, toml, 'utf8');
  }

  execFileSync(process.execPath, [path.join(rootDir, 'scripts', 'sync-www.js')], {
    cwd: rootDir,
    stdio: 'inherit'
  });
}

async function ensurePagesProject(token, accountId, dbId, licenseServerUrl) {
  const deploymentConfigs = {
    production: {
      compatibility_date: '2026-01-01',
      d1_databases: { DB: { id: dbId } },
      env_vars: { LICENSE_SERVER_URL: { type: 'plain_text', value: licenseServerUrl } }
    }
  };

  const candidates = [
    PAGES_PROJECT_BASE,
    `${PAGES_PROJECT_BASE}-${accountId.slice(0, 8).toLowerCase()}`
  ];

  for (const projectName of candidates) {
    const getRes = await cfRequest(token, `/accounts/${accountId}/pages/projects/${projectName}`);
    if (getRes.ok && getRes.json.result) {
      const patchRes = await cfRequest(token, `/accounts/${accountId}/pages/projects/${projectName}`, {
        method: 'PATCH',
        jsonBody: { deployment_configs: deploymentConfigs }
      });
      if (!patchRes.ok) {
        throw new Error(`Gagal memperbarui konfigurasi Pages (${formatCfErrors(patchRes)})`);
      }
      const proj = patchRes.json.result || getRes.json.result;
      return { projectName, subdomain: proj.subdomain || `${projectName}.pages.dev` };
    }

    if (getRes.status === 404) {
      const createRes = await cfRequest(token, `/accounts/${accountId}/pages/projects`, {
        method: 'POST',
        jsonBody: {
          name: projectName,
          production_branch: 'main',
          deployment_configs: deploymentConfigs
        }
      });
      if (createRes.ok && createRes.json.result) {
        const proj = createRes.json.result;
        return { projectName, subdomain: proj.subdomain || `${projectName}.pages.dev` };
      }
      console.warn(`[CF] Project name "${projectName}" tidak bisa dipakai (${formatCfErrors(createRes)}), coba cadangan...`);
    } else {
      throw new Error(
        `Gagal memeriksa proyek Pages (${formatCfErrors(getRes)}). Pastikan token memiliki izin Account -> Cloudflare Pages -> Edit.`
      );
    }
  }

  throw new Error('Gagal membuat proyek Cloudflare Pages.');
}

async function resolveViaPublicDns(hostname) {
  const resolver = new dns.Resolver();
  resolver.setServers(['1.1.1.1', '8.8.8.8']);
  return new Promise((resolve, reject) => {
    resolver.resolve4(hostname, (err, addresses) => {
      if (err || !Array.isArray(addresses) || !addresses.length) {
        reject(err || new Error('DNS resolve4 empty'));
      } else {
        resolve(addresses[0]);
      }
    });
  });
}

function httpsGetWithIp(urlStr, ip) {
  const u = new URL(urlStr);
  return new Promise((resolve, reject) => {
    const req = https.get(
      {
        host: u.hostname,
        servername: u.hostname,
        port: 443,
        path: u.pathname + u.search,
        lookup: (_h, opts, cb) => {
          if (typeof opts === 'function') return opts(null, ip, 4);
          if (opts && opts.all) return cb(null, [{ address: ip, family: 4 }]);
          return cb(null, ip, 4);
        }
      },
      (res) => {
        let body = '';
        res.on('data', (c) => { body += c; });
        res.on('end', () => {
          try {
            resolve({ status: res.statusCode, json: JSON.parse(body || '{}') });
          } catch (e) {
            resolve({ status: res.statusCode, json: {} });
          }
        });
      }
    );
    req.setTimeout(8000, () => req.destroy(new Error('HTTPS timeout')));
    req.on('error', reject);
  });
}

async function waitForHealth(syncUrl) {
  const hostname = new URL(syncUrl).hostname;
  let resolvedIp = '';
  for (let i = 1; i <= 10; i++) {
    try {
      resolvedIp = await resolveViaPublicDns(hostname);
      if (resolvedIp) break;
    } catch (e) {}
    if (i < 10) await new Promise((r) => setTimeout(r, 2000));
  }

  for (let i = 1; i <= 8; i++) {
    try {
      const res = await fetch(`${syncUrl}/health`);
      const json = await res.json().catch(() => ({}));
      if (res.ok && json.ok) return json;
    } catch (e) {
      if (resolvedIp) {
        try {
          const direct = await httpsGetWithIp(`${syncUrl}/health`, resolvedIp);
          if (direct.status === 200 && direct.json && direct.json.ok) {
            console.log('[CF] Health OK via public DNS fallback (local DNS negative cache active):', resolvedIp);
            return direct.json;
          }
        } catch (e2) {}
      }
    }
    if (i < 8) await new Promise((r) => setTimeout(r, 2500));
  }
  throw new Error(`Health check gagal di ${syncUrl}/health setelah 8 percobaan.`);
}

async function main() {
  const { token, accountId: envAccountId } = loadConfig();
  const licenseServerUrl = extractLicenseServerUrl();

  let accountId = envAccountId;
  if (!accountId) {
    const accRes = await cfRequest(token, '/accounts?page=1&per_page=10');
    if (!accRes.ok || !Array.isArray(accRes.json.result) || !accRes.json.result.length) {
      throw new Error(
        `Gagal membaca akun Cloudflare (${formatCfErrors(accRes)}). Pastikan token memiliki izin Account Settings: Read.`
      );
    }
    accountId = accRes.json.result[0].id;
  }
  console.log('[CF] Account ID:', accountId);

  const d1ListRes = await cfRequest(token, `/accounts/${accountId}/d1/database?name=${encodeURIComponent(D1_NAME)}`);
  if (!d1ListRes.ok) {
    throw new Error(
      `Gagal membaca daftar D1 (${formatCfErrors(d1ListRes)}). Pastikan token memiliki izin Account -> D1 -> Edit.`
    );
  }
  const existingDb = Array.isArray(d1ListRes.json.result)
    ? d1ListRes.json.result.find((d) => d.name === D1_NAME)
    : null;

  let dbId = existingDb && existingDb.uuid;
  if (!dbId) {
    const d1CreateRes = await cfRequest(token, `/accounts/${accountId}/d1/database`, {
      method: 'POST',
      jsonBody: { name: D1_NAME }
    });
    if (!d1CreateRes.ok || !d1CreateRes.json.result || !d1CreateRes.json.result.uuid) {
      throw new Error(
        `Gagal membuat D1 database (${formatCfErrors(d1CreateRes)}). Pastikan token memiliki izin Account -> D1 -> Edit.`
      );
    }
    dbId = d1CreateRes.json.result.uuid;
    console.log('[CF] Created D1 database:', D1_NAME, dbId);
  } else {
    console.log('[CF] Found D1 database:', D1_NAME, dbId);
  }

  const schemaSql = fs.readFileSync(schemaPath, 'utf8');
  const statements = schemaSql
    .split(';')
    .map((s) => s.trim())
    .filter(Boolean);
  for (const sql of statements) {
    const qRes = await cfRequest(token, `/accounts/${accountId}/d1/database/${dbId}/query`, {
      method: 'POST',
      jsonBody: { sql: `${sql};` }
    });
    if (!qRes.ok) {
      throw new Error(`Gagal menjalankan schema SQL (${formatCfErrors(qRes)}): ${sql}`);
    }
  }
  console.log('[CF] D1 schema applied.');

  const { projectName, subdomain } = await ensurePagesProject(token, accountId, dbId, licenseServerUrl);
  console.log('[CF] Pages project:', projectName, '->', subdomain);

  const tokRes = await cfRequest(token, `/accounts/${accountId}/pages/projects/${projectName}/upload-token`);
  const uploadJwt = tokRes.ok && tokRes.json.result && tokRes.json.result.jwt;
  if (!uploadJwt) {
    throw new Error(`Gagal mendapatkan Pages upload token (${formatCfErrors(tokRes)})`);
  }

  const robotsContent = 'User-agent: *\nDisallow: /\n';
  const assetHash = crypto.createHash('sha256').update(robotsContent).digest('hex').slice(0, 32);

  const uploadAssetsRes = await cfRequest(uploadJwt, '/pages/assets/upload', {
    method: 'POST',
    jsonBody: [
      {
        key: assetHash,
        value: Buffer.from(robotsContent, 'utf8').toString('base64'),
        metadata: { contentType: 'text/plain' },
        base64: true
      }
    ]
  });
  if (!uploadAssetsRes.ok) {
    throw new Error(`Gagal upload asset Pages (${formatCfErrors(uploadAssetsRes)})`);
  }

  const upsertRes = await cfRequest(uploadJwt, '/pages/assets/upsert-hashes', {
    method: 'POST',
    jsonBody: { hashes: [assetHash] }
  });
  if (!upsertRes.ok) {
    throw new Error(`Gagal upsert asset hash Pages (${formatCfErrors(upsertRes)})`);
  }

  const workerSource = fs.readFileSync(workerPath, 'utf8');
  const form = new FormData();
  form.append('branch', 'main');
  form.append('manifest', JSON.stringify({ '/robots.txt': assetHash }));
  form.append('_worker.js', new Blob([workerSource], { type: 'application/javascript+module' }), '_worker.js');

  const deployRes = await cfRequest(token, `/accounts/${accountId}/pages/projects/${projectName}/deployments`, {
    method: 'POST',
    body: form
  });
  if (!deployRes.ok) {
    throw new Error(`Gagal deploy Pages _worker.js (${formatCfErrors(deployRes)})`);
  }
  console.log('[CF] Pages deployment created:', deployRes.json.result && deployRes.json.result.id);

  const syncUrl = `https://${subdomain}`;
  await waitForHealth(syncUrl);
  console.log('[CF] Health check OK:', syncUrl);

  updateProjectFiles(syncUrl, dbId);
  console.log('[DONE] SYNC_SERVER_URL diperbarui dan www/ tersinkron:', syncUrl);
}

main().catch((err) => {
  console.error('[DEPLOY ERROR]', err.message || err);
  process.exit(1);
});
