/** Private, read-only GitHub evidence for an existing approved Builder draft. */
const SHA=/^[a-f0-9]{40}$/;
const REPOS=new Set(['tggm803sc/tggm','tggm803sc/tgg-os']);
const CHECK_STATES=new Set(['success','failure','cancelled','timed_out','action_required','neutral','skipped','stale']);
const hasId=x=>Number.isSafeInteger(x)&&x>0;
const compare=(a,b)=>a.id-b.id;

export async function observeHandoff(row,read,readPublicBuild){
  const bad=(status)=>({status,head:row?.commit??null,checks:[],deployment:{status:'not-observed'}});
  if(row?.status!=='draft-ready'||row.check?.passed!==true||row.check.sha256!==row.afterSha256||
     !REPOS.has(row.repo)||!SHA.test(row.commit??''))return bad('awaiting-verified-draft');
  const prefix='https://github.com/'+row.repo+'/pull/';
  const suffix=typeof row.url==='string'&&row.url.startsWith(prefix)?row.url.slice(prefix.length):'';
  const number=Number(suffix);
  if(!/^[1-9][0-9]*$/.test(suffix)||!hasId(number))return bad('unverified-pr-reference');
  const pr=await read(row.repo,'/pulls/'+number);
  if(pr?.number!==number||pr.head?.repo?.full_name!==row.repo||pr.base?.repo?.full_name!==row.repo||
     pr.base?.ref!=='main'||pr.head?.ref!==row.branch)return bad('unverified-pr-reference');
  if(pr.head.sha!==row.commit)return bad('head-changed-new-review-required');
  const report={...bad(pr.merged===true?'merged-observed':pr.state==='closed'?'closed-without-merge':pr.draft===true?'draft-observed':'review-observed'),url:row.url};
  const runs=await read(row.repo,'/commits/'+row.commit+'/check-runs?per_page=100&filter=latest');
  const raw=Array.isArray(runs?.check_runs)?runs.check_runs:[];
  report.checks=raw.filter(c=>hasId(c?.id)&&c.head_sha===row.commit).map(c=>({
    id:c.id,
    appId:hasId(c.app?.id)?c.app.id:null,
    name:typeof c.name==='string'?c.name.replace(/[\x00-\x1f\x7f]/g,' ').slice(0,140):'GitHub check',
    status:c.status==='completed'?(CHECK_STATES.has(c.conclusion)?c.conclusion:'unknown'):c.status==='in_progress'?'running':c.status==='queued'?'queued':'unknown',
  })).sort(compare);
  report.checkCoverage=report.checks.length&&runs?.total_count===report.checks.length?'observed':'missing-or-partial';
  if(pr.merged!==true||!SHA.test(pr.merge_commit_sha??''))return report;
  const commit=pr.merge_commit_sha;
  report.deployment={status:'not-confirmed',commit};
  const env='github-pages';
  const list=await read(row.repo,'/deployments?sha='+commit+'&environment='+env+'&per_page=100');
  const latest=Array.isArray(list)&&list.filter(d=>d?.sha===commit&&d.environment===env&&hasId(d.id)).sort(compare).at(-1);
  if(readPublicBuild&&row.repo==='tggm803sc/tggm'){
    try {
      const stamp=await readPublicBuild(row.repo);
      report.publicBuild=SHA.test(stamp?.commit??'')
        ?{status:stamp.commit===commit?'exact-merge-stamp-observed':'different-build-observed',commit:stamp.commit}
        :{status:'unknown'};
    }catch{report.publicBuild={status:'unknown'};}
  }
  if(!latest)return report;
  const statuses=await read(row.repo,'/deployments/'+latest.id+'/statuses?per_page=100');
  const state=Array.isArray(statuses)&&statuses.filter(s=>hasId(s?.id)).sort(compare).at(-1)?.state;
  report.deployment={status:state==='success'?'github-pages-success':(['queued','pending','in_progress','error','failure','inactive'].includes(state)?state:'not-confirmed'),commit,id:latest.id};
  return report;
}
