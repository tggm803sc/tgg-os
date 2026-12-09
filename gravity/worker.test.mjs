import test from 'node:test';
import assert from 'node:assert/strict';
import {workerClient} from './worker.mjs';
import {createDraft} from './task.mjs';
const draft=createDraft({id:'a',repository:'tggm803sc/tggm',prompt:'Fix game'});
test('requires HTTPS and authorization',()=>{
 assert.throws(()=>workerClient({origin:'http://example.com',token:'x'}));
 assert.throws(()=>workerClient({origin:'https://example.com',token:''}));
});
test('submits through transport and matches receipt',async()=>{
 const client=workerClient({origin:'https://example.com',token:'test',fetcher:async(url,opts)=>{
 assert.equal(url.pathname,'/v1/jobs');assert.equal(opts.redirect,'error');
 assert.equal(opts.headers.Authorization,'Bearer test');
 assert.equal(JSON.parse(opts.body).clientTaskId,'a');
 return {ok:true,json:async()=>({clientTaskId:'a',repository:draft.repository,jobId:'j'})};
 }});
 assert.equal((await client.submit(draft)).jobId,'j');
});
test('HTTP failure does not mark draft submitted',async()=>{
 const client=workerClient({origin:'https://example.com',token:'test',fetcher:async()=>({ok:false,status:503})});
 await assert.rejects(client.submit(draft),/503/);assert.equal(draft.status,'draft');
});

test('ambiguous job paths never reach transport',async()=>{let calls=0;const client=workerClient({origin:'https://example.com',token:'test',fetcher:async()=>{calls++;throw Error('unexpected')}});for(const id of ['..','.','a/b','%2e%2e'])await assert.rejects(client.status(id));assert.equal(calls,0);});
