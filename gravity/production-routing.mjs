/** Role routing for Gravity's existing proposal-only queue. No worker spawning. */
import {createHash} from 'node:crypto';
import {applyReceipt, createDraft} from './task.mjs';

export const PRODUCTION_ROLES = Object.freeze({
  director: Object.freeze({input:'Immutable production brief and canon constraints', output:'Scene beats, blocking and coverage proposal'}),
  supervisor: Object.freeze({input:'Brief, department constraints and evidence', output:'Dependency and acceptance review with blockers'}),
  writer: Object.freeze({input:'Script brief, canon and continuity notes', output:'Scoped script and dialogue proposal'}),
  art: Object.freeze({input:'Approved visual references and asset constraints', output:'Asset and staging proposal with citations'}),
  audio: Object.freeze({input:'Scene beats and the audio brief', output:'Cue and mix proposal with checks'}),
  build: Object.freeze({input:'Reviewed implementation scope and immutable source', output:'Bounded change proposal for separate Builder review'}),
  qa: Object.freeze({input:'Pinned brief, expected behavior and acceptance checks', output:'Reproducible evidence checklist and unresolved defects'}),
});

const TOKEN = /^[a-z0-9][a-z0-9-]{0,62}$/;
const REPOSITORY = /^[\w.-]+\/[\w.-]+$/;
const REVISION = /^[a-f0-9]{40}$/;
const BRANCH = /^[a-zA-Z0-9_-]+(?:\/[a-zA-Z0-9_-]+)+$/;
const SAFE_PATH = /^[a-zA-Z0-9_][a-zA-Z0-9_./-]{0,199}$/;
const HIDDEN_OR_PRIVILEGED = /(?:^|\/)(?:\.|node_modules(?:\/|$)|secrets?(?:\.|\/|$)|credentials?(?:\.|\/|$))/i;

function requiredText(value, field, max) {
  if (typeof value !== 'string' || !value.trim() || value.length > max) throw Error('Invalid '+field);
  return value.trim();
}

function paths(values) {
  if (!Array.isArray(values) || !values.length || values.length > 24 ||
      values.some(x=>typeof x!=='string' || !SAFE_PATH.test(x) || HIDDEN_OR_PRIVILEGED.test(x) || x.includes('//') || x.endsWith('/'))) {
    throw Error('Use a short, explicit scope of non-privileged repository paths');
  }
  return [...new Set(values)].sort();
}

const digest = obj => createHash('sha256').update(JSON.stringify(obj)).digest('hex');

/**
 * Model text can suggest task objective/checks; it is never dispatch authority.
 * Build/QA/etc describe work departments, not tools, people, or privileges.
 */
export function suggestProductionAssignment({brief, task} = {}) {
  if (!brief || !task || !TOKEN.test(brief.id ?? '') || !TOKEN.test(task.key ?? '') ||
      !REPOSITORY.test(brief.repository ?? '') || !REVISION.test(brief.commit ?? '') ||
      !BRANCH.test(brief.branch ?? '') || /(?:^|\/)(?:main|master|head)(?:\/|$)/i.test(brief.branch) ||
      !Object.hasOwn(PRODUCTION_ROLES, task.role)) throw Error('Invalid production route');
  const allowed = paths(brief.paths), scope = paths(task.paths);
  if (scope.some(path=>!allowed.includes(path))) throw Error('Assignment is outside the approved brief scope');
  if (!Array.isArray(task.checks) || !task.checks.length || task.checks.length > 12) throw Error('Missing acceptance checks');
  const checks = [...new Set(task.checks.map(value=>requiredText(value,'acceptance check',400)))].sort();
  const fields = {
    briefId:brief.id, repository:brief.repository, commit:brief.commit, branch:brief.branch,
    key:task.key, role:task.role, scope, objective:requiredText(task.objective,'objective',2000), checks,
  };
  return {
    ...fields,
    id:'production-'+digest(fields),
    status:'suggested',
    input:PRODUCTION_ROLES[fields.role].input,
    output:PRODUCTION_ROLES[fields.role].output,
  };
}

function proposalPrompt(suggestion) {
  const {id,briefId,role,commit,branch,scope,objective,checks,input,output} = suggestion;
  return [
    'TGG Production assignment '+id+'; Gravity proposal only. No execution, dispatch to another worker, repository writes, tool calls, deployment or spend.',
    'Brief '+briefId+' on commit '+commit+'; review branch '+branch+'.',
    'Role: '+role+'. Input: '+input+'. Output: '+output+'.',
    'Scope: '+scope.join(', ')+'.',
    'Objective: '+objective,
    'Acceptance checks: '+checks.map((x,i)=>(i+1)+'. '+x).join(' '),
    'Return suggestions, required evidence and unresolved blockers. Never claim the work ran.',
  ].join('\n');
}

/**
 * Wire up only from an authenticated operator context. `reviewFor` reads an
 * already-recorded operator review, not a proposal/model response; its origin
 * must be the authenticated scope of the caller. This adapter deliberately
 * never writes reviews or grants a Builder write authorization.
 */
export function productionRouter({queue, reviewFor, operatorOrigin, enabled=false} = {}) {
  return {
    suggest: suggestProductionAssignment,
    enqueue(input) {
      const next = suggestProductionAssignment(input);
      const block = reason => ({assignment:next, status:'blocked', reason, executions:0});
      if (!enabled || !queue?.submit || !queue?.status ||
          typeof reviewFor !== 'function' || typeof operatorOrigin !== 'string' || !operatorOrigin.trim()) {
        return block('No authorized proposal queue configured');
      }
      const review = reviewFor({jobId:next.id, repository:next.repository, origin:operatorOrigin});
      if (review?.decision !== 'approved' || review.jobId !== next.id ||
          review.repository !== next.repository || review.origin !== operatorOrigin ||
          !Number.isFinite(review.reviewedAt)) return block('An operator must approve this exact assignment');
      const draft = createDraft({id:next.id,repository:next.repository,prompt:proposalPrompt(next)});
      let job, confirmed, submitted;
      try {
        job = queue.submit({clientTaskId:draft.id,repository:draft.repository,prompt:draft.prompt});
        confirmed = queue.status(job?.jobId);
        if (!confirmed || confirmed.jobId !== job.jobId ||
            confirmed.clientTaskId !== draft.id || confirmed.repository !== draft.repository ||
            confirmed.prompt !== draft.prompt || !['queued','claimed','planning','planning-failed','proposal-ready'].includes(confirmed.status)) {
          return block('No matching proposal queue receipt; check the queue before retry');
        }
        submitted = applyReceipt(draft, confirmed);
      } catch {
        return block('Queue refused or did not confirm this scoped assignment');
      }
      return {
        assignment:next,
        status:'submitted',
        receipt:{assignmentId:next.id,jobId:submitted.jobId,repository:next.repository,queueStatus:confirmed.status,proposalOnly:true},
        executions:0,
      };
    },
  };
}
