import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { config } from './config.js';
import { buildPages } from './lib/pages.js';
import { parseWav, splitWav } from './lib/wav.js';
import { transcribeChunk, transcribeYouTube, translateLines, BusyError, CapacityError } from './lib/gemini.js';
import { byCode } from './lib/languages.js';
import { findPauses, refineSegments } from './lib/segment.js';
import { parseSubtitles } from './lib/subfile.js';
import * as acct from './lib/accounts.js';
import * as bill from './lib/billing.js';
import { spendSummary, checkAlert } from './lib/spend.js';
import { sendMail, resendReady } from './lib/email.js';
import { PACKS as LL_PACKS } from './lib/listing-copy.js';
import { db as appDb } from './lib/accounts.js';

if (!process.env.GEMINI_API_KEY) { console.error('GEMINI_API_KEY missing'); process.exit(1); }
const { pages, sitemap, robots } = buildPages();
appDb.exec(`CREATE TABLE IF NOT EXISTS listing_intakes (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  created_at INTEGER NOT NULL,
  email TEXT NOT NULL,
  pack TEXT NOT NULL,
  country TEXT NOT NULL,
  language TEXT NOT NULL,
  language2 TEXT,
  listings TEXT NOT NULL,
  keywords TEXT,
  ip_hash TEXT
)`);
const intakeHits = new Map();
function intakeAllowed(ip) {
  const now = Date.now();
  const recent = (intakeHits.get(ip) || []).filter((t) => now - t < 3600000);
  if (recent.length >= 5) { intakeHits.set(ip, recent); return false; }
  recent.push(now); intakeHits.set(ip, recent); return true;
}
const EMAIL_OK = (s) => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(String(s || '').trim());
const LL_COUNTRY_CODES = new Set(['us', 'uk', 'es', 'mx', 'br']);
const LL_LANG_CODES = new Set(['en', 'es', 'pt']);
// 404: home layout, own title, noindex, no canonical/hreflang pointing at the home page.
const NOT_FOUND = pages.get('/').replace(/<main>[\s\S]*<\/main>/, '<main><section class="wrap nf"><h1>404</h1><p>Page not found · Página no encontrada · Página não encontrada</p><p><a class="btn primary" href="/">Home</a></p></section></main>')
  .replace(/<title>[^<]*<\/title>/, '<title>404 · Page not found</title>').replace(/<link rel="(canonical|alternate)"[^>]*>\n?/g, '').replace('<meta charset="utf-8">', '<meta charset="utf-8">\n<meta name="robots" content="noindex">');
const PUB = path.join(path.dirname(new URL(import.meta.url).pathname), 'public');
const MIME = { '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.ico': 'image/x-icon', '.txt': 'text/plain', '.woff2': 'font/woff2' };
const SEC = { 'x-content-type-options': 'nosniff', 'referrer-policy': 'strict-origin-when-cross-origin', 'x-frame-options': 'SAMEORIGIN', 'permissions-policy': 'camera=(), microphone=(), geolocation=(), payment=(), usb=()' };
// Content-Security-Policy for HTML pages: inline scripts allowed only by their sha256 hash (pages are prebuilt).
// GA (after consent), YouTube player (link previews) and the Fazier badge are the only third parties.
const GA_SRC = 'https://www.googletagmanager.com https://*.google-analytics.com https://*.analytics.google.com';
function cspFor(html) {
  const hashes = [...html.matchAll(/<script(?![^>]*\bsrc=)(?![^>]*application\/ld\+json)[^>]*>([\s\S]*?)<\/script>/g)].map((m) => `'sha256-${crypto.createHash('sha256').update(m[1]).digest('base64')}'`);
  return [`default-src 'self'`, `script-src 'self' ${[...new Set(hashes)].join(' ')} https://www.googletagmanager.com https://www.youtube.com https://s.ytimg.com`,
    `style-src 'self' 'unsafe-inline'`, `img-src 'self' data: blob: https:`, `font-src 'self'`, `media-src 'self' blob:`, `connect-src 'self' ${GA_SRC}`,
    `frame-src https://www.youtube.com https://www.youtube-nocookie.com`, `worker-src 'self' blob:`, `object-src 'none'`, `base-uri 'self'`,
    `form-action 'self'`, `frame-ancestors 'self'`, `upgrade-insecure-requests`].join('; ');
}
const CSP = new Map();
const cspOf = (key, html) => { let v = CSP.get(key); if (!v) { v = cspFor(html); CSP.set(key, v); } return v; };

// ---------- usage limits (in memory) ----------
const day = () => new Date().toISOString().slice(0, 10);
const usage = new Map(); // key ip|day -> {sec, tr}
function getUse(ip) { const k = ip + '|' + day(); let u = usage.get(k); if (!u) { u = { sec: 0, tr: 0 }; usage.set(k, u); } return u; }
const hits = new Map(); // ip -> {n, t}
function rateOk(key, max = 60) { const now = Date.now(); let h = hits.get(key); if (!h || now - h.t > 60000) { h = { n: 0, t: now }; hits.set(key, h); } return ++h.n <= max; }
setInterval(() => { const d = day(); for (const k of usage.keys()) if (!k.endsWith(d)) usage.delete(k); hits.clear(); }, 10 * 60000).unref();

// ---------- job queue ----------
const jobs = new Map(); const queue = []; let running = 0;
const stats = { transcribe: 0, translate: 0, busy: 0, errors: 0, capacity: 0, lastCapacityAt: null, lastCapacityReason: null };
// Alert line (grep ALERT in journalctl): Gemini refused because of spend cap / quota / billing. No secrets logged.
let lastAlertLog = 0;
function capacityAlert(job, e) {
  stats.capacity++; stats.lastCapacityAt = new Date().toISOString(); stats.lastCapacityReason = String(e.reason || '').slice(0, 80);
  const now = Date.now(); const first = now - lastAlertLog > 60000; lastAlertLog = now;
  console.error(JSON.stringify({ ev: 'ALERT_gemini_capacity', reason: stats.lastCapacityReason, kind: job.kind, paid: !!job.paid, count: stats.capacity, msg: first ? 'Gemini refused requests (spend cap / quota / billing). Users get the at-capacity message; jobs are refunded.' : undefined }));
}
function enqueue(job) { jobs.set(job.id, job); queue.push(job); pump(); }
function position(job) { const i = queue.indexOf(job); return i < 0 ? 0 : i + 1; }
function pump() {
  while (running < config.concurrency && queue.length) {
    const job = queue.shift(); running++; job.state = 'processing'; job.startedAt = Date.now();
    job.run(job).then((r) => { job.state = 'done'; job.result = r; job.onDone?.(r); })
      .catch((e) => { job.state = 'error'; job.error = e instanceof CapacityError ? 'capacity' : e instanceof BusyError || e.code === 'busy' ? 'busy' : e.code === 'yt_unavailable' ? 'yt_unavailable' : 'failed'; if (job.error === 'capacity') { capacityAlert(job, e); if (job.usageId) bill.failUsageFull(job.usageId); } else if (job.error === 'busy') stats.busy++; else stats.errors++; job.refund?.(); console.error('job', job.kind, job.id, e.message); })
      .finally(() => { job.wav = null; job.lines = null; job.finishedAt = Date.now(); running--; console.log(JSON.stringify({ ev: 'job', kind: job.kind, state: job.state, dur: job.duration, ms: job.finishedAt - job.startedAt, wait: job.startedAt - job.createdAt, model: job.model })); pump(); });
  }
}
setInterval(() => { const now = Date.now(); for (const [id, j] of jobs) if (j.finishedAt && now - j.finishedAt > 30 * 60000) jobs.delete(id); }, 60000).unref();

function cleanSegments(segs, offset, maxT) {
  const out = [];
  for (const s of segs) {
    let a = Number(s.start), b = Number(s.end); const text = String(s.text || '').replace(/\s+/g, ' ').trim();
    if (!text || !isFinite(a)) continue;
    if (!isFinite(b) || b <= a) b = a + Math.min(4, Math.max(1, text.length / 15));
    a = Math.max(0, Math.min(a, maxT)); b = Math.min(Math.max(b, a + 0.3), maxT + 0.5);
    out.push({ start: +(a + offset).toFixed(2), end: +(b + offset).toFixed(2), text });
  }
  out.sort((x, y) => x.start - y.start);
  for (let i = 0; i < out.length - 1; i++) if (out[i].end > out[i + 1].start) out[i].end = Math.max(out[i].start + 0.2, out[i + 1].start);
  return out;
}

// Transient Gemini trouble (503 "high demand", 5xx, timeouts, rate limits) on one window/chunk
// shouldn't throw away a long job: back off and retry that piece a few times first.
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function withRetry(fn, waits = [8000, 20000, 45000]) {
  for (let i = 0; ; i++) {
    try { return await fn(); } catch (e) {
      const transient = e.code !== 'yt_unavailable' && (e instanceof BusyError || e.code === 'busy' || e.status >= 500 || e.name === 'TimeoutError');
      if (!transient || i >= waits.length) throw e;
      console.log(JSON.stringify({ ev: 'retry', status: e.status || e.code || e.name, wait: waits[i] }));
      await sleep(waits[i]);
    }
  }
}

async function runTranscribe(job) {
  const chunks = splitWav(job.wav, config.chunkSeconds); job.sampleRate = job.wav.sampleRate; job.wav = null;
  job.total = chunks.length; const all = []; let lang = '';
  for (let i = 0; i < chunks.length; i++) {
    job.part = i + 1;
    const c = chunks[i];
    const r = await withRetry(() => transcribeChunk(c.wav, c.duration, job.lang));
    job.model = r.model;
    if (!lang && r.result.language) lang = r.result.language;
    const rel = cleanSegments(r.result.segments, 0, c.duration);
    const pauses = findPauses(c.wav.subarray(44), job.sampleRate);
    c.wav = null;
    for (const s of refineSegments(rel, pauses)) all.push({ start: +(s.start + c.offset).toFixed(2), end: +(s.end + c.offset).toFixed(2), text: s.text });
  }
  stats.transcribe++;
  return { language: lang, segments: all };
}

async function runYouTube(job) {
  const step = config.chunkSeconds; const all = []; let lang = '';
  job.total = Math.ceil(job.duration / step);
  for (let i = 0; i < job.total; i++) {
    job.part = i + 1;
    const a = i * step, b = Math.min(job.duration, a + step);
    // A long video is read in 2-min windows; a window that comes back with nothing usable
    // (empty or timestamps outside the window) is retried once so it doesn't leave a gap.
    let kept = [];
    for (let attempt = 0; attempt < 2 && !kept.length; attempt++) {
      const r = await withRetry(() => transcribeYouTube(job.videoId, a, b, job.lang));
      job.model = r.model;
      if (!lang && r.result.language) lang = r.result.language;
      kept = cleanSegments(r.result.segments, 0, b).filter((s) => s.end > a - 1 && s.start < b + 1);
      if (!kept.length) console.log(JSON.stringify({ ev: 'yt_window_empty', attempt, a, b, raw: r.result.segments.length, min: Math.min(...r.result.segments.map((s) => Number(s.start) || 0)), max: Math.max(...r.result.segments.map((s) => Number(s.end) || 0)) }));
    }
    for (const s of kept) all.push({ ...s, start: Math.max(s.start, a > 0 ? a - 0.5 : 0) });
  }
  // Gap-fill pass: the model sometimes skips part of a window. Re-read any stretch longer than
  // 25 s without a cue once (a truly silent stretch just comes back empty).
  all.sort((x, y) => x.start - y.start);
  const gaps = []; let prev = 0;
  for (const s of all) { if (s.start - prev > 25) gaps.push([prev, s.start]); prev = Math.max(prev, s.end); }
  if (job.duration - prev > 25) gaps.push([prev, job.duration]);
  let filled = 0;
  for (const [g0, g1] of gaps.slice(0, 12)) {
    const a = Math.max(0, Math.floor(g0 - 1)), b = Math.min(job.duration, Math.ceil(g1 + 1));
    try {
      const r = await withRetry(() => transcribeYouTube(job.videoId, a, b, job.lang));
      for (const s of cleanSegments(r.result.segments, 0, b)) if (s.start >= g0 - 0.3 && s.start < g1 - 0.3) { all.push({ ...s, end: Math.min(s.end, g1) }); filled++; }
    } catch (e) { if (e instanceof CapacityError) throw e; console.log(JSON.stringify({ ev: 'yt_gapfill_failed', g0, g1, err: e.status || e.code || e.message })); }
  }
  if (gaps.length) console.log(JSON.stringify({ ev: 'yt_gapfill', gaps: gaps.length, secs: Math.round(gaps.reduce((n, [x, y]) => n + y - x, 0)), filled }));
  all.sort((x, y) => x.start - y.start);
  for (let i = 0; i < all.length - 1; i++) if (all[i].end > all[i + 1].start) all[i].end = Math.max(all[i].start + 0.2, all[i + 1].start);
  stats.transcribe++;
  return { language: lang, segments: all };
}

const YT_ID = /^[\w-]{11}$/;
function youtubeId(raw) {
  let u; try { u = new URL(String(raw || '').trim()); } catch { return null; }
  if (!/^https?:$/.test(u.protocol)) return null;
  const h = u.hostname.toLowerCase().replace(/^(www|m|music)\./, '');
  let id = null;
  if (h === 'youtu.be') id = u.pathname.slice(1).split('/')[0];
  else if (h === 'youtube.com' || h === 'youtube-nocookie.com') {
    if (u.pathname === '/watch') id = u.searchParams.get('v');
    else { const m = u.pathname.match(/^\/(shorts|embed|live|v)\/([\w-]{11})/); if (m) id = m[2]; }
  }
  return id && YT_ID.test(id) ? id : null;
}

async function runTranslate(job) {
  const lines = await withRetry(() => translateLines(job.lines, job.target, job.source), [8000, 20000]); job.lines = null;
  stats.translate++;
  return { lines, target: job.targetCode };
}

// ---------- http helpers ----------
const send = (res, code, body, headers = {}) => { res.writeHead(code, { ...SEC, ...headers }); res.end(body); };
const json = (res, code, obj) => send(res, code, JSON.stringify(obj), { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' });
function readBody(req, max) {
  return new Promise((resolve, reject) => {
    const len = Number(req.headers['content-length'] || 0);
    if (len > max) { reject(Object.assign(new Error('too_large'), { status: 413 })); req.resume(); return; }
    const parts = []; let n = 0;
    req.on('data', (d) => { n += d.length; if (n > max) { reject(Object.assign(new Error('too_large'), { status: 413 })); req.destroy(); } else parts.push(d); });
    req.on('end', () => resolve(Buffer.concat(parts)));
    req.on('error', reject);
  });
}
const clientIp = (req) => (req.headers['x-real-ip'] || req.socket.remoteAddress || '').toString();
// Free preview without an email first: a signed guest session is created only when this IP still has
// today's preview (same per-IP cap as before) and the global guest cap isn't hit. Otherwise null, and
// the client falls back to asking for the email (old flow). Email is asked at download/checkout time.
function previewAccount(acc, ip, res, secure) {
  if (acc) return acc;
  if (acct.previewStatus(null, ip).byIp >= config.previewsPerDay) return { error: 'preview_used', scope: 'ip' };
  if (acct.guestPreviewsToday() >= config.guestPreviewsPerDay) return { error: 'auth' };
  const g = acct.createGuest(ip);
  res.setHeader('set-cookie', acct.sessionCookie(g, secure));
  return g;
}
const planValue = (plan) => { const P = config.plans; if (P[plan] && P[plan].priceUsd) return P[plan].priceUsd; const pk = /^pack(\d+)$/.exec(plan || ''); const m = pk && P.packs.find((x) => x.minutes === Number(pk[1])); return m ? m.priceUsd : 0; };

async function api(req, res, url) {
  const ip = clientIp(req);
  // Dodo webhooks: raw body, signature-verified, not rate-limited per IP (Dodo sends from a changing pool).
  if (req.method === 'POST' && url.pathname === '/api/dodo/webhook') {
    let raw; try { raw = await readBody(req, 256 * 1024); } catch (e) { return json(res, e.status || 400, { error: e.message }); }
    const r = bill.handleWebhook(req.headers, raw);
    return json(res, r.status, r.body);
  }
  const poll = url.pathname.startsWith('/api/job/') || url.pathname === '/api/checkout/status';
  if (!rateOk((poll ? 'p|' : 'w|') + ip, poll ? 120 : 15)) { req.resume(); return json(res, 429, { error: 'rate' }); }

  if (req.method === 'GET' && url.pathname === '/api/health') return json(res, 200, { ok: true });
  if (req.method === 'GET' && url.pathname === '/api/health/details') {
    const ra = (req.socket.remoteAddress || '').toString();
    const local = ra === '127.0.0.1' || ra === '::1' || ra === '::ffff:127.0.0.1';
    if (!local || req.headers['x-forwarded-for'] || req.headers['x-real-ip']) return json(res, 404, { error: 'not_found' });
    return json(res, 200, { ok: true, running, queued: queue.length, jobs: jobs.size, stats, geminiSpend: spendSummary(), rss: Math.round(process.memoryUsage().rss / 1e6) });
  }

  const acc = acct.accountFromReq(req);
  const secure = req.headers['x-forwarded-proto'] === 'https';
  if (req.method === 'GET' && (url.pathname === '/api/me' || url.pathname === '/api/usage')) {
    const st = acct.previewStatus(acc, ip);
    const ent = bill.entitlement(acc);
    return json(res, 200, { email: acc && !acc.guest ? acc.email : null, guest: !!acc?.guest, verified: !!acc?.verified, plan: acc ? ent.plan : null, previewSeconds: config.previewSeconds, previewsLeft: Math.max(0, config.previewsPerDay - Math.max(st.byAcc, st.byIp)), ent, canBuy: bill.canBuy(acc) && bill.dodoReady() });
  }
  // ---------- paid plans ----------
  if (req.method === 'POST' && url.pathname === '/api/checkout') {
    let body; try { body = JSON.parse((await readBody(req, 2048)).toString('utf8')); } catch { return json(res, 400, { error: 'bad_json' }); }
    if (!acc || acc.guest) return json(res, 401, { error: 'auth' });
    if (!bill.canBuy(acc) || !bill.dodoReady()) return json(res, 403, { error: 'not_live' });
    if (!bill.PLAN_KEYS.includes(body.plan)) return json(res, 400, { error: 'bad_plan' });
    if (!rateOk('co|' + acc.id, 6)) return json(res, 429, { error: 'rate' });
    try { const r = await bill.createCheckout(acc, body.plan, ['es', 'pt'].includes(body.locale) ? body.locale : 'en'); return json(res, 200, { url: r.url }); }
    catch (e) { console.error('checkout', e.message, e.detail || ''); return json(res, 502, { error: 'checkout_failed' }); }
  }
  if (req.method === 'POST' && url.pathname === '/api/listing-checkout') {
    let body; try { body = JSON.parse((await readBody(req, 2048)).toString('utf8')); } catch { return json(res, 400, { error: 'bad_json' }); }
    const pack = String(body.pack || '');
    if (!bill.LISTING_PACKS.includes(pack)) return json(res, 400, { error: 'bad_pack' });
    if (!config.paymentsLive || !bill.listingReady()) return json(res, 403, { error: 'not_live' });
    if (!rateOk('llco|' + ip, 6)) return json(res, 429, { error: 'rate' });
    try { const r = await bill.createListingCheckout(pack, ['es', 'pt'].includes(body.locale) ? body.locale : 'en'); return json(res, 200, { url: r.url }); }
    catch (e) { console.error('listing_checkout', e.message, e.detail || ''); return json(res, 502, { error: 'checkout_failed' }); }
  }
  if (req.method === 'POST' && url.pathname === '/api/listing-intake') {
    let body; try { body = JSON.parse((await readBody(req, 60 * 1024)).toString('utf8')); } catch { return json(res, 400, { error: 'bad_json' }); }
    if (String(body.company || '').trim()) return json(res, 200, { ok: true }); // honeypot
    if (!intakeAllowed(ip)) return json(res, 429, { error: 'rate' });
    const email = String(body.email || '').trim().toLowerCase();
    const pack = String(body.pack || '');
    const country = String(body.country || '').trim().toLowerCase();
    const language = String(body.language || '').trim().toLowerCase();
    const language2 = String(body.language2 || '').trim().toLowerCase();
    const listings = String(body.listings || '').trim();
    const keywords = String(body.keywords || '').trim().slice(0, 500);
    if (!EMAIL_OK(email) || !bill.LISTING_PACKS.includes(pack) || !LL_COUNTRY_CODES.has(country) || !LL_LANG_CODES.has(language) || !listings || listings.length > 50000) {
      return json(res, 400, { error: 'invalid' });
    }
    if (language2 && (!LL_LANG_CODES.has(language2) || language2 === language)) return json(res, 400, { error: 'invalid' });
    if (pack !== 'premium' && language2) return json(res, 400, { error: 'invalid' });
    const ipHash = acct.ipHash(ip);
    appDb.prepare('INSERT INTO listing_intakes (created_at, email, pack, country, language, language2, listings, keywords, ip_hash) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)').run(Date.now(), email, pack, country, language, language2 || null, listings, keywords || null, ipHash);
    const packLabel = `${pack} (US$${LL_PACKS[pack].priceUsd})`;
    const langs = language2 ? `${language} + ${language2}` : language;
    const text = [
      'New listing-localization brief',
      '',
      `Package: ${packLabel}`,
      `Buyer email: ${email}`,
      `Target country: ${country}`,
      `Target language(s): ${langs}`,
      keywords ? `Keywords: ${keywords}` : 'Keywords: (none)',
      '',
      'Listing URL or text:',
      listings,
      '',
      '— Equipe SubtitleParrot',
    ].join('\n');
    try {
      if (!resendReady()) throw Object.assign(new Error('resend_unconfigured'), { status: 503 });
      await sendMail({
        to: config.contactEmail || 'support@subtitleparrot.com',
        bcc: 'ricardoestefanorosa@gmail.com',
        replyTo: email,
        subject: `[Listing localization] ${packLabel} — ${email}`,
        text,
      });
    } catch (e) {
      console.error('listing_intake_mail', e.message);
      return json(res, 502, { error: 'mail_failed' });
    }
    console.log(JSON.stringify({ ev: 'listing_intake', pack, country, language }));
    return json(res, 200, { ok: true });
  }
  if (req.method === 'GET' && url.pathname === '/api/checkout/status') {
    if (!acc) return json(res, 401, { error: 'auth' });
    const st = await bill.checkoutStatus(acc, { paymentId: url.searchParams.get('payment_id'), subscriptionId: url.searchParams.get('subscription_id') });
    if (st.state === 'paid' && st.plan) { st.value = planValue(st.plan); st.currency = 'USD'; }
    return json(res, 200, { ...st, ent: bill.entitlement(acc) });
  }
  if (req.method === 'POST' && url.pathname === '/api/portal') {
    req.resume();
    if (!acc) return json(res, 401, { error: 'auth' });
    try { return json(res, 200, { url: await bill.portalLink(acc, url.searchParams.get('locale')) }); }
    catch (e) { return json(res, e.status === 404 ? 404 : 502, { error: e.status === 404 ? 'no_customer' : 'portal_failed' }); }
  }
  if (req.method === 'POST' && url.pathname === '/api/usage/start') {
    let body; try { body = JSON.parse((await readBody(req, 1024)).toString('utf8')); } catch { return json(res, 400, { error: 'bad_json' }); }
    if (!acc || acc.guest) return json(res, 401, { error: 'auth' });
    if (!['file', 'youtube', 'subs'].includes(body.kind)) return json(res, 400, { error: 'bad_input' });
    const r = bill.startUsage(acc, body.kind, body.seconds, body.prefer, ip);
    if (r.error) return json(res, r.error === 'too_long' ? 413 : 402, r);
    return json(res, 200, { ...r, ent: bill.entitlement(acc) });
  }
  if (req.method === 'POST' && url.pathname === '/api/usage/close') {
    let body; try { body = JSON.parse((await readBody(req, 1024)).toString('utf8')); } catch { return json(res, 400, { error: 'bad_json' }); }
    if (!acc) return json(res, 401, { error: 'auth' });
    const u = bill.getUsage(body.usage);
    if (!u || u.account_id !== acc.id) return json(res, 404, { error: 'not_found' });
    return json(res, 200, { ...bill.closeUsage(u.id, 'cancelled'), ent: bill.entitlement(acc) });
  }
  if (req.method === 'POST' && url.pathname === '/api/account') {
    let body; try { body = JSON.parse((await readBody(req, 2048)).toString('utf8')); } catch { return json(res, 400, { error: 'bad_json' }); }
    const email = acct.normalizeEmail(body.email);
    if (!email) return json(res, 400, { error: 'email_invalid' });
    if (!rateOk('acct|' + ip, 6)) return json(res, 429, { error: 'rate' });
    const a = acct.upsertAccount(email, ip);
    if (acc && acc.guest) { acct.adoptGuest(acc.id, a.id); for (const j of jobs.values()) if (j.accountId === acc.id) j.accountId = a.id; }
    const st = acct.previewStatus(a, ip);
    res.setHeader('set-cookie', acct.sessionCookie(a, secure));
    return json(res, 200, { email: a.email, verified: !!a.verified, plan: a.plan, previewSeconds: config.previewSeconds, previewsLeft: Math.max(0, config.previewsPerDay - Math.max(st.byAcc, st.byIp)) });
  }
  if (req.method === 'POST' && url.pathname === '/api/logout') { req.resume(); res.setHeader('set-cookie', acct.clearCookie(secure)); return json(res, 200, { ok: true }); }

  if (req.method === 'GET' && url.pathname.startsWith('/api/job/')) {
    const job = jobs.get(url.pathname.slice(9));
    if (!job || (job.ip !== ip && !(acc && job.accountId === acc.id))) return json(res, 404, { error: 'not_found' });
    const o = { state: job.state, kind: job.kind, position: position(job), part: job.part || 0, total: job.total || 0 };
    if (job.state === 'done') o.result = job.result;
    if (job.state === 'error') o.error = job.error;
    return json(res, 200, o);
  }

  if (req.method === 'POST' && url.pathname === '/api/transcribe') {
    if (!/^audio\/(wav|x-wav|wave)$/.test(req.headers['content-type'] || '')) { req.resume(); return json(res, 415, { error: 'type' }); }
    if (!acc && url.searchParams.get('usage')) { req.resume(); return json(res, 401, { error: 'auth' }); }
    if (!acc && acct.previewStatus(null, ip).byIp >= config.previewsPerDay) { req.resume(); return json(res, 429, { error: 'preview_used', scope: 'ip' }); }
    if (queue.length >= config.maxQueue) { req.resume(); return json(res, 503, { error: 'busy' }); }
    let buf; try { buf = await readBody(req, config.maxUploadBytes); } catch (e) { return json(res, e.status || 400, { error: e.message }); }
    let wav; try { wav = parseWav(buf); } catch (e) { return json(res, 400, { error: e.message }); }
    buf = null;
    if (wav.duration < 0.5) return json(res, 400, { error: 'too_short' });
    const usageId = url.searchParams.get('usage');
    if (usageId) { // paid: one <=10 min part of a full video, charged up front by /api/usage/start
      const u = bill.getUsage(usageId);
      if (!u || u.account_id !== acc.id || u.kind !== 'file') return json(res, 403, { error: 'no_usage' });
      if (wav.duration > config.paidChunkSeconds + 2) return json(res, 413, { error: 'too_long' });
      const dur = wav.duration;
      if (!bill.claimUsage(u, dur)) return json(res, 402, { error: 'usage_exceeded' });
      const off = Math.max(0, Number(url.searchParams.get('offset')) || 0);
      const lang = byCode[url.searchParams.get('lang')] ? byCode[url.searchParams.get('lang')][1] : 'auto';
      const job = { id: crypto.randomBytes(12).toString('hex'), kind: 'transcribe', paid: true, usageId: u.id, ip, accountId: acc.id, state: 'queued', createdAt: Date.now(), wav, lang, duration: +dur.toFixed(1),
        run: async (j) => { const r = await runTranscribe(j); r.segments = r.segments.map((x) => ({ ...x, start: +(x.start + off).toFixed(2), end: +(x.end + off).toFixed(2) })); return r; },
        onDone: (r) => bill.partDone(u.id, dur, r.segments), refund: () => bill.unclaimUsage(u.id, dur) };
      enqueue(job);
      return json(res, 202, { id: job.id, position: position(job), duration: job.duration, preview: false, previewId: u.preview_id, offset: off });
    }
    // Free preview: keep only the first previewSeconds, whatever the client sent.
    const fullDuration = wav.duration;
    const keep = Math.min(wav.data.length, Math.floor(config.previewSeconds * wav.sampleRate) * 2);
    wav = { ...wav, data: Buffer.from(wav.data.subarray(0, keep)), duration: keep / wav.bytesPerSec };
    const u = getUse(ip); const need = Math.ceil(wav.duration);
    if (u.sec + need > config.dailySecondsPerIp) return json(res, 429, { error: 'preview_used', scope: 'ip' });
    const pa = previewAccount(acc, ip, res, secure); if (pa.error) return json(res, pa.error === 'auth' ? 401 : 429, pa);
    const pv = acct.reservePreview(pa, ip, 'file', config.previewsPerDay);
    if (pv.error) return json(res, 429, pv);
    u.sec += need;
    const lang = byCode[url.searchParams.get('lang')] ? byCode[url.searchParams.get('lang')][1] : 'auto';
    const job = { id: crypto.randomBytes(12).toString('hex'), kind: 'transcribe', ip, accountId: pa.id, previewId: pv.id, state: 'queued', createdAt: Date.now(), wav, lang, duration: +wav.duration.toFixed(1), run: runTranscribe,
      onDone: (r) => acct.finishPreview(pv.id, r.segments), refund: () => { u.sec = Math.max(0, u.sec - need); acct.failPreview(pv.id); } };
    enqueue(job);
    return json(res, 202, { id: job.id, position: position(job), duration: job.duration, preview: true, previewId: pv.id, previewSeconds: config.previewSeconds, truncated: fullDuration > wav.duration + 0.5, fullDuration: +fullDuration.toFixed(1) });
  }

  // Uploaded SRT/VTT: parsed server-side (no Gemini call). It becomes a "preview" record so the
  // existing /api/translate path and its limits apply. Free: cues in the first previewSeconds,
  // counts as the daily preview. Paid: charged like a video of the same length (?usage=).
  if (req.method === 'POST' && url.pathname === '/api/subtitles') {
    if (!/^(text\/plain|text\/vtt|application\/x-subrip)\b/.test(req.headers['content-type'] || '')) { req.resume(); return json(res, 415, { error: 'type' }); }
    if (!acc && url.searchParams.get('usage')) { req.resume(); return json(res, 401, { error: 'auth' }); }
    let buf; try { buf = await readBody(req, config.maxSubtitleBytes); } catch (e) { return json(res, e.status || 400, { error: e.message }); }
    const p = parseSubtitles(buf.toString('utf8'), { maxCues: config.maxSubtitleCues }); buf = null;
    if (p.error) return json(res, p.error === 'too_many_cues' ? 413 : 400, { error: p.error });
    const lang = byCode[url.searchParams.get('lang')] ? url.searchParams.get('lang') : '';
    const usageId = url.searchParams.get('usage');
    if (usageId) {
      const u = bill.getUsage(usageId);
      if (!u || u.account_id !== acc.id || u.kind !== 'subs') return json(res, 403, { error: 'no_usage' });
      const dur = Math.max(1, p.duration);
      if (dur > u.seconds_reserved + 3) return json(res, 413, { error: 'too_long' });
      if (!bill.claimUsage(u, dur)) return json(res, 402, { error: 'usage_exceeded' });
      bill.partDone(u.id, dur, p.segments);
      console.log(JSON.stringify({ ev: 'subs', paid: true, cues: p.segments.length, dur: Math.round(dur) }));
      return json(res, 200, { preview: false, previewId: u.preview_id, segments: p.segments, language: lang, duration: +dur.toFixed(1) });
    }
    const segs = p.segments.filter((x) => x.start < config.previewSeconds);
    if (!segs.length) return json(res, 400, { error: 'subs_none_in_preview' });
    const u = getUse(ip); const need = Math.ceil(Math.min(p.duration, config.previewSeconds));
    if (u.sec + need > config.dailySecondsPerIp) return json(res, 429, { error: 'preview_used', scope: 'ip' });
    const pa = previewAccount(acc, ip, res, secure); if (pa.error) return json(res, pa.error === 'auth' ? 401 : 429, pa);
    const pv = acct.reservePreview(pa, ip, 'subs', config.previewsPerDay);
    if (pv.error) return json(res, 429, pv);
    u.sec += need; acct.finishPreview(pv.id, segs);
    console.log(JSON.stringify({ ev: 'subs', paid: false, cues: segs.length, of: p.segments.length }));
    return json(res, 200, { preview: true, previewId: pv.id, segments: segs, language: lang, truncated: segs.length < p.segments.length, fullDuration: +p.duration.toFixed(1), previewSeconds: config.previewSeconds });
  }

  if (req.method === 'POST' && url.pathname === '/api/transcribe-youtube') {
    if (queue.length >= config.maxQueue) { req.resume(); return json(res, 503, { error: 'busy' }); }
    let body; try { body = JSON.parse((await readBody(req, 4096)).toString('utf8')); } catch { return json(res, 400, { error: 'bad_json' }); }
    const videoId = youtubeId(body.url);
    if (!videoId) return json(res, 400, { error: 'yt_invalid' });
    const reported = Number(body.duration);
    if (!isFinite(reported) || reported < 1) return json(res, 400, { error: 'yt_unavailable' });
    if (!acc && body.usage) return json(res, 401, { error: 'auth' });
    if (!acc && !body.usage && acct.previewStatus(null, ip).byIp >= config.previewsPerDay) return json(res, 429, { error: 'preview_used', scope: 'ip' });
    const pu = body.usage ? bill.getUsage(body.usage) : null;
    if (body.usage && (!pu || pu.account_id !== acc.id || pu.kind !== 'youtube')) return json(res, 403, { error: 'no_usage' });
    // Public check (private/removed videos fail oEmbed). Nothing is downloaded.
    try { const o = await fetch('https://www.youtube.com/oembed?format=json&url=' + encodeURIComponent('https://www.youtube.com/watch?v=' + videoId), { signal: AbortSignal.timeout(8000) }); if (o.status !== 200) return json(res, 400, { error: 'yt_unavailable' }); } catch { /* network hiccup: let Gemini decide */ }
    if (pu) { // paid: full length, up to what was reserved
      const duration = Math.min(reported, pu.seconds_reserved);
      if (!bill.claimUsage(pu, duration)) return json(res, 402, { error: 'usage_exceeded' });
      const lang = byCode[body.lang] ? byCode[body.lang][1] : 'auto';
      const job = { id: crypto.randomBytes(12).toString('hex'), kind: 'youtube', paid: true, usageId: pu.id, ip, accountId: acc.id, state: 'queued', createdAt: Date.now(), videoId, lang, duration: +duration.toFixed(1), run: runYouTube,
        onDone: (r) => bill.partDone(pu.id, duration, r.segments), refund: () => { bill.unclaimUsage(pu.id, duration); bill.closeUsage(pu.id, 'failed'); } };
      enqueue(job);
      return json(res, 202, { id: job.id, position: position(job), duration: job.duration, preview: false, previewId: pu.preview_id, truncated: reported > duration + 0.5, fullDuration: +reported.toFixed(1) });
    }
    // Free preview: Gemini only sees 0..previewSeconds (videoMetadata endOffset), whatever duration the client reports.
    const duration = Math.min(reported, config.previewSeconds); const need = Math.ceil(duration);
    const u = getUse(ip);
    if (u.sec + need > config.dailySecondsPerIp) return json(res, 429, { error: 'preview_used', scope: 'ip' });
    const pa = previewAccount(acc, ip, res, secure); if (pa.error) return json(res, pa.error === 'auth' ? 401 : 429, pa);
    const pv = acct.reservePreview(pa, ip, 'youtube', config.previewsPerDay);
    if (pv.error) return json(res, 429, pv);
    u.sec += need;
    const lang = byCode[body.lang] ? byCode[body.lang][1] : 'auto';
    const job = { id: crypto.randomBytes(12).toString('hex'), kind: 'youtube', ip, accountId: pa.id, previewId: pv.id, state: 'queued', createdAt: Date.now(), videoId, lang, duration: +duration.toFixed(1), run: runYouTube,
      onDone: (r) => acct.finishPreview(pv.id, r.segments), refund: () => { u.sec = Math.max(0, u.sec - need); acct.failPreview(pv.id); } };
    enqueue(job);
    return json(res, 202, { id: job.id, position: position(job), duration: job.duration, preview: true, previewId: pv.id, previewSeconds: config.previewSeconds, truncated: reported > duration + 0.5, fullDuration: +reported.toFixed(1) });
  }

  if (req.method === 'POST' && url.pathname === '/api/translate') {
    if (queue.length >= config.maxQueue) { req.resume(); return json(res, 503, { error: 'busy' }); }
    let body; try { body = JSON.parse((await readBody(req, 300 * 1024)).toString('utf8')); } catch { return json(res, 400, { error: 'bad_json' }); }
    const tgt = byCode[body.target]; const src = byCode[body.source];
    if (!tgt || !Array.isArray(body.lines) || !body.lines.length || body.lines.length > 1500) return json(res, 400, { error: 'bad_input' });
    if (!acc) return json(res, 401, { error: 'auth' });
    // Only the server-side preview transcript can be translated (not arbitrary text).
    const pv = acct.getPreview(body.previewId);
    if (!pv || pv.account_id !== acc.id || pv.status !== 'done') return json(res, 403, { error: 'no_preview' });
    if (body.lines.length > pv.seg_count + 5) return json(res, 400, { error: 'bad_input' });
    const lines = body.lines.map((s) => String(s).slice(0, 200));
    if (lines.join('').length > pv.chars * 1.3 + 300) return json(res, 400, { error: 'bad_input' });
    const paidPv = String(pv.kind).startsWith('paid');
    if (pv.translations >= (paidPv ? config.paidTranslationsPerVideo : config.previewTranslationsPerPreview)) return json(res, 429, { error: 'limit' });
    const u = getUse(ip); if (!paidPv && u.tr >= config.dailyTranslationsPerIp) return json(res, 429, { error: 'limit' });
    if (!paidPv) u.tr++; acct.bumpTranslation(pv.id);
    const job = { id: crypto.randomBytes(12).toString('hex'), kind: 'translate', ip, accountId: acc.id, state: 'queued', createdAt: Date.now(), lines, target: tgt[1], targetCode: tgt[0], source: src ? src[1] : '', run: runTranslate, refund: () => { if (!paidPv) u.tr = Math.max(0, u.tr - 1); acct.unbumpTranslation(pv.id); } };
    enqueue(job);
    return json(res, 202, { id: job.id, position: position(job) });
  }
  return json(res, 404, { error: 'not_found' });
}

const server = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url, 'http://x');
    if (url.pathname.startsWith('/api/')) return await api(req, res, url);
    if (req.method !== 'GET' && req.method !== 'HEAD') return send(res, 405, 'Method not allowed');
    let p = url.pathname;
    if (p === '/sitemap.xml') return send(res, 200, sitemap, { 'content-type': 'application/xml', 'cache-control': 'public, max-age=3600' });
    if (p === '/robots.txt') return send(res, 200, robots, { 'content-type': 'text/plain', 'cache-control': 'public, max-age=3600' });
    if (p === '/es' || p === '/pt') return send(res, 301, '', { location: p + '/' });
    if (p.length > 1 && p.endsWith('/') && !pages.has(p)) p = p.slice(0, -1);
    if (pages.has(p)) { const html = pages.get(p); return send(res, 200, html, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'public, max-age=300', 'content-security-policy': cspOf(p, html) }); }
    const ext = path.extname(p);
    // Optional hero demo video (public/static/demo.mp4), streamed with Range support (Safari needs it).
    if (ext === '.mp4' && /^\/static\/[\w.-]+\.mp4$/.test(p)) {
      const f = path.join(PUB, p);
      if (fs.existsSync(f)) {
        const size = fs.statSync(f).size; const m = /^bytes=(\d*)-(\d*)$/.exec(req.headers.range || '');
        const h = { 'content-type': 'video/mp4', 'accept-ranges': 'bytes', 'cache-control': 'public, max-age=86400' };
        if (m && (m[1] || m[2])) {
          let a = m[1] ? Number(m[1]) : size - Number(m[2]); let b = m[1] && m[2] ? Math.min(Number(m[2]), size - 1) : size - 1; a = Math.max(0, a);
          if (a > b || a >= size) return send(res, 416, '', { 'content-range': `bytes */${size}` });
          res.writeHead(206, { ...SEC, ...h, 'content-range': `bytes ${a}-${b}/${size}`, 'content-length': b - a + 1 });
          return req.method === 'HEAD' ? res.end() : fs.createReadStream(f, { start: a, end: b }).pipe(res);
        }
        res.writeHead(200, { ...SEC, ...h, 'content-length': size });
        return req.method === 'HEAD' ? res.end() : fs.createReadStream(f).pipe(res);
      }
    }
    if (MIME[ext] && /^\/(images\/)?[\w.-]+$/.test(p)) {
      const f = path.join(PUB, p);
      if (fs.existsSync(f)) return send(res, 200, fs.readFileSync(f), { 'content-type': MIME[ext], 'cache-control': url.search ? 'public, max-age=31536000, immutable' : 'public, max-age=3600' });
    }
    send(res, 404, NOT_FOUND, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store', 'content-security-policy': cspOf('404', NOT_FOUND) });
  } catch (e) { console.error(e); if (!res.headersSent) json(res, 500, { error: 'server' }); }
});
server.requestTimeout = 120000;
server.listen(config.port, '127.0.0.1', () => { console.log(`${config.brand} listening on 127.0.0.1:${config.port}`); try { const s = checkAlert(); console.log(JSON.stringify({ ev: 'gemini_spend_est', brl: s.brl, creditLeftEstBrl: s.creditLeftEstBrl })); } catch (e) { console.error('spend', e.message); } });
