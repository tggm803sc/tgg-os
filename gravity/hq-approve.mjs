/** Locally authorized import. Neither HTTP intake nor model output can call approve. */
import {readFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
import {assignmentRunner} from './hq-assignment.mjs';
import {privateAssignmentStore} from './hq-assignment-store.mjs';

export function approvalCli(args,env=process.env){
  const [verb,arg,...extra]=args;
  if(!env.TGG_HQ_APPROVAL_STORE||!arg||extra.length||!['approve','status'].includes(verb))throw Error('Usage: node gravity/hq-approve.mjs approve <private-approval.json> | status <id>');
  const runner=assignmentRunner({withStore:privateAssignmentStore(env.TGG_HQ_APPROVAL_STORE)});
  if(verb==='status')return runner.status(arg);
  const approved=JSON.parse(readFileSync(arg,'utf8'));
  const row=runner.approve(approved);
  return runner.status(row.jobId);
}
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
  try{console.log(JSON.stringify(approvalCli(process.argv.slice(2))));}
  catch(error){console.error(error.code??'approval-input-or-store-invalid');process.exitCode=1;}
}
