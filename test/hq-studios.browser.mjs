import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import studios from '../src/production/studioDestinations.json' with { type: 'json' };

assert.equal(new Set(studios.map(({ id }) => id)).size, studios.length);
for (const { href, steps, kind } of studios) {
  const url = new URL(href);
  assert.equal(url.origin, 'https://tggm803sc.github.io');
  assert.equal(url.username + url.password + url.search + url.hash, '');
  assert.ok(url.pathname.startsWith('/tggm/world/'));
  if (kind === 'Inside TGG World') assert.ok(steps?.length && url.pathname.endsWith('/world.html'));
}

const urls = new Set(studios.map(({ href }) => href));
const expected = ['TGG World', 'TGG Game Production & Concept Design', 'TGG Digital Production Supervisor',
  'TGG | Creative Universe', 'TGG Auto Builder', 'TGG Graphics Studio', 'TGG Animators Supervisor',
  'TGG Concept Designer Supervisor', 'TGG Studios Asset Review'];
await Promise.all([...urls].map(async (url, index) => {
  const response = await fetch(url, { signal: AbortSignal.timeout(20000) });
  assert.ok(response.ok, url + ': HTTP ' + response.status);
  assert.equal(response.url, url);
  const title = /<title>([^<]+)<\/title>/i.exec(await response.text())?.[1];
  assert.ok(title?.includes(expected[index]), url + ': unexpected title ' + title);
}));

const browser = await chromium.launch();
try {
  for (const width of [320, 390, 1280]) {
    const page = await browser.newPage({ viewport: { width, height: 844 } });
    const errors = [];
    page.on('pageerror', (error) => errors.push(error.message));
    await page.goto(process.argv[2] + '#production');
    const homeBase = page.getByRole('region', { name: 'TGG Headquarters · Home Base' });
    await homeBase.waitFor();
    assert.equal(await homeBase.getByRole('link', { name: /Windows Studio draft/ }).getAttribute('href'), 'https://github.com/tggm803sc/tggm/pull/699');
    assert.ok(await homeBase.getByText(/A mirrored Samsung picture was confirmed; direct TV browser playback is separate/).isVisible());
    assert.ok(await homeBase.getByRole('link', { name: /Autopilot playtesting guide/ }).isVisible());
    assert.equal(await homeBase.getByRole('link', { name: /TGG Remote draft/ }).getAttribute('href'), 'https://github.com/tggm803sc/tggm/pull/667');
    assert.ok(await homeBase.getByText('View-only Studio window sharing in draft.', { exact: false }).isVisible());
    await homeBase.getByRole('button', { name: 'Open GitHub evidence' }).click();
    assert.equal(await page.getByRole('button', {name:'GitHub evidence',exact:true}).getAttribute('aria-pressed'), 'true');
    await page.getByRole('button', {name:'Executive',exact:true}).click();
    await page.getByRole('heading', { name: 'Production Headquarters' }).waitFor();
    const launch = page.getByRole('region', { name: 'Open the TGG studios' });
    assert.equal(await launch.getByRole('link').count(), studios.length);
    for (const { name, href, steps } of studios) {
      const link = launch.getByRole('link', { name: 'Open ' + name + ' in a new tab' });
      assert.equal(await link.getAttribute('href'), href);
      assert.equal(await link.getAttribute('rel'), 'noopener noreferrer');
      if (steps) assert.equal(await launch.getByText(steps, { exact: true }).count(), 1);
    }
    const handoff = page.getByRole('region',{name:'Scene brief to playtest'});
    assert.equal(await handoff.getByRole('listitem').count(),4);
    assert.ok(await handoff.getByText(/browser emulation, not a physical Android phone/).isVisible());
    assert.ok(await handoff.getByText(/Production worker activation and merges are separate/).isVisible());
    const expectedHandoff = {
      'Vault Producer scene brief PR':'https://github.com/tggm803sc/tggm/pull/459',
      'Play TGG World':studios.find(s=>s.id==='director').href,
      'Opening Chapter QA guide':'https://github.com/tggm803sc/tggm/blob/main/world/docs/TGG-OPENING-CHAPTER-QA.md',
      'recorded opening touch run':'https://github.com/tggm803sc/tggm/actions/runs/48945485901',
      'Physical Android capture guide PR':'https://github.com/tggm803sc/tggm/pull/458',
      'Scoped Builder pilot PR':'https://github.com/tggm803sc/tgg-os/pull/38',
      'first docs-only draft example':'https://github.com/tggm803sc/tggm/pull/456',
    };
    assert.equal(await handoff.getByRole('link').count(),Object.keys(expectedHandoff).length);
    for(const [name,href] of Object.entries(expectedHandoff)){
      const link=handoff.getByRole('link',{name,exact:true});
      assert.equal(await link.getAttribute('href'),href);
      assert.equal(await link.getAttribute('rel'),'noopener noreferrer');
    }
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
    const catalog=page.getByRole('region',{name:'TGG tools · build on what exists'});
    assert.equal(await catalog.getByRole('listitem',{includeHidden:true}).count(),20);
    // Fixture only: keep this browser acceptance independent of GitHub API limits.
    await page.route('https://api.github.com/repos/tggm803sc/tggm/**', route => {
      const repo={full_name:'tggm803sc/tggm'};
      const sha='a'.repeat(40);
      const url=new URL(route.request().url());
      const body=url.pathname.endsWith('/pulls/559')
        ? {number:559,state:'open',draft:true,head:{sha,ref:'fixture',repo},base:{ref:'main',repo}}
        : {total_count:1,workflow_runs:[{id:2,workflow_id:3,name:'Test fixture',event:'pull_request',status:'completed',conclusion:'success',head_sha:sha,head_branch:'fixture',head_repository:repo}]};
      return route.fulfill({json:body,headers:{'access-control-allow-origin':'*'}});
    });
    await page.getByRole('button', { name: 'Release queue', exact: true }).click();
    const desk=page.getByRole('region',{name:'TGG Draft Desk'});
    await desk.getByLabel('GitHub PR number').fill('559');
    await desk.getByRole('button',{name:'Check exact draft'}).click();
    await desk.getByText(/Required review, current-base acceptance and release approval are separate/).waitFor();
    assert.ok(await desk.getByText(/Main target · Draft/).isVisible());
    if(width===390) await desk.screenshot({path:'hq-studios-390-draft-desk.png'});
    await page.getByRole('button', { name: 'Task queue', exact: true }).click();
    await page.getByRole('heading', { name: 'Task queue', exact: true }).waitFor();
    await page.getByRole('button', { name: 'Executive', exact: true }).click();
    await launch.waitFor();
    assert.deepEqual(errors, []);
    const first = launch.getByRole('link', { name: 'Open TGG AI Director in a new tab' });
    const last = launch.getByRole('link', { name: 'Open TGG Studios Asset Review in a new tab' });
    const onScreen = async (link) => link.evaluate((element) => {
      const rect = element.getBoundingClientRect();
      return rect.top >= 0 && rect.bottom <= innerHeight && rect.left >= 0 && rect.right <= innerWidth;
    });
    await first.scrollIntoViewIfNeeded();
    assert.ok(await onScreen(first), 'Director card did not scroll into the viewport');
    if (width === 390) await page.screenshot({ path: 'hq-studios-390-top.png' });
    await last.scrollIntoViewIfNeeded();
    assert.ok(await onScreen(last), 'Last studio card did not scroll into the viewport');
    if (width === 390) await page.screenshot({ path: 'hq-studios-390-end.png' });
    await handoff.getByRole('heading').scrollIntoViewIfNeeded();
    if (width === 390) await page.screenshot({ path: 'hq-studios-390-scene-handoff.png' });
    await page.close();
  }
  console.log('HQ studio links, task navigation and no horizontal overflow passed at 320, 390, 1280 px.');
} finally { await browser.close(); }
