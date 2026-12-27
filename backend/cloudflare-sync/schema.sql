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
