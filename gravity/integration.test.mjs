import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {makeServer,fileStore} from './server.mjs';
import {proposalRunner} from './runner.mjs';
test('HTTP assignment survives worker restart and returns a proposal',async()=>{
 const dir=await mkdtemp(join(tmpdir(),'gravity-test-'));
 const path=join(dir,'jobs.json'),token='x'.repeat(32),repository='tggm803sc/tggm';
 const server=makeServer({token,origin:'https://example.com',store:fileStore(path),repositories:[repository]});
 try{
 await new Promise(r=>server.listen(0,'127.0.0.1',r));
 const base='http://127.0.0.1:'+server.address().port;
 const headers={Authorization:'Bearer '+token,'Content-Type':'application/json'};
 const input={clientTaskId:'integration',repository,prompt:'Inspect game'};
 const submit=async()=>{const r=await fetch(base+'/v1/jobs',{method:'POST',headers,body:JSON.stringify(input)});assert.equal(r.status,200);return r.json();};
 const first=await submit();
 const runner=proposalRunner(fileStore(path),async()=>({kind:'proposal',plan:'Inspect tests',execution:false}));
 runner.recover();await runner.tick();
 assert.equal((await submit()).jobId,first.jobId);
 const response=await fetch(base+'/v1/jobs/'+first.jobId,{headers});
 const job=await response.json();assert.equal(job.status,'proposal-ready');assert.equal(job.proposal.execution,false);assert.equal(job.proposal.plan,'Inspect tests');
 assert.equal(fileStore(path).read().length,1);
 }finally{await new Promise(r=>server.close(r));await rm(dir,{recursive:true,force:true});}
});
