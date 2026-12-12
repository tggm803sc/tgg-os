import { useRef, useState } from 'react';
import './phone-scene-check.css';

const VAULT = {
  pr: 'https://github.com/tggm803sc/tggm/pull/459',
  api: 'https://api.github.com/repos/tggm803sc/tggm/pulls/459',
  head: 'cbe28563e13a8bd643dcf9b3e294921aa86a06a0',
  baseline: '4e93fb0e1f71cf15f10d2302a0d485b8e18eef0a',
  game: 'https://tggm803sc.github.io/tggm/world/world.html',
  stamp: 'https://tggm803sc.github.io/tggm/world/tgg-preview-build.json',
} as const;
const KEY = 'tgg-hq-vault-phone-evidence-v1';
type Outcome = 'passed' | 'blocked';
type Input = 'physical-android' | 'emulated-touch';
type LocalResult = { outcome: Outcome; input: Input; build: string; checkedAt: string };
type Facts = { draft: boolean; build: string | null; previewMatches: boolean };
const SHA = /^[a-f0-9]{40}$/;
function load(): LocalResult | null {
  try {
    const row = JSON.parse(localStorage.getItem(KEY) || 'null');
    if (!row || !['passed','blocked'].includes(row.outcome) || !['physical-android','emulated-touch'].includes(row.input) ||
        row.build !== VAULT.baseline || typeof row.checkedAt !== 'string' || !Number.isFinite(Date.parse(row.checkedAt))) return null;
    return { outcome: row.outcome, input: row.input, build: row.build, checkedAt: new Date(row.checkedAt).toISOString() };
  } catch { return null; }
}
async function readPublic(url: string) {
  try {
    const response = await fetch(url, { cache: 'no-store', credentials: 'omit', redirect: 'error', signal: AbortSignal.timeout(8000) });
    return response.ok ? await response.json() : null;
  } catch { return null; }
}
async function readFacts(): Promise<Facts> {
    const [draft, stamp] = await Promise.all([readPublic(VAULT.api), readPublic(VAULT.stamp)]);
    const build = SHA.test(stamp?.commit ?? '') ? String(stamp.commit) : null;
    return {
      draft: draft?.number === 459 && draft?.draft === true && draft?.state === 'open' &&
        draft?.head?.sha === VAULT.head && draft?.head?.repo?.full_name === 'tggm803sc/tggm' &&
        draft?.html_url === VAULT.pr,
      build,
      previewMatches: build === VAULT.baseline,
    };
}
function download(row: LocalResult) {
  const body = {
    schema: 1, kind: 'phone-local-observation', scene: 'vault-producer-scene',
    draft: VAULT.pr, draftCommit: VAULT.head, build: row.build, input: row.input,
    outcome: row.outcome, observedAt: row.checkedAt, source: 'operator-attested-local-note',
    approval: 'pending-private-operator-review', submitted: false,
  };
  const url = URL.createObjectURL(new Blob([JSON.stringify(body, null, 2) + '\n'], { type: 'application/json' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = 'tgg-vault-phone-observation.json';
  document.body.append(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 15000);
}

export default function PhoneSceneCheck() {
  const [facts, setFacts] = useState<Facts | null>(null);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState(() => load());
  const [input, setInput] = useState<Input | ''>('');
  const [outcome, setOutcome] = useState<Outcome>('passed');
  const [checks, setChecks] = useState(false);
  const [notice, setNotice] = useState('');
  const [opened, setOpened] = useState(false);
  const inFlight = useRef(false);
  async function check() {
    if (inFlight.current) return;
    inFlight.current = true; setBusy(true); setChecks(false); setOpened(false); setNotice('');
    setFacts(await readFacts());
    inFlight.current = false; setBusy(false);
  }
  const canSave = Boolean(facts?.draft && facts.previewMatches && opened && input && (outcome === 'blocked' || checks) && !busy);
  async function save() {
    if (!canSave || !input || inFlight.current) return;
    inFlight.current=true;setBusy(true);
    const returned = await readFacts();
    setFacts(returned);
    inFlight.current=false;setBusy(false);
    if (!returned.draft || !returned.previewMatches) {
      setOpened(false);
      setNotice('The draft or playable build changed before return. No observation was attached.');
      return;
    }
    const row = { outcome, input, build: VAULT.baseline, checkedAt: new Date().toISOString() } as const;
    try { localStorage.setItem(KEY, JSON.stringify(row)); setNotice('Saved on this browser only. No approval or report was sent.'); }
    catch { setNotice('Browser storage is unavailable. You can still download this observation before leaving.'); }
    setResult(row);
  }
  function clear() {
    try { localStorage.removeItem(KEY); }
    catch { setNotice('Browser storage could not be cleared.'); return; }
    setResult(null);
    setChecks(false);
    setNotice('Local observation cleared.');
  }

  return <section className="hub-panel hq-phone-check" aria-labelledby="hq-phone-check">
    <h2 id="hq-phone-check">Vault phone check</h2>
    <p>Verify the reviewed draft and playable build, open the game, then come back here to record what worked.</p>
    <p>The <a href="https://github.com/tggm803sc/tggm/pull/455" target="_blank" rel="noopener noreferrer">opening graphics candidate #455</a> has its own checks. This pilot opens the official public game, not that candidate.</p>
    <p><strong>Approval pending.</strong> This public page cannot approve a job or dispatch a private worker. A phone observation is not CI, device telemetry or a build receipt.</p>
    <div className="hq-phone-actions">
      <a href={VAULT.pr} target="_blank" rel="noopener noreferrer">Open Vault draft #459 ↗</a>
      <button type="button" onClick={check} disabled={busy}>{busy ? 'Checking public records…' : 'Check draft and playable build'}</button>
    </div>
    {facts && <dl aria-live="polite">
      <dt>Vault draft</dt><dd>{facts.draft ? 'Exact public draft verified' : 'Could not confirm this exact public draft'}</dd>
      <dt>Public game revision</dt><dd>{facts.build ? <code>{facts.build.slice(0, 7)}</code> : 'Could not read the public build stamp'}</dd>
      <dt>Comparison</dt><dd>{facts.previewMatches ? 'Matches this scene’s tested baseline' : 'Not confirmed for this scene. Do not attach a result to the old build.'}</dd>
    </dl>}
    <div className="hq-phone-actions">
      <a href={VAULT.game} target="_blank" rel="noopener noreferrer" onClick={() => { if(facts?.draft && facts?.previewMatches) setOpened(true); }}>Open playable TGG World ↗</a>
    </div>
    {facts?.draft && facts.previewMatches && <fieldset disabled={!opened || busy}>
      <legend>Return evidence (not submitted)</legend>
      <label>Control and device
        <select value={input} onChange={e => setInput(e.target.value as Input | '')}>
          <option value="" disabled>Choose how you tested</option>
          <option value="physical-android">Physical Android, checked by you</option>
          <option value="emulated-touch">Emulated touch browser</option>
        </select>
      </label>
      <label>Observed result
        <select value={outcome} onChange={e => setOutcome(e.target.value as Outcome)}>
          <option value="passed">Passed the scene check</option>
          <option value="blocked">Blocked or did not finish</option>
        </select>
      </label>
      {outcome === 'passed' && <label className="hq-phone-confirm">
        <input type="checkbox" checked={checks} onChange={e => setChecks(e.target.checked)} />
        I parked and entered normally, saw the clear pitch view, and kept the $380 and receipt after Continue.
      </label>}
      <button type="button" onClick={save} disabled={!canSave}>Save observation on this phone</button>
    </fieldset>}
    {result && <div className="hq-phone-observation">
      <p><strong>Local observation:</strong> {result.outcome === 'passed' ? 'Passed (self-reported)' : 'Blocked (self-reported)'} · {result.input === 'physical-android' ? 'Physical Android (self-reported)' : 'Emulated touch'} · <code>{result.build.slice(0, 7)}</code></p>
      <div className="hq-phone-actions">
        <button type="button" onClick={() => download(result)}>Download observation for operator</button>
        <button type="button" onClick={clear}>Clear local observation</button>
      </div>
    </div>}
    <p aria-live="polite">{notice}</p>
  </section>;
}
