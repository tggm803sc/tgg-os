#!/usr/bin/env node
/**
 * TGG Development Bridge — GitHub Sync Script
 *
 * Publishes non-sensitive development reports to GitHub so ChatGPT can
 * inspect progress directly. Creates/updates issues and posts comments.
 *
 * Usage:
 *   node scripts/sync-github.mjs <repo> <action> [args...]
 *
 * Actions:
 *   list-issues    — list open issues with label tgg-bridge
 *   create-issue   — create a task issue (title body label)
 *   comment        — add a comment to an issue (issue-number body)
 *
 * Requires: gh CLI authenticated (gh auth status).
 */

import { execSync } from 'node:child_process';

const repo = process.argv[2];
const action = process.argv[3];

if (!repo || !action) {
  console.error('Usage: node scripts/sync-github.mjs <repo> <action> [args...]');
  process.exit(1);
}

function gh(args) {
  try {
    return execSync(`gh ${args}`, { encoding: 'utf8', maxBuffer: 5 * 1024 * 1024 });
  } catch (e) {
    console.error(`gh command failed: gh ${args}`);
    console.error(e.stderr || e.message);
    process.exit(1);
  }
}

switch (action) {
  case 'list-issues': {
    const out = gh(`issue list --repo ${repo} --label tgg-bridge --json number,title,state,assignees,url -q '.[] | "\(.number)\t\(.title)\t\(.state)\t\(.assignees | map(.login) | join(","))\t\(.url)"'`);
    console.log(out);
    break;
  }
  case 'create-issue': {
    const [title, body, label] = process.argv.slice(4);
    if (!title || !body) {
      console.error('Usage: node scripts/sync-github.mjs <repo> create-issue <title> <body> [label]');
      process.exit(1);
    }
    const labels = label ? `--label tgg-bridge --label ${label}` : '--label tgg-bridge';
    const out = gh(`issue create --repo ${repo} --title ${JSON.stringify(title)} --body ${JSON.stringify(body)} ${labels}`);
    console.log(out);
    break;
  }
  case 'comment': {
    const [issueNum, body] = process.argv.slice(4);
    if (!issueNum || !body) {
      console.error('Usage: node scripts/sync-github.mjs <repo> comment <issue-number> <body>');
      process.exit(1);
    }
    gh(`issue comment ${issueNum} --repo ${repo} --body ${JSON.stringify(body)}`);
    console.log(`Commented on issue #${issueNum}`);
    break;
  }
  default:
    console.error(`Unknown action: ${action}`);
    process.exit(1);
}
