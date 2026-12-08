#!/usr/bin/env node
/**
 * TGG Development Bridge — Local Build & Regression Tests
 *
 * Runs verification checks using only local, free tools.
 * Exits non-zero on any failure.
 */

import fs from 'node:fs';
import path from 'node:path';

const BRIDGE_ROOT = path.resolve(process.cwd());
let passed = 0;
let failed = 0;

function check(name, condition, detail = '') {
  if (condition) {
    console.log(`  PASS: ${name}`);
    passed += 1;
  } else {
    console.error(`  FAIL: ${name} ${detail ? '— ' + detail : ''}`);
    failed += 1;
  }
}

function fileExists(rel) {
  return fs.existsSync(path.join(BRIDGE_ROOT, rel));
}

console.log('TGG Development Bridge — Regression Tests\n');

// 1. Core files exist
console.log('Core files:');
check('AGENTS.md exists', fileExists('AGENTS.md'));
check('PROJECT_MEMORY.md exists', fileExists('PROJECT_MEMORY.md'));
check('TASKS.md exists', fileExists('TASKS.md'));

// 2. Task runner files
console.log('\nTask runner:');
check('runner.mjs exists', fileExists('task-runner/runner.mjs'));
check('approved-ops.json exists', fileExists('task-runner/approved-ops.json'));
check('audit-log.jsonl exists', fileExists('task-runner/audit-log.jsonl'));

// 3. Build files
console.log('\nBuild:');
check('build.ps1 exists', fileExists('build/build.ps1'));
check('test.mjs exists', fileExists('build/test.mjs'));

// 4. Agent workspaces
console.log('\nAgent workspaces:');
const agents = ['chatgpt', 'cline', 'codex', 'kilo', 'freebuff', 'google-ai', 'autopilot'];
for (const a of agents) {
  check(`agents/${a}/ exists`, fileExists(`agents/${a}/`));
}

// 5. Approved ops is valid JSON with operations
console.log('\nApproved ops:');
try {
  const ops = JSON.parse(fs.readFileSync(path.join(BRIDGE_ROOT, 'task-runner/approved-ops.json'), 'utf8'));
  check('approved-ops.json is valid JSON', true);
  check('has operations array', Array.isArray(ops.operations) && ops.operations.length > 0);
  check(`has ${ops.operations.length} operations`, ops.operations.length >= 5);
} catch (e) {
  check('approved-ops.json is valid JSON', false, e.message);
}

// 6. Stop switch not active
console.log('\nStop switch:');
check('STOP switch not active', !fs.existsSync(path.join(BRIDGE_ROOT, 'task-runner/STOP')));

// 7. No secrets committed
console.log('\nSecurity:');
const secrets = ['.env', '.env.', 'credentials.json', 'access_token.txt', 'id_rsa', 'id_ed25519'];
let secretsFound = false;
try {
  const entries = fs.readdirSync(BRIDGE_ROOT, { recursive: true });
  for (const s of secrets) {
    if (entries.some((e) => e.includes(s))) {
      secretsFound = true;
      check(`No secret file matching "${s}"`, false, 'found in workspace');
    }
  }
  if (!secretsFound) check('No secret files committed', true);
} catch (e) {
  check('Secret scan completed', false, e.message);
}

// 8. GitHub CLI auth
console.log('\nGitHub:');
try {
  const { execSync } = await import('node:child_process');
  const result = execSync('gh auth status', { encoding: 'utf8', maxBuffer: 5 * 1024 * 1024 });
  check('GitHub CLI authenticated', result.includes('Logged in to github.com'));
} catch (e) {
  check('GitHub CLI authenticated', false, 'gh auth status failed');
}

console.log(`\nResults: ${passed} passed, ${failed} failed`);
if (failed > 0) {
  process.exit(1);
}
