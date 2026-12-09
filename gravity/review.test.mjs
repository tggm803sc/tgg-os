import test from 'node:test';
import assert from 'node:assert/strict';
import {createReview, latestReview, loadReviews, recordReview, saveReviews} from './review.mjs';

function memoryStorage(initial = {}) {
  const map = new Map(Object.entries(initial));
  return {
    getItem: (key) => (map.has(key) ? map.get(key) : null),
    setItem: (key, value) => map.set(key, String(value)),
  };
}

const base = {jobId: 'job-1', repository: 'tggm803sc/tgg-os', origin: 'https://worker.example.com', decision: 'approved'};

test('a review needs a job, a repository and a real decision', () => {
  assert.throws(() => createReview({...base, jobId: ''}), /Job ID/);
  assert.throws(() => createReview({...base, jobId: 'bad id'}), /Job ID/);
  assert.throws(() => createReview({...base, repository: 'no-slash'}), /repository/);
  assert.throws(() => createReview({...base, decision: 'shipped'}), /Decision/);
  assert.throws(() => createReview({...base, note: 'x'.repeat(2001)}), /note/);
  assert.throws(() => createReview({...base, now: Number.NaN}), /time/);
});

test('a review keeps only a trimmed note and no execution claim', () => {
  const review = createReview({...base, note: '  Looks correct  ', now: 7});
  assert.equal(review.note, 'Looks correct');
  assert.equal(review.version, 1);
  assert.equal(review.reviewedAt, 7);
  assert.equal('execution' in review, false);
});

test('a newer decision replaces the older one for the same job', () => {
  const first = recordReview([], {...base, note: 'first', now: 1});
  assert.equal(first.length, 1);
  const second = recordReview(first, {...base, decision: 'rejected', note: 'second', now: 2});
  assert.equal(second.length, 1);
  assert.equal(second[0].decision, 'rejected');
  assert.equal(latestReview(second, {origin: base.origin, jobId: base.jobId}).note, 'second');
  const other = recordReview(second, {...base, origin: 'https://other.example.com', now: 3});
  assert.equal(other.length, 2);
  assert.equal(latestReview(other, {origin: base.origin, jobId: base.jobId}).note, 'second');
});

test('reviews round-trip through storage and refuse damaged records', () => {
  const storage = memoryStorage();
  assert.deepEqual(loadReviews(storage), []);
  const saved = recordReview([], {...base, note: 'keep', now: 4});
  saveReviews(storage, saved);
  assert.equal(loadReviews(storage).length, 1);
  assert.equal(loadReviews(storage)[0].note, 'keep');
  const broken = memoryStorage({'tgg.gravity.reviews.v1': '{"jobId":"job-1"}'});
  assert.throws(() => loadReviews(broken), /Invalid review store/);
  const notArray = memoryStorage({'tgg.gravity.reviews.v1': '"nope"'});
  assert.throws(() => loadReviews(notArray), /Invalid review store/);
});

test('the review list stays bounded', () => {
  let reviews = [];
  for (let i = 0; i < 520; i += 1) {
    reviews = recordReview(reviews, {...base, jobId: 'job-' + i, now: i});
  }
  assert.equal(reviews.length, 500);
  assert.equal(reviews[0].jobId, 'job-519');
});
