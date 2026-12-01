// Turn sentence-level segments into short subtitle cues, snapping split points to real pauses in the audio.

// Silence map: returns array of [start,end] seconds of quiet runs (>= minDur) in a 16-bit mono PCM buffer.
export function findPauses(pcm, sampleRate, minDur = 0.12) {
  const frame = Math.floor(sampleRate * 0.02); const n = Math.floor(pcm.length / 2 / frame);
  if (n < 2) return [];
  const e = new Float64Array(n);
  for (let f = 0; f < n; f++) { let acc = 0; const base = f * frame * 2; for (let i = 0; i < frame; i++) { const v = pcm.readInt16LE(base + i * 2); acc += v * v; } e[f] = Math.sqrt(acc / frame); }
  const sorted = Array.from(e).sort((a, b) => a - b);
  const loud = sorted[Math.floor(n * 0.9)] || 1, floor = sorted[Math.floor(n * 0.1)] || 0;
  const thr = Math.max(floor * 2, floor + (loud - floor) * 0.08);
  const out = []; let s = -1;
  for (let f = 0; f <= n; f++) {
    const quiet = f < n && e[f] < thr;
    if (quiet && s < 0) s = f;
    if (!quiet && s >= 0) { const a = s * 0.02, b = f * 0.02; if (b - a >= minDur) out.push([a, b]); s = -1; }
  }
  return out;
}

const PUNCT = /[,.;:!?،。！？、，；]/;
function splitText(text, max) {
  if (text.length <= max) return [text];
  const hasSpaces = text.includes(' ');
  const mid = text.length / 2; let best = -1, bestScore = Infinity;
  for (let i = Math.floor(text.length * 0.25); i < Math.ceil(text.length * 0.75); i++) {
    const ch = text[i];
    let ok = false, bonus = 0;
    if (hasSpaces) { if (ch === ' ') { ok = true; if (PUNCT.test(text[i - 1] || '')) bonus = text.length * 0.3; } }
    else { ok = true; if (PUNCT.test(text[i - 1] || '')) bonus = text.length * 0.3; }
    if (!ok) continue;
    const score = Math.abs(i - mid) - bonus;
    if (score < bestScore) { bestScore = score; best = i; }
  }
  if (best < 0) best = Math.floor(mid);
  const a = text.slice(0, best).trim(), b = text.slice(best).trim();
  if (!a || !b) return [text];
  return [...splitText(a, max), ...splitText(b, max)];
}

// segs are relative to the chunk (seconds). pauses relative to chunk too.
export function refineSegments(segs, pauses, { maxChars = 64, maxDur = 6.5 } = {}) {
  const out = [];
  for (const s of segs) {
    const dur = s.end - s.start;
    const limit = /[\u3040-\u30ff\u3400-\u9fff\uac00-\ud7af]/.test(s.text) ? Math.ceil(maxChars / 2.2) : maxChars;
    let parts = splitText(s.text, limit);
    if (parts.length === 1 && dur > maxDur && s.text.length > 24) parts = splitText(s.text, Math.ceil(s.text.length / Math.ceil(dur / maxDur)));
    if (parts.length === 1) { out.push(s); continue; }
    const total = parts.reduce((a, p) => a + p.length, 0);
    let acc = 0, prev = s.start;
    parts.forEach((p, i) => {
      acc += p.length;
      let t = i === parts.length - 1 ? s.end : s.start + dur * (acc / total);
      if (i < parts.length - 1) {
        // snap to nearest pause centre within +-0.9s that stays inside the segment
        let bestP = null, bestD = 0.9;
        for (const [a, b] of pauses) { const c = (a + b) / 2; const d = Math.abs(c - t); if (d < bestD && c > prev + 0.4 && c < s.end - 0.4) { bestD = d; bestP = c; } }
        if (bestP != null) t = bestP;
      }
      out.push({ start: +prev.toFixed(2), end: +t.toFixed(2), text: p });
      prev = t;
    });
  }
  return out;
}
