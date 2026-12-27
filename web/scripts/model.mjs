// Fetches the model that cuts subjects out of photos (43 MB, too big for the repository).
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";

const FILE = new URL("../models/silueta.onnx", import.meta.url);
const SUM = "75da6c8d2f8096ec743d071951be73b4a8bc7b3e51d9a6625d63644f90ffeedb";
const sum = (b) => createHash("sha256").update(b).digest("hex");
if (existsSync(FILE) && sum(readFileSync(FILE)) === SUM) process.exit(0);
try {
  const res = await fetch("https://github.com/danielgatis/rembg/releases/download/v0.0.0/silueta.onnx");
  const bytes = Buffer.from(await res.arrayBuffer());
  if (!res.ok || sum(bytes) !== SUM) throw new Error(`status ${res.status}, or not the file we expected`);
  mkdirSync(new URL(".", FILE), { recursive: true });
  writeFileSync(FILE, bytes);
  console.log("Cutout model ready.");
} catch (e) {
  // The site works without it: photos then keep their background.
  console.warn(`Couldn't fetch the cutout model (${e.message}). Try again with: npm run model`);
}
