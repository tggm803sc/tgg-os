interface Props {
  onBack: () => void;
}

const gates = [
  { n: '01', title: 'Infrastructure source', detail: 'OCI Terraform stack and secure Host Agent bootstrap', state: 'READY IN REPOSITORY', kind: 'ready' },
  { n: '02', title: 'Cloud provisioning', detail: 'OCI Resource Manager Apply and control-node IP', state: 'NOT RUN', kind: 'pending' },
  { n: '03', title: 'Host Agent + HTTPS', detail: 'Secure token injection, reverse proxy and TLS verification', state: 'WAITING FOR HOST', kind: 'pending' },
  { n: '04', title: 'Live readiness', detail: 'Health, browser smoke, workers and same-build evidence', state: 'NOT VERIFIED', kind: 'pending' },
  { n: '05', title: 'Release certification', detail: 'TGG CI checks, artifact integrity and promotion evidence', state: 'GATES DEFINED', kind: 'ready' },
  { n: '06', title: 'Rollback + recovery', detail: 'Sealed project checkpoint and verified restore drill', state: 'RESTORE DRILL REQUIRED', kind: 'pending' },
];

export default function DeployConsole({ onBack }: Props) {
  return (
    <main className="control-screen">
      <header className="control-header">
        <button type="button" className="control-back" onClick={onBack}>← TGG Hub</button>
        <span className="control-eyebrow">RELEASE CONTROL</span>
        <h1>TGG Deploy</h1>
        <p>Build · certify · deploy · observe · recover</p>
      </header>

      <section className="deploy-summary">
        <div><span className="control-eyebrow">CURRENT PRODUCTION STATE</span><h2>Awaiting live infrastructure</h2><p>The deployment stack is prepared in source. Production hosting is not active yet.</p></div>
        <span className="deploy-state">APPLY NOT RUN</span>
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
        <span className="control-eyebrow">SAFE NEXT ACTION</span>
        <h2>Provision the TGG control node</h2>
        <p>Use the existing plan-first Oracle Resource Manager path. Keep the optional paid Unreal node disabled. Do not place credentials or bearer tokens in the repository.</p>
        <a className="control-primary control-link" href="https://github.com/tggm803sc/tggm/blob/main/infra/oci/RESOURCE-MANAGER-PLAN-FIRST.md" target="_blank" rel="noreferrer">Open plan-first runbook ↗</a>
        <a className="control-secondary" href="https://github.com/tggm803sc/tggm/blob/main/infra/oci/CREDENTIALS-SETUP.md" target="_blank" rel="noreferrer">Review secure credential boundary</a>
      </section>

      <footer className="control-footer">No cloud Apply, production release or restore test is claimed by this console. Live actions require the configured TGG host and fresh verification receipts.</footer>
    </main>
  );
}
