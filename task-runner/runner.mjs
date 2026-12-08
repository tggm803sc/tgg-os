#!/usr/bin/env node
/**
 * TGG Development Bridge — Restricted Local Task Runner
 *
 * Only operations listed in task-runner/approved-ops.json may execute.
 * Every operation is audited to task-runner/audit-log.jsonl before execution.
 * If task-runner/STOP exists, the runner halts all activity and exits non-zero.
 *
 * Usage:
 *   node task-runner/runner.mjs <op-id> [arg1] [arg2] ...
 *
 * Example:
 *   node task-runner/runner.mjs op.dir.list C:\\Users\\mjaco\\TGG
 *   node task-runner/runner.mjs op.test.run
 */

import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const BRIDGE_ROOT = path.resolve(__dirname, '..');
const APPROVED_OPS_PATH = path.join(__dirname, 'approved-ops.json');
const AUDIT_LOG_PATH = path.join(__dirname, 'audit-log.jsonl');
const STOP_SWITCH_PATH = path.join(__dirname, 'STOP');

/* ------------------------------- stop switch ------------------------------ */
function checkStopSwitch() {
  if (fs.existsSync(STOP_SWITCH_PATH)) {
    console.error('[TGG Runner] STOP switch active. Halting all operations.');
    process.exit(2);
  }
}

/* ------------------------------- audit logging ---------------------------- */
function appendAudit(entry) {
  const line = JSON.stringify({
    at: new Date().toISOString(),
    ...entry
  }) + '\n';
  try {
    fs.appendFileSync(AUDIT_LOG_PATH, line);
  } catch (err) {
    console.error('[TGG Runner] Failed to write audit log:', err.message);
  }
}

/* -------------------------- load approved operations ---------------------- */
let approvedOps = [];
try {
  const raw = fs.readFileSync(APPROVED_OPS_PATH, 'utf8');
  approvedOps = JSON.parse(raw).operations || [];
} catch (err) {
  console.error('[TGG Runner] Cannot load approved-ops.json:', err.message);
  process.exit(1);
}

const opById = {};
for (const op of approvedOps) {
  opById[op.id] = op;
}

/* -------------------------- path safety check ----------------------------- */
function isPathAllowed(arg, allowedPaths) {
  if (!allowedPaths || allowedPaths.length === 0) return true;
  const normalized = path.normalize(arg);
  return allowedPaths.some((base) => {
    const baseNorm = path.normalize(base);
    return normalized === baseNorm || normalized.startsWith(baseNorm + path.sep);
  });
}

/* ------------------------- resolve CLI args to op args ------------------ */
function resolveOpArgs(op, rawArgs) {
  const resolved = [];
  let idx = 0;
  for (const spec of op.args) {
    if (spec === '<path>' || spec === '<script>' || spec === '<text>') {
      if (idx >= rawArgs.length) {
        throw new Error(`Missing required argument: ${spec}`);
      }
      resolved.push(rawArgs[idx]);
      idx += 1;
    } else {
      resolved.push(spec);
    }
  }
  return resolved;
}

/* -------------------------- execute an operation -------------------------- */
function execute(op, rawArgs) {
  checkStopSwitch();

  const args = resolveOpArgs(op, rawArgs);

  // Validate any path-like args against allowed_paths
  for (const a of args) {
    if (typeof a === 'string' && (a.startsWith('C:') || a.includes('\\'))) {
      if (!isPathAllowed(a, op.allowed_paths)) {
        throw new Error(`Path not in allowed list: ${a}`);
      }
    }
  }

  appendAudit({ op: op.id, cmd: op.cmd, args, readonly: op.readonly, status: 'started' });

  let result;
  try {
    result = spawnSync(op.cmd, args, {
      encoding: 'utf8',
      maxBuffer: 10 * 1024 * 1024,
      cwd: BRIDGE_ROOT
    });
  } catch (err) {
    appendAudit({ op: op.id, cmd: op.cmd, args, status: 'error', error: err.message });
    console.error(`[TGG Runner] ${op.id}: ${err.message}`);
    process.exit(1);
  }

  const out = result.stdout || '';
  const err = result.stderr || '';

  if (out.trim()) console.log(out);
  if (err.trim()) console.error(err);

  const status = result.status === 0 ? 'completed' : 'failed';
  appendAudit({
    op: op.id,
    cmd: op.cmd,
    args,
    readonly: op.readonly,
    status,
    exitCode: result.status,
    error: err.trim() || null
  });

  if (result.status !== 0) {
    process.exit(result.status);
  }
}

/* ------------------------------- main entry ----------------------------- */
const argOpId = process.argv[2];
const rawArgs = process.argv.slice(3);

if (!argOpId) {
  console.error('Usage: node task-runner/runner.mjs <op-id> [arg1] [arg2] ...');
  console.error('\nApproved operations:');
  for (const op of approvedOps) {
    console.error(`  ${op.id.padEnd(24)} ${op.description}`);
  }
  process.exit(1);
}

const op = opById[argOpId];
if (!op) {
  console.error(`[TGG Runner] Unknown operation: ${argOpId}`);
  console.error('Available:', Object.keys(opById).join(', '));
  process.exit(1);
}

checkStopSwitch();
execute(op, rawArgs);
