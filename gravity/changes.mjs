import {createHash} from 'node:crypto';
const digest=text=>createHash('sha256').update(text).digest('hex');
export function validateChanges(changes,allowedPaths){
 if(!Array.isArray(changes)||!changes.length||changes.length>20)throw Error('Invalid change batch');
 const seen=new Set();
 return changes.map(c=>{
 if(!c||typeof c.path!=='string'||!allowedPaths.includes(c.path)||c.path.split('/').some(p=>!p||p==='.'||p==='..'||p.startsWith('.'))||c.path.includes('\\')||seen.has(c.path))throw Error('Path not authorized');
 if(typeof c.beforeSha256!=='string'||!/^[a-f0-9]{64}$/.test(c.beforeSha256)||typeof c.content!=='string'||Buffer.byteLength(c.content)>100000)throw Error('Invalid change');
 seen.add(c.path);return {path:c.path,beforeSha256:c.beforeSha256,content:c.content};
 });
}
export async function previewChanges(changes,{allowedPaths,read}){
 const clean=validateChanges(changes,allowedPaths);
 return Promise.all(clean.map(async c=>{const before=await read(c.path);if(typeof before!=='string'||digest(before)!==c.beforeSha256)throw Error('Stale source: '+c.path);return {...c,afterSha256:digest(c.content),changed:before!==c.content};}));
}
