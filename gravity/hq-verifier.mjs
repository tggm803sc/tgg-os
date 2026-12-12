/** Interprets read-only evidence against independently maintained local policy; no release authority. */
const sha=/^[a-f0-9]{40}$/;
const plain=x=>x&&typeof x==='object'&&!Array.isArray(x);
const requiredId=(x)=>plain(x)&&Number.isSafeInteger(x.appId)&&x.appId>0&&
  typeof x.name==='string'&&x.name.trim()===x.name&&x.name.length>0&&x.name.length<=140&&!/[\x00-\x1f\x7f]/.test(x.name);
const key=(x)=>JSON.stringify([x.appId,x.name]);
export function verifyHandoff(row,report,policy){
  const verdict=(status,reason)=>({status,reason});
  const approved=Boolean(row&&row.commit===report?.head&&sha.test(row.commit??''));
  const exact=approved&&['draft-observed','review-observed','merged-observed','closed-without-merge'].includes(report.status);
  const pr=exact?verdict('verified','approved-head-observed'):
    verdict(report?.status==='head-changed-new-review-required'?'blocked':'unknown',report?.status??'pr-not-observed');
  const localPolicy=plain(policy)&&policy.schema===1&&policy.repo===row?.repo&&policy.base==='main'&&
    typeof policy.physicalAndroidRequired==='boolean'&&Array.isArray(policy.requiredChecks)&&
    policy.requiredChecks.length>0&&policy.requiredChecks.length<=100&&policy.requiredChecks.every(requiredId)&&
    new Set(policy.requiredChecks.map(key)).size===policy.requiredChecks.length;
  const byCheck=new Map();
  for(const c of exact&&Array.isArray(report.checks)?report.checks:[]){
    const id=key(c);
    const prior=byCheck.get(id);
    byCheck.set(id,prior?{status:'unknown'}:c); // ambiguous suites/reruns never qualify as required success
  }
  const requirements=(localPolicy?policy.requiredChecks:[]).map(c=>{
    const observed=byCheck.get(key(c));
    const condition=observed?.status;
    const state=condition==='success'?'verified':
      ['failure','cancelled','timed_out','action_required','stale','skipped','neutral'].includes(condition)?'blocked':'unknown';
    return {...c,status:state,reason:condition??'not-observed',...(observed?.id?{runId:observed.id}:{})};
  });
  const failed=requirements.some(c=>c.status==='blocked');
  const checks=!exact?verdict('unknown','exact-head-required'):
    !localPolicy?verdict('unknown','required-check-policy-unavailable'):
    failed?verdict('blocked','required-check-not-successful'):
    report.checkCoverage!=='observed'||requirements.some(c=>c.status!=='verified')?
      verdict('unknown','required-evidence-missing-or-ambiguous'):
      verdict('verified','all-locally-required-checks-passed');
  const stamp=report?.publicBuild;
  const deploy=report?.deployment;
  let deployment=verdict('unknown','independent-deployment-evidence-missing');
  if(exact&&report.status==='merged-observed'&&sha.test(deploy?.commit??'')){
    if(['failure','error','inactive'].includes(deploy.status))deployment=verdict('blocked','github-pages-unsuccessful');
    else if(stamp?.status==='different-build-observed')deployment=verdict('blocked','public-stamp-is-different');
    else if(deploy.status==='github-pages-success'&&stamp?.status==='exact-merge-stamp-observed'&&stamp.commit===deploy.commit)
      deployment={...verdict('verified','exact-merge-pages-record-and-stamp'),sha:deploy.commit};
  }
  const device=localPolicy&&!policy.physicalAndroidRequired?
    verdict('unknown','not-required-by-local-policy'):verdict('unknown','physical-android-result-not-verified');
  return {pr,checks:{...checks,requirements},deployment,device,observedHead:exact?row.commit:null,
    policySource:localPolicy?'local-explicit':'unavailable',canApprove:false,canMerge:false,canRelease:false};
}
