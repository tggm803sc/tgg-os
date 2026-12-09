import test from 'node:test';
import assert from 'node:assert/strict';
import {createClaims} from './claims.mjs';

function memoryStore(jobs) {
  let data = jobs.map((job) => ({...job}));
  return {read: () => data, write: (next) => { data = next; }};
}

const job = (jobId, status = 'queued') => ({jobId, clientTaskId: jobId, repository: 'tggm803sc/tgg-os', prompt: 'Check', status});

test('two workers cannot plan the same job', () => {
  const store = memoryStore([job('a')]);
  const claims = createClaims(store, {leaseMs: 5000, now: () => 1000});
  const first = claims.claim('a', 'worker-one');
  assert.equal(first.status, 'claimed');
  assert.equal(first.claimedBy, 'worker-one');
  assert.equal(first.claimExpiresAt, 6000);
  assert.equal(claims.claim('a', 'worker-two'), null);
  assert.equal(store.read()[0].claimedBy, 'worker-one');
});

test('the same worker can renew its claim', () => {
  let time = 1000;
  const store = memoryStore([job('a')]);
  const claims = createClaims(store, {leaseMs: 5000, now: () => time});
  claims.claim('a', 'worker-one');
  time = 4000;
  const renewed = claims.claim('a', 'worker-one');
  assert.equal(renewed.claimExpiresAt, 9000);
});

test('an expired claim is free for another worker', () => {
  let time = 1000;
  const store = memoryStore([job('a')]);
  const claims = createClaims(store, {leaseMs: 1000, now: () => time});
  assert.equal(claims.claim('a', 'worker-one').claimedBy, 'worker-one');
  time = 2000;
  const taken = claims.claim('a', 'worker-two');
  assert.equal(taken.claimedBy, 'worker-two');
});

test('only the holder can release a claim', () => {
  const store = memoryStore([job('a')]);
  const claims = createClaims(store, {leaseMs: 5000, now: () => 1000});
  claims.claim('a', 'worker-one');
  assert.equal(claims.release('a', 'worker-two'), false);
  assert.equal(claims.release('a', 'worker-one'), true);
  assert.equal(store.read()[0].status, 'queued');
  assert.equal(store.read()[0].claimedBy, undefined);
  assert.equal(claims.claim('a', 'worker-two').claimedBy, 'worker-two');
});

test('expired claims are requeued and live ones are left alone', () => {
  let time = 1000;
  const store = memoryStore([job('a'), job('b'), job('c', 'planning'), job('d', 'proposal-ready')]);
  const claims = createClaims(store, {leaseMs: 1000, now: () => time});
  claims.claim('a', 'worker-one');
  time = 1500;
  claims.claim('b', 'worker-two');
  time = 2100;
  assert.equal(claims.reclaimExpired(), 1);
  const jobs = store.read();
  assert.equal(jobs[0].status, 'queued');
  assert.equal(jobs[1].status, 'claimed');
  assert.equal(jobs[2].status, 'planning');
  assert.equal(jobs[3].status, 'proposal-ready');
  assert.equal(claims.reclaimExpired(), 0);
});

test('claims reject bad input and unknown jobs', () => {
  const store = memoryStore([job('a'), job('b', 'proposal-ready')]);
  assert.throws(() => createClaims(store, {leaseMs: 10}), /lease/);
  assert.throws(() => createClaims(store, {leaseMs: 4000000}), /lease/);
  assert.throws(() => createClaims(null), /store/);
  const claims = createClaims(store, {leaseMs: 5000, now: () => 1000});
  assert.throws(() => claims.claim('', 'worker-one'), /Job ID/);
  assert.throws(() => claims.claim('a', 'worker one'), /worker ID/);
  assert.equal(claims.claim('missing', 'worker-one'), null);
  assert.equal(claims.claim('b', 'worker-one'), null);
  assert.equal(claims.release('missing', 'worker-one'), false);
});
