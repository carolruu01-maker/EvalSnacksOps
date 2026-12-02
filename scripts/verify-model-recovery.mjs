import assert from "node:assert/strict";
import { withServer } from "./test-server.mjs";
await withServer("model-recovery", async ({ request }) => {
  const state = await request("/api/llm-config");
  assert.equal(state.active, null);
  assert.equal(state.activeError.code, "PROVIDER_INVALID");
  const page = await request("/models"); assert(page.includes("配置错误"));
  const failed = await request("/api/llm-config/test", {}, { status: 422 });
  assert.equal(failed.code, "PROVIDER_INVALID");
  const recovered = await request("/api/llm-config/switch", { provider: "snacks-room-fixture", model: "", expectedRevision: state.config.revision });
  assert.equal(recovered.active.name, "snacks-room-fixture"); assert.equal(recovered.activeError, null);
  assert.equal((await request("/api/llm-config/test", {})).status, "SUCCESS");
  assert.equal((await request("/api/runs", { input: "推荐坚果" }, { status: 201 })).status, "SUCCESS");
  console.log("PASS invalid environment remains explicit; management page can recover with persisted provider switch");
}, { production: true, env: { LLM_PROVIDER: "misspelled-provider" } });
