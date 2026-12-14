import { useEffect, useState, type FormEvent } from 'react';
import registry from './registry.json';
import studios from './studioDestinations.json';
import baseline from '../../public/production-evidence.json';
import { gateLabels, overlaps, score, taskDetails } from './model';
import './production.css';
import PreviewBrowser from './PreviewBrowser';
import PhoneSceneCheck from './PhoneSceneCheck';

const root = 'https://github.com/tggm803sc/';
const storageKey = 'tgg.hq.operator-registry.v1';
type Evidence = {
  checkedAt: string;
  errors: string[];
  pulls: {
    repository: string; number: number; department: number; dependsOn: string[]; lane: string;
    title: string; url: string; head: string; state: string; mergeable: boolean | null;
    draft: boolean; owner: string; files: string[];
    runs: { name: string; status: string; url: string }[];
  }[];
  sourceCommit?: string | null;
  endpoints: { name: string; url: string; status: number }[];
  activity: {
    repository: string;
    commits: { sha: string; title: string; url: string }[];
    issues: { number: number; title: string; url: string; state: string; owner: string; body: string }[];
  }[];
};
type Roster = {
  repositories: { name: string; visibility: string; branch: string; url: string }[];
  privateReadiness: { title: string; gates: string[] }[];
};
const sections = ['Executive', 'Departments', 'Task queue', 'Release queue', 'GitHub evidence', 'Deployments', 'Registry', 'Desktop Catalog'];

type DesktopEntry = { label: string; path: string; kind: string; drive: string };
const desktopKinds: Record<string, string> = {
  'project-or-app-candidate': 'Project or app candidate',
  'archive-not-opened': 'Archive',
  'executable-or-script-not-run': 'Installer, executable or script',
  'reference-file-not-opened': 'Reference file',
  'linked-location-not-opened': 'Linked location',
};

function DesktopCatalog() {
  const [entries, setEntries] = useState<DesktopEntry[]>([]);
  const [name, setName] = useState('');
  const [search, setSearch] = useState('');
  const [drive, setDrive] = useState('');
  const [kind, setKind] = useState('');
  const [page, setPage] = useState(0);
  const [notice, setNotice] = useState('');
  const results = entries.filter(e => (!drive || e.drive === drive) && (!kind || e.kind === kind)
    && (e.label + ' ' + e.path).toLowerCase().includes(search.trim().toLowerCase()));
  const pages = Math.max(1, Math.ceil(results.length / 24));
  async function load(file?: File) {
    if (!file) return;
    try {
      if (file.size > 4 * 1024 * 1024) throw Error('Catalog is larger than 4 MB.');
      const root = JSON.parse((await file.text()).replace(/^\uFEFF/, ''));
      if (root?.format !== 'tgg-desktop-catalog-v1' || !Array.isArray(root.items) || root.items.length > 15000) throw Error('Choose a TGG Desktop Catalog JSON file.');
      const parsed: DesktopEntry[] = [];
      const seen = new Set<string>();
      for (const e of root.items) {
        if (!e || typeof e.label !== 'string' || !e.label.length || e.label.length > 260
          || typeof e.path !== 'string' || e.path.length > 1024 || !/^[CDE]:\\/.test(e.path)
          || typeof e.kind !== 'string' || !Object.prototype.hasOwnProperty.call(desktopKinds, e.kind)
          || e.launchEnabled !== false || e.drive !== e.path.slice(0, 2)
          || /(^|[\\/])\.\.?([\\/]|$)|[\x00-\x1f]/.test(e.path)) throw Error('An entry is invalid or is marked to launch. Nothing was imported.');
        const key = e.path.toLowerCase();
        if (seen.has(key)) continue;
        seen.add(key);
        parsed.push({ label:e.label, path:e.path, kind:e.kind, drive:e.drive });
      }
      setEntries(parsed); setName(file.name); setPage(0); setNotice('');
    } catch (error) {
      setNotice(error instanceof Error ? error.message : 'Could not read the catalog.');
    }
  }
  return <section className="hub-panel" aria-label="Desktop Catalog">
    <h2>Desktop Catalog</h2>
    <p>Find the TGG projects and apps already on your Studio PC. This list stays in this tab. It does not upload files, run programs, or connect the desktop remotely.</p>
    <div className="hq-form">
      <label>Import local catalog<input type="file" accept=".json,application/json" onChange={event => { const file = event.currentTarget.files?.[0]; event.currentTarget.value = ''; void load(file); }} /></label>
      <label>Find a project<input type="search" value={search} onChange={e => {setSearch(e.target.value); setPage(0);}} /></label>
      <label>Drive<select value={drive} onChange={e => {setDrive(e.target.value); setPage(0);}}><option value="">All drives</option>{['C:', 'D:', 'E:'].map(d => <option key={d}>{d}</option>)}</select></label>
      <label>Item type<select value={kind} onChange={e => {setKind(e.target.value); setPage(0);}}><option value="">All types</option>{Object.entries(desktopKinds).map(([key,label]) => <option key={key} value={key}>{label}</option>)}</select></label>
    </div>
    {notice && <p role="alert">{notice}</p>}
    {name && <>
      <p role="status">{name}: {results.length} matches of {entries.length} cataloged entries.</p>
      <button type="button" onClick={() => {setEntries([]);setName('');setPage(0);setNotice('');}}>Clear catalog</button>
      <ul>{results.slice(page * 24, page * 24 + 24).map(e => <li key={e.path}>
        <strong>{e.label}</strong> · {desktopKinds[e.kind]}<br /><code style={{overflowWrap:'anywhere'}}>{e.path}</code>
      </li>)}</ul>
      <button type="button" disabled={page === 0} onClick={() => setPage(page-1)}>Previous</button>
      <span> Page {page+1} of {pages} </span>
      <button type="button" disabled={page+1 >= pages} onClick={() => setPage(page+1)}>Next</button>
    </>}
  </section>;
}

function loadRoster(): Roster | null {
  try {
    const value = JSON.parse(localStorage.getItem(storageKey) ?? 'null');
    return value && parseRoster(value);
  } catch { return null; }
}

function parseRoster(value: Roster): Roster {
  const githubLink = (url: string) => typeof url === 'string' && url.startsWith(root);
  if (!value || !Array.isArray(value.repositories) || !Array.isArray(value.privateReadiness)
    || value.repositories.length > 100 || value.privateReadiness.length > 100
    || value.repositories.some((entry) => !entry || typeof entry.name !== 'string'
      || typeof entry.branch !== 'string' || typeof entry.visibility !== 'string' || !githubLink(entry.url))
    || value.privateReadiness.some((entry) => !entry || typeof entry.title !== 'string'
      || !Array.isArray(entry.gates) || entry.gates.some((url) => !githubLink(url)))) {
    throw new Error('Invalid operator registry');
  }
  return value;
}

function IssueForm({ department, release }: { department: number; release: boolean }) {
  const [url, setUrl] = useState('');
  const [kind, setKind] = useState(release ? 'release' : 'task');
  function prepare(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const line = (key: string) => String(data.get(key) ?? '').trim().replace(/[\r\n]/g, ' ');
    const repository = line('repository');
    const title = line('title');
    if (!title || !['tggm', 'tgg-os'].includes(repository)) return;
    const body = [
      `<!-- tgg-hq:${kind}:${department}:${repository} -->`,
      `Agent lane: ${line('lane')}`, `Files: ${line('files')}`, `Dependencies: ${line('dependencies')}`, '',
      String(data.get('description') ?? ''),
      ...(kind === 'release' ? ['', 'Candidate commit:', 'Five gate evidence links:', 'Rollback target:', 'Approval decision and reviewer:'] : []),
    ].join('\n');
    setUrl(root + 'tgg-os/issues/new?' + new URLSearchParams({ title: `[HQ ${kind}] ${title}`, body }));
  }
  return <details className="hub-panel">
    <summary>Create a shared GitHub record</summary>
    <p>GitHub stores the record and applies repository permissions. Keep public issue content public-safe.</p>
    <form className="hq-form" onSubmit={prepare} onChange={() => setUrl('')}>
      <label>Record type<select value={kind} onChange={(event) => setKind(event.currentTarget.value)}><option value="task">Task</option><option value="release">Release review</option></select></label>
      <label>Title<input name="title" required maxLength={100} /></label>
      <label>Repository<select name="repository"><option>tggm</option><option>tgg-os</option></select></label>
      <label>Agent lane<select name="lane"><option>Unassigned</option><option>Codex</option><option>FreeBuff</option><option>Kilo</option><option>Google AI Studio</option><option>TGG Autopilot</option></select></label>
      <label>Owned file paths, comma separated<input name="files" maxLength={280} /></label>
      <label>Dependencies, comma separated<input name="dependencies" placeholder="tggm#288" maxLength={160} /></label>
      <label>Acceptance criteria<textarea name="description" maxLength={600} /></label>
      <button className="control-secondary">Prepare GitHub issue</button>
      {url && <a className="control-primary" href={url} target="_blank" rel="noreferrer">Review and submit on GitHub ↗</a>}
    </form>
  </details>;
}

export default function ProductionHQ({ onBack }: { onBack: () => void }) {
  const [view, setView] = useState('Executive');
  const [department, setDepartment] = useState(0);
  const [evidence, setEvidence] = useState<Evidence>(baseline);
  const [refreshing, setRefreshing] = useState(false);
  const [notice, setNotice] = useState('');
  const [roster, setRoster] = useState(loadRoster);
  const issues = evidence.activity.flatMap((repo) => repo.issues.map((issue) => ({ ...issue, repository: repo.repository, details: taskDetails(issue.body) })));
  const queue = issues.filter((issue) => issue.details);
  const pullId = (pull: Evidence['pulls'][number]) => pull.repository + '#' + pull.number;
  const completed = new Set([
    ...evidence.pulls.filter((pull) => pull.state === 'merged').map(pullId),
    ...issues.filter((issue) => issue.state === 'closed').map((issue) => issue.repository + '#' + issue.number),
  ]);
  const waitingFor = (dependencies: string[]) => dependencies.filter((id) => !completed.has(id));
  const conflicts = overlaps([
    ...evidence.pulls.map((pull) => ({ id: pullId(pull), repository: pull.repository, files: pull.files, active: pull.state === 'open' })),
    ...queue.flatMap((issue) => issue.details ? [{ id: issue.repository + '#' + issue.number,
      repository: issue.details.repository, files: issue.details.files, active: issue.state === 'open' && Boolean(issue.owner) }] : []),
  ]);

  async function refresh() {
    setRefreshing(true);
    setNotice('');
    try {
      const response = await fetch(import.meta.env.BASE_URL + 'production-evidence.json', {
        cache: 'no-store', signal: AbortSignal.timeout(10000),
      });
      if (!response.ok) throw new Error();
      const value = await response.json() as Evidence;
      if (!Array.isArray(value.pulls) || !Array.isArray(value.endpoints) || !Array.isArray(value.activity)) throw new Error();
      setEvidence(value);
    } catch { setNotice('Published evidence is temporarily unavailable. Showing the last loaded snapshot.'); }
    finally { setRefreshing(false); }
  }

  useEffect(() => { void refresh(); }, []);

  async function importRoster(file: File) {
    try {
      if (file.size > 100000) throw new Error();
      const input = parseRoster(JSON.parse(await file.text()));
      localStorage.setItem(storageKey, JSON.stringify(input));
      setRoster(input);
      setNotice('Operator registry saved on this device.');
    } catch { setNotice('Could not save the operator registry. Check the file and browser storage.'); }
  }

  const showWork = view === 'Departments' || view === 'Task queue' || view === 'Release queue';
  const visiblePulls = evidence.pulls.filter((pull) => view !== 'Departments' || pull.department === department);
  const visibleQueue = queue.filter((issue) => view === 'Departments' ? issue.details?.department === department
    : issue.details?.kind === (view === 'Release queue' ? 'release' : 'task'));

  return <main className="control-screen hq">
    <header className="control-header">
      <button type="button" className="control-back" onClick={onBack}>← TGG Hub</button>
      <span className="control-eyebrow">Tru Go Getta Productions</span>
      <h1>Production Headquarters</h1>
      <p>{registry.departments.length} departments · {registry.repositoryCount} repositories in the audit · {evidence.pulls.filter((pull) => pull.state === 'open').length} tracked open PRs</p>
    </header>
    <nav aria-label="Headquarters views">{sections.map((item) =>
      <button key={item} type="button" className="control-secondary" aria-pressed={view === item} onClick={() => setView(item)}>{item}</button>)}</nav>
    <p aria-live="polite">Evidence snapshot {evidence.checkedAt}
      {' · '}<button className="control-secondary" type="button" onClick={() => void refresh()} disabled={refreshing}>{refreshing ? 'Refreshing…' : 'Reload evidence'}</button>
    </p>
    {notice && <p role="status">{notice}</p>}
    {evidence.errors.length > 0 && <details><summary>Evidence collection gaps ({evidence.errors.length})</summary><ul>{evidence.errors.map((error) => <li key={error}>{error}</li>)}</ul></details>}
    {view === 'Executive' && <>
      <PreviewBrowser />
      <PhoneSceneCheck />
      <section className="hub-panel" aria-labelledby="hq-scene-handoff">
        <h2 id="hq-scene-handoff">Scene brief to playtest</h2>
        <p>Open the brief, compare it with the playable build, then use the correct release check. These links do not import a project, approve a job or start a worker.</p>
        <ol className="hq-handoff">
          <li><strong>Prepare the scene.</strong> <a href="https://github.com/tggm803sc/tggm/pull/459" target="_blank" rel="noopener noreferrer">Vault Producer scene brief PR</a>. The brief points to the existing game dialogue, shot notes and the $380 receipt. It is a proposed document, not another game.</li>
          <li><strong>Check the real game.</strong> <a href={studios.find((studio) => studio.id === 'director')?.href} target="_blank" rel="noopener noreferrer">Play TGG World</a>. Follow the <a href="https://github.com/tggm803sc/tggm/blob/main/world/docs/TGG-OPENING-CHAPTER-QA.md" target="_blank" rel="noopener noreferrer">Opening Chapter QA guide</a>, or read the <a href="https://github.com/tggm803sc/tggm/actions/runs/48945485901" target="_blank" rel="noopener noreferrer">recorded opening touch run</a>. The run used browser emulation, not a physical Android phone.</li>
          <li><strong>Verify Android separately.</strong> <a href="https://github.com/tggm803sc/tggm/pull/458" target="_blank" rel="noopener noreferrer">Physical Android capture guide PR</a>. A capture procedure is not a hardware result. Keep raw traces on the test device or private workstation.</li>
          <li><strong>Review the build handoff.</strong> <a href="https://github.com/tggm803sc/tgg-os/pull/38" target="_blank" rel="noopener noreferrer">Scoped Builder pilot PR</a> and its <a href="https://github.com/tggm803sc/tggm/pull/456" target="_blank" rel="noopener noreferrer">first docs-only draft example</a>. The example was published through GitHub after a fixture test. Production worker activation and merges are separate.</li>
        </ol>
      </section>
      <section className="hub-panel" aria-labelledby="hq-studios"><h2 id="hq-studios">Open the TGG studios</h2>
        <p>Launch the production tools that already ship with TGG World. Each workspace keeps its own projects. Opening a studio does not start an AI worker.</p>
        <div className="hq-grid">{studios.map((studio) =>
          <article key={studio.id}>
            <span className="hq-studio-kind">{studio.kind}</span>
            <h3>{studio.name}</h3>
            <p>{studio.summary}</p>
            {studio.steps && <p className="hq-studio-steps">{studio.steps}</p>}
            <a className="hq-studio-open" href={studio.href} target="_blank" rel="noopener noreferrer"
              aria-label={'Open ' + studio.name + ' in a new tab'}>{studio.kind === 'Inside TGG World' ? 'Open TGG World' : 'Open workspace'} ↗</a>
          </article>)}</div>
      </section>
      <section className="hub-panel"><h2>Release readiness</h2><p>Five gates at 20 points each. Unscored products lack verified gate evidence. Each link identifies evidence for the audited scope.</p>
        <div className="hq-grid">{registry.products.map((product) => {
          const gates = roster?.privateReadiness.find(({ title }) => title === product.title)?.gates ?? product.gates;
          return <article key={product.title}><h3>{product.title}</h3><strong>{score(gates) === null ? 'Unscored' : score(gates) + '%'}</strong><p>{product.status}</p>
            <details><summary>Gate evidence</summary><ol>{gateLabels.map((gate, index) => <li key={gate}>{gates[index] ? <a href={gates[index]}>{gate}</a> : gate + ' · Pending evidence'}</li>)}</ol></details>
          </article>;
        })}</div>
      </section>
      <section className="hub-panel"><h2>Operations systems</h2><div className="hub-links">
        <a href={root + 'tggm/tree/main/tgg-agent'}>AI Agent Factory</a>
        <a href={root + 'tggm/blob/main/docs/TGG-AUTOPILOT-PLAYTESTING-SYSTEM.md'}>TGG Autopilot</a>
        <a href={root + 'tggm/tree/main/tgg-intelligence'}>Visual Intelligence</a>
        <a href={root + 'tggm/actions'}>Quality control</a>
        <a href={root + 'tggm/issues/298'}>Spatial Reality · Kilo</a>
        <a href={root + 'tggm/pulls?q=is%3Apr+is%3Aopen+tgg-agent'}>Agent Factory changes</a>
        <a href={root + 'tgg-os/actions/workflows/production-pages.yml'}>Autopilot deployment evidence</a>
        <a href={root + 'tggm/pulls?q=is%3Apr+is%3Aopen+Code+Doctor'}>Visual Intelligence review queue</a>
        <a href={root + 'tggm/tree/main/tgg-model-cloud'}>Model Cloud</a>
        <a href={root + 'tggm/tree/main/world/src/builder'}>Universal Builder</a>
      </div></section>
    </>}
    {showWork && <>
      <section className="hub-panel"><h2>{view}</h2>
        {view === 'Departments' && <><label>Department<select value={department} onChange={(event) => setDepartment(Number(event.currentTarget.value))}>
          {registry.departments.map(([name], index) => <option value={index} key={name}>{name}</option>)}
        </select></label><p>{registry.departments[department][1]}</p></>}
        {view === 'Release queue' && <p>GitHub issues record approval requests and decisions. Branch protections and TGG Deploy remain the execution gates.</p>}
        {visibleQueue.length === 0 && <p>No shared records in this snapshot.</p>}
        <ul>{visibleQueue.map((issue) => <li key={issue.url}><a href={issue.url}>{issue.title}</a> · {issue.state} · {issue.owner || 'Unassigned'}
          {issue.details?.lane && ' · ' + issue.details.lane}
          {issue.details?.dependsOn.length ? ' · After ' + issue.details.dependsOn.join(', ') + (waitingFor(issue.details.dependsOn).length ? ' · Waiting' : ' · Dependencies recorded complete') : ''}
        </li>)}</ul>
      </section>
      <IssueForm key={view + department} department={department} release={view === 'Release queue'} />
      <section className="hub-panel"><h2>Integration candidates</h2>
        {visiblePulls.map((pull) => <details key={pull.url}><summary>{pullId(pull)} · {pull.title}</summary>
          <p><a href={pull.url}>{pull.state} · {pull.head.slice(0, 8)}</a>
            {pull.draft ? ' · Draft' : ''}{pull.mergeable === false ? ' · Merge conflict' : ''}
            {' · '}{pull.owner || 'Owner unconfirmed'} · {pull.lane}
          </p>
          {pull.state === 'open' && pull.dependsOn.length > 0 && <p>Integrate after {pull.dependsOn.join(', ')} · {waitingFor(pull.dependsOn).length ? 'Waiting' : 'Dependencies merged'}</p>}
          {pull.runs.length === 0 ? <p>No exact-head results available.</p> : <ul>{pull.runs.map((run) => <li key={run.url}><a href={run.url}>{run.name}</a> · {run.status}</li>)}</ul>}
          <p>Changed paths ({pull.files.length})</p><ul>{pull.files.map((file) => <li key={file}>{file}</li>)}</ul>
        </details>)}
      </section>
      <section className="hub-panel"><h2>Overlapping assignments</h2>
        {conflicts.length === 0 ? <p>No overlap in tracked file lists.</p> :
          <ul>{conflicts.map(([file, ids]) => <li key={file}>{file} · {ids.join(', ')}</li>)}</ul>}
      </section>
    </>}
    {view === 'GitHub evidence' && <section className="hub-panel"><h2>Repository activity</h2>
      {evidence.activity.map((repo) => <details key={repo.repository} open={repo.repository === 'tggm'}>
        <summary>{repo.repository}</summary>
        <div className="hub-links"><a href={root + repo.repository + '/pulls'}>Pull requests</a><a href={root + repo.repository + '/actions'}>Workflows</a><a href={root + repo.repository + '/issues'}>Issues</a></div>
        <h3>Recent commits</h3><ul>{repo.commits.map((commit) => <li key={commit.sha}><a href={commit.url}>{commit.sha.slice(0, 8)} · {commit.title}</a></li>)}</ul>
        <h3>Open issues and recent HQ records</h3><ul>{repo.issues.map((issue) => <li key={issue.url}><a href={issue.url}>{issue.title}</a> · {issue.state}</li>)}</ul>
      </details>)}
    </section>}
    {view === 'Deployments' && <section className="hub-panel"><h2>Endpoint checks</h2>
      <p><a href={root + 'tgg-os/actions/workflows/production-pages.yml'}>Scheduled deployment reports and evidence artifacts</a>
        {evidence.sourceCommit && <> · <a href={root + 'tgg-os/commit/' + evidence.sourceCommit}>Source revision {evidence.sourceCommit.slice(0, 8)}</a></>}</p><p>HTTP reachability is recorded separately from functional and device acceptance.</p>
      <ul>{evidence.endpoints.map((item) => <li key={item.url}><a href={item.url}>{item.name}</a> · {item.status || 'Request unavailable'}</li>)}</ul>
    </section>}
    {view === 'Desktop Catalog' && <DesktopCatalog />}
    {view === 'Registry' && <section className="hub-panel"><h2>Repository registry</h2>
      <p>{roster ? roster.repositories.length + ' operator records on this device.' : registry.repositories.length + ' public repositories. Import the operator registry to view the restricted inventory on this device.'}</p>
      <label>Operator registry JSON<input type="file" accept=".json,application/json" onChange={(event) => {
        const file = event.currentTarget.files?.[0];
        if (file) void importRoster(file);
        event.currentTarget.value = '';
      }} /></label>
      {roster && <button className="control-secondary" type="button" onClick={() => {
        try { localStorage.removeItem(storageKey); setRoster(null); setNotice('Operator registry removed from this device.'); }
        catch { setNotice('Browser storage is unavailable.'); }
      }}>Remove local copy</button>}
      <ul>{(roster?.repositories ?? registry.repositories.map((name) => ({ name, url: root + name, branch: '', visibility: 'public' }))).map((repo) =>
        <li key={repo.name}><a href={repo.url}>{repo.name}</a> · {repo.visibility} {repo.branch}</li>)}</ul>
      <p>Product registry and evidence are available in Executive.</p>
    </section>}
  </main>;
}
