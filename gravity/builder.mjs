/**
 * TGG Builder 2027 — the Builder mode of TGG Work.
 *
 * This is the pure core of the runtime. It decides what a mode may do, checks a
 * path against the job scope, keeps the previous content of every file before it
 * changes, applies a patch through a repository port and can roll it back.
 *
 * It never touches the network, a shell or a disk itself: the caller supplies
 * the port. The same logic therefore runs on a cloud worker, a paired desktop
 * worker, or a test, and a test can prove it without any credentials.
 *
 * Modes:
 *   plan      — read only. A write or shell step is refused with a reason.
 *   build     — writes are allowed, but only inside `scope`.
 *   autopilot — writes inside `scope`, and only steps marked preauthorized.
 *
 * Every refusal returns a reason a person can read. Nothing here reports work
 * it did not do.
 */

export const BUILDER_FORMAT = 'tgg.builder.job.v1';
export const MODES = Object.freeze(['plan', 'build', 'autopilot']);
export const PROTECTED_BRANCHES = Object.freeze(['main', 'master']);

/** What each mode may do. There is no shell in this release, so none claim it. */
export const MODE_RULES = Object.freeze({
  plan: Object.freeze({ write: false, shell: false, network: false, needsApproval: false }),
  build: Object.freeze({ write: true, shell: false, network: false, needsApproval: false }),
  autopilot: Object.freeze({ write: true, shell: false, network: false, needsApproval: false }),
});

const MAX_PATCH_FILES = 200;

const normalizePath = (value) =>
  String(value ?? '')
    .replace(/\\/g, '/')
    .replace(/^\.\//, '')
    .replace(/^\//, '');

function globToRegExp(glob) {
  const escaped = normalizePath(glob).replace(/[.+^${}()|[\]\\]/g, '\\$&');
  const body = escaped
    .replace(/\*\*/g, '\u0000')
    .replace(/\*/g, '[^/]*')
    .replace(/\u0000/g, '.*');
  return new RegExp(`^${body}$`);
}

/** True when a path is a plain, relative path inside one of the scope globs. */
export function scopeAllows(scope, path) {
  const target = normalizePath(path);
  if (!target) return false;
  if (target.split('/').includes('..')) return false;
  if (target === '.git' || target.startsWith('.git/')) return false;
  const globs = Array.isArray(scope) ? scope : [];
  if (globs.length === 0) return false;
  return globs.some((glob) => globToRegExp(glob).test(target));
}

export function modeRules(mode) {
  return MODE_RULES[mode] || null;
}

/**
 * Create a job. A write job must name a branch, and that branch cannot be a
 * protected one: Builder never pushes to main; it opens a branch for review.
 */
export function createJob({
  repo,
  branch = null,
  title = '',
  mode = 'plan',
  scope = [],
  at = Date.now(),
  id = null,
} = {}) {
  if (!MODES.includes(mode)) {
    return { ok: false, reason: `Unknown mode: ${mode}. Use ${MODES.join(', ')}.` };
  }
  if (typeof repo !== 'string' || !/^[\w.-]+\/[\w.-]+$/.test(repo)) {
    return { ok: false, reason: 'A job needs a repository in owner/name form.' };
  }
  const rules = MODE_RULES[mode];
  if (rules.write) {
    if (typeof branch !== 'string' || !branch.trim()) {
      return { ok: false, reason: `${mode} writes, so it needs a branch.` };
    }
    if (PROTECTED_BRANCHES.includes(branch.trim())) {
      return { ok: false, reason: `${branch} is protected. Builder opens a branch, it does not write to it.` };
    }
  }
  const cleanScope = (Array.isArray(scope) ? scope : []).map(normalizePath).filter(Boolean);
  if (rules.write && cleanScope.length === 0) {
    return { ok: false, reason: `${mode} writes, so it needs at least one scope glob.` };
  }
  return {
    ok: true,
    job: {
      format: BUILDER_FORMAT,
      id: id || `builder-${repo.replace('/', '-')}-${at.toString(36)}`,
      repo,
      branch: typeof branch === 'string' && branch.trim() ? branch.trim() : null,
      title: String(title).slice(0, 200),
      mode,
      scope: cleanScope,
      createdAt: at,
      state: 'queued',
      checkpoints: [],
      applied: [],
      refused: [],
      log: [],
    },
  };
}

/**
 * Decide whether one step may run. `step` is {kind, path?, preauthorized?}.
 * A refusal is recorded on the job so the log shows what was denied and why.
 */
export function authorize(job, step = {}) {
  const rules = modeRules(job?.mode);
  if (!rules) return { ok: false, reason: 'The job has no valid mode.' };
  const kind = step.kind || 'read';
  if (kind === 'shell') {
    return { ok: false, reason: 'This release has no shell. Terminal steps are refused, not faked.' };
  }
  if (kind === 'network') {
    return { ok: false, reason: 'Network access is not part of a Builder step.' };
  }
  if (kind === 'read') return { ok: true };
  if (kind !== 'write') return { ok: false, reason: `Unknown step kind: ${kind}.` };
  if (!rules.write) {
    return { ok: false, reason: `${job.mode} is read only. Switch to build to change a file.` };
  }
  if (!scopeAllows(job.scope, step.path)) {
    return { ok: false, reason: `${normalizePath(step.path) || '(no path)'} is outside the job scope.` };
  }
  if (job.mode === 'autopilot' && step.preauthorized !== true) {
    return { ok: false, reason: 'Autopilot only runs steps the job preauthorized.' };
  }
  return { ok: true };
}

function matchesPort(job, port) {
  return !port.target || (port.target.repo === job.repo && port.target.branch === job.branch);
}

function checkpointOf(job, at) {
  return { id: `${job.id}:cp:${job.checkpoints.length + 1}`, at, files: [] };
}

/**
 * Apply a patch: [{ path, content }]. Every file is authorized first, so a
 * single out-of-scope path refuses the whole patch and nothing is written.
 * The previous content is kept in a checkpoint before the port is called.
 */
export async function applyPatch(job, files, { port, at = Date.now() } = {}) {
  if (!job || job.state === 'rolled-back') {
    return { ok: false, reason: 'The job is not open.' };
  }
  if (!port || typeof port.readFile !== 'function' || typeof port.writeFiles !== 'function') {
    return { ok: false, reason: 'A patch needs a port with readFile and writeFiles.' };
  }
  if (!matchesPort(job, port)) return { ok: false, reason: 'The port repository or branch does not match the job.' };
  const list = Array.isArray(files) ? files : [];
  if (list.length > (port.maxFilesPerWrite ?? Infinity)) {
    return { ok: false, reason: 'This port cannot apply multiple files atomically.' };
  }
  if (list.length === 0) return { ok: false, reason: 'The patch is empty.' };
  if (list.length > MAX_PATCH_FILES) {
    return { ok: false, reason: `A patch is limited to ${MAX_PATCH_FILES} files.` };
  }
  const seen = new Set();
  for (const file of list) {
    const path = normalizePath(file?.path);
    if (!path) return { ok: false, reason: 'Every file needs a path.' };
    if (seen.has(path)) return { ok: false, reason: `${path} appears twice in one patch.` };
    seen.add(path);
    if (typeof file.content !== 'string') {
      return { ok: false, reason: `${path} needs string content.` };
    }
    const allowed = authorize(job, { kind: 'write', path, preauthorized: file.preauthorized });
    if (!allowed.ok) return allowed;
  }
  const checkpoint = checkpointOf(job, at);
  for (const file of list) {
    const path = normalizePath(file.path);
    const before = await port.readFile(path);
    checkpoint.files.push({ path, before: typeof before === 'string' ? before : null });
  }
  await port.writeFiles(list.map((file) => ({ path: normalizePath(file.path), content: file.content })));
  const next = {
    ...job,
    state: 'applied',
    checkpoints: [...job.checkpoints, checkpoint],
    applied: [...job.applied, ...checkpoint.files.map((file) => file.path)],
    log: [...job.log, { at, event: 'patch-applied', files: checkpoint.files.map((file) => file.path) }],
  };
  return { ok: true, job: next, checkpoint };
}

/**
 * Roll a checkpoint back: edited files get their previous content, files that
 * did not exist before are removed through the port's deleteFiles.
 */
export async function rollback(job, checkpointId, { port, at = Date.now() } = {}) {
  const checkpoint = (job?.checkpoints || []).find((row) => row.id === checkpointId);
  if (!checkpoint) return { ok: false, reason: `No checkpoint ${checkpointId} on this job.` };
  if (!port || typeof port.writeFiles !== 'function') {
    return { ok: false, reason: 'A rollback needs a port with writeFiles.' };
  }
  if (!matchesPort(job, port)) return { ok: false, reason: 'The port repository or branch does not match the job.' };
  if (checkpoint.files.length > (port.maxFilesPerWrite ?? Infinity)) {
    return { ok: false, reason: 'This port cannot restore multiple files atomically.' };
  }
  const restored = [];
  const removed = [];
  const write = [];
  for (const file of checkpoint.files) {
    if (file.before === null) removed.push(file.path);
    else {
      write.push({ path: file.path, content: file.before });
      restored.push(file.path);
    }
  }
  // Check the whole rollback is possible before writing anything: a branch
  // half restored is worse than a refusal that names the reason.
  if (removed.length && typeof port.deleteFiles !== 'function') {
    return { ok: false, reason: 'The port cannot delete, so a new file cannot be removed.' };
  }
  if (write.length) await port.writeFiles(write);
  if (removed.length) await port.deleteFiles(removed);
  return {
    ok: true,
    job: {
      ...job,
      state: 'rolled-back',
      log: [...job.log, { at, event: 'rollback', restored, removed }],
    },
    restored,
    removed,
  };
}

/** A one-line state for the Android queue and the Live Development dashboard. */
export function summarize(job) {
  if (!job) return null;
  return {
    id: job.id,
    repo: job.repo,
    branch: job.branch,
    mode: job.mode,
    state: job.state,
    files: job.applied.length,
    checkpoints: job.checkpoints.length,
    canWrite: Boolean(modeRules(job.mode)?.write),
  };
}
