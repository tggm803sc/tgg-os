// Offline review of the existing Film Production Suite JSON export.
const FILM_PRODUCT = 'TGG Film Production Suite';
const REQUIRED_GATES = ['brief', 'continuity', 'visual', 'production', 'budget', 'rights', 'technical', 'approval'] as const;
export const MAX_STORYBOARD_BYTES = 2 * 1024 * 1024;
export const MAX_LOCAL_CUT_BYTES = 250 * 1024 * 1024;
export const MAX_RELEASE_NOTES = 120;
export const NOTE_DECISIONS = ['Pass', 'Needs edit', 'Hold'] as const;
export type NoteDecision = typeof NOTE_DECISIONS[number];
type RecordInput = Record<string, unknown>;

export type ReviewShot = {
  id: string; beat: string; framing: string; camera: string; lens: string; visual: string;
  start: number; end: number;
};
export type ApprovedStoryboard = {
  id: string; title: string; sequence: string; approvedBy: string; approvedAt: string; shots: ReviewShot[];
  duration: number;
};
export type ReleaseNote = { shotId: string; time: number; decision: NoteDecision; detail: string };
export type LocalCut = { filename: string; bytes: number; modified: number; seconds: number };

function record(input: unknown): RecordInput | null {
  return input !== null && typeof input === 'object' && !Array.isArray(input) ? input as RecordInput : null;
}
function field(input: unknown, max: number): string {
  return typeof input === 'string' ? input.trim().slice(0, max) : '';
}
function timeRound(value: number) { return Math.round(value * 1000) / 1000; }

export function parseApprovedStoryboards(text: string): ApprovedStoryboard[] {
  if (!text || text.length > MAX_STORYBOARD_BYTES) throw new Error('Choose a Film Studio export below 2 MiB.');
  let parsed: RecordInput | null = null;
  try { parsed = record(JSON.parse(text)); } catch { /* the format message below covers malformed JSON */ }
  if (parsed?.product !== FILM_PRODUCT || !Array.isArray(parsed.concepts) || parsed.concepts.length > 100) {
    throw new Error('Choose the JSON package exported by TGG Film Production Suite.');
  }
  const boards: ApprovedStoryboard[] = [];
  const boardIds = new Set<string>();
  for (const entry of parsed.concepts) {
    const c = record(entry);
    if (c?.status !== 'Approved') continue;
    const id = field(c.id, 120), title = field(c.title, 120), approvedBy = field(c.approvedBy, 120);
    const approvedAt = field(c.approvedAt, 60), gates = record(c.gates);
    if (!id || !title || !approvedBy || !Number.isFinite(Date.parse(approvedAt)) || boardIds.has(id)
      || !REQUIRED_GATES.every(gate => gates?.[gate] === true)
      || !Array.isArray(c.deliverables) || !c.deliverables.some(item => field(item, 240))
      || !Array.isArray(c.shots) || c.shots.length < 1 || c.shots.length > 120) continue;
    const shots: ReviewShot[] = [];
    const shotIds = new Set<string>();
    let time = 0;
    for (const entryShot of c.shots) {
      const s = record(entryShot);
      const shotId = field(s?.id, 120), seconds = s?.durationSeconds;
      const beat = field(s?.beat, 180), visual = field(s?.visualDescription, 1600);
      if (!shotId || shotIds.has(shotId) || !beat || !visual
        || typeof seconds !== 'number' || !Number.isFinite(seconds) || seconds < 1 || seconds > 120) break;
      const end = timeRound(time + seconds);
      shots.push({ id: shotId, beat, visual, framing: field(s?.shotSize, 48), camera: field(s?.cameraMove, 48), lens: field(s?.lens, 40), start: time, end });
      time = end;
      shotIds.add(shotId);
    }
    if (shots.length !== c.shots.length) continue;
    boards.push({ id, title, sequence: field(c.sequence, 120), approvedBy, approvedAt, shots, duration: time });
    boardIds.add(id);
  }
  if (!boards.length) throw new Error('No approved storyboard has complete gates, a deliverable reference and valid shots.');
  return boards;
}

export function addReleaseNote(board: ApprovedStoryboard, cut: LocalCut, notes: ReleaseNote[], input: ReleaseNote): ReleaseNote[] {
  if (notes.length >= MAX_RELEASE_NOTES) throw new Error('Export the review before starting another set of notes.');
  const detail = field(input.detail, 800);
  if (!board.shots.some(shot => shot.id === input.shotId) || !NOTE_DECISIONS.includes(input.decision)
    || !Number.isFinite(input.time) || !Number.isFinite(cut.seconds) || cut.seconds <= 0
    || input.time < 0 || input.time > cut.seconds || !detail) throw new Error('Choose a storyboard shot, playhead time and review note.');
  return [...notes, { shotId: input.shotId, time: timeRound(input.time), decision: input.decision, detail }];
}

export function exportPremiereNotes(board: ApprovedStoryboard, cut: LocalCut, digest: string, notes: ReleaseNote[], createdAt = new Date().toISOString()) {
  return {
    format: 'tgg.premiere-review-notes.v1', state: 'review-only', createdAt,
    storyboard: { id: board.id, title: board.title, sequence: board.sequence, approvedBy: board.approvedBy,
      approvedAt: board.approvedAt, sourceSha256: digest, plannedSeconds: board.duration,
      approvalSource: 'Imported Film Studio record; reviewer identity not independently verified' },
    cut: { filename: cut.filename, bytes: cut.bytes, modified: cut.modified, actualSeconds: timeRound(cut.seconds) },
    durationDifferenceSeconds: timeRound(cut.seconds - board.duration),
    notes: notes.map(note => ({ ...note, beat: board.shots.find(shot => shot.id === note.shotId)?.beat ?? '' })),
  };
}
