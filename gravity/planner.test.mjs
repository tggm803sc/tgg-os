import test from 'node:test';
import assert from 'node:assert/strict';
import {planJob} from './planner.mjs';
test('local model produces proposal, not execution',async()=>{const result=await planJob({repository:'a/b',prompt:'fix'},{model:'local',fetcher:async(url,opts)=>{assert.equal(url,'http://127.0.0.1:11434/api/chat');assert.equal(opts.redirect,'error');return {ok:true,json:async()=>({message:{content:'Inspect tests'}})}}});assert.equal(result.execution,false);assert.equal(result.plan,'Inspect tests');});
test('unconfigured and unavailable models fail explicitly',async()=>{await assert.rejects(planJob({},{}));await assert.rejects(planJob({},{model:'local',fetcher:async()=>({ok:false})}));});
