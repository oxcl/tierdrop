import sharp from "sharp";
import { describe, expect, it } from "vitest";
import { logoArt, logosFor } from "../lib/logos";
import { nameFrom } from "../lib/names";
import { looks } from "../lib/photo";

const svg = (inner: string, w = 600, h = 600) => sharp(Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}">${inner}</svg>`));
const pixel = async (b: Buffer, x: number, y: number) => { const { data, info } = await sharp(b).ensureAlpha().raw().toBuffer({ resolveWithObject: true }); expect([info.width, info.height]).toEqual([480, 480]); return [...data.subarray((y * 480 + x) * 4, (y * 480 + x) * 4 + 4)]; };
const near = (p: number[], q: number[]) => p.every((v, k) => Math.abs(v - q[k]) < 14);

describe("uploaded pictures", () => {
  const blob = '<circle cx="300" cy="300" r="150" fill="#d02040"/>';
  it("cuts out logos, with or without a white background, and fills the sticker", async () => {
    for (const pic of [svg(blob).png(), svg(`<rect width="600" height="600" fill="#fff"/>${blob}`).jpeg()]) {
      const l = await looks(await pic.toBuffer());
      expect(l.best).toBe("cut");
      expect(near(await pixel(l.cut!, 240, 235), [208, 32, 64, 255])).toBe(true);
      expect((await pixel(l.cut!, 4, 4))[3]).toBe(0);
      // White border right outside the shape.
      expect(near(await pixel(l.cut!, 240, 18), [255, 255, 255, 255])).toBe(true);
    }
  });
  it("puts white logos on dark, and keeps coloured backgrounds", async () => {
    const white = await looks(await svg('<circle cx="300" cy="300" r="150" fill="#fff"/>').png().toBuffer());
    expect(white).toMatchObject({ cut: null, best: "photo" });
    expect(near(await pixel(white.photo, 60, 60), [32, 37, 58, 255])).toBe(true);
    const app = await looks(await svg('<rect width="600" height="600" fill="#e50914"/><circle cx="300" cy="300" r="150" fill="#fff"/>').jpeg().toBuffer());
    expect(app).toMatchObject({ cut: null, best: "photo" });
    expect(near(await pixel(app.photo, 60, 60), [229, 9, 20, 255])).toBe(true);
  });
  it("keeps the shape of wide pictures and drops film bars", async () => {
    const noise = (w: number, h: number) => sharp({ create: { width: w, height: h, channels: 3, background: "#777", noise: { type: "gaussian", mean: 128, sigma: 40 } } }).png().toBuffer();
    const still = await sharp(await noise(960, 540)).extend({ top: 90, bottom: 90, background: "#000" }).jpeg().toBuffer();
    const { photo } = await looks(still);
    const box = await sharp(photo).ensureAlpha().extractChannel(3).raw().toBuffer();
    const rows = Array.from({ length: 480 }, (_, y) => box[y * 480 + 240] > 250).filter(Boolean).length;
    expect(rows).toBeGreaterThan(250);
    expect(rows).toBeLessThan(300);
    const dark = await pixel(photo, 240, 130);
    expect(dark[0]).toBeGreaterThan(40);
  });
});

describe("logos", () => {
  it("knows a list of brands from a list of fruit", async () => {
    expect(await logosFor(["Google Chrome", "Firefox", "Safari", "Microsoft Edge", "Brave", "Opera"])).toMatchObject({ "Google Chrome": "logo-chrome", Firefox: "logo-firefox", "Microsoft Edge": "logo-microsoftedge" });
    expect(Object.keys(await logosFor(["Apple", "Samsung", "Sony"]))).toContain("Apple");
    expect(await logosFor(["Apple", "Banana", "Orange", "Kiwi"])).toEqual({});
    expect(await logosFor(["Pizza", "Tacos", "Sushi"])).toEqual({});
  });
  it("draws them", async () => {
    expect((await sharp((await logoArt("logo-firefox"))!).metadata()).width).toBe(480);
    expect(await logoArt("logo-nope")).toBeNull();
  });
});

it("names pictures after their file", () => {
  const files = ["tom-hanks.jpg", "pedro_pascal_1200x800.jpeg", "firefox-logo.png", "Beyoncé (1).webp", "IMG_4032.jpg", "1000012345.jpg", "Screenshot_2026-01-02.png", "3f2a9c81d0b4.jpg", ""];
  expect(files.map(nameFrom)).toEqual(["Tom Hanks", "Pedro Pascal", "Firefox", "Beyoncé", "", "", "", "", ""]);
});
