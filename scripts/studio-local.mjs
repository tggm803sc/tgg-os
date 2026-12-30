import http from 'node:http';
import {createQaController,validateQaConfig} from './studio-qa.mjs';
import {createEngineeringController,validateEngineeringConfig} from './studio-engineering.mjs';
import { readFile, realpath, stat } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const catalog = Object.freeze({
  'world-review': { title: 'TGG World · private review', kind: 'http' },
  'world-qa': { title: 'TGG World · isolated QA', kind: 'http' },
  skydrive: { title: 'TGG SkyDrive · private storage', kind: 'http' },
  phone: { title: 'TGG phone dashboard', kind: 'http' },
  ollama: { title: 'Local AI · Ollama', kind: 'ollama' },
  desktop: { title: 'Desktop control · openSkydive', kind: 'evidence' },
  codex: { title: 'Codex · Drive connector', kind: 'evidence' },
  cline: { title: 'Cline · engineering lane', kind: 'evidence' },
});
const allowed = Object.keys(catalog);
const isoTime = value => typeof value === 'string' && /^\d{4}-\d\d-\d\dT/.test(value) && Number.isFinite(Date.parse(value));
export function localUrl(value) {
  if (typeof value !== 'string' || value.length > 240) throw new Error('Invalid local URL');
  const u = new URL(value);
  if (u.protocol !== 'http:' || u.hostname !== '127.0.0.1' || !u.port || u.username || u.password || u.search || u.hash || !/^\/[A-Za-z0-9_./-]*$/.test(u.pathname) || u.pathname.includes('..')) throw new Error('Only explicit IPv4-loopback HTTP endpoints without credentials, queries or fragments are supported');
  return u.href;
}
export function validateConfig(raw) {
  if (!raw || raw.schema !== 1 || !Array.isArray(raw.services) || raw.services.length > allowed.length) throw new Error('Invalid local configuration');
  const seen = new Set();
  for (const item of raw.services) {
    if (!item || !allowed.includes(item.id) || seen.has(item.id)) throw new Error('Unknown or duplicate service');
    seen.add(item.id);
    const kind = catalog[item.id].kind;
    if (kind === 'evidence') {
      if (!isoTime(item.checkedAt) || !['verified','configured','pending'].includes(item.status) || typeof item.detail !== 'string' || item.detail.length > 180 || item.url !== undefined) throw new Error('Invalid device evidence');
    } else {
      const url = localUrl(item.url);
      if (kind === 'ollama' && new URL(url).pathname !== '/api/tags') throw new Error('Ollama probe must be read-only /api/tags');
      if (item.launch !== undefined) { const launch = localUrl(item.launch); if (new URL(launch).origin !== new URL(url).origin) throw new Error('Launch and probe must share an origin'); }
    }
  }
  validateQaConfig(raw.qa);
  validateEngineeringConfig(raw.engineering);
  return raw;
}
async function cappedJson(response) {
  if (!response.body) throw new Error('Missing response');
  const reader=response.body.getReader(); let size=0; const chunks=[];
  try { while (true) { const r=await reader.read(); if (r.done) break; size+=r.value.byteLength; if(size>256*1024) throw new Error('Response too large'); chunks.push(Buffer.from(r.value)); } return JSON.parse(Buffer.concat(chunks).toString('utf8')); }
  finally { await reader.cancel().catch(()=>{}); }
}
export async function readConnections(cfg, request=fetch) {
  const checkedAt = new Date().toISOString();
  const byId = new Map(cfg.services.map(x=>[x.id,x]));
  const services=await Promise.all(allowed.map(async id=>{
    const info=catalog[id], c=byId.get(id), base={id,title:info.title,kind:info.kind};
    if(!c) return {...base,status:'unconfigured',detail:'No device configuration entered.'};
    if(info.kind==='evidence') return {...base,status:c.status,detail:c.detail,checkedAt:c.checkedAt,evidenceOnly:true};
    const launch=info.kind==='http'?localUrl(c.launch??c.url):undefined;
    try {
      const r=await request(localUrl(c.url),{method:'GET',redirect:'manual',cache:'no-store',credentials:'omit',signal:AbortSignal.timeout(3500)});
      if (info.kind==='ollama' && r.ok) {
        const j=await cappedJson(r); if(!Array.isArray(j.models)) throw new Error('Unexpected response');
        return {...base,status:'reachable',detail:`Local model registry responded · ${j.models.length} installed tags. Inference not tested.`,checkedAt};
      }
      await r.body?.cancel().catch(()=>{});
      if(r.ok) return {...base,status:'reachable',detail:`HTTP ${r.status} · endpoint responded. Features and login not tested.`,checkedAt,launch};
      if([401,403].includes(r.status)) return {...base,status:'restricted',detail:`HTTP ${r.status} · service responded; access required.`,checkedAt,launch};
      return {...base,status:'unverified',detail:`HTTP ${r.status} · service response not verified.`,checkedAt,launch};
    } catch { return {...base,status:'unverified',detail:'No verified response. The service may be stopped, busy, or inaccessible.',checkedAt,launch}; }
  }));
  return {schema:1,checkedAt,services};
}
const mime={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.json':'application/json; charset=utf-8','.png':'image/png','.jpg':'image/jpeg','.svg':'image/svg+xml','.webp':'image/webp','.ico':'image/x-icon','.woff2':'font/woff2'};
export function createStudioServer({config,dist,port,request=fetch,qaController=createQaController(config.qa,{dist}),engineeringController=createEngineeringController(config.engineering,{dist})}) {
  const root=path.resolve(dist); const origin=`http://127.0.0.1:${port}`;
  let pending=null;
  return http.createServer(async (req,res)=>{
    res.setHeader('X-Content-Type-Options','nosniff');res.setHeader('Referrer-Policy','no-referrer');res.setHeader('Cache-Control','no-store');
    const fail=(status,msg)=>{res.writeHead(status,{'Content-Type':'text/plain; charset=utf-8'});res.end(msg);};
    if(req.headers.host!==`127.0.0.1:${port}` || (req.headers.origin && req.headers.origin!==origin) || req.headers['sec-fetch-site']==='cross-site') return fail(403,'Local same-origin access only');
    let u;try{u=new URL(req.url,origin);}catch{return fail(400,'Bad URL');}
    if(u.origin!==origin) return fail(403,'Local same-origin access only');
    if(u.pathname==='/studio-local/engineering.json'){
      if(req.method!=='GET')return fail(405,'GET only');
      res.writeHead(200,{'Content-Type':'application/json; charset=utf-8'});
      return res.end(JSON.stringify(engineeringController.status()));
    }
    if(['/studio-local/engineering/start','/studio-local/engineering/cancel'].includes(u.pathname)){
      if(req.method!=='POST')return fail(405,'POST only');
      if(req.headers.origin!==origin||req.headers['sec-fetch-site']!=='same-origin'||!engineeringController.authorize(req.headers['x-studio-engineering-token'])||req.headers['transfer-encoding']||Number(req.headers['content-length']||0)!==0||u.search)return fail(403,'Explicit same-origin engineering check required');
      const otherBusy=['preparing','running','stopping'].includes(qaController.status().job.status);
      const accepted=u.pathname.endsWith('/start')?!otherBusy&&engineeringController.begin():engineeringController.cancel();
      res.writeHead(accepted?202:409,{'Content-Type':'application/json; charset=utf-8'});return res.end(JSON.stringify(engineeringController.status()));
    }
    if(u.pathname==='/studio-local/qa.json'){
      if(req.method!=='GET')return fail(405,'GET only');
      res.writeHead(200,{'Content-Type':'application/json; charset=utf-8'});
      return res.end(JSON.stringify(qaController.status()));
    }
    if(['/studio-local/qa/start','/studio-local/qa/cancel'].includes(u.pathname)){
      if(req.method!=='POST')return fail(405,'POST only');
      if(req.headers.origin!==origin||req.headers['sec-fetch-site']!=='same-origin'||!qaController.authorize(req.headers['x-studio-qa-token'])||req.headers['transfer-encoding']||Number(req.headers['content-length']||0)!==0||u.search) return fail(403,'Explicit same-origin QA action required');
      const otherBusy=['running','stopping'].includes(engineeringController.status().job.status);
      const accepted=u.pathname.endsWith('/start')?!otherBusy&&await qaController.start():qaController.cancel();
      res.writeHead(accepted?202:409,{'Content-Type':'application/json; charset=utf-8'});
      return res.end(JSON.stringify(qaController.status()));
    }
    if(req.method!=='GET'&&req.method!=='HEAD') return fail(405,'Read-only service');
    if(u.pathname==='/studio-local/status.json'){
      if(req.method!=='GET') return fail(405,'GET only');
      // Single in-flight refresh so repeated clicks never fan out service requests.
      try {
        if(!pending)pending=readConnections(config,request).finally(()=>{pending=null;});
        const payload=JSON.stringify(await pending);res.writeHead(200,{'Content-Type':'application/json; charset=utf-8'});return res.end(payload);
      }catch{return fail(503,'Local status unavailable');}
    }
    try {
      const relative=decodeURIComponent(u.pathname)==='/'?'index.html':decodeURIComponent(u.pathname).slice(1);
      if(!relative||relative.includes('\\')||relative.split('/').some(p=>p==='..'||p.startsWith('.'))) return fail(404,'Not found');
      const candidate=path.resolve(root,relative), real=await realpath(candidate), canonical=await realpath(root);
      if(!real.startsWith(canonical+path.sep)||!(await stat(real)).isFile())return fail(404,'Not found');
      const body=await readFile(real);res.writeHead(200,{'Content-Type':mime[path.extname(real)]??'application/octet-stream'});return res.end(req.method==='HEAD'?undefined:body);
    }catch{return fail(404,'Not found');}
  });
}
if(process.argv[1] && path.resolve(process.argv[1])===fileURLToPath(import.meta.url)) {
  const [file,portText='48774',dist='dist']=process.argv.slice(2);const port=Number(portText);
  if(!file||!Number.isInteger(port)||port<1024||port>65535)throw new Error('Usage: node scripts/studio-local.mjs <private-device-config.json> [port] [dist]');
  const config=validateConfig(JSON.parse(await readFile(file,'utf8')));
  const server=createStudioServer({config,dist,port});server.listen(port,'127.0.0.1',()=>console.log(`TGG OS Studio connections: http://127.0.0.1:${port}/#production`));
}
