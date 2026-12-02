import assert from "node:assert/strict";
import { withServer } from "./test-server.mjs";
await withServer("provider-empty",async({request})=>{
 for(const provider of ["openai-compatible","coze"]){
  const result=await request("/api/llm-config/test",{provider},{status:422});assert.equal(result.code,"PROVIDER_CONFIG_MISSING");assert(result.details.includes("LLM_MODEL"));
 }
 const state=await request("/api/llm-config");assert(state.environment.filter(e=>["OPENAI_API_KEY","OPENAI_BASE_URL","LLM_MODEL","COZE_API_TOKEN","COZE_CODING_API_KEY"].includes(e.name)).every(e=>!e.configured));
 assert.equal((await request("/api/llm-config/test",{provider:"snacks-room-fixture"})).status,"SUCCESS");
 console.log("PASS whitespace-only config rejected as missing, environment status consistent, fixture still succeeds");
},{production:true,env:{LLM_PROVIDER:"snacks-room-fixture",LLM_MODEL:"   ",OPENAI_API_KEY:"   ",OPENAI_BASE_URL:"   ",COZE_API_TOKEN:"   ",COZE_CODING_API_KEY:"   "}});
