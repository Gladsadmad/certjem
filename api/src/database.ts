import Database from 'better-sqlite3';
import path from 'path';
import fs from 'fs';
import bcrypt from 'bcryptjs';

const DATA_DIR = process.env.DATA_DIR || path.join(process.cwd(), 'data');
const DB_PATH = path.join(DATA_DIR, 'certjem.db');

fs.mkdirSync(DATA_DIR, { recursive: true });
fs.mkdirSync(path.join(DATA_DIR, 'challenges'), { recursive: true });

export const db = new Database(DB_PATH);
db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');

export async function initDatabase() {
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      email TEXT UNIQUE NOT NULL,
      password_hash TEXT NOT NULL,
      role TEXT NOT NULL DEFAULT 'admin',
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS certificates (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      domains TEXT NOT NULL,
      cert_pem TEXT,
      key_pem TEXT,
      chain_pem TEXT,
      status TEXT NOT NULL DEFAULT 'pending',
      challenge_type TEXT NOT NULL DEFAULT 'http',
      auto_renew INTEGER NOT NULL DEFAULT 1,
      expires_at DATETIME,
      issued_at DATETIME,
      last_renewed_at DATETIME,
      error_message TEXT,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS machines (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      hostname TEXT,
      os TEXT,
      api_key TEXT UNIQUE NOT NULL,
      status TEXT NOT NULL DEFAULT 'active',
      last_seen_at DATETIME,
      ip_address TEXT,
      agent_version TEXT,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS machine_certificates (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      machine_id INTEGER NOT NULL,
      certificate_id INTEGER NOT NULL,
      install_path TEXT,
      status TEXT NOT NULL DEFAULT 'pending',
      installed_at DATETIME,
      FOREIGN KEY (machine_id) REFERENCES machines(id) ON DELETE CASCADE,
      FOREIGN KEY (certificate_id) REFERENCES certificates(id) ON DELETE CASCADE,
      UNIQUE(machine_id, certificate_id)
    );

    CREATE TABLE IF NOT EXISTS ca_bundles (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      description TEXT,
      bundle_pem TEXT NOT NULL,
      is_active INTEGER NOT NULL DEFAULT 1,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS machine_ca_bundles (
      machine_id INTEGER NOT NULL,
      ca_bundle_id INTEGER NOT NULL,
      status TEXT NOT NULL DEFAULT 'pending',
      installed_at DATETIME,
      PRIMARY KEY (machine_id, ca_bundle_id),
      FOREIGN KEY (machine_id) REFERENCES machines(id) ON DELETE CASCADE,
      FOREIGN KEY (ca_bundle_id) REFERENCES ca_bundles(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS renewal_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      certificate_id INTEGER,
      event_type TEXT NOT NULL,
      message TEXT,
      metadata TEXT,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (certificate_id) REFERENCES certificates(id) ON DELETE SET NULL
    );

    CREATE TABLE IF NOT EXISTS settings (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL,
      updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    CREATE INDEX IF NOT EXISTS idx_certs_status ON certificates(status);
    CREATE INDEX IF NOT EXISTS idx_certs_expires ON certificates(expires_at);
    CREATE INDEX IF NOT EXISTS idx_logs_cert ON renewal_logs(certificate_id);
    CREATE INDEX IF NOT EXISTS idx_logs_created ON renewal_logs(created_at);
  `);

  // Seed default admin if no users exist
  const userCount = db.prepare('SELECT COUNT(*) as count FROM users').get() as { count: number };
  if (userCount.count === 0) {
    const hash = await bcrypt.hash('admin', 12);
    db.prepare('INSERT INTO users (email, password_hash, role) VALUES (?, ?, ?)').run(
      'admin@certjem.local',
      hash,
      'admin'
    );
    console.log('Default admin created: admin@certjem.local / admin');
  }

  // Seed default settings
  const defaults: Record<string, string> = {
    acme_directory: 'https://acme-v02.api.letsencrypt.org/directory',
    acme_email: '',
    renewal_days_before: '30',
    notifications_enabled: 'false',
    smtp_host: '',
    smtp_port: '587',
    smtp_user: '',
    smtp_pass: '',
    smtp_from: '',
    anthropic_api_key: '',
  };
  const upsert = db.prepare(
    'INSERT OR IGNORE INTO settings (key, value) VALUES (?, ?)'
  );
  for (const [k, v] of Object.entries(defaults)) upsert.run(k, v);
}

export function getSetting(key: string): string | null {
  const row = db.prepare('SELECT value FROM settings WHERE key = ?').get(key) as { value: string } | undefined;
  return row?.value ?? null;
}

export function setSetting(key: string, value: string) {
  db.prepare(
    'INSERT OR REPLACE INTO settings (key, value, updated_at) VALUES (?, ?, CURRENT_TIMESTAMP)'
  ).run(key, value);
}

export function addLog(certId: number | null, eventType: string, message: string, metadata?: object) {
  db.prepare(
    'INSERT INTO renewal_logs (certificate_id, event_type, message, metadata) VALUES (?, ?, ?, ?)'
  ).run(certId, eventType, message, metadata ? JSON.stringify(metadata) : null);
}
