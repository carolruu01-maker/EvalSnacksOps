import "server-only";

// globalThis keeps one queue per canonical file path, including during dev HMR.
const state = globalThis as typeof globalThis & { snackopsLocks?: Map<string, Promise<void>> };
const locks = state.snackopsLocks ??= new Map();

export async function withFileLock<T>(path: string, operation: () => Promise<T>): Promise<T> {
  const previous = locks.get(path) ?? Promise.resolve();
  let release!: () => void;
  const pending = new Promise<void>((resolve) => { release = resolve; });
  const tail = previous.then(() => pending);
  locks.set(path, tail);
  await previous;
  try { return await operation(); }
  finally {
    release();
    if (locks.get(path) === tail) locks.delete(path);
  }
}
