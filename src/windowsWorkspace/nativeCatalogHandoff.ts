import { parseRoster, storageKey } from '../production/operatorRegistry.ts';
const origin='http://127.0.0.1:3002';
const maxBytes=100000;
export type NativeCatalogToken={port:number;nonce:string};
type Status='saved'|'unchanged'|'held'|'rejected'|'failed';
export type NativeCatalogReceipt={status:Status;count:number;acknowledged:boolean};

export function parseNativeCatalogHash(hash:string, currentOrigin:string):NativeCatalogToken|null{
  if(currentOrigin!==origin||!hash.startsWith('#windows?'))return null;
  const params=new URLSearchParams(hash.slice('#windows?'.length));
  const keys=[...params.keys()];
  if(keys.length!==2||keys.filter(k=>k==='catalogPort').length!==1||keys.filter(k=>k==='catalogNonce').length!==1)return null;
  const port=params.get('catalogPort')??'',nonce=params.get('catalogNonce')??'';
  if(!/^\d{4,5}$/.test(port)||Number(port)<1024||Number(port)>65535||Number(port)===3002||!/^[a-f0-9]{64}$/.test(nonce))return null;
  return {port:Number(port),nonce};
}
async function readBounded(response:Response):Promise<unknown>{
  if(!response.ok||!response.headers.get('content-type')?.toLowerCase().includes('application/json')||Number(response.headers.get('content-length'))>maxBytes||!response.body)throw Error('Invalid catalog response');
  const reader=response.body.getReader();
  const buffers:Uint8Array[]=[];let count=0;
  try{
    for(;;){
      const {done,value}=await reader.read();if(done)break;
      count+=value.byteLength;if(count>maxBytes){await reader.cancel();throw Error('Catalog too large');}
      buffers.push(value);
    }
  }finally{reader.releaseLock();}
  const all=new Uint8Array(count);let offset=0;
  for(const chunk of buffers){all.set(chunk,offset);offset+=chunk.length;}
  return JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(all));
}
export function saveImportedCatalog(input:unknown,store:Pick<Storage,'getItem'|'setItem'>):{status:Status;count:number}{
  const roster=parseRoster(input);
  const serialized=JSON.stringify(roster),count=roster.repositories.length;
  const existing=store.getItem(storageKey);
  if(existing!==null){
    try{if(JSON.stringify(parseRoster(JSON.parse(existing)))===serialized)return {status:'unchanged',count};}catch{/* Keep even an invalid/legacy existing copy intact. */}
    return {status:'held',count};
  }
  // Existing catalog is never replaced through the one-use native route.
  // The original picker and explicit Save local catalog remain the review path.
  store.setItem(storageKey,serialized);
  return {status:'saved',count};
}
export async function completeNativeCatalogHandoff(token:NativeCatalogToken,currentOrigin:string):Promise<NativeCatalogReceipt>{
  if(currentOrigin!==origin||!parseNativeCatalogHash('#windows?catalogPort='+token.port+'&catalogNonce='+token.nonce,currentOrigin)){
    return {status:'rejected',count:0,acknowledged:false};
  }
  const path='http://127.0.0.1:'+token.port+'/catalog/'+token.nonce;
  let result:{status:Status;count:number}={status:'failed',count:0};
  try{
    const response=await fetch(path,{mode:'cors',credentials:'omit',redirect:'error',cache:'no-store',referrerPolicy:'no-referrer',signal:AbortSignal.timeout(7000)});
    const input=await readBounded(response);
    try{result=saveImportedCatalog(input,window.localStorage);}
    catch{result={status:'rejected',count:0};}
  }catch{/* no data or credentials in diagnostics */}
  let acknowledged=false;
  try{
    const ack=await fetch(path+'/ack',{method:'POST',body:result.status,headers:{'Content-Type':'text/plain'},mode:'cors',credentials:'omit',redirect:'error',cache:'no-store',referrerPolicy:'no-referrer',signal:AbortSignal.timeout(3000)});
    acknowledged=ack.status===204;
  }catch{/* preview keeps result even if starter cannot receive acknowledgement */}
  return {...result,acknowledged};
}
