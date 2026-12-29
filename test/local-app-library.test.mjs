import assert from 'node:assert/strict';
import test from 'node:test';
import {decodeLocalLibrary,parseLocalLibrary,getLocalLibrary,libraryFilter,localLibraryKey,LOCAL_LIBRARY_MAX_BYTES} from '../src/windowsWorkspace/localAppLibrary.ts';
const now=Date.now(), stamp=new Date(now).toISOString();
const row=(id,extras={})=>({id,title:'Fixture '+id,kind:'archive',version:'1',readiness:'unverified',summary:'Metadata only',localAppId:null,...extras});
const data=records=>({schema:'tgg.local-app-library.v1',generatedAt:stamp,records});
test('large bounded private catalog retains all records and filters without arbitrary destinations',()=>{
 const rows=Array.from({length:1358},(_,i)=>row('archive-'+i));
 rows[4]=row('video-fixture',{kind:'app',title:'Video fixture',readiness:'verified',localAppId:'video-studio'});
 assert.deepEqual(decodeLocalLibrary(JSON.stringify(data(rows)),now),data(rows));
 assert.equal(libraryFilter(rows,'video','app','verified').length,1);
 const native=row('native-chat-fixture',{kind:'app',readiness:'verified',localAppId:'native-chatgpt'});
 assert.deepEqual(parseLocalLibrary(data([native]),now),data([native]));
 assert.equal(libraryFilter(rows,'','archive','all').length,1357);
});
test('rejects private paths, URLs, raw IDs, extra keys, duplicate IDs, arbitrary launch or invalid source',()=>{
 for(const r of [row('a',{path:'C:\\private'}),row('a',{summary:'file:///C:/secret'}),row('a',{title:'C:\\secret'}),row('a',{summary:'https://bad.test'}),row('libfile_abcdef'),row('a',{summary:'libfile_xyz'}),row('a',{localAppId:'video-studio'}),row('a',{localAppId:'cmd',kind:'app',readiness:'verified'}),row('a',{localAppId:'video-studio',kind:'app',readiness:'staged'})])assert.equal(parseLocalLibrary(data([r]),now),null);
 assert.equal(parseLocalLibrary(data([row('a'),row('a')]),now),null);
 const app=row('a',{kind:'app',readiness:'verified',localAppId:'video-studio'});
 assert.equal(parseLocalLibrary(data([app,{...app,id:'b'}]),now),null);
 assert.equal(parseLocalLibrary({...data([]),generatedAt:'bad'},now),null);
 assert.equal(parseLocalLibrary({...data([]),url:'http://127.0.0.1:22'},now),null);
 assert.equal(parseLocalLibrary(data(Array.from({length:1601},(_,i)=>row('a'+i))),now),null);
 assert.equal(decodeLocalLibrary(' '.repeat(LOCAL_LIBRARY_MAX_BYTES+1),now),null);
});
test('public origin never reads storage; private app data uses independent key',()=>{
 let reads=0;const storage={getItem:k=>{reads++;assert.equal(k,localLibraryKey);return JSON.stringify(data([row('a')]))}};
 assert.equal(getLocalLibrary(false,storage,now),null);assert.equal(reads,0);
 assert.equal(getLocalLibrary(true,storage,now).records.length,1);assert.equal(reads,1);
 assert.notEqual(localLibraryKey,'tgg.hq.operator-registry.v1');
});
