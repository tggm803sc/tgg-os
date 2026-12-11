/**
 * TGG Builder 2027 — the repository port.
 *
 * `builder.mjs` decides what a job may do and keeps checkpoints. It applies a
 * patch through a port so it never touches a network, a shell or a disk itself.
 * This file supplies that port from the contents writer TGG Forge already uses
 * (`world/platform/forge/engine.mjs`: `contents()` and `putFile()`), and takes
 * the job claim from `gravity/claims.mjs`.
 *
 * The Forge engine is host-agnostic: it speaks one small vocabulary, so the
 * same port drives GitHub through the contents API or a Forgejo host. Nothing
 * here is a second platform and nothing here holds a credential: the caller
 * passes the client and the token, and the token never reaches a log line.
 */

import { PROTECTED_BRANCHES } from './builder.mjs';

/** Base64 decode that also tolerates the line breaks the contents API adds. */
function decodeBase64(value) {
  const text = String(value ?? '').replace(/\s+/g, '');
  if (!text) return '';
  if (typeof Buffer === 'function') return Buffer.from(text, 'base64').toString('utf8');
  return atob(text);
}

const isNotFound = (result) => result?.status === 404;

/**
 * Build the port Builder needs from the Forge contents writer.
 *
 * `engine` must provide `contents(token, owner, name, {path, ref})` and
 * `putFile(token, owner, name, {path, content, message, ref})`. `deleteFile` is
 * optional: when the host cannot delete, the port says so and a rollback of a
 * new file fails honestly instead of leaving the file behind.
 */
export function forgeContentsPort({ engine, owner, name, token, ref, message = 'Builder: apply patch', engineDelete = null } = {}) {
  if (!engine || typeof engine.contents !== 'function' || typeof engine.putFile !== 'function') {
    throw new Error('The port needs a Forge engine with contents and putFile');
  }
  if (typeof owner !== 'string' || !owner || typeof name !== 'string' || !name) {
    throw new Error('The port needs an owner and a repository name');
  }
  if (typeof ref !== 'string' || !ref) throw new Error('The port needs a branch to write to');

  if (PROTECTED_BRANCHES.includes(ref.trim().replace(/^refs\/heads\//, ''))) {
    throw new Error('The contents port cannot write to a protected branch');
  }
  const target = Object.freeze({ repo: owner + '/' + name, branch: ref });
  const port = {
    target,
    // putFile commits one file at a time. Do not claim atomic multi-file writes.
    maxFilesPerWrite: 1,
    async readFile(path) {
      const result = await engine.contents(token, owner, name, { path, ref });
      if (isNotFound(result)) return null;
      if (!result || result.status !== 200 || !result.data) {
        throw new Error(`Cannot read ${path}: the host answered ${result?.status}`);
      }
      const data = result.data;
      if (Array.isArray(data)) throw new Error(`${path} is a directory, not a file`);
      if (typeof data.content !== 'string' || (data.encoding && data.encoding !== 'base64')) {
        throw new Error(`Cannot checkpoint ${path}: host did not return inline file content`);
      }
      return decodeBase64(data.content);
    },
    async writeFiles(files) {
      if (files.length !== 1) throw new Error('The contents port writes exactly one file per patch.');
      for (const file of files) {
        const written = await engine.putFile(token, owner, name, {
          path: file.path,
          content: file.content,
          message,
          ref,
        });
        if (!written || written.ok === false || (written.status && written.status >= 300)) {
          throw new Error(`Cannot write ${file.path}: the host answered ${written?.status}`);
        }
      }
    },
  };

  const remove = engineDelete || (typeof engine.deleteFile === 'function' ? (paths) => engine.deleteFile(token, owner, name, { paths, ref }) : null);
  if (remove) port.deleteFiles = async (paths) => {
    if (paths.length !== 1) throw new Error('The contents port deletes exactly one file.');
    const result = await remove(paths);
    if (!result || result.ok === false || (result.status && result.status >= 300)) {
      throw new Error(`Cannot delete ${paths[0]}: the host answered ${result?.status}`);
    }
    return result;
  };
  return Object.freeze(port);
}

/**
 * Claim a Builder job before the first write. A job is claimed by one worker
 * at a time, and an expired claim goes back to the queue, so a restarted
 * worker can pick it up without a second worker writing the same patch.
 */
export function claimBuilderJob(claims, jobId, workerId) {
  if (!claims || typeof claims.claim !== 'function') {
    return { ok: false, reason: 'No claim store: a Builder job will not write without one.' };
  }
  if (typeof jobId !== 'string' || !jobId.trim()) {
    return { ok: false, reason: 'A Builder job needs an id.' };
  }
  const claimed = claims.claim(jobId, workerId);
  if (!claimed) return { ok: false, reason: 'Another worker holds a live claim on this job.' };
  return { ok: true, job: claimed };
}

/** Release the claim after the patch, whether it applied or was refused. */
export function releaseBuilderJob(claims, jobId, workerId) {
  if (!claims || typeof claims.release !== 'function') return false;
  return claims.release(jobId, workerId);
}
