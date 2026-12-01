import type { ReactNode } from 'react';

interface Props {
  onOpenDeploy: () => void;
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

export default function Hub({ onOpenDeploy, onOpenSnap }: Props) {
  return (
    <main className="control-screen">
      <header className="control-header">
        <button type="button" className="control-back" onClick={onOpenSnap}>← TGG OS</button>
        <span className="control-eyebrow">TGG PLATFORM</span>
        <h1>TGG Hub</h1>
        <p>One command center for the entire TGG ecosystem.</p>
      </header>

      <Panel className="hub-hero">
        <span className="control-eyebrow">COMMAND CENTER</span>
        <h2>Build it here. Ship it through TGG.</h2>
        <p>TGG Source, Projects, CI and Deploy are being connected as one owned workflow. Existing project code stays in its own repository and release boundary.</p>
        <button type="button" className="control-primary" onClick={onOpenDeploy}>Open TGG Deploy <span>↗</span></button>
      </Panel>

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
