import test from 'node:test';
import assert from 'node:assert/strict';
import {reviewBuilder} from './review-build.mjs';
test('unapproved repository never reaches model',async()=>{
 let calls=0;
 const build=reviewBuilder(new Map(),{model:'local',fetcher:async()=>{calls++;}});
 await assert.rejects(build({repository:'other/repo',prompt:'edit'}),/No approved build scope/);
 assert.equal(calls,0);
});
