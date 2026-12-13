import { useState } from 'react';
import studios from './studioDestinations.json';
import './world-creative-handoff.css';

const world = 'https://github.com/tggm803sc/tggm';
const story = world + '/pull/562';
const study = 'https://github.com/tggm803sc/tggm/tree/49bf6b65ddf6eb5c2c448c69a9648e1cc82b8b0e/docs/storyboard-assets/NEW-2B-DESK-01';
const profile = world + '/blob/main/tgg-higgsfield/game-asset-profile.json';
const setup = world + '/tree/main/tgg-higgsfield';
const review = studios.find(item => item.id === 'asset')?.href;

const packet = {
  schema: 'tgg.world.creative-review-packet.v1',
  project: 'tgg-world',
  scene: 'NL-04-S03',
  asset: 'NEW-2B-DESK-01',
  storyboard: story,
  visualReference: study,
  state: 'needs-operator-review',
  providerLane: 'tgg-higgsfield',
  requestedMode: '3d',
  description: 'Original small walnut recording desk with steel legs, monitor, two speakers and a MIDI controller, grounded 721 East Unit 2B scale.',
  referenceMeters: { desktopWidth: 1.18, desktopDepth: 0.56, surfaceHeight: 0.75 },
  restrictions: ['Keep the in-game console interaction and clearance', 'Original visual assets', 'Review provenance, mobile cost and import before game integration'],
  executionApproved: false,
  publishApproved: false
};
const payload = JSON.stringify(packet, null, 2);

export default function WorldCreativeHandoff() {
  const [note,setNote] = useState('');
  async function copy() {
    try {
      await navigator.clipboard.writeText(payload);
      setNote('Review brief copied. No generation was requested.');
    } catch {
      setNote('Copy the brief from the box below. No generation was requested.');
    }
  }
  return <section className="hub-panel hq-creative-handoff" aria-labelledby="hq-world-creative">
    <h2 id="hq-world-creative">Storyboard to game asset</h2>
    <p><strong>Unit 2B · Recording desk</strong> <span className="hq-shot-id">NL-04-S03</span></p>
    <ol className="hq-handoff">
      <li><strong>Storyboard:</strong> <a href={story} target="_blank" rel="noopener noreferrer">Open TGG World storyboard</a> and <a href={study} target="_blank" rel="noopener noreferrer">inspect the existing 3D desk study</a>.</li>
      <li><strong>TGG Higgsfield:</strong> <a href={setup} target="_blank" rel="noopener noreferrer">Open provider setup</a> or <a href={profile} target="_blank" rel="noopener noreferrer">check the project routing profile</a>. The brief goes to an authorized provider session only after operator review.</li>
      <li><strong>Studio review:</strong> {review && <><a href={review} target="_blank" rel="noopener noreferrer">Open Asset Review</a>. </>}Record the source, model, job receipt and validation result before handing it to the game build.</li>
    </ol>
    <p className="hq-creative-note">Read-only handoff. Provider access, generation, and publishing are not enabled here. The desk study is not installed in the game.</p>
    <button type="button" className="control-secondary" onClick={() => void copy()}>Copy review brief</button>
    <p role="status">{note}</p>
    <details><summary>View review brief</summary><label htmlFor="hq-creative-brief">2B asset handoff JSON</label><textarea id="hq-creative-brief" readOnly rows={8} value={payload} spellCheck={false} /></details>
  </section>;
}
