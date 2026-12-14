import { useState, type FormEvent } from 'react';
import { readWorldDraft } from './draft-evidence';
import { toolGroups } from './tool-catalog';

export function DraftDesk() {
  const [input,setInput]=useState('');
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState('');
  const [receipt,setReceipt]=useState<Awaited<ReturnType<typeof readWorldDraft>>|null>(null);
  async function submit(e:FormEvent) {
    e.preventDefault();
    if(busy)return;
    setBusy(true);setError('');setReceipt(null);
    try { setReceipt(await readWorldDraft(input.trim())); }
    catch(e){setError(e instanceof Error?e.message:'Unable to verify this draft.');}
    finally {setBusy(false);}
  }
  return <section className="hub-panel" aria-labelledby="tgg-draft-desk">
    <h2 id="tgg-draft-desk">TGG Draft Desk</h2>
    <p>Check one real TGG World PR when you need it. This read-only view does not run jobs or turn a green draft into a release.</p>
    <form onSubmit={e=>void submit(e)}>
      <label>GitHub PR number <input value={input} onChange={e=>setInput(e.target.value)} inputMode="numeric" pattern="[1-9][0-9]{0,8}" maxLength={9} required /></label>
      <button type="submit" className="control-secondary" disabled={busy}>{busy?'Checking…':'Check exact draft'}</button>
    </form>
    <p role="status">{error || receipt?.outcome}</p>
    {receipt && <>
      <p><a href={receipt.href} target="_blank" rel="noopener noreferrer">Open PR</a> · {receipt.head.slice(0,8)} · {receipt.baseLabel}{receipt.draft?' · Draft':''}</p>
      <ul>{receipt.runs.map(r=><li key={r.href}><a href={r.href} target="_blank" rel="noopener noreferrer">{r.label}</a> · {r.result}</li>)}</ul>
    </>}
  </section>;
}

export function ToolCatalog() {
  return <section className="hub-panel" aria-labelledby="tgg-os-native-tools">
    <h2 id="tgg-os-native-tools">TGG tools · build on what exists</h2>
    <p>One Headquarters, not twenty new apps. A proposed TGG name is not a deployed service.</p>
    {toolGroups.map(group=><details key={group.title}><summary>{group.title}</summary>
      <ul>{group.items.map(item=><li key={item.name}><strong>{item.name}</strong> · {item.remit} <em>({item.state})</em></li>)}</ul>
    </details>)}
  </section>;
}
