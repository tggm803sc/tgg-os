import { useEffect, useRef, useState, type FormEvent } from 'react';
import {
  addReleaseNote, exportPremiereNotes, MAX_LOCAL_CUT_BYTES, MAX_STORYBOARD_BYTES, NOTE_DECISIONS,
  parseApprovedStoryboards, type ApprovedStoryboard, type LocalCut, type NoteDecision, type ReleaseNote,
} from './premiere-review';
import './premiere-review.css';

type StoryboardPacket = { digest: string; boards: ApprovedStoryboard[] };
const clocks = (value: number) => {
  const ms = Math.max(0, Math.round(value * 1000));
  return String(Math.floor(ms / 60000)).padStart(2, '0') + ':' + String(Math.floor(ms / 1000) % 60).padStart(2, '0')
    + '.' + String(ms % 1000).padStart(3, '0');
};
const message = (error: unknown) => error instanceof Error ? error.message : 'Could not open that file.';

export default function PremiereReviewRoom() {
  const [packet, setPacket] = useState<StoryboardPacket | null>(null);
  const [boardId, setBoardId] = useState('');
  const [shotId, setShotId] = useState('');
  const [cut, setCut] = useState<File | null>(null);
  const [videoUrl, setVideoUrl] = useState('');
  const [seconds, setSeconds] = useState(0);
  const [position, setPosition] = useState(0);
  const [notes, setNotes] = useState<ReleaseNote[]>([]);
  const [detail, setDetail] = useState('');
  const [decision, setDecision] = useState<NoteDecision>('Needs edit');
  const [status, setStatus] = useState('');
  const video = useRef<HTMLVideoElement>(null);
  const request = useRef(0);

  useEffect(() => {
    if (!cut) { setVideoUrl(''); return; }
    const url = URL.createObjectURL(cut);
    setVideoUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [cut]);
  useEffect(() => () => { request.current += 1; }, []);

  const board = packet?.boards.find(item => item.id === boardId);
  const shot = board?.shots.find(item => item.id === shotId);
  const readyCut: LocalCut | null = cut && seconds > 0 ? {
    filename: cut.name, bytes: cut.size, modified: cut.lastModified, seconds,
  } : null;

  function chooseBoard(value: ApprovedStoryboard) {
    setBoardId(value.id);
    setShotId(value.shots[0].id);
  }

  async function importStoryboard(file: File) {
    const id = ++request.current;
    // Fail closed: don't leave a previous storyboard selected on a rejected replacement.
    setPacket(null);
    setBoardId('');
    setShotId('');
    setStatus('Checking the approved storyboard…');
    try {
      if (file.size > MAX_STORYBOARD_BYTES) throw new Error('Choose a Film Studio export below 2 MiB.');
      const bytes = await file.arrayBuffer();
      const boards = parseApprovedStoryboards(new TextDecoder('utf-8', { fatal: true }).decode(bytes));
      const hash = await crypto.subtle.digest('SHA-256', bytes);
      if (id !== request.current) return;
      const digest = Array.from(new Uint8Array(hash), value => value.toString(16).padStart(2, '0')).join('');
      setPacket({ digest, boards });
      chooseBoard(boards[0]);
      setStatus('Approved storyboard record loaded. Its recorded sign-off is not independently verified here.');
    } catch (error) {
      if (id === request.current) setStatus(message(error));
    }
  }

  function chooseCut(file: File) {
    setSeconds(0);
    setPosition(0);
    setVideoUrl('');
    if (!file.size || file.size > MAX_LOCAL_CUT_BYTES || !/\.(?:mp4|webm)$/i.test(file.name)
      || (file.type && !['video/mp4', 'video/webm'].includes(file.type))) {
      setCut(null);
      setStatus('Choose a nonempty local MP4 or WebM cut no larger than 250 MiB.');
      return;
    }
    setCut(file);
    setStatus('Reading local cut metadata. Nothing is uploaded.');
  }

  function seek(target: number) {
    const player = video.current;
    if (player && seconds > 0 && target <= seconds) player.currentTime = target;
  }

  function addNote(event: FormEvent) {
    event.preventDefault();
    if (!board || !shot || !readyCut || !video.current) return;
    try {
      setNotes(addReleaseNote(board, readyCut, notes, { shotId, decision, detail, time: video.current.currentTime }));
      setDetail('');
      setStatus('Review note collected locally. Nothing was published.');
    } catch (error) { setStatus(message(error)); }
  }

  function downloadNotes() {
    if (!board || !readyCut || !packet || !notes.length) return;
    const data = exportPremiereNotes(board, readyCut, packet.digest, notes);
    const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = 'tgg-premiere-review-notes.json';
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
    setStatus('Review notes downloaded. Nothing was published.');
  }

  return <section className="hub-panel tgg-premiere" aria-labelledby="tgg-premiere-heading">
    <h2 id="tgg-premiere-heading">Premiere Review Room</h2>
    <p>Watch a local cut beside an approved Film Studio storyboard. Compare beats, planned timecodes and actual runtime; collect release notes without publishing.</p>
    <fieldset disabled={notes.length > 0}>
      <legend>Review inputs</legend>
      <label>Local MP4 or WebM cut <input type="file" accept="video/mp4,video/webm,.mp4,.webm" onChange={event => {
        const file = event.currentTarget.files?.[0];
        event.currentTarget.value = '';
        if (file) chooseCut(file);
      }} /></label>
      <label>Approved Film Studio storyboard export <input type="file" accept=".json,application/json" onChange={event => {
        const file = event.currentTarget.files?.[0];
        event.currentTarget.value = '';
        if (file) void importStoryboard(file);
      }} /></label>
      {packet && <label>Storyboard <select value={boardId} onChange={event => {
        const choice = packet.boards.find(item => item.id === event.currentTarget.value);
        if (choice) chooseBoard(choice);
      }}>{packet.boards.map(item => <option key={item.id} value={item.id}>{item.title}</option>)}</select></label>}
    </fieldset>
    <p role="status">{status || 'Local files only. Export an approved sequence from Film Studio first.'}</p>
    <div className="tgg-premiere-columns">
      <div>
        {cut && <p><strong>Cut:</strong> {cut.name}</p>}
        {videoUrl && <video key={videoUrl} ref={video} src={videoUrl} controls playsInline preload="metadata"
          onLoadedMetadata={event => {
            const duration = event.currentTarget.duration;
            const valid = Number.isFinite(duration) && duration > 0;
            setSeconds(valid ? duration : 0);
            if (!valid) setStatus('Cut has no measurable duration. Export a seekable MP4 or WebM.');
          }}
          onTimeUpdate={event => setPosition(event.currentTarget.currentTime)}
          onError={() => { setSeconds(0); setStatus('This browser cannot play the selected cut. Try a supported MP4 or WebM.'); }} />}
        {board && readyCut && <p data-testid="premiere-runtime">Storyboard {clocks(board.duration)} · Cut {clocks(readyCut.seconds)}
          {' · '}Difference {(readyCut.seconds - board.duration).toFixed(2)} s</p>}
        {readyCut && <p>Playhead {clocks(position)}</p>}
      </div>
      {board && <div aria-label="Storyboard comparison">
        <h3>{board.title}</h3>
        <p>Recorded sign-off: {board.approvedBy} · {board.approvedAt.slice(0, 10)}</p>
        <label>Compare shot <select value={shotId} onChange={event => setShotId(event.currentTarget.value)}>
          {board.shots.map((item, index) => <option key={item.id} value={item.id}>
            {index + 1}. {item.beat} · {clocks(item.start)}–{clocks(item.end)}
          </option>)}
        </select></label>
        {shot && <><p><strong>{shot.beat}</strong> · {[shot.framing, shot.camera, shot.lens].filter(Boolean).join(' · ')}</p>
          <p>{shot.visual}</p>
          <button className="control-secondary" type="button" disabled={!readyCut || shot.start > readyCut.seconds}
            onClick={() => seek(shot.start)}>Seek to planned shot start</button></>}
        <p>Shot times are cumulative storyboard durations, not detected edit cuts.</p>
      </div>}
    </div>
    <form className="tgg-premiere-note" onSubmit={addNote}>
      <label>Decision <select value={decision} onChange={event => setDecision(event.currentTarget.value as NoteDecision)}>
        {NOTE_DECISIONS.map(item => <option key={item}>{item}</option>)}
      </select></label>
      <label>Note for selected shot at the playhead <textarea required maxLength={800} value={detail}
        onChange={event => setDetail(event.currentTarget.value)} /></label>
      <button className="control-secondary" type="submit" disabled={!board || !shot || !readyCut || !detail.trim()}>Collect release note</button>
    </form>
    {notes.length > 0 && <><h3>Release notes ({notes.length})</h3><ul>
      {notes.map((note, index) => <li key={index}>{clocks(note.time)} · {board?.shots.find(item => item.id === note.shotId)?.beat}
        {' · '}<strong>{note.decision}</strong> · {note.detail}</li>)}
    </ul>
      <button className="control-primary" type="button" onClick={downloadNotes}>Download review notes</button>{' '}
      <button className="control-secondary" type="button" onClick={() => {
        if (window.confirm('Discard these notes from this review? A downloaded copy will not be changed.')) {
          setNotes([]); setStatus('Working notes cleared. You can select another cut or storyboard.');
        }
      }}>Clear working notes</button>
      <p>Inputs remain locked while these notes are attached. Download the review before switching inputs or leaving the room.</p>
    </>}
  </section>;
}
