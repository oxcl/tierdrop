/** Sparks and confetti, drawn on one canvas over everything. It only runs while there's something in the air. */
type Bit = { x: number; y: number; vx: number; vy: number; life: number; age: number; size: number; color: string; kind: "spark" | "paper" | "ring"; spin: number };

let canvas: HTMLCanvasElement | undefined;
let bits: Bit[] = [];
let last = 0;
/** Where the finger last touched, so sparks can fly from there. */
const finger = { x: 0, y: 0 };
if (typeof window !== "undefined") addEventListener("pointerdown", (e) => { finger.x = e.clientX; finger.y = e.clientY; }, { capture: true, passive: true });

export const GOLD = ["#ffc53d", "#fff", "#ff9a3d"];
export const PARTY = ["#ff3d7f", "#ffc53d", "#4be08a", "#4a9bff", "#fff", "#b36bff"];

const calm = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
const any = <T,>(list: T[]) => list[Math.floor(Math.random() * list.length)];

function frame(now: number) {
  const g = canvas!.getContext("2d")!;
  const dt = Math.min(0.04, (now - last) / 1000);
  last = now;
  const z = canvas!.width / innerWidth;
  g.setTransform(z, 0, 0, z, 0, 0);
  g.clearRect(0, 0, innerWidth, innerHeight);
  bits = bits.filter((b) => (b.age += dt) < b.life && b.y < innerHeight + 30);
  for (const b of bits) {
    if (b.age < 0) continue;
    const t = b.age / b.life;
    g.globalAlpha = t < 0.6 ? 1 : (1 - t) / 0.4;
    if (b.kind === "ring") {
      g.globalAlpha = (1 - t) * 0.8;
      g.strokeStyle = b.color;
      g.lineWidth = 9 * (1 - t);
      g.beginPath(); g.arc(b.x, b.y, b.size * (1 - (1 - t) ** 3), 0, 7); g.stroke();
      continue;
    }
    // Paper floats, sparks shoot off and drop.
    const drag = Math.exp(-(b.kind === "paper" ? 1.9 : 3.2) * dt);
    b.vx *= drag;
    b.vy = b.vy * drag + (b.kind === "paper" ? 400 : 900) * dt;
    b.x += b.vx * dt;
    b.y += b.vy * dt;
    if (b.kind === "spark") {
      g.strokeStyle = b.color;
      g.lineWidth = b.size * (1 - t * 0.6);
      g.lineCap = "round";
      g.beginPath(); g.moveTo(b.x, b.y); g.lineTo(b.x - b.vx * 0.035, b.y - b.vy * 0.035); g.stroke();
    } else {
      g.save();
      g.translate(b.x + Math.sin(b.age * 5 + b.spin) * 7, b.y);
      g.rotate(b.spin + b.age * b.spin);
      g.scale(1, Math.cos(b.age * 9 + b.spin));
      g.fillStyle = b.color;
      g.fillRect(-b.size / 2, -b.size * 0.8, b.size, b.size * 1.6);
      g.restore();
    }
  }
  if (bits.length) requestAnimationFrame(frame);
  else { canvas!.remove(); canvas = undefined; }
}

function add(more: Bit[]) {
  if (calm()) return;
  // Mad tapping mustn't pile up more than a phone can draw.
  bits = [...bits, ...more].slice(-420);
  if (canvas) return;
  canvas = document.createElement("canvas");
  const z = Math.min(2, devicePixelRatio);
  canvas.width = innerWidth * z;
  canvas.height = innerHeight * z;
  canvas.style.cssText = "position:fixed;inset:0;width:100%;height:100%;z-index:90;pointer-events:none";
  document.body.appendChild(canvas);
  last = performance.now();
  requestAnimationFrame(frame);
}

/** Sparks from the finger, or from `from`. `power` 1 is a normal tap. */
export function burst(colors: string[] = GOLD, power = 1, from: { x: number; y: number } = finger) {
  const { x, y } = from;
  add([
    { x, y, vx: 0, vy: 0, life: 0.45, age: 0, size: 70 + 60 * power, color: colors[0], kind: "ring", spin: 0 },
    ...Array.from({ length: Math.round(18 * power) }, (): Bit => {
      const [a, v] = [Math.random() * 6.29, (250 + Math.random() * 650) * Math.sqrt(power)];
      return { x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 120, life: 0.45 + Math.random() * 0.4, age: 0, size: 2.5 + Math.random() * 3, color: any(colors), kind: "spark", spin: 0 };
    }),
  ]);
}

/** Two confetti cannons from the bottom corners, twice. */
export function party(colors: string[] = PARTY) {
  add([0, 0.35].flatMap((wait) => [0, 1].flatMap((side) => Array.from({ length: 55 }, (): Bit => {
    const [a, v] = [(side ? -2.15 : -1) + (Math.random() - 0.5) * 0.9, (0.6 + Math.random() * 1.9) * Math.max(700, innerHeight * 1.15)];
    return { x: side ? innerWidth : 0, y: innerHeight * 0.92, vx: Math.cos(a) * v * 0.75, vy: Math.sin(a) * v, life: 2.4 + Math.random() * 1.2, age: -wait - Math.random() * 0.1, size: 7 + Math.random() * 6, color: any(colors), kind: "paper", spin: Math.random() * 6 - 3 };
  }))));
}
/** The middle of something on screen. */
/** A point in the part of the screen the game uses, which is less when there is room for a camera. 0 is left or top, 1 is right or bottom. */
export function spot(x = 0.5, y = 0.5) {
  const game = document.querySelector(".arc"), css = game && getComputedStyle(game), px = (v?: string) => parseFloat(v ?? "") || 0;
  const left = px(css?.paddingLeft), wide = innerWidth - left - px(css?.paddingRight), high = innerHeight - px(css?.paddingBottom);
  return { x: left + wide * x, y: high * y };
}
export const middle = (el: Element) => { const r = el.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; };
/** A short jolt, as if it got hit. */
export const jolt = (el: Element | null | undefined, by = 7) => { if (el && !calm()) el.animate([0, by, -by * 0.7, by * 0.4, 0].map((x, k) => ({ translate: `${k % 2 ? x : -x}px ${x / 2}px` })), 240); };
