import test from 'node:test';
import assert from 'node:assert/strict';
import {queue} from './queue.mjs';
import {makeServer} from './server.mjs';
const input={clientTaskId:'a',repository:'tggm803sc/tggm',prompt:'Fix game'};
function setup(){let jobs=[];const store={read:()=>jobs,write:x=>{jobs=x}};return {store,q:queue(store,[input.repository])};}
test('duplicate requests return same durable job',()=>{const {q,store}=setup();const a=q.submit(input);assert.equal(queue(store,[input.repository]).submit(input).jobId,a.jobId);assert.equal(store.read().length,1);assert.throws(()=>q.submit({...input,prompt:'different'}));});
test('repository scope enforced',()=>assert.throws(()=>setup().q.submit({...input,repository:'other/repo'})));
test('server requires token and reports queue only',async()=>{const {store}=setup();const token='x'.repeat(32);const s=makeServer({token,origin:'https://example.com',store,repositories:[input.repository]});await new Promise(r=>s.listen(0,'127.0.0.1',r));try{const url='http://127.0.0.1:'+s.address().port;assert.equal((await fetch(url+'/v1/health')).status,401);const headers={Authorization:'Bearer '+token,'Content-Type':'application/json'};assert.equal((await (await fetch(url+'/v1/health',{headers})).json()).execution,false);const a=await (await fetch(url+'/v1/jobs',{method:'POST',headers,body:JSON.stringify(input)})).json();assert.equal(a.status,'queued');assert.equal((await (await fetch(url+'/v1/jobs/'+a.jobId,{headers})).json()).jobId,a.jobId);}finally{await new Promise(r=>s.close(r));}});

test('configured planning is advertised without execution claims',async()=>{const {store}=setup();const token='x'.repeat(32);const s=makeServer({token,origin:'https://example.com',store,repositories:[input.repository],planning:true});await new Promise(r=>s.listen(0,'127.0.0.1',r));try{const result=await fetch('http://127.0.0.1:'+s.address().port+'/v1/health',{headers:{Authorization:'Bearer '+token}});assert.equal(result.status,200);const h=await result.json();assert.deepEqual(h.capabilities,['queue','proposal']);assert.equal(h.execution,false);}finally{await new Promise(r=>s.close(r));}});
