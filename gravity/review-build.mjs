import {buildProposal} from './build-proposal.mjs';
// Explicit operator-owned scope; no job can select additional source files.
export function reviewBuilder(scopes,options){
 return async job=>{
 const scope=scopes.get(job.repository);
 if(!scope)throw Error('No approved build scope');
 return buildProposal(job,{source:scope.source,allowedPaths:scope.allowedPaths,model:options.model,fetcher:options.fetcher});
 };
}
