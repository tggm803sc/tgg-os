import test from 'node:test';
import assert from 'node:assert/strict';
import {proposalRunner} from './runner.mjs';
import {createClaims} from './claims.mjs';

function memoryStore(jobs) {
  let data = jobs.map((job) => ({...job}));
  return {read: () => data, write: (next) => { data = next; }};
}

const queued = {jobId: 'job-1', clientTaskId: 'task-1', repository: 'tggm803sc/tgg-os', prompt: 'Check', status: 'queued'};
const proposal = {kind: 'proposal', plan: 'Inspect tests', execution: false};

test('two runners on one store plan a job once', async () => {
  const store = memoryStore([queued]);
  let plans = 0;
  const planner = async () => {
    plans += 1;
    await new Promise((resolve) => setTimeout(resolve, 10));
    return proposal;
  };
  const first = proposalRunner(store, planner, {concurrency: 1, claims: createClaims(store), workerId: 'worker-a'});
  const second = proposalRunner(store, planner, {concurrency: 1, claims: createClaims(store), workerId: 'worker-b'});
  await Promise.all([first.tick(), second.tick()]);
  assert.equal(plans, 1);
  assert.equal(store.read()[0].status, 'proposal-ready');
  assert.equal(store.read()[0].proposal.plan, 'Inspect tests');
});

test('a finished proposal clears its claim', async () => {
  const store = memoryStore([queued]);
  const runner = proposalRunner(store, async () => proposal, {concurrency: 1, claims: createClaims(store), workerId: 'worker-a'});
  await runner.tick();
  const job = store.read()[0];
  assert.equal(job.claimedBy, undefined);
  assert.equal(job.claimExpiresAt, undefined);
});

test('a failed plan is recorded and a bad planner result is rejected', async () => {
  const store = memoryStore([queued]);
  const failing = proposalRunner(store, async () => { throw new Error('down'); }, {concurrency: 1, claims: createClaims(store), workerId: 'worker-a'});
  await failing.tick();
  assert.equal(store.read()[0].status, 'planning-failed');
  const second = memoryStore([queued]);
  const claiming = proposalRunner(second, async () => ({...proposal, execution: true}), {concurrency: 1, claims: createClaims(second), workerId: 'worker-a'});
  await claiming.tick();
  assert.equal(second.read()[0].status, 'planning-failed');
});

test('recovery reclaims expired claims and requeues interrupted planning', () => {
  let time = 1000;
  const store = memoryStore([
    {...queued, jobId: 'job-1', status: 'planning'},
    {...queued, jobId: 'job-2', status: 'claimed', claimedBy: 'gone', claimExpiresAt: 1500},
    {...queued, jobId: 'job-3', status: 'proposal-ready'},
  ]);
  const claims = createClaims(store, {leaseMs: 1000, now: () => time});
  const runner = proposalRunner(store, async () => proposal, {concurrency: 1, claims, workerId: 'worker-a'});
  time = 3000;
  runner.recover();
  const jobs = store.read();
  assert.equal(jobs[0].status, 'queued');
  assert.equal(jobs[1].status, 'queued');
  assert.equal(jobs[1].claimedBy, undefined);
  assert.equal(jobs[2].status, 'proposal-ready');
});

test('the runner rejects bad options and keeps the old behaviour without claims', async () => {
  const store = memoryStore([queued]);
  assert.throws(() => proposalRunner(store, async () => proposal, {concurrency: 0}), /concurrency/);
  assert.throws(() => proposalRunner(store, async () => proposal, {claims: {}}), /claims/);
  const runner = proposalRunner(store, async () => proposal, {concurrency: 1});
  await runner.tick();
  assert.equal(store.read()[0].status, 'proposal-ready');
});
