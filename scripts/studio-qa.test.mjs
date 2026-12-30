import test from 'node:test';
import assert from 'node:assert/strict';
import {EventEmitter} from 'node:events';
import {mkdtemp,writeFile,rm} from 'node:fs/promises';
import net from 'node:net';
import path from 'node:path';
import {tmpdir} from 'node:os';
import {QA_IDS,QA_ORIGIN,createQaController,summarizeReport,validateQaConfig} from './studio-qa.mjs';
import {createStudioServer,validateConfig} from './studio-local.mjs';
const cfg={root:path.resolve('/mock/world'),evidenceRoot:path.resolve('/mock/receipt'),chrome:path.resolve('/mock/chrome')};
const clean=()=>({release:'v6',results:QA_IDS.map(scenario=>({scenario,status:'pass',checks:['actual checkpoint restored','normal save untouched'],errors:[],private:'do not disclose'}))});
const tick=()=>new Promise(r=>setImmediate(r));
function drivers(report=clean()){
 const child=new EventEmitter();const launches=[];let stops=0;
 return {child,launches,get stops(){return stops;},verify:async()=>({runner:'fixed-runner.mjs',outRoot:cfg.evidenceRoot,chrome:cfg.chrome}),launch:x=>(launches.push(x),child),load:async()=>report,stop:()=>{stops++;child.emit('close',1);}};
}
test('report must contain all six unique verified disposable scenarios',()=>{
 assert.equal(summarizeReport(clean()).passed,true);
 for(const mutate of [r=>r.results.pop(),r=>r.results[0].checks.pop(),r=>r.results[0].errors.push('error'),r=>r.results[0].status='fail',r=>r.runnerError='failure']){
  const r=clean();mutate(r);assert.equal(summarizeReport(r).passed,false);
 }
 const r=clean();r.results[0].scenario='unknown';assert.throws(()=>summarizeReport(r));assert.ok(!JSON.stringify(summarizeReport(clean())).includes('do not disclose'));
 assert.throws(()=>validateQaConfig({...cfg,origin:'http://example.com'}));assert.equal(QA_ORIGIN,'http://127.0.0.1:48772');
});
test('exact one job, fixed runner and fresh output; verified receipt required',async()=>{
 const d=drivers(),q=createQaController(cfg,d);assert.equal(await q.start(),true);assert.equal(await q.start(),false);assert.equal(d.launches.length,1);assert.equal(d.launches[0].runner,'fixed-runner.mjs');assert.match(d.launches[0].out,/run-[0-9a-f-]+$/);d.child.emit('close',0);await tick();assert.equal(q.status().job.status,'passed');assert.equal(q.status().job.checks.length,6);assert.ok(!JSON.stringify(q.status()).includes('do not disclose'));
});
test('cancel and timeout only stop active job; no automatic retries',async()=>{
 let d=drivers(),q=createQaController(cfg,d);await q.start();assert.equal(q.cancel(),true);await tick();assert.equal(d.stops,1);assert.equal(q.status().job.status,'cancelled');assert.equal(q.cancel(),false);
 d=drivers();q=createQaController(cfg,{...d,timeout:10});await q.start();await new Promise(r=>setTimeout(r,30));assert.equal(q.status().job.status,'timeout');assert.equal(d.launches.length,1);
});
test('unverified runner cannot launch; disabled controller rejects start',async()=>{
 assert.equal(await createQaController(undefined).start(),false);
 const d=drivers(),q=createQaController(cfg,{...d,verify:async()=>{throw Error('private path');}});await q.start();assert.equal(d.launches.length,0);assert.equal(q.status().job.status,'failed');assert.ok(!JSON.stringify(q.status()).includes('private path'));
});
test('HTTP dispatch requires exact same origin, per-process token, empty body, fixed route',async()=>{
 const reserve=net.createServer();await new Promise(r=>reserve.listen(0,'127.0.0.1',r));const port=reserve.address().port;await new Promise(r=>reserve.close(r));
 const dir=await mkdtemp(path.join(tmpdir(),'tgg-qa-'));await writeFile(path.join(dir,'index.html'),'fixture');
 const d=drivers(),q=createQaController(cfg,d),server=createStudioServer({config:validateConfig({schema:1,services:[],qa:cfg}),dist:dir,port,qaController:q});
 await new Promise(r=>server.listen(port,'127.0.0.1',r));const o='http://127.0.0.1:'+port;
 try{
  const token=(await(await fetch(o+'/studio-local/qa.json')).json()).token;
  const good={Origin:o,'Sec-Fetch-Site':'same-origin','X-Studio-QA-Token':token};
  for(const [route,opts,status] of [
   ['qa/start',{method:'POST'},403],
   ['qa/start',{method:'POST',headers:{...good,Origin:'https://external.example'}},403],
   ['qa/start',{method:'POST',headers:{...good,'X-Studio-QA-Token':'wrong'}},403],
   ['qa/start',{method:'POST',headers:good,body:'wrong'},403],
   ['qa/start?cmd=foo',{method:'POST',headers:good},403],
   ['qa/start',{method:'GET',headers:good},405],
   ['qa/anything',{method:'POST',headers:good},405],
  ])assert.equal((await fetch(o+'/studio-local/'+route,opts)).status,status);
  assert.equal(d.launches.length,0);assert.equal((await fetch(o+'/studio-local/qa/start',{method:'POST',headers:good})).status,202);
  assert.equal((await fetch(o+'/studio-local/qa/start',{method:'POST',headers:good})).status,409);
  assert.equal((await fetch(o+'/studio-local/qa/cancel',{method:'POST',headers:good})).status,202);await tick();assert.equal(d.stops,1);
 }finally{await new Promise(r=>server.close(r));await rm(dir,{recursive:true,force:true});}
});
