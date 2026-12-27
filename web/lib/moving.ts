/** Pictures that move are kept as they are, up to this size. */
export const MOST_BYTES = 8_000_000;
export const LONGEST = 1400;

/** Whether this is a GIF or a WebP that moves, going by its first bytes. A GIF nearly always does. */
export function moves(b: Uint8Array): boolean {
  const text = (at: number) => String.fromCharCode(...b.subarray(at, at + 4));
  return text(0) === "GIF8" || (text(0) === "RIFF" && text(8) === "WEBP" && text(12) === "VP8X" && !!(b[20] & 2));
}
