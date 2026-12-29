import { useEffect, useRef, useState } from 'react';
import { parseNativeCatalogHash, completeNativeCatalogHandoff, type NativeCatalogReceipt } from '../windowsWorkspace/nativeCatalogHandoff';
import { localWorkspace, parseReceipt, statusFor, tools, type Receipt } from '../windowsWorkspace/model';
import './windowsWorkspace.css';
import WorkspaceProjects from './WorkspaceProjects';
import WorkspaceLibrary from './WorkspaceLibrary';
import {astroWorkDeskUrl,liveServiceLabel,parseServiceReport,refreshLocalServices,type ServiceReport} from '../windowsWorkspace/liveServices';

export default function WindowsWorkspace({onBack,onHub}: {onBack:()=>void;onHub:()=>void}) {
  const local = localWorkspace(window.location.origin);
  const [view,setView]=useState<'tools'|'projects'|'library'>(local?'tools':'projects');
  const handoffWork=useRef<Promise<NativeCatalogReceipt>|null>(null);
  const [nativeNotice,setNativeNotice]=useState('');
  const [projectRevision,setProjectRevision]=useState(0);
  useEffect(()=>{
    let active=true;
    function showResult(work:Promise<NativeCatalogReceipt>){
      void work.then(result=>{
        if(!active||handoffWork.current!==work)return;
        const messages={
          saved:'Native catalog imported: '+result.count+' repository records saved locally.',
          unchanged:'Native catalog already matches these '+result.count+' records. No changes.',
          held:'Existing catalog differs; it was left unchanged. Use the catalog file picker and explicit Save to replace.',
          rejected:'Native catalog could not be validated or saved; nothing imported.',
          failed:'Native catalog handoff unavailable; nothing imported.',
        };
        setNativeNotice(messages[result.status]+(result.acknowledged?'':' Launcher acknowledgement unavailable.'));
        setProjectRevision(n=>n+1);
        setView('projects');
      });
    }
    function consume(){
      const hash=window.location.hash;
      if(!hash.startsWith('#windows?')){
        // Strict Mode may reattach the effect while the one-use request is
        // still running. Reuse its promise rather than consuming twice.
        if(handoffWork.current)showResult(handoffWork.current);
        return;
      }
      const token=parseNativeCatalogHash(hash,window.location.origin);
      window.history.replaceState(null,'',window.location.pathname+window.location.search+'#windows');
      if(!token){setNativeNotice('Native catalog handoff refused.');return;}
      const work=completeNativeCatalogHandoff(token,window.location.origin);
      handoffWork.current=work;
      showResult(work);
    }
    consume();
    // The default browser may reuse an existing tab; hash-only navigation
    // must process a fresh capability without a full page reload.
    window.addEventListener('hashchange',consume);
    return ()=>{active=false;window.removeEventListener('hashchange',consume);};
  },[]);
  const [liveReport,setLiveReport]=useState<ServiceReport|null>(null);
  const [liveNotice,setLiveNotice]=useState('');
  const [checkingLive,setCheckingLive]=useState(false);
  async function refresh(){
    setCheckingLive(true);setLiveReport(null);setLiveNotice('Checking fixed local service boundaries…');
    try{const result=await refreshLocalServices(window.location.origin);setNow(Date.now());setLiveReport(result);setLiveNotice('Local snapshot received. No private services were started or unlocked.');}
    catch{setLiveNotice('Live status unavailable. This launcher may be older; use the operator report below.');}
    finally{setCheckingLive(false);}
  }
  const [receipt,setReceipt] = useState<Receipt|null>(null);
  const [notice,setNotice] = useState('');
  const [now,setNow] = useState(Date.now);
  useEffect(()=>{
    if (!receipt && !liveReport) return;
    const timer = window.setInterval(()=>setNow(Date.now()),1000);
    return ()=>window.clearInterval(timer);
  },[receipt,liveReport]);

  async function importReport(file: File | undefined) {
    // In-memory, explicit local import; never persist machine status in browser storage.
    setReceipt(null);
    setNotice('');
    if(!file || !local) return;
    try {
      if(file.size > 8192) throw new Error();
      const parsed = parseReceipt(JSON.parse((await file.text()).replace(/^\uFEFF/,'')));
      if(!parsed) throw new Error();
      setNow(Date.now());
      setReceipt(parsed);
      setNotice('Local snapshot accepted. It shows observed endpoints and nominated executables only, not current control authority.');
    } catch {
      setNotice('Report rejected. Use a fresh, unmodified Windows Workspace report from the local command below.');
    }
  }
  const fresh = Boolean(receipt && parseReceipt(receipt,now));

  return <main className="control-screen windows-workspace">
    <header className="control-header">
      <div className="ww-nav">
        <button type="button" className="control-back" onClick={onBack}>← TGG OS</button>
        <button type="button" className="control-back" onClick={onHub}>Open TGG Hub ↗</button>
      </div>
      <span className="control-eyebrow">TGG FIRST · {local?"WINDOWS WORKSPACE":"STUDIO CATALOG"}</span>
      <h1>{local?"One production desktop.":"One production workspace."}</h1>
      <p>Connect the existing local applications and TGG studios without replacing Windows or creating another bridge.</p>
    </header>
    <nav className="ww-actions ww-views" aria-label="Workspace views">
      <button type="button" className="control-secondary" aria-pressed={view==='tools'} onClick={()=>setView('tools')}>Tools</button>
      <button type="button" className="control-secondary" aria-pressed={view==='projects'} onClick={()=>setView('projects')}>Studio catalog</button>
      {local&&<button type="button" className="control-secondary" aria-pressed={view==='library'} onClick={()=>setView('library')}>Apps &amp; archives</button>}
    </nav>
    {nativeNotice&&<p role="status" className="ww-label">{nativeNotice}</p>}
    {view==='projects' ? <WorkspaceProjects key={projectRevision} local={local} /> : view==='library' ? <><WorkspaceLibrary local={local} videoReady={Boolean(liveReport&&parseServiceReport(liveReport,now)?.services.some(s=>s.id==='video-studio'&&s.status==='app-shell'))} nativeChatReady={Boolean(liveReport&&parseServiceReport(liveReport,now)?.services.some(s=>s.id==='native-chatgpt'&&s.status==='app-shell'))} onRefresh={()=>void refresh()} checking={checkingLive} />{liveNotice&&<p role="status">{liveNotice}</p>}</> : <>
    <div className="ww-grid" aria-label="Windows workspace tools">
      {tools.map(tool=><article className="ww-tool" key={tool.id}>
        <span className="ww-kind">{tool.kind==='native'?'WINDOWS APPLICATION':tool.kind==='web'?'WEB WORKSPACE':'PRIVATE LOOPBACK'}</span>
        <h2>{tool.name}</h2>
        <span className="ww-status">{liveServiceLabel(tool.id,liveReport,now) ?? statusFor(tool,receipt,now)}</span>
        <p>{tool.detail}</p>
        {tool.kind==='web' && <a className="control-secondary" href={tool.url} target="_blank" rel="noopener noreferrer">Open existing workspace ↗</a>}
        {tool.kind==='loopback' && (local
          ? <a className="control-secondary" href={tool.url} target="_blank" rel="noopener noreferrer">Open local {tool.id === 'connect' ? 'console' : 'app'} ↗</a>
          : <p className="ww-label">Local launch unavailable on this origin.</p>)}
        {tool.id==='astro' && local && <a className="control-secondary" href={astroWorkDeskUrl} target="_blank" rel="noopener noreferrer">Open local Work Desk ↗</a>}
        {tool.kind==='native' && local && <details>
          <summary>Open from local Windows terminal</summary>
          <p>Choose the trusted installed {tool.executable} yourself. This opens only that program and passes no workspace, project or command arguments.</p>
          <code className="ww-code">node scripts/windows-workspace.mjs open {tool.id} "C:\Path\To\{tool.executable}" --confirm {tool.id}</code>
          <p>Check a nominated executable without launching: add <code>--{tool.id} "C:\Path\To\{tool.executable}"</code> to the status command.</p>
        </details>}
      </article>)}
    </div>
    <section className="ww-bridge hub-panel" aria-labelledby="ww-bridge">
      <span className="control-eyebrow">CONNECTION BOUNDARY</span>
      <h2 id="ww-bridge">TGG Connect is the bridge</h2>
      <p>Task approvals, adapter scopes and artifact transfer stay in the existing TGG Connect console. Opening an application does not authorize AI to operate it. Desktop control and local model integration are not verified by this workspace.</p>
      {local ? <><p className="ww-label">Local service availability · manual check</p>
        <button type="button" className="control-secondary" disabled={checkingLive} onClick={()=>void refresh()}>Refresh local service status</button>
        <p role="status">{liveNotice || 'Local services have not been checked.'}{liveReport&&!parseServiceReport(liveReport,now)?' Snapshot expired; refresh to check again.':''}</p>
        {liveReport && <p>Service check: {new Date(liveReport.checkedAt).toLocaleTimeString()} · expires in five minutes. This does not establish model readiness or action authority.</p>}
        <p className="ww-label">Local workspace · operator-only file import</p>
        <p>From this repository in a local terminal, select your installed executables if desired. No scan of projects, no credentials in reports.</p>
        <code className="ww-code">node scripts/windows-workspace.mjs check &gt; windows-status.json</code>
        <label className="ww-upload">Load status report
          <input type="file" accept=".json,application/json" onChange={e=>{const file=e.currentTarget.files?.[0];e.currentTarget.value='';void importReport(file);}} />
        </label>
        <p role="status">{notice || 'No local report imported.'}{receipt && !fresh ? ' Snapshot expired; availability is unknown again.' : ''}</p>
        {fresh && receipt && <p>Checked at {new Date(receipt.checkedAt).toLocaleTimeString()} · {receipt.platform === 'win32' ? 'Windows report' : 'Non-Windows test report'} · expires in five minutes.</p>}
        {receipt && <button type="button" className="control-secondary" onClick={()=>{setReceipt(null);setNotice('Local snapshot cleared.');}}>Clear report</button>}
      </> : <><p className="ww-label">Catalog only · public or remote browser</p>
        <p>Local tools and import are disabled here. On The-Studio, open the repository and run <code>npm run windows:workspace</code> to open the local-only TGG OS.</p>
      </>}
    </section>
    </>}
    <footer className="control-footer">One front door · Connect retains authorization · no automatic jobs, installs, uploads or project changes.</footer>
  </main>;
}
