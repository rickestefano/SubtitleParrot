// Minimal PCM WAV helpers (16-bit mono expected).
export function parseWav(buf) {
  if (buf.length < 44 || buf.toString('ascii', 0, 4) !== 'RIFF' || buf.toString('ascii', 8, 12) !== 'WAVE') throw new Error('not_wav');
  let off = 12, fmt = null, data = null;
  while (off + 8 <= buf.length) {
    const id = buf.toString('ascii', off, off + 4);
    let size = buf.readUInt32LE(off + 4);
    const start = off + 8;
    if (start + size > buf.length) size = buf.length - start;
    if (id === 'fmt ') fmt = { format: buf.readUInt16LE(start), channels: buf.readUInt16LE(start + 2), sampleRate: buf.readUInt32LE(start + 4), bits: buf.readUInt16LE(start + 14) };
    else if (id === 'data') { data = buf.subarray(start, start + size); break; }
    off = start + size + (size % 2);
  }
  if (!fmt || !data) throw new Error('bad_wav');
  if (fmt.format !== 1 || fmt.bits !== 16 || fmt.channels !== 1 || fmt.sampleRate < 8000 || fmt.sampleRate > 48000) throw new Error('unsupported_wav');
  const bytesPerSec = fmt.sampleRate * 2;
  return { ...fmt, data, duration: data.length / bytesPerSec, bytesPerSec };
}

export function buildWav(pcm, sampleRate) {
  const h = Buffer.alloc(44);
  h.write('RIFF', 0); h.writeUInt32LE(36 + pcm.length, 4); h.write('WAVE', 8);
  h.write('fmt ', 12); h.writeUInt32LE(16, 16); h.writeUInt16LE(1, 20); h.writeUInt16LE(1, 22);
  h.writeUInt32LE(sampleRate, 24); h.writeUInt32LE(sampleRate * 2, 28); h.writeUInt16LE(2, 32); h.writeUInt16LE(16, 34);
  h.write('data', 36); h.writeUInt32LE(pcm.length, 40);
  return Buffer.concat([h, pcm]);
}

// Split into ~chunkSeconds pieces, cutting at the quietest 100 ms window near each boundary.
export function splitWav(w, chunkSeconds) {
  const total = w.duration, chunks = [];
  if (total <= chunkSeconds * 1.25) return [{ offset: 0, duration: total, wav: buildWav(w.data, w.sampleRate) }];
  const win = Math.floor(w.sampleRate * 0.1); // samples
  const rmsAt = (s) => { let acc = 0; for (let i = 0; i < win; i++) { const p = (s + i) * 2; if (p + 1 >= w.data.length) break; const v = w.data.readInt16LE(p); acc += v * v; } return acc; };
  let startSample = 0; const totalSamples = Math.floor(w.data.length / 2);
  while (startSample < totalSamples) {
    let endSample = startSample + chunkSeconds * w.sampleRate;
    if (totalSamples - startSample <= chunkSeconds * 1.25 * w.sampleRate) endSample = totalSamples;
    else {
      const lo = endSample - 20 * w.sampleRate, hi = endSample + 15 * w.sampleRate;
      let best = endSample, bestV = Infinity;
      for (let s = lo; s < hi; s += win) { const v = rmsAt(s); if (v < bestV) { bestV = v; best = s + Math.floor(win / 2); } }
      endSample = best;
    }
    const pcm = w.data.subarray(startSample * 2, endSample * 2);
    chunks.push({ offset: startSample / w.sampleRate, duration: (endSample - startSample) / w.sampleRate, wav: buildWav(Buffer.from(pcm), w.sampleRate) });
    startSample = endSample;
  }
  return chunks;
}
