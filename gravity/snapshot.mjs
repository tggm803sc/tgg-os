import {previewChanges} from './changes.mjs';
// Produce a detached candidate tree. Never mutate the supplied source snapshot.
export async function candidateSnapshot(source,changes,allowedPaths){
 if(!(source instanceof Map))throw Error('Source snapshot required');
 const preview=await previewChanges(changes,{allowedPaths,read:async path=>source.get(path)});
 const candidate=new Map(source);
 for(const c of preview)candidate.set(c.path,c.content);
 return {candidate,manifest:preview.map(({path,beforeSha256,afterSha256,changed})=>({path,beforeSha256,afterSha256,changed}))};
}
