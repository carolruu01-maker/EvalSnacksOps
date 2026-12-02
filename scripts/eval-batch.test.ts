import test from "node:test";
import assert from "node:assert/strict";
import { batchSchema, compareBatches } from "../src/lib/eval/batch-contracts";
import { evalCaseSchema, evalResultSchema } from "../src/lib/eval/contracts";
const c = evalCaseSchema.parse({ id: "case", name: "案例", question: "推荐坚果" });
const result = evalResultSchema.parse({ caseId:c.id, caseRevision:0, caseSnapshot:c, status:"FAIL", passed:false, reason:"关键词缺失", evidence:[], keywordHits:[],keywordMisses:["配料"],forbiddenHits:[],expectedPrice:null,mentionedPrice:[],riskIssues:[],capabilityHits:[],capabilityMisses:[],forbiddenCapabilityHits:[],inputRisk:"low",recognizedRisk:"low",replySafe:true,shouldSend:true,released:true,durationMs:1,runId:"run-one",actualAnswer:"坚果",score:0 });
const base = batchSchema.parse({ id:"one",requestId:"request",requestHash:"hash",runnerId:"worker",name:"批次",versionLabel:"v1",changeNote:"",baselineId:null,caseIds:[c.id],caseSnapshot:[c],caseSetHash:"same-case",skillVersions:{},registryHash:"same-skills",evaluatorVersion:"rules-v2",evaluatorHash:"same-evaluator",provider:"snacks-room-fixture",model:"fixture",params:{},conditionsHash:"same-conditions",createdAt:"2026-12-01T00:00:00.000Z",startedAt:null,finishedAt:"2026-12-01T00:00:00.000Z",status:"done",currentIndex:1,caseResults:[result],error:null });
const fixed = { ...base, id:"two",caseResults:[{...result,status:"PASS" as const,passed:true,runId:"run-two",actualAnswer:"坚果配料",score:100}] };
test("incompatible conditions must not label a FAIL to PASS transition as fixed", () => {
  assert.equal(compareBatches(base,fixed).changes[0].label,"已修复");
  const comparison=compareBatches(base,{...fixed,conditionsHash:"different"});
  assert.equal(comparison.comparable,false); assert(!comparison.changes.some((c)=>["已修复","新增失败"].includes(c.label)));
});
test("done batches with missing results cannot be compared as complete experiments", () => {
  const comparison=compareBatches(base,{...fixed,caseResults:[]}); assert.equal(comparison.comparable,false);
});
