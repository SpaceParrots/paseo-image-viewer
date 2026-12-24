import { describe, expect, it } from "vitest";
import { matchesImageFormat, readPixelSize } from "../server/image-format";
import { pngHeader } from "./fixtures";

function gifHeader(width: number, height: number): Buffer {
  const bytes = Buffer.alloc(10);
  bytes.write("GIF89a", 0, "ascii");
  bytes.writeUInt16LE(width, 6);
  bytes.writeUInt16LE(height, 8);
  return bytes;
}

/** A JPEG whose size sits behind an APP0 segment, as in real files. */
function jpegHeader(width: number, height: number): Buffer {
  const app0 = Buffer.from([0xff, 0xe0, 0x00, 0x04, 0x00, 0x00]);
  const frame = Buffer.alloc(11);
  frame.writeUInt16BE(0xffc0, 0);
  frame.writeUInt16BE(9, 2);
  frame.writeUInt8(8, 4);
  frame.writeUInt16BE(height, 5);
  frame.writeUInt16BE(width, 7);
  return Buffer.concat([Buffer.from([0xff, 0xd8]), app0, frame]);
}

function webpExtendedHeader(width: number, height: number): Buffer {
  const bytes = Buffer.alloc(30);
  bytes.write("RIFF", 0, "ascii");
  bytes.write("WEBP", 8, "ascii");
  bytes.write("VP8X", 12, "ascii");
  bytes.writeUIntLE(width - 1, 24, 3);
  bytes.writeUIntLE(height - 1, 27, 3);
  return bytes;
}

describe("matchesImageFormat", () => {
  it("accepts content that matches its extension", () => {
    expect(matchesImageFormat(pngHeader(1, 1), "png")).toBe(true);
    expect(matchesImageFormat(gifHeader(1, 1), "gif")).toBe(true);
    expect(matchesImageFormat(jpegHeader(1, 1), "jpg")).toBe(true);
    expect(matchesImageFormat(webpExtendedHeader(1, 1), "webp")).toBe(true);
    expect(matchesImageFormat(Buffer.from('<?xml version="1.0"?><svg xmlns="x">'), "svg")).toBe(true);
  });

  it("refuses a file that only carries an image extension", () => {
    const secret = Buffer.from("AWS_SECRET_ACCESS_KEY=abc123");
    for (const extension of ["png", "jpg", "jpeg", "gif", "webp", "bmp", "avif", "svg"]) {
      expect(matchesImageFormat(secret, extension)).toBe(false);
    }
  });

  it("refuses one image format under another format's extension", () => {
    expect(matchesImageFormat(pngHeader(1, 1), "jpg")).toBe(false);
  });

  it("refuses extensions it does not know and empty files", () => {
    expect(matchesImageFormat(pngHeader(1, 1), "tiff")).toBe(false);
    expect(matchesImageFormat(Buffer.alloc(0), "png")).toBe(false);
  });
});

/** The metadata segment in which cameras note how the picture has to be turned. */
function exifSegment(orientation: number, littleEndian: boolean): Buffer {
  const tiff = Buffer.alloc(26);
  const u16 = (value: number, at: number) => (littleEndian ? tiff.writeUInt16LE(value, at) : tiff.writeUInt16BE(value, at));
  const u32 = (value: number, at: number) => (littleEndian ? tiff.writeUInt32LE(value, at) : tiff.writeUInt32BE(value, at));
  tiff.write(littleEndian ? "II" : "MM", 0, "latin1");
  u16(42, 2);
  u32(8, 4);
  u16(1, 8);
  u16(0x0112, 10);
  u16(3, 12);
  u32(1, 14);
  u16(orientation, 18);
  const body = Buffer.concat([Buffer.from("Exif\0\0", "latin1"), tiff]);
  const head = Buffer.from([0xff, 0xe1, 0, 0]);
  head.writeUInt16BE(body.length + 2, 2);
  return Buffer.concat([head, body]);
}

describe("readPixelSize", () => {
  it("reports a JPEG the way it is shown, turned as its camera noted", () => {
    const photo = (orientation: number, littleEndian = true) => {
      const plain = jpegHeader(4000, 3000);
      return Buffer.concat([plain.subarray(0, 2), exifSegment(orientation, littleEndian), plain.subarray(2)]);
    };
    expect(readPixelSize(photo(6), "jpg")).toEqual({ width: 3000, height: 4000 });
    expect(readPixelSize(photo(8, false), "jpg")).toEqual({ width: 3000, height: 4000 });
    expect(readPixelSize(photo(3), "jpg")).toEqual({ width: 4000, height: 3000 });
  });


  it("reads PNG, GIF, JPEG and WebP sizes", () => {
    expect(readPixelSize(pngHeader(1080, 1350), "png")).toEqual({ width: 1080, height: 1350 });
    expect(readPixelSize(gifHeader(320, 200), "gif")).toEqual({ width: 320, height: 200 });
    expect(readPixelSize(jpegHeader(4000, 3000), "jpeg")).toEqual({ width: 4000, height: 3000 });
    expect(readPixelSize(webpExtendedHeader(800, 600), "webp")).toEqual({ width: 800, height: 600 });
  });

  it("returns null when the size is not in the bytes it was given", () => {
    expect(readPixelSize(pngHeader(10, 10).subarray(0, 12), "png")).toBeNull();
    expect(readPixelSize(Buffer.from([0xff, 0xd8, 0xff, 0xe0]), "jpg")).toBeNull();
    expect(readPixelSize(Buffer.from("<svg/>"), "svg")).toBeNull();
  });

  it("returns null for a zero dimension", () => {
    expect(readPixelSize(pngHeader(0, 100), "png")).toBeNull();
  });
});
