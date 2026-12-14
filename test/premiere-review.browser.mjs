import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { chromium } from 'playwright';
import { filmStoryboardFixture } from './premiere-review-fixture.mjs';

const origin = new URL(process.argv[2]);
const browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 1250 }, acceptDownloads: true });
  const writes = [], external = [];
  let observingReview = false;
  await page.route('**/*', async route => {
    const req = route.request();
    if (req.method() !== 'GET') writes.push(req.method() + ' ' + req.url());
    if (new URL(req.url()).origin !== origin.origin) {
      if (observingReview) external.push(req.url());
      await route.abort();
      return;
    }
    await route.continue();
  });
  await page.goto(new URL('/#production', origin).href);
  await page.getByRole('button', { name: 'Release queue' }).click();
  const room = page.getByRole('region', { name: 'Premiere Review Room' });
  await room.waitFor();
  await page.evaluate(() => document.fonts.ready.then(() => undefined));
  observingReview = true;
  await page.evaluate(() => localStorage.setItem('tgg-world-career-acceptance-sentinel', 'keep'));
  const input = room.getByLabel('Approved Film Studio storyboard export');
  const invalid = filmStoryboardFixture();
  invalid.concepts[0].status = 'Brief';
  await input.setInputFiles({ name: 'draft.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(invalid)) });
  await room.getByText('No approved storyboard has complete gates', { exact: false }).waitFor();
  assert.equal(await room.getByRole('button', { name: 'Collect release note' }).isDisabled(), true);
  const source = Buffer.from(JSON.stringify(filmStoryboardFixture()));
  await input.setInputFiles({ name: 'tgg-film-production-package.json', mimeType: 'application/json', buffer: source });
  await room.getByText('Fixture Director', { exact: false }).waitFor();
  const cut = Buffer.from(await readFile(process.argv[3]));
  await room.getByLabel('Local MP4 or WebM cut').setInputFiles({ name: 'synthetic-two-beat.webm', mimeType: 'video/webm', buffer: cut });
  await room.getByTestId('premiere-runtime').waitFor();
  const clip = room.locator('video');
  assert.match(await clip.getAttribute('src'), /^blob:/);
  await clip.evaluate(el => el.play());
  await page.waitForFunction(() => document.querySelector('video').currentTime > .15);
  await clip.evaluate(el => el.pause());
  await room.getByLabel('Compare shot').selectOption('garage');
  await room.getByRole('button', { name: 'Seek to planned shot start' }).click();
  await page.waitForFunction(() => {
    const clip = document.querySelector('video');
    return !clip.seeking && Math.abs(clip.currentTime - 1) < .05;
  });
  await room.getByLabel('Note for selected shot at the playhead').fill('Keep a beat of darkness before the reveal.');
  await room.getByRole('button', { name: 'Collect release note' }).click();
  await room.getByRole('heading', { name: 'Release notes (1)' }).waitFor();
  assert.equal(await input.isDisabled(), true);
  const [download] = await Promise.all([page.waitForEvent('download'), room.getByRole('button', { name: 'Download review notes' }).click()]);
  const receipt = JSON.parse(await readFile(await download.path(), 'utf8'));
  assert.equal(receipt.state, 'review-only');
  assert.equal(receipt.storyboard.sourceSha256, createHash('sha256').update(source).digest('hex'));
  assert.deepEqual(receipt.notes, [{ shotId: 'garage', time: 1, decision: 'Needs edit', detail: 'Keep a beat of darkness before the reveal.', beat: 'Reveal the garage' }]);
  assert.ok(Math.abs(receipt.durationDifferenceSeconds - .25) < .1);
  assert.equal(await page.evaluate(() => localStorage.getItem('tgg-world-career-acceptance-sentinel')), 'keep');
  assert.deepEqual(writes, []);
  assert.deepEqual(external, []);
  await room.screenshot({ path: 'tgg-premiere-review-room.png' });
  console.log('PASS actual HQ: draft board refused, local cut played, approved shot seek, review-only notes download, no network writes.');
} finally {
  await browser.close();
}
