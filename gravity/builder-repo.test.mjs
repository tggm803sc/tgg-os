import test from 'node:test';
import assert from 'node:assert/strict';
import { applyPatch, rollback, createJob } from './builder.mjs';
import { claimBuilderJob, forgeContentsPort, releaseBuilderJob } from './builder-repo.mjs';
import { createClaims } from './claims.mjs';

function memoryStore(jobs) {
  let data = jobs.map((job) => ({ ...job }));
  return {
    read: () => data,
    write: (next) => {
      data = next;
    },
  };
}

/** A Forge engine double: same vocabulary, no network, no token. */
function fakeEngine(files = {}) {
  const store = new Map(Object.entries(files));
  const calls = [];
  return {
    store,
    calls,
    async contents(token, owner, name, { path, ref }) {
      calls.push({ verb: 'contents', path, ref, token });
      if (!store.has(path)) return { status: 404, ok: false, data: { message: 'Not Found' } };
      return {
        status: 200,
        ok: true,
        data: { path, sha: 'sha-' + path, content: Buffer.from(store.get(path), 'utf8').toString('base64') },
      };
    },
    async putFile(token, owner, name, { path, content, message, ref }) {
      calls.push({ verb: 'putFile', path, ref, token, message });
      store.set(path, content);
      return { status: 201, ok: true, data: { content: { path } } };
    },
  };
}

const portFor = (engine, ref = 'feat/builder') =>
  forgeContentsPort({ engine, owner: 'tggm803sc', name: 'tggm', token: 'test-token', ref, message: 'Builder: test' });

const job = () =>
  createJob({
    repo: 'tggm803sc/tggm',
    branch: 'feat/builder',
    mode: 'build',
    scope: ['world/src/**'],
    id: 'builder-test',
  }).job;

test('the port reads a file through the Forge contents writer', async () => {
  const engine = fakeEngine({ 'world/src/a.js': 'export const a = 1;\n' });
  const port = portFor(engine);
  assert.equal(await port.readFile('world/src/a.js'), 'export const a = 1;\n');
  assert.equal(await port.readFile('world/src/missing.js'), null);
  assert.equal(engine.calls[0].verb, 'contents');
  assert.equal(engine.calls[0].ref, 'feat/builder');
});

test('the port writes through putFile on the branch the job names', async () => {
  const engine = fakeEngine();
  const port = portFor(engine);
  await port.writeFiles([{ path: 'world/src/b.js', content: 'b\n' }]);
  assert.equal(engine.store.get('world/src/b.js'), 'b\n');
  const put = engine.calls.find((call) => call.verb === 'putFile');
  assert.equal(put.ref, 'feat/builder');
  assert.equal(put.token, 'test-token');
});

test('a directory answer is refused instead of returning empty content', async () => {
  const engine = fakeEngine();
  engine.contents = async () => ({ status: 200, ok: true, data: [{ name: 'child' }] });
  const port = portFor(engine);
  await assert.rejects(() => port.readFile('world/src'), /is a directory/);
});

test('a single Builder edit runs through the port and can roll back', async () => {
  const engine = fakeEngine({ 'world/src/a.js': 'old\n' });
  const port = portFor(engine);
  const applied = await applyPatch(job(), [{ path: 'world/src/a.js', content: 'new\n' }], { port });
  assert.equal(applied.ok, true);
  assert.equal(engine.store.get('world/src/a.js'), 'new\n');
  const back = await rollback(applied.job, applied.checkpoint.id, { port });
  assert.equal(back.ok, true);
  assert.equal(engine.store.get('world/src/a.js'), 'old\n');
});

test('non-atomic multi-file patches and mismatched branch ports refuse before I/O', async () => {
  const engine = fakeEngine();
  const batch = await applyPatch(job(), [
    { path: 'world/src/a.js', content: 'a' },
    { path: 'world/src/b.js', content: 'b' },
  ], { port: portFor(engine) });
  assert.match(batch.reason, /atomically/);
  const mismatched = await applyPatch(job(), [{ path: 'world/src/a.js', content: 'a' }],
    { port: portFor(engine, 'feat/other') });
  assert.match(mismatched.reason, /does not match/);
  assert.equal(engine.calls.length, 0);
  assert.throws(() => portFor(engine, 'main'), /protected branch/);
});

test('the port refuses unexpected content rather than checkpointing an empty file', async () => {
  const port = portFor({ ...fakeEngine(), contents: async () => ({ status: 200, data: { sha: 'x' } }) });
  await assert.rejects(() => port.readFile('world/src/a.js'), /checkpoint/);
  const invalid = portFor({ ...fakeEngine(), contents: async () => ({ status: 422 }) });
  await assert.rejects(() => invalid.readFile('world/src/a.js'), /422/);
});

test('a host delete failure cannot report a successful rollback', async () => {
  const engine = fakeEngine();
  engine.deleteFile = async () => ({ status: 503, ok: false });
  const port = portFor(engine);
  const applied = await applyPatch(job(), [{ path: 'world/src/new.js', content: 'a' }], { port });
  assert.equal(applied.ok, true);
  await assert.rejects(() => rollback(applied.job, applied.checkpoint.id, { port }), /503/);
});

test('the port never writes outside the job scope', async () => {
  const engine = fakeEngine();
  const port = portFor(engine);
  const refused = await applyPatch(job(), [{ path: 'world/test/a.js', content: 'x\n' }], { port });
  assert.equal(refused.ok, false);
  assert.equal(engine.store.size, 0);
  assert.equal(engine.calls.length, 0);
});

test('one worker claims the job and a second worker is refused', () => {
  const claims = createClaims(memoryStore([{ jobId: 'builder-test', status: 'queued' }]), { leaseMs: 30000 });
  const first = claimBuilderJob(claims, 'builder-test', 'worker-a');
  assert.equal(first.ok, true);
  assert.equal(first.job.claimedBy, 'worker-a');
  const second = claimBuilderJob(claims, 'builder-test', 'worker-b');
  assert.equal(second.ok, false);
  assert.match(second.reason, /live claim/);
  assert.equal(releaseBuilderJob(claims, 'builder-test', 'worker-a'), true);
  assert.equal(claimBuilderJob(claims, 'builder-test', 'worker-b').ok, true);
});

test('no claim store means no write', () => {
  const refused = claimBuilderJob(null, 'builder-test', 'worker-a');
  assert.equal(refused.ok, false);
});
