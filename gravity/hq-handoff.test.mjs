import test from 'node:test';
import assert from 'node:assert/strict';
import {verifyHandoff} from './hq-verifier.mjs';
import {observeHandoff} from './hq-handoff.mjs';
import {createHqGithub} from './hq-github.mjs';
const repo='tggm803sc/tggm',head='a'.repeat(40),merge='b'.repeat(40),branch='builder/hq-fixture';
const row={status:'draft-ready',repo,branch,commit:head,afterSha256:'example',check:{passed:true,sha256:'example'},url:'https://github.com/'+repo+'/pull/12'};
function fixture(){return {number:12,draft:true,state:'open',head:{sha:head,repo:{full_name:repo},ref:branch},base:{repo:{full_name:repo},ref:'main'}};}
test('changed head and foreign references cannot inherit prior checks',async()=>{
  const pr=fixture();pr.head.sha=merge;let calls=0;
  const result=await observeHandoff(row,async()=>{calls++;return pr;});
  assert.equal(result.status,'head-changed-new-review-required');assert.equal(calls,1);
  await observeHandoff({...row,url:'https://evil.invalid/pull/12'},async()=>assert.fail('external read'));
  await observeHandoff({...row,check:{passed:false}},async()=>assert.fail('unapproved read'));
});
test('reports exact-head actionable state, partial data and no raw provider log',async()=>{
  const report=await observeHandoff(row,async(_,p)=>p==='/pulls/12'?fixture():{total_count:3,check_runs:[
    {id:3,head_sha:merge,status:'completed',conclusion:'success'},
    {id:2,head_sha:head,status:'completed',conclusion:'failure',output:{summary:'DO NOT LEAK'}},
    {id:1,head_sha:head,status:'in_progress'},
  ]});
  assert.equal(report.status,'draft-observed');assert.equal(report.checkCoverage,'missing-or-partial');
  assert.deepEqual(report.checks.map(c=>c.status),['running','failure']);
  assert.ok(!JSON.stringify(report).includes('DO NOT LEAK'));assert.equal(report.deployment.status,'not-observed');
});
test('separate Pages record from independently matched canonical public build, never sending credentials',async()=>{
  const pr={...fixture(),merged:true,draft:false,state:'closed',merge_commit_sha:merge};
  let stamp=merge, lastUrl='';
  const client=createHqGithub({token:'only-a-fixture-not-a-secret',async fetcher(url,options){
    assert.equal(options.method,'GET');lastUrl=url;
    const res=value=>new Response(JSON.stringify(value));
    if(url==='https://tggm803sc.github.io/tggm/world/tgg-preview-build.json'){
      assert.equal(options.headers,undefined);
      return res({commit:stamp});
    }
    assert.match(url,/^https:\/\/api.github.com\/repos\//);
    if(url.endsWith('/pulls/12'))return res(pr);
    if(url.includes('/check-runs?'))return res({total_count:0,check_runs:[]});
    if(url.includes('/deployments?'))return res([{id:31,sha:head,environment:'github-pages'},{id:30,sha:merge,environment:'github-pages'}]);
    if(url.endsWith('/deployments/30/statuses?per_page=100'))return res([{id:9,state:'pending'},{id:10,state:'success'}]);
    assert.fail('unexpected request '+url);
  }});
  const report=await observeHandoff(row,client.readEvidence,client.readPublicBuild);
  assert.equal(report.deployment.status,'github-pages-success');
  assert.equal(report.publicBuild.status,'exact-merge-stamp-observed');
  stamp=head;
  assert.equal((await observeHandoff(row,client.readEvidence,client.readPublicBuild)).publicBuild.status,'different-build-observed');
  stamp=undefined;
  assert.equal((await observeHandoff(row,client.readEvidence,client.readPublicBuild)).publicBuild.status,'unknown');
  assert.throws(()=>client.readEvidence(repo,'/contents/private'),/evidence-route-not-approved/);
  assert.match(lastUrl,/deployments\/30\/statuses/);
});

test('verifier renders deployment mismatch and untrusted or ambiguous CI conservatively',()=>{
  const policy={schema:1,repo,base:'main',physicalAndroidRequired:true,requiredChecks:[{name:'release test',appId:77}]};
  const c={id:10,appId:77,name:'release test',status:'success'};
  const report={head,status:'merged-observed',checks:[c],checkCoverage:'observed',
    deployment:{status:'github-pages-success',commit:merge},publicBuild:{status:'exact-merge-stamp-observed',commit:merge}};
  assert.equal(verifyHandoff(row,report,policy).deployment.status,'verified');
  assert.equal(verifyHandoff(row,{...report,publicBuild:{status:'different-build-observed',commit:head}},policy).deployment.status,'blocked');
  assert.equal(verifyHandoff(row,{...report,publicBuild:null},policy).deployment.status,'unknown');
  assert.equal(verifyHandoff(row,{...report,checks:[c,{...c,id:11}]},policy).checks.status,'unknown');
  assert.equal(verifyHandoff(row,{...report,checks:[{...c,appId:78}]},policy).checks.status,'unknown');
  assert.equal(verifyHandoff(row,{...report,checks:[{...c,status:'skipped'}]},policy).checks.status,'blocked');
});
