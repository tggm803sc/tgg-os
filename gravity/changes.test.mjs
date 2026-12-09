import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {previewChanges,validateChanges} from './changes.mjs';
const c={path:'src/example.js',beforeSha256:createHash('sha256').update('old').digest('hex'),content:'new'};
test('preview checks exact source hash without writing',async()=>{const p=await previewChanges([c],{allowedPaths:[c.path],read:async()=> 'old'});assert.equal(p[0].changed,true);await assert.rejects(previewChanges([c],{allowedPaths:[c.path],read:async()=> 'different'}));});
test('rejects unauthorized, duplicate and traversal paths',()=>{assert.throws(()=>validateChanges([c],[]));assert.throws(()=>validateChanges([c,c],[c.path]));assert.throws(()=>validateChanges([{...c,path:'src/../secret'}],['src/../secret']));});
