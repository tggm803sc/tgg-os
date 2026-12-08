import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { RECOVERY_APPS } from '../src/recoveryCatalog.ts';

test('recovery catalog has unique product names and no launch targets', () => {
  assert.equal(RECOVERY_APPS.length, 45);
  assert.equal(new Set(RECOVERY_APPS.map(x => x.name.toLowerCase())).size, RECOVERY_APPS.length);
  for (const app of RECOVERY_APPS) {
    assert.equal(app.status, 'recovery');
    assert.equal(app.url, '');
    assert.ok(app.name && app.blurb && app.tag && app.icon && app.tint);
  }
});
test('priority music and video studios are individually discoverable', () => {
  for (const name of ['TGG Recording Studio', 'TGG Sound Studio', 'TGG Video Studio', 'TGG CUT Studio', 'TGG Reel Studio', 'TGG Creative Universe', 'TGG Development Bridge']) {
    assert.ok(RECOVERY_APPS.some(app => app.name === name), name);
  }
});
test('recovery catalog does not shadow existing launcher entries', () => {
  const suite = readFileSync(new URL('../src/suite.ts', import.meta.url), 'utf8');
  const existing = [...suite.matchAll(/name: '([^']+)'/g)].map(match => match[1].toLowerCase());
  for (const app of RECOVERY_APPS) assert.ok(!existing.includes(app.name.toLowerCase()), app.name);
  assert.ok(suite.includes('...RECOVERY_APPS'));
});
