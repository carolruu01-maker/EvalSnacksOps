import "server-only";
import { open, rename, unlink } from "node:fs/promises";
import { randomUUID } from "node:crypto";
import { dirname, basename, join } from "node:path";

export type AtomicIO = { rename: typeof rename };

// The temporary file is on the same filesystem. Readers see the old or new
// complete document. Any failure before rename leaves the previous file intact.
export async function atomicWrite(path: string, value: unknown, io: AtomicIO = { rename }) {
  const json = JSON.stringify(value, null, 2) + "\n";
  return atomicWriteText(path, json, io);
}

export async function atomicWriteText(path: string, text: string, io: AtomicIO = { rename }) {
  const temporary = join(dirname(path), `.${basename(path)}.${randomUUID()}.tmp`);
  try {
    const handle = await open(temporary, "wx", 0o600);
    try { await handle.writeFile(text, "utf8"); await handle.sync(); }
    finally { await handle.close(); }
    await io.rename(temporary, path);
  } finally {
    await unlink(temporary).catch((error: NodeJS.ErrnoException) => { if (error.code !== "ENOENT") throw error; });
  }
}
