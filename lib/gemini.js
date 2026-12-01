import { config } from '../config.js';
import { recordUsage } from './spend.js';
// GEMINI_API_BASE: only for local tests against a fake Gemini (never set in production).
const API = (process.env.GEMINI_API_BASE || 'https://generativelanguage.googleapis.com/v1beta').replace(/\/$/, '') + '/models/';
const KEY = () => process.env.GEMINI_API_KEY;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export class BusyError extends Error { constructor(m) { super(m || 'busy'); this.code = 'busy'; } }
// Hard stop on Google's side: monthly spend cap hit / usage paused, quota exhausted, billing problem.
// Not retried (every model shares the same project), the job fails fast and is refunded.
export class CapacityError extends Error { constructor(reason, status) { super('capacity'); this.code = 'capacity'; this.reason = reason; this.status = status; } }
const CAP_RE = /spend|spending|billing|paused|suspend|quota|RESOURCE_EXHAUSTED|exceeded your current|prepay|credit/i;
function capacityReason(status, txt) {
  if (status !== 429 && status !== 403 && status !== 400 && status !== 402) return null;
  const m = String(txt || '');
  if (!CAP_RE.test(m)) return null;
  const st = (m.match(/"status"\s*:\s*"([A-Z_]+)"/) || [])[1] || '';
  const hint = (m.match(/spend(?:ing)?[ _-]?cap|paused|suspend\w*|billing|quota|prepay\w*/i) || [''])[0].toLowerCase();
  return `${status}${st ? ' ' + st : ''}${hint ? ' ' + hint : ''}`;
}

async function call(model, body, timeoutMs) {
  const res = await fetch(API + model + ':generateContent', {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-goog-api-key': KEY() },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(timeoutMs),
  });
  const txt = await res.text();
  if (!res.ok) {
    const cap = capacityReason(res.status, txt); if (cap && res.status !== 429) throw new CapacityError(cap, res.status);
    const e = new Error('gemini_' + res.status + ': ' + txt.slice(0, 300).replace(/AIza[\w-]{20,}/g, '[key]')); e.status = res.status; e.capReason = cap; throw e;
  }
  const d = JSON.parse(txt);
  recordUsage(model, d.usageMetadata, body?.contents?.[0]?.parts?.some((p) => p.inlineData || p.fileData) ? 'media' : 'text'); // billed even if the answer is unusable
  const parts = d?.candidates?.[0]?.content?.parts || [];
  const out = parts.filter((p) => p.text && !p.thought).map((p) => p.text).join('');
  if (!out) { const e = new Error('gemini_empty ' + (d?.candidates?.[0]?.finishReason || '')); e.status = 500; throw e; }
  return { text: out, usage: d.usageMetadata };
}

// Try each model; on 429/5xx retry with backoff then fall through to next model.
async function generate(models, body, { timeoutMs = 180000, parse } = {}) {
  let last, sawRate = false, capReason = null;
  for (const model of models) {
    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        const r = await call(model, typeof body === 'function' ? body(model) : body, timeoutMs);
        const parsed = parse ? parse(r.text) : r.text;
        return { model, result: parsed, usage: r.usage };
      } catch (e) {
        last = e;
        if (e instanceof CapacityError) throw e;
        if (e.status === 429) { sawRate = true; if (e.capReason) capReason = e.capReason; await sleep(1500 * (attempt + 1)); continue; }
        if (e.status >= 500 || e.name === 'TimeoutError' || e instanceof SyntaxError || e.message === 'bad_shape') { await sleep(1000); continue; }
        if (e.status === 404 || e.status === 400) break; // model not available / unsupported -> next model
        throw e;
      }
    }
  }
  // 429 that survived the short retries on every model: quota / spend cap -> capacity (no long server retries).
  if (sawRate && capReason) throw new CapacityError(capReason, 429);
  if (sawRate) throw new BusyError();
  throw last;
}

const segSchema = {
  type: 'OBJECT',
  properties: {
    language: { type: 'STRING' },
    segments: { type: 'ARRAY', items: { type: 'OBJECT', properties: { start: { type: 'NUMBER' }, end: { type: 'NUMBER' }, text: { type: 'STRING' } }, required: ['start', 'end', 'text'] } },
  },
  required: ['language', 'segments'],
};

export async function transcribeChunk(wavBuf, duration, langHint) {
  const prompt = `You are a professional subtitler. Transcribe ALL speech in this ${duration.toFixed(1)}-second audio verbatim, in the language actually spoken${langHint && langHint !== 'auto' ? ` (expected: ${langHint})` : ''}. Do not translate. Do not summarize.
Return JSON {"language": ISO 639-1 code of the main spoken language, "segments": [{"start": seconds, "end": seconds, "text": string}]}.
Rules: each segment is ONE short subtitle cue: max 42 characters, usually 1-4 seconds. Split sentences at pauses or punctuation. Times are in seconds from the start of THIS audio, with 2 decimals, accurate to the speech, never beyond ${duration.toFixed(2)}. Segments must be in order and must not overlap. If there is no speech, return an empty segments array. Do not include sound descriptions unless they are spoken words.`;
  const body = (model) => ({
    contents: [{ parts: [{ inlineData: { mimeType: 'audio/wav', data: wavBuf.toString('base64') } }, { text: prompt }] }],
    generationConfig: { responseMimeType: 'application/json', responseSchema: segSchema, temperature: 0.1, ...(/gemini-3\.[6-9]-flash$/.test(model) ? { thinkingConfig: { thinkingLevel: 'low' } } : {}) },
  });
  const parse = (t) => { const j = JSON.parse(t); if (!Array.isArray(j.segments)) throw new Error('bad_shape'); return j; };
  return await generate(config.transcribeModels, body, { parse });
}

export async function translateLines(lines, target, source) {
  const out = [];
  const BATCH = 60;
  for (let i = 0; i < lines.length; i += BATCH) {
    const batch = lines.slice(i, i + BATCH);
    const prompt = `Translate these ${batch.length} subtitle lines${source ? ` from ${source}` : ''} into ${target}. Keep each line short and natural for on-screen subtitles, keep names, keep the same number of lines in the same order (never merge or split lines). Return JSON {"lines": [string x ${batch.length}]}.\n\n` + JSON.stringify(batch);
    const body = {
      contents: [{ parts: [{ text: prompt }] }],
      generationConfig: { responseMimeType: 'application/json', temperature: 0.2, responseSchema: { type: 'OBJECT', properties: { lines: { type: 'ARRAY', items: { type: 'STRING' } } }, required: ['lines'] } },
    };
    const r = await generate(config.translateModels, body, {
      timeoutMs: 120000,
      parse: (t) => { const j = JSON.parse(t); if (!Array.isArray(j.lines) || j.lines.length !== batch.length) throw new Error('bad_shape'); return j.lines; },
    });
    out.push(...r.result.map((s) => String(s)));
  }
  return out;
}

// YouTube: Gemini reads the public video by URL (nothing is downloaded on our server).
// Clipped with videoMetadata offsets; low fps/resolution since we only need the speech.
export async function transcribeYouTube(videoId, start, end, langHint) {
  const len = end - start;
  const prompt = `You are a professional subtitler. Transcribe ALL speech in this ${len.toFixed(0)}-second video clip verbatim, in the language actually spoken${langHint && langHint !== 'auto' ? ` (expected: ${langHint})` : ''}. Do not translate. Do not summarize. Ignore on-screen text that is not spoken.
Return JSON {"language": ISO 639-1 code of the main spoken language, "segments": [{"start": seconds, "end": seconds, "text": string}]}.
Rules: each segment is ONE short subtitle cue: max 42 characters, usually 1-4 seconds. Split sentences at pauses or punctuation. Times are plain decimal SECONDS measured from the START OF THIS CLIP (so between 0 and ${len.toFixed(2)}; never minutes:seconds), with 2 decimals, accurate to the speech. Segments must be in order and must not overlap. If there is no speech, return an empty segments array. Do not include sound descriptions unless they are spoken words.`;
  const body = (model) => ({
    contents: [{ parts: [{ fileData: { fileUri: `https://www.youtube.com/watch?v=${videoId}` }, videoMetadata: { startOffset: `${Math.floor(start)}s`, endOffset: `${Math.ceil(end)}s`, fps: 0.2 } }, { text: prompt }] }],
    generationConfig: { responseMimeType: 'application/json', responseSchema: segSchema, temperature: 0.1, mediaResolution: 'MEDIA_RESOLUTION_LOW', ...(/gemini-3\.[6-9]-flash$/.test(model) ? { thinkingConfig: { thinkingLevel: 'low' } } : {}) },
  });
  const parse = (t) => {
    const j = JSON.parse(t); if (!Array.isArray(j.segments)) throw new Error('bad_shape');
    // We ask for clip-relative seconds, but answers sometimes use full-video seconds or an
    // MMSS-style number (e.g. 4:05 written as 405). Pick the reading that puts most cues inside the window.
    if (j.segments.length) {
      const mmss = (x) => Math.floor(x / 100) * 60 + (x % 100);
      const reads = [(x) => x + start, (x) => x, (x) => mmss(x), (x) => mmss(x) + start];
      const st = j.segments.map((s) => Number(s.start) || 0);
      const score = (f) => st.filter((x) => { const y = f(x); return y >= start - 2 && y <= end + 2; }).length;
      const best = reads.reduce((acc, f) => (score(f) > score(acc) ? f : acc), reads[0]);
      j.segments.forEach((s) => { s.start = best(Number(s.start) || 0); s.end = best(Number(s.end) || 0); });
    }
    return j;
  };
  try { return await generate(config.transcribeModels, body, { parse }); }
  catch (e) { if (e.status === 400 || e.status === 403) e.code = 'yt_unavailable'; throw e; }
}
