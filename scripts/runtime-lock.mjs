import { randomUUID } from "node:crypto";
import { mkdir, open, unlink, readFile, lstat } from "node:fs/promises";
import { resolve, join } from "node:path";
import { fileURLToPath } from "node:url";
export const codeRoot = fileURLToPath(new URL("../", import.meta.url));
export function locations() {
  const project = resolve(codeRoot, process.env.SNACKOPS_PROJECT_ROOT || ".");
  return { project, data: resolve(project, process.env.SNACKOPS_DATA_DIR || "data") };
}
// Both supported server launch commands and offline reset hold this lock for
// their entire lifetime. Never silently remove a lock left by SIGKILL.
export async function runtimeLock(mode) {
  const { data } = locations(); await mkdir(data, { recursive: true });
  const path = join(data, ".snackops-runtime.lock"); let handle;
  try { handle = await open(path, "wx", 0o600); }
  catch(error) { if(error.code === "EEXIST") throw new Error("SNACKOPS_BUSY：服务或重置正在运行。请先停止服务；若曾强制终止进程，请确认锁文件中的 PID 已退出后再清除锁文件。"); throw error; }
  const owner = randomUUID(); const identity = await handle.stat();
  try {
    await handle.writeFile(JSON.stringify({ owner, pid: process.pid, mode, createdAt: new Date().toISOString() }));
    await handle.sync();
  } catch (error) {
    // The open handle prevents inode reuse while cleaning up a failed acquisition.
    const current = await lstat(path).catch(() => null);
    if (current?.ino === identity.ino && current?.dev === identity.dev) await unlink(path).catch(() => {});
    throw error;
  } finally { await handle.close(); }
  let released = false;
  return async () => {
    if (released) return;
    released = true;
    try {
      const current = await lstat(path);
      if (!current.isFile() || current.ino !== identity.ino || current.dev !== identity.dev) return;
      // A PID is insufficient: multiple acquisitions can belong to one process.
      const contents = JSON.parse(await readFile(path, "utf8"));
      if (contents.owner === owner) await unlink(path);
    } catch (error) {
      if (error.code !== "ENOENT" && !(error instanceof SyntaxError)) throw error;
    }
  };
}
