import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import net from 'node:net';
import {mkdtemp,writeFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {commandArgs,SMOKE_PROMPT,smokeEvidence,validateEngineeringConfig,createEngineeringController} from './studio-engineering.mjs';
import {createStudioServer,validateConfig} from './studio-local.mjs';
const cfg={codexJs:path.resolve('/mock/codex.js'),workRoot:path.resolve('/mock/jobs')};
const events=[{type:'item.completed',item:{type:'command_execution',exit_code:0,command:'node --test arithmetic.test.mjs'}},{type:'turn.completed'}];
test('fixed command includes sandbox, normal approval reviewer, no connectors or external workspace',()=>{
 const args=commandArgs(cfg.codexJs,cfg.workRoot);
 for(const x of ['--no-daemon','--ignore-user-config','workspace-write','auto-review','on-request','--no-subagents','--no-read-memories','disabled','sandbox_workspace_write.network_access=false'])assert.ok(args.includes(x));
 assert.equal(args.at(-1),SMOKE_PROMPT);assert.ok(!args.some(x=>/danger-full-access|dangerously-bypass|--add-dir|--trust/.test(x)));
 assert.throws(()=>validateEngineeringConfig({...cfg,command:'anything'}));
});
test('real test command and completed turn required',()=>{
 assert.equal(smokeEvidence(events),true);assert.equal(smokeEvidence(events.slice(0,1)),false);assert.equal(smokeEvidence([{type:'turn.completed'}]),false);
});
const wait=ms=>new Promise(r=>setTimeout(r,ms));
async function settled(q){for(let i=0;i<50;i++){const j=q.status().job;if(!['running','stopping'].includes(j.status))return j;await wait(5);}throw Error('Not settled');}
function fake({code=0,inspect=true,blocked=false}={}){
 let count=0;return {get count(){return count;},prepare:async(c,id)=>({cli:c.codexJs,workspace:path.join(c.workRoot,id)}),execute:async(v,signal)=>{count++;if(blocked)await new Promise((resolve,reject)=>{signal.addEventListener('abort',()=>reject(Error('cancelled')),{once:true});});return {code,events};},inspect:async()=>inspect};
}
test('single isolated job; both independent source inspection and actual test evidence needed',async()=>{
 const d=fake(),q=createEngineeringController(cfg,d);assert.equal(q.begin(),true);assert.equal(q.begin(),false);assert.equal((await settled(q)).status,'passed');assert.equal(d.count,1);
 for(const op of [{code:1},{inspect:false}]){const q=createEngineeringController(cfg,fake(op));q.begin();assert.equal((await settled(q)).status,'failed');}
});
test('cancel prevents retries and closes only owned job',async()=>{
 const d=fake({blocked:true}),q=createEngineeringController(cfg,d);q.begin();for(let i=0;i<20&&!d.count;i++)await wait(5);assert.equal(q.cancel(),true);assert.equal((await settled(q)).status,'cancelled');assert.equal(d.count,1);
});
test('HTTP fixed operation requires same-origin token and empty body; blocks concurrent QA',async()=>{
 const reserve=net.createServer();await new Promise(r=>reserve.listen(0,'127.0.0.1',r));const port=reserve.address().port;await new Promise(r=>reserve.close(r));const dir=await mkdtemp(path.join(tmpdir(),'tgg-eng-'));await writeFile(path.join(dir,'index.html'),'test');
 let qaBusy=true,starts=0;const qa={status:()=>({job:{status:qaBusy?'running':'idle'}}),authorize:x=>x==='qa-token',start:()=>{starts++;return true;},cancel:()=>false};const d=fake({blocked:true}),q=createEngineeringController(cfg,d);
 const server=createStudioServer({config:validateConfig({schema:1,services:[],engineering:cfg}),dist:dir,port,qaController:qa,engineeringController:q});await new Promise(r=>server.listen(port,'127.0.0.1',r));const o='http://127.0.0.1:'+port;
 try{const token=(await(await fetch(o+'/studio-local/engineering.json')).json()).token,h={Origin:o,'Sec-Fetch-Site':'same-origin','X-Studio-Engineering-Token':token};
 assert.equal((await fetch(o+'/studio-local/engineering/start',{method:'POST'})).status,403);
 assert.equal((await fetch(o+'/studio-local/engineering/start',{method:'POST',headers:h,body:'arbitrary'})).status,403);
 assert.equal((await fetch(o+'/studio-local/engineering/start?cmd=other',{method:'POST',headers:h})).status,403);
 assert.equal((await fetch(o+'/studio-local/engineering/run',{method:'POST',headers:h})).status,405);
 assert.equal((await fetch(o+'/studio-local/engineering/start',{method:'POST',headers:h})).status,409);
 qaBusy=false;assert.equal((await fetch(o+'/studio-local/engineering/start',{method:'POST',headers:h})).status,202);
 assert.equal((await fetch(o+'/studio-local/qa/start',{method:'POST',headers:{Origin:o,'Sec-Fetch-Site':'same-origin','X-Studio-QA-Token':'qa-token'}})).status,409);assert.equal(starts,0);
 assert.equal((await fetch(o+'/studio-local/engineering/cancel',{method:'POST',headers:h})).status,202);assert.equal((await settled(q)).status,'cancelled');
 }finally{await new Promise(r=>server.close(r));await rm(dir,{recursive:true,force:true});}
});
