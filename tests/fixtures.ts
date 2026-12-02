import { mkdtemp, rm, utimes, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

/** The first 24 bytes of a PNG: signature, IHDR chunk header, width and height. */
export function pngHeader(width: number, height: number): Buffer {
  const bytes = Buffer.alloc(24);
  Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]).copy(bytes, 0);
  bytes.writeUInt32BE(13, 8);
  bytes.write("IHDR", 12, "ascii");
  bytes.writeUInt32BE(width, 16);
  bytes.writeUInt32BE(height, 20);
  return bytes;
}

export interface TempDir {
  path: string;
  /** Writes a file and returns its absolute path. `modifiedAt` sets the modification time. */
  write(name: string, content: Buffer | string, modifiedAt?: number): Promise<string>;
  remove(): Promise<void>;
}

export async function createTempDir(): Promise<TempDir> {
  const path = await mkdtemp(join(tmpdir(), "paseo-image-viewer-"));
  return {
    path,
    async write(name, content, modifiedAt) {
      const file = join(path, name);
      await writeFile(file, content);
      if (modifiedAt !== undefined) await utimes(file, modifiedAt / 1000, modifiedAt / 1000);
      return file;
    },
    remove: () => rm(path, { recursive: true, force: true }),
  };
}
