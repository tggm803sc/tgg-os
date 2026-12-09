// Single-process proposal worker. Interrupted proposals are retried on restart.
export function proposalRunner(store, planner, options) {
  const {concurrency = 2, claims = null, workerId = 'runner'} = options ?? {};
  if (!Number.isInteger(concurrency) || concurrency < 1 || concurrency > 4) throw new Error('Invalid concurrency');
  if (claims !== null && (typeof claims.claim !== 'function' || typeof claims.reclaimExpired !== 'function')) throw new Error('Invalid claims');
  const active = new Set();
  function change(id, patch) {
    const jobs = store.read();
    store.write(jobs.map((j) => (j.jobId === id ? {...j, ...patch} : j)));
  }
  function recover() {
    if (active.size) throw new Error('Worker active');
    if (claims) claims.reclaimExpired();
    store.write(store.read().map((j) => (j.status === 'planning' ? {...j, status: 'queued'} : j)));
  }
  async function tick() {
    const jobs = store.read()
      .filter((j) => j.status === 'queued' && !active.has(j.jobId))
      .slice(0, Math.max(0, concurrency - active.size));
    await Promise.all(jobs.map(async (j) => {
      if (claims && !claims.claim(j.jobId, workerId)) return;
      active.add(j.jobId);
      try {
        change(j.jobId, {status: 'planning'});
        const proposal = await planner(j);
        if (!proposal || proposal.execution !== false || !['proposal', 'change-proposal'].includes(proposal.kind)) throw Error('Invalid review result');
        change(j.jobId, {status: 'proposal-ready', proposal, claimedBy: undefined, claimExpiresAt: undefined});
      } catch {
        change(j.jobId, {status: 'planning-failed', error: 'Planner unavailable or failed'});
      } finally {
        active.delete(j.jobId);
      }
    }));
  }
  return {recover, tick};
}
