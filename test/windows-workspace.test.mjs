import test from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { mkdtemp, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { parseNativeCatalogHash, saveImportedCatalog } from '../src/windowsWorkspace/nativeCatalogHandoff.ts';
import { parseRoster, storageKey } from '../src/production/operatorRegistry.ts';
import { localWorkspace, parseReceipt, statusFor, tools } from '../src/windowsWorkspace/model.ts';
import { checkWorkspace, identityMatches, nativePathIsAllowed, openNative, parseArgs, resolveExecutable } from '../scripts/windows-workspace.mjs';
const now=new Date('2026-12-29T13:00:00.000Z');
const path='C:\\Program Files\\Blender Foundation\\Blender\\blender.exe';
const sky='<html><head><title>TGG SkyDrive</title><meta name="tgg-app" content="skydrive"></head></html>';
const connect=JSON.stringify({ok:true,service:'tgg-connect',owner:'TGG',auth_required:true});
test('local-only guard excludes public hosting and malformed origins',()=>{
  for(const value of ['http://127.0.0.1:3002','http://localhost:3002'])assert.equal(localWorkspace(value),true);
  for(const value of ['https://tggm803sc.github.io','http://127.0.0.1:3003','http://localhost.evil:3002','http://evil@localhost:3002','https://127.0.0.1:3002'])assert.equal(localWorkspace(value),false);
});
test('strict, fresh receipt is an in-memory availability observation, not launch authorization', async()=>{
  const report=await checkWorkspace({now,platform:'win32',selected:{blender:path},checkNative:async()=>path,request:async url=>({status:200,body:url.endsWith('/health')?connect:sky})});
  assert.deepEqual(parseReceipt(report,+now),report);
  const blender=tools.find(tool=>tool.id==='blender');
  assert.match(statusFor(blender,report,+now),/Selected executable found/);
  assert.equal(statusFor(blender,report,+now+300001),'Not checked');
  for(const bad of [
    {...report,token:'no'}, {...report,checkedAt:'bogus'}, {...report,checkedAt:new Date(+now+30000).toISOString()},
    {...report,checkedAt:new Date(+now-300001).toISOString()},
    {...report,tools:[...report.tools,report.tools[0]]},
    {...report,tools:report.tools.map(r=>r.id==='blender'?{...r,status:'responding'}:r)},
    {...report,tools:report.tools.map(r=>r.id==='blender'?{...r,path}:r)},
    {...report,platform:'other'},
  ])assert.equal(parseReceipt(bad,+now),null);
  assert.doesNotMatch(JSON.stringify(report),/Program Files|token|password|http:|\\\\/);
});
test('only fixed loopback targets are checked and unexpected services fail closed', async()=>{
  const observed=[];
  const report=await checkWorkspace({now,platform:'other',selected:{blender:path},checkNative:async()=>{throw Error('must not execute')},request:async url=>{
    observed.push(url);return {status:200,body:url.endsWith('/health')?connect:sky};
  }});
  assert.deepEqual(observed.sort(),['http://127.0.0.1:10050/health','http://127.0.0.1:10052/skydrive/']);
  assert.deepEqual(report.tools.map(r=>r.status),['responding','responding','not-checked','web-destination','unavailable','not-checked']);
  assert.equal(identityMatches('connect',{status:200,body:'{"ok":true}'}),false);
  assert.equal(identityMatches('skydrive',{status:200,body:'<title>TGG SkyDrive</title>'}),false);
  assert.equal(identityMatches('skydrive',{status:404,body:sky}),false);
  assert.equal(identityMatches('connect',{status:302,body:connect}),false);
  assert.equal(identityMatches('connect',{status:200,body:connect+' '.repeat(65536)}),false);
  const unavailable=await checkWorkspace({now,request:async()=>{throw Error('offline')}});
  assert.equal(unavailable.tools[0].status,'unavailable');
  assert.equal(unavailable.tools[1].status,'unavailable');
});
test('local launch refuses arbitrary commands, extra args, relative/UNC/device path, and unconfirmed tools',()=>{
  assert.equal(nativePathIsAllowed('blender',path),true);
  for(const p of ['blender.exe','C:blender.exe','C:\\Windows\\cmd.exe','\\\\host\\share\\blender.exe','\\\\?\\C:\\blender.exe','C:\\blender.exe:evil','C:\\bad?\\blender.exe','C:\\bad"\\blender.exe','C:\\blender.exe -P run.py'])assert.equal(nativePathIsAllowed('blender',p),false,p);
  assert.deepEqual(parseArgs(['open','blender',path,'--confirm','blender']),{action:'open',id:'blender',path});
  assert.deepEqual(parseArgs(['check','--blender',path]),{action:'check',selected:{blender:path}});
  for(const args of [['open','blender',path],['open','blender',path,'--confirm','unreal'],['open','blender',path,'--confirm','blender','--script'],['open','cmd','C:\\cmd.exe','--confirm','cmd'],['check','--connect',path],['check','--blender',path,'--blender',path]]) assert.throws(()=>parseArgs(args));
});
test('approved local launch uses exact executable without shell, arguments or inherited working directory',async()=>{
  let count=0;
  let spawned;
  const fake=()=>{count++;let p=new EventEmitter();p.unref=()=>{};queueMicrotask(()=>p.emit('spawn'));return p;};
  const result=await openNative({id:'blender',path},{platform:'win32',checkNative:async()=>path,spawnImpl:(...args)=>{spawned=args;return fake()}});
  assert.deepEqual(result,{id:'blender',launchRequested:true});
  assert.equal(count,1);
  assert.deepEqual(spawned,[path,[],{shell:false,detached:true,stdio:'ignore',cwd:'C:\\Program Files\\Blender Foundation\\Blender'}]);
  await assert.rejects(openNative({id:'blender',path},{platform:'other',spawnImpl:fake}));
  await assert.rejects(openNative({id:'blender',path},{platform:'win32',checkNative:async()=>null,spawnImpl:fake}));
  await assert.rejects(openNative({id:'blender',path},{platform:'win32',checkNative:async()=>'C:\\cmd.exe',spawnImpl:fake}));
  assert.equal(count,1);
  assert.equal(await resolveExecutable('blender','C:\\missing-tgg-workspace\\blender.exe','other'),null);
});

test('Windows nominated lookup uses actual local file metadata without launching', {skip:process.platform!=='win32'}, async()=>{
  const folder=await mkdtemp(join(tmpdir(),'tgg-workspace-check-'));
  try{
    const exe=join(folder,'blender.exe');
    await writeFile(exe,'fixture, not executable');
    const resolved=await resolveExecutable('blender',exe,'win32');
    assert.ok(resolved?.toLowerCase().endsWith('blender.exe'));
    const report=await checkWorkspace({platform:'win32',selected:{blender:exe},request:async()=>{throw Error('fixture unavailable')}});
    assert.equal(report.tools.find(t=>t.id==='blender').status,'selected-executable');
    assert.equal(await resolveExecutable('unreal',exe,'win32'),null);
    assert.doesNotMatch(JSON.stringify(report),/tgg-workspace-check-/);
  }finally{await rm(folder,{recursive:true,force:true})}
});

test('shared project registry accepts metadata-only rows and rejects paths, credentials and unapproved owners',()=>{
  const expected={repositories:[{name:'fixture-one',visibility:'private',branch:'main',url:'https://github.com/tggm803sc/fixture-one'},{name:'fixture-two',visibility:'public',branch:'review/test',url:'https://github.com/tggm803sc/fixture-two'}],privateReadiness:[]};
  assert.deepEqual(parseRoster(expected),expected);
  const row=expected.repositories[0];
  for(const input of [
    {...expected,path:'C:\\private'}, {...expected,repositories:[{...row,token:'secret'}]},
    {...expected,repositories:[{...row,url:'https://github.com/other/fixture-one'}]},
    {...expected,repositories:[{...row,url:'https://github.com/tggm803sc/fixture-one?token=abc'}]},
    {...expected,repositories:[{...row,branch:'../private'}]},
    {...expected,repositories:[row,{...row,name:'Fixture-One',url:'https://github.com/tggm803sc/Fixture-One'}]},
    {...expected,privateReadiness:[{title:'fixture',gates:['https://github.com/tggm803sc/fixture-one?token=bad']}]},
  ])assert.throws(()=>parseRoster(input));
});

test('native catalog fragment is local-only, exact and has no data or URL field',()=>{
 const nonce='a'.repeat(64),hash='#windows?catalogPort=54321&catalogNonce='+nonce;
 assert.deepEqual(parseNativeCatalogHash(hash,'http://127.0.0.1:3002'),{port:54321,nonce});
 for(const invalid of [hash+'&url=https://bad',hash+'&catalogPort=54322',hash.replace('54321','3002'),hash.replace('54321','99999'),hash.replace(nonce,'short')])assert.equal(parseNativeCatalogHash(invalid,'http://127.0.0.1:3002'),null);
 assert.equal(parseNativeCatalogHash(hash,'http://127.0.0.1:3003'),null);
 assert.equal(parseNativeCatalogHash(hash,'https://tggm803sc.github.io'),null);
});
test('native import saves only empty registry, recognizes identical data and preserves all conflicting existing values',()=>{
 const d={repositories:[{name:'fixture-one',visibility:'private',branch:'main',url:'https://github.com/tggm803sc/fixture-one'}],privateReadiness:[]};
 const memory=new Map(),store={getItem:k=>memory.get(k)??null,setItem:(k,v)=>memory.set(k,v)};
 assert.deepEqual(saveImportedCatalog(d,store),{status:'saved',count:1});
 assert.deepEqual(saveImportedCatalog(d,store),{status:'unchanged',count:1});
 const original=memory.get(storageKey);
 assert.deepEqual(saveImportedCatalog({repositories:[],privateReadiness:[]},store),{status:'held',count:0});
 assert.equal(memory.get(storageKey),original);
 memory.set(storageKey,'malformed legacy bytes');
 assert.deepEqual(saveImportedCatalog(d,store),{status:'held',count:1});
 assert.equal(memory.get(storageKey),'malformed legacy bytes');
 assert.throws(()=>saveImportedCatalog({...d,secret:'fixture'},store));
 assert.equal(memory.get(storageKey),'malformed legacy bytes');
});
