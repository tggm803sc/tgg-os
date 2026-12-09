import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {candidateSnapshot} from './snapshot.mjs';
test('candidate is detached and original preserved',async()=>{const source=new Map([['src/a.js','old'],['src/b.js','keep']]);const change={path:'src/a.js',beforeSha256:createHash('sha256').update('old').digest('hex'),content:'new'};const r=await candidateSnapshot(source,[change],['src/a.js']);assert.equal(source.get('src/a.js'),'old');assert.equal(r.candidate.get('src/a.js'),'new');assert.equal(r.candidate.get('src/b.js'),'keep');assert.equal(r.manifest[0].changed,true);});
