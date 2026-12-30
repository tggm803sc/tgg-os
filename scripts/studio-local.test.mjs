import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import net from 'node:net';
import http from 'node:http';
import { localUrl, validateConfig, readConnections, createStudioServer } from './studio-local.mjs';
const cfg={schema:1,services:[{id:'world-review',url:'http://127.0.0.1:3333/review.html'},{id:'phone',url:'http://127.0.0.1:3334/'},{id:'ollama',url:'http://127.0.0.1:11434/api/tags'},{id:'desktop',status:'verified',checkedAt:'2026-01-01T00:00:00Z',detail:'Scoped Calculator test passed'}]};
test('restricts all probes to explicit loopback without secrets',()=>{
  for(const endpoint of ['https://example.com/','http://192.168.1.1:1234/','http://user:pass@127.0.0.1:1234/','http://127.0.0.1:1234/?token=secret','http://localhost:3000/','http://127.0.0.1:1234/#token'])assert.throws(()=>localUrl(endpoint));
  assert.throws(()=>validateConfig({schema:1,services:[{id:'unknown',url:'http://127.0.0.1:3333/'}]}));
  assert.throws(()=>validateConfig({schema:1,services:[{id:'ollama',url:'http://127.0.0.1:11434/api/generate'}]}));
  assert.throws(()=>validateConfig({schema:1,services:[{id:'world-review',url:'http://127.0.0.1:3333/',launch:'http://127.0.0.1:9999/'}]}));
  assert.equal(validateConfig(cfg),cfg);
});
test('returns sanitized status, never remote body, and keeps evidence separate',async()=>{
  const calls=[];const mock=async(url,opts)=>{calls.push({url,opts});if(url.includes('3334'))return new Response('private token',{status:403});if(url.includes('11434'))return Response.json({models:[{name:'secret'},{name:'another'}]});return new Response('PRIVATE BODY',{status:200});};
  const r=await readConnections(validateConfig(cfg),mock);
  assert.equal(calls.length,3);assert.ok(calls.every(x=>x.opts.method==='GET'&&x.opts.redirect==='manual'));
  assert.equal(r.services.find(s=>s.id==='world-review').status,'reachable');assert.equal(r.services.find(s=>s.id==='phone').status,'restricted');
  assert.match(r.services.find(s=>s.id==='ollama').detail,/2 installed tags/);assert.equal(r.services.find(s=>s.id==='desktop').evidenceOnly,true);
  assert.equal(r.services.find(s=>s.id==='skydrive').status,'unconfigured');assert.ok(!JSON.stringify(r).includes('secret')&&!JSON.stringify(r).includes('PRIVATE BODY')&&!JSON.stringify(r).includes('private token'));
});
test('loopback companion accepts only same-origin read requests and serves dist',async()=>{
 const reserve=net.createServer();await new Promise((r,j)=>reserve.listen(0,'127.0.0.1',r).once('error',j));const port=reserve.address().port;await new Promise(r=>reserve.close(r));
 const dir=await mkdtemp(path.join(tmpdir(),'tgg-studio-'));await writeFile(path.join(dir,'index.html'),'OS fixture');
 const server=createStudioServer({config:validateConfig({schema:1,services:[]}),dist:dir,port});
 await new Promise((r,j)=>server.listen(port,'127.0.0.1',r).once('error',j));
 try{const origin=`http://127.0.0.1:${port}`;assert.equal(await (await fetch(origin)).text(),'OS fixture');assert.equal((await fetch(origin+'/studio-local/status.json')).status,200);assert.equal((await fetch(origin+'/studio-local/status.json',{headers:{Origin:'https://evil.example'}})).status,403);assert.equal((await fetch(origin+'/studio-local/status.json',{method:'POST'})).status,405);assert.equal((await fetch(origin+'/.git/config')).status,404);
 const badHost=await new Promise((r,j)=>{const x=http.get(origin+'/studio-local/status.json',{headers:{Host:'attacker.example'}},res=>{res.resume();r(res.statusCode);});x.on('error',j);});assert.equal(badHost,403);
 }finally{await new Promise(r=>server.close(r));await rm(dir,{recursive:true,force:true});}
});
