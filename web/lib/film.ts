/** Short vertical videos out of a set: a list of things to draw, each for a while, and the sounds that go with them. */
import { ASKS } from "./games.ts";
import { shuffle } from "./mix.ts";
import type { Sound } from "./sound.ts";
import type { PhotoSet, Pic } from "./types.ts";

export const [W, H, FPS] = [1080, 1920, 30];
type G = CanvasRenderingContext2D;
export type Images = Map<string, HTMLImageElement>;
type Scene = { long: number; /** `t` is in seconds since it started. */ draw: (g: G, t: number) => void; cues?: [at: number, sound: Sound, rate?: number][] };
export type Film = { long: number; draw: (g: G, t: number) => void; cues: { at: number; sound: Sound; rate: number }[]; caption: string };

export type StyleId = "versus" | "save" | "smash" | "likely" | "team";
export const STYLES: { id: StyleId; name: string; min: number; ask: string }[] = [
  { id: "versus", name: "This or that", min: 4, ask: "What were your picks?" },
  { id: "save", name: "Save one", min: 4, ask: "Which ones did you save?" },
  { id: "smash", name: "Smash or pass", min: 4, ask: "How many did you smash?" },
  { id: "likely", name: "Who would…?", min: 4, ask: "What did you say?" },
  { id: "team", name: "$15 team", min: 10, ask: "What's your team?" },
];

const PINK = "#ff3d7f", GOLD = "#ffc53d", GREEN = "#4be08a";
const clamp = (x: number) => Math.max(0, Math.min(1, x));
const ease = (x: number) => 1 - (1 - clamp(x)) ** 3;
/** Shoots past its size a little and comes back. */
const pop = (x: number) => { const k = clamp(x) - 1; return 1 + 2.7 * k ** 3 + 1.7 * k ** 2; };

type Box = [x: number, y: number, w: number, h: number];
/** One photo in a box: filling it, or whole if cropping would hide what it is. */
function photo(g: G, images: Images, pic: Pic, [x, y, w, h]: Box, zoom = 1, round = 0) {
  const img = images.get(pic.src);
  g.save();
  g.beginPath(); g.roundRect(x, y, w, h, round); g.clip();
  g.fillStyle = "#000"; g.fillRect(x, y, w, h);
  if (img) {
    const [iw, ih] = [img.naturalWidth, img.naturalHeight];
    const k = (pic.wide ? Math.min(w / iw, h / ih) : Math.max(w / iw, h / ih)) * zoom;
    const [ax, ay] = (pic.at ?? "50% 50%").split(" ").map((n) => parseFloat(n) / 100);
    g.drawImage(img, x + (w - iw * k) * (pic.wide ? 0.5 : ax), y + (h - ih * k) * (pic.wide ? 0.5 : ay), iw * k, ih * k);
  }
  g.restore();
}
const font = (g: G, size: number) => { g.font = `900 ${size}px "Nunito Variable", sans-serif`; };
/** One line of text that gets smaller until it fits. */
function line(g: G, text: string, x: number, y: number, size: number, room: number, color = "#fff", align: CanvasTextAlign = "center") {
  font(g, size);
  const wide = g.measureText(text).width;
  if (wide > room) font(g, (size * room) / wide);
  g.textAlign = align; g.textBaseline = "alphabetic";
  g.shadowColor = "#000b"; g.shadowBlur = size * 0.25;
  g.fillStyle = color; g.fillText(text, x, y);
  g.shadowBlur = 0;
}
/** Big text over as few lines as fit, around the middle `y`. */
function block(g: G, text: string, y: number, size: number, room: number, color = "#fff") {
  font(g, size);
  const rows: string[] = [];
  for (const word of text.split(" ")) {
    const longer = rows.length ? `${rows.at(-1)} ${word}` : word;
    if (rows.length && g.measureText(longer).width <= room) rows[rows.length - 1] = longer; else rows.push(word);
  }
  rows.forEach((r, k) => line(g, r, W / 2, y + (k - (rows.length - 1) / 2) * size * 1.02 + size * 0.34, size, room, color));
}
function shade(g: G, [x, y, w, h]: Box, from: string, to: string) {
  const fill = g.createLinearGradient(0, y, 0, y + h);
  fill.addColorStop(0, from); fill.addColorStop(1, to);
  g.fillStyle = fill; g.fillRect(x, y, w, h);
}
function pill(g: G, text: string, y: number, size: number, color: string, ink = "#fff") {
  font(g, size);
  const w = Math.min(W - 120, g.measureText(text).width + size * 1.6);
  g.fillStyle = color;
  g.beginPath(); g.roundRect((W - w) / 2, y - size * 0.95, w, size * 1.9, size); g.fill();
  g.shadowColor = "#0000"; line(g, text, W / 2, y + size * 0.35, size, w - size, ink);
}
function scaled(g: G, x: number, y: number, by: number, draw: () => void) {
  if (by <= 0) return;
  g.save(); g.translate(x, y); g.scale(by, by); g.translate(-x, -y); draw(); g.restore();
}
/** The name, and small under it who took the photo: their licences ask for that. `inside` is where the photo goes on under it, `right` keeps clear of what's in the middle of the screen. */
function label(g: G, pic: Pic, [x, y, w, h]: Box, size: number, { inside = false, right = false, less = 0 } = {}) {
  shade(g, [x, y + h - size * 2.6, w, size * 2.6], "#0000", "#000b");
  if (inside) shade(g, [x, y + h, w, size * 1.6], "#000b", "#0000");
  const from = pic as Pic & { by?: string; licence?: string };
  const [at, room, side] = [right ? x + w - size * 0.45 : x + size * 0.45, w - size * 0.9 - less, right ? "right" : "left"] as const;
  if (pic.name) line(g, pic.name, at, y + h - size * (from.by ? 0.72 : 0.45), size, room, "#fff", side);
  if (from.by) { g.globalAlpha = 0.8; line(g, `Photo: ${from.by}, ${from.licence}`, at, y + h - size * 0.24, Math.max(18, size * 0.26), room, "#fff", side); g.globalAlpha = 1; }
}

/** What you'd see on a finished phone stays clear: apps put their own buttons over the bottom and the right. */
const [TOP, BOTTOM] = [150, 1560];
const TALL: Box[] = [[0, 0, W / 2 - 4, H / 2 - 4], [W / 2 + 4, 0, W / 2 - 4, H / 2 - 4], [0, H / 2 + 4, W / 2 - 4, H / 2 - 4], [W / 2 + 4, H / 2 + 4, W / 2 - 4, H / 2 - 4]];
/** Wide photos move together, or most of the screen would be black. */
const WIDE: Box[] = [[0, 320, W / 2 - 4, 480], [W / 2 + 4, 320, W / 2 - 4, 480], [0, 1130, W / 2 - 4, 430], [W / 2 + 4, 1130, W / 2 - 4, 430]];

/** Shuffles a set into a new video. `host` is the address at the end. */
export function film(set: PhotoSet, style: StyleId, images: Images, host: string): Film {
  const { name, ask } = STYLES.find((s) => s.id === style)!;
  const order = shuffle(set.pics);
  /** `n` rounds of `size`, without anybody twice as long as there are enough. */
  const rounds = (size: number, n: number) => Array.from({ length: n }, (_, k) => {
    if ((k + 1) * size <= order.length) return order.slice(k * size, (k + 1) * size);
    return shuffle(set.pics).slice(0, size);
  }).slice(0, Math.max(1, set.pics.length < size * 2 ? 2 : n));

  const grid = set.pics.some((p) => p.wide) ? WIDE : TALL;
  /** One of four, `end` being where the names of the upper two are. */
  const quarter = (g: G, p: Pic, n: number, t: number, end: number, less = 0) => {
    const [x, y, w, h] = grid[n];
    photo(g, images, p, grid[n], 1 + t * 0.02);
    label(g, p, [x, y, w, Math.min(h, (n < 2 ? end : BOTTOM) - y)], 54, { inside: grid === TALL && (n > 1 || end < H / 2 - 4), right: n % 2 === 1, less: n < 2 ? less : 0 });
  };
  const strips = (g: G, t: number, dim: number) => {
    const n = set.pics[0].wide ? 3 : Math.min(3, order.length);
    for (let k = 0; k < n; k++) photo(g, images, order[k], set.pics[0].wide ? [0, (H / 3) * k, W, H / 3 - 6] : [(W / n) * k + 3, 0, W / n - 6, H], 1.06 + t * 0.03);
    g.fillStyle = `rgba(0,0,0,${dim})`; g.fillRect(0, 0, W, H);
  };
  const open: Scene = {
    long: 1.5, cues: [[0, "hot"], [1.3, "swoosh"]],
    draw: (g, t) => {
      strips(g, t, 0.15);
      shade(g, [0, 380, W, 420], "#0000", "#000b"); g.fillStyle = "#000b"; g.fillRect(0, 800, W, 260); shade(g, [0, 1060, W, 420], "#000b", "#0000");
      // Readable from the first frame, because that's the cover.
      scaled(g, W / 2, 930, 0.92 + 0.08 * pop(t / 0.3), () => block(g, name, 860, 170, W - 120));
      pill(g, set.title, 1130, 62, PINK);
    },
  };
  const close: Scene = {
    long: 2.8, cues: [[0, "win"]],
    draw: (g, t) => {
      strips(g, t, 0.72);
      scaled(g, W / 2, 800, pop(t / 0.35), () => block(g, ask, 760, 150, W - 140));
      if (t > 0.35) scaled(g, W / 2, 1080, pop((t - 0.35) / 0.3), () => pill(g, "Tell me in the comments", 1060, 58, "#ffffff2e"));
      if (t > 0.7) scaled(g, W / 2, 1240, pop((t - 0.7) / 0.3), () => pill(g, host, 1240, 66, PINK));
    },
  };
  const top = (g: G, text: string, k: number, of: number) => {
    shade(g, [0, 0, W, 330], "#000c", "#0000");
    line(g, text, W / 2, TOP + 60, 66, W - 160);
    for (let n = 0; n < of; n++) { g.fillStyle = n < k ? "#fff" : n === k ? GOLD : "#fff5"; g.beginPath(); g.roundRect(W / 2 + (n - of / 2) * 56 + 5, TOP + 92, 46, 9, 5); g.fill(); }
  };
  /** A ring that runs out, with something in the middle. */
  const clock = (g: G, y: number, r: number, left: number, text: string, color: string) => {
    g.fillStyle = "#0b0b10"; g.beginPath(); g.arc(W / 2, y, r, 0, 7); g.fill();
    g.strokeStyle = color; g.lineWidth = r * 0.16; g.lineCap = "round";
    if (left > 0) { g.beginPath(); g.arc(W / 2, y, r * 0.87, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * clamp(left)); g.stroke(); }
    line(g, text, W / 2, y + r * 0.3, r * 0.85, r * 1.3);
  };

  const middle: Record<StyleId, () => Scene[]> = {
    versus: () => rounds(2, 6).map(([a, b], k, all) => ({
      long: 2.7, cues: [[0, "swoosh"], [0.3, "drop"], [1.1, "tick"], [1.5, "tick"], [1.9, "tick", 1.15], [2.3, "tick", 1.3]],
      draw: (g, t) => {
        const x = (1 - ease(t / 0.32)) * W;
        const [up, down]: Box[] = [[-x, 0, W, H / 2 - 5], [x, H / 2 + 5, W, H / 2 - 5]];
        photo(g, images, a, up, 1 + t * 0.025); photo(g, images, b, down, 1 + t * 0.025);
        label(g, a, [up[0], up[1], up[2], 850], 84, { inside: !a.wide }); label(g, b, [down[0], down[1], down[2], BOTTOM - H / 2], 84, { inside: !b.wide });
        top(g, set.title, k, all.length);
        scaled(g, W / 2, H / 2, pop((t - 0.28) / 0.25), () => clock(g, H / 2, 104, 1 - (t - 0.5) / 2.1, "VS", PINK));
      },
    })),
    save: () => rounds(4, 4).map((four, k, all) => ({
      long: 3.9, cues: [[0, "drop"], [0.12, "drop", 1.1], [0.24, "drop", 1.2], [0.36, "drop", 1.3], [0.7, "tick"], [1.7, "tick", 1.15], [2.7, "tick", 1.3], [3.55, "hot"]],
      draw: (g, t) => {
        four.forEach((p, n) => scaled(g, grid[n][0] + W / 4, grid[n][1] + grid[n][3] / 2, pop((t - n * 0.12) / 0.28), () => quarter(g, p, n, t, H / 2 - 4, grid === TALL ? 130 : 0)));
        top(g, "You can only save one", k, all.length);
        const left = 3 - (t - 0.7);
        if (t > 0.7 && left > 0) { const beat = 1 - (left % 1); clock(g, H / 2, 150 - 20 * ease(beat * 2), left / 3, `${Math.ceil(left)}`, left < 1 ? "#ff5a5f" : GOLD); }
        if (left <= 0) { g.fillStyle = `rgba(255,255,255,${0.8 * (1 - clamp(-left / 0.2))})`; g.fillRect(0, 0, W, H); }
      },
    })),
    likely: () => {
      const asks = shuffle(ASKS.map(([q]) => q));
      return rounds(4, 5).map((four, k, all) => ({
        long: 3.4, cues: [[0, "swoosh"], [0.25, "pick"], [1.4, "tick"], [2, "tick"], [2.6, "tick", 1.2]],
        draw: (g, t) => {
          const y = (1 - ease(t / 0.3)) * 160;
          four.forEach((p, n) => quarter(g, p, n, t, 800));
          top(g, set.title, k, all.length);
          g.fillStyle = PINK; g.beginPath(); g.roundRect(50, H / 2 - 125 + y, W - 100, 250, 44); g.fill();
          block(g, `Who would ${asks[k % asks.length]}?`, H / 2 + y, 80, W - 180);
          g.fillStyle = "#fff"; g.fillRect(95, H / 2 + 108 + y, (W - 190) * clamp(1 - (t - 0.4) / 2.9), 8);
        },
      }));
    },
    smash: () => order.slice(0, 8).map((p, k, all) => ({
      long: 1.9, cues: [[0, "swoosh"], [0.9, "tick"], [1.4, "tick", 1.2]],
      draw: (g, t) => {
        const y = (1 - ease(t / 0.25)) * 300;
        g.fillStyle = "#0b0b10"; g.fillRect(0, 0, W, H);
        photo(g, images, p, [0, y, W, H], 1.02 + t * 0.03);
        shade(g, [0, 1050, W, H - 1050], "#0000", "#000");
        label(g, p, [0, 0, W, 1310], 104, { inside: true });
        top(g, set.title, k, all.length);
        for (const [text, x, color] of [["Pass", 60, "#ff5a5f"], ["Smash", W / 2 + 12, GREEN]] as const) {
          g.fillStyle = color; g.beginPath(); g.roundRect(x, 1360, W / 2 - 72, 150, 40); g.fill();
          line(g, text, x + W / 4 - 36, 1462, 78, 400);
        }
        g.fillStyle = "#fff4"; g.fillRect(60, 1540, W - 120, 12); g.fillStyle = "#fff"; g.fillRect(60, 1540, (W - 120) * clamp(1 - t / 1.8), 12);
      },
    })),
    team: () => {
      const wide = order.length >= 15 ? 3 : 2;
      const [x0, gap, high] = [150, 12, 236];
      const w = (W - x0 - 40 - gap * (wide - 1)) / wide;
      return [{
        long: 11.5, cues: [...[0, 1, 2, 3, 4].map((k): [number, Sound, number] => [k * 0.9, "drop", 1.3 - k * 0.08]), ...[6.5, 7.5, 8.5, 9.5, 10.5].map((at, k): [number, Sound, number] => [at, "tick", 1 + k * 0.08])],
        draw: (g, t) => {
          g.fillStyle = "#0d0d13"; g.fillRect(0, 0, W, H);
          line(g, "Build your team", W / 2, 175, 84, W - 120); line(g, "You have $15", W / 2, 262, 62, W - 160, GREEN);
          for (let r = 0; r < 5; r++) {
            const y = 305 + r * (high + gap);
            scaled(g, W / 2, y + high / 2, pop((t - r * 0.9) / 0.3), () => {
              line(g, `$${5 - r}`, x0 / 2 + 6, y + high / 2 + 30, 84, x0 - 20, GREEN);
              for (let c = 0; c < wide; c++) { const box: Box = [x0 + c * (w + gap), y, w, high]; photo(g, images, order[r * wide + c], box, 1, 24); g.save(); g.beginPath(); g.roundRect(...box, 24); g.clip(); label(g, order[r * wide + c], box, 36); g.restore(); }
            });
          }
          if (t > 5.5) { g.fillStyle = "#fff3"; g.fillRect(40, 1555, W - 80, 14); g.fillStyle = GOLD; g.fillRect(40, 1555, (W - 80) * clamp(1 - (t - 5.5) / 5.8), 14); }
        },
      }];
    },
  };

  const scenes: Scene[] = [open, ...middle[style](), close];
  let long = 0;
  const starts = scenes.map((s) => (long += s.long) - s.long);
  return {
    long,
    cues: scenes.flatMap((s, k) => (s.cues ?? []).map(([at, sound, rate = 1]) => ({ at: starts[k] + at, sound, rate }))),
    draw: (g, t) => {
      const k = Math.max(0, starts.findLastIndex((s) => t >= s));
      g.globalAlpha = 1; g.fillStyle = "#0b0b10"; g.fillRect(0, 0, W, H);
      scenes[k].draw(g, t - starts[k]);
    },
    caption: `${name}: ${set.title}. ${ask} Play it yourself: ${host}`,
  };
}
