import test from 'node:test';
import assert from 'node:assert/strict';
import { score, overlaps, taskDetails } from '../src/production/model.ts';
import { readProgress } from '../src/production/progress.ts';
import worker from '../worker/index.js';
import registry from '../src/production/registry.json' with { type: 'json' };

test('five evidence gates are independent and unknown coverage remains unscored', () => {
  assert.equal(score([]), null);
  assert.equal(score(['source', 'build', '', 'deploy']), 60);
  assert.equal(score(['source', 'build', 'workflow', 'deploy', 'device']), 100);
  assert.equal(score(['1', '2', '3', '4', '5', '6']), 100);
});

test('overlap tracks repository scope and counts each active assignment once', () => {
  assert.deepEqual(overlaps([
    { id: 'one', repository: 'world', files: ['main.js', 'main.js'], active: true },
    { id: 'two', repository: 'world', files: ['main.js'], active: true },
    { id: 'three', repository: 'other', files: ['main.js'], active: true },
    { id: 'four', repository: 'world', files: ['main.js'], active: false },
  ]), [['world/main.js', ['one', 'two']]]);
});

test('issue metadata is opt-in and captures agent scope and prerequisites', () => {
  assert.equal(taskDetails('Normal GitHub issue'), null);
  assert.deepEqual(taskDetails('<!-- tgg-hq:release:3:tggm -->\nFiles: a.js, b.js\nDependencies: tggm#288\nAgent lane: Codex'), {
    kind: 'release', department: 3, repository: 'tggm', files: ['a.js', 'b.js'], dependsOn: ['tggm#288'], lane: 'Codex',
  });
});

test('priority registry has 12 departments, known dependencies and a cycle-free order', () => {
  assert.equal(registry.departments.length, 12);
  assert.equal(registry.repositoryCount, 26);
  const tasks = new Map(registry.priorities.map((item) => [item.repository + '#' + item.number, item.dependsOn]));
  function visit(id, path = []) {
    assert.ok(tasks.has(id));
    assert.ok(!path.includes(id), 'Cycle: ' + path.concat(id).join(' -> '));
    for (const dependency of tasks.get(id)) visit(dependency, path.concat(id));
  }
  for (const id of tasks.keys()) visit(id);
});

const progressSchema = 'tgg.projects.progress.v1';
const unscoredProject = {
  id: 'unscored', name: 'Unscored project', registry_status: 'active', scope: null,
  verified_milestones: 0, total_milestones: 0, completion_percent: null, milestones: [],
};
const scoredProject = {
  id: 'verified', name: 'Verified project', registry_status: 'active', scope: 'Example verification',
  verified_milestones: 1, total_milestones: 2, completion_percent: 50,
  milestones: [
    { id: 'build', title: 'Build', status: 'verified', evidence: { commit: 'a'.repeat(40), url: 'https://github.com/tggm803sc/tggm/actions/runs/123', verified_at: '2026-12-08T00:00:00Z' } },
    { id: 'release', title: 'Release', status: 'blocked', blocker: 'Acceptance pending' },
  ],
};
const report = { ok: true, schema: progressSchema, projects: [unscoredProject, scoredProject] };

test('project progress preserves unknown coverage and checks the evidence contract', () => {
  assert.deepEqual(readProgress(report), report.projects);
  assert.throws(() => readProgress({ ...report, projects: [{ ...unscoredProject, completion_percent: 0 }] }), /Invalid project progress/);
  const unsafe = structuredClone(report);
  unsafe.projects[1].milestones[0].evidence.url = 'https://example.com/untrusted';
  assert.throws(() => readProgress(unsafe), /Invalid project progress/);
});

const operatorToken = 'a'.repeat(43);
const upstreamToken = 'b'.repeat(43);
const env = {
  TGG_HQ_OPERATOR_TOKEN: operatorToken,
  TGG_PROJECTS_INTERNAL_TOKEN: upstreamToken,
  TGG_PROJECTS_URL: 'https://projects.example.com',
};

function progressRequest(token, method = 'GET') {
  const headers = token ? { Authorization: `Bearer ${token}` } : {};
  return new Request('https://hq.example.com/api/hq/progress?origin=other.example.com', { method, headers });
}

test('HQ worker keeps progress private and fails closed before calling the upstream', async (t) => {
  const upstream = t.mock.method(globalThis, 'fetch', () => { throw new Error('Unexpected upstream request'); });
  assert.equal((await worker.fetch(progressRequest(), env)).status, 401);
  assert.equal((await worker.fetch(progressRequest(upstreamToken), env)).status, 401);
  assert.equal((await worker.fetch(progressRequest(operatorToken, 'POST'), env)).status, 405);
  assert.equal((await worker.fetch(progressRequest(operatorToken), {})).status, 503);
  assert.equal((await worker.fetch(progressRequest(operatorToken), { ...env, TGG_PROJECTS_INTERNAL_TOKEN: operatorToken })).status, 503);
  assert.equal((await worker.fetch(progressRequest(operatorToken), { ...env, TGG_PROJECTS_URL: 'http://projects.example.com' })).status, 503);
  assert.equal(upstream.mock.callCount(), 0);
});

test('HQ worker forwards only the upstream token to the configured HTTPS endpoint and projects allowed fields', async (t) => {
  const upstream = t.mock.method(globalThis, 'fetch', async (url, init) => {
    assert.equal(String(url), 'https://projects.example.com/v1/progress');
    assert.equal(init.headers.Authorization, `Bearer ${upstreamToken}`);
    assert.equal(init.redirect, 'error');
    return Response.json({ ...report, projects: [{ ...unscoredProject, internalToken: upstreamToken }, scoredProject] });
  });
  const response = await worker.fetch(progressRequest(operatorToken), env);
  assert.equal(response.status, 200);
  assert.equal(response.headers.get('Cache-Control'), 'private, no-store');
  assert.equal(response.headers.has('Access-Control-Allow-Origin'), false);
  const result = await response.json();
  assert.deepEqual(readProgress(result), report.projects);
  assert.equal(JSON.stringify(result).includes(upstreamToken), false);
  assert.equal(upstream.mock.callCount(), 1);
});

test('HQ worker hides internal errors and keeps the asset route functional', async (t) => {
  t.mock.method(globalThis, 'fetch', async () => { throw new Error(upstreamToken); });
  const response = await worker.fetch(progressRequest(operatorToken), env);
  assert.equal(response.status, 502);
  assert.deepEqual(await response.json(), { error: 'progress_unavailable' });
  const asset = await worker.fetch(new Request('https://hq.example.com/'), {
    ASSETS: { fetch: (request) => new Response(new URL(request.url).pathname) },
  });
  assert.equal(await asset.text(), '/');
});
