import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile,rm} from 'node:fs/promises';
import {buildProposal} from './build-proposal.mjs';
test('model changes become review artifact without modifying source',async()=>{
 const source=new Map([['src/a.js','old'],['private.txt','secret']]);
 const result=await buildProposal({prompt:'fix'},{source,allowedPaths:['src/a.js'],model:'local',fetcher:async(url,opts)=>{const files=JSON.parse(JSON.parse(opts.body).messages[1].content).files;assert.equal(files.length,1);return {ok:true,json:async()=>({message:{content:JSON.stringify({changes:[{path:files[0].path,beforeSha256:files[0].beforeSha256,content:'new'}]})}})};}});
 try{assert.equal(result.execution,false);assert.equal(source.get('src/a.js'),'old');assert.deepEqual(JSON.parse(await readFile(result.artifact.path,'utf8')).files,[['src/a.js','new']]);}finally{await rm(result.artifact.directory,{recursive:true,force:true});}
});
test('model cannot expand approved source scope',async()=>{await assert.rejects(buildProposal({prompt:'fix'},{source:new Map([['a.js','old']]),allowedPaths:['a.js'],model:'local',fetcher:async()=>({ok:true,json:async()=>({message:{content:JSON.stringify({changes:[{path:'secret.js',beforeSha256:'0'.repeat(64),content:'bad'}]})}})})}),/Path not authorized/);});
