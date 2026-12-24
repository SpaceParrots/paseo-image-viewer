import { Readable } from "node:stream";
import { promisify } from "node:util";
import { createInflate, deflate } from "node:zlib";

/**
 * Shrinks PNGs with nothing but Node's zlib, so the plugin needs no image library. PNG is the
 * format agents write most (screenshots, charts) and the one whose files are large for their
 * pixels. Rows are averaged while they are decompressed, so a large image is never held whole.
 */

const SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
/** Beyond this the work takes seconds; the caller sends the original instead. */
const MAX_PIXELS = 100_000_000;
/** Rows are held in memory, so their length needs a limit of its own. */
const MAX_SIDE = 32_768;
/** Samples per pixel by PNG colour type: grey, RGB, palette, grey + alpha, RGBA. */
const CHANNELS: Readonly<Record<number, number>> = { 0: 1, 2: 3, 3: 1, 4: 2, 6: 4 };
const ALLOWED_DEPTHS = new Set([1, 2, 4, 8, 16]);
/** Colour information that stays valid when the pixels are rewritten as RGB. */
const COLOUR_CHUNKS = new Set(["iCCP", "sRGB", "gAMA", "cHRM"]);

const deflateAsync = promisify(deflate);

const CRC_TABLE = Uint32Array.from({ length: 256 }, (_, index) => {
  let value = index;
  for (let bit = 0; bit < 8; bit += 1) value = value & 1 ? 0xedb88320 ^ (value >>> 1) : value >>> 1;
  return value >>> 0;
});

function crc32(bytes: Buffer): number {
  let crc = 0xffffffff;
  for (const byte of bytes) crc = CRC_TABLE[(crc ^ byte) & 0xff] ^ (crc >>> 8);
  return (crc ^ 0xffffffff) >>> 0;
}

interface Chunk {
  type: string;
  data: Buffer;
}

function readChunks(png: Buffer): Chunk[] {
  const chunks: Chunk[] = [];
  let at = SIGNATURE.length;
  while (at + 12 <= png.length) {
    const length = png.readUInt32BE(at);
    const type = png.toString("latin1", at + 4, at + 8);
    if (type === "IEND" || at + 12 + length > png.length) break;
    chunks.push({ type, data: png.subarray(at + 8, at + 8 + length) });
    at += 12 + length;
  }
  return chunks;
}

function writeChunk({ type, data }: Chunk): Buffer {
  const chunk = Buffer.alloc(data.length + 12);
  chunk.writeUInt32BE(data.length, 0);
  chunk.write(type, 4, "latin1");
  data.copy(chunk, 8);
  chunk.writeUInt32BE(crc32(chunk.subarray(4, data.length + 8)), data.length + 8);
  return chunk;
}

function paeth(left: number, up: number, corner: number): number {
  const estimate = left + up - corner;
  const toLeft = Math.abs(estimate - left);
  const toUp = Math.abs(estimate - up);
  const toCorner = Math.abs(estimate - corner);
  if (toLeft <= toUp && toLeft <= toCorner) return left;
  return toUp <= toCorner ? up : corner;
}

/** Undoes the row filter in place. Returns false for a filter type PNG does not define. */
function unfilter(filter: number, row: Buffer, above: Buffer, step: number): boolean {
  if (filter > 4) return false;
  if (filter === 0) return true;
  for (let index = 0; index < row.length; index += 1) {
    const left = index >= step ? row[index - step] : 0;
    const up = above[index];
    if (filter === 1) row[index] += left;
    else if (filter === 2) row[index] += up;
    else if (filter === 3) row[index] += (left + up) >> 1;
    else row[index] += paeth(left, up, index >= step ? above[index - step] : 0);
  }
  return true;
}

interface Header {
  width: number;
  height: number;
  depth: number;
  colourType: number;
}

/** The header of a PNG this module can read, else null. */
function readHeader(chunks: readonly Chunk[]): Header | null {
  const data = chunks[0]?.type === "IHDR" ? chunks[0].data : null;
  if (!data || data.length < 13) return null;
  const [depth, colourType, , , interlace] = data.subarray(8);
  const header = { width: data.readUInt32BE(0), height: data.readUInt32BE(4), depth, colourType };
  const pixels = header.width * header.height;
  if (pixels === 0 || pixels > MAX_PIXELS || Math.max(header.width, header.height) > MAX_SIDE) return null;
  // Interlaced files store their rows in seven passes. They are rare, so they are left alone.
  if (interlace !== 0 || !(colourType in CHANNELS) || !ALLOWED_DEPTHS.has(depth)) return null;
  // One colour marked as transparent, outside of a palette: also rare.
  if (colourType !== 3 && chunks.some((chunk) => chunk.type === "tRNS")) return null;
  return header;
}

/** Returns a function that writes pixel `x` of an unfiltered row into `out` as RGBA. */
function pixelReader({ depth, colourType }: Header, chunks: readonly Chunk[]) {
  const channels = CHANNELS[colourType];
  const palette = chunks.find((chunk) => chunk.type === "PLTE")?.data;
  const paletteAlpha = chunks.find((chunk) => chunk.type === "tRNS")?.data;
  const sample = (row: Buffer, index: number): number => {
    if (depth === 8) return row[index];
    if (depth === 16) return row[index * 2];
    const bit = index * depth;
    return (row[bit >> 3] >> (8 - depth - (bit & 7))) & ((1 << depth) - 1);
  };
  const greyScale = depth < 8 ? 255 / ((1 << depth) - 1) : 1;

  return (row: Buffer, x: number, out: Float64Array): void => {
    const first = sample(row, x * channels);
    if (colourType === 3) {
      out[0] = palette?.[first * 3] ?? 0;
      out[1] = palette?.[first * 3 + 1] ?? 0;
      out[2] = palette?.[first * 3 + 2] ?? 0;
      out[3] = paletteAlpha?.[first] ?? 255;
      return;
    }
    const colour = channels >= 3;
    out[0] = first * greyScale;
    out[1] = colour ? sample(row, x * channels + 1) : out[0];
    out[2] = colour ? sample(row, x * channels + 2) : out[0];
    out[3] = channels % 2 === 0 ? sample(row, x * channels + channels - 1) : 255;
  };
}

/** Splits a decompressed PNG stream into rows of `length` bytes. */
async function* rowsOf(data: Buffer[], length: number): AsyncGenerator<Buffer> {
  const source = Readable.from(data);
  // The default of 16 KB spends most of the time on trips to the decompression thread.
  const inflate = createInflate({ chunkSize: 512 * 1024 });
  source.on("error", (error) => inflate.destroy(error));
  let row = Buffer.alloc(length);
  let filled = 0;
  for await (const chunk of source.pipe(inflate) as AsyncIterable<Buffer>) {
    let at = 0;
    while (at < chunk.length) {
      const taken = chunk.copy(row, filled, at);
      at += taken;
      filled += taken;
      if (filled < length) continue;
      yield row;
      row = Buffer.alloc(length);
      filled = 0;
    }
  }
}

async function encode(pixels: Buffer, width: number, height: number, colour: readonly Chunk[]): Promise<Buffer> {
  let opaque = true;
  for (let index = 3; opaque && index < pixels.length; index += 4) opaque = pixels[index] === 255;
  const step = opaque ? 3 : 4;
  const stride = width * step;
  const rows = Buffer.alloc((stride + 1) * height);
  let above = Buffer.alloc(stride);
  for (let y = 0; y < height; y += 1) {
    const row = Buffer.alloc(stride);
    for (let x = 0; x < width; x += 1) pixels.copy(row, x * step, (y * width + x) * 4, (y * width + x) * 4 + step);
    const start = y * (stride + 1);
    rows[start] = 4;
    for (let index = 0; index < stride; index += 1) {
      const left = index >= step ? row[index - step] : 0;
      const corner = index >= step ? above[index - step] : 0;
      rows[start + 1 + index] = row[index] - paeth(left, above[index], corner);
    }
    above = row;
  }
  const header = Buffer.alloc(13);
  header.writeUInt32BE(width, 0);
  header.writeUInt32BE(height, 4);
  header[8] = 8;
  header[9] = opaque ? 2 : 6;
  return Buffer.concat([
    SIGNATURE,
    ...[
      { type: "IHDR", data: header },
      ...colour,
      { type: "IDAT", data: await deflateAsync(rows) },
      { type: "IEND", data: Buffer.alloc(0) },
    ].map(writeChunk),
  ]);
}

/**
 * A copy of a PNG whose longer side is `maxEdge` pixels. Null when the image is that small
 * already, damaged, or of a kind this module does not read; the original is then the thumbnail.
 */
export async function shrinkPng(png: Buffer, maxEdge: number): Promise<Buffer | null> {
  if (!png.subarray(0, SIGNATURE.length).equals(SIGNATURE)) return null;
  const chunks = readChunks(png);
  const header = readHeader(chunks);
  if (!header) return null;
  const { width, height, depth, colourType } = header;
  const factor = maxEdge / Math.max(width, height);
  if (factor >= 1) return null;

  const outWidth = Math.max(1, Math.round(width * factor));
  const outHeight = Math.max(1, Math.round(height * factor));
  const bitsPerPixel = CHANNELS[colourType] * depth;
  const stride = Math.ceil((width * bitsPerPixel) / 8);
  const step = Math.max(1, bitsPerPixel >> 3);
  const readPixel = pixelReader(header, chunks);
  const columns = Uint32Array.from({ length: width }, (_, x) => Math.floor((x * outWidth) / width));

  const pixels = Buffer.alloc(outWidth * outHeight * 4);
  // Per output pixel: colour weighted by alpha, alpha, and how many source pixels were added.
  let sums = new Float64Array(outWidth * 5);
  const pixel = new Float64Array(4);
  const finishRow = (outY: number) => {
    for (let x = 0; x < outWidth; x += 1) {
      const alpha = sums[x * 5 + 3];
      const target = (outY * outWidth + x) * 4;
      if (alpha > 0) {
        for (let channel = 0; channel < 3; channel += 1) {
          pixels[target + channel] = Math.round(sums[x * 5 + channel] / alpha);
        }
      }
      pixels[target + 3] = Math.round(alpha / sums[x * 5 + 4]);
    }
    sums = new Float64Array(outWidth * 5);
  };

  let above: Buffer = Buffer.alloc(stride);
  let y = 0;
  try {
    for await (const raw of rowsOf(chunks.filter((chunk) => chunk.type === "IDAT").map((chunk) => chunk.data), stride + 1)) {
      const row = raw.subarray(1);
      if (!unfilter(raw[0], row, above, step)) return null;
      above = row;
      for (let x = 0; x < width; x += 1) {
        const at = columns[x] * 5;
        readPixel(row, x, pixel);
        sums[at] += pixel[0] * pixel[3];
        sums[at + 1] += pixel[1] * pixel[3];
        sums[at + 2] += pixel[2] * pixel[3];
        sums[at + 3] += pixel[3];
        sums[at + 4] += 1;
      }
      const outY = Math.floor((y * outHeight) / height);
      y += 1;
      if (y === height || Math.floor((y * outHeight) / height) !== outY) finishRow(outY);
      // Anything after the last row is not image data, however much of it there is.
      if (y === height) break;
    }
  } catch {
    // Damaged compressed data. The app's own decoder may still make something of the original.
    return null;
  }
  if (y < height) return null;
  const grey = CHANNELS[colourType] < 3 && colourType !== 3;
  // A grey colour profile does not describe the RGB pixels written here.
  const colour = chunks.filter((chunk) => COLOUR_CHUNKS.has(chunk.type) && !(grey && chunk.type === "iCCP"));
  return encode(pixels, outWidth, outHeight, colour);
}
