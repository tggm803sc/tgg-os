import { useEffect, useRef, useState, type FormEvent } from 'react';
import { readProgress, type ProjectProgress } from './progress';

export default function ProjectProgressView() {
  const [projects, setProjects] = useState<ProjectProgress[] | null>(null);
  const [loading, setLoading] = useState(false);
  const [notice, setNotice] = useState('');
  const request = useRef<AbortController | null>(null);

  useEffect(() => () => request.current?.abort(), []);

  async function load(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const token = String(new FormData(form).get('operatorToken') ?? '');
    form.reset();
    request.current?.abort();
    const controller = new AbortController();
    request.current = controller;
    setProjects(null);
    setNotice('');
    setLoading(true);
    try {
      const response = await fetch('/api/hq/progress', {
        headers: { Authorization: `Bearer ${token}`, Accept: 'application/json' },
        credentials: 'omit',
        cache: 'no-store',
        redirect: 'error',
        signal: AbortSignal.any([controller.signal, AbortSignal.timeout(12000)]),
      });
      if (response.status === 401) {
        if (!controller.signal.aborted) setNotice('The operator key was rejected.');
        return;
      }
      if (!response.ok) throw new Error();
      const report = readProgress(await response.json());
      if (!controller.signal.aborted) setProjects(report);
    } catch {
      if (!controller.signal.aborted) setNotice('Project milestones are unavailable on this host. Use the configured Headquarters worker.');
    } finally {
      if (!controller.signal.aborted) setLoading(false);
    }
  }

  function clear() {
    request.current?.abort();
    setLoading(false);
    setProjects(null);
    setNotice('');
  }

  return <section className="hub-panel">
    <h2>Project milestones</h2>
    <form className="hq-form" method="post" action="/api/hq/progress" autoComplete="off" onSubmit={load}>
      <label>Headquarters operator key<input name="operatorToken" type="password" required minLength={32} maxLength={128} pattern="[A-Za-z0-9_\-]+" autoComplete="off" /></label>
      <button className="control-primary" type="submit" disabled={loading}>{loading ? 'Loading milestones…' : 'Load milestones'}</button>
      {(projects || loading) && <button className="control-secondary" type="button" onClick={clear}>Clear progress</button>}
    </form>
    {notice && <p role="status">{notice}</p>}
    {projects?.length === 0 && <p role="status">The project registry is empty.</p>}
    {projects?.map((project) => <details key={project.id}>
      <summary>{project.name} · {project.completion_percent == null ? 'Unscored' : `${project.completion_percent}% verified (${project.verified_milestones}/${project.total_milestones})`}</summary>
      {project.scope && <p>{project.scope}</p>}
      {project.milestones.length === 0 ? <p>No milestones have been recorded.</p> : <ul>{project.milestones.map((milestone) => <li key={milestone.id}>
        {milestone.title} · {milestone.status}
        {milestone.status === 'verified'
          ? <> · <a href={milestone.evidence.url} target="_blank" rel="noreferrer">CI evidence at {milestone.evidence.commit.slice(0, 8)}</a></>
          : milestone.blocker && <p>{milestone.blocker}</p>}
      </li>)}</ul>}
    </details>)}
  </section>;
}
