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


const expectedRepo = {full_name:'tggm803sc/tggm'};
const target = {number:559,draft:true,state:'open',merged:false,head:{sha:'a'.repeat(40),ref:'draft/car',repo:expectedRepo},base:{ref:'main',repo:expectedRepo}};
const candidate = {id:2, workflow_id:3, head_sha:target.head.sha, event:'pull_request',head_branch:target.head.ref,
  head_repository:expectedRepo,name:'Beta',status:'completed', conclusion:'success',pull_requests:[{number:559}]};
test('TGG Draft Desk ignores stale and unrelated green runs and never calls a ready release',async()=>{
  const {readWorldDraft}=await import('../src/production/draft-evidence.ts');
  const requests=[];
  const r=await readWorldDraft('559',async (href,options)=>{
    requests.push(href);
    assert.equal(options.credentials,'omit');
    assert.equal(options.redirect,'error');
    if(href.includes('/actions/'))return Response.json({total_count:4,workflow_runs:[
      candidate,{...candidate,id:4,conclusion:'failure'},{...candidate,id:5,head_sha:'b'.repeat(40)},{...candidate,id:6,pull_requests:[{number:111}]}]});
    return Response.json(target);
  });
  assert.equal(requests.length,3);
  assert.equal(r.runs.length,1);
  assert.equal(r.runs[0].result,'failure');
  assert.match(r.outcome,/did not pass/);
  assert.equal(r.draft,true);
});
test('TGG Draft Desk refuses a changed revision mid-read',async()=>{
  const {readWorldDraft}=await import('../src/production/draft-evidence.ts');
  let calls=0;
  await assert.rejects(()=>readWorldDraft('559',async href=>href.includes('/actions/')
    ?Response.json({total_count:1,workflow_runs:[candidate]})
    :Response.json(++calls===1?target:{...target,head:{...target.head,sha:'b'.repeat(40)}})),/moved while checking/);
});
test('one HQ tool catalog lists twenty individually named tools',async()=>{
  const {toolGroups}=await import('../src/production/tool-catalog.ts');
  assert.deepEqual(toolGroups.map(g=>g.items.length),[10,10]);
  assert.equal(new Set(toolGroups.flatMap(g=>g.items.map(i=>i.name))).size,20);
});
