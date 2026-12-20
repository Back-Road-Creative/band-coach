// Pure helpers for the S1 real-song check (tests/unit/store-real-song.test.mjs).

// A stem that belongs to the drums part (kit and hand percussion), by its file name.
const DRUM = /(^|[^a-z])(drums?|kick|bd|snare|sn|hi-?hats?|hats?|hh|toms?|floor|overheads?|oh|cymbals?|ride|crash|perc(ussion)?|shaker|tamb(ourine)?|claps?)([^a-z]|$)/i;
export const isDrumStem = (name) => DRUM.test(String(name).replace(/\.[a-z0-9]+$/i, ''));

// Signal-to-distortion ratio (dB) of an estimate against its reference, over all channels.
export function sdrDb(refs, ests) {
  let num = 0, den = 0;
  refs.forEach((ref, c) => { const est = ests[c]; for (let i = 0; i < ref.length; i++) { const d = (est[i] || 0) - ref[i]; num += ref[i] * ref[i]; den += d * d; } });
  return 10 * Math.log10(num / (den + 1e-30) + 1e-30);
}

// Level (dB) of a - b relative to b.
export function residualDb(a, b) {
  let num = 0, den = 0;
  a.forEach((x, c) => { const y = b[c]; for (let i = 0; i < y.length; i++) { const d = (x[i] || 0) - y[i]; num += d * d; den += y[i] * y[i]; } });
  return 10 * Math.log10(num / (den + 1e-30) + 1e-30);
}

// Start of the `len`-sample window with the most energy, searched every `hop` samples.
export function loudestWindow(x, len, hop) {
  let best = 0, bestE = -1;
  for (let at = 0; at + len <= x.length; at += hop) {
    let e = 0;
    for (let i = at; i < at + len; i += 4) e += x[i] * x[i];
    if (e > bestE) { bestE = e; best = at; }
  }
  return best;
}

// Mono at half the sample rate (a 31-tap low-pass before dropping every other sample).
export function halfRateMono(left, right) {
  const taps = 31, mid = 15, h = new Float64Array(taps);
  let sum = 0;
  for (let k = 0; k < taps; k++) { const m = k - mid; const s = m === 0 ? 0.5 : Math.sin(Math.PI * m * 0.5 * 0.92) / (Math.PI * m); h[k] = s * (0.54 - 0.46 * Math.cos((2 * Math.PI * k) / (taps - 1))); sum += h[k]; }
  for (let k = 0; k < taps; k++) h[k] /= sum;
  const n = left.length, out = new Float32Array(Math.floor(n / 2));
  for (let j = 0; j < out.length; j++) {
    let acc = 0;
    for (let k = 0; k < taps; k++) { const i = 2 * j + k - mid; if (i >= 0 && i < n) acc += h[k] * (left[i] + (right ? right[i] : left[i])) * 0.5; }
    out[j] = acc;
  }
  return out;
}

// The entries of a zip's central directory (zip64 sizes and offsets included).
export function parseZipDirectory(buf) {
  const out = [];
  for (let at = 0; at + 46 <= buf.length && buf.readUInt32LE(at) === 0x02014b50;) {
    const nameLen = buf.readUInt16LE(at + 28), extraLen = buf.readUInt16LE(at + 30), commentLen = buf.readUInt16LE(at + 32);
    let csize = buf.readUInt32LE(at + 20), usize = buf.readUInt32LE(at + 24), offset = buf.readUInt32LE(at + 42);
    const extraEnd = at + 46 + nameLen + extraLen;
    for (let x = at + 46 + nameLen; x + 4 <= extraEnd;) {
      const id = buf.readUInt16LE(x), len = buf.readUInt16LE(x + 2);
      if (id === 1) {
        let o = x + 4;
        if (usize === 0xffffffff) { usize = Number(buf.readBigUInt64LE(o)); o += 8; }
        if (csize === 0xffffffff) { csize = Number(buf.readBigUInt64LE(o)); o += 8; }
        if (offset === 0xffffffff) { offset = Number(buf.readBigUInt64LE(o)); }
      }
      x += 4 + len;
    }
    out.push({ name: buf.toString('utf8', at + 46, at + 46 + nameLen), method: buf.readUInt16LE(at + 10), crc: buf.readUInt32LE(at + 16), csize, usize, offset });
    at = extraEnd + commentLen;
  }
  return out;
}
