import {applyReceipt} from './task.mjs';
export function workerClient({origin,token,fetcher=globalThis.fetch}) {
 const url=new URL(origin);
 if(url.protocol!=='https:' || url.username || url.password || url.pathname!=='/' || url.search || url.hash) throw new Error('HTTPS worker origin required');
 if(typeof token!=='string'||!token.trim()) throw new Error('Worker authorization required');
 async function request(path,method='GET',body) {
  const response=await fetcher(new URL(path,url),{method,redirect:'error',cache:'no-store',credentials:'omit',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:body===undefined?undefined:JSON.stringify(body)});
  if(!response.ok) throw new Error('Worker HTTP '+response.status);
  return response.json();
 }
 return {
  health:()=>request('/v1/health'),
  async submit(draft){
   if(draft.status!=='draft') throw new Error('Not a draft');
   const receipt=await request('/v1/jobs','POST',{clientTaskId:draft.id,repository:draft.repository,prompt:draft.prompt});
   return applyReceipt(draft,receipt);
  },
  async status(jobId){
   if(typeof jobId!=='string'||! /^[A-Za-z0-9_-]{1,128}$/.test(jobId)) throw new Error('Job ID required');
   const result=await request('/v1/jobs/'+encodeURIComponent(jobId));
   if(result.jobId!==jobId) throw new Error('Mismatched job');
   return result;
  }
 };
}
