import Database from 'better-sqlite3';
import path from 'path';
import crypto from 'crypto';
import type { AuditEvent } from '@clawfleet/shared';
import { logger } from './logger';

const DB_PATH = process.env.DB_PATH || path.resolve(__dirname, '../../data/clawfleet.db');

let db: Database.Database;

export function initDb() {
  db = new Database(DB_PATH);
  db.pragma('journal_mode = WAL');

  db.exec(`
    CREATE TABLE IF NOT EXISTS audit_events (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      timestamp TEXT NOT NULL,
      request_id TEXT NOT NULL,
      slack_user_id TEXT NOT NULL,
      runtime_id TEXT NOT NULL,
      tool_name TEXT NOT NULL,
      decision TEXT NOT NULL,
      reason TEXT NOT NULL,
      input_hash TEXT NOT NULL,
      output_hash TEXT,
      status TEXT NOT NULL,
      latency_ms INTEGER NOT NULL,
      error_message TEXT
    );

    CREATE TABLE IF NOT EXISTS google_tokens (
      slack_user_id TEXT PRIMARY KEY,
      access_token_enc TEXT NOT NULL,
      refresh_token_enc TEXT NOT NULL,
      scopes TEXT NOT NULL,
      expires_at TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE INDEX IF NOT EXISTS idx_audit_user ON audit_events(slack_user_id);
    CREATE INDEX IF NOT EXISTS idx_audit_time ON audit_events(timestamp);
  `);

  logger.info(`Database initialized at ${DB_PATH}`);
}

export function insertAuditEvent(event: AuditEvent) {
  const stmt = db.prepare(`
    INSERT INTO audit_events (timestamp, request_id, slack_user_id, runtime_id, tool_name, decision, reason, input_hash, output_hash, status, latency_ms, error_message)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  stmt.run(
    event.timestamp,
    event.request_id,
    event.slack_user_id,
    event.runtime_id,
    event.tool_name,
    event.decision,
    event.reason,
    event.input_hash,
    event.output_hash,
    event.status,
    event.latency_ms,
    event.error_message || null
  );
}

export function getAuditEvents(slackUserId?: string, limit = 50): AuditEvent[] {
  if (slackUserId) {
    return db
      .prepare('SELECT * FROM audit_events WHERE slack_user_id = ? ORDER BY timestamp DESC LIMIT ?')
      .all(slackUserId, limit) as AuditEvent[];
  }
  return db
    .prepare('SELECT * FROM audit_events ORDER BY timestamp DESC LIMIT ?')
    .all(limit) as AuditEvent[];
}

const ENCRYPTION_KEY = process.env.TOKEN_ENCRYPTION_KEY || '0'.repeat(64);

function encrypt(text: string): string {
  const iv = crypto.randomBytes(16);
  const cipher = crypto.createCipheriv('aes-256-cbc', Buffer.from(ENCRYPTION_KEY, 'hex'), iv);
  let encrypted = cipher.update(text, 'utf8', 'hex');
  encrypted += cipher.final('hex');
  return iv.toString('hex') + ':' + encrypted;
}

function decrypt(text: string): string {
  const [ivHex, encryptedHex] = text.split(':');
  const decipher = crypto.createDecipheriv(
    'aes-256-cbc',
    Buffer.from(ENCRYPTION_KEY, 'hex'),
    Buffer.from(ivHex, 'hex')
  );
  let decrypted = decipher.update(encryptedHex, 'hex', 'utf8');
  decrypted += decipher.final('utf8');
  return decrypted;
}

export function storeGoogleToken(
  slackUserId: string,
  accessToken: string,
  refreshToken: string,
  scopes: string
) {
  const stmt = db.prepare(`
    INSERT INTO google_tokens (slack_user_id, access_token_enc, refresh_token_enc, scopes, updated_at)
    VALUES (?, ?, ?, ?, datetime('now'))
    ON CONFLICT(slack_user_id) DO UPDATE SET
      access_token_enc = excluded.access_token_enc,
      refresh_token_enc = excluded.refresh_token_enc,
      scopes = excluded.scopes,
      updated_at = datetime('now')
  `);
  stmt.run(slackUserId, encrypt(accessToken), encrypt(refreshToken), scopes);
}

export function getStoredToken(slackUserId: string): { access_token: string; refresh_token: string; scopes: string } | null {
  const row = db.prepare('SELECT * FROM google_tokens WHERE slack_user_id = ?').get(slackUserId) as any;
  if (!row) return null;
  return {
    access_token: decrypt(row.access_token_enc),
    refresh_token: decrypt(row.refresh_token_enc),
    scopes: row.scopes,
  };
}

export function removeGoogleToken(slackUserId: string) {
  db.prepare('DELETE FROM google_tokens WHERE slack_user_id = ?').run(slackUserId);
}

export function getDb() {
  return db;
}
