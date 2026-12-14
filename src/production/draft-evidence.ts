const OWNER_REPO = 'tggm803sc/tggm';
const API = 'https://api.github.com/repos/' + OWNER_REPO;
const WEB = 'https://github.com/' + OWNER_REPO;
const SHA = /^[a-f0-9]{40}$/;
const id = (n: unknown): n is number => typeof n==='number' && Number.isSafeInteger(n) && n>0;
type Pull = { number:number; draft:boolean; state:string; merged:boolean; merge_commit_sha?:string;
  head:{sha:string;ref:string;repo:{full_name:string}}; base:{ref:string;repo:{full_name:string}} };
type Action = { id:number; workflow_id:number; head_sha:string; event:string; head_branch:string;
  head_repository:{full_name:string}; name:string; status:string; conclusion:string|null;
  pull_requests?:Array<{number:number}>; run_attempt?:number };
export async function readWorldDraft(value:string, fetcher:typeof fetch = fetch) {
  if (!/^[1-9][0-9]{0,8}$/.test(value)) throw Error('Enter a TGG World pull request number.');
  const number = Number(value);
  const signal = AbortSignal.timeout(10000);
  async function get<T>(path:string):Promise<T> {
    const r = await fetcher(API + path,{credentials:'omit',cache:'no-store',redirect:'error',signal,headers:{Accept:'application/vnd.github+json'}});
    if(!r.ok) throw Error(r.status===403||r.status===429?'GitHub limited the check. Open the PR on GitHub.':'Could not verify this TGG World pull request.');
    return await r.json() as T;
  }
  const path = '/pulls/' + number;
  const p = await get<Pull>(path);
  if(p.number!==number||p.head?.repo?.full_name?.toLowerCase()!==OWNER_REPO||
      p.base?.repo?.full_name?.toLowerCase()!==OWNER_REPO||!SHA.test(p.head.sha)) throw Error('Only pull requests from the official TGG World repository are supported.');
  const status = { href:WEB+'/pull/'+number, head:p.head.sha, draft:p.draft, target:p.base.ref };
  const baseLabel = p.base.ref==='main'?'Main target':'Stacked on '+p.base.ref;
  if(p.state!=='open') return {...status,baseLabel,outcome:p.merged?'Already merged; check live deployment separately.':'Closed without merging.',runs:[]};
  const listing = await get<{workflow_runs?:Action[];total_count?:number}>('/actions/runs?event=pull_request&head_sha='+p.head.sha+'&per_page=50');
  const matches = (listing.workflow_runs??[]).filter(r=>id(r.id)&&id(r.workflow_id)&&r.head_sha===p.head.sha&&
    r.event==='pull_request'&&r.head_branch===p.head.ref&&r.head_repository?.full_name?.toLowerCase()===OWNER_REPO&&
    (!r.pull_requests?.length||r.pull_requests.some(item=>item.number===number)));
  matches.sort((a,b)=>b.id-a.id || (b.run_attempt??0)-(a.run_attempt??0));
  const seen = new Set<number>();
  const runs = matches.filter(r=>!seen.has(r.workflow_id)&&Boolean(seen.add(r.workflow_id))).map(r=>({
    label:String(r.name).slice(0,100), result:r.status==='completed'?r.conclusion??'unknown':'running', href:WEB+'/actions/runs/'+r.id
  }));
  const current = await get<Pull>(path);
  if(current.head?.sha!==p.head.sha||current.base?.ref!==p.base.ref||current.state!==p.state||current.draft!==p.draft) throw Error('The draft moved while checking. Check the new revision.');
  const incomplete = typeof listing.total_count!=='number'||listing.total_count>50;
  const outcome = !runs.length?'No exact-head workflow evidence.':
    runs.some(r=>r.result!=='success'&&r.result!=='running')?'A reported check did not pass.':
    runs.some(r=>r.result==='running')?'At least one exact-head workflow is still running.':
    incomplete?'Visible workflows passed; result list may be incomplete.':
    'Reported workflows passed. Required review, current-base acceptance and release approval are separate.';
  return {...status,baseLabel,outcome,runs};
}
