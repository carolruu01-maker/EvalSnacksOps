import "server-only";
import { existsSync, readFileSync } from "node:fs";
import { mkdir, readFile, realpath } from "node:fs/promises";
import { dirname, join, resolve } from "node:path";
import { schemas, type Collection, type StoreData } from "@/lib/types";
import { withFileLock } from "@/lib/store/mutex";
import { atomicWrite, type AtomicIO } from "@/lib/store/atomic";

export function projectRoot() {
  if (process.env.SNACKOPS_PROJECT_ROOT) return resolve(process.env.SNACKOPS_PROJECT_ROOT);
  let cursor = process.cwd();
  while (true) {
    const packagePath = join(cursor, "package.json");
    if (existsSync(packagePath) && JSON.parse(readFileSync(packagePath, "utf8")).name === "snackops") return cursor;
    const parent = dirname(cursor);
    if (parent === cursor) throw new Error("未找到 SnackOps 项目根目录，请设置 SNACKOPS_PROJECT_ROOT");
    cursor = parent;
  }
}

export class StoreError extends Error {
  constructor(public code: "READ_FAILED" | "WRITE_FAILED", public collection: string, options?: ErrorOptions) {
    super(`数据集合 ${collection} ${code === "READ_FAILED" ? "读取" : "写入"}失败`, options);
    this.name = "StoreError";
  }
}

export function createJsonStore(directory: string, io?: AtomicIO) {
  async function file<K extends Collection>(key: K) {
    if (!Object.hasOwn(schemas, key)) throw new Error("未知数据集合");
    await mkdir(directory, { recursive: true });
    return join(await realpath(directory), `${key}.json`);
  }
  function validate<K extends Collection>(key: K, value: unknown): StoreData<K> {
    return schemas[key].parse(value) as StoreData<K>;
  }
  async function readAt<K extends Collection>(path: string, key: K): Promise<StoreData<K>> {
    try { return validate(key, JSON.parse(await readFile(path, "utf8"))); }
    catch (cause) { throw new StoreError("READ_FAILED", key, { cause }); }
  }
  async function writeAt<K extends Collection>(path: string, key: K, data: StoreData<K>) {
    try { await atomicWrite(path, validate(key, data), io); }
    catch (cause) { throw new StoreError("WRITE_FAILED", key, { cause }); }
  }
  return {
    async read<K extends Collection>(key: K): Promise<StoreData<K>> { return readAt(await file(key), key); },
    async write<K extends Collection>(key: K, data: StoreData<K>): Promise<void> {
      const path = await file(key);
      await withFileLock(path, () => writeAt(path, key, data));
    },
    async update<K extends Collection>(key: K, mutate: (current: StoreData<K>) => StoreData<K> | Promise<StoreData<K>>): Promise<StoreData<K>> {
      const path = await file(key);
      return withFileLock(path, async () => {
        const next = validate(key, await mutate(await readAt(path, key)));
        await writeAt(path, key, next);
        return next;
      });
    },
  };
}

let instance: ReturnType<typeof createJsonStore> | undefined;
export function getStore() {
  return instance ??= createJsonStore(resolve(projectRoot(), process.env.SNACKOPS_DATA_DIR || "data"));
}
