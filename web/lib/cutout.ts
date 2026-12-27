import { existsSync } from "node:fs";
import { join } from "node:path";
import sharp from "sharp";

const MODEL = join(process.cwd(), "models/silueta.onnx");
const SIDE = 320;
const MEAN = [0.485, 0.456, 0.406];
const STD = [0.229, 0.224, 0.225];

type Run = (x: Float32Array) => Promise<Float32Array>;
let model: Promise<Run | null> | undefined;
let line: Promise<unknown> = Promise.resolve();

async function load(): Promise<Run | null> {
  // Without the model everything still works. Photos just keep their background.
  if (!existsSync(MODEL)) { console.warn("No cutout model. Run: npm run model"); return null; }
  const ort = await import("onnxruntime-node");
  const s = await ort.InferenceSession.create(MODEL, { enableCpuMemArena: false, enableMemPattern: false, logSeverityLevel: 3 });
  return async (x) => (await s.run({ [s.inputNames[0]]: new ort.Tensor("float32", x, [1, 3, SIDE, SIDE]) }))[s.outputNames[0]].data as Float32Array;
}

export type Mask = { mask: Buffer; cover: number; sure: boolean };

/** Finds the main subject of a photo (a person, animal, thing). The mask is SIDE by SIDE, stretched over the photo. Null when there isn't one. */
export async function subject(rgb: Buffer, width: number, height: number): Promise<Mask | null> {
  const run = await (model ??= load().catch((e) => { console.error("Cutout model failed", e); return null; }));
  if (!run) return null;
  const small = await sharp(rgb, { raw: { width, height, channels: 3 } }).resize(SIDE, SIDE, { fit: "fill" }).raw().toBuffer();
  const x = new Float32Array(3 * SIDE * SIDE);
  for (let k = 0; k < SIDE * SIDE; k++) for (let c = 0; c < 3; c++) x[c * SIDE * SIDE + k] = (small[k * 3 + c] / 255 - MEAN[c]) / STD[c];
  // One at a time: it takes a second and a few hundred MB.
  const turn = line.then(() => run(x));
  line = turn.catch(() => {});
  const raw = (await turn).slice(0, SIDE * SIDE);
  keepBig(raw);
  let [inside, unsure] = [0, 0];
  const edge = [0, 0, 0, 0];
  raw.forEach((v, k) => {
    if (v > 0.5) {
      inside++;
      const [px, py] = [k % SIDE, Math.floor(k / SIDE)];
      if (!py) edge[0]++;
      if (!px) edge[1]++;
      if (px === SIDE - 1) edge[2]++;
      if (py === SIDE - 1) edge[3]++;
    }
    if (v > 0.15 && v < 0.85) unsure++;
  });
  const cover = inside / raw.length;
  if (cover < 0.03) return null;
  // Something that runs off the top or both sides would look sawn off.
  const cropped = edge[0] > SIDE * 0.35 || Math.min(edge[1], edge[2]) > SIDE * 0.35;
  const mask = Buffer.from(raw.map((v) => 255 * Math.min(1, Math.max(0, (v - 0.25) / 0.5))));
  return { mask, cover, sure: cover > 0.08 && cover < 0.85 && unsure / inside < 0.22 && !cropped };
}

/** Clears specks: only parts at least a tenth the size of the biggest one stay. */
function keepBig(m: Float32Array) {
  const part = new Int32Array(m.length);
  const sizes = [0];
  for (let s = 0; s < m.length; s++) {
    if (part[s] || m[s] <= 0.25) continue;
    const id = sizes.push(0) - 1;
    const todo = [s];
    part[s] = id;
    while (todo.length) {
      const at = todo.pop()!;
      sizes[id]++;
      const x = at % SIDE;
      for (const [n, ok] of [[at - 1, x > 0], [at + 1, x < SIDE - 1], [at - SIDE, at >= SIDE], [at + SIDE, at < SIDE * (SIDE - 1)]] as const)
        if (ok && !part[n] && m[n] > 0.25) { part[n] = id; todo.push(n); }
    }
  }
  const big = sizes.reduce((x, y) => Math.max(x, y), 0);
  for (let k = 0; k < m.length; k++) if (sizes[part[k]] < big / 10) m[k] = 0;
}
