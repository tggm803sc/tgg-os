import test from 'node:test';
import assert from 'node:assert/strict';
import { filmStoryboardFixture } from './premiere-review-fixture.mjs';
import { addReleaseNote, exportPremiereNotes, parseApprovedStoryboards } from '../src/production/premiere-review.ts';

test('Film Studio approval and complete shot metadata are required', () => {
  const fixture = filmStoryboardFixture();
  const [board] = parseApprovedStoryboards(JSON.stringify(fixture));
  assert.deepEqual(board.shots.map(({ start, end }) => [start, end]), [[0, 1], [1, 2.25]]);
  assert.equal(board.duration, 2.25);
  for (const mutate of [
    c => { c.status = 'Brief'; },
    c => { delete c.gates.approval; },
    c => { delete c.approvedBy; },
    c => { c.shots[1].durationSeconds = null; },
    c => { c.shots[1].id = c.shots[0].id; },
  ]) {
    const bad = filmStoryboardFixture();
    mutate(bad.concepts[0]);
    assert.throws(() => parseApprovedStoryboards(JSON.stringify(bad)), /No approved storyboard/);
  }
});

test('release notes retain covered shot, reviewed time and board identity; no remote destination', () => {
  const [board] = parseApprovedStoryboards(JSON.stringify(filmStoryboardFixture()));
  const cut = { filename: 'fixture.webm', bytes: 120, modified: 0, seconds: 2.5 };
  assert.throws(() => addReleaseNote(board, cut, [], { shotId: 'absent', decision: 'Pass', detail: 'n', time: 2 }), /Choose a storyboard/);
  assert.throws(() => addReleaseNote(board, cut, [], { shotId: 'garage', decision: 'Pass', detail: '', time: 8 }), /Choose a storyboard/);
  const notes = addReleaseNote(board, cut, [], { shotId: 'garage', decision: 'Needs edit', detail: 'Clarify reveal', time: 1.02344 });
  const receipt = exportPremiereNotes(board, cut, 'a'.repeat(64), notes);
  assert.equal(receipt.state, 'review-only');
  assert.equal(receipt.durationDifferenceSeconds, .25);
  assert.equal(receipt.notes[0].time, 1.023);
  assert.equal(receipt.notes[0].beat, 'Reveal the garage');
  assert.equal(receipt.storyboard.sourceSha256, 'a'.repeat(64));
  assert.ok(!('upload' in receipt) && !('publish' in receipt) && !('media' in receipt));
});
