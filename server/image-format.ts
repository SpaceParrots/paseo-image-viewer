/**
 * Reads what an image file says about itself in its first bytes: whether it really is the format
 * its extension claims, and how many pixels it has. No decoding, no dependencies.
 */

export interface PixelSize {
  width: number;
  height: number;
}

function ascii(bytes: Uint8Array, start: number, length: number): string {
  return String.fromCharCode(...bytes.subarray(start, start + length));
}

function view(bytes: Uint8Array): DataView {
  return new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
}

function uint24(bytes: Uint8Array, offset: number): number {
  return bytes[offset] | (bytes[offset + 1] << 8) | (bytes[offset + 2] << 16);
}

/** Editors put long comments and metadata in front of the root element. */
const SVG_PROBE_BYTES = 64 * 1024;

function isSvg(bytes: Uint8Array): boolean {
  return /<svg[\s>]/i.test(new TextDecoder().decode(bytes.subarray(0, SVG_PROBE_BYTES)));
}

function isWebp(bytes: Uint8Array): boolean {
  return bytes.length >= 12 && ascii(bytes, 0, 4) === "RIFF" && ascii(bytes, 8, 4) === "WEBP";
}

/** True when the leading bytes match the format named by `extension` (lower case, no dot). */
export function matchesImageFormat(bytes: Uint8Array, extension: string): boolean {
  switch (extension) {
    case "png":
      return bytes.length >= 8 && bytes[0] === 0x89 && ascii(bytes, 1, 3) === "PNG";
    case "jpg":
    case "jpeg":
      return bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
    case "gif":
      return bytes.length >= 6 && ascii(bytes, 0, 4) === "GIF8";
    case "webp":
      return isWebp(bytes);
    case "bmp":
      return bytes.length >= 2 && ascii(bytes, 0, 2) === "BM";
    case "avif":
      return bytes.length >= 12 && ascii(bytes, 4, 4) === "ftyp";
    case "svg":
      return isSvg(bytes);
    default:
      return false;
  }
}

function pngSize(bytes: Uint8Array): PixelSize | null {
  if (bytes.length < 24) return null;
  const data = view(bytes);
  return { width: data.getUint32(16), height: data.getUint32(20) };
}

function gifSize(bytes: Uint8Array): PixelSize | null {
  if (bytes.length < 10) return null;
  const data = view(bytes);
  return { width: data.getUint16(6, true), height: data.getUint16(8, true) };
}

function bmpSize(bytes: Uint8Array): PixelSize | null {
  if (bytes.length < 26) return null;
  const data = view(bytes);
  // A negative height marks a top-down bitmap.
  return { width: Math.abs(data.getInt32(18, true)), height: Math.abs(data.getInt32(22, true)) };
}

const ORIENTATION_TAG = 0x0112;

/** True when the EXIF data in a JPEG segment says that the picture is shown lying on its side. */
function isTurned(segment: Uint8Array): boolean {
  if (segment.length < 16 || ascii(segment, 0, 4) !== "Exif") return false;
  const tiff = view(segment.subarray(6));
  const littleEndian = tiff.getUint16(0) === 0x4949;
  const directory = tiff.getUint32(4, littleEndian);
  if (directory + 2 > tiff.byteLength) return false;
  const count = tiff.getUint16(directory, littleEndian);
  for (let index = 0; index < count; index += 1) {
    const entry = directory + 2 + index * 12;
    if (entry + 12 > tiff.byteLength) return false;
    if (tiff.getUint16(entry, littleEndian) === ORIENTATION_TAG) return tiff.getUint16(entry + 8, littleEndian) >= 5;
  }
  return false;
}

/**
 * JPEG stores its size in a start-of-frame segment, somewhere after the metadata segments. Apps
 * turn the picture as its EXIF data asks, so the size is reported the way it is shown.
 */
function jpegSize(bytes: Uint8Array): PixelSize | null {
  const data = view(bytes);
  let offset = 2;
  let turned = false;
  while (offset + 9 < bytes.length) {
    if (bytes[offset] !== 0xff) return null;
    const marker = bytes[offset + 1];
    const isStartOfFrame =
      marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc;
    if (isStartOfFrame) {
      const [height, width] = [data.getUint16(offset + 5), data.getUint16(offset + 7)];
      return turned ? { width: height, height: width } : { width, height };
    }
    const end = offset + 2 + data.getUint16(offset + 2);
    if (marker === 0xe1) turned ||= isTurned(bytes.subarray(offset + 4, end));
    offset = end;
  }
  return null;
}

function webpSize(bytes: Uint8Array): PixelSize | null {
  if (bytes.length < 30) return null;
  const data = view(bytes);
  switch (ascii(bytes, 12, 4)) {
    case "VP8 ":
      return {
        width: data.getUint16(26, true) & 0x3fff,
        height: data.getUint16(28, true) & 0x3fff,
      };
    case "VP8L": {
      const bits = data.getUint32(21, true);
      return { width: (bits & 0x3fff) + 1, height: ((bits >>> 14) & 0x3fff) + 1 };
    }
    case "VP8X":
      return { width: uint24(bytes, 24) + 1, height: uint24(bytes, 27) + 1 };
    default:
      return null;
  }
}

/**
 * Pixel size from the header, or null when the format hides it (SVG, AVIF), the header lies
 * outside `bytes`, or it reports a zero dimension.
 */
export function readPixelSize(bytes: Uint8Array, extension: string): PixelSize | null {
  const readers: Record<string, (bytes: Uint8Array) => PixelSize | null> = {
    png: pngSize,
    jpg: jpegSize,
    jpeg: jpegSize,
    gif: gifSize,
    bmp: bmpSize,
    webp: webpSize,
  };
  const size = readers[extension]?.(bytes) ?? null;
  return size && size.width > 0 && size.height > 0 ? size : null;
}
