CREATE TABLE IF NOT EXISTS sync_workspaces (
  license_code TEXT PRIMARY KEY,
  rev INTEGER NOT NULL DEFAULT 0,
  updated_at INTEGER NOT NULL DEFAULT 0,
  payload_hash TEXT NOT NULL DEFAULT '',
  data_blob TEXT NOT NULL DEFAULT '',
  photo_hash TEXT NOT NULL DEFAULT '',
  photo_blob TEXT NOT NULL DEFAULT ''
);

CREATE TABLE IF NOT EXISTS sync_tokens (
  token_hash TEXT PRIMARY KEY,
  license_code TEXT NOT NULL,
  device_id TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  expires_at INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_sync_tokens_lic ON sync_tokens (license_code);

CREATE TABLE IF NOT EXISTS sync_manifests (
  license_code TEXT PRIMARY KEY,
  rev INTEGER NOT NULL DEFAULT 0,
  updated_at INTEGER NOT NULL DEFAULT 0,
  payload_hash TEXT NOT NULL DEFAULT '',
  data_blob TEXT NOT NULL DEFAULT '',
  photo_hash TEXT NOT NULL DEFAULT '',
  photo_blob TEXT NOT NULL DEFAULT ''
);

CREATE TABLE IF NOT EXISTS sync_school_workspaces (
  license_code TEXT NOT NULL,
  workspace_id TEXT NOT NULL,
  rev INTEGER NOT NULL DEFAULT 0,
  updated_at INTEGER NOT NULL DEFAULT 0,
  payload_hash TEXT NOT NULL DEFAULT '',
  data_blob TEXT NOT NULL DEFAULT '',
  photo_hash TEXT NOT NULL DEFAULT '',
  photo_blob TEXT NOT NULL DEFAULT '',
  PRIMARY KEY (license_code, workspace_id)
);

CREATE TABLE IF NOT EXISTS sync_license_limits (
  license_code TEXT PRIMARY KEY,
  max_schools INTEGER NOT NULL DEFAULT 3,
  updated_at INTEGER NOT NULL DEFAULT 0
);
