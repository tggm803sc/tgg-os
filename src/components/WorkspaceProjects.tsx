import { useState } from 'react';
import registry from '../production/registry.json';
import { loadRoster, parseRoster, storageKey, type Roster } from '../production/operatorRegistry';

export default function WorkspaceProjects({local}: {local:boolean}) {
  const [roster,setRoster]=useState(()=>loadRoster(local));
  const [pending,setPending]=useState<Roster|null>(null);
  const [notice,setNotice]=useState('');
  const [search,setSearch]=useState('');
  const [filter,setFilter]=useState('all');
  const publicRows=registry.repositories.map(name=>({name,visibility:'public',branch:'',url:'https://github.com/tggm803sc/'+name}));
  const current=local?(pending?.repositories??roster?.repositories??publicRows):publicRows;
  const results=current.filter(row=>(filter==='all'||row.visibility===filter) && row.name.toLowerCase().includes(search.trim().toLowerCase()));
  async function importMetadata(file:File|undefined) {
    setNotice('');setPending(null);
    if(!local||!file)return;
    try{
      if(file.size>100000)throw Error();
      const input=parseRoster(JSON.parse((await file.text()).replace(/^\uFEFF/,'')));
      setPending(input);
      setNotice('Metadata preview loaded. Review the count and choose Save local catalog to share this roster with Production Headquarters on this origin.');
    }catch{setNotice('Catalog rejected. Select a metadata-only operator registry with approved repository names, branches, visibility and GitHub URLs.');}
  }
  function saveMetadata(){
    if(!local||!pending)return;
    try{
      localStorage.setItem(storageKey,JSON.stringify(pending));
      setRoster(pending);setPending(null);setNotice('Local catalog saved for both Workspace and Production Headquarters. Nothing uploaded or copied.');
    }catch{setNotice('Browser storage unavailable; keep this catalog as an unsaved preview.');}
  }
  function clearMetadata(){
    if(!local)return;
    try{localStorage.removeItem(storageKey);setRoster(null);setPending(null);setNotice('Local metadata copy removed; repositories and files unchanged.');}
    catch{setNotice('Browser storage unavailable.');}
  }
  return <section className="hub-panel ww-projects" aria-labelledby="ww-projects-title">
    <span className="control-eyebrow">ONE PROJECT CATALOG</span>
    <h2 id="ww-projects-title">Studio catalog</h2>
    <p>{current.length} {local&&(pending||roster)?'operator repository records':'approved public repository records'} · metadata only. Each link opens its existing GitHub repository with normal GitHub account permissions. No project files are copied or uploaded.</p>
    {local?<>
      <label className="ww-upload">Import approved operator registry<input type="file" accept=".json,application/json" onChange={e=>{const file=e.currentTarget.files?.[0];e.currentTarget.value='';void importMetadata(file);}} /></label>
      {pending&&<div className="ww-actions"><button className="control-primary" type="button" onClick={saveMetadata}>Save local catalog</button><button className="control-secondary" type="button" onClick={()=>{setPending(null);setNotice('Unsaved preview discarded.');}}>Discard preview</button></div>}
      {roster&&<button type="button" className="control-secondary" onClick={clearMetadata}>Remove saved catalog copy</button>}
      {notice&&<p role="status">{notice}</p>}
    </>:<p className="ww-label">Phone / remote catalog: public entries only. Private files and authenticated phone-to-Connect access are not enabled by this view.</p>}
    <div className="ww-project-filters">
      <label>Search repositories<input type="search" value={search} onChange={e=>setSearch(e.currentTarget.value)} /></label>
      <label>Visibility<select value={filter} onChange={e=>setFilter(e.currentTarget.value)}><option value="all">All</option><option value="public">Public</option>{local&&<><option value="private">Private</option><option value="internal">Internal</option></>}</select></label>
    </div>
    <p role="status">{results.length} shown</p>
    {results.length?<ul className="ww-project-list">{results.map(repo=><li key={repo.name}><a href={repo.url} target="_blank" rel="noopener noreferrer">{repo.name} ↗</a><span>{repo.visibility}{repo.branch?' · '+repo.branch:''}</span></li>)}</ul>:<p>No matching repositories.</p>}
  </section>;
}
