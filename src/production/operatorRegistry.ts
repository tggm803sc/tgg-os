/** One metadata-only operator registry shared by Headquarters and local Workspace. */
export const storageKey='tgg.hq.operator-registry.v1';
const OWNER='tggm803sc';
const ROOT='https://github.com/'+OWNER+'/';
export type Roster={
  repositories:{name:string; visibility:'public'|'private'|'internal'; branch:string; url:string}[];
  privateReadiness:{title:string; gates:string[]}[];
};
function keys(value:unknown, expected:string[]):value is Record<string,unknown>{
  if(!value || typeof value!=='object' || Array.isArray(value)) return false;
  return Object.keys(value).length===expected.length && Object.keys(value).every(k=>expected.includes(k));
}
function repoName(value:unknown):value is string{
  return typeof value==='string' && /^[A-Za-z0-9._-]{1,100}$/.test(value) && value!=='.' && value!=='..';
}
function branchName(value:unknown):value is string {
  return typeof value==='string' && value.length<=255 && value.length>0 && !/[\x00-\x20\x7F~^:?*\[\\]/.test(value)
    && !value.includes('..') && !value.includes('@{') && !value.startsWith('/') && !value.endsWith('/') && !value.includes('//')
    && value.split('/').every(part=>part.length>0 && !part.startsWith('.') && !part.endsWith('.') && !part.endsWith('.lock'));
}
function evidenceLink(value:unknown):value is string {
  if(typeof value!=='string' || value.length>1000 || !value.startsWith(ROOT))return false;
  try {
    const parsed=new URL(value);
    const parts=parsed.pathname.split('/');
    return parsed.origin==='https://github.com' && !parsed.username && !parsed.password && !parsed.search
      && parts[1]===OWNER && repoName(parts[2]) && !parsed.pathname.includes('%') && !parsed.pathname.includes('\\');
  } catch{return false;}
}
export function parseRoster(input:unknown): Roster {
  if(!keys(input,['repositories','privateReadiness']) || !Array.isArray(input.repositories)
    || !Array.isArray(input.privateReadiness) || input.repositories.length>100 || input.privateReadiness.length>100) throw new Error('Invalid operator registry');
  const seen=new Set<string>();
  const repositories:Roster['repositories']=[];
  for(const row of input.repositories) {
    if(!keys(row,['name','visibility','branch','url']) || !repoName(row.name) || seen.has(row.name.toLowerCase()) || !branchName(row.branch)
      || (row.visibility!=='public' && row.visibility!=='private' && row.visibility!=='internal') || row.url!==ROOT+row.name) throw new Error('Invalid operator registry entry');
    seen.add(row.name.toLowerCase());
    repositories.push({name:row.name,visibility:row.visibility,branch:row.branch,url:row.url});
  }
  const privateReadiness:Roster['privateReadiness']=[];
  for(const row of input.privateReadiness){
    if(!keys(row,['title','gates']) || typeof row.title!=='string' || row.title.length>200|| /[\x00-\x1F\x7F]/.test(row.title) || !Array.isArray(row.gates)
     || row.gates.length>5 || row.gates.some(link=>link!==''&&!evidenceLink(link))) throw new Error('Invalid operator gate record');
    privateReadiness.push({title:row.title,gates:row.gates as string[]});
  }
  return {repositories,privateReadiness};
}
// Avoid reading private device metadata on public or remote origins. The
// operator import may be saved only on the known local OS workspace origin.
export function loadRoster(local: boolean):Roster|null{
  if(!local) return null;
  try{
    const value=localStorage.getItem(storageKey);
    return value?parseRoster(JSON.parse(value)):null;
  }catch{return null;}
}
