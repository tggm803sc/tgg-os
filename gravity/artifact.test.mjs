import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile,rm} from 'node:fs/promises';
import {exportCandidate} from './artifact.mjs';
test('exports detached review artifact without materializing source paths',async()=>{const a=await exportCandidate({candidate:new Map([['src/a.js','new']]),manifest:[]});try{const data=JSON.parse(await readFile(a.path,'utf8'));assert.deepEqual(data.files,[['src/a.js','new']]);}finally{await rm(a.directory,{recursive:true,force:true});}});
