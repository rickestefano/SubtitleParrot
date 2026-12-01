// Server-side ESTIMATE of Gemini API spend (Google's prepaid balance can't be read via the API).
// Every successful generateContent call records its usageMetadata token counts; cost uses Google's
// public paid-tier list prices (checked 2026-11-26). Exposed only in /api/health/details (localhost).
// ALERT log line (grep ALERT in journalctl) when the estimate passes SPEND_ALERT_BRL of SPEND_CREDIT_BRL.
import { db } from './accounts.js';

// USD per 1M tokens (Standard paid tier). Output price includes thinking tokens.
// 3.8 Flash: introductory price through 2026-12-31, then 1.50 / 7.50.
const PRICES = {
  'gemini-3.5-flash-lite': { in: 0.30, out: 2.50 },
  'gemini-3.8-flash': (ts) => (ts < Date.UTC(2027, 0, 1) ? { in: 0.75, out: 3.75 } : { in: 1.50, out: 7.50 }),
};
const DEFAULT_PRICE = { in: 1.50, out: 7.50 }; // unknown model: price high on purpose
const num = (v, d) => (isFinite(Number(v)) && Number(v) > 0 ? Number(v) : d);
export const SPEND = {
  since: process.env.SPEND_SINCE || '2026-11-23T00:00:00Z',
  fx: num(process.env.SPEND_USD_BRL, 5.77), // USD->BRL, open.er-api.com 2026-11-27 (5.7666); card IOF/spread not included
  creditBrl: num(process.env.SPEND_CREDIT_BRL, 30),
  alertBrl: num(process.env.SPEND_ALERT_BRL, 20),
  monthlyCapBrl: num(process.env.SPEND_MONTHLY_CAP_BRL, 110),
};
const SINCE_MS = Date.parse(SPEND.since);

db.exec(`CREATE TABLE IF NOT EXISTS gemini_usage (id INTEGER PRIMARY KEY, ts INTEGER NOT NULL, model TEXT NOT NULL, kind TEXT, in_tok INTEGER NOT NULL, out_tok INTEGER NOT NULL, usd REAL NOT NULL, note TEXT);
CREATE INDEX IF NOT EXISTS gemini_usage_ts ON gemini_usage(ts);`);
// One-time backfill for 2026-11-23..26 (paid tier, before per-call logging existed): 3 successful jobs in
// the service log (66 s + 120 s audio previews, 61 s YouTube clip, 3 translations) + 1 manual test call.
// Estimated at ~32 audio tokens/s plus prompt/output, rounded up.
if (!db.prepare("SELECT 1 FROM gemini_usage WHERE note LIKE 'backfill%'").get()) {
  const ts = Date.parse('2026-11-23T05:06:00Z');
  const p = priceFor('gemini-3.5-flash-lite', ts); const inT = 20000, outT = 8000;
  db.prepare('INSERT INTO gemini_usage (ts, model, kind, in_tok, out_tok, usd, note) VALUES (?, ?, ?, ?, ?, ?, ?)')
    .run(ts, 'gemini-3.5-flash-lite', 'mixed', inT, outT, (inT * p.in + outT * p.out) / 1e6, 'backfill 2026-11-23..26 from job logs (estimate)');
}

function priceFor(model, ts) { const p = PRICES[model]; return typeof p === 'function' ? p(ts) : p || DEFAULT_PRICE; }
const ins = db.prepare('INSERT INTO gemini_usage (ts, model, kind, in_tok, out_tok, usd) VALUES (?, ?, ?, ?, ?, ?)');
const sumQ = db.prepare('SELECT COUNT(*) n, COALESCE(SUM(in_tok),0) i, COALESCE(SUM(out_tok),0) o, COALESCE(SUM(usd),0) usd FROM gemini_usage WHERE ts >= ?');
const byModelQ = db.prepare('SELECT model, COUNT(*) n, SUM(in_tok) i, SUM(out_tok) o, SUM(usd) usd FROM gemini_usage WHERE ts >= ? GROUP BY model');

let alerted = false;
export function recordUsage(model, usage, kind) {
  if (!usage) return;
  const now = Date.now();
  const inT = Number(usage.promptTokenCount) || 0;
  // candidates + thinking tokens are billed as output
  const outT = (Number(usage.candidatesTokenCount) || 0) + (Number(usage.thoughtsTokenCount) || 0);
  const p = priceFor(model, now);
  try { ins.run(now, String(model).slice(0, 60), kind || null, inT, outT, (inT * p.in + outT * p.out) / 1e6); } catch (e) { console.error('spend_record', e.message); return; }
  checkAlert();
}
export function spendSummary() {
  const s = sumQ.get(SINCE_MS); const brl = s.usd * SPEND.fx;
  const m = new Date(); const monthStart = Date.UTC(m.getUTCFullYear(), m.getUTCMonth(), 1);
  const mo = sumQ.get(Math.max(monthStart, SINCE_MS));
  return {
    estimate: true, since: SPEND.since, requests: s.n, inputTokens: s.i, outputTokens: s.o,
    usd: +s.usd.toFixed(4), brl: +brl.toFixed(2), fxUsdBrl: SPEND.fx,
    creditBrl: SPEND.creditBrl, alertAtBrl: SPEND.alertBrl, creditLeftEstBrl: +(SPEND.creditBrl - brl).toFixed(2), alert: brl >= SPEND.alertBrl,
    monthBrl: +(mo.usd * SPEND.fx).toFixed(2), monthlyCapBrl: SPEND.monthlyCapBrl,
    byModel: byModelQ.all(SINCE_MS).map((r) => ({ model: r.model, requests: r.n, inputTokens: r.i, outputTokens: r.o, usd: +r.usd.toFixed(4) })),
    note: 'List-price estimate from token counts; excludes taxes/IOF/FX spread. Real balance: AI Studio billing page.',
  };
}
export function checkAlert() {
  const s = spendSummary();
  if (s.brl >= SPEND.alertBrl && !alerted) {
    alerted = true;
    console.error(JSON.stringify({ ev: 'ALERT_gemini_spend', brl: s.brl, creditBrl: SPEND.creditBrl, alertAtBrl: SPEND.alertBrl, creditLeftEstBrl: s.creditLeftEstBrl, msg: `Estimated Gemini spend R$${s.brl} passed R$${SPEND.alertBrl} of the R$${SPEND.creditBrl} prepaid credit. Ask the owner before any top-up.` }));
  }
  return s;
}
// Re-log the alert once a day while it stays above the threshold.
setInterval(() => { alerted = false; checkAlert(); }, 24 * 3600 * 1000).unref();
