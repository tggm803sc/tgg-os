import {createHash} from 'node:crypto';
import {applyPatch,createJob} from './builder.mjs';
import {claimBuilderJob,forgeContentsPort} from './builder-repo.mjs';
import {createClaims} from './claims.mjs';

import {verifyHandoff} from './hq-verifier.mjs';
import {observeHandoff} from './hq-handoff.mjs';

const ID=/^[a-z0-9][a-z0-9-]{2,53}$/;
const COMMIT=/^[a-f0-9]{40}$/;
const DIGEST=/^[a-f0-9]{64}$/;
const DOCS=new Map([
  ['tggm803sc/tggm',/^world\/docs\/[A-Za-z0-9][A-Za-z0-9_-]{0,99}\.md$/],
  ['tggm803sc/tgg-os',/^docs\/[A-Za-z0-9][A-Za-z0-9_-]{0,99}\.md$/],
]);
const STATUS='operator-review-started';
const CHECK='markdown-doc/v1';
const fail=(code)=>Object.assign(new Error(code),{code});
export const sha256=(s)=>createHash('sha256').update(s).digest('hex');

/** Convert a reviewed #424 manifest, never a model prompt, to a sealed local approval. */
export function approvedAssignment({manifest,patch,operator}={}) {
  if(typeof operator!=='string'||!/^[A-Za-z0-9_.-]{1,64}$/.test(operator))throw fail('operator-required');
  const m=manifest??{};
  if(m.schema!==1||m.status!==STATUS||!ID.test(m.id??'')||!DOCS.has(m.repo)||
     m.branch!=='builder/hq-'+m.id||!COMMIT.test(m.baseCommit??'')||
     !Array.isArray(m.paths)||m.paths.length!==1||!DOCS.get(m.repo).test(m.paths[0])||
     !Array.isArray(m.requires)||m.requires.length>12||m.requires.some(x=>!ID.test(x)||x===m.id)||
     m.actions?.execute!==false||m.actions?.write!==false||m.actions?.merge!==false||
     m.actions?.release!==false) throw fail('review-manifest-not-eligible');
  if(!Array.isArray(m.acceptance)||m.acceptance.length!==1||
     m.acceptance[0]!=='Pass the bounded Markdown document check on the approved bytes.') throw fail('manual-acceptance-required');
  const path=m.paths[0];
  if(!patch||Object.keys(patch).sort().join(',')!=='afterSha256,beforeSha256,content,path'||
     path!==patch.path||!DIGEST.test(patch.beforeSha256??'')||!DIGEST.test(patch.afterSha256??'')||
     patch.beforeSha256===patch.afterSha256||typeof patch.content!=='string'||
     Buffer.byteLength(patch.content)>48*1024||patch.afterSha256!==sha256(patch.content))throw fail('approved-bytes-invalid');
  const job={id:m.id,repo:m.repo,branch:m.branch,baseCommit:m.baseCommit,path,dependsOn:[...new Set(m.requires)].sort(),
    check:CHECK,operator,patch:{before:patch.beforeSha256,after:patch.afterSha256,content:patch.content}};
  return {...job,approval:sha256(JSON.stringify(job))};
}

/** Fixed data-only test; no package hooks, shells, model/computer tools or network. */
export function checkDocument(text){
  if(typeof text!=='string')return {id:CHECK,passed:false,checks:[]};
  const checks=[
    ['bounded-utf8',typeof text==='string'&&Buffer.byteLength(text)<=48*1024&&Buffer.from(text).toString('utf8')===text],
    ['top-heading',/^# [^\n\r]{3,180}(?:\r?\n)/.test(text)],
    ['final-newline',text.endsWith('\n')],
    ['no-conflict-or-control',!/(^|\n)(?:<<<<<<<|=======|>>>>>>>)(?:\s|$)|[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/.test(text)],
    ['no-active-html',!/<\s*\/?\s*(?:script|iframe|object|embed|style)\b/i.test(text)],
  ];
  return {id:CHECK,passed:checks.every(([,ok])=>ok),checks:checks.map(([id,passed])=>({id,passed})),sha256:sha256(text)};
}

/** An exact-head routine advisory only. There is no approving reviewer API or merge action. */
export function reviewReadiness({row,head,required,checks,policy,protection,gates=[]}={}) {
  const hold=reason=>({decision:'hold',reason,autoApprove:false,merge:false});
  if(row?.status!=='draft-ready'||row?.commit!==head||!COMMIT.test(head??''))return hold('exact-head-not-tested');
  if(row.check?.passed!==true||row.check.sha256!==row.afterSha256)return hold('approved-check-not-passed');
  if(!policy||policy.repo!==row.repo||policy.path!==row.path||policy.check!==CHECK||policy.routine!==true)return hold('routine-not-preapproved');
  if(protection?.verified!==true||protection?.applies!==true||protection?.base!=='main')return hold('branch-protection-unverified');
  if(protection.reviewerRequired||!Array.isArray(policy.independentGates)||
     policy.independentGates.some(kind=>!gates.some(g=>g.kind===kind&&g.sha===head&&g.status==='passed'))||
     gates.some(g=>['reviewer','security','visual','physical-device'].includes(g.kind)&&(g.sha!==head||g.status!=='passed')))
    return hold('independent-gate-required');
  if(!Array.isArray(required)||!required.length||!Array.isArray(policy.requiredChecks)||!policy.requiredChecks.length||
     policy.requiredChecks.some(id=>!required.includes(id))||required.some(id=>!checks?.some(c=>c.id===id&&c.sha===head&&c.status==='success')))
    return hold('required-checks-not-passed');
  return {decision:'routine-ready-for-review',reason:'tested-and-protected',autoApprove:false,merge:false};
}

const admissible=(job)=>!job.dependsOn.length; // Dependencies need an independent accepted/released receipt, not a draft.
const MAX_ATTEMPT=1;
export function assignmentRunner({withStore,host,now=Date.now,workerId='hq-scoped-builder'}={}) {
  let active=false;
  function add(sealed){
    return withStore(store=>{
      const rows=store.read();
      const same=rows.find(j=>j.jobId===sealed.id);
      if(same){if(same.intent.approval!==sealed.approval)throw fail('approval-id-conflict');return same;}
      const row={jobId:sealed.id,status:admissible(sealed)?'queued':'blocked',intent:sealed,attempts:0,
        ...(!admissible(sealed)?{reason:'dependency-receipt-required'}:{}),createdAt:now()};
      store.write([...rows,row]);return row;
    });
  }
  function set(id,change,live=false){
    return withStore(store=>{
      const rows=store.read(),old=rows.find(j=>j.jobId===id);
      if(!old||(live&&(old.claimedBy!==workerId||old.claimExpiresAt<=now()||old.status!=='claimed')))throw fail('lease-not-live');
      const row={...old,...change};store.write(rows.map(j=>j.jobId===id?row:j));return row;
    });
  }
  function take(){
    return withStore(store=>{
      const claims=createClaims(store,{now,leaseMs:120000});
      // An interrupted external write cannot be safely assumed absent.
      // Stop any started attempt on lease expiry; leave every independent job eligible.
      const previous=store.read();
      const rows=previous.map(j=>j.status==='claimed'&&j.claimExpiresAt<=now()
        ?{...j,status:'blocked',reason:'interrupted-check-branch-and-draft',claimedBy:null,claimExpiresAt:null}:j);
      if(rows.some((row,i)=>row!==previous[i]))store.write(rows);
      if(rows.some(j=>j.status==='claimed'))return null;
      const candidate=rows.find(j=>j.status==='queued'&&j.attempts<MAX_ATTEMPT);
      if(!candidate)return null;
      const claimed=claimBuilderJob(claims,candidate.jobId,workerId);
      if(!claimed.ok)return null;
      const next={...claimed.job,attempts:1,startedAt:now(),stage:'claimed'};
      store.write(store.read().map(j=>j.jobId===candidate.jobId?next:j));return next;
    });
  }
  async function tick() {
    if(active)return null;
    active=true;
    try {
      const row=take();
      if(!row)return null;
      const i=row.intent;
      let check=null,commit=null;
      const stage=(name)=>set(row.jobId,{stage:name,claimExpiresAt:now()+120000},true);
      try{
        if(!host)throw fail('github-host-not-configured');
        if(await host.base(i.repo)!==i.baseCommit)throw fail('approved-main-sha-no-longer-current');
        const original=await host.read(i.repo,i.baseCommit,i.path);
        if(typeof original!=='string'||sha256(original)!==i.patch.before)throw fail('approved-file-bytes-changed');
        const job=createJob({repo:i.repo,branch:i.branch,scope:[i.path],mode:'autopilot',id:i.id});
        if(!job.ok)throw fail('builder-scope-refused');
        let candidate;
        const preview={target:{repo:i.repo,branch:i.branch},readFile:async()=>original,writeFiles:async files=>{candidate=files[0].content;}};
        const staged=await applyPatch(job.job,[{path:i.path,content:i.patch.content,preauthorized:true}],{port:preview});
        if(!staged.ok||sha256(candidate)!==i.patch.after)throw fail('approved-staging-refused');
        check=checkDocument(candidate);
        if(!check.passed)throw fail('approved-check-failed');
        stage('prewrite');
        if(await host.base(i.repo)!==i.baseCommit)throw fail('approved-main-sha-no-longer-current');
        await host.createBranch(i);
        stage('branch-created');
        const [owner,name]=i.repo.split('/');
        const port=forgeContentsPort({engine:host.engine,owner,name,ref:i.branch,message:'HQ approved docs: '+i.id});
        if(await port.readFile(i.path)!==original)throw fail('candidate-branch-file-changed');
        stage('commit-requested');
        const applied=await applyPatch(job.job,[{path:i.path,content:candidate,preauthorized:true}],{port});
        if(!applied.ok)throw fail('builder-write-refused');
        commit=await host.verifyBranch(i);
        if(!COMMIT.test(commit??'')||await host.read(i.repo,commit,i.path)!==candidate||
           await host.base(i.repo)!==i.baseCommit)throw fail('exact-tested-remote-commit-unverified');
        stage('draft-requested');
        const pr=await host.openDraft(i,commit,check);
        if(!pr?.draft||pr.head!==commit)throw fail('draft-receipt-not-verified');
        return set(row.jobId,{status:'draft-ready',stage:'complete',check,commit,url:pr.url,
          finishedAt:now(),claimedBy:null,claimExpiresAt:null},true);
      }catch(error){
        const reason=String(error?.code??'github-or-builder-failed');
        try{return set(row.jobId,{status:'blocked',reason,check,commit,finishedAt:now(),claimedBy:null,claimExpiresAt:null},true);}
        catch{throw fail('lease-lost-check-branch-and-draft');}
      }
    }finally{active=false;}
  }
  function status(id){
    return withStore(store=>{
      const r=store.read().find(j=>j.jobId===id);
      if(!r)return null;
      const i=r.intent;
      // A receipt never contains the patch or credentials.
      return {id,repo:i.repo,path:i.path,branch:i.branch,base:i.baseCommit,afterSha256:i.patch.after,approval:i.approval,
        status:r.status,reason:r.reason,stage:r.stage,attempts:r.attempts,check:r.check,commit:r.commit,url:r.url,
        handoff:r.handoff??null,merge:false,release:false};
    });
  }
  async function observe(id){
    const source=status(id);
    if(!source)throw fail('unknown-approved-job');
    if(!host?.readEvidence)throw fail('github-host-not-configured');
    const report=await observeHandoff(source,host.readEvidence,host.readPublicBuild);
    return withStore(store=>{
      const rows=store.read(), old=rows.find(row=>row.jobId===id);
      if(!old||old.intent.approval!==source.approval||old.commit!==source.commit||old.status!==source.status)
        throw fail('handoff-receipt-changed');
      if(JSON.stringify(old.handoff?.report)===JSON.stringify(report))return {...old.handoff,changed:false};
      if(JSON.stringify(old.handoff??null)!==JSON.stringify(source.handoff))
        throw fail('concurrent-handoff-observation');
      const handoff={report,observedAt:now()};
      store.write(rows.map(row=>row.jobId===id?{...row,handoff}:row));
      return {...handoff,changed:true};
    });
  }
  async function verify(id,policy){
    const source=status(id);
    if(!source)throw fail('unknown-approved-job');
    if(!host?.readEvidence)throw fail('github-host-not-configured');
    let report;
    try{report=await observeHandoff(source,host.readEvidence,host.readPublicBuild);}
    catch{report={status:'github-evidence-unavailable'};}
    return verifyHandoff(source,report,policy);
  }
  return {approve:input=>add(approvedAssignment(input)),tick,status,observe,verify};
}
