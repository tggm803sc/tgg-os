/** Locally authorized import. Neither HTTP intake nor model output can call approve. */
import {readFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
import {createHqGithub} from './hq-github.mjs';
import {assignmentRunner} from './hq-assignment.mjs';
import {privateAssignmentStore} from './hq-assignment-store.mjs';

export function approvalCli(args,env=process.env,{makeStore=privateAssignmentStore,makeHost=createHqGithub,readPolicy=readFileSync}={}){
  const [verb,arg,policy,...extra]=args;
  if(!env.TGG_HQ_APPROVAL_STORE||!arg||extra.length||(policy&&verb!=='verify')||!['approve','status','observe','verify'].includes(verb))throw Error('Usage: node gravity/hq-approve.mjs approve <private-approval.json> | status <id> | observe <id> | verify <id> [local-check-policy.json]');
  const runner=assignmentRunner({withStore:makeStore(env.TGG_HQ_APPROVAL_STORE),
    host:['observe','verify'].includes(verb)?makeHost({token:env.TGG_HQ_GITHUB_TOKEN}):undefined});
  if(verb==='status')return runner.status(arg);
  if(verb==='observe')return runner.observe(arg);
  if(verb==='verify')return runner.verify(arg,policy?JSON.parse(readPolicy(policy,'utf8')):null);
  const approved=JSON.parse(readFileSync(arg,'utf8'));
  const row=runner.approve(approved);
  return runner.status(row.jobId);
}
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
  try{console.log(JSON.stringify(await approvalCli(process.argv.slice(2))));}
  catch(error){console.error(error.code??'approval-input-or-store-invalid');process.exitCode=1;}
}
