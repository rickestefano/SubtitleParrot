// Paid plans: Dodo Payments checkout + webhooks, balances (plan minutes, pack minutes, single-video credits)
// and per-video usage reservations. SQLite tables live next to the accounts tables.
import crypto from 'node:crypto';
import { config } from '../config.js';
import { db, upsertAccount, ipHash } from './accounts.js';

const cols = new Set(db.prepare('PRAGMA table_info(accounts)').all().map((c) => c.name));
for (const [c, def] of [
  ['plan_minutes', 'INTEGER NOT NULL DEFAULT 0'], ['pack_minutes', 'INTEGER NOT NULL DEFAULT 0'], ['single_credits', 'INTEGER NOT NULL DEFAULT 0'],
  ['sub_id', 'TEXT'], ['sub_status', 'TEXT'], ['sub_product', 'TEXT'], ['period_start', 'INTEGER'], ['period_end', 'INTEGER'], ['plan_reset_at', 'INTEGER'],
  ['cancel_at_period_end', 'INTEGER NOT NULL DEFAULT 0'], ['dodo_customer_id', 'TEXT'],
]) if (!cols.has(c)) db.exec(`ALTER TABLE accounts ADD COLUMN ${c} ${def}`);
db.exec(`CREATE TABLE IF NOT EXISTS webhook_events (id TEXT PRIMARY KEY, type TEXT, received_at INTEGER NOT NULL, result TEXT);
CREATE TABLE IF NOT EXISTS checkouts (session_id TEXT PRIMARY KEY, account_id INTEGER NOT NULL, plan TEXT NOT NULL, created_at INTEGER NOT NULL, fulfilled_at INTEGER, payment_id TEXT);
CREATE INDEX IF NOT EXISTS checkouts_acc ON checkouts(account_id, created_at);
CREATE TABLE IF NOT EXISTS grants (ref TEXT PRIMARY KEY, account_id INTEGER NOT NULL, kind TEXT NOT NULL, minutes INTEGER NOT NULL DEFAULT 0, credits INTEGER NOT NULL DEFAULT 0, payment_id TEXT, created_at INTEGER NOT NULL, revoked_at INTEGER);
CREATE TABLE IF NOT EXISTS usages (id TEXT PRIMARY KEY, account_id INTEGER NOT NULL, kind TEXT NOT NULL, method TEXT NOT NULL, seconds_reserved REAL NOT NULL, seconds_sent REAL NOT NULL DEFAULT 0, seconds_done REAL NOT NULL DEFAULT 0, minutes_charged INTEGER NOT NULL DEFAULT 0, from_plan INTEGER NOT NULL DEFAULT 0, from_pack INTEGER NOT NULL DEFAULT 0, status TEXT NOT NULL DEFAULT 'open', preview_id TEXT, created_at INTEGER NOT NULL, closed_at INTEGER);
CREATE INDEX IF NOT EXISTS usages_acc ON usages(account_id, created_at);`);

export const PLAN_KEYS = ['single', 'pro', 'annual', 'pack60', 'pack180'];
export const LISTING_PACKS = ['basic', 'standard', 'premium'];
const products = () => config.dodo.products[config.dodo.env] || {};
export const listingProducts = () => (config.dodo.listingProducts && config.dodo.listingProducts[config.dodo.env]) || {};
const planOfProduct = (pid) => Object.entries(products()).find(([, v]) => v === pid)?.[0] || null;
export const listingPackOf = (pid) => Object.entries(listingProducts()).find(([, v]) => v === pid)?.[0] || null;
export const listingReady = () => !!process.env.DODO_API_KEY && LISTING_PACKS.every((k) => listingProducts()[k]);
const isListingPayment = (data) => {
  const md = data.metadata || {};
  if (md.service === 'listing-localization' || md.sp_service === 'listing-localization') return true;
  if (listingPackOf(data.product_id)) return true;
  return (data.product_cart || []).some((i) => listingPackOf(i.product_id));
};
const listingResult = (data) => {
  const packs = (data.product_cart || []).map((i) => listingPackOf(i.product_id)).filter(Boolean);
  if (!packs.length) { const p = listingPackOf(data.product_id) || data.metadata?.pack; if (p) packs.push(p); }
  return 'listing_service:' + (packs.join(',') || 'ok');
};
const PACK_MIN = { pack60: 60, pack180: 180 };
const SUB_MIN = () => ({ pro: config.plans.pro.minutes, annual: config.plans.annual.minutes });
const ms = (iso) => { const t = Date.parse(iso || ''); return isFinite(t) ? t : null; };
const addMonth = (t) => { const d = new Date(t); const day = d.getUTCDate(); d.setUTCMonth(d.getUTCMonth() + 1); if (d.getUTCDate() < day) d.setUTCDate(0); return d.getTime(); };
const tx = (fn) => { db.exec('BEGIN IMMEDIATE'); try { const r = fn(); db.exec('COMMIT'); return r; } catch (e) { try { db.exec('ROLLBACK'); } catch {} throw e; } };
const getAcc = (id) => db.prepare('SELECT * FROM accounts WHERE id = ?').get(id);

export const canBuy = (acc) => config.paymentsLive || (!!acc && config.paytestEmails.includes(String(acc.email).toLowerCase()));
export const dodoReady = () => !!process.env.DODO_API_KEY && Object.keys(products()).length === PLAN_KEYS.length;

// ---------- entitlement (lazy period checks) ----------
function subActive(a, now = Date.now()) {
  if (!a.plan || a.plan === 'free') return false;
  if (a.sub_status === 'active' || a.sub_status === 'past_due') return !a.period_end || now < a.period_end + 3 * 86400000; // small grace for late renewal webhooks
  if (a.sub_status === 'cancelled') return !!a.period_end && now < a.period_end;
  return false;
}
export function refresh(id) {
  const a = getAcc(id); if (!a) return null;
  const now = Date.now();
  if (a.plan !== 'free' && !subActive(a, now)) {
    db.prepare("UPDATE accounts SET plan = 'free', plan_minutes = 0 WHERE id = ?").run(id);
    return getAcc(id);
  }
  // Annual: 600 min every month, reset lazily on the monthly anniversary of the billing period.
  if (a.plan === 'annual' && a.plan_reset_at) {
    let next = addMonth(a.plan_reset_at), last = a.plan_reset_at;
    while (now >= next && (!a.period_end || next < a.period_end)) { last = next; next = addMonth(next); }
    if (last !== a.plan_reset_at) { db.prepare('UPDATE accounts SET plan_minutes = ?, plan_reset_at = ? WHERE id = ?').run(SUB_MIN().annual, last, id); return getAcc(id); }
  }
  return a;
}
export function entitlement(acc) {
  if (!acc) return { paid: false };
  const a = refresh(acc.id);
  const planActive = a.plan !== 'free';
  const minutes = (planActive ? a.plan_minutes : 0) + a.pack_minutes;
  const nextReset = a.plan === 'annual' && a.plan_reset_at ? Math.min(addMonth(a.plan_reset_at), a.period_end || Infinity) : (planActive ? a.period_end : null);
  return {
    plan: a.plan, planActive, subStatus: a.sub_status || null, cancelAtPeriodEnd: !!a.cancel_at_period_end,
    periodEnd: a.period_end || null, nextReset: nextReset || null,
    planMinutes: planActive ? a.plan_minutes : 0, packMinutes: a.pack_minutes, singleCredits: a.single_credits,
    minutes, paid: minutes > 0 || a.single_credits > 0, hasPortal: !!a.dodo_customer_id,
    singleMaxSeconds: config.plans.single.maxMinutes * 60, maxSeconds: config.paidMaxSeconds,
  };
}

// ---------- usage: reserve minutes or a single credit for one video ----------
export function startUsage(acc, kind, seconds, prefer, ip) {
  seconds = Math.max(1, Math.ceil(Number(seconds) || 0));
  if (seconds > config.paidMaxSeconds) return { error: 'too_long' };
  const need = Math.ceil(seconds / 60);
  return tx(() => {
    const a = refresh(acc.id);
    const planMin = a.plan !== 'free' ? a.plan_minutes : 0;
    const total = planMin + a.pack_minutes;
    const creditOk = a.single_credits > 0 && seconds <= config.plans.single.maxMinutes * 60 + 5;
    const minutesOk = total >= need;
    let method = null;
    if (prefer === 'minutes' && minutesOk) method = 'minutes';
    else if (creditOk) method = 'credit';
    else if (minutesOk) method = 'minutes';
    if (!method) return { error: 'no_balance', need, minutes: total, credits: a.single_credits };
    let fromPlan = 0, fromPack = 0;
    if (method === 'credit') db.prepare('UPDATE accounts SET single_credits = single_credits - 1 WHERE id = ?').run(a.id);
    else { fromPlan = Math.min(planMin, need); fromPack = need - fromPlan; db.prepare('UPDATE accounts SET plan_minutes = plan_minutes - ?, pack_minutes = pack_minutes - ? WHERE id = ?').run(fromPlan, fromPack, a.id); }
    const id = crypto.randomBytes(9).toString('hex');
    const pv = crypto.randomBytes(9).toString('hex');
    db.prepare("INSERT INTO previews (id, account_id, ip_hash, day, kind, created_at, status, seg_count, chars) VALUES (?, ?, ?, ?, ?, ?, 'running', 0, 0)").run(pv, a.id, ipHash(ip), new Date().toISOString().slice(0, 10), 'paid-' + kind, Date.now());
    db.prepare('INSERT INTO usages (id, account_id, kind, method, seconds_reserved, minutes_charged, from_plan, from_pack, preview_id, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)').run(id, a.id, kind, method, seconds, method === 'minutes' ? need : 0, fromPlan, fromPack, pv, Date.now());
    return { id, method, minutesCharged: method === 'minutes' ? need : 0, seconds, previewId: pv };
  });
}
export const getUsage = (id) => db.prepare('SELECT * FROM usages WHERE id = ?').get(String(id || ''));
// Claim part of the reservation for one uploaded part (false if it would exceed what was paid for).
export function claimUsage(u, seconds) {
  const r = db.prepare("UPDATE usages SET seconds_sent = seconds_sent + ? WHERE id = ? AND status = 'open' AND seconds_sent + ? <= seconds_reserved + 3").run(seconds, u.id, seconds);
  return r.changes === 1;
}
export const unclaimUsage = (id, seconds) => db.prepare('UPDATE usages SET seconds_sent = MAX(0, seconds_sent - ?) WHERE id = ?').run(seconds, id);
export function partDone(id, seconds, segs) {
  const u = getUsage(id); if (!u) return;
  const chars = segs.reduce((n, s) => n + String(s.text || '').length, 0);
  db.prepare('UPDATE usages SET seconds_done = seconds_done + ? WHERE id = ?').run(seconds, id);
  db.prepare("UPDATE previews SET status = 'done', seg_count = seg_count + ?, chars = chars + ? WHERE id = ?").run(segs.length, chars, u.preview_id);
  const v = getUsage(id);
  if (v.seconds_done >= v.seconds_reserved - 3) db.prepare("UPDATE usages SET status = 'complete', closed_at = ? WHERE id = ? AND status = 'open'").run(Date.now(), id);
}
// AI provider refused (spend cap / quota / billing): the user gets no result, so give back everything,
// including parts already processed for this video.
export function failUsageFull(id) {
  const u = getUsage(id); if (!u || u.status !== 'open') return { refunded: 0 };
  db.prepare('UPDATE usages SET seconds_done = 0 WHERE id = ?').run(id);
  return closeUsage(id, 'failed_capacity');
}
// Close a usage early (failure/abandon): give back what was not processed.
export function closeUsage(id, reason = 'cancelled') {
  return tx(() => {
    const u = getUsage(id); if (!u || u.status !== 'open') return { refunded: 0 };
    let refundMin = 0, refundCredit = 0;
    if (u.method === 'credit') { if (u.seconds_done <= 0) refundCredit = 1; }
    else refundMin = Math.max(0, u.minutes_charged - Math.ceil(u.seconds_done / 60));
    // Pack minutes come back first (they never expire), then plan minutes.
    const toPack = Math.min(refundMin, u.from_pack), toPlan = refundMin - toPack;
    db.prepare('UPDATE accounts SET single_credits = single_credits + ?, pack_minutes = pack_minutes + ?, plan_minutes = plan_minutes + ? WHERE id = ?').run(refundCredit, toPack, toPlan, u.account_id);
    db.prepare('UPDATE usages SET status = ?, closed_at = ? WHERE id = ?').run(reason, Date.now(), id);
    return { refunded: refundMin, credit: refundCredit };
  });
}
// Abandoned uploads (tab closed mid-way) get their unprocessed minutes back after 2 h.
setInterval(() => { for (const u of db.prepare("SELECT id FROM usages WHERE status = 'open' AND created_at < ?").all(Date.now() - 2 * 3600000)) closeUsage(u.id, 'expired'); }, 10 * 60000).unref();

// ---------- Dodo API ----------
async function dodo(method, p, body) {
  const r = await fetch(config.dodo.apiBase + p, { method, headers: { authorization: 'Bearer ' + process.env.DODO_API_KEY, 'content-type': 'application/json' }, body: body ? JSON.stringify(body) : undefined, signal: AbortSignal.timeout(20000) });
  const text = await r.text(); let j = {}; try { j = JSON.parse(text); } catch {}
  if (!r.ok) throw Object.assign(new Error('dodo_' + r.status), { status: r.status, detail: text.slice(0, 300) });
  return j;
}
const LP = (locale) => (locale === 'es' ? '/es' : locale === 'pt' ? '/pt' : '');
export async function createCheckout(acc, plan, locale) {
  const pid = products()[plan];
  if (!pid) throw Object.assign(new Error('bad_plan'), { status: 400 });
  const lp = LP(locale);
  const body = {
    product_cart: [{ product_id: pid, quantity: 1 }],
    customer: { email: acc.email },
    metadata: { account_id: String(acc.id), plan, site: 'subtitleparrot' },
    return_url: `${config.baseUrl}${lp}/checkout/success`,
    cancel_url: `${config.baseUrl}${lp}/pricing`,
    feature_flags: { allow_customer_editing_email: false, allow_discount_code: true },
    customization: { theme: 'system' },
  };
  if (plan === 'pro' || plan === 'annual') body.subscription_data = { metadata: { account_id: String(acc.id), plan } };
  let s;
  try { s = await dodo('POST', '/checkouts', body); }
  catch (e) { if (e.status === 422 || e.status === 400) { delete body.subscription_data; s = await dodo('POST', '/checkouts', body); } else throw e; }
  if (!s.session_id || !s.checkout_url) throw new Error('dodo_bad_response');
  db.prepare('INSERT OR REPLACE INTO checkouts (session_id, account_id, plan, created_at) VALUES (?, ?, ?, ?)').run(s.session_id, acc.id, plan, Date.now());
  return { url: s.checkout_url, sessionId: s.session_id };
}
export async function createListingCheckout(pack, locale) {
  if (!LISTING_PACKS.includes(pack)) throw Object.assign(new Error('bad_pack'), { status: 400 });
  const pid = listingProducts()[pack];
  if (!pid) throw Object.assign(new Error('bad_pack'), { status: 400 });
  const lp = LP(locale);
  const s = await dodo('POST', '/checkouts', {
    product_cart: [{ product_id: pid, quantity: 1 }],
    metadata: { service: 'listing-localization', pack, site: 'subtitleparrot' },
    return_url: `${config.baseUrl}${lp}/listing-localization/thanks?pack=${encodeURIComponent(pack)}`,
    cancel_url: `${config.baseUrl}${lp}/listing-localization`,
    feature_flags: { allow_customer_editing_email: true, allow_discount_code: true },
    customization: { theme: 'system' },
  });
  if (!s.checkout_url) throw new Error('dodo_bad_response');
  return { url: s.checkout_url, sessionId: s.session_id || null };
}
export async function checkoutStatus(acc, q = {}) {
  // Return-URL hints from Dodo (?payment_id=…&subscription_id=…): paid as soon as that payment/subscription was credited.
  // txn: stable id for the analytics purchase event (client de-duplicates on it).
  const g = q.paymentId ? db.prepare('SELECT kind FROM grants WHERE account_id = ? AND payment_id = ?').get(acc.id, q.paymentId) : null;
  if (g) return { state: 'paid', plan: g.kind, txn: String(q.paymentId).slice(0, 64) };
  if (q.subscriptionId) { const a = getAcc(acc.id); if (a.sub_id === q.subscriptionId && a.plan !== 'free') return { state: 'paid', plan: a.plan, txn: String(q.subscriptionId).slice(0, 64) }; }
  const c = db.prepare('SELECT * FROM checkouts WHERE account_id = ? ORDER BY created_at DESC LIMIT 1').get(acc.id);
  if (!c) return { state: 'none' };
  if (c.fulfilled_at) return { state: 'paid', plan: c.plan, txn: 'cs_' + crypto.createHash('sha256').update(String(c.session_id)).digest('hex').slice(0, 20) };
  let payment = null;
  if (Date.now() - c.created_at < 6 * 3600000 && process.env.DODO_API_KEY) {
    try { const s = await dodo('GET', '/checkouts/' + encodeURIComponent(c.session_id)); payment = s.payment_status || null; } catch {}
  }
  return { state: payment === 'failed' || payment === 'cancelled' ? 'failed' : 'pending', plan: c.plan, payment };
}
export async function portalLink(acc, locale) {
  const a = getAcc(acc.id);
  if (!a?.dodo_customer_id) throw Object.assign(new Error('no_customer'), { status: 404 });
  const q = new URLSearchParams({ return_url: `${config.baseUrl}${LP(locale)}/account` });
  const r = await dodo('POST', `/customers/${encodeURIComponent(a.dodo_customer_id)}/customer-portal/session?${q}`);
  if (!r.link) throw new Error('dodo_bad_response');
  return r.link;
}

// ---------- webhooks (Standard Webhooks signature) ----------
export function verifySignature(headers, raw, secret = process.env.DODO_WEBHOOK_SECRET, now = Date.now()) {
  const id = headers['webhook-id'], ts = headers['webhook-timestamp'], sigs = headers['webhook-signature'];
  if (!secret || !id || !ts || !sigs) return false;
  const t = Number(ts); if (!isFinite(t) || Math.abs(now / 1000 - t) > 300) return false;
  const key = Buffer.from(String(secret).replace(/^whsec_/, ''), 'base64');
  const exp = crypto.createHmac('sha256', key).update(`${id}.${ts}.`).update(raw).digest();
  return String(sigs).split(' ').some((p) => { const [v, s] = p.split(','); if (v !== 'v1' || !s) return false; const b = Buffer.from(s, 'base64'); return b.length === exp.length && crypto.timingSafeEqual(b, exp); });
}

function resolveAccount(data) {
  const md = data.metadata || {};
  const byMd = md.account_id && getAcc(Number(md.account_id));
  if (byMd) return byMd;
  if (data.checkout_session_id) { const c = db.prepare('SELECT account_id FROM checkouts WHERE session_id = ?').get(data.checkout_session_id); if (c) return getAcc(c.account_id); }
  if (data.subscription_id) { const a = db.prepare('SELECT * FROM accounts WHERE sub_id = ?').get(data.subscription_id); if (a) return a; }
  const email = String(data.customer?.email || '').trim().toLowerCase();
  if (email) { const a = upsertAccount(email, 'dodo-webhook'); return getAcc(a.id); } // buyer can sign in with this email
  return null;
}
const fulfil = (accId, sessionId, plans, paymentId) => {
  if (sessionId) db.prepare('UPDATE checkouts SET fulfilled_at = COALESCE(fulfilled_at, ?), payment_id = COALESCE(payment_id, ?) WHERE session_id = ?').run(Date.now(), paymentId || null, sessionId);
  else db.prepare(`UPDATE checkouts SET fulfilled_at = ? WHERE session_id = (SELECT session_id FROM checkouts WHERE account_id = ? AND fulfilled_at IS NULL AND plan IN (${plans.map(() => '?').join(',')}) ORDER BY created_at DESC LIMIT 1)`).run(Date.now(), accId, ...plans);
};
const setCustomer = (accId, data) => { const cid = data.customer?.customer_id; if (cid) db.prepare('UPDATE accounts SET dodo_customer_id = ? WHERE id = ?').run(cid, accId); };

function onPayment(data) {
  if (isListingPayment(data)) return listingResult(data); // service order: never create an app account or grant credits
  if (data.subscription_id || (data.subscription_ids || []).length) { // subscription charges are handled by subscription.* events
    const a = resolveAccount(data); if (a) setCustomer(a.id, data);
    return 'subscription_payment';
  }
  const a = resolveAccount(data); if (!a) return 'no_account';
  setCustomer(a.id, data);
  const out = [];
  for (const item of data.product_cart || []) {
    const plan = planOfProduct(item.product_id); const q = Math.max(1, Number(item.quantity) || 1);
    if (!plan || plan === 'pro' || plan === 'annual') { out.push('skip:' + item.product_id); continue; }
    const ref = `pay:${data.payment_id}:${item.product_id}`;
    const credits = plan === 'single' ? q : 0, minutes = PACK_MIN[plan] ? PACK_MIN[plan] * q : 0;
    const ins = db.prepare('INSERT OR IGNORE INTO grants (ref, account_id, kind, minutes, credits, payment_id, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)').run(ref, a.id, plan, minutes, credits, data.payment_id, Date.now());
    if (ins.changes) { db.prepare('UPDATE accounts SET single_credits = single_credits + ?, pack_minutes = pack_minutes + ? WHERE id = ?').run(credits, minutes, a.id); out.push(`granted:${plan}`); }
    else out.push(`dup:${plan}`);
  }
  const bought = (data.product_cart || []).map((i) => planOfProduct(i.product_id)).filter(Boolean);
  fulfil(a.id, data.checkout_session_id, bought.length ? bought : ['single', 'pack60', 'pack180'], data.payment_id);
  return out.join(',') || 'empty_cart';
}
function onRefund(data) {
  const gs = db.prepare('SELECT * FROM grants WHERE payment_id = ? AND revoked_at IS NULL').all(data.payment_id || '');
  for (const g of gs) {
    db.prepare('UPDATE accounts SET single_credits = MAX(0, single_credits - ?), pack_minutes = MAX(0, pack_minutes - ?) WHERE id = ?').run(g.credits, g.minutes, g.account_id);
    db.prepare('UPDATE grants SET revoked_at = ? WHERE ref = ?').run(Date.now(), g.ref);
  }
  return 'revoked:' + gs.length;
}
function onSubscription(type, data) {
  if (isListingPayment(data) || listingPackOf(data.product_id)) return listingResult(data);
  const plan = planOfProduct(data.product_id);
  if (plan !== 'pro' && plan !== 'annual') return 'unknown_product';
  const a = resolveAccount(data); if (!a) return 'no_account';
  setCustomer(a.id, data);
  const status = String(data.status || '').toLowerCase() || (type.split('.')[1]);
  const start = ms(data.previous_billing_date), end = ms(data.next_billing_date);
  // Another subscription replaced? Only the newest one drives the account.
  if (a.sub_id && a.sub_id !== data.subscription_id && a.plan !== 'free' && subActive(a) && !['active', 'past_due'].includes(status)) return 'stale_sub';
  db.prepare('UPDATE accounts SET sub_id = ?, sub_status = ?, sub_product = ?, period_start = ?, period_end = ?, cancel_at_period_end = ? WHERE id = ?')
    .run(data.subscription_id, status, data.product_id, start, end, data.cancel_at_next_billing_date ? 1 : 0, a.id);
  if (status === 'active' || status === 'past_due') {
    db.prepare('UPDATE accounts SET plan = ? WHERE id = ?').run(plan, a.id);
    // One 600-min allowance per billing period (renewals reset it; duplicates and out-of-order events are no-ops).
    const ref = `sub:${data.subscription_id}:${start || 'p0'}`;
    const ins = db.prepare('INSERT OR IGNORE INTO grants (ref, account_id, kind, minutes, credits, payment_id, created_at) VALUES (?, ?, ?, ?, 0, ?, ?)').run(ref, a.id, plan, SUB_MIN()[plan], data.payment_id || null, Date.now());
    if (ins.changes) db.prepare('UPDATE accounts SET plan_minutes = ?, plan_reset_at = ? WHERE id = ?').run(SUB_MIN()[plan], start || Date.now(), a.id);
    fulfil(a.id, null, [plan]);
    return ins.changes ? `granted:${plan}` : `synced:${plan}`;
  }
  if (status === 'cancelled') { refresh(a.id); return 'cancelled_until_period_end'; } // access stays until period_end
  // expired / failed / on_hold / paused: access ends now.
  db.prepare("UPDATE accounts SET plan = 'free', plan_minutes = 0 WHERE id = ?").run(a.id);
  return 'revoked:' + status;
}

export function handleWebhook(headers, raw) {
  if (!verifySignature(headers, raw)) return { status: 401, body: { error: 'bad_signature' } };
  let ev; try { ev = JSON.parse(raw.toString('utf8')); } catch { return { status: 400, body: { error: 'bad_json' } }; }
  const id = String(headers['webhook-id']);
  if (db.prepare('SELECT 1 FROM webhook_events WHERE id = ?').get(id)) return { status: 200, body: { ok: true, duplicate: true } };
  const type = String(ev.type || ''); const data = ev.data || {};
  const result = tx(() => {
    let r = 'ignored';
    if (type === 'payment.succeeded') r = onPayment(data);
    else if (type === 'refund.succeeded') r = onRefund(data);
    else if (type.startsWith('subscription.')) r = onSubscription(type, data);
    db.prepare('INSERT INTO webhook_events (id, type, received_at, result) VALUES (?, ?, ?, ?)').run(id, type, Date.now(), r);
    return r;
  });
  console.log(JSON.stringify({ ev: 'dodo_webhook', type, result }));
  return { status: 200, body: { ok: true, result } };
}
