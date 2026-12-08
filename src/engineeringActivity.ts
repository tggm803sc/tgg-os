const GITHUB_API = 'https://api.github.com/repos/';

export const ENGINEERING_REPOSITORIES = ['tggm803sc/tggm', 'tggm803sc/tgg-os'] as const;
type Repository = typeof ENGINEERING_REPOSITORIES[number];
type Result<T> = { value: T } | { error: string };

export interface WorkflowRun {
  id: number;
  name: string;
  status: string;
  conclusion: string | null;
}

interface BranchActivity {
  branch: string;
  sha: string;
  runs: Result<WorkflowRun[]>;
}

interface PullRequest {
  number: number;
  title: string;
  draft: boolean;
}

export interface EngineeringActivity {
  repository: Repository;
  branch: Result<BranchActivity>;
  pulls: Result<PullRequest[]>;
}

async function readGitHub<T>(path: string, signal: AbortSignal): Promise<T> {
  const response = await fetch(GITHUB_API + path, {
    cache: 'no-store',
    credentials: 'omit',
    signal,
  });
  if (response.status === 429 || (response.status === 403 && response.headers.get('x-ratelimit-remaining') === '0')) {
    throw new Error('GitHub API rate limit reached. Try again later.');
  }
  if (!response.ok) throw new Error(`GitHub returned HTTP ${response.status}.`);
  return response.json() as Promise<T>;
}

async function capture<T>(read: Promise<T>, signal: AbortSignal): Promise<Result<T>> {
  try {
    return { value: await read };
  } catch (error) {
    if (signal.aborted) return { error: 'GitHub request timed out.' };
    return { error: error instanceof TypeError ? 'Could not reach GitHub.' : error instanceof Error ? error.message : 'GitHub data unavailable.' };
  }
}

async function loadBranch(repository: Repository, signal: AbortSignal): Promise<BranchActivity> {
  const { default_branch: branch } = await readGitHub<{ default_branch: string }>(repository, signal);
  const { commit: { sha } } = await readGitHub<{ commit: { sha: string } }>(`${repository}/branches/${encodeURIComponent(branch)}`, signal);
  const filter = new URLSearchParams({ event: 'push', branch, head_sha: sha, per_page: '5' });
  const runs = await capture(
    readGitHub<{ workflow_runs: Array<WorkflowRun & { event: string; head_branch: string; head_sha: string }> }>(
      `${repository}/actions/runs?${filter}`, signal,
    ).then(({ workflow_runs }) => workflow_runs.filter((run) => run.event === 'push' && run.head_branch === branch && run.head_sha === sha)),
    signal,
  );
  return { branch, sha, runs };
}

export async function loadEngineeringActivity(signal: AbortSignal): Promise<EngineeringActivity[]> {
  return Promise.all(ENGINEERING_REPOSITORIES.map(async (repository) => {
    const [branch, pulls] = await Promise.all([
      capture(loadBranch(repository, signal), signal),
      capture(readGitHub<PullRequest[]>(`${repository}/pulls?state=open&sort=updated&direction=desc&per_page=5`, signal), signal),
    ]);
    return { repository, branch, pulls };
  }));
}
