// A durable claim stops two workers from planning the same job.
const WORKER = /^[A-Za-z0-9_-]{1,64}$/;
const FREE = 'queued';
const HELD = 'claimed';

function clearClaim(job) {
  return {...job, status: FREE, claimedBy: undefined, claimExpiresAt: undefined};
}

function isFresh(job, time) {
  return job.status === HELD && Number(job.claimExpiresAt) > time;
}

export function createClaims(store, options) {
  const {leaseMs = 60000, now = () => Date.now()} = options ?? {};
  if (!Number.isInteger(leaseMs) || leaseMs < 1000 || leaseMs > 3600000) throw new Error('Invalid lease');
  if (typeof now !== 'function') throw new Error('Invalid clock');
  if (!store || typeof store.read !== 'function' || typeof store.write !== 'function') throw new Error('Invalid store');

  function worker(workerId) {
    if (typeof workerId !== 'string' || !WORKER.test(workerId)) throw new Error('Invalid worker ID');
    return workerId;
  }

  return {
    // Returns the claimed job, or null when another worker holds a live claim.
    claim(jobId, workerId) {
      if (typeof jobId !== 'string' || !jobId.trim()) throw new Error('Job ID required');
      worker(workerId);
      const jobs = store.read();
      const time = now();
      const job = jobs.find((item) => item.jobId === jobId);
      if (!job) return null;
      if (job.status !== FREE && job.status !== HELD) return null;
      if (isFresh(job, time) && job.claimedBy !== workerId) return null;
      const claimed = {...job, status: HELD, claimedBy: workerId, claimExpiresAt: time + leaseMs};
      store.write(jobs.map((item) => (item.jobId === jobId ? claimed : item)));
      return claimed;
    },
    // Only the holder may release. A released job returns to the queue.
    release(jobId, workerId) {
      worker(workerId);
      const jobs = store.read();
      const job = jobs.find((item) => item.jobId === jobId);
      if (!job || job.status !== HELD || job.claimedBy !== workerId) return false;
      store.write(jobs.map((item) => (item.jobId === jobId ? clearClaim(item) : item)));
      return true;
    },
    // Expired claims go back to the queue so a restart cannot strand a job.
    reclaimExpired() {
      const jobs = store.read();
      const time = now();
      const stale = jobs.filter((item) => item.status === HELD && !isFresh(item, time));
      if (!stale.length) return 0;
      const staleIds = new Set(stale.map((item) => item.jobId));
      store.write(jobs.map((item) => (staleIds.has(item.jobId) ? clearClaim(item) : item)));
      return stale.length;
    },
  };
}
