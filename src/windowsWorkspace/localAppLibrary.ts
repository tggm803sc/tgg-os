export const localLibraryKey='tgg.windows.local-app-library.v1';
export const LOCAL_LIBRARY_MAX_BYTES=1024*1024;
export const LOCAL_LIBRARY_MAX_RECORDS=1600;
export type LocalAppId='studio-play-desk'|'video-studio'|'native-chatgpt';
export type LibraryRow={id:string;kind:'app'|'project'|'archive';title:string;version:string;readiness:'verified'|'staged'|'unverified'|'blocked';summary:string;localAppId:LocalAppId|null};
export type LocalLibrary={schema:'tgg.local-app-library.v1';generatedAt:string;records:LibraryRow[]};
const ids=new Set(['studio-play-desk','video-studio','native-chatgpt']),kinds=new Set(['app','project','archive']),states=new Set(['verified','staged','unverified','blocked']);
function exact(value:unknown,keys:string[]):value is Record<string,unknown>{
 return !!value&&typeof value==='object'&&!Array.isArray(value)&&Object.keys(value).length===keys.length&&keys.every(k=>Object.prototype.hasOwnProperty.call(value,k));
}
function safeText(v:unknown,max:number,nonblank=false):v is string{
 return typeof v==='string'&&v.length<=max&&(!nonblank||!!v.trim())&&!/[\u0000-\u001f\u007f]|(?:https?|file):\/\/|[a-z]:[\\/]|\\\\|libfile_[a-z0-9]+/i.test(v);
}
export function parseLocalLibrary(input:unknown,now=Date.now()):LocalLibrary|null{
 if(!exact(input,['schema','generatedAt','records'])||input.schema!=='tgg.local-app-library.v1'||typeof input.generatedAt!=='string'||!Array.isArray(input.records)||input.records.length>LOCAL_LIBRARY_MAX_RECORDS)return null;
 const when=Date.parse(input.generatedAt);
 if(!Number.isFinite(when)||when>now+60000||new Date(when).toISOString()!==input.generatedAt)return null;
 const seen=new Set<string>(),appIds=new Set<string>(),rows:LibraryRow[]=[];
 for(const r of input.records){
  if(!exact(r,['id','kind','title','version','readiness','summary','localAppId'])||typeof r.id!=='string'||!/^[a-z0-9][a-z0-9._-]{0,95}$/.test(r.id)||r.id.startsWith('libfile_')||seen.has(r.id)||
    typeof r.kind!=='string'||!kinds.has(r.kind)||typeof r.readiness!=='string'||!states.has(r.readiness)||!safeText(r.title,160,true)||!safeText(r.version,80)||!safeText(r.summary,300))return null;
  if(r.localAppId!==null&&(typeof r.localAppId!=='string'||!ids.has(r.localAppId)||appIds.has(r.localAppId)||r.kind!=='app'||r.readiness!=='verified'))return null;
  seen.add(r.id);if(r.localAppId!==null)appIds.add(r.localAppId as string);
  rows.push({id:r.id,kind:r.kind as LibraryRow['kind'],title:r.title,version:r.version,readiness:r.readiness as LibraryRow['readiness'],summary:r.summary,localAppId:r.localAppId as LocalAppId|null});
 }
 const result:LocalLibrary={schema:'tgg.local-app-library.v1',generatedAt:input.generatedAt,records:rows};
 if(new TextEncoder().encode(JSON.stringify(result)).length>LOCAL_LIBRARY_MAX_BYTES)return null;
 return result;
}
export function decodeLocalLibrary(raw:string,now=Date.now()):LocalLibrary|null{
 if(new TextEncoder().encode(raw).length>LOCAL_LIBRARY_MAX_BYTES)return null;
 try{return parseLocalLibrary(JSON.parse(raw.replace(/^\uFEFF/,'')),now)}catch{return null;}
}
export function getLocalLibrary(local:boolean,storage:Pick<Storage,'getItem'>,now=Date.now()){
 if(!local)return null;
 try{return decodeLocalLibrary(storage.getItem(localLibraryKey)||'',now)}catch{return null;}
}
export function libraryFilter(rows:LibraryRow[],query:string,kind:string,readiness:string){
 const q=query.trim().toLowerCase().slice(0,160);
 return rows.filter(r=>(kind==='all'||r.kind===kind)&&(readiness==='all'||r.readiness===readiness)&&[r.title,r.version,r.summary].some(v=>v.toLowerCase().includes(q)));
}
export const videoStudioUrl='http://127.0.0.1:42173/';

export const nativeChatgptUrl='http://127.0.0.1:8767/';
