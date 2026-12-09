import test from 'node:test';
import assert from 'node:assert/strict';
import {
  MODES,
  applyPatch,
  authorize,
  createJob,
  rollback,
  scopeAllows,
  summarize,
} from './builder.mjs';

function memoryPort(files = {}) {
  const store = new Map(Object.entries(files));
  return {
    store,
    async readFile(path) {
      return store.has(path) ? store.get(path) : null;
    },
    async writeFiles(list) {
      for (const file of list) store.set(file.path, file.content);
    },
    async deleteFiles(paths) {
      for (const path of paths) store.delete(path);
    },
  };
}

const buildJob = () => createJob({ repo: 'tggm803sc/tggm', branch: 'feat/x', mode: 'build', scope: ['world/src/**'] }).job;

test('the three modes exist and only plan is read only', () => {
  assert.deepEqual(MODES, ['plan', 'build', 'autopilot']);
  assert.equal(authorize(createJob({ repo: 'a/b' }).job, { kind: 'write', path: 'x.js' }).ok, false);
  assert.equal(authorize(buildJob(), { kind: 'write', path: 'world/src/a.js' }).ok, true);
});

test('a write job needs a branch, a scope, and not a protected branch', () => {
  assert.equal(createJob({ repo: 'a/b', mode: 'build', scope: ['x/**'] }).ok, false);
  assert.equal(createJob({ repo: 'a/b', branch: 'main', mode: 'build', scope: ['x/**'] }).ok, false);
  assert.equal(createJob({ repo: 'a/b', branch: 'feat/y', mode: 'build' }).ok, false);
  assert.equal(createJob({ repo: 'a/b', branch: 'feat/y', mode: 'build', scope: ['x/**'] }).ok, true);
});

test('the scope guard refuses traversal and keeps globs honest', () => {
  assert.equal(scopeAllows(['world/src/**'], 'world/src/a.js'), true);
  assert.equal(scopeAllows(['world/src/**'], 'world/test/a.js'), false);
  assert.equal(scopeAllows(['world/src/**'], 'world/src/../secret'), false);
  assert.equal(scopeAllows(['*.md'], 'README.md'), true);
  assert.equal(scopeAllows(['*.md'], 'docs/README.md'), false);
  assert.equal(scopeAllows([], 'a.js'), false);
});

test('a shell step is refused with a reason, never faked', () => {
  const refused = authorize(buildJob(), { kind: 'shell', command: 'npm test' });
  assert.equal(refused.ok, false);
  assert.match(refused.reason, /no shell/i);
});

test('a patch writes the files and keeps the previous content', async () => {
  const port = memoryPort({ 'world/src/a.js': 'old\n' });
  const result = await applyPatch(buildJob(), [
    { path: 'world/src/a.js', content: 'new\n' },
    { path: 'world/src/b.js', content: 'fresh\n' },
  ], { port });
  assert.equal(result.ok, true);
  assert.equal(port.store.get('world/src/a.js'), 'new\n');
  assert.equal(port.store.get('world/src/b.js'), 'fresh\n');
  assert.deepEqual(result.checkpoint.files, [
    { path: 'world/src/a.js', before: 'old\n' },
    { path: 'world/src/b.js', before: null },
  ]);
  assert.equal(summarize(result.job).files, 2);
});

test('one out-of-scope path refuses the whole patch and writes nothing', async () => {
  const port = memoryPort({ 'world/src/a.js': 'old\n' });
  const result = await applyPatch(buildJob(), [
    { path: 'world/src/a.js', content: 'new\n' },
    { path: 'world/test/a.js', content: 'nope\n' },
  ], { port });
  assert.equal(result.ok, false);
  assert.match(result.reason, /outside the job scope/i);
  assert.equal(port.store.get('world/src/a.js'), 'old\n');
  assert.equal(port.store.has('world/test/a.js'), false);
});

test('rollback restores an edit and removes a file the patch created', async () => {
  const port = memoryPort({ 'world/src/a.js': 'old\n' });
  const applied = await applyPatch(buildJob(), [
    { path: 'world/src/a.js', content: 'new\n' },
    { path: 'world/src/b.js', content: 'fresh\n' },
  ], { port });
  const back = await rollback(applied.job, applied.checkpoint.id, { port });
  assert.equal(back.ok, true);
  assert.deepEqual(back.restored, ['world/src/a.js']);
  assert.deepEqual(back.removed, ['world/src/b.js']);
  assert.equal(port.store.get('world/src/a.js'), 'old\n');
  assert.equal(port.store.has('world/src/b.js'), false);
  assert.equal(back.job.state, 'rolled-back');
});

test('autopilot runs only the steps the job preauthorized', async () => {
  const autopilot = createJob({ repo: 'tggm803sc/tggm', branch: 'feat/z', mode: 'autopilot', scope: ['world/src/**'] }).job;
  const port = memoryPort();
  const refused = await applyPatch(autopilot, [{ path: 'world/src/a.js', content: 'x\n' }], { port });
  assert.equal(refused.ok, false);
  assert.match(refused.reason, /preauthorized/i);
  const allowed = await applyPatch(autopilot, [{ path: 'world/src/a.js', content: 'x\n', preauthorized: true }], { port });
  assert.equal(allowed.ok, true);
  assert.equal(port.store.get('world/src/a.js'), 'x\n');
});
