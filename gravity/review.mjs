// A review is a human decision on a proposal. It never executes code.
const STORE_KEY = 'tgg.gravity.reviews.v1';
const LIMIT = 500;
const JOB_ID = /^[A-Za-z0-9_-]{1,128}$/;
const REPOSITORY = /^[\w.-]+\/[\w.-]+$/;

export function createReview(input) {
  const source = input ?? {};
  const {jobId, repository, decision, origin = '', note = '', now = Date.now()} = source;
  if (typeof jobId !== 'string' || !JOB_ID.test(jobId)) throw new Error('Job ID required');
  if (typeof repository !== 'string' || !REPOSITORY.test(repository)) throw new Error('Invalid repository');
  if (decision !== 'approved' && decision !== 'rejected') throw new Error('Decision must be approved or rejected');
  if (typeof note !== 'string' || note.length > 2000) throw new Error('Review note too long');
  if (typeof origin !== 'string' || origin.length > 200) throw new Error('Invalid worker origin');
  if (!Number.isFinite(now)) throw new Error('Invalid review time');
  return {version: 1, jobId, repository, decision, origin, note: note.trim(), reviewedAt: now};
}

export function latestReview(reviews, {origin, jobId}) {
  if (!Array.isArray(reviews)) throw new Error('Invalid review list');
  return reviews.find((r) => r.jobId === jobId && r.origin === origin) ?? null;
}

// One decision per job and origin. The newest decision wins.
export function recordReview(reviews, input) {
  if (!Array.isArray(reviews)) throw new Error('Invalid review list');
  const review = createReview(input);
  const kept = reviews.filter((r) => !(r.jobId === review.jobId && r.origin === review.origin));
  return [review, ...kept].slice(0, LIMIT);
}

export function loadReviews(storage) {
  const raw = storage.getItem(STORE_KEY);
  if (raw === null || raw === '') return [];
  const parsed = JSON.parse(raw);
  if (!Array.isArray(parsed)) throw new Error('Invalid review store');
  return parsed.map((r) => createReview({...r, now: r.reviewedAt}));
}

export function saveReviews(storage, reviews) {
  if (!Array.isArray(reviews)) throw new Error('Invalid review list');
  const clean = reviews.map((r) => createReview({...r, now: r.reviewedAt}));
  storage.setItem(STORE_KEY, JSON.stringify(clean));
}
