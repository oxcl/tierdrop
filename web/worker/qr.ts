import { crc32, deflateSync } from "node:zlib";
import QRCode from "qrcode";

const chunk = (type: string, data: Uint8Array) => {
  const out = Buffer.alloc(data.length + 12);
  out.writeUInt32BE(data.length, 0);
  out.write(type, 4, "latin1");
  out.set(data, 8);
  out.writeUInt32BE(crc32(out.subarray(4, data.length + 8)), data.length + 8);
  return out;
};

/** A QR code as a picture with two colours. The library itself can only make pictures in a browser or on a disk. */
export function qr(text: string): Uint8Array<ArrayBuffer> {
  const { size, data } = QRCode.create(text).modules;
  const zoom = Math.floor(480 / (size + 4));
  const side = (size + 4) * zoom;
  const rows = Buffer.alloc((side + 1) * side);
  for (let y = 0; y < side; y++)
    for (let x = 0; x < side; x++) {
      const [r, c] = [Math.floor(y / zoom) - 2, Math.floor(x / zoom) - 2];
      if (r >= 0 && c >= 0 && r < size && c < size && data[r * size + c]) rows[y * (side + 1) + x + 1] = 1;
    }
  const head = Buffer.alloc(13);
  head.writeUInt32BE(side, 0);
  head.writeUInt32BE(side, 4);
  head.set([8, 3], 8); // One byte per pixel, pointing into the list of colours.
  return new Uint8Array(Buffer.concat([
    Buffer.from([0x89, 80, 78, 71, 13, 10, 26, 10]), chunk("IHDR", head),
    chunk("PLTE", Buffer.from([255, 255, 255, 0x20, 0x25, 0x3a])), chunk("IDAT", deflateSync(rows)), chunk("IEND", Buffer.alloc(0)),
  ]));
}
