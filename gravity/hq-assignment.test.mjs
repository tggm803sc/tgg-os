import assert from 'node:assert/strict';
import test from 'node:test';
import {mkdtempSync,rmSync,statSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {approvedAssignment,assignmentRunner,reviewReadiness,sha256} from './hq-assignment.mjs';
import {approvalCli} from './hq-approve.mjs';
import {createHqGithub} from './hq-github.mjs';
import {privateAssignmentStore,watchApprovedAssignments} from './hq-assignment-store.mjs';

const base='1'.repeat(40), commit='2'.repeat(40), file='3'.repeat(40);
const repo='tggm803sc/tggm', path='world/docs/TGG-OPENING-CHAPTER-QA.md';
const original='# Existing QA guide\n\nDo not confuse browser emulation and physical device checks.\n';
const improved=original+'\nRecord the tested commit alongside each result.\n';
function input(id='qa-doc-pilot',content=improved){
  return {operator:'local-operator',manifest:{schema:1,id,repo,branch:'builder/hq-'+id,baseCommit:base,paths:[path],
    acceptance:['Pass the bounded Markdown document check on the approved bytes.'],requires:[],status:'operator-review-started',
    actions:{execute:false,write:false,merge:false,release:false}},
  patch:{path,content,beforeSha256:sha256(original),afterSha256:sha256(content)}};
}
function memory(){
  let rows=[];
  return fn=>fn({read:()=>structuredClone(rows),write:next=>{rows=structuredClone(next);}});
}
function fixture(){
  const calls=[], refs=new Map([['main',base]]);
  let body=original;
  const fetcher=async(url,opt)=>{
    const parsed=new URL(url);
    assert.equal(parsed.origin,'https://api.github.com');
    const p=decodeURIComponent(parsed.pathname).replace('/repos/'+repo,'');
    const data=opt.body?JSON.parse(opt.body):null;
    calls.push({p,method:opt.method,data});
    const response=(v,status=200)=>new Response(JSON.stringify(v),{status});
    if(p.startsWith('/git/ref/heads/')){
      const sha=refs.get(p.slice('/git/ref/heads/'.length));
      return sha?response({object:{sha}}):response({},404);
    }
    if(p==='/git/refs'){
      assert.equal(data.sha,base);assert.ok(data.ref.startsWith('refs/heads/builder/hq-'));
      refs.set(data.ref.slice(11),base);
      return response({ref:data.ref,object:{sha:base}},201);
    }
    if(p==='/contents/'+path){
      if(opt.method==='PUT'){
        assert.equal(data.sha,file); assert.equal(refs.get(data.branch),base);
        body=Buffer.from(data.content,'base64').toString('utf8');refs.set(data.branch,commit);
        return response({commit:{sha:commit}});
      }
      const ref=parsed.searchParams.get('ref');
      return response({type:'file',sha:file,encoding:'base64',content:Buffer.from(ref===commit?body:original).toString('base64')});
    }
    if(p==='/commits/'+commit)return response({sha:commit,parents:[{sha:base}],files:[{filename:path,status:'modified'}]});
    if(p==='/pulls'){
      assert.equal(data.draft,true);assert.equal(data.base,'main');assert.equal(refs.get(data.head),commit);
      return response({draft:true,head:{sha:commit},html_url:'https://github.com/'+repo+'/pull/999'},201);
    }
    throw Error('Unexpected request '+p);
  };
  return {calls,refs,host:createHqGithub({token:'fixture-only-fake-credential',fetcher})};
}

test('approved assignment flows into Builder, fixed check, scoped commit and draft fixture; independent failure drained first',async()=>{
  const {host,calls}=fixture(), withStore=memory();
  const first=assignmentRunner({withStore,host});
  first.approve(input('bad-doc','# Bad heading\n<script>no</script>\n'));
  const ok=input();
  first.approve(ok);
  const bad=(await first.tick());assert.equal(bad.status,'blocked');assert.equal(bad.reason,'approved-check-failed');
  assert.equal(calls.filter(c=>c.method!=='GET').length,0);
  // Recreate the worker from the same durable interface before the independent job.
  const second=assignmentRunner({withStore,host});
  const good=await second.tick();assert.equal(good.status,'draft-ready');assert.equal(good.commit,commit);
  assert.deepEqual(calls.filter(c=>c.method!=='GET').map(c=>c.p),['/git/refs','/contents/'+path,'/pulls']);
  const receipt=second.status(ok.manifest.id);assert.equal(receipt.check.passed,true);
  assert.equal(receipt.afterSha256,sha256(improved));
  assert.ok(!JSON.stringify(receipt).includes(improved));assert.equal(receipt.merge,false);
  assert.equal((await second.tick()),null);
  assert.throws(()=>second.approve(input(ok.manifest.id,original+'different\n')),/approval-id-conflict/);
});

test('review-only row, arbitrary tools, protected branch, alternate hashes and workflow paths are refused',()=>{
  for(const bad of [
    o=>{o.manifest.status='ready-for-operator-review';},
    o=>{o.manifest.branch='main';},
    o=>{o.manifest.paths=['.github/workflows/deploy.yml'];},
    o=>{o.manifest.actions.execute=true;},
    o=>{o.patch.commands=['any'];},
    o=>{o.patch.afterSha256=base;},
    o=>{o.manifest.repo='other/private';},
  ]){const x=input();bad(x);assert.throws(()=>approvedAssignment(x));}
});

test('lease excludes concurrent workers; expired external attempt is blocked, next independent job proceeds',async()=>{
  let clock=1;const withStore=memory(), fix=fixture();
  let release;const blocked=new Promise(r=>{release=r;});
  const first=assignmentRunner({withStore,host:{...fix.host,base:()=>blocked},now:()=>clock,workerId:'first'});
  const second=assignmentRunner({withStore,host:fix.host,now:()=>clock,workerId:'second'});
  first.approve(input('expired-job'));first.approve(input('other-job'));
  const running=first.tick();await Promise.resolve();assert.equal(await second.tick(),null);
  clock+=120001;
  const done=await second.tick();assert.equal(done.status,'draft-ready');
  assert.equal(first.status('expired-job').reason,'interrupted-check-branch-and-draft');
  release(base);await assert.rejects(running,/lease-lost/);
});

test('main drift, preexisting working branch and unresolved dependencies do not open a draft',async()=>{
  const {host,calls,refs}=fixture();const runner=assignmentRunner({withStore:memory(),host});
  const need=input('needs-receipt');need.manifest.requires=['unreleased-job'];
  assert.equal(runner.approve(need).status,'blocked');
  runner.approve(input('stale-base'));refs.set('main',commit);
  assert.equal((await runner.tick()).reason,'approved-main-sha-no-longer-current');
  refs.set('main',base);runner.approve(input('existing-branch'));refs.set('builder/hq-existing-branch',commit);
  assert.equal((await runner.tick()).reason,'branch-already-exists-review-required');
  assert.equal(calls.filter(c=>c.method!=='GET').length,0);
});

test('routine decision requires policy, verified protection and exact-head required successes, never self-approves or merges',()=>{
  const row={status:'draft-ready',commit,repo,path,afterSha256:sha256(improved),check:{passed:true,sha256:sha256(improved)}};
  const cfg={row,head:commit,policy:{repo,path,check:'markdown-doc/v1',routine:true,requiredChecks:['ci/test'],independentGates:[]},
    protection:{verified:true,applies:true,base:'main'},required:['ci/test'],checks:[{id:'ci/test',sha:commit,status:'success'}]};
  assert.deepEqual(reviewReadiness(cfg),{decision:'routine-ready-for-review',reason:'tested-and-protected',autoApprove:false,merge:false});
  for(const [supplied,reason] of [
    [{head:base},'exact-head-not-tested'],
    [{checks:[{id:'ci/test',sha:base,status:'success'}]},'required-checks-not-passed'],
    [{checks:[{id:'ci/test',sha:commit,status:'skipped'}]},'required-checks-not-passed'],
    [{required:['pretend/test']},'required-checks-not-passed'],
    [{policy:null},'routine-not-preapproved'],
    [{protection:{verified:false}},'branch-protection-unverified'],
    [{protection:{...cfg.protection,reviewerRequired:true}},'independent-gate-required'],
    [{gates:[{kind:'physical-device',status:'pending'}]},'independent-gate-required'],
    [{gates:[{kind:'visual',status:'missing'}]},'independent-gate-required'],
    [{policy:{...cfg.policy,independentGates:['security']}},'independent-gate-required'],
  ])assert.equal(reviewReadiness({...cfg,...supplied}).reason,reason);
});

test('private durable approval wakes existing worker and receipt survives restart',async()=>{
  const folder=mkdtempSync(join(tmpdir(),'tgg-hq-assignment-'));const filename=join(folder,'queue.json');
  const {host}=fixture(), withStore=privateAssignmentStore(filename);
  const operator=assignmentRunner({withStore});
  const worker=assignmentRunner({withStore,host});
  const stop=watchApprovedAssignments(filename,worker);
  try{
    operator.approve(input());
    await new Promise((resolve,reject)=>{
      const begin=Date.now(),t=setInterval(()=>{
        if(operator.status('qa-doc-pilot')?.status==='draft-ready'){clearInterval(t);resolve();}
        else if(Date.now()-begin>3500){clearInterval(t);reject(Error('wake timed out'));}
      },15);
    });
    assert.equal(assignmentRunner({withStore}).status('qa-doc-pilot').commit,commit);
    if(process.platform!=='win32')assert.equal(statSync(filename).mode&0o777,0o600);
  }finally{stop();rmSync(folder,{force:true,recursive:true});}
});

test('same confirmed handoff observation deduplicates across worker restart',async()=>{
  const seed=fixture(), withStore=memory();
  const readEvidence=async(_repo,path)=>path.includes('/check-runs?')?{total_count:1,check_runs:[
    {id:1,name:'Gravity fixture',head_sha:commit,status:'completed',conclusion:'success'},
  ]}:{number:999,draft:true,state:'open',head:{sha:commit,ref:'builder/hq-qa-doc-pilot',repo:{full_name:repo}},
    base:{ref:'main',repo:{full_name:repo}}};
  const host={...seed.host,readEvidence};
  const worker=assignmentRunner({withStore,host,now:()=>100});
  worker.approve(input());await worker.tick();
  assert.equal((await worker.observe('qa-doc-pilot')).changed,true);
  const again=assignmentRunner({withStore,host,now:()=>200});
  assert.equal((await again.observe('qa-doc-pilot')).changed,false);
  assert.equal(again.status('qa-doc-pilot').handoff.observedAt,100);
  assert.equal(seed.calls.filter(c=>c.method!=='GET').length,3);
});

test('operator verifier CLI reuses actual approved fixture and does not write receipts',async()=>{
  const seeded=fixture(), store=memory();
  const worker=assignmentRunner({withStore:store,host:seeded.host});
  worker.approve(input());await worker.tick();
  let writes=0,checkState='success',checkHead=commit,offline=false;
  const env={TGG_HQ_APPROVAL_STORE:'/fixture-private',TGG_HQ_GITHUB_TOKEN:'fake-fixture-token'};
  const opts={
    makeStore:()=>fn=>store(s=>fn({...s,write(rows){writes++;s.write(rows);}})),
    makeHost:()=>({readEvidence:async(_repo,tail)=>{
      if(offline)throw Error('untrusted raw error');
      if(tail.startsWith('/pulls/'))return {number:999,draft:true,state:'open',head:{sha:checkHead,ref:'builder/hq-qa-doc-pilot',repo:{full_name:repo}},base:{ref:'main',repo:{full_name:repo}}};
      return {total_count:1,check_runs:[{id:273,name:'Exact app check',app:{id:101},head_sha:commit,status:'completed',conclusion:checkState}]};
    }}),
    readPolicy:()=>JSON.stringify({schema:1,repo,base:'main',physicalAndroidRequired:true,requiredChecks:[{name:'Exact app check',appId:101}]}),
  };
  const verify=()=>approvalCli(['verify','qa-doc-pilot','fixture.json'],env,opts);
  assert.equal((await approvalCli(['verify','qa-doc-pilot'],env,opts)).checks.status,'unknown');
  const all=await verify();assert.equal(all.checks.status,'verified');assert.equal(all.device.status,'unknown');assert.equal(all.canMerge,false);
  checkState='failure';assert.equal((await verify()).checks.status,'blocked');
  checkHead=base;assert.equal((await verify()).pr.status,'blocked');
  offline=true;
  const missing=await verify();assert.equal(missing.pr.reason,'github-evidence-unavailable');
  assert.ok(!JSON.stringify(missing).includes('untrusted raw error'));assert.equal(writes,0);
});
