import { crc32, deflateSync, inflateSync } from "node:zlib";

function chunk(type: string, data: Buffer): Buffer {
  const body = Buffer.concat([Buffer.from(type, "latin1"), data]);
  const length = Buffer.alloc(4);
  length.writeUInt32BE(data.length);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body));
  return Buffer.concat([length, body, crc]);
}

export interface PngOptions {
  width: number;
  height: number;
  depth: number;
  colourType: number;
  interlace?: number;
  /** One entry per row: the filter byte followed by the filtered bytes. */
  rows: number[][];
  extra?: { type: string; data: Buffer }[];
}

/** Writes a real PNG from rows that are filtered already. */
export function encodePng({ width, height, depth, colourType, interlace = 0, rows, extra = [] }: PngOptions): Buffer {
  const header = Buffer.alloc(13);
  header.writeUInt32BE(width, 0);
  header.writeUInt32BE(height, 4);
  header.set([depth, colourType, 0, 0, interlace], 8);
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk("IHDR", header),
    ...extra.map(({ type, data }) => chunk(type, data)),
    chunk("IDAT", deflateSync(Buffer.from(rows.flat()))),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}

/** Pixels of a PNG as the thumbnailer writes it: 8 bit, RGB or RGBA, every row Paeth-filtered. */
export function decodeThumbnail(png: Buffer): { width: number; height: number; pixels: number[][] } {
  const width = png.readUInt32BE(16);
  const height = png.readUInt32BE(20);
  const step = png[25] === 6 ? 4 : 3;
  const parts: Buffer[] = [];
  for (let at = 8; at < png.length; at += 12 + png.readUInt32BE(at)) {
    const length = png.readUInt32BE(at);
    if (crc32(png.subarray(at + 4, at + 8 + length)) !== png.readUInt32BE(at + 8 + length)) throw new Error("bad CRC");
    if (png.toString("latin1", at + 4, at + 8) === "IDAT") parts.push(png.subarray(at + 8, at + 8 + length));
  }
  const raw = inflateSync(Buffer.concat(parts));
  const stride = width * step;
  const out = Buffer.alloc(stride * height);
  const pixels: number[][] = [];
  for (let y = 0; y < height; y += 1) {
    if (raw[y * (stride + 1)] !== 4) throw new Error("expected Paeth");
    for (let x = 0; x < stride; x += 1) {
      const at = y * stride + x;
      const a = x >= step ? out[at - step] : 0;
      const b = y > 0 ? out[at - stride] : 0;
      const c = x >= step && y > 0 ? out[at - stride - step] : 0;
      const p = a + b - c;
      const [pa, pb, pc] = [Math.abs(p - a), Math.abs(p - b), Math.abs(p - c)];
      out[at] = raw[y * (stride + 1) + 1 + x] + (pa <= pb && pa <= pc ? a : pb <= pc ? b : c);
    }
    for (let x = 0; x < width; x += 1) pixels.push([...out.subarray(y * stride + x * step, y * stride + (x + 1) * step)]);
  }
  return { width, height, pixels };
}
