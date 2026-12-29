import { useEffect, useState, type ReactNode } from 'react';
import { SUITE_APPS, statusLabel } from '../suite';
import EngineeringActivity from './EngineeringActivity';

interface Props {
  onOpenDeploy: () => void;
  onOpenProduction: () => void;
  onOpenWindows: () => void;
  onBack: () => void;
  onOpenSnap: () => void;
}

const modules = [
  { icon: '🗂️', name: 'TGG Projects', detail: 'Project registry, checkpoints and Save Everything', status: 'Foundation in repository' },
  { icon: '⌘', name: 'TGG Source', detail: 'Repositories, branches, commits and reviews', status: 'Foundation in repository' },
  { icon: '🧪', name: 'TGG CI', detail: 'Canonical checks and release certification', status: 'Checks defined' },
  { icon: '🎬', name: 'TGG Creative', detail: 'World, studio, VFX and production tools', status: 'Connected by project registry' },
];

function Panel({ children, className = '' }: { children: ReactNode; className?: string }) {
  return <section className={`hub-panel ${className}`}>{children}</section>;
}

type DeployStatus = {
  engine?: string;
  mode?: string;
  current?: { releaseId?: string; artifactSha256?: string; state?: string } | null;
  releaseCount?: number;
};

export default function Hub({ onOpenDeploy, onOpenProduction, onOpenWindows, onBack, onOpenSnap }: Props) {
  const endpoint = (import.meta.env.VITE_TGG_DEPLOY_URL || '').replace(/\/$/, '');
  const [deployStatus, setDeployStatus] = useState<DeployStatus | null>(null);
  const [connection, setConnection] = useState<'unconfigured' | 'connecting' | 'online' | 'offline'>('unconfigured');
  const [refresh, setRefresh] = useState(0);
  const [appQuery, setAppQuery] = useState('');
  const query = appQuery.trim().toLowerCase();
  const apps = SUITE_APPS.filter((app) => `${app.name} ${app.tag} ${app.blurb}`.toLowerCase().includes(query));

  useEffect(() => {
    if (!endpoint) {
      setConnection('unconfigured');
      setDeployStatus(null);
      return;
    }
    let active = true;
    const check = async () => {
      try {
        setConnection('connecting');
        const response = await fetch(endpoint + '/v1/status', { cache: 'no-store', mode: 'cors' });
        if (!response.ok) throw new Error('TGG Deploy returned ' + response.status);
        const value = await response.json() as DeployStatus;
        if (active) { setDeployStatus(value); setConnection('online'); }
      } catch {
        if (active) { setDeployStatus(null); setConnection('offline'); }
      }
    };
    void check();
    const timer = window.setInterval(() => { void check(); }, 30000);
    return () => { active = false; window.clearInterval(timer); };
  }, [endpoint, refresh]);
  return (
    <main className="control-screen">
      <header className="control-header">
        <button type="button" className="control-back" onClick={onBack}>← TGG OS</button>
        <span className="control-eyebrow">TGG PLATFORM</span>
        <h1>TGG Hub</h1>
        <p>One command center for the entire TGG ecosystem.</p>
      </header>

      <Panel className="hub-hero">
        <span className="control-eyebrow">COMMAND CENTER</span>
        <h2>Build it here. Ship it through TGG.</h2>
        <p>TGG Source, Projects, CI and Deploy are being connected as one owned workflow. Existing project code stays in its own repository and release boundary.</p>
        <button type="button" className="control-primary" onClick={onOpenProduction}>Production Headquarters</button>
        <button type="button" className="control-secondary" onClick={onOpenWindows}>TGG Windows Workspace <span>↗</span></button>
        <a className="control-secondary" href="./gravity/index.html">Open TGG Gravity <span>Queue workspace</span></a>
        <button type="button" className="control-secondary" onClick={onOpenDeploy}>Open TGG Deploy <span>↗</span></button>
      </Panel>

      <Panel className="hub-live-panel">
        <div className="control-section-head">
          <div><span className="control-eyebrow">NATIVE RUNTIME</span><h2>TGG Deploy connection</h2></div>
          <span className={`hub-live-state ${connection}`}>{connection === 'online' ? 'CONNECTED' : connection === 'connecting' ? 'CHECKING' : connection === 'offline' ? 'OFFLINE' : 'NOT CONFIGURED'}</span>
        </div>
        {connection === 'online' && deployStatus ? (
          <div className="hub-live-details">
            <strong>{deployStatus.engine || 'TGG Native Deploy'}</strong>
            <span>{deployStatus.current?.releaseId || 'No release published yet'}</span>
            <span>{deployStatus.releaseCount ?? 0} recorded releases · {deployStatus.mode || 'self-hosted'}</span>
          </div>
        ) : (
          <p>{connection === 'offline' ? 'The configured TGG Deploy endpoint did not respond. Check that the host is running and allows this Hub origin.' : connection === 'unconfigured' ? 'Set VITE_TGG_DEPLOY_URL in the Hub build environment to connect your private TGG Deploy host.' : 'Checking the configured TGG Native Deploy endpoint.'}</p>
        )}
        <button type="button" className="control-secondary hub-refresh" onClick={() => setRefresh((value) => value + 1)}>Refresh connection</button>
      </Panel>

      <Panel>
        <div className="control-section-head">
          <h2>ONE TGG product directory</h2>
        </div>
        <p>Discovery entries need release verification. Only existing configured launch targets can be opened.</p>
        <label className="hub-app-search" htmlFor="hub-app-search">Search products</label>
        <input id="hub-app-search" className="hub-app-search-input" type="search" value={appQuery}
          onChange={(event) => setAppQuery(event.currentTarget.value)} />
        <div className="hub-links">
          {apps.map((app) => {
            const label = <><span>{app.icon} {app.name}</span><span>{statusLabel(app.status)}</span></>;
            if (app.status === 'in-os') {
              return <button key={app.name} type="button" className="control-secondary" onClick={onOpenSnap}>{label}</button>;
            }
            if (app.status === 'offline' || app.status === 'recovery' || !app.url) {
              return <span key={app.name} className="control-secondary hub-app-unavailable">{label}</span>;
            }
            return <a key={app.name} href={app.url} target="_blank" rel="noreferrer">{label}</a>;
          })}
        </div>
        {apps.length === 0 && <p role="status">No apps match your search.</p>}
      </Panel>

      <EngineeringActivity />

      <div className="hub-grid">
        {modules.map((module) => (
          <Panel key={module.name}>
            <div className="hub-module-icon">{module.icon}</div>
            <h3>{module.name}</h3>
            <p>{module.detail}</p>
            <span className="hub-status">{module.status}</span>
          </Panel>
        ))}
      </div>

      <Panel>
        <div className="control-section-head">
          <div><span className="control-eyebrow">WORKSPACE</span><h2>Project operations</h2></div>
          <span className="hub-status">TGG-owned</span>
        </div>
        <div className="hub-links">
          <a href="https://github.com/tggm803sc/tggm/tree/main/tgg-source" target="_blank" rel="noreferrer">TGG Source <span>↗</span></a>
          <a href="https://github.com/tggm803sc/tggm/tree/main/tgg-projects" target="_blank" rel="noreferrer">TGG Projects <span>↗</span></a>
          <a href="https://github.com/tggm803sc/tggm/tree/main/tgg-ci" target="_blank" rel="noreferrer">TGG CI <span>↗</span></a>
          <a href="https://github.com/tggm803sc/tggm/tree/main/infra/oci" target="_blank" rel="noreferrer">TGG Infrastructure <span>↗</span></a>
        </div>
      </Panel>

      <footer className="control-footer">TGG Hub · Android-first · desktop-ready · status labels describe repository evidence, not live service uptime.</footer>
    </main>
  );
}
