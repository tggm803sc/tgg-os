import {useEffect,useState} from 'react';
type Result={scenario:string;status:'pass'|'fail';checks:number};
type Job={id?:string;status:string;detail:string;startedAt?:string;endedAt?:string;checks?:Result[]};
type State={enabled:boolean;token:string;job:Job};
const busyStates=new Set(['preparing','running','stopping']);
function valid(v:unknown):v is State{
 if(!v||typeof v!=='object')return false;
 const x=v as State;return typeof x.enabled==='boolean'&&typeof x.token==='string'&&/^[0-9a-f]{64}$/.test(x.token)&&!!x.job&&['idle','preparing','running','stopping','passed','failed','cancelled','timeout'].includes(x.job.status)&&typeof x.job.detail==='string';
}
export default function StudioQa(){
 const [state,setState]=useState<State>();const [error,setError]=useState('');const [submitting,setSubmitting]=useState(false);
 async function read(){try{const r=await fetch('/studio-local/qa.json',{cache:'no-store',credentials:'omit',redirect:'error',signal:AbortSignal.timeout(6000)});const data:unknown=await r.json();if(!r.ok||!valid(data))throw Error();setState(data);setError('');}catch{setError('QA companion not available. An earlier result may be stale.');}}
 useEffect(()=>{void read();const timer=setInterval(()=>void read(),5000);return()=>clearInterval(timer);},[]);
 async function action(kind:'start'|'cancel'){
  if(!state?.enabled||submitting)return;
  if(kind==='start'&&!window.confirm('Run the fixed six-scenario V6 browser QA in disposable game saves? Your normal game career will not be used.'))return;
  setSubmitting(true);try{const r=await fetch('/studio-local/qa/'+kind,{method:'POST',headers:{'X-Studio-QA-Token':state.token},cache:'no-store',credentials:'omit',redirect:'error',signal:AbortSignal.timeout(10000)});const data:unknown=await r.json();if(!valid(data))throw Error();setState(data);setError(r.ok?'':'Action not accepted; check the current job state.');}catch{setError('Confirmation not received. Refresh status before trying again.');}finally{setSubmitting(false);}
 }
 const running=state&&busyStates.has(state.job.status);
 return <article className="studio-service studio-qa"><h3>Isolated game QA</h3><p>Reuses the verified six-scenario TGG World V6 test harness. No desktop controller or live save access.</p><div className="studio-qa-controls"><button className="control-secondary" type="button" onClick={()=>void read()}>Refresh QA status</button>{state?.enabled&&<><button className="control-secondary" type="button" disabled={submitting||!!running} onClick={()=>void action('start')}>Run isolated V6 QA</button><button className="control-secondary" type="button" disabled={submitting||!running||state.job.status==='stopping'} onClick={()=>void action('cancel')}>Cancel isolated QA</button></>}</div><p role="status">{error||(!state?'Checking task availability…':!state.enabled?'QA runner not configured on this device.':state.job.detail)}</p>{state?.enabled&&<><strong>Task: {state.job.status}</strong>{state.job.endedAt&&<small>Finished {new Date(state.job.endedAt).toLocaleString()}</small>}{state.job.checks&&<ul>{state.job.checks.map(row=><li key={row.scenario}>{row.scenario}: {row.status.toUpperCase()} ({row.checks} checks)</li>)}</ul>}</>}</article>
}
