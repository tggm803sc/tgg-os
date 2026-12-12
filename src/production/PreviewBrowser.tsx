import { useEffect, useState } from 'react';
import './preview-browser.css';

const REPO='tggm803sc/tggm';
const API='https://api.github.com/repos/'+REPO;
const GITHUB='https://github.com/'+REPO;
const WORLD='https://tggm803sc.github.io/tggm/world';
const HEAD='e79116a1993a6260f3af83743243cba2d11c4d1e';
const RUN=48974856374;
const PREVIEW_ACTION=48974856304;
const PR=463;
const SHA=/^[a-f0-9]{40}$/;
const POLL_MS=35000;
const POLL_LIMIT=6;
const STALE_MS=10*60*1000;
type Tab = 'Live Game' | 'Candidate' | 'Test Monitor';
const TABS: Tab[]=['Live Game','Candidate','Test Monitor'];
type Packet=Record<string,any>;
type State={data?: Packet; time?: number; stale?: boolean};

const read=async(url:string):Promise<Packet|null>=>{
  try{
    const r=await fetch(url,{cache:'no-store',credentials:'omit',redirect:'error',signal:AbortSignal.timeout(7000)});
    return r.ok?await r.json():null;
  }catch{return null;}
};
const date=(v:unknown)=>typeof v==='string'&&Number.isFinite(Date.parse(v))?Date.parse(v):0;
const showTime=(ms:number)=>ms?new Date(ms).toISOString().replace('T',' ').replace(/\.\d+Z$/,' UTC'):'Not reported';
const short=(s:string)=>s.slice(0,7);
const recognizedRun=(run:Packet|null)=>run?.id===RUN&&run?.head_sha===HEAD&&
  run?.head_repository?.full_name===REPO&&run?.html_url===GITHUB+'/actions/runs/'+RUN;
const link=(href:string,title:string)=><a href={href} target="_blank" rel="noopener noreferrer">{title} ↗</a>;

function signal(run:Packet,latest:number,now:number){
  if(run.status==='completed'){
    if(run.conclusion==='success')return {label:'Passed',reason:'GitHub marked this exact run successful.'};
    if(run.conclusion==='failure')return {label:'Failed',reason:'GitHub marked this run failed. No cause is inferred.'};
    if(run.conclusion==='cancelled')return {label:'Stopped: cancelled',reason:'GitHub reports a cancellation, not why it happened.'};
    if(run.conclusion==='timed_out')return {label:'Stopped: timed out',reason:'GitHub reports the run timed out.'};
    if(run.conclusion==='action_required')return {label:'Blocked: action required',reason:'GitHub reports an action is required.'};
    if(run.conclusion==='skipped')return {label:'Skipped',reason:'GitHub did not run this check.'};
    return {label:'Result unavailable',reason:'GitHub ended the run without a recognized result.'};
  }
  if(!['queued','pending','requested','waiting','in_progress'].includes(run.status))
    return {label:'Status unavailable',reason:'No recognized public state was reported.'};
  if(!latest||now-latest>STALE_MS)return {label:'No recent report',reason:'No new public timestamp in 10 minutes. This is not a failure or a host health check.'};
  if(run.status==='waiting')return {label:'Waiting',reason:'GitHub reports the run is waiting.'};
  if(run.status==='in_progress')return {label:'Running',reason:'GitHub still reports this run in progress.'};
  return {label:'Queued',reason:'GitHub reports this run has not started.'};
}
const STEP_LABELS:Record<string,string>=Object.freeze({
  'Set up job':'Set up the runner',
  'Run npm ci':'Install project dependencies',
  'Run npm run build':'Build the game',
  'Fresh save, furnish and resume by emulated touch':'Fresh save, furnish and resume by emulated touch',
  'Fresh save to first paid Producer gig':'Fresh save through first paid gig',
  'Complete job':'Complete the job',
});
export default function PreviewBrowser(){
  const [tab,setTab]=useState<Tab>('Live Game');
  const [revision,setRevision]=useState(0);
  const [armed,setArmed]=useState(false);
  const [state,setState]=useState<State>({});
  const [busy,setBusy]=useState(false);
  useEffect(()=>{
    if(!armed)return;
    let closed=false, timer:number|undefined, loading=false, polls=0;
    setState({});
    setBusy(false);
    let terminal=false;
    const clear=()=>{if(timer!==undefined){window.clearTimeout(timer);timer=undefined;}};
    async function update(){
      clear();
      if(closed||loading||document.visibilityState==='hidden')return;
      if(tab==='Test Monitor'&&(polls>=POLL_LIMIT||terminal))return;
      loading=true;setBusy(true);polls++;
      let data:Packet|null=null;
      if(tab==='Live Game'){
        const stamp=await read(WORLD+'/tgg-preview-build.json');
        if(stamp&&typeof stamp.commit==='string'&&SHA.test(stamp.commit))
          data={commit:stamp.commit, run:typeof stamp.run==='string'&&/^\d{5,14}$/.test(stamp.run)?stamp.run:null};
      }else if(tab==='Candidate'){
        const pr=await read(API+'/pulls/'+PR);
        if(pr?.number===PR&&pr?.head?.repo?.full_name===REPO&&pr?.html_url===GITHUB+'/pull/'+PR)
          data={sameHead:pr?.head?.sha===HEAD,state:pr?.merged?'Merged':pr?.state==='closed'?'Closed':pr?.draft?'Draft':'Open'};
      }else{
        const [run,result]=await Promise.all([read(API+'/actions/runs/'+RUN),read(API+'/actions/runs/'+RUN+'/jobs?per_page=30')]);
        if(recognizedRun(run)&&run){
          const job=(Array.isArray(result?.jobs)?result.jobs:[]).find(j=>j?.run_id===RUN&&j?.head_sha===HEAD&&j?.name==='opening-touch');
          const steps:Array<Packet>=(Array.isArray(job?.steps)?job.steps:[]).filter((s:any)=>Number.isInteger(s?.number)&&s.number>=1&&s.number<=50);
          const latest=Math.max(date(run.updated_at),date(job?.started_at),date(job?.completed_at),...steps.map(s=>Math.max(date(s.started_at),date(s.completed_at))));
          const step=steps.find(s=>s.conclusion==='failure'||s.conclusion==='timed_out')||
            steps.find(s=>s.status==='in_progress')||
            steps.filter(s=>s.status==='completed').sort((a,b)=>b.number-a.number)[0];
          terminal=run.status==='completed';
          data={...signal(run,latest,Date.now()),latest,status:run.status,
            step:step?(Object.prototype.hasOwnProperty.call(STEP_LABELS,String(step.name))?STEP_LABELS[step.name]:'Reported step '+step.number):job?'No step reported yet':'Public job details unavailable',
            event:['pull_request','push','workflow_dispatch'].includes(run.event)?run.event:'Not reported'};
        }
      }
      if(closed)return;
      const checked=Date.now();
      setState(previous=>data?{data,time:checked}:previous.data?{...previous,stale:true}:{time:checked});
      setBusy(false);loading=false;
      if(tab==='Test Monitor'&&!terminal&&polls<POLL_LIMIT&&document.visibilityState==='visible')
        timer=window.setTimeout(update,POLL_MS);
    }
    function onVisibility(){
      clear();
      if(document.visibilityState==='visible'&&!terminal&&tab==='Test Monitor'&&polls<POLL_LIMIT)
        timer=window.setTimeout(update,POLL_MS);
    }
    document.addEventListener('visibilitychange',onVisibility);
    void update();
    return()=>{closed=true;clear();document.removeEventListener('visibilitychange',onVisibility);};
  },[tab,revision,armed]);
  const data=state.data;
  return <section className="hub-panel tgg-preview-browser" aria-labelledby="tgg-preview-browser">
    <h2 id="tgg-preview-browser">TGG Preview Browser</h2>
    <p>Open the playable game and watch public build tests. No private worker or live developer screen is connected.</p>
    <div className="tgg-preview-tabs" role="group" aria-label="Preview sections">
      {TABS.map(name=><button key={name} type="button" aria-pressed={tab===name} onClick={()=>{setArmed(true);setTab(name);}}>{name}</button>)}
    </div>
    <h3>{tab}</h3>
    <div role="status">
      {busy&&!data&&<p>Reading public records…</p>}
      {!busy&&!data&&<p>{armed?'No public reading available. This is not a failed test.':'Choose a view or refresh to read public status.'}</p>}
      {state.stale&&<p>The latest poll didn’t return a matching public report. The reading below is the last verified one.</p>}
      {tab==='Live Game'&&data&&<p>Public build <code>{short(data.commit)}</code> · last checked {showTime(state.time??0)}.</p>}
      {tab==='Candidate'&&data&&<p>PR #{PR}: <strong>{data.state}</strong>{data.sameHead?' · monitored revision matches.':' · the monitored revision is no longer the PR head.'}</p>}
      {tab==='Test Monitor'&&data&&<dl>
        <dt>{state.stale?'Last verified status':'Status'}</dt><dd><strong>{data.label}</strong>{!state.stale&&' · '+data.reason}</dd>
        <dt>Last reported signal</dt><dd>{showTime(data.latest)} · {data.event}</dd>
        <dt>Last reported step</dt><dd>{data.step}</dd>
        <dt>Last successful read</dt><dd>{showTime(state.time??0)}</dd>
      </dl>}
    </div>
    {tab==='Live Game'&&<div className="tgg-preview-actions">
      {link(WORLD+'/world.html','Open live TGG World')}
      {data?.run&&link(GITHUB+'/actions/runs/'+data.run,'Pages publish record')}
    </div>}
    {tab==='Candidate'&&<>
      <p>Candidate record <code>{short(HEAD)}</code> · integrated 721 East arrival and Vault street rendering.</p>
      <p>The public preview workflow is build evidence, not a link to play this commit. There is no separate playable candidate attached here.</p>
      <div className="tgg-preview-actions">
        {link(GITHUB+'/pull/'+PR,'Open PR #463')}
        {link(GITHUB+'/actions/runs/'+PREVIEW_ACTION,'Open preview workflow evidence')}
      </div>
    </>}
    {tab==='Test Monitor'&&<>
      <p>Opening Chapter QA · <code>{short(HEAD)}</code>. Public reports refresh while this panel is visible and the exact run is unfinished. Polling stops after a terminal result or six reads; use Refresh to check again.</p>
      <p>This browser run is not physical Android timing. A missing report is not a stopped studio computer.</p>
      <div className="tgg-preview-actions">{link(GITHUB+'/actions/runs/'+RUN,'Open exact public Actions run')}</div>
    </>}
    <button type="button" className="tgg-preview-refresh" onClick={()=>{setArmed(true);setRevision(revision+1);}} disabled={busy}>Refresh public status</button>
  </section>;
}
