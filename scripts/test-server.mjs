import { mkdtemp, cp, rm, mkdir, writeFile, readFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { spawn } from "node:child_process";
import { createServer } from "node:net";
import { once } from "node:events";
import assert from "node:assert/strict";
export const root = fileURLToPath(new URL("../", import.meta.url));
export async function withServer(label, test, options = {}) {
  const generatedBackups = await Promise.all(["tsconfig.json", "next-env.d.ts"].map(async (name) => [name, await readFile(join(root, name))]));
  const temporary = await mkdtemp(join(tmpdir(), "snackops-test-"));
  await cp(join(root, "data"), join(temporary, "data"), { recursive: true, filter: (source) => !source.endsWith(".snackops-runtime.lock") });
  await cp(join(root, "skills"), join(temporary, "skills"), { recursive: true });
  // Explicit test providers must not inherit an operator's persisted live configuration.
  if (Object.hasOwn(options.env ?? {}, "LLM_PROVIDER")) {
    const config = JSON.parse(await readFile(join(root, "scripts/reset-seed/llm-config.json"), "utf8"));
    await writeFile(join(temporary, "data/llm-config.json"), JSON.stringify({ ...config, managed: false }));
  }
  for (const name of ["activities", "coupons"]) {
    const path = join(temporary, "data", `${name}.json`);
    const rows = JSON.parse(await readFile(path, "utf8"));
    for (const row of rows.filter((r) => r.status === "active")) { row.startsAt = new Date(Date.now() - 86400000).toISOString(); row.endsAt = new Date(Date.now() + 86400000).toISOString(); }
    await writeFile(path, JSON.stringify(rows));
  }
  const reservation = createServer(); reservation.listen(0, "127.0.0.1"); await once(reservation, "listening");
  const port = reservation.address().port; await new Promise((resolve) => reservation.close(resolve));
  const base = `http://localhost:${port}`;
  let log = "";
  function launch() {
    const processChild = spawn(process.execPath, ["scripts/serve.mjs", options.production ? "start" : "dev"], { cwd: root, env: { ...process.env, SNACKOPS_PROJECT_ROOT: temporary, SNACKOPS_DATA_DIR: join(temporary, "data"), SNACKOPS_TEST_BUILD: options.production ? "0" : "1", DEPLOY_RUN_PORT: String(port), ...options.env }, stdio: ["ignore", "pipe", "pipe"] });
    processChild.stdout.on("data", (s) => { log += s; }); processChild.stderr.on("data", (s) => { log += s; }); return processChild;
  }
  let child = launch();
  async function stop() {
    if (child.exitCode !== null) return;
    const exited = once(child, "exit"); child.kill("SIGTERM"); let timer;
    await Promise.race([exited, new Promise((resolve) => { timer = setTimeout(() => { child.kill("SIGKILL"); resolve(); }, 5000); })]); clearTimeout(timer);
  }
  async function ready() {
    for(let i=0;i<120;i++) {
      if(child.exitCode !== null) throw new Error(`Server exited ${child.exitCode}: ${log}`);
      try { if((await fetch(base+"/api/health",{signal:AbortSignal.timeout(2000)})).ok) return; } catch {}
      await new Promise((r)=>setTimeout(r,250));
    } throw new Error(`Server not ready: ${log}`);
  }
  async function restart() { await stop(); child = launch(); await ready(); }
  async function request(path, body, { method = body === undefined ? "GET" : "POST", status = 200, headers = {} } = {}) {
    const response = await fetch(base + path, { method, headers: { "Content-Type": "application/json", ...headers }, body: body === undefined ? undefined : JSON.stringify(body), signal: AbortSignal.timeout(30000) });
    const text = await response.text(); assert.equal(response.status, status, `${method} ${path}: ${text.slice(0, 600)}`);
    return response.headers.get("content-type")?.includes("json") ? JSON.parse(text) : text;
  }
  try {
    let ready = false;
    for (let i = 0; i < 120; i++) {
      if (child.exitCode !== null) throw new Error(`Server exited ${child.exitCode}: ${log}`);
      try { const response = await fetch(base + "/api/health", { signal: AbortSignal.timeout(2000) }); if (response.ok) { ready = true; break; } } catch {}
      await new Promise((resolve) => setTimeout(resolve, 250));
    }
    assert(ready, `Server did not become ready: ${log}`);
    await test({ request, base, temporary, stop, restart });
    assert(!log.includes("Only plain objects can be passed"), "RSC schemas must serialize as plain objects");
    console.log(`PASS ${label}`);
  } catch (error) { console.error(log.slice(-6000)); throw error; } finally {
    await stop();
    for (const [name, contents] of generatedBackups) await writeFile(join(root, name), contents);
    await mkdir(join(root, "artifacts"), { recursive: true });
    await writeFile(join(root, "artifacts", `${label}-server.log`), log);
    await rm(temporary, { recursive: true, force: true });
  }
}
