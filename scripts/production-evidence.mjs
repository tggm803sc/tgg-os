import { readFile, writeFile } from 'node:fs/promises';

const registry = JSON.parse(await readFile(new URL('../src/production/registry.json', import.meta.url)));
const sourceCommit = process.env.GITHUB_SHA || null;
const output = process.argv[2] ?? 'public/production-evidence.json';
const errors = [];
const api = 'https://api.github.com/repos/tggm803sc/';

async function capture(label, operation, fallback) {
  try { return await operation(); }
  catch (error) {
    errors.push(label + ': ' + error.message);
    return fallback;
  }
}

async function read(repository, path) {
  const headers = { Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28' };
  if (process.env.GH_TOKEN) headers.Authorization = 'Bearer ' + process.env.GH_TOKEN;
  const response = await fetch(api + repository + '/' + path, { headers, signal: AbortSignal.timeout(12000) });
  if (!response.ok) throw new Error('GitHub HTTP ' + response.status);
  return response.json();
}

async function pages(repository, path, limit = 10) {
  const items = [];
  for (let page = 1; page <= limit; page++) {
    const batch = await read(repository, path + (path.includes('?') ? '&' : '?') + 'per_page=100&page=' + page);
    items.push(...batch);
    if (batch.length < 100) return items;
  }
  throw new Error('Page limit exceeded');
}

async function pullEvidence(priority) {
  const { repository, number } = priority;
  const label = repository + '#' + number;
  return capture(label, async () => {
    const pull = await read(repository, 'pulls/' + number);
    const head = pull.head.sha;
    const [files, runs] = await Promise.all([
      capture(label + ' files', () => pages(repository, 'pulls/' + number + '/files'), []),
      capture(label + ' workflows', () => read(repository, 'actions/runs?head_sha=' + head + '&per_page=100'), { workflow_runs: [] }),
    ]);
    const ordered = runs.workflow_runs.filter((run) => run.head_sha === head)
      .sort((a, b) => a.id - b.id);
    const prRuns = ordered.filter((run) => run.event === 'pull_request');
    const latest = [...new Map((prRuns.length ? prRuns : ordered).map((run) => [run.name, run])).values()];
    return {
      ...priority, title: pull.title, url: pull.html_url, head,
      state: pull.merged ? 'merged' : pull.state, draft: pull.draft, mergeable: pull.mergeable,
      owner: pull.assignees.map((owner) => owner.login).join(', '),
      files: files.map((file) => file.filename),
      runs: latest.map((run) => ({ name: run.name, status: run.conclusion || run.status, url: run.html_url })),
    };
  }, null);
}

async function activityEvidence(repository) {
  const [commits, recent, open] = await Promise.all([
    capture(repository + ' commits', () => read(repository, 'commits?per_page=5'), []),
    capture(repository + ' recent records', () => read(repository, 'issues?state=all&sort=updated&per_page=100'), []),
    capture(repository + ' open issues', () => pages(repository, 'issues?state=open'), []),
  ]);
  const issues = [...new Map([...recent, ...open].filter((issue) => !issue.pull_request)
    .map((issue) => [issue.number, issue])).values()];
  return {
    repository,
    commits: commits.map((commit) => ({ sha: commit.sha, title: commit.commit.message.split('\n')[0], url: commit.html_url })),
    issues: issues.map((issue) => {
      const metadata = issue.body?.startsWith('<!-- tgg-hq:')
        ? issue.body.split('\n').filter((line, index) => index === 0 || /^(Agent lane|Files|Dependencies): /.test(line)).slice(0, 4).join('\n')
        : '';
      return { number: issue.number, title: issue.title, url: issue.html_url, state: issue.state,
        owner: issue.assignees.map((owner) => owner.login).join(', '), body: metadata };
    }),
  };
}

async function probe(endpoint) {
  const status = await capture(endpoint.name, async () => {
    const response = await fetch(endpoint.url, { signal: AbortSignal.timeout(12000) });
    await response.body?.cancel();
    return response.status;
  }, 0);
  return { ...endpoint, status };
}

const [pulls, activity, endpoints] = await Promise.all([
  Promise.all(registry.priorities.map(pullEvidence)),
  Promise.all(registry.repositories.map(activityEvidence)),
  Promise.all(registry.endpoints.map(probe)),
]);
const successful = pulls.filter(Boolean);
if (successful.length === 0) throw new Error('No priority pull request evidence collected');
const snapshot = { sourceCommit, checkedAt: new Date().toISOString(), pulls: successful, activity, endpoints, errors: [...new Set(errors)].sort() };
await writeFile(output, JSON.stringify(snapshot, null, 2) + '\n');
console.log('Collected ' + successful.length + ' priority PRs and ' + endpoints.length + ' endpoints. Collection gaps: ' + errors.length);
