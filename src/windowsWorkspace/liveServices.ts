import {localWorkspace} from './model';
export const serviceIds=['connect','skydrive','astro','video-studio','native-chatgpt'] as const;
type ServiceId=typeof serviceIds[number];
type Status='auth-boundary'|'app-shell'|'unavailable';
export type ServiceReport={schema:'tgg.local-service-status.v1';checkedAt:string;services:{id:ServiceId;status:Status}[]};
export const astroWorkDeskUrl='http://127.0.0.1:42072/?open=work-desk';
const allowed:Record<ServiceId,readonly Status[]>={connect:['auth-boundary','unavailable'],skydrive:['app-shell','unavailable'],astro:['auth-boundary','unavailable'],'video-studio':['app-shell','unavailable'],'native-chatgpt':['app-shell','unavailable']};
export function parseServiceReport(input:unknown,now=Date.now()):ServiceReport|null{
 if(!input||typeof input!=='object'||Array.isArray(input))return null;
 const x=input as Record<string,unknown>;
 if(Object.keys(x).sort().join(',')!=='checkedAt,schema,services'||x.schema!=='tgg.local-service-status.v1'||typeof x.checkedAt!=='string'||!Array.isArray(x.services)||![3,4,5].includes(x.services.length))return null;
 const when=Date.parse(x.checkedAt);
 if(!Number.isFinite(when)||when>now+1000||now-when>300000||new Date(when).toISOString()!==x.checkedAt)return null;
 const seen=new Set<ServiceId>();
 for(const item of x.services){
  if(!item||typeof item!=='object'||Array.isArray(item)||Object.keys(item).sort().join(',')!=='id,status'||!serviceIds.includes(item.id)||seen.has(item.id)||!allowed[item.id as ServiceId].includes(item.status))return null;
  seen.add(item.id);
 }
 if(!['connect','skydrive','astro'].every(id=>seen.has(id as ServiceId)))return null;
 return x as ServiceReport;
}
export async function refreshLocalServices(origin:string):Promise<ServiceReport>{
 if(!localWorkspace(origin))throw new Error('Local workspace only');
 const result=await fetch('/_tgg/local-service-status',{method:'GET',credentials:'omit',redirect:'error',cache:'no-store',headers:{'X-TGG-Local-Status':'manual'},signal:AbortSignal.timeout(4500)});
 if(!result.ok||!result.headers.get('Content-Type')?.startsWith('application/json'))throw new Error('Launcher status unavailable');
 const text=await result.text();if(text.length>4096)throw new Error('Invalid local status');
 const validated=parseServiceReport(JSON.parse(text));if(!validated)throw new Error('Invalid local status');
 return validated;
}
export function liveServiceLabel(id:string,report:ServiceReport|null,now=Date.now()):string|null{
 const valid=report&&parseServiceReport(report,now);const row=valid?.services.find(s=>s.id===id);
 if(row?.status==='auth-boundary')return 'Local authentication boundary answered · access not verified';
 if(row?.status==='app-shell')return 'App available · unlock not verified';
 if(row?.status==='unavailable')return 'Local service not verified / unavailable';
 return null;
}
