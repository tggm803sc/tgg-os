import test from 'node:test';
import assert from 'node:assert/strict';
import {createDraft,applyReceipt,loadDrafts,saveDrafts} from './task.mjs';
const draft=()=>createDraft({id:'a',repository:'tggm803sc/tggm',prompt:'Fix game',now:1});
test('draft never implies execution',()=>assert.equal(draft().status,'draft'));
test('invalid repository rejected',()=>assert.throws(()=>createDraft({id:'a',repository:'../bad/path',prompt:'x'})));
test('receipt must match task and repository',()=>{
 assert.throws(()=>applyReceipt(draft(),{clientTaskId:'b',repository:'tggm803sc/tggm',jobId:'1'}));
 assert.equal(applyReceipt(draft(),{clientTaskId:'a',repository:'tggm803sc/tggm',jobId:'1'}).status,'submitted');
});
test('draft persistence and corruption refusal',()=>{
 const m=new Map(),s={getItem:k=>m.get(k)??null,setItem:(k,v)=>m.set(k,v)};
 saveDrafts(s,[draft()]);assert.deepEqual(loadDrafts(s),[draft()]);
 s.setItem('tgg.gravity.drafts.v1','bad');assert.throws(()=>loadDrafts(s));
});
