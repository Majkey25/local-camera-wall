import assert from 'node:assert/strict';
import { cp, mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { test } from 'node:test';
import { loadDashboard } from '../dashboard.mjs';
import { storageErrorPath } from '../web/session.mjs';

const app = "import { VideoRTC } from '/video-rtc.js';";
const player = 'export class VideoRTC extends HTMLElement {}';

async function build(t) {
  await mkdir('.reference/tmp', { recursive: true });
  const root = await mkdtemp(join('.reference/tmp', 'dashboard-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  await cp('public', join(root, 'public'), { recursive: true });
  await mkdir(join(root, '.runtime'));
  await writeFile(join(root, '.runtime/app.js'), app);
  return root;
}

test('a restored tab gets both scripts from the same launch even during a rebuild', async t => {
  const root = await build(t);
  const dashboard = await loadDashboard(root);
  const requests = ['/', '/app.js', '/video-rtc.js'].map(url => dashboard.get({ url }));
  await writeFile(join(root, '.runtime/app.js'), '');
  dashboard.finishStartup(player);
  const [page, bundle, script] = await Promise.all(requests);
  assert.equal(page.status, 200);
  assert.match(page.body, /src="\/startup\.js"/u);
  assert.equal((await dashboard.get({ url: '/startup.js' })).status, 200);
  assert.deepEqual(bundle, { status: 200, body: app, type: 'text/javascript; charset=utf-8' });
  assert.deepEqual(script, { status: 200, body: player, type: bundle.type });
  await assert.rejects(loadDashboard(root), /start\.cmd/u);
});

test('failed startup releases waiting tabs with a localized alert that needs no assets', async t => {
  const dashboard = await loadDashboard(await build(t));
  const pending = ['/', '/app.js', '/video-rtc.js'].map(url => dashboard.get({ url, headers: {} }));
  const czech = dashboard.get({ url: '/', headers: { 'accept-language': 'cs-CZ,en;q=0.8' } });
  assert.equal((await dashboard.get({ url: '/missing' })).status, 404);
  dashboard.finishStartup(null);
  const responses = await Promise.all(pending);
  for (const response of responses) assert.equal(response.status, 503);
  const page = responses[0];
  assert.match(page.type, /^text\/html/u);
  assert.match(page.body, /lang="en"/u);
  assert.match(page.body, /role="alert">[^<]*start\.cmd/u);
  assert.doesNotMatch(page.body, /<script|<link/u);
  assert.match((await czech).body, /lang="cs".*nepodařilo.*start\.cmd/su);
});

test('storage and module errors have separate recovery instructions without running the app', async t => {
  const dashboard = await loadDashboard(await build(t));
  const page = await dashboard.get({ url: storageErrorPath, headers: {} });
  assert.equal(page.status, 200);
  assert.match(page.body, /Allow site storage/u);
  assert.doesNotMatch(page.body, /<script/u);
  const loadError = await dashboard.get({ url: '/load-error', headers: {} });
  assert.match(loadError.body, /Ctrl\+C.*start\.cmd/u);
  assert.doesNotMatch(loadError.body, /<script/u);
});
