/** Where a drop shadow falls, in ink blue. */
const SHADE = [20, 23, 44];
const FAR = 1e9;

/**
 * Gives art on a transparent square (RGBA) its white border and drop shadow, like a die-cut sticker.
 * [solid] also fills holes in the shape. The build uses this for emoji and logos, the browser for uploads, and the app has the same thing in Kotlin.
 */
export function dieCut(art: ArrayLike<number>, size: number, border: number, drop: number, solid = false): Uint8ClampedArray<ArrayBuffer> {
  const plate = grow(art, size, border);
  if (solid) fillHoles(plate, size);
  const out = new Uint8ClampedArray(size * size * 4);
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const at = y * size + x;
      const shade = y >= drop ? plate[at - drop * size] * 0.24 : 0;
      const white = plate[at];
      const ink = art[at * 4 + 3] / 255;
      // Shadow, then the white plate, then the art.
      const base = white + shade * (1 - white);
      const alpha = ink + base * (1 - ink);
      if (!alpha) continue;
      for (let c = 0; c < 3; c++) {
        const under = base ? (255 * white + SHADE[c] * shade * (1 - white)) / base : 0;
        out[at * 4 + c] = (art[at * 4 + c] * ink + under * base * (1 - ink)) / alpha;
      }
      out[at * 4 + 3] = alpha * 255;
    }
  return out;
}

/** Coverage (0..1) of the art's shape grown by [border] pixels, from the exact distance to the nearest solid pixel. */
function grow(art: ArrayLike<number>, size: number, border: number): Float32Array {
  const d = new Float64Array(size * size);
  for (let k = 0; k < d.length; k++) d[k] = art[k * 4 + 3] > 110 ? 0 : FAR;
  for (let x = 0; x < size; x++) spread(d, x, size, size);
  for (let y = 0; y < size; y++) spread(d, y * size, 1, size);
  return Float32Array.from(d, (v) => Math.min(1, Math.max(0, border + 0.5 - Math.sqrt(v))));
}

/** Squared distances along one row or column (Felzenszwalb and Huttenlocher). */
function spread(d: Float64Array, from: number, step: number, n: number) {
  const f = new Float64Array(n);
  for (let k = 0; k < n; k++) f[k] = d[from + k * step];
  const at = new Int32Array(n);
  const edge = new Float64Array(n + 1);
  let k = 0;
  edge[0] = -Infinity;
  edge[1] = Infinity;
  const meet = (p: number, q: number) => (f[q] + q * q - f[p] - p * p) / (2 * q - 2 * p);
  for (let q = 1; q < n; q++) {
    let s = meet(at[k], q);
    while (s <= edge[k]) s = meet(at[--k], q);
    at[++k] = q;
    edge[k] = s;
    edge[k + 1] = Infinity;
  }
  for (let q = 0, j = 0; q < n; q++) {
    while (edge[j + 1] < q) j++;
    d[from + q * step] = (q - at[j]) ** 2 + f[at[j]];
  }
}

function fillHoles(plate: Float32Array, size: number) {
  const outside = new Uint8Array(size * size);
  const todo = [0];
  outside[0] = 1;
  while (todo.length) {
    const at = todo.pop()!;
    const x = at % size;
    for (const [next, ok] of [[at - 1, x > 0], [at + 1, x < size - 1], [at - size, at >= size], [at + size, at < size * (size - 1)]] as const)
      if (ok && !outside[next] && plate[next] < 1) { outside[next] = 1; todo.push(next); }
  }
  for (let k = 0; k < plate.length; k++) if (!outside[k]) plate[k] = 1;
}
