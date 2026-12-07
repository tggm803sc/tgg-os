import test from 'node:test';
import assert from 'node:assert/strict';
import { score, overlaps, taskDetails } from '../src/production/model.ts';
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
