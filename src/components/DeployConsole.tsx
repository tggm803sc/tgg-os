import { useEffect, useState } from 'react';

interface Props {
  onBack: () => void;
}

type DeployStatus = {
  engine?: string;
  mode?: string;
  current?: { releaseId?: string; artifactSha256?: string; state?: string } | null;
  releaseCount?: number;
};

const gates = [
  { n: '01', title: 'Native release engine', detail: 'TGG-owned immutable filesystem releases and static serving', state: 'IMPLEMENTED', kind: 'ready' },
  { n: '02', title: 'Project build runner', detail: 'Allowlisted TGG OS build, artifact verification and publish', state: 'TESTED IN CI', kind: 'ready' },
  { n: '03', title: 'Release integrity', detail: 'SHA-256 verification before and after publication', state: 'TESTED IN CI', kind: 'ready' },
  { n: '04', title: 'Rollback protection', detail: 'Prior release integrity check before switching active release', state: 'TESTED IN CI', kind: 'ready' },
  { n: '05', title: 'Container host', detail: 'Hardened Docker Compose service and persistent release store', state: 'CONFIGURED IN SOURCE', kind: 'ready' },
  { n: '06', title: 'Live host certification', detail: 'TGG server startup, HTTPS proxy and public smoke test', state: 'HOST NOT YET CONNECTED', kind: 'pending' },
];

export default function DeployConsole({ onBack }: Props) {
  const endpoint = (import.meta.env.VITE_TGG_DEPLOY_URL || '').replace(/\/$/, '');
  const [status, setStatus] = useState<DeployStatus | null>(null);
  const [connection, setConnection] = useState<'unconfigured' | 'connecting' | 'online' | 'offline'>('unconfigured');
  const [refresh, setRefresh] = useState(0);

  useEffect(() => {
    if (!endpoint) { setConnection('unconfigured'); setStatus(null); return; }
    let active = true;
    const check = async () => {
      try {
        setConnection('connecting');
        const response = await fetch(endpoint + '/v1/status', { cache: 'no-store', mode: 'cors' });
        if (!response.ok) throw new Error('TGG Deploy returned ' + response.status);
        const value = await response.json() as DeployStatus;
        if (active) { setStatus(value); setConnection('online'); }
      } catch {
        if (active) { setStatus(null); setConnection('offline'); }
      }
    };
    void check();
    const timer = window.setInterval(() => { void check(); }, 30000);
    return () => { active = false; window.clearInterval(timer); };
  }, [endpoint, refresh]);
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
          <span className="control-eyebrow">TGG NATIVE DEPLOY</span>
          <h2>{connection === 'online' ? (status?.current?.releaseId ? 'A TGG release is active' : 'Engine connected — no release yet') : connection === 'offline' ? 'TGG host is unreachable' : connection === 'connecting' ? 'Checking TGG host' : 'Awaiting TGG host connection'}</h2>
          <p>{connection === 'online' ? (status?.engine || 'TGG Native Deploy') + ' · ' + (status?.releaseCount ?? 0) + ' recorded releases · ' + (status?.mode || 'self-hosted') : connection === 'offline' ? 'The configured endpoint did not respond. Check the TGG host and reverse proxy.' : connection === 'unconfigured' ? 'Set VITE_TGG_DEPLOY_URL in the Hub build environment to connect the private TGG host.' : 'Reading live release and runtime status.'}</p>
          {status?.current?.releaseId && <p>Active release: {status.current.releaseId}<br />SHA-256: {status.current.artifactSha256}</p>}
        </div>
        <span className={`hub-live-state ${connection}`}>{connection === 'online' ? 'CONNECTED' : connection === 'connecting' ? 'CHECKING' : connection === 'offline' ? 'OFFLINE' : 'NOT CONFIGURED'}</span>
      </section>
      <button type="button" className="control-secondary hub-refresh" onClick={() => setRefresh((value) => value + 1)}>Refresh live status</button>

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
        <p>The native engine no longer requires Oracle to publish a release. Use the dedicated Docker Compose setup, keep port 8788 private, and put a trusted HTTPS reverse proxy in front of it.</p>
        <a className="control-primary control-link" href="https://github.com/tggm803sc/tggm/blob/main/deployment/TGG-NATIVE-DEPLOY.md" target="_blank" rel="noreferrer">Open TGG host setup ↗</a>
        <a className="control-secondary" href="https://github.com/tggm803sc/tggm/blob/main/infra/oci/RESOURCE-MANAGER-PLAN-FIRST.md" target="_blank" rel="noreferrer">Optional OCI infrastructure adapter</a>
      </section>

      <footer className="control-footer">This console reads live status only. It does not expose deployment tokens or perform production mutations from the browser.</footer>
    </main>
  );
}
