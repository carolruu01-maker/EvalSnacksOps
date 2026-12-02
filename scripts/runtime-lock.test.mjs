import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, readFile, unlink, rm } from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { runtimeLock } from "./runtime-lock.mjs";
test("releasing twice must not remove a later owner's runtime lock", async()=>{
 const temp=await mkdtemp(join(tmpdir(),"snackops-lock-"));const previous=process.env.SNACKOPS_DATA_DIR;process.env.SNACKOPS_DATA_DIR=temp;
 try {const release=await runtimeLock("first");await release();const second=await runtimeLock("second");await release();assert.equal(JSON.parse(await readFile(join(temp,".snackops-runtime.lock"),"utf8")).mode,"second");await second();}
 finally {if(previous===undefined)delete process.env.SNACKOPS_DATA_DIR;else process.env.SNACKOPS_DATA_DIR=previous;await rm(temp,{recursive:true,force:true});}
});
test("releasing a replaced lock must preserve the new owner's lock", async()=>{
 const temp=await mkdtemp(join(tmpdir(),"snackops-lock-"));const previous=process.env.SNACKOPS_DATA_DIR;process.env.SNACKOPS_DATA_DIR=temp;
 try {const release=await runtimeLock("first");await unlink(join(temp,".snackops-runtime.lock"));const second=await runtimeLock("second");await release();assert.equal(JSON.parse(await readFile(join(temp,".snackops-runtime.lock"),"utf8")).mode,"second");await second();}
 finally {if(previous===undefined)delete process.env.SNACKOPS_DATA_DIR;else process.env.SNACKOPS_DATA_DIR=previous;await rm(temp,{recursive:true,force:true});}
});
