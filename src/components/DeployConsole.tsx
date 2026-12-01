import { useEffect, useState } from 'react';

interface Props {
  onBack: () => void;
}

type DeployRelease = {
  releaseId: string;
  project?: string;
  label?: string;
  artifactSha256: string;
  createdAt: string;
  state?: string;
};

type DeployStatus = {
  project?: string;
  engine?: string;
  mode?: string;
  current?: { releaseId?: string; artifactSha256?: string; state?: string } | null;
  releaseCount?: number;
};

type DeployProject = {
  project: string;
  current?: { releaseId?: string; artifactSha256?: string; state?: string } | null;
  releaseCount: number;
};

const gates = [
  { n: '01', title: 'Native release engine', detail: 'TGG-owned immutable filesystem releases and static serving', state: 'IMPLEMENTED', kind: 'ready' },
  { n: '02', title: 'Project build runner', detail: 'Allowlisted project builds, artifact verification and publish', state: 'TESTED IN CI', kind: 'ready' },
  { n: '03', title: 'Release integrity', detail: 'SHA-256 verification before and after publication', state: 'TESTED IN CI', kind: 'ready' },
  { n: '04', title: 'Rollback protection', detail: 'Prior release integrity check before switching active release', state: 'TESTED IN CI', kind: 'ready' },
  { n: '05', title: 'Multi-project isolation', detail: 'Independent release stores and rollback pointers per TGG project', state: 'TESTED IN CI', kind: 'ready' },
  { n: '06', title: 'Live host certification', detail: 'TGG server startup, HTTPS proxy and public smoke test', state: 'HOST NOT YET CONNECTED', kind: 'pending' },
];

export default function DeployConsole({ onBack }: Props) {
  const endpoint = (import.meta.env.VITE_TGG_DEPLOY_URL || '').replace(/\/$/, '');
  const [status, setStatus] = useState<DeployStatus | null>(null);
  const [releases, setReleases] = useState<DeployRelease[]>([]);
  const [projects, setProjects] = useState<DeployProject[]>([]);
  const [selectedProject, setSelectedProject] = useState('tgg-os');
  const [connection, setConnection] = useState<'unconfigured' | 'connecting' | 'online' | 'offline'>('unconfigured');
  const [refresh, setRefresh] = useState(0);

  useEffect(() => {
    if (!endpoint) {
      setConnection('unconfigured');
      setStatus(null);
      setReleases([]);
      setProjects([]);
      return;
    }
    let active = true;
    const check = async () => {
      try {
        setConnection('connecting');
        const projectResponse = await fetch(endpoint + '/v1/projects', { cache: 'no-store', mode: 'cors' });
        if (!projectResponse.ok) throw new Error('TGG Deploy project registry returned ' + projectResponse.status);
        const projectValue = await projectResponse.json() as { projects?: DeployProject[]; defaultProject?: string };
        const projectList = projectValue.projects || [];
        const defaultProject = projectValue.defaultProject || 'tgg-os';
        const selected = projectList.some((item) => item.project === selectedProject) ? selectedProject : defaultProject;
        if (active) {
          setProjects(projectList);
          if (selected !== selectedProject) setSelectedProject(selected);
        }
        const query = '?project=' + encodeURIComponent(selected);
        const [response, releaseResponse] = await Promise.all([
          fetch(endpoint + '/v1/status' + query, { cache: 'no-store', mode: 'cors' }),
          fetch(endpoint + '/v1/releases' + query, { cache: 'no-store', mode: 'cors' }),
        ]);
        if (!response.ok || !releaseResponse.ok) throw new Error('TGG Deploy returned an unsuccessful status');
        const value = await response.json() as DeployStatus;
        const releaseValue = await releaseResponse.json() as { releases?: DeployRelease[] };
        if (active) {
          setStatus(value);
          setReleases(releaseValue.releases || []);
          setConnection('online');
        }
      } catch {
        if (active) {
          setStatus(null);
          setReleases([]);
          setProjects([]);
          setConnection('offline');
        }
      }
    };
    void check();
    const timer = window.setInterval(() => { void check(); }, 30000);
    return () => { active = false; window.clearInterval(timer); };
  }, [endpoint, refresh, selectedProject]);

  return (
    <main className="control-screen">
      <header className="control-header">
        <button type="button" className="control-back" onClick={onBack}>← TGG Hub</button>
        <span className="control-eyebrow">RELEASE CONTROL</span>
        <h1>TGG Deploy</h1>
        <p>Build · certify · deploy · observe · recover</p>
      </header>

      <section className="deploy-summary">
        <div>
          <span className="control-eyebrow">TGG NATIVE DEPLOY · {selectedProject.toUpperCase()}</span>
          <h2>{connection === 'online' ? (status?.current?.releaseId ? 'A TGG release is active' : 'Engine connected — no release yet') : connection === 'offline' ? 'TGG host is unreachable' : connection === 'connecting' ? 'Checking TGG host' : 'Awaiting TGG host connection'}</h2>
          <p>{connection === 'online' ? (status?.engine || 'TGG Native Deploy') + ' · ' + (status?.releaseCount ?? 0) + ' project releases · ' + (status?.mode || 'self-hosted') : connection === 'offline' ? 'The configured endpoint did not respond. Check the TGG host and reverse proxy.' : connection === 'unconfigured' ? 'Set VITE_TGG_DEPLOY_URL in the Hub build environment to connect the private TGG host.' : 'Reading live project and release status.'}</p>
          {status?.current?.releaseId && <p>Active release: {status.current.releaseId}<br />SHA-256: {status.current.artifactSha256}</p>}
        </div>
        <span className={`hub-live-state ${connection}`}>{connection === 'online' ? 'CONNECTED' : connection === 'connecting' ? 'CHECKING' : connection === 'offline' ? 'OFFLINE' : 'NOT CONFIGURED'}</span>
      </section>
      <button type="button" className="control-secondary hub-refresh" onClick={() => setRefresh((value) => value + 1)}>Refresh live status</button>

      <section className="hub-panel deploy-history">
        <div className="control-section-head">
          <div><span className="control-eyebrow">TGG PROJECT REGISTRY</span><h2>Hosted projects</h2></div>
          <span className="hub-status">{projects.length} registered</span>
        </div>
        {connection === 'online' && projects.length > 0 ? (
          <div className="deploy-project-grid">
            {projects.map((project) => (
              <button
                type="button"
                key={project.project}
                className={`deploy-project-card ${selectedProject === project.project ? 'is-active' : ''}`}
                onClick={() => setSelectedProject(project.project)}
                aria-pressed={selectedProject === project.project}
              >
                <strong>{project.project}</strong>
                <span>{project.releaseCount} releases</span>
                <small>{project.current?.releaseId || 'No release published yet'}</small>
              </button>
            ))}
          </div>
        ) : (
          <p>{connection === 'online' ? 'No projects are registered on this host yet.' : 'Project registry appears when the TGG Native Deploy endpoint is connected.'}</p>
        )}
      </section>

      <section className="hub-panel deploy-history">
        <div className="control-section-head">
          <div><span className="control-eyebrow">RELEASE STORE · {selectedProject.toUpperCase()}</span><h2>Recent deployments</h2></div>
          <span className="hub-status">{releases.length} shown</span>
        </div>
        {connection === 'online' && releases.length > 0 ? (
          <div className="deploy-release-list">
            {releases.slice(0, 5).map((release) => (
              <article className="deploy-release-row" key={release.releaseId}>
                <div><strong>{release.project || selectedProject} · {release.label || 'release'}</strong><span>{release.releaseId}</span><small>{new Date(release.createdAt).toLocaleString()}</small></div>
                <span className="hub-status">{release.state || 'STORED'}</span>
              </article>
            ))}
          </div>
        ) : (
          <p>{connection === 'online' ? 'No releases have been published for this project yet.' : 'Release history appears when the TGG Native Deploy endpoint is connected.'}</p>
        )}
      </section>

      <section className="deploy-gates">
        {gates.map((gate) => (
          <article className="deploy-gate" key={gate.n}>
            <span className="deploy-number">{gate.n}</span>
            <div className="deploy-gate-copy"><h3>{gate.title}</h3><p>{gate.detail}</p></div>
            <span className={`deploy-gate-state ${gate.kind}`}>{gate.state}</span>
          </article>
        ))}
      </section>

      <section className="hub-panel">
        <span className="control-eyebrow">SELF-HOSTED HOST SETUP</span>
        <h2>Run TGG Deploy on your own host</h2>
        <p>The native engine publishes each TGG project into its own release store. Use the dedicated Docker Compose setup and keep the deployment service private behind TGG Edge HTTPS.</p>
        <a className="control-primary control-link" href="https://github.com/tggm803sc/tggm/blob/main/deployment/TGG-NATIVE-DEPLOY.md" target="_blank" rel="noreferrer">Open TGG host setup ↗</a>
        <a className="control-secondary" href="https://github.com/tggm803sc/tggm/blob/main/infra/oci/RESOURCE-MANAGER-PLAN-FIRST.md" target="_blank" rel="noreferrer">Optional OCI infrastructure adapter</a>
      </section>

      <footer className="control-footer">This console reads live project and release status only. It does not expose deployment tokens or perform production mutations from the browser.</footer>
    </main>
  );
}
