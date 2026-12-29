/** TGG OS operator utility. No HTTP server, browser-controlled commands, discovery scans or credentials. */
import http from 'node:http';
import { spawn } from 'node:child_process';
import { realpath, stat } from 'node:fs/promises';
import { resolve, win32 } from 'node:path';
import { pathToFileURL } from 'node:url';
import catalog from '../src/windowsWorkspace/catalog.json' with { type: 'json' };

const CHECK_LIMIT=65536;
const nativeTools = catalog.filter(tool=>tool.kind==='native');
export function nativePathIsAllowed(toolId, path) {
  const tool=nativeTools.find(entry=>entry.id===toolId);
  if(!tool || typeof path!=='string' || !/^[A-Za-z]:\\[^\x00-\x1f:]*$/.test(path)) return false;
  if(path.length>1024 || path.includes('*') || path.includes('?') || path.includes('"')) return false;
  // UNC paths, alternate data streams and device-path indirection never qualify.
  return win32.basename(path).toLowerCase()===tool.executable.toLowerCase();
}
export async function resolveExecutable(toolId,path,platform=process.platform) {
  if(platform!=='win32' || !nativePathIsAllowed(toolId,path)) return null;
  try {
    const exact=await realpath(path);
    if(!nativePathIsAllowed(toolId,exact) || !(await stat(exact)).isFile()) return null;
    return exact;
  } catch {return null;}
}

export function parseArgs(args) {
  if(args[0]==='check'){
    const selected={};
    if((args.length-1)%2) throw new Error('Invalid check options');
    for(let i=1;i<args.length;i+=2){
      const id=args[i].startsWith('--')?args[i].slice(2):'';
      if(Object.hasOwn(selected,id) || !nativePathIsAllowed(id,args[i+1])) throw new Error('Use a known tool and its local Windows executable path');
      selected[id]=args[i+1];
    }
    return {action:'check',selected};
  }
  if(args.length===5 && args[0]==='open' && args[3]==='--confirm' && args[4]===args[1] && nativePathIsAllowed(args[1],args[2])) {
    return {action:'open',id:args[1],path:args[2]};
  }
  throw new Error('Usage: check [--astro|--blender|--unreal "C:\\...\\app.exe"] or open <tool> "<path>" --confirm <tool>');
}

function directLoopbackGet(url) {
  // Only check the exact fixed catalog paths; direct Node HTTP does not follow redirects.
  if(!catalog.some(tool=>tool.kind==='loopback' && tool.checkUrl===url)) throw new Error('Unknown check target');
  return new Promise((resolve,reject)=>{
    let done=false;
    const finish=(error,result)=>{
      if(done)return;
      done=true;clearTimeout(deadline);
      if(error)reject(error);else resolve(result);
    };
    const req=http.get(url,{agent:false,headers:{Accept:'application/json, text/html','Cache-Control':'no-store'}},res=>{
      if(res.statusCode!==200 || Number(res.headers['content-length'])>CHECK_LIMIT) {
        res.destroy();finish(new Error('Unavailable'));return;
      }
      const chunks=[];let received=0;
      res.on('data',chunk=>{
        received+=chunk.length;
        if(received>CHECK_LIMIT){res.destroy();finish(new Error('Too large'));return;}
        chunks.push(chunk);
      });
      res.once('end',()=>finish(null,{status:res.statusCode,body:Buffer.concat(chunks).toString('utf8')}));
      res.once('error',error=>finish(error));
    });
    req.once('error',error=>finish(error));
    const deadline=setTimeout(()=>{req.destroy();finish(new Error('Timed out'));},1800);
  });
}
export function identityMatches(id,response) {
  if(!response || response.status!==200 || typeof response.body!=='string' || Buffer.byteLength(response.body)>CHECK_LIMIT) return false;
  if(id==='connect') {
    try {
      const health=JSON.parse(response.body);
      return health?.ok===true && health.service==='tgg-connect' && health.owner==='TGG' && health.auth_required===true;
    } catch { return false; }
  }
  if(id==='skydrive') return /<title>\s*TGG SkyDrive\s*<\/title>/i.test(response.body) && /<meta\s+name="tgg-app"\s+content="skydrive"\s*\/?\s*>/i.test(response.body);
  return false;
}

export async function checkWorkspace({selected={},platform=process.platform,now=new Date(),request=directLoopbackGet,checkNative=resolveExecutable}={}) {
  const tools=await Promise.all(catalog.map(async tool=>{
    if(tool.kind==='web') return {id:tool.id,status:'web-destination'};
    if(tool.kind==='native') {
      if(!Object.hasOwn(selected,tool.id)) return {id:tool.id,status:'not-checked'};
      const path=selected[tool.id];
      if(platform!=='win32' || !nativePathIsAllowed(tool.id,path)) return {id:tool.id,status:'unavailable'};
      try {return {id:tool.id,status:await checkNative(tool.id,path,platform)?'selected-executable':'unavailable'};}
      catch {return {id:tool.id,status:'unavailable'};}
    }
    try {return {id:tool.id,status:identityMatches(tool.id,await request(tool.checkUrl))?'responding':'unavailable'};}
    catch {return {id:tool.id,status:'unavailable'};}
  }));
  return {schema:'tgg.windows.workspace.v1',checkedAt:now.toISOString(),platform:platform==='win32'?'win32':'other',tools};
}
export async function openNative({id,path},{platform=process.platform,checkNative=resolveExecutable,spawnImpl=spawn}={}) {
  // Called only by the local command's explicit, exact confirmation grammar.
  if(platform!=='win32' || !nativePathIsAllowed(id,path)) throw new Error('Native open requires a selected Windows executable');
  const exe=await checkNative(id,path,platform);
  if(!exe || !nativePathIsAllowed(id,exe)) throw new Error('Trusted executable was not found; nothing launched');
  const process=spawnImpl(exe,[],{shell:false,detached:true,stdio:'ignore',cwd:win32.dirname(exe)});
  await new Promise((resolve,reject)=>{
    process.once('spawn',resolve);
    process.once('error',reject);
  });
  process.unref();
  return {id,launchRequested:true};
}

async function main() {
  const args=parseArgs(process.argv.slice(2));
  if(args.action==='check') console.log(JSON.stringify(await checkWorkspace({selected:args.selected}),null,2));
  else {
    const result=await openNative(args);
    console.log('Launch requested for '+result.id+'. Check the application window before assigning work.');
  }
}
if(process.argv[1] && pathToFileURL(resolve(process.argv[1])).href===import.meta.url) {
  main().catch(()=>{console.error('TGG Windows Workspace: request refused or unavailable. Use a known tool, a trusted local executable and explicit confirmation.');process.exitCode=1;});
}
