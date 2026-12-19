// Writes a tiny ONNX model with the Spleeter separator's I/O contract
// ("x" -> "y", float32, [2, splits, 512, 1024]) so the worker can be run end to
// end on the real onnxruntime-node without the 20 MB models. The graph is
// y = |x * w| with one random gain per bin (w: [1, 1, 1, 1024]), a few KB.
// Hand-encoded protobuf (onnx.proto3 field numbers), no dependency.

function varint(n) {
  const out = [];
  let v = BigInt(n);
  do {
    let b = Number(v & 0x7fn);
    v >>= 7n;
    if (v) b |= 0x80;
    out.push(b);
  } while (v);
  return out;
}
const key = (field, wire) => varint((field << 3) | wire);
const vint = (field, n) => [...key(field, 0), ...varint(n)];
function bytes(field, data) {
  const b = typeof data === 'string' ? [...Buffer.from(data, 'utf8')] : [...data];
  return [...key(field, 2), ...varint(b.length), ...b];
}

function valueInfo(name) {
  // TensorShapeProto dims: 2, "splits", 512, 1024
  const dims = [bytes(1, vint(1, 2)), bytes(1, bytes(2, 'splits')), bytes(1, vint(1, 512)), bytes(1, vint(1, 1024))].flat();
  const shape = bytes(2, dims);
  const tensorType = bytes(1, [...vint(1, 1), ...shape]); // elem_type FLOAT
  return [...bytes(1, name), ...bytes(2, tensorType)];
}

function node(op, inputs, outputs, name) {
  return [...inputs.flatMap((i) => bytes(1, i)), ...outputs.flatMap((o) => bytes(2, o)), ...bytes(3, name), ...bytes(4, op)];
}

export function tinySeparatorModel(seed) {
  let s = seed >>> 0;
  const w = new Float32Array(1024);
  for (let i = 0; i < w.length; i++) {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    w[i] = 0.25 + 2 * (s / 4294967296);
  }
  const tensor = [
    ...[1, 1, 1, 1024].flatMap((d) => vint(1, d)),
    ...vint(2, 1), // FLOAT
    ...bytes(8, 'w'),
    ...bytes(9, new Uint8Array(w.buffer)),
  ];
  const graph = [
    ...bytes(1, node('Mul', ['x', 'w'], ['xw'], 'mul')),
    ...bytes(1, node('Abs', ['xw'], ['y'], 'abs')),
    ...bytes(2, 'tiny-separator'),
    ...bytes(5, tensor),
    ...bytes(11, valueInfo('x')),
    ...bytes(12, valueInfo('y')),
  ];
  const model = [
    ...vint(1, 7), // ir_version
    ...bytes(2, 'band-coach-test'),
    ...bytes(7, graph),
    ...bytes(8, [...bytes(1, ''), ...vint(2, 13)]), // opset_import: default domain, 13
  ];
  return { bytes: Uint8Array.from(model), gains: w };
}
