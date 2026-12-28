/** Things to post, made out of a set: one picture that stays, or rounds against the clock. No sound, because that gets picked in the app it is posted in. */
import { ASKS } from "./games.ts";
import { shuffle } from "./mix.ts";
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
export type Options = { moves: boolean; frame: boolean };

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

/** What you'd see on a finished phone stays clear: apps put their own buttons over the bottom and the right. */
const [TOP, BOTTOM] = [150, 1560];
const TALL: Box[] = [[0, 0, W / 2 - 4, H / 2 - 4], [W / 2 + 4, 0, W / 2 - 4, H / 2 - 4], [0, H / 2 + 4, W / 2 - 4, H / 2 - 4], [W / 2 + 4, H / 2 + 4, W / 2 - 4, H / 2 - 4]];
/** Wide photos move together, or most of the screen would be black. */
const WIDE: Box[] = [[0, 320, W / 2 - 4, 480], [W / 2 + 4, 320, W / 2 - 4, 480], [0, 1130, W / 2 - 4, 430], [W / 2 + 4, 1130, W / 2 - 4, 430]];

/** Shuffles a set into a new video. `host` is the address at the end. */
export function film(set: PhotoSet, style: StyleId, images: Images, host: string, { moves, frame }: Options): Film {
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
    label(g, p, [x, y, w, Math.min(h, (n < 2 ? end : BOTTOM) - y)], 54, { inside: grid === TALL && (n > 1 || end < H / 2 - 4), right: n % 2 === 1, less: n < 2 ? less : 0 });
  };
  const strips = (g: G, t: number, dim: number) => {
    const n = set.pics[0].wide ? 3 : Math.min(3, order.length);
    for (let k = 0; k < n; k++) photo(g, images, order[k], set.pics[0].wide ? [0, (H / 3) * k, W, H / 3 - 6] : [(W / n) * k + 3, 0, W / n - 6, H], 1.06 + t * 0.03);
    g.fillStyle = `rgba(0,0,0,${dim})`; g.fillRect(0, 0, W, H);
  };
  const open: Scene = {
    long: 1.5,
    draw: (g, t) => {
      strips(g, t, 0.15);
      shade(g, [0, 380, W, 420], "#0000", "#000b"); g.fillStyle = "#000b"; g.fillRect(0, 800, W, 260); shade(g, [0, 1060, W, 420], "#000b", "#0000");
      // Readable from the first frame, because that's the cover.
      scaled(g, W / 2, 930, 0.92 + 0.08 * pop(t / 0.3), () => block(g, name, 860, 170, W - 120));
      pill(g, set.title, 1130, 62, PINK);
    },
  };
  const close: Scene = {
    long: 2.8,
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
  /** The address, small enough not to be in the way. */
  const mark = (g: G, y: number) => { g.globalAlpha = 0.8; line(g, host, W / 2, y, 34, W - 200); g.globalAlpha = 1; };
  /** A question over a few rows of photos. */
  const sheet = (pics: Pic[], text: string, across: number, between?: string) => (g: G) => {
    const down = Math.ceil(pics.length / across);
    const [top, gap] = [330, 8];
    const [w, h] = [(W - gap * (across - 1)) / across, Math.min(480, (1670 - top) / down - gap)];
    g.fillStyle = "#000"; g.fillRect(0, 0, W, H);
    shout(g, text, 215, 96, W - 90);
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
    order.slice(0, 4).forEach((p, n) => { photo(g, images, p, grid[n]); label(g, p, grid === TALL ? [grid[n][0], grid[n][1], grid[n][2], (n < 2 ? 730 : BOTTOM) - grid[n][1]] : grid[n], 54, { inside: grid === TALL, right: n % 2 === 1 }); });
    // A little higher where it would cover the hair of the lower two.
    shout(g, text, H / 2 - (grid === TALL ? 50 : 0), text.length > 24 ? 96 : 116, W - 110);
    mark(g, BOTTOM + 60);
  };
  const still: Record<StyleId, () => (g: G) => void> = {
    save: () => four(says),
    likely: () => four(`Who would ${question}?`),
    go: () => sheet(order.slice(0, 6), says, 2),
    versus: () => sheet(order.slice(0, 8), says, 2, "or"),
    smash: () => (wide || order.length < 9 ? sheet(order.slice(0, 6), says, 2) : sheet(order.slice(0, 9), says, 3)),
    team: () => (g) => { middle.team()[0].draw(g, 5.4); mark(g, 1612); },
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
        const [up, down]: Box[] = [[-x, 0, W, H / 2 - 5], [x, H / 2 + 5, W, H / 2 - 5]];
        photo(g, images, a, up, 1 + t * 0.025); photo(g, images, b, down, 1 + t * 0.025);
        label(g, a, [up[0], up[1], up[2], 850], 84, { inside: !a.wide }); label(g, b, [down[0], down[1], down[2], BOTTOM - H / 2], 84, { inside: !b.wide });
        top(g, set.title, k, all.length);
        scaled(g, W / 2, H / 2, pop((t - 0.28) / 0.25), () => clock(g, H / 2, 104, 1 - (t - 0.5) / 2.1, "VS", PINK));
      },
    })),
    save: () => rounds(4, 4).map((four, k, all) => ({
      long: 3.9,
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
        long: 3.4,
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
      long: 1.9,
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
        long: 11.5,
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
    },
    caption: `${style === "likely" && !moves ? `Who would ${question}?` : says || name} ${set.title}${set.id === "mine" ? `. ${host}` : `: ${host}/set/${set.id}`}`,
  };
}
