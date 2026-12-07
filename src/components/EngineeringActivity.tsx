import { useEffect, useState } from 'react';
import { loadEngineeringActivity, type EngineeringActivity as Activity, type WorkflowRun } from '../engineeringActivity';

function workflowLabel(run: WorkflowRun): string {
  const value = run.status === 'completed' ? run.conclusion || 'Result unavailable' : run.status;
  return value.charAt(0).toUpperCase() + value.slice(1).replace(/_/g, ' ');
}

function RepositoryActivity({ activity }: { activity: Activity }) {
  const { repository, branch, pulls } = activity;
  const url = `https://github.com/${repository}`;

  return (
    <article className="engineering-repository">
      <h3><a href={url} target="_blank" rel="noreferrer">{repository}</a></h3>
      <h4>Default-branch CI</h4>
      {'error' in branch ? <p>{branch.error}</p> : (
        <>
          <p>{branch.value.branch} · <a href={`${url}/commit/${branch.value.sha}`} target="_blank" rel="noreferrer"><code>{branch.value.sha.slice(0, 8)}</code></a></p>
          {'error' in branch.value.runs ? <p>{branch.value.runs.error}</p> : branch.value.runs.value.length === 0 ? (
            <p>No push workflow runs found for this commit.</p>
          ) : (
            <ul>
              {branch.value.runs.value.map((run) => (
                <li key={run.id}>
                  <a href={`${url}/actions/runs/${run.id}`} target="_blank" rel="noreferrer">{run.name}</a>
                  <span>{workflowLabel(run)}</span>
                </li>
              ))}
            </ul>
          )}
        </>
      )}
      <h4>Recent open pull requests</h4>
      {'error' in pulls ? <p>{pulls.error}</p> : pulls.value.length === 0 ? <p>No open pull requests.</p> : (
        <ul>
          {pulls.value.map((pull) => (
            <li key={pull.number}>
              <a href={`${url}/pull/${pull.number}`} target="_blank" rel="noreferrer">#{pull.number} {pull.title}</a>
              {pull.draft && <span>Draft</span>}
            </li>
          ))}
        </ul>
      )}
      <a className="engineering-all-pulls" href={`${url}/pulls`} target="_blank" rel="noreferrer">All pull requests on GitHub ↗</a>
    </article>
  );
}

export default function EngineeringActivity() {
  const [refresh, setRefresh] = useState(0);
  const [snapshot, setSnapshot] = useState<{ activities: Activity[]; fetchedAt: Date } | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    const request = new AbortController();
    let active = true;
    const timeout = window.setTimeout(() => request.abort(), 15000);
    void loadEngineeringActivity(request.signal).then((activities) => {
      if (active) {
        setSnapshot({ activities, fetchedAt: new Date() });
        setIsLoading(false);
      }
    }).catch(() => {
      if (active) {
        setIsLoading(false);
        setError('Engineering activity could not be loaded.');
      }
    }).finally(() => window.clearTimeout(timeout));
    return () => {
      active = false;
      window.clearTimeout(timeout);
      request.abort();
    };
  }, [refresh]);

  function refreshActivity() {
    setIsLoading(true);
    setError('');
    setRefresh((current) => current + 1);
  }

  return (
    <section className="hub-panel engineering-panel" aria-labelledby="engineering-activity-title">
      <div className="control-section-head">
        <h2 id="engineering-activity-title">Engineering activity</h2>
        <button type="button" className="control-secondary engineering-refresh" onClick={refreshActivity} disabled={isLoading}>
          Refresh activity
        </button>
      </div>
      <p role="status">
        {isLoading ? 'Checking GitHub…' : error || (snapshot && <>GitHub response received at <time dateTime={snapshot.fetchedAt.toISOString()}>{snapshot.fetchedAt.toLocaleTimeString()}</time>.</>)}
      </p>
      {snapshot && <div className="engineering-repositories">
        {snapshot.activities.map((activity) => <RepositoryActivity key={activity.repository} activity={activity} />)}
      </div>}
    </section>
  );
}
