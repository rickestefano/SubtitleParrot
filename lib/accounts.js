// Free-preview accounts: email (unverified for now) + signed httpOnly session cookie,
// and a per-day preview ledger enforced by email AND by IP. SQLite via node:sqlite.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';

const DIR = process.env.DATA_DIR || path.join(path.dirname(new URL(import.meta.url).pathname), '..', 'data');
fs.mkdirSync(DIR, { recursive: true, mode: 0o700 });
const SECRET_FILE = path.join(DIR, 'session.secret');
if (!fs.existsSync(SECRET_FILE)) fs.writeFileSync(SECRET_FILE, crypto.randomBytes(32).toString('hex'), { mode: 0o600 });
const SECRET = fs.readFileSync(SECRET_FILE, 'utf8').trim();

export const db = new DatabaseSync(path.join(DIR, 'subs.db'));
db.exec(`PRAGMA journal_mode=WAL;
CREATE TABLE IF NOT EXISTS accounts (id INTEGER PRIMARY KEY, email TEXT UNIQUE NOT NULL, verified INTEGER NOT NULL DEFAULT 0, plan TEXT NOT NULL DEFAULT 'free', created_at INTEGER NOT NULL, last_seen INTEGER, signup_ip_hash TEXT);
CREATE TABLE IF NOT EXISTS previews (id TEXT PRIMARY KEY, account_id INTEGER NOT NULL, ip_hash TEXT NOT NULL, day TEXT NOT NULL, kind TEXT NOT NULL, created_at INTEGER NOT NULL, status TEXT NOT NULL DEFAULT 'running', seg_count INTEGER, chars INTEGER, translations INTEGER NOT NULL DEFAULT 0);
CREATE INDEX IF NOT EXISTS previews_acc_day ON previews(account_id, day);
CREATE INDEX IF NOT EXISTS previews_ip_day ON previews(ip_hash, day);`);
// Guest preview sessions (result first, email only when downloading/buying): a row with guest = 1 and a
// placeholder "email" that can never match a real address (no @). Same per-IP daily preview cap applies.
try { db.exec('ALTER TABLE accounts ADD COLUMN guest INTEGER NOT NULL DEFAULT 0'); } catch {}

const today = () => new Date().toISOString().slice(0, 10); // UTC day
export const ipHash = (ip) => crypto.createHmac('sha256', SECRET).update('ip|' + ip).digest('hex').slice(0, 32);
const sign = (v) => crypto.createHmac('sha256', SECRET).update('s|' + v).digest('base64url');
export const COOKIE = 'sp_s';

export function normalizeEmail(raw) {
  const e = String(raw || '').trim().toLowerCase();
  if (e.length > 254 || !/^[^\s@<>()",;:]+@[a-z0-9-]+(\.[a-z0-9-]+)*\.[a-z]{2,}$/.test(e)) return null;
  return e;
}
export function upsertAccount(email, ip) {
  const now = Date.now();
  db.prepare('INSERT INTO accounts (email, created_at, last_seen, signup_ip_hash) VALUES (?, ?, ?, ?) ON CONFLICT(email) DO UPDATE SET last_seen = excluded.last_seen').run(email, now, now, ipHash(ip));
  return db.prepare('SELECT id, email, verified, plan FROM accounts WHERE email = ?').get(email);
}
export function sessionCookie(acc, secure) {
  const v = `${acc.id}.${Math.floor(Date.now() / 1000)}`;
  return `${COOKIE}=${v}.${sign(v)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${180 * 86400}${secure ? '; Secure' : ''}`;
}
export const clearCookie = (secure) => `${COOKIE}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0${secure ? '; Secure' : ''}`;
export function accountFromReq(req) {
  const m = String(req.headers.cookie || '').match(new RegExp('(?:^|;\\s*)' + COOKIE + '=([^;]+)'));
  if (!m) return null;
  const parts = m[1].split('.'); if (parts.length !== 3) return null;
  const v = parts[0] + '.' + parts[1]; const sig = Buffer.from(parts[2]); const exp = Buffer.from(sign(v));
  if (sig.length !== exp.length || !crypto.timingSafeEqual(sig, exp)) return null;
  return db.prepare('SELECT id, email, verified, plan, guest FROM accounts WHERE id = ?').get(Number(parts[0])) || null;
}
export function createGuest(ip) {
  const now = Date.now(); const email = 'guest:' + crypto.randomBytes(12).toString('hex');
  db.prepare('INSERT INTO accounts (email, created_at, last_seen, signup_ip_hash, guest) VALUES (?, ?, ?, ?, 1)').run(email, now, now, ipHash(ip));
  return db.prepare('SELECT id, email, verified, plan, guest FROM accounts WHERE email = ?').get(email);
}
// Guest gives an email (download or checkout): its previews move to the real account so the
// on-screen preview keeps working (translate checks preview ownership).
export function adoptGuest(guestId, realId) {
  if (!guestId || guestId === realId) return;
  db.prepare('UPDATE previews SET account_id = ? WHERE account_id = ?').run(realId, guestId);
}
export const guestPreviewsToday = () => db.prepare(`SELECT COUNT(*) n FROM previews p JOIN accounts a ON a.id = p.account_id WHERE p.day = ? AND a.guest = 1 AND ${ACTIVE_P}`).get(today()).n;

const ACTIVE = "status IN ('running','done') AND kind NOT LIKE 'paid%'"; // paid jobs never use up the free preview
const ACTIVE_P = "p.status IN ('running','done') AND p.kind NOT LIKE 'paid%'";
export function previewStatus(acc, ip) {
  const d = today(); const ih = ipHash(ip);
  const byAcc = acc ? db.prepare(`SELECT COUNT(*) n FROM previews WHERE account_id = ? AND day = ? AND ${ACTIVE}`).get(acc.id, d).n : 0;
  const byIp = db.prepare(`SELECT COUNT(*) n FROM previews WHERE ip_hash = ? AND day = ? AND ${ACTIVE}`).get(ih, d).n;
  return { byAcc, byIp, day: d };
}
// Atomically reserve today's preview for this account+IP. Returns id or a reason.
export function reservePreview(acc, ip, kind, perDay) {
  db.exec('BEGIN IMMEDIATE');
  try {
    const s = previewStatus(acc, ip);
    if (s.byAcc >= perDay) { db.exec('ROLLBACK'); return { error: 'preview_used', scope: 'account' }; }
    if (s.byIp >= perDay) { db.exec('ROLLBACK'); return { error: 'preview_used', scope: 'ip' }; }
    const id = crypto.randomBytes(9).toString('hex');
    db.prepare('INSERT INTO previews (id, account_id, ip_hash, day, kind, created_at) VALUES (?, ?, ?, ?, ?, ?)').run(id, acc.id, ipHash(ip), s.day, kind, Date.now());
    db.exec('COMMIT');
    return { id };
  } catch (e) { try { db.exec('ROLLBACK'); } catch {} throw e; }
}
export function finishPreview(id, segs) {
  const chars = segs.reduce((a, s) => a + String(s.text || '').length, 0);
  db.prepare("UPDATE previews SET status = 'done', seg_count = ?, chars = ? WHERE id = ?").run(segs.length, chars, id);
}
export const failPreview = (id) => db.prepare("UPDATE previews SET status = 'failed' WHERE id = ?").run(id);
export const getPreview = (id) => db.prepare('SELECT * FROM previews WHERE id = ?').get(String(id || ''));
export const bumpTranslation = (id) => db.prepare('UPDATE previews SET translations = translations + 1 WHERE id = ?').run(id);
export const unbumpTranslation = (id) => db.prepare('UPDATE previews SET translations = MAX(0, translations - 1) WHERE id = ?').run(id);
export const counts = () => ({ accounts: db.prepare('SELECT COUNT(*) n FROM accounts').get().n, previewsToday: db.prepare(`SELECT COUNT(*) n FROM previews WHERE day = ? AND ${ACTIVE}`).get(today()).n });
