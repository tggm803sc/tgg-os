import { useEffect, useState } from 'react';
import {
  DOCK_APPS,
  STUDIO_APK_BUILD,
  STUDIO_APK_PACKAGE,
  STUDIO_APK_SIZE,
  STUDIO_APK_URL,
  STUDIO_APK_VERSION,
  STUDIO_PAGE_URL,
  SUITE_APPS,
  statusLabel,
} from '../suite';

interface Props {
  onOpenSnap: () => void;
  onOpenHub: () => void;
  onOpenWindows: () => void;
  streak: number;
  snapsSent: number;
  crew: number;
}

export default function Os({ onOpenSnap, onOpenHub, onOpenWindows, streak, snapsSent, crew }: Props) {
  const [now, setNow] = useState(() => new Date());
  const [query, setQuery] = useState('');
  const [showRecovery, setShowRecovery] = useState(false);
  const term = query.trim().toLowerCase();
  const apps = SUITE_APPS.filter((app) => {
    const matches = `${app.name} ${app.tag} ${app.blurb}`.toLowerCase().includes(term);
    return matches && (app.status !== 'recovery' || showRecovery || term.length > 0);
  });
  const recoveryCount = SUITE_APPS.filter((app) => app.status === 'recovery').length;

  useEffect(() => {
    let timeout = 0;
    const tick = () => {
      window.clearTimeout(timeout);
      setNow(new Date());
      timeout = window.setTimeout(tick, 60_000 - (Date.now() % 60_000));
    };
    tick();
    document.addEventListener('visibilitychange', tick);
    return () => {
      window.clearTimeout(timeout);
      document.removeEventListener('visibilitychange', tick);
    };
  }, []);

  const clock = now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  const today = now.toLocaleDateString([], { weekday: 'short', day: 'numeric', month: 'short' });

  return (
    <section className="os">
      <header className="os-statusbar">
        <span className="os-brand">
          <span className="brand-dot" />
          TGG OS
        </span>
        <span className="os-clock" title={today}>{clock}</span>
      </header>

      <div className="os-scroll">
        <div className="os-hero">
          <span className="os-kicker">TGG OS 1.0 · one system</span>
          <h1 className="os-title">
            One system.
            <br />
            Whole industry.
          </h1>
          <p className="os-sub">
            Your TGG front door for creative tools, games, projects and production.
          </p>
          <button type="button" className="os-hub-launch" onClick={onOpenHub}>
            <span><b>TGG HUB</b><small>Command center · projects · deployments</small></span>
            <strong>Open Hub ↗</strong>
          </button>
          <button type="button" className="os-hub-launch" onClick={onOpenWindows}>
            <span><b>TGG Windows Workspace</b><small>Connect · SkyDrive · Astro · Studios</small></span>
            <strong>Open workspace ↗</strong>
          </button>
        </div>

        <section aria-label="TGG application directory">
          <label className="hub-app-search" htmlFor="os-app-search">Search all TGG products</label>
          <input id="os-app-search" className="hub-app-search-input" type="search" value={query}
            onChange={(event) => setQuery(event.currentTarget.value)} />
          <button type="button" className="control-secondary" aria-expanded={showRecovery}
            onClick={() => setShowRecovery((value) => !value)}>
            {showRecovery ? 'Hide recovery catalog' : 'Show recovery catalog'} ({recoveryCount})
          </button>
          <p role="status">{apps.length} products shown. “Verify release” entries are discovery records, not installed or runnable apps.</p>
        </section>
        <div className="os-grid">
          {apps.map((app) => {
            const body = (
              <>
                <span
                  className="os-icon"
                  style={{ background: `linear-gradient(140deg, ${app.tint}, rgba(10,10,14,.92))` }}
                >
                  {app.icon}
                </span>
                <span className="os-app-main">
                  <span className="os-app-name">{app.name}</span>
                  <span className="os-app-blurb">{app.blurb}</span>
                </span>
                <span className={`os-status ${app.status}`}>{statusLabel(app.status)}</span>
              </>
            );

            if (app.status === 'in-os') {
              return (
                <button key={app.name} type="button" className="os-app is-open" onClick={onOpenSnap}>
                  {body}
                </button>
              );
            }

            if (app.status === 'offline' || app.status === 'recovery' || !app.url) {
              return (
                <div key={app.name} className="os-app is-parked">
                  {body}
                </div>
              );
            }

            return (
              <a key={app.name} className="os-app" href={app.url} target="_blank" rel="noreferrer">
                {body}
              </a>
            );
          })}
        </div>

        <div className="os-stats">
          <div className="os-stat">
            <strong>{streak}</strong>
            <span>Day streak</span>
          </div>
          <div className="os-stat">
            <strong>{snapsSent}</strong>
            <span>Snaps sent</span>
          </div>
          <div className="os-stat">
            <strong>{crew}</strong>
            <span>Crew</span>
          </div>
        </div>

        <div className="section-label">
          <span>Downloads</span>
          <span>Android</span>
        </div>

        <div className="os-download">
          <span className="os-download-icon">📦</span>
          <span className="os-download-main">
            <span className="os-download-name">TGG World Studio</span>
            <span className="os-download-meta">
              Android APK · v{STUDIO_APK_VERSION} · {STUDIO_APK_SIZE}
            </span>
            <span className="os-download-sub" title={`${STUDIO_APK_PACKAGE} · build ${STUDIO_APK_BUILD}`}>
              {STUDIO_APK_PACKAGE} · build {STUDIO_APK_BUILD}
            </span>
          </span>
          <a className="os-download-btn" href={STUDIO_APK_URL} download>
            Get APK
          </a>
        </div>
        <a className="os-download-link" href={STUDIO_PAGE_URL} target="_blank" rel="noreferrer">
          Install notes and requirements ↗
        </a>
      </div>

      <nav className="os-dock" aria-label="TGG OS dock">
        <button type="button" className="os-dock-app is-open" onClick={onOpenSnap} aria-label="Open TGG Snap">
          <span>📸</span>
          <em>Snap</em>
        </button>
        {DOCK_APPS.map((app) => (
          <a
            key={app.name}
            className="os-dock-app"
            href={app.url}
            target="_blank"
            rel="noreferrer"
            aria-label={app.name}
          >
            <span>{app.icon}</span>
            <em>{app.dockLabel ?? app.name.replace('TGG ', '')}</em>
          </a>
        ))}
      </nav>
    </section>
  );
}
