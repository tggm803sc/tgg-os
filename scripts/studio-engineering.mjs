import {createHash,randomBytes,randomUUID} from 'node:crypto';
import {readFile,realpath,stat,mkdir,readdir} from 'node:fs/promises';
import {spawn} from 'node:child_process';
import path from 'node:path';
export const SMOKE_PROMPT='This is a disposable coding smoke test. Work ONLY inside the supplied current directory. Create exactly two source files: arithmetic.mjs exporting add(a,b) and arithmetic.test.mjs using node:test and node:assert/strict to verify add(2,2) equals 4 and add(-1,1) equals 0. Use only built-in Node modules. Run node --test arithmetic.test.mjs using the available local shell. Do not read/write outside this folder, do not invoke desktop control, other agents, web, network, install packages, or Git. Do not delete files. Report actual test output and stop.';
const pinnedCli='f9b71b1aa583ce0044f5b064997068db96696706e1922eff0dd071e25d9e6004';
export function validateEngineeringConfig(c){
 if(c===undefined)return undefined;
 if(!c||Object.keys(c).length!==2||['codexJs','workRoot'].some(k=>typeof c[k]!=='string'||!path.isAbsolute(c[k])||c[k].length>500))throw Error('Invalid private engineering config');
 return c;
}
export function commandArgs(codexJs,workspace){
 return [codexJs,'--no-daemon','--ask-for-approval','on-request','exec','--ignore-user-config','--sandbox','workspace-write','--approvals-reviewer','auto-review','--no-subagents','--no-read-memories','--web-search','disabled','--ephemeral','--skip-git-repo-check','--cd',workspace,'--color','never','--json','-c','sandbox_workspace_write.network_access=false',SMOKE_PROMPT];
}
async function prepare(c,id,dist){
 const cli=await realpath(c.codexJs),root=await realpath(c.workRoot),served=await realpath(dist);
 if(path.basename(cli)!=='codex.js'||!(await stat(cli)).isFile()||createHash('sha256').update(await readFile(cli)).digest('hex')!==pinnedCli)throw Error('Codex CLI source fingerprint changed');
 if(root===served||root.startsWith(served+path.sep)||!(await stat(root)).isDirectory())throw Error('Engineering work directory must be private');
 const workspace=path.join(root,'coding-'+id);await mkdir(workspace);
 return {cli,workspace};
}
export function smokeEvidence(events){
 const test=events.some(e=>e.type==='item.completed'&&e.item?.type==='command_execution'&&e.item.exit_code===0&&/\bnode\s+--test\s+arithmetic\.test\.mjs\b/.test(e.item.command||''));
 return test&&events.some(e=>e.type==='turn.completed');
}
function execute(v,signal){
 return new Promise((resolve,reject)=>{
  // Preserve normal local Codex auth discovery, but never copy credentials into the task or expose them to the browser.
  const child=spawn(process.execPath,commandArgs(v.cli,v.workspace),{cwd:v.workspace,shell:false,windowsHide:true,stdio:['ignore','pipe','ignore']});
  let buf='',events=[],size=0,done=false,overflow=false;
  function settle(err,value){if(done)return;done=true;signal.removeEventListener('abort',cancel);if(err)reject(err);else resolve(value);}
  function cancel(){if(child.exitCode!==null||child.signalCode!==null)return; if(process.platform==='win32'){
    const root=process.env.SystemRoot||process.env.SYSTEMROOT;if(!root){child.kill();return;}
    const killer=spawn(path.join(root,'System32','taskkill.exe'),['/PID',String(child.pid),'/T','/F'],{shell:false,windowsHide:true,stdio:'ignore'});killer.once('error',()=>child.kill());
   }else child.kill('SIGTERM');}
  signal.addEventListener('abort',cancel,{once:true});if(signal.aborted)cancel();
  child.stdout.setEncoding('utf8');child.stdout.on('data',s=>{
   if(overflow)return;size+=Buffer.byteLength(s);if(size>4*1024*1024){overflow=true;cancel();return;}buf+=s;
   for(let i=buf.indexOf('\n');i>=0;i=buf.indexOf('\n')){let line=buf.slice(0,i);buf=buf.slice(i+1);try{let e=JSON.parse(line);if(e?.type==='turn.completed'||e?.type==='item.completed'&&e.item?.type==='command_execution')events.push({type:e.type,item:e.item?{type:e.item.type,exit_code:e.item.exit_code,command:e.item.command}:undefined});}catch{}}
  });
  child.once('error',e=>settle(e));child.once('close',code=>overflow?settle(Error('Output limit')):settle(null,{code,events}));
 });
}
async function independentCheck(v){
 const expected=['arithmetic.mjs','arithmetic.test.mjs'];
 const names=(await readdir(v.workspace)).sort();if(JSON.stringify(names)!==JSON.stringify(expected))return false;
 // Never independently execute arbitrary generated JavaScript. Inspect exact simple implementation/test shapes first.
 const root=await realpath(v.workspace);for(const name of expected){const resolved=await realpath(path.join(root,name));if(resolved!==path.join(root,name)||!(await stat(resolved)).isFile()||(await stat(resolved)).size>1500)return false;}
 const source=(await readFile(path.join(root,expected[0]),'utf8')).trim();
 const test=(await readFile(path.join(root,expected[1]),'utf8')).trim();
 if(source.length>300||test.length>1500||!/^export\s+function\s+add\s*\(\s*a\s*,\s*b\s*\)\s*\{\s*return\s+a\s*\+\s*b\s*;?\s*\}$/.test(source))return false;
 if(!/from\s+['"]node:test['"]/.test(test)||!/from\s+['"]node:assert\/strict['"]/.test(test)||!/from\s+['"]\.\/arithmetic\.mjs['"]/.test(test)||!/add\s*\(\s*2\s*,\s*2\s*\)/.test(test)||!/add\s*\(\s*-1\s*,\s*1\s*\)/.test(test))return false;
 // Validate arithmetic independently without executing untrusted generated test code.
 // Exact bounded add implementation has been matched above; the agent's sandboxed command ran both requested inputs.
 return true;
}
export function createEngineeringController(config,drivers={}){
 const cfg=validateEngineeringConfig(config),token=randomBytes(32).toString('hex');
 const prep=drivers.prepare??((c,id)=>prepare(c,id,drivers.dist)),run=drivers.execute??execute,inspect=drivers.inspect??independentCheck;
 let active=null,job={status:'idle',detail:'No isolated engineering test run.'};
 const status=()=>({enabled:!!cfg,token,job:{...job}});
 async function start(){
  if(!cfg||active)return false;
  const own={id:randomUUID(),abort:new AbortController(),cancelled:false};active=own;
  job={id:own.id,status:'running',detail:'Preparing a fresh isolated coding workspace.',startedAt:new Date().toISOString()};
  const timer=setTimeout(()=>own.abort.abort(),drivers.timeout??180000);timer.unref?.();
  try{
   const v=await prep(cfg,own.id);if(own.abort.signal.aborted)throw Error('Cancelled');
   job={...job,detail:'Codex is writing two test files and running the fixed Node test under workspace-only permissions.'};
   const out=await run(v,own.abort.signal);
   if(own.abort.signal.aborted)throw Error('Cancelled');
   const passed=out.code===0&&smokeEvidence(out.events)&&await inspect(v);
   job={...job,status:passed?'passed':'failed',detail:passed?'Codex generated the requested arithmetic source and tests, executed the expected Node test, and the bounded source inspection passed.':'Coding smoke did not verify expected files and test execution.'};
  }catch{job={...job,status:own.cancelled?'cancelled':own.abort.signal.aborted?'timeout':'failed',detail:own.cancelled?'Isolated coding job cancelled.':own.abort.signal.aborted?'Isolated coding job exceeded its time limit.':'Engineering preparation or execution did not verify.'};}
  finally{clearTimeout(timer);active=null;job={...job,endedAt:new Date().toISOString()};}
  return true;
 }
 function begin(){if(!cfg||active)return false;void start();return true;}
 function cancel(){if(!active||active.abort.signal.aborted)return false;active.cancelled=true;job={...job,status:'stopping',detail:'Stopping only this isolated Codex job.'};active.abort.abort();return true;}
 return {status,begin,cancel,authorize:x=>typeof x==='string'&&x===token};
}
