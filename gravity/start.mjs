import {assignmentRunner} from './hq-assignment.mjs';
import {privateAssignmentStore,watchApprovedAssignments} from './hq-assignment-store.mjs';
import {createHqGithub} from './hq-github.mjs';
import {makeServer,fileStore} from './server.mjs';
import {proposalRunner} from './runner.mjs';
import {planJob} from './planner.mjs';
import {createClaims} from './claims.mjs';
import {resolve} from 'node:path';
const token=process.env.TGG_GRAVITY_TOKEN;
const origin=process.env.TGG_GRAVITY_ORIGIN;
if(!origin||new URL(origin).protocol!=='https:'||new URL(origin).origin!==origin)throw new Error('Set TGG_GRAVITY_ORIGIN to the trusted HTTPS frontend origin');
const repositories=(process.env.TGG_GRAVITY_REPOS??'').split(',').map(x=>x.trim()).filter(Boolean);
if(!repositories.length)throw new Error('Set TGG_GRAVITY_REPOS');
if(!process.env.TGG_GRAVITY_STORE)throw new Error('Set TGG_GRAVITY_STORE to a private persistent file outside the checkout');
const store=fileStore(resolve(process.env.TGG_GRAVITY_STORE));
const server=makeServer({token,origin,repositories,store,planning:Boolean(process.env.TGG_GRAVITY_MODEL)});
if(process.env.TGG_GRAVITY_MODEL){
 const workerId=(process.env.TGG_GRAVITY_WORKER??'local').replace(/[^A-Za-z0-9_-]/g,'-').slice(0,64)||'local';
 const leaseMs=Number(process.env.TGG_GRAVITY_LEASE??120000);
 const claims=createClaims(store,{leaseMs});
 const runner=proposalRunner(store,j=>planJob(j,{model:process.env.TGG_GRAVITY_MODEL}),{claims,workerId});
 runner.recover();
 setInterval(()=>runner.tick().catch(()=>console.error('Queue tick failed')),2000);
}
if(process.env.TGG_HQ_APPROVAL_STORE){
  const path=process.env.TGG_HQ_APPROVAL_STORE;
  // Explicit local opt-in; no new remote approval or merge endpoint.
  const host=createHqGithub({token:process.env.TGG_HQ_GITHUB_TOKEN});
  const scopedBuilder=assignmentRunner({withStore:privateAssignmentStore(path),host});
  const stop=watchApprovedAssignments(path,scopedBuilder);
  server.once('close',stop);
}
server.listen(Number(process.env.PORT??8787),'127.0.0.1',()=>console.log('Gravity queue listening on loopback; HTTPS proxy required. AI execution disabled.'));
