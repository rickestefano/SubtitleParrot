// Parse an uploaded SRT or WebVTT subtitle file into [{start, end, text}] (seconds).
const TIME = /(?:(\d{1,2}):)?(\d{1,2}):(\d{2})[,.](\d{1,3})/;
const toSec = (m) => (Number(m[1] || 0) * 3600) + Number(m[2]) * 60 + Number(m[3]) + Number((m[4] + '00').slice(0, 3)) / 1000;
export function parseSubtitles(raw, { maxCues = 3000 } = {}) {
  const txt = String(raw || '').replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n');
  const out = [];
  for (const block of txt.split(/\n{2,}/)) {
    const lines = block.split('\n').map((l) => l.trim()).filter((l, i, a) => l || i < a.length - 1);
    const ti = lines.findIndex((l) => l.includes('-->'));
    if (ti < 0 || ti > 2) continue; // WEBVTT header, NOTE, STYLE, REGION blocks have no timing line
    const [a, b] = lines[ti].split('-->'); const ma = a && a.match(TIME), mb = b && b.match(TIME);
    if (!ma || !mb) continue;
    const start = toSec(ma), end = toSec(mb);
    const text = lines.slice(ti + 1).join(' ')
      .replace(/<[^>]*>/g, '').replace(/\{\\[^}]*\}/g, '')
      .replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&nbsp;/g, ' ')
      .replace(/\s+/g, ' ').trim().slice(0, 200);
    if (!text || !isFinite(start) || !isFinite(end)) continue;
    out.push({ start: +start.toFixed(3), end: +Math.max(end, start + 0.3).toFixed(3), text });
    if (out.length > maxCues) return { error: 'too_many_cues' };
  }
  if (!out.length) return { error: 'subs_invalid' };
  out.sort((x, y) => x.start - y.start);
  return { segments: out, duration: Math.max(...out.map((s) => s.end)) };
}
