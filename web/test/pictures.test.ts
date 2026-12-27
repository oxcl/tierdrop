import { expect, it } from "vitest";
import { dieCut } from "../lib/diecut";
import { nameFrom } from "../lib/names";
import { logosFor } from "../worker/logos";

it("puts a white border around a shape, and nothing far away", () => {
  const size = 60;
  const art = new Uint8ClampedArray(size * size * 4);
  for (let y = 25; y < 35; y++) for (let x = 25; x < 35; x++) art.set([200, 30, 60, 255], (y * size + x) * 4);
  const out = dieCut(art, size, 5, 3, true);
  const at = (x: number, y: number) => [...out.subarray((y * size + x) * 4, (y * size + x) * 4 + 4)];
  expect(at(30, 30)).toEqual([200, 30, 60, 255]);
  expect(at(22, 30)).toEqual([255, 255, 255, 255]);
  expect(at(5, 5)[3]).toBe(0);
});

it("knows a list of brands from a list of fruit", () => {
  expect(logosFor(["Google Chrome", "Firefox", "Safari", "Microsoft Edge", "Brave", "Opera"])).toMatchObject({ "Google Chrome": "logo-chrome", Firefox: "logo-firefox", "Microsoft Edge": "logo-microsoftedge" });
  expect(Object.keys(logosFor(["Apple", "Samsung", "Sony"]))).toContain("Apple");
  expect(logosFor(["Apple", "Banana", "Orange", "Kiwi"])).toEqual({});
  expect(logosFor(["Pizza", "Tacos", "Sushi"])).toEqual({});
});

it("names pictures after their file", () => {
  const files = ["tom-hanks.jpg", "pedro_pascal_1200x800.jpeg", "firefox-logo.png", "Beyoncé (1).webp", "IMG_4032.jpg", "1000012345.jpg", "Screenshot_2026-01-02.png", "3f2a9c81d0b4.jpg", ""];
  expect(files.map(nameFrom)).toEqual(["Tom Hanks", "Pedro Pascal", "Firefox", "Beyoncé", "", "", "", "", ""]);
});
