// WAV reading and 16-bit writing for the smoke check's real-song run (main.js,
// BC_SMOKE_SONG) and the S1 scripts (scripts/s1-*.mjs). Pure, no Electron
// (tests/unit/store-real-song.test.mjs). Reads PCM 16/24/32-bit and 32-bit
// float, mono or more channels (the first two are used; mono fills both sides).
'use strict';

function readWav(buf) {
  if (buf.length < 12 || buf.toString('latin1', 0, 4) !== 'RIFF' || buf.toString('latin1', 8, 12) !== 'WAVE') throw new Error('not a RIFF WAVE file');
  let fmt = null, data = null;
  for (let at = 12; at + 8 <= buf.length;) {
    const id = buf.toString('latin1', at, at + 4), size = buf.readUInt32LE(at + 4);
    if (id === 'fmt ') fmt = { at: at + 8, size };
    if (id === 'data') { data = { at: at + 8, size: Math.min(size, buf.length - at - 8) }; break; }
    at += 8 + size + (size & 1);
  }
  if (!fmt || !data) throw new Error('WAV has no fmt or data chunk');
  let format = buf.readUInt16LE(fmt.at);
  const channels = buf.readUInt16LE(fmt.at + 2), sampleRate = buf.readUInt32LE(fmt.at + 4), bits = buf.readUInt16LE(fmt.at + 14);
  if (format === 0xfffe && fmt.size >= 26) format = buf.readUInt16LE(fmt.at + 24);
  const bytes = bits / 8;
  let get;
  if (format === 1 && bits === 16) get = (o) => buf.readInt16LE(o) / 32768;
  else if (format === 1 && bits === 24) get = (o) => buf.readIntLE(o, 3) / 8388608;
  else if (format === 1 && bits === 32) get = (o) => buf.readInt32LE(o) / 2147483648;
  else if (format === 3 && bits === 32) get = (o) => buf.readFloatLE(o);
  else throw new Error('unsupported WAV: format ' + format + ', ' + bits + '-bit');
  if (channels < 1) throw new Error('WAV has no channels');
  const n = Math.floor(data.size / (bytes * channels));
  const left = new Float32Array(n), right = new Float32Array(n);
  const step = bytes * channels, second = channels > 1 ? bytes : 0;
  for (let i = 0, o = data.at; i < n; i++, o += step) { left[i] = get(o); right[i] = get(o + second); }
  return { sampleRate, channels, left, right };
}

// 16-bit PCM; stereo when `right` is given, mono otherwise.
function writeWav16({ left, right, sampleRate }) {
  const ch = right ? 2 : 1, n = left.length;
  const b = Buffer.alloc(44 + n * ch * 2);
  b.write('RIFF', 0); b.writeUInt32LE(36 + n * ch * 2, 4); b.write('WAVEfmt ', 8); b.writeUInt32LE(16, 16);
  b.writeUInt16LE(1, 20); b.writeUInt16LE(ch, 22); b.writeUInt32LE(sampleRate, 24); b.writeUInt32LE(sampleRate * ch * 2, 28);
  b.writeUInt16LE(ch * 2, 32); b.writeUInt16LE(16, 34); b.write('data', 36); b.writeUInt32LE(n * ch * 2, 40);
  const put = (x, o) => b.writeInt16LE(Math.max(-32768, Math.min(32767, Math.round(x * 32767))), o);
  for (let i = 0, o = 44; i < n; i++) { put(left[i], o); o += 2; if (right) { put(right[i], o); o += 2; } }
  return b;
}

module.exports = { readWav, writeWav16 };
