import {useState} from 'react';
import {decodeLocalLibrary,getLocalLibrary,libraryFilter,localLibraryKey,LOCAL_LIBRARY_MAX_BYTES,videoStudioUrl,nativeChatgptUrl,type LocalLibrary} from '../windowsWorkspace/localAppLibrary';

export default function WorkspaceLibrary({local,videoReady,nativeChatReady,onRefresh,checking}:{local:boolean;videoReady:boolean;nativeChatReady:boolean;onRefresh:()=>void;checking:boolean}){
 const [saved,setSaved]=useState(()=>{try{return local?getLocalLibrary(true,window.localStorage):null;}catch{return null;}});
 const [pending,setPending]=useState<LocalLibrary|null>(null),[notice,setNotice]=useState('');
 const [search,setSearch]=useState(''),[kind,setKind]=useState('all'),[readiness,setReadiness]=useState('all'),[page,setPage]=useState(0);
 async function load(file:File|undefined){
  setPending(null);setNotice('');
  if(!local||!file)return;
  try{if(file.size>LOCAL_LIBRARY_MAX_BYTES)throw Error();const parsed=decodeLocalLibrary(await file.text());if(!parsed)throw Error();setPending(parsed);setPage(0);setNotice('Metadata preview only. Save to store this separate local catalog; your GitHub roster is untouched.');}
  catch{setNotice('Catalog rejected: choose the bounded local app and archive metadata file without private paths, links or commands.');}
 }
 function save(){
  if(!local||!pending)return;
  try{window.localStorage.setItem(localLibraryKey,JSON.stringify(pending));setSaved(pending);setPending(null);setNotice('Local app and archive catalog saved. No files moved, copied, uploaded or opened.');}
  catch{setNotice('Browser storage unavailable; preview remains unsaved.');}
 }
 const now=pending??saved,records=now?.records??[],rows=libraryFilter(records,search,kind,readiness),limit=25,current=Math.min(page,Math.max(0,Math.ceil(rows.length/limit)-1));
 return <section className="hub-panel ww-projects" aria-labelledby="ww-library-heading">
  <span className="control-eyebrow">SEPARATE LOCAL METADATA · READ-ONLY</span><h2 id="ww-library-heading">Apps &amp; archive catalog</h2>
  {!local?<p className="ww-label">Private app and archive metadata is not read or shared from this browser. Open the local Windows Workspace.</p>:<>
   <p>Archived Library versions, Windows project/app inventory and readiness records. This catalog is not an install, a verified live service, or permission to access files. Existing GitHub repository records remain separate.</p>
   <label className="ww-upload">Import local app and archive catalog<input type="file" accept=".json,application/json" onChange={e=>{const f=e.currentTarget.files?.[0];e.currentTarget.value='';void load(f)}}/></label>
   {pending&&<div className="ww-actions"><button type="button" className="control-primary" onClick={save}>Save local app catalog</button><button type="button" className="control-secondary" onClick={()=>{setPending(null);setPage(0);setNotice('Unsaved preview discarded.');}}>Discard app preview</button></div>}
   {saved&&!pending&&<button type="button" className="control-secondary" onClick={()=>{try{window.localStorage.removeItem(localLibraryKey);setSaved(null);setPage(0);setNotice('Metadata copy removed; actual applications and project files unchanged.');}catch{setNotice('Storage unavailable.');}}}>Remove saved app catalog copy</button>}
   {notice&&<p role="status">{notice}</p>}
   <p className="ww-label">{records.length} imported metadata records{now?' · generated '+new Date(now.generatedAt).toLocaleString():''}. Imported readiness is an operator record, not real-time device evidence.</p>
   <div className="ww-project-filters">
    <label>Search local apps and archive<input type="search" value={search} onChange={e=>{setSearch(e.currentTarget.value);setPage(0);}}/></label>
    <label>Kind<select value={kind} onChange={e=>{setKind(e.currentTarget.value);setPage(0);}}><option value="all">All</option><option value="app">Apps</option><option value="project">Projects</option><option value="archive">Archives</option></select></label>
    <label>Readiness<select value={readiness} onChange={e=>{setReadiness(e.currentTarget.value);setPage(0);}}><option value="all">All</option><option value="verified">Recorded verified</option><option value="staged">Staged</option><option value="unverified">Unverified</option><option value="blocked">Blocked</option></select></label>
   </div>
   <p role="status">{rows.length?current*limit+1:0}–{Math.min(rows.length,(current+1)*limit)} of {rows.length} matching records</p>
   <div className="ww-actions"><button className="control-secondary" type="button" disabled={current===0} onClick={()=>setPage(current-1)}>Previous</button><button className="control-secondary" type="button" disabled={(current+1)*limit>=rows.length} onClick={()=>setPage(current+1)}>Next</button></div>
   <ul className="ww-project-list" aria-label="Local application and archive records">{rows.slice(current*limit,(current+1)*limit).map(r=><li key={r.id} className="ww-app-row"><div><strong>{r.title}</strong><p>{r.summary}</p><span>{r.kind} · {r.readiness}{r.version?' · '+r.version:''}</span></div>{r.localAppId==='studio-play-desk'&&<p className="ww-label">Owner launch: open the installed TGG Studio Play Desk (Library) Start Menu shortcut. No file path or execution permission is imported.</p>}{r.localAppId==='video-studio'&&(videoReady?<a className="control-secondary" href={videoStudioUrl} target="_blank" rel="noopener noreferrer">Open verified local Video Studio ↗</a>:<button type="button" className="control-secondary" disabled={checking} onClick={onRefresh}>Check Video Studio availability</button>)}{r.localAppId==='native-chatgpt'&&(nativeChatReady?<a className="control-secondary" href={nativeChatgptUrl} target="_blank" rel="noopener noreferrer">Open verified local TGG ChatGPT ↗</a>:<button type="button" className="control-secondary" disabled={checking} onClick={onRefresh}>Check TGG ChatGPT availability</button>)}</li>)}</ul>
   {!rows.length&&<p>No matching local records.</p>}
  </>}
 </section>;
}
