import {useState} from 'react';
import './studio-connections.css';
import StudioQa from './StudioQa';
import StudioEngineering from './StudioEngineering';

type Service={id:string;title:string;kind:string;status:string;detail:string;checkedAt?:string;launch?:string;evidenceOnly?:boolean};
type Packet={schema:1;checkedAt:string;services:Service[]};
const labels:Record<string,string>={reachable:'Responding',restricted:'Access required',unverified:'Unverified',unconfigured:'Not configured',verified:'Verified test',configured:'Configured',pending:'Pending check'};
const ids=new Set(['world-review','world-qa','skydrive','phone','ollama','desktop','codex','cline']);
const safeLaunch=(v:unknown)=>{try{if(typeof v!=='string')return false;const u=new URL(v);return u.protocol==='http:'&&u.hostname==='127.0.0.1'&&!!u.port&&!u.username&&!u.password&&!u.search&&!u.hash;}catch{return false;}};
const valid=(v:unknown):v is Packet=>{if(!v||typeof v!=='object')return false;const p=v as Packet;return p.schema===1&&typeof p.checkedAt==='string'&&Number.isFinite(Date.parse(p.checkedAt))&&Array.isArray(p.services)&&p.services.length<=ids.size&&new Set(p.services.map(s=>s.id)).size===p.services.length&&p.services.every(s=>s&&ids.has(s.id)&&typeof s.title==='string'&&typeof s.detail==='string'&&s.status in labels&&(s.launch===undefined||safeLaunch(s.launch)));};
export default function StudioConnections(){
  const local=location.hostname==='127.0.0.1'||location.hostname==='localhost';
  const [data,setData]=useState<Packet>();const [busy,setBusy]=useState(false);const [message,setMessage]=useState('');
  async function check(){setBusy(true);setMessage('');try{const r=await fetch('/studio-local/status.json',{cache:'no-store',credentials:'omit',redirect:'error',signal:AbortSignal.timeout(8000)});if(!r.ok)throw new Error('status unavailable');const p:unknown=await r.json();if(!valid(p))throw new Error('invalid status');setData(p);}catch{setMessage('The local Studio companion is not responding. No service is marked failed; an earlier reading, if present, is stale.');}finally{setBusy(false);}}
  return <section className="hub-panel studio-connections" aria-labelledby="studio-connections-title">
    <header><span className="control-eyebrow">PRIVATE DEVICE WORKSPACE</span><h2 id="studio-connections-title">Studio Connections</h2><p>One place to reach existing TGG services. A responding endpoint is not a completed feature test. Desktop control and release actions remain separately approved.</p></header>
    {!local?<p role="status">Open the local TGG OS companion on your Studio computer to view its private connections. Public GitHub Pages never probe your local network.</p>:<><button type="button" className="control-secondary" onClick={()=>void check()} disabled={busy}>{busy?'Checking local services…':'Check local Studio services'}</button><p role="status">{message||(!data?'No connection checks have run yet.':`Last checked: ${new Date(data.checkedAt).toLocaleString()}`)}</p>{data&&<div className="hq-grid">{data.services.map(s=><article key={s.id} className="studio-service"><h3>{s.title}</h3><strong className="studio-status" data-status={s.status}>{labels[s.status]}</strong><p>{s.detail}</p>{s.evidenceOnly&&s.checkedAt&&<small>Evidence checked {new Date(s.checkedAt).toLocaleString()} · not a live-control check</small>}{s.launch&&safeLaunch(s.launch)&&<a className="control-secondary" href={s.launch} target="_blank" rel="noopener noreferrer">Open local service ↗</a>}</article>)}</div>}</>}
    {local&&<><StudioQa/><StudioEngineering/></>}<p className="studio-note">Only explicitly started fixed QA and isolated Codex smoke jobs run here. No generic shell command endpoint, desktop actions, uploads, model downloads or GitHub changes.</p>
  </section>;
}
