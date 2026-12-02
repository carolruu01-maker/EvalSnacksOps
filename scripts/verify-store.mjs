import assert from "node:assert/strict";
import { mkdir, readFile, writeFile, rm } from "node:fs/promises";
import { join } from "node:path";
import { randomUUID } from "node:crypto";
import { root, withServer } from "./test-server.mjs";
const directory = join(root, "src/app/api/store-diagnostics");
// Exclusive creation prevents deleting an existing application route.
await mkdir(directory);
try {
  await writeFile(join(directory, "route.ts"), await readFile(join(root, "scripts/fixtures/store-route.txt")));
  const token = randomUUID();
  await withServer("store", async ({ request }) => {
    const options = { headers: { "x-test-token": token } };
    const get = () => request("/api/store-diagnostics", undefined, options);
    const post = (action, status = 200) => request("/api/store-diagnostics", { action }, { ...options, status });
    await request("/api/store-diagnostics", undefined, { status: 404 });
    const before = await get();
    const readers = Array.from({ length: 40 }, async () => { for (let i = 0; i < 3; i++) { const state = await get(); assert(Number.isInteger(state.value.retryLimit)); } });
    await Promise.all([...readers, ...Array.from({ length: 64 }, () => post("increment"))]);
    const after = await get(); assert.equal(after.value.retryLimit, before.value.retryLimit + 64);
    for (const action of ["fail-rename", "invalid", "throw-updater"]) { await post(action, 500); assert.equal((await get()).raw, after.raw, `${action} must preserve previous bytes`); }
    assert.deepEqual((await get()).temporaryFiles, []);
    await post("increment"); assert.equal((await get()).value.retryLimit, after.value.retryLimit + 1);
    assert((await post("independent-files")).independent);
    console.log("PASS 64 concurrent updates, 120 concurrent reads, exact count, complete JSON, failed rename preserves bytes, validation, lock recovery, independent file locks, temp cleanup");
  }, { env: { SNACKOPS_STORE_TEST_TOKEN: token } });
} finally { await rm(directory, { recursive: true, force: true }); }
