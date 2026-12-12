const schema = 'tgg.projects.progress.v1';
const evidenceUrl = /^https:\/\/github\.com\/tggm803sc\/tggm\/actions\/runs\/[1-9]\d*$/;

type MilestoneBase = { id: string; title: string };
export type Milestone = MilestoneBase & (
  { status: 'verified'; evidence: { commit: string; url: string; verified_at: string } }
  | { status: 'pending' | 'blocked'; blocker: string | null }
);
export type ProjectProgress = {
  id: string;
  name: string;
  registry_status: string;
  scope: string | null;
  verified_milestones: number;
  total_milestones: number;
  completion_percent: number | null;
  milestones: Milestone[];
};

function record(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function milestone(value: unknown): value is Milestone {
  if (!record(value) || typeof value.id !== 'string' || typeof value.title !== 'string') return false;
  if (value.status === 'verified') {
    const proof = value.evidence;
    return record(proof) && typeof proof.commit === 'string' && /^[a-f0-9]{40}$/.test(proof.commit)
      && typeof proof.url === 'string' && evidenceUrl.test(proof.url)
      && typeof proof.verified_at === 'string' && Number.isFinite(Date.parse(proof.verified_at));
  }
  return (value.status === 'pending' && value.blocker == null)
    || (value.status === 'blocked' && typeof value.blocker === 'string' && value.blocker.trim().length > 0);
}

function project(value: unknown): value is ProjectProgress {
  if (!record(value) || typeof value.id !== 'string' || typeof value.name !== 'string'
    || typeof value.registry_status !== 'string' || (value.scope !== null && typeof value.scope !== 'string')
    || !Array.isArray(value.milestones) || !value.milestones.every(milestone)) return false;
  const milestones = value.milestones;
  const total = milestones.length;
  const verified = milestones.filter(({ status }) => status === 'verified').length;
  return new Set(milestones.map(({ id }) => id)).size === total
    && value.total_milestones === total && value.verified_milestones === verified
    && value.completion_percent === (total ? Math.round(100 * verified / total) : null);
}

export function readProgress(value: unknown): ProjectProgress[] {
  if (!record(value) || value.ok !== true || value.schema !== schema || !Array.isArray(value.projects)
    || !value.projects.every(project) || new Set(value.projects.map(({ id }) => id)).size !== value.projects.length) {
    throw new Error('Invalid project progress response.');
  }
  return value.projects;
}
