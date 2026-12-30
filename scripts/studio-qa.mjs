import {createHash,randomUUID,randomBytes} from 'node:crypto';
import {readFile,realpath,stat} from 'node:fs/promises';
import path from 'node:path';
import {spawn} from 'node:child_process';

export const QA_ORIGIN='http://127.0.0.1:48772';
export const QA_IDS=Object.freeze(['studio-808','family-house','721-east','catawba-road','rock-hill-service','phoenix-drive']);
const pinned=Object.freeze({
  'scripts/run-v6-staged-review-qa.mjs':'b2b96cf5f6b4096858fba38b048b2b894dbf684d16570b35e9de43afc26029f2',
  'public/review-qa/scenario-guard.mjs':'ad29fe22c4ecfcdff2588d744a0135d9a005c89cd6a80e7072c5452af7fbda86',
  'public/review-qa/scenarios.json':'38e28e1dbcf44273c6f7ec0b973381a5eb4f980442c89788be2a06280c0e5573',
});
const allowedFields=['root','evidenceRoot','chrome'];
export function validateQaConfig(c){
 if(c===undefined)return undefined;
 if(!c||Object.keys(c).length!==allowedFields.length||allowedFields.some(k=>typeof c[k]!=='string'||!path.isAbsolute(c[k])||c[k].length>500))throw Error('Invalid private QA config');
 return c;
}
export function summarizeReport(r){
 if(r?.release!=='v6'||!Array.isArray(r.results)||r.results.length>QA_IDS.length||r.results.some(x=>!QA_IDS.includes(x?.scenario)||!['pass','fail'].includes(x.status))||new Set(r.results.map(x=>x.scenario)).size!==r.results.length)throw Error('Invalid QA report');
 const checks=r.results.map(x=>({scenario:x.scenario,status:x.status,checks:Array.isArray(x.checks)?x.checks.length:0}));
 const passed=checks.length===QA_IDS.length&&checks.every(x=>x.status==='pass'&&x.checks>=2)&&r.results.every(x=>Array.isArray(x.checks)&&x.checks.includes('actual checkpoint restored')&&x.checks.includes('normal save untouched')&&Array.isArray(x.errors)&&!x.errors.length)&&!r.runnerError;
 return {checks,passed};
}
async function verifyQa(c,dist){
 const root=await realpath(c.root);const evidence=await realpath(c.evidenceRoot);
 const served=dist?await realpath(dist):null;
 if(root===evidence||evidence.startsWith(root+path.sep)||(served&&(served===evidence||evidence.startsWith(served+path.sep)))||!(await stat(evidence)).isDirectory()||!(await stat(c.chrome)).isFile())throw Error('QA evidence must be a separate directory');
 for(const [rel,hash] of Object.entries(pinned)){
  const file=await realpath(path.join(root,rel));if(!file.startsWith(root+path.sep)||!(await stat(file)).isFile())throw Error('Unsafe QA file');
  if(createHash('sha256').update(await readFile(file)).digest('hex')!==hash)throw Error('QA source hash changed');
 }
 return {runner:path.join(root,'scripts','run-v6-staged-review-qa.mjs'),outRoot:evidence,chrome:await realpath(c.chrome)};
}
function launchQa({runner,out,chrome}){
 // No shell, interpolated commands, model input, user browser profile or network origin supplied by HTTP.
 const env={};for(const k of ['PATH','Path','SystemRoot','SYSTEMROOT','WINDIR','TEMP','TMP','TMPDIR','USERPROFILE','HOME','LOCALAPPDATA','APPDATA','ProgramFiles','ProgramFiles(x86)','CommonProgramFiles','COMSPEC'])if(process.env[k])env[k]=process.env[k];
 env.TGG_CHROME=chrome;
 return spawn(process.execPath,[runner,QA_ORIGIN,out],{env,shell:false,windowsHide:true,detached:process.platform!=='win32',stdio:'ignore'});
}
function stopQa(child){
 if(child.exitCode!==null||child.signalCode!==null||!child.pid)return;
 if(process.platform==='win32'){
  // Scope termination to this sole isolated job's process tree; no general process controls exposed.
  const root=process.env.SystemRoot||process.env.SYSTEMROOT;
  if(!root)return child.kill();
  const kill=spawn(path.join(root,'System32','taskkill.exe'),['/PID',String(child.pid),'/T','/F'],{windowsHide:true,shell:false,stdio:'ignore'});
  kill.once('error',()=>child.kill());
 }else{try{process.kill(-child.pid,'SIGTERM');}catch{child.kill();}}
}
export function createQaController(config,drivers={}){
 const cfg=validateQaConfig(config),token=randomBytes(32).toString('hex');
 const verify=drivers.verify??(c=>verifyQa(c,drivers.dist)),launch=drivers.launch??launchQa,stop=drivers.stop??stopQa;
 const load=drivers.load??(async file=>{if((await stat(file)).size>1024*1024)throw Error('Report too large');return JSON.parse(await readFile(file,'utf8'));});
 let job={status:'idle',detail:'No isolated game QA run yet.'},active=null;
 function status(){return {enabled:!!cfg,token,job:{...job}};}
 async function start(){
  if(!cfg||active) return false;
  const run={id:randomUUID(),cancel:false,child:null,timer:null};active=run;
  job={id:run.id,status:'preparing',startedAt:new Date().toISOString(),detail:'Verifying the fixed V6 QA runner and disposable save harness.'};
  try{
   const v=await verify(cfg);if(run.cancel){job={...job,status:'cancelled',endedAt:new Date().toISOString(),detail:'Cancelled before launch.'};active=null;return true;}
   const out=path.join(v.outRoot,'run-'+run.id);
   const child=launch({...v,out});run.child=child;
   job={...job,status:'running',detail:'Running six isolated V6 browser scenarios. Existing game career remains separate.'};
   let settled=false;
   const finish=async(code)=>{
    if(settled)return;settled=true;clearTimeout(run.timer);
    if(run.cancel){job={...job,status:run.cancel,endedAt:new Date().toISOString(),detail:run.cancel==='timeout'?'QA exceeded its time limit; stopped.':'Isolated QA cancelled.'};}
    else{
     try{const report=summarizeReport(await load(path.join(out,'report.json')));job={...job,status:code===0&&report.passed?'passed':'failed',checks:report.checks,endedAt:new Date().toISOString(),detail:code===0&&report.passed?'All six isolated scenarios passed.':'QA did not verify all six scenarios.'};}
     catch{job={...job,status:'failed',endedAt:new Date().toISOString(),detail:'No complete valid QA report was produced.'};}
    }
    active=null;
   };
   child.once('error',()=>void finish(1));child.once('close',code=>void finish(code));
   run.timer=setTimeout(()=>{if(active===run){run.cancel='timeout';job={...job,status:'stopping',detail:'QA time limit reached; waiting for isolated process exit.'};stop(child);}},drivers.timeout??15*60*1000);run.timer.unref?.();
  }catch{job={...job,status:'failed',endedAt:new Date().toISOString(),detail:'QA source, browser, or report directory could not be verified. Nothing launched.'};active=null;}
  return true;
 }
 function cancel(){
  if(!active||active.cancel)return false;
  active.cancel='cancelled';job={...job,status:'stopping',detail:'Stopping only this isolated QA run.'};if(active.child)stop(active.child);return true;
 }
 return {status,start,cancel,authorize(value){return typeof value==='string'&&value===token;}};
}
