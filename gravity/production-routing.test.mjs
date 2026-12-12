import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import test from 'node:test';
import {queue} from './queue.mjs';
import {createClaims} from './claims.mjs';
import {proposalRunner} from './runner.mjs';
import {createReview,latestReview} from './review.mjs';
import {PRODUCTION_ROLES,productionRouter,suggestProductionAssignment} from './production-routing.mjs';

const fixture = {
  // Verified exact read-only source: tggm PR #459, blob 7cbc675ffbb861a0382b578aba4ebd50b4de7868.
  // Only this QA handoff is routed; the earlier approval does not grant this test real operator dispatch.
  brief:{id:'vault-producer-scene', repository:'tggm803sc/tggm', commit:'cbe28563e13a8bd643dcf9b3e294921aa86a06a0',
    branch:'builder/hq-vault-producer-scene', paths:['world/docs/TGG-OPENING-CHAPTER-QA.md']},
  task:{key:'receipt-on-reload',role:'qa',paths:['world/docs/TGG-OPENING-CHAPTER-QA.md'],
    objective:'Propose acceptance for the existing Rome pitch, with no change to canon, doorway hours or economy.',
    checks:['Use normal game controls for the Vault pitch.', 'Verify exactly one $380 first payout survives Continue.']},
};
const origin = 'fixture-operator';
const memory = () => {let jobs=[];return {read:()=>jobs,write:v=>{jobs=v;}}; };
const review = next => createReview({jobId:next.id,repository:next.repository,decision:'approved',origin,now:10});

test('routes each production role with stable purpose and without submitting', () => {
  const roles=['director','supervisor','writer','art','audio','build','qa'];
  assert.deepEqual(Object.keys(PRODUCTION_ROLES),roles);
  const rows=roles.map(role=>suggestProductionAssignment({...fixture,task:{...fixture.task,role}}));
  assert.equal(new Set(rows.map(x=>x.id)).size,7);
  for (const x of rows) assert.ok(x.status==='suggested' && x.input && x.output);
  const id=suggestProductionAssignment(fixture).id;
  assert.equal(id,suggestProductionAssignment({...fixture,task:{...fixture.task,checks:[...fixture.task.checks].reverse()}}).id);
  assert.throws(()=>suggestProductionAssignment({...fixture,task:{...fixture.task,paths:['world/src/world/game/session.js']}}),/outside/);
  assert.throws(()=>suggestProductionAssignment({...fixture,brief:{...fixture.brief,branch:'main'}}),/Invalid/);
  assert.throws(()=>suggestProductionAssignment({...fixture,brief:{...fixture.brief,paths:['world/../package.json']}}),/explicit/);
});

test('Vault brief stays suggested until the exact operator review; actual Gravity receipt deduplicates', () => {
  const store=memory(), realQueue=queue(store,['tggm803sc/tggm']);
  const reviews=[];
  const router=productionRouter({queue:realQueue,enabled:true,operatorOrigin:origin,reviewFor:key=>latestReview(reviews,key)});
  const next=router.suggest(fixture);
  assert.equal(router.enqueue({...fixture,approval:{decision:'approved'}}).status,'blocked');
  assert.equal(store.read().length,0);
  reviews.unshift({...review(next),origin:'model'});
  assert.equal(router.enqueue(fixture).status,'blocked');
  reviews.unshift(review(next));
  const different={...fixture,task:{...fixture.task,objective:'Alter the Vault reward.'}};
  assert.equal(router.enqueue(different).status,'blocked');
  const result=router.enqueue(fixture);
  assert.equal(result.status,'submitted');
  assert.equal(result.executions,0);
  assert.equal(result.receipt.queueStatus,'queued');
  assert.equal(result.receipt.proposalOnly,true);
  const row=realQueue.status(result.receipt.jobId);
  assert.match(row.prompt,/cbe28563e13a8bd643dcf9b3e294921aa86a06a0/);
  assert.match(row.prompt,/proposal only/);
  assert.match(row.prompt,/\$380/);
  assert.equal(router.enqueue(fixture).receipt.jobId,result.receipt.jobId);
  assert.equal(store.read().length,1);
});

test('unavailable or mismatched queue never fabricates a receipt', () => {
  assert.equal(productionRouter().enqueue(fixture).status,'blocked');
  for(const stub of [
    {submit(){return {jobId:'bogus'};},status(){return null;}},
    {submit(){throw Error('timeout');},status(){}},
  ]) {
    const r=productionRouter({queue:stub,enabled:true,operatorOrigin:origin,reviewFor:()=>review(suggestProductionAssignment(fixture))}).enqueue(fixture);
    assert.equal(r.status,'blocked'); assert.ok(!r.receipt);
  }
});

test('1,200 synthetic scoped assignments: stable IDs, 1,100 queued, 100 blocked, no duplicate or enabled worker', async t => {
  const store=memory(), realQueue=queue(store,['tggm803sc/tggm']);
  const all=Array.from({length:1200},(_,i)=>({...fixture,task:{...fixture.task,key:'capacity-'+i,role:Object.keys(PRODUCTION_ROLES)[i%7]}}));
  const suggestions=all.map(suggestProductionAssignment);
  assert.equal(new Set(suggestions.map(x=>x.id)).size,1200);
  assert.deepEqual(all.map(suggestProductionAssignment).map(x=>x.id),suggestions.map(x=>x.id));
  const approvals=new Map(suggestions.slice(0,1100).map(row=>[row.id,review(row)]));
  const router=productionRouter({queue:realQueue,enabled:true,operatorOrigin:origin,reviewFor:key=>approvals.get(key.jobId)});
  const results=all.map(row=>router.enqueue(row));
  assert.equal(results.filter(x=>x.status==='blocked').length,100);
  assert.equal(results.filter(x=>x.status==='submitted'&&x.receipt.queueStatus==='queued').length,1100);
  assert.equal(store.read().length,1100);
  assert.equal(router.enqueue(all[0]).receipt.jobId,results[0].receipt.jobId);
  assert.equal(store.read().length,1100);
  assert.equal(store.read().filter(x=>x.status==='planning').length,0);
  const claims=createClaims(store,{now:()=>100,leaseMs:3000});
  let peak=0,running=0;
  const gates=[];
  const runner=proposalRunner(store,async ()=>{
    running++;peak=Math.max(peak,running);
    await new Promise(resolve=>gates.push(resolve));
    running--;return {execution:false,kind:'proposal',text:'Deterministic test. No model.'};
  },{concurrency:2,claims,workerId:'local-fixture'});
  const processing=runner.tick();
  assert.equal(running,2);
  await runner.tick();
  gates.forEach(resolve=>resolve());
  await processing;
  assert.equal(peak,2);
  assert.equal(store.read().filter(x=>x.status==='proposal-ready').length,2);
  assert.equal(store.read().filter(x=>x.status==='queued').length,1098);
  assert.equal(running,0);
  t.diagnostic('7 role definitions, 1200 fixture records, 1100 initially queued, 100 blocked, 0 deployed workers, 0 model calls; existing runner capped at 2 simultaneous synthetic proposals.');
});


test('operator stdin command exposes the Vault route without a queue, model, or execution', () => {
  const entry=fileURLToPath(new URL('./suggest-production.mjs',import.meta.url));
  const args={encoding:'utf8',input:JSON.stringify({...fixture,approval:{decision:'approved'}})};
  const program=spawnSync(process.execPath,[entry],args);
  assert.equal(program.status,0,program.stderr);
  const got=JSON.parse(program.stdout);
  assert.equal(got.status,'suggested');
  assert.equal(got.id,suggestProductionAssignment(fixture).id);
  assert.equal(got.role,'qa');
  assert.ok(!got.receipt);
  const refused=spawnSync(process.execPath,[entry],{...args,input:'{'});
  assert.equal(refused.status,1);
  assert.equal(refused.stdout,'');
});
