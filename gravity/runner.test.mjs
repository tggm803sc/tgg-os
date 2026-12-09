import test from 'node:test';
import assert from 'node:assert/strict';
import {proposalRunner} from './runner.mjs';
test('recovers interrupted proposals and processes bounded batches',async()=>{let jobs=[{jobId:'a',status:'planning'},{jobId:'b',status:'queued'},{jobId:'c',status:'queued'}];const store={read:()=>jobs,write:x=>jobs=x};const r=proposalRunner(store,async()=>({kind:'proposal',execution:false}));r.recover();await r.tick();assert.deepEqual(jobs.map(j=>j.status),['proposal-ready','proposal-ready','queued']);await r.tick();assert.equal(jobs[2].status,'proposal-ready');});
test('planner failure is not success',async()=>{let jobs=[{jobId:'a',status:'queued'}];const r=proposalRunner({read:()=>jobs,write:x=>jobs=x},async()=>{throw Error('offline')});await r.tick();assert.equal(jobs[0].status,'planning-failed');});

test('worker refuses unsupported execution claims',async()=>{let jobs=[{jobId:'a',status:'queued'}];const r=proposalRunner({read:()=>jobs,write:x=>jobs=x},async()=>({kind:'proposal',execution:true}));await r.tick();assert.equal(jobs[0].status,'planning-failed');assert.equal(jobs[0].proposal,undefined);});
