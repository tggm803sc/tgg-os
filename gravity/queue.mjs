import {randomUUID} from 'node:crypto';
import {createDraft} from './task.mjs';
export function queue(store,allowedRepositories){
 return {
 submit(input){
 const d=createDraft({id:input.clientTaskId,repository:input.repository,prompt:input.prompt});
 if(!allowedRepositories.includes(d.repository))throw new Error('Repository not allowed');
 const jobs=store.read();
 const old=jobs.find(j=>j.clientTaskId===d.id);
 if(old){if(old.repository!==d.repository||old.prompt!==d.prompt)throw new Error('Task ID conflict');return old;}
 const job={jobId:randomUUID(),clientTaskId:d.id,repository:d.repository,prompt:d.prompt,status:'queued',createdAt:d.createdAt};
 store.write([...jobs,job]);return job;
 },
 status(id){return store.read().find(j=>j.jobId===id)??null;}
 };
}
