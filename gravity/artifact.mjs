import {mkdtemp,writeFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
// Export a review artifact, not an executable workspace.
export async function exportCandidate({candidate,manifest}){
 if(!(candidate instanceof Map)||!Array.isArray(manifest))throw Error('Invalid candidate');
 const entries=Array.from(candidate.entries());
 if(entries.length>200||entries.some(([p,c])=>typeof p!=='string'||typeof c!=='string'))throw Error('Invalid artifact');
 const payload=JSON.stringify({version:1,files:entries,manifest});
 if(Buffer.byteLength(payload)>5000000)throw Error('Artifact too large');
 const directory=await mkdtemp(join(tmpdir(),'tgg-gravity-'));
 try{const path=join(directory,'candidate.json');await writeFile(path,payload,{flag:'wx',mode:0o600});return {directory,path};}catch(e){await rm(directory,{recursive:true,force:true});throw e;}
}
