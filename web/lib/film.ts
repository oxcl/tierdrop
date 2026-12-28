/** Things to post, made out of a set: one picture that stays, or rounds against the clock. No sound, because that gets picked in the app it is posted in. */
import { ASKS } from "./games.ts";
import { shuffle } from "./mix.ts";
import { HOME } from "./site.ts";
import type { PhotoSet, Pic } from "./types.ts";

export const [W, H, FPS] = [1080, 1920, 30];
type G = CanvasRenderingContext2D;
export type Images = Map<string, HTMLImageElement>;
type Scene = { long: number; /** `t` is in seconds since it started. */ draw: (g: G, t: number) => void };
export type Film = { long: number; draw: (g: G, t: number) => void; caption: string };

export type StyleId = "save" | "team" | "go" | "versus" | "smash" | "likely";
/** `says` is what stands on the picture, `ask` is the end of a video that has one. */
export const STYLES: { id: StyleId; name: string; min: number; says: string; ask: string }[] = [
  { id: "save", name: "Save one", min: 4, says: "You can only save one", ask: "Which ones did you save?" },
  { id: "team", name: "$15 team", min: 10, says: "Build your team", ask: "What's your team?" },
  { id: "go", name: "One has to go", min: 6, says: "One has to go", ask: "Who had to go?" },
  { id: "versus", name: "This or that", min: 8, says: "One from each row", ask: "What were your picks?" },
  { id: "smash", name: "Smash or pass", min: 6, says: "Smash or pass?", ask: "How many did you smash?" },
  { id: "likely", name: "Who would…?", min: 4, says: "", ask: "What did you say?" },
];
/** Without `moves` it's one picture. `frame` puts something before and after it. */
export type Options = { moves: boolean; frame: boolean; /** Keeps the bottom empty for whoever reacts to it. */ room: boolean };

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
    const whole = pic.wide || pic.safe;
    const k = (whole ? Math.min(w / iw, h / ih) : Math.max(w / iw, h / ih)) * zoom;
    const [ax, ay] = (pic.at ?? "50% 50%").split(" ").map((n) => parseFloat(n) / 100);
    g.drawImage(img, x + (w - iw * k) * (whole ? 0.5 : ax), y + (h - ih * k) * (whole ? 0.5 : ay), iw * k, ih * k);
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
/** The name. `inside` is where the photo goes on under it, `right` keeps clear of what's in the middle of the screen. */
function label(g: G, pic: Pic, [x, y, w, h]: Box, size: number, { inside = false, right = false, less = 0 } = {}) {
  if (!pic.name) return;
  shade(g, [x, y + h - size * 2.4, w, size * 2.4], "#0000", "#000b");
  if (inside) shade(g, [x, y + h, w, size * 1.4], "#000b", "#0000");
  line(g, pic.name, right ? x + w - size * 0.45 : x + size * 0.45, y + h - size * 0.45, size, w - size * 0.9 - less, "#fff", right ? "right" : "left");
}
/** White with a black edge, like the text people put on their own posts. */
function shout(g: G, text: string, y: number, size: number, room: number) {
  font(g, size);
  const rows: string[] = [];
  for (const word of text.split(" ")) {
    const longer = rows.length ? `${rows.at(-1)} ${word}` : word;
    if (rows.length && g.measureText(longer).width <= room) rows[rows.length - 1] = longer; else rows.push(word);
  }
  g.textAlign = "center"; g.lineJoin = "round"; g.lineWidth = size * 0.2; g.strokeStyle = "#000";
  const at = (k: number) => y + (k - (rows.length - 1) / 2) * size * 1.08 + size * 0.34;
  rows.forEach((r, k) => g.strokeText(r, W / 2, at(k), room));
  g.fillStyle = "#fff"; rows.forEach((r, k) => g.fillText(r, W / 2, at(k), room));
}

/** The drop with its face, and the name next to it. It's on every picture. */
const drop = typeof Path2D === "undefined" ? null : [new Path2D("M60 14C74 40 104 60 104 90a44 40 0 0 1-88 0C16 60 46 40 60 14Z"), new Path2D("M60 10C74 36 104 55 104 84a44 40 0 0 1-88 0C16 55 46 36 60 10Z"), new Path2D("M49 99a11 10 0 0 0 22 0Z")];
function logo(g: G, y: number, size: number) {
  font(g, size);
  const wide = g.measureText("ZuzuPick").width, icon = size * 0.95;
  const x = (W - wide - icon - size * 0.22) / 2;
  g.save();
  g.translate(x, y - size * 0.62); g.scale(icon / 100, icon / 100); g.translate(-10, -4);
  g.fillStyle = "#1b66cc"; g.fill(drop![0]); g.fillStyle = "#4a9bff"; g.fill(drop![1]);
  const dot = (cx: number, cy: number, rx: number, ry: number, color: string) => { g.fillStyle = color; g.beginPath(); g.ellipse(cx, cy, rx, ry, 0, 0, 7); g.fill(); };
  for (const cx of [45, 75]) dot(cx, 82, 10, 11, "#fff");
  for (const cx of [47, 73]) dot(cx, 83, 5.5, 5.5, "#20253a");
  g.fillStyle = "#20253a"; g.fill(drop![2]);
  g.restore();
  line(g, "ZuzuPick", x + icon + size * 0.22, y + size * 0.36, size, wide + 9, "#fff", "left");
}

/** Shuffles a set into a new video. */
export function film(set: PhotoSet, style: StyleId, images: Images, { moves, frame, room }: Options): Film {
  /** How much of the height is used. What an app puts over the bottom and the right of a video stays clear of names and questions. */
  const tall = room ? 1240 : H, mid = tall / 2, TOP = 200, BOTTOM = room ? tall - 20 : 1560;
  /** Where the address goes when the bottom is free: right under the picture. */
  const UNDER = tall + 46;
  const half = W / 2 - 4, right = W / 2 + 4;
  const TALL: Box[] = [[0, 0, half, mid - 4], [right, 0, half, mid - 4], [0, mid + 4, half, mid - 4], [right, mid + 4, half, mid - 4]];
  // Wide photos move together, or most of the screen would be black.
  const each = (BOTTOM - 320 - 330) / 2;
  const WIDE: Box[] = [[0, 320, half, each], [right, 320, half, each], [0, BOTTOM - each, half, each], [right, BOTTOM - each, half, each]];
  /** Between the rows of four. */
  const gapAt = set.pics.some((p) => p.wide) ? (320 + each + BOTTOM - each) / 2 : mid;
  const { name, ask, says } = STYLES.find((s) => s.id === style)!;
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
    label(g, p, [x, y, w, Math.min(h, (n < 2 ? end : BOTTOM) - y)], 54, { inside: grid === TALL && (n > 1 || end < mid - 4), right: n % 2 === 1, less: n < 2 ? less : 0 });
  };
  const strips = (g: G, t: number, dim: number) => {
    const n = set.pics[0].wide ? 3 : Math.min(3, order.length);
    for (let k = 0; k < n; k++) photo(g, images, order[k], set.pics[0].wide ? [0, (tall / 3) * k, W, tall / 3 - 6] : [(W / n) * k + 3, 0, W / n - 6, tall], 1.06 + t * 0.03);
    g.fillStyle = `rgba(0,0,0,${dim})`; g.fillRect(0, 0, W, tall);
  };
  const open: Scene = {
    long: 1.5,
    draw: (g, t) => {
      strips(g, t, 0.15);
      shade(g, [0, mid - 480, W, 380], "#0000", "#000b"); g.fillStyle = "#000b"; g.fillRect(0, mid - 100, W, 230); shade(g, [0, mid + 130, W, 380], "#000b", "#0000");
      // Readable from the first frame, because that's the cover.
      scaled(g, W / 2, mid - 30, 0.92 + 0.08 * pop(t / 0.3), () => block(g, name, mid - 100, 170, W - 120));
      pill(g, set.title, mid + 170, 62, PINK);
    },
  };
  const close: Scene = {
    long: 2.8,
    draw: (g, t) => {
      strips(g, t, 0.72);
      scaled(g, W / 2, mid - 160, pop(t / 0.35), () => block(g, ask, mid - 170, 130, W - 140));
      if (t > 0.35) scaled(g, W / 2, mid + 100, pop((t - 0.35) / 0.3), () => pill(g, "Tell me in the comments", mid + 100, 58, "#ffffff2e"));
      if (t > 0.7) scaled(g, W / 2, mid + 280, pop((t - 0.7) / 0.3), () => pill(g, HOME, mid + 280, 66, PINK));
    },
  };
  const top = (g: G, text: string, k: number, of: number) => {
    shade(g, [0, 0, W, 360], "#000c", "#0000");
    line(g, text, W / 2, TOP + 60, 66, W - 160);
    for (let n = 0; n < of; n++) { g.fillStyle = n < k ? "#fff" : n === k ? GOLD : "#fff5"; g.beginPath(); g.roundRect(W / 2 + (n - of / 2) * 56 + 5, TOP + 92, 46, 9, 5); g.fill(); }
  };
  /** The address, small enough not to be in the way. */
  const mark = (g: G, y: number) => { if (room && y !== UNDER) return; g.globalAlpha = 0.8; line(g, HOME, W / 2, y, 34, W - 200); g.globalAlpha = 1; };
  /** A question over a few rows of photos. */
  const sheet = (pics: Pic[], text: string, across: number, between?: string) => (g: G) => {
    const down = Math.ceil(pics.length / across);
    const [top, gap] = [room ? 330 : 370, 8];
    const [w, h] = [(W - gap * (across - 1)) / across, Math.min(480, ((room ? tall : 1660) - top) / down - gap)];
    g.fillStyle = "#000"; g.fillRect(0, 0, W, H);
    shout(g, text, room ? 250 : 280, room ? 84 : 92, W - 90);
    pics.forEach((p, k) => {
      const box: Box = [(k % across) * (w + gap), top + Math.floor(k / across) * (h + gap), w, h];
      photo(g, images, p, box); label(g, p, box, across > 2 ? 36 : 46, { right: !!between && k % 2 === 1 });
    });
    if (between) for (let k = 0; k < down; k++) shout(g, between, top + k * (h + gap) + h / 2, 76, 200);
    mark(g, top + down * (h + gap) + 44);
  };
  const wide = set.pics.some((p) => p.wide);
  const question = shuffle(ASKS.map(([q]) => q))[0];
  const four = (text: string) => (g: G) => {
    g.fillStyle = "#000"; g.fillRect(0, 0, W, H);
    order.slice(0, 4).forEach((p, n) => { photo(g, images, p, grid[n]); label(g, p, grid === TALL ? [grid[n][0], grid[n][1], grid[n][2], (n < 2 ? mid - (room ? 170 : 230) : BOTTOM) - grid[n][1]] : grid[n], 54, { inside: grid === TALL, right: n % 2 === 1 }); });
    // A little higher where it would cover the hair of the lower two.
    shout(g, text, gapAt - (grid === TALL ? 50 : 0), text.length > 24 ? 92 : 116, W - 110);
    mark(g, BOTTOM + 60);
  };
  const still: Record<StyleId, () => (g: G) => void> = {
    save: () => four(says),
    likely: () => four(`Who would ${question}?`),
    go: () => sheet(order.slice(0, 6), says, 2),
    versus: () => sheet(order.slice(0, 8), says, 2, "or"),
    smash: () => (wide || order.length < 9 ? sheet(order.slice(0, 6), says, 2) : sheet(order.slice(0, 9), says, 3)),
    team: () => (g) => { middle.team()[0].draw(g, 5.4); mark(g, BOTTOM + 52); },
  };
  /** A ring that runs out, with something in the middle. */
  const clock = (g: G, y: number, r: number, left: number, text: string, color: string) => {
    g.fillStyle = "#0b0b10"; g.beginPath(); g.arc(W / 2, y, r, 0, 7); g.fill();
    g.strokeStyle = color; g.lineWidth = r * 0.16; g.lineCap = "round";
    if (left > 0) { g.beginPath(); g.arc(W / 2, y, r * 0.87, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * clamp(left)); g.stroke(); }
    line(g, text, W / 2, y + r * 0.3, r * 0.85, r * 1.3);
  };

  const middle: Record<StyleId, () => Scene[]> = {
    go: () => rounds(6, 4).map((six) => ({ long: 3.5, draw: sheet(six, says, 2) })),
    versus: () => rounds(2, 6).map(([a, b], k, all) => ({
      long: 2.7,
      draw: (g, t) => {
        const x = (1 - ease(t / 0.32)) * W;
        const [up, down]: Box[] = [[-x, 0, W, mid - 5], [x, mid + 5, W, mid - 5]];
        photo(g, images, a, up, 1 + t * 0.025); photo(g, images, b, down, 1 + t * 0.025);
        label(g, a, [up[0], up[1], up[2], mid - 110], 84, { inside: !a.wide }); label(g, b, [down[0], down[1], down[2], BOTTOM - mid], 84, { inside: !b.wide });
        top(g, set.title, k, all.length);
        scaled(g, W / 2, mid, pop((t - 0.28) / 0.25), () => clock(g, mid, 104, 1 - (t - 0.5) / 2.1, "VS", PINK));
      },
    })),
    save: () => rounds(4, 4).map((four, k, all) => ({
      long: 3.9,
      draw: (g, t) => {
        four.forEach((p, n) => scaled(g, grid[n][0] + W / 4, grid[n][1] + grid[n][3] / 2, pop((t - n * 0.12) / 0.28), () => quarter(g, p, n, t, mid - 4, grid === TALL ? 130 : 0)));
        top(g, "You can only save one", k, all.length);
        const left = 3 - (t - 0.7);
        if (t > 0.7 && left > 0) { const beat = 1 - (left % 1); clock(g, gapAt, 150 - 20 * ease(beat * 2), left / 3, `${Math.ceil(left)}`, left < 1 ? "#ff5a5f" : GOLD); }
        if (left <= 0) { g.fillStyle = `rgba(255,255,255,${0.8 * (1 - clamp(-left / 0.2))})`; g.fillRect(0, 0, W, tall); }
      },
    })),
    likely: () => {
      const asks = shuffle(ASKS.map(([q]) => q));
      return rounds(4, 5).map((four, k, all) => ({
        long: 3.4,
        draw: (g, t) => {
          const y = (1 - ease(t / 0.3)) * 160;
          four.forEach((p, n) => quarter(g, p, n, t, mid - 160));
          top(g, set.title, k, all.length);
          g.fillStyle = PINK; g.beginPath(); g.roundRect(50, gapAt - 125 + y, W - 100, 250, 44); g.fill();
          block(g, `Who would ${asks[k % asks.length]}?`, gapAt + y, 80, W - 180);
          g.fillStyle = "#fff"; g.fillRect(95, gapAt + 108 + y, (W - 190) * clamp(1 - (t - 0.4) / 2.9), 8);
        },
      }));
    },
    smash: () => order.slice(0, 8).map((p, k, all) => ({
      long: 1.9,
      draw: (g, t) => {
        const y = (1 - ease(t / 0.25)) * 300;
        g.fillStyle = "#0b0b10"; g.fillRect(0, 0, W, H);
        photo(g, images, p, [0, y, W, tall], 1.02 + t * 0.03);
        shade(g, [0, BOTTOM - 510, W, tall - BOTTOM + 510], "#0000", "#000");
        label(g, p, [0, 0, W, BOTTOM - 250], 104, { inside: true });
        top(g, set.title, k, all.length);
        for (const [text, x, color] of [["Pass", 60, "#ff5a5f"], ["Smash", W / 2 + 12, GREEN]] as const) {
          g.fillStyle = color; g.beginPath(); g.roundRect(x, BOTTOM - 200, W / 2 - 72, 150, 40); g.fill();
          line(g, text, x + W / 4 - 36, BOTTOM - 98, 78, 400);
        }
        g.fillStyle = "#fff4"; g.fillRect(60, BOTTOM - 20, W - 120, 12); g.fillStyle = "#fff"; g.fillRect(60, BOTTOM - 20, (W - 120) * clamp(1 - t / 1.8), 12);
      },
    })),
    team: () => {
      const wide = order.length >= 15 ? 3 : 2;
      const [x0, gap, first] = [150, 12, room ? 312 : 392];
      const high = (BOTTOM - first) / 5 - gap;
      const w = (W - x0 - 40 - gap * (wide - 1)) / wide;
      return [{
        long: 11.5,
        draw: (g, t) => {
          g.fillStyle = "#0d0d13"; g.fillRect(0, 0, W, H);
          line(g, "Build your team", W / 2, room ? 222 : 268, room ? 70 : 84, W - 120); line(g, "You have $15", W / 2, room ? 288 : 350, room ? 54 : 62, W - 160, GREEN);
          for (let r = 0; r < 5; r++) {
            const y = first + r * (high + gap);
            scaled(g, W / 2, y + high / 2, pop((t - r * 0.9) / 0.3), () => {
              line(g, `$${5 - r}`, x0 / 2 + 6, y + high / 2 + 30, 84, x0 - 20, GREEN);
              for (let c = 0; c < wide; c++) { const box: Box = [x0 + c * (w + gap), y, w, high]; photo(g, images, order[r * wide + c], box, 1, 24); g.save(); g.beginPath(); g.roundRect(...box, 24); g.clip(); label(g, order[r * wide + c], box, 36); g.restore(); }
            });
          }
          if (t > 5.5) { g.fillStyle = "#fff3"; g.fillRect(40, BOTTOM - 6, W - 80, 14); g.fillStyle = GOLD; g.fillRect(40, BOTTOM - 6, (W - 80) * clamp(1 - (t - 5.5) / 5.8), 14); }
        },
      }];
    },
  };

  const main: Scene[] = moves ? middle[style]() : [{ long: 8, draw: still[style]() }];
  const scenes = frame ? [open, ...main, close] : main;
  let long = 0;
  const starts = scenes.map((s) => (long += s.long) - s.long);
  return {
    long,
    draw: (g, t) => {
      const k = Math.max(0, starts.findLastIndex((s) => t >= s));
      g.globalAlpha = 1; g.fillStyle = "#0b0b10"; g.fillRect(0, 0, W, H);
      scenes[k].draw(g, t - starts[k]);
      if (room) { g.fillStyle = "#0b0b10"; g.fillRect(0, tall, W, H - tall); mark(g, UNDER); }
      shade(g, [0, 0, W, 230], "#000b", "#0000");
      logo(g, room ? 110 : 140, 62);
    },
    caption: `${style === "likely" && !moves ? `Who would ${question}?` : says || name} ${set.title}${set.id === "mine" ? `. ${HOME}` : `: ${HOME}/set/${set.id}`}`,
  };
}
