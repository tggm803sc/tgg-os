import {useEffect,useState} from 'react';
type Packet={enabled:boolean;token:string;job:{status:string;detail:string;endedAt?:string}};
const active=(s?:string)=>s==='running'||s==='stopping';
function valid(v:unknown):v is Packet{if(!v||typeof v!=='object')return false;const p=v as Packet;return typeof p.enabled==='boolean'&&typeof p.token==='string'&&/^[0-9a-f]{64}$/.test(p.token)&&!!p.job&&['idle','running','stopping','passed','failed','cancelled','timeout'].includes(p.job.status)&&typeof p.job.detail==='string'}
export default function StudioEngineering(){
 const [state,setState]=useState<Packet>();const [error,setError]=useState('');const [busy,setBusy]=useState(false);
 async function refresh(){try{const r=await fetch('/studio-local/engineering.json',{cache:'no-store',redirect:'error',credentials:'omit',signal:AbortSignal.timeout(6000)});const p:unknown=await r.json();if(!r.ok||!valid(p))throw Error();setState(p);setError('');}catch{setError('Engineering status unavailable; earlier results may be stale.');}}
 useEffect(()=>{void refresh();const t=setInterval(()=>void refresh(),5000);return()=>clearInterval(t);},[]);
 async function command(kind:'start'|'cancel'){
  if(!state?.enabled||busy)return;
  if(kind==='start'&&!window.confirm('Launch installed Codex to create and test two arithmetic files in a new isolated workspace? This uses your existing Codex account and workspace-only approval settings. No production files are changed.'))return;
  setBusy(true);try{const r=await fetch('/studio-local/engineering/'+kind,{method:'POST',headers:{'X-Studio-Engineering-Token':state.token},cache:'no-store',redirect:'error',credentials:'omit',signal:AbortSignal.timeout(6000)});const p:unknown=await r.json();if(!valid(p))throw Error();setState(p);setError(r.ok?'':'Task not accepted; another isolated job may be active.');}catch{setError('Action not confirmed; refresh status before trying again.');}finally{setBusy(false);}
 }
 return <article className="studio-service studio-qa"><h3>Codex engineering lane</h3><p>Runs the installed coding agent in a disposable workspace with workspace-only permissions and approval review. This first task creates two small files and tests them; no unrestricted command endpoint.</p><div className="studio-qa-controls"><button className="control-secondary" onClick={()=>void refresh()}>Refresh engineering status</button>{state?.enabled&&<><button className="control-secondary" disabled={busy||active(state?.job.status)} onClick={()=>void command('start')}>Run isolated coding smoke</button><button className="control-secondary" disabled={busy||!active(state.job.status)||state.job.status==='stopping'} onClick={()=>void command('cancel')}>Cancel coding smoke</button></>}</div><p role="status">{error||(!state?'Checking local configuration…':state.enabled?state.job.detail:'Engineering runner not configured on this device.')}</p>{state?.enabled&&<strong>Engineering task: {state.job.status}</strong>}</article>;
}
