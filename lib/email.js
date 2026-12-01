// Outbound mail via Resend. The API key lives only in the process environment.
const FROM = 'Equipe SubtitleParrot <support@subtitleparrot.com>';

export const resendReady = () => !!process.env.RESEND_API_KEY;

export async function sendMail({ to, bcc, replyTo, subject, text, from = FROM }) {
  const key = process.env.RESEND_API_KEY;
  if (!key) throw Object.assign(new Error('resend_unconfigured'), { status: 503 });
  const body = { from, to: Array.isArray(to) ? to : [to], subject, text };
  if (bcc) body.bcc = Array.isArray(bcc) ? bcc : [bcc];
  if (replyTo) body.reply_to = replyTo;
  const r = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { authorization: 'Bearer ' + key, 'content-type': 'application/json' },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(20000),
  });
  let j = {};
  try { j = JSON.parse(await r.text()); } catch {}
  if (!r.ok) throw Object.assign(new Error('resend_' + r.status), { status: r.status });
  return j;
}
