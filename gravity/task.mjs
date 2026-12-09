// Local drafts are not remote jobs. Only a verified worker receipt can mark submission.
export function createDraft({id, repository, prompt, now = Date.now()}) {
  if (typeof id !== 'string' || !id.trim()) throw new Error('Task ID required');
  if (typeof repository !== 'string' || !/^[\w.-]+\/[\w.-]+$/.test(repository)) throw new Error('Invalid repository');
  if (typeof prompt !== 'string' || !prompt.trim() || prompt.length > 20000) throw new Error('Invalid assignment');
  return {version:1,id,repository,prompt:prompt.trim(),status:'draft',createdAt:now};
}
export function applyReceipt(draft, receipt) {
  if (draft.status !== 'draft') throw new Error('Not a draft');
  if (!receipt || receipt.clientTaskId !== draft.id || receipt.repository !== draft.repository || typeof receipt.jobId !== 'string' || !receipt.jobId.trim()) throw new Error('Mismatched worker receipt');
  return {...draft,status:'submitted',jobId:receipt.jobId};
}
export function loadDrafts(storage) {
  const raw = storage.getItem('tgg.gravity.drafts.v1');
  if (raw === null) return [];
  const parsed = JSON.parse(raw);
  if (!Array.isArray(parsed) || parsed.some(x=>!x || x.version!==1 || x.status!=='draft')) throw new Error('Invalid draft store');
  return parsed.map(x=>createDraft({id:x.id,repository:x.repository,prompt:x.prompt,now:x.createdAt}));
}
export function saveDrafts(storage,drafts) {
  if (!Array.isArray(drafts) || drafts.some(x=>x.status!=='draft')) throw new Error('Only local drafts may be saved');
  const clean=drafts.map(x=>createDraft({id:x.id,repository:x.repository,prompt:x.prompt,now:x.createdAt}));
  storage.setItem('tgg.gravity.drafts.v1',JSON.stringify(clean));
}
