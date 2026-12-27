import assert from 'node:assert/strict';
import { randomBytes, randomUUID } from 'node:crypto';
import { test } from 'node:test';
import { setImmediate } from 'node:timers/promises';
import { runInNewContext } from 'node:vm';
import { cameraView } from '../camera-store.mjs';
import { CameraConflict, applyCameraSave, createApi, pairingScript, readSession, storageErrorPath, watchCameras } from '../web/session.mjs';

function tab() {
  const data = new Map();
  return {
    sessionStorage: {
      getItem: key => data.get(key) ?? null,
      setItem: (key, value) => data.set(key, value),
    },
  };
}

const session = randomBytes(32).toString('hex');
const front = cameraView({ id: randomUUID(), name: 'Front', address: 'rtsp://192.168.200.1/live', username: '' });
const side = cameraView({ id: randomUUID(), name: 'Side', address: 'rtsp://192.168.200.2/live', username: '' });
function denied() { throw new DOMException('Denied', 'SecurityError'); }

function pair(page) {
  page.location = { replace(path) { this.path = path; } };
  runInNewContext(pairingScript(session), page, { displayErrors: false });
}

test('the dashboard reads the paired session from the same tab and handles an empty store', () => {
  const page = tab();
  pair(page);
  assert.ok(page.location.path === '/');
  assert.ok(readSession(page) === session);
  assert.ok(readSession(tab()) === null);
});

test('failed or ignored pairing writes never redirect to a stale session', () => {
  for (const page of [
    { sessionStorage: { setItem() { throw new DOMException('Full', 'QuotaExceededError'); } } },
    { get sessionStorage() { return denied(); } },
    { sessionStorage: undefined },
    { sessionStorage: { setItem() {}, getItem: denied } },
    { sessionStorage: { setItem() {}, getItem: () => null } },
    { sessionStorage: { setItem() {}, getItem: () => randomBytes(32).toString('hex') } },
  ]) {
    pair(page);
    assert.ok(page.location.path === storageErrorPath);
  }
});

test('only complete session keys can enter the pairing script or leave storage', () => {
  const page = tab();
  for (const invalid of [session + '\n', session.slice(1), '</script>']) {
    assert.throws(() => pairingScript(invalid), TypeError);
    page.sessionStorage.setItem('kamery.session', invalid);
    assert.ok(readSession(page) === null);
  }
});

test('a blocked dashboard read is recoverable even after successful pairing', () => {
  const page = tab();
  pair(page);
  page.sessionStorage.getItem = denied;
  assert.ok(readSession(page) === null);
  assert.ok(page.location.path === storageErrorPath);
});

test('simultaneous handshake failures share one check and stop on a 401 after restart', async t => {
  const page = new EventTarget();
  const ready = Promise.withResolvers();
  const failure = Promise.withResolvers();
  let expired = false;
  const api = createApi(session, () => { expired = true; });
  let calls = 0;
  t.mock.method(globalThis, 'fetch', async (path, options) => {
    calls++;
    assert.equal(path, '/api/cameras');
    assert.ok(options.headers.Authorization === `Bearer ${session}`);
    return calls === 1 ? Response.json({ cameras: [] }) : new Response(null, { status: 401 });
  });
  const stop = watchCameras(page, api, ready.resolve, failure.resolve);
  t.after(stop);
  assert.deepEqual(await ready.promise, []);
  assert.equal(expired, false);
  const disconnect = () => page.dispatchEvent(new Event('handshake-failed'));
  disconnect();
  disconnect();
  assert.match(await failure.promise, /start\.cmd/u);
  assert.equal(expired, true);
  disconnect();
  assert.equal(calls, 2);
});

test('lost and stalled reads are retryable without expiring the session', async t => {
  let expired = false;
  const api = createApi(session, () => { expired = true; });
  const timeout = new AbortController();
  t.mock.method(AbortSignal, 'timeout', () => timeout.signal, { times: 1 });
  let aborted = false;
  const responses = [
    signal => new Promise((_, reject) => signal.addEventListener('abort', () => {
      aborted = true;
      reject(signal.reason);
    })),
    () => { throw new TypeError('Failed to fetch'); },
    () => new Response('bad gateway', { status: 502 }),
    () => Response.json({ cameras: [] }),
  ];
  t.mock.method(globalThis, 'fetch', async (_path, { signal }) => responses.shift()(signal));
  const stalled = api();
  timeout.abort();
  await assert.rejects(stalled, /start\.cmd/u);
  assert.equal(aborted, true);
  await assert.rejects(api(), /start\.cmd/u);
  await assert.rejects(api(), /start\.cmd/u);
  assert.deepEqual(await api(), { cameras: [] });
  assert.equal(expired, false);
});

test('edits and removals send the opened revision and report conflicts without expiring the session', async t => {
  const api = createApi(session, assert.fail);
  const revision = randomUUID();
  t.mock.method(globalThis, 'fetch', async (_path, { headers, method }) => {
    if (headers['If-Match'] !== `"${revision}"`) return Response.json({});
    return Response.json({}, { status: method === 'PUT' ? 412 : 404 });
  });
  await assert.rejects(api(`/cameras/${front.id}`, 'PUT', front, revision), CameraConflict);
  await assert.rejects(api(`/cameras/${front.id}`, 'DELETE', undefined, revision), CameraConflict);
});

test('refresh updates same-id camera fields and preserves unchanged players across edits and removal', async t => {
  const page = new EventTarget();
  let cameras = [front, side];
  let current = null;
  let result = Promise.withResolvers();
  const api = async () => structuredClone({ cameras });
  t.after(watchCameras(page, api, next => {
    current = next;
    result.resolve(next);
  }, assert.fail, () => current));
  const initial = await result.promise;
  const healthy = initial[1];
  async function refresh() {
    result = Promise.withResolvers();
    page.dispatchEvent(new CustomEvent('handshake-failed', { detail: current[0] }));
    return result.promise;
  }
  assert.equal(await refresh(), initial);
  for (const edit of [
    { name: 'Garage' }, { address: 'rtsp://192.168.200.3/new' }, { username: 'operator' }, { revision: randomUUID() },
  ]) {
    const previous = current[0];
    cameras[0] = { ...cameras[0], ...edit };
    const [changed, unchanged] = await refresh();
    assert.deepEqual(changed, cameras[0]);
    assert.notEqual(changed, previous);
    assert.equal(unchanged, healthy);
  }
  cameras = [side];
  assert.deepEqual(await refresh(), [side]);
  assert.equal(current[0], healthy);
});

test('a save response reuses an already refreshed player but applies a password-only edit', () => {
  const saved = { ...front, name: 'Garage' };
  const refreshed = [{ ...saved }, side];
  assert.equal(applyCameraSave(refreshed, front, saved), refreshed);
  assert.equal(applyCameraSave(refreshed, null, saved), refreshed);
  const newer = [{ ...front, revision: randomUUID() }, side];
  assert.equal(applyCameraSave(newer, front, saved), newer);
  const [changed, healthy] = applyCameraSave([front, side], front, { ...front });
  assert.notEqual(changed, front);
  assert.equal(healthy, side);
});

test('returning to the tab and a retired stream refresh the list without undoing a concurrent save', async t => {
  const page = new EventTarget();
  const delayed = Promise.withResolvers();
  const local = { ...front, name: 'Local edit' };
  const remote = { ...side, address: 'rtsp://192.168.200.5/new' };
  let current = null;
  const api = t.mock.fn(async () => ({ cameras: [front, side] }));
  let ready = Promise.withResolvers();
  t.after(watchCameras(page, api, next => {
    current = next;
    ready.resolve(next);
  }, assert.fail, () => current));
  await ready.promise;
  page.hidden = true;
  page.dispatchEvent(new Event('visibilitychange'));
  assert.equal(api.mock.callCount(), 1);
  page.hidden = false;
  ready = Promise.withResolvers();
  api.mock.mockImplementationOnce(() => delayed.promise);
  page.dispatchEvent(new Event('visibilitychange'));
  assert.equal(api.mock.callCount(), 2);
  current = [local, side];
  api.mock.mockImplementation(async () => structuredClone({ cameras: [local, remote] }));
  delayed.resolve({ cameras: [front, remote] });
  const updated = await ready.promise;
  assert.equal(updated[0], local);
  assert.deepEqual(updated[1], remote);
  ready = Promise.withResolvers();
  const beforeRemoval = Promise.withResolvers();
  api.mock.mockImplementationOnce(() => beforeRemoval.promise);
  api.mock.mockImplementation(async () => ({ cameras: [local] }));
  page.dispatchEvent(new CustomEvent('handshake-failed', { detail: local }));
  page.dispatchEvent(new Event('camera-disconnected'));
  beforeRemoval.resolve({ cameras: [local, remote] });
  assert.deepEqual(await ready.promise, [local]);
});

test('a failed refresh leaves the wall running and the next handshake can confirm removal', async t => {
  const page = new EventTarget();
  const healthy = side;
  const failed = front;
  const ready = Promise.withResolvers();
  const failures = [];
  let respond = () => Response.json({ cameras: [healthy, failed] });
  const fetch = t.mock.method(globalThis, 'fetch', async () => respond());
  const updates = [];
  t.after(watchCameras(page, createApi(session, assert.fail), cameras => {
    updates.push(cameras);
    ready.resolve(cameras);
  }, message => failures.push(message)));
  const initial = await ready.promise;
  const [, camera] = initial;
  const disconnect = () => page.dispatchEvent(new CustomEvent('handshake-failed', { detail: camera }));
  for (const temporaryFailure of [
    () => { throw new TypeError('Failed to fetch'); },
    () => Response.json({ error: 'Unavailable' }, { status: 503 }),
    () => new Response('bad gateway', { status: 502 }),
    () => new Response('incomplete'),
    () => Response.json({ cameras: [null] }),
    () => Response.json({ cameras: [{ id: healthy.id }] }),
    () => Response.json({ cameras: [healthy, healthy] }),
  ]) {
    respond = temporaryFailure;
    const calls = fetch.mock.callCount();
    disconnect();
    disconnect();
    await setImmediate();
    assert.deepEqual(failures, []);
    assert.deepEqual(updates, [initial]);
    assert.equal(fetch.mock.callCount(), calls + 1);
  }
  respond = () => Response.json({ cameras: [healthy] });
  disconnect();
  await setImmediate();
  assert.deepEqual(updates[1], [healthy]);
});

test('playback recovery retries a lost list refresh once, even if video recovered before the error', async t => {
  const page = new EventTarget();
  const responses = [];
  const fetch = t.mock.method(globalThis, 'fetch', async () => responses.shift());
  const updates = [];
  responses.push(Response.json({ cameras: [front] }));
  t.after(watchCameras(page, createApi(session, assert.fail), cameras => updates.push(cameras), assert.fail));
  const playing = () => page.dispatchEvent(new CustomEvent('playback', { detail: 'live' }));
  await setImmediate();
  playing();
  assert.equal(fetch.mock.callCount(), 1);
  for (const early of [true, false]) {
    const calls = fetch.mock.callCount();
    const changed = { ...front, name: early ? 'Early recovery' : 'Late recovery' };
    const unavailable = Promise.withResolvers();
    responses.push(unavailable.promise, Response.json({ cameras: [changed] }));
    page.dispatchEvent(new Event('camera-disconnected'));
    if (early) playing();
    unavailable.resolve(new Response(null, { status: 503 }));
    await setImmediate();
    if (!early) playing();
    await setImmediate();
    assert.deepEqual(updates.at(-1), [changed]);
    playing();
    assert.equal(fetch.mock.callCount(), calls + 2);
  }
});

test('a forbidden list refresh stops the wall even without a readable error body', async t => {
  const page = new EventTarget();
  const ready = Promise.withResolvers();
  const failure = Promise.withResolvers();
  let calls = 0;
  t.mock.method(globalThis, 'fetch', async () => ++calls === 1
    ? Response.json({ cameras: [front] }) : new Response(null, { status: 403 }));
  t.after(watchCameras(page, createApi(session, () => {}), ready.resolve, failure.resolve));
  const [camera] = await ready.promise;
  const disconnect = () => page.dispatchEvent(new CustomEvent('handshake-failed', { detail: camera }));
  disconnect();
  assert.ok(await failure.promise);
  disconnect();
  assert.equal(calls, 2);
});

test('a malformed camera list cannot confirm a camera was removed', async t => {
  const page = new EventTarget();
  const result = Promise.withResolvers();
  t.after(watchCameras(page, async () => ({ cameras: [null] }), assert.fail, result.resolve));
  assert.match(await result.promise, /start\.cmd/u);
});

test('returning during the initial request retries a temporary failure once', async t => {
  const page = new EventTarget();
  const first = Promise.withResolvers();
  let calls = 0;
  t.mock.method(globalThis, 'fetch', async () => ++calls === 1 ? first.promise : Response.json({ cameras: [front] }));
  const result = Promise.withResolvers();
  t.after(watchCameras(page, createApi(session, assert.fail), result.resolve, result.reject));
  page.dispatchEvent(new Event('visibilitychange'));
  page.dispatchEvent(new Event('visibilitychange'));
  first.resolve(new Response(null, { status: 503 }));
  assert.deepEqual(await result.promise, [front]);
  assert.equal(calls, 2);
});

test('returning during startup cannot mask a permanent failure or retry a second failure', async t => {
  for (const status of [403, 503]) {
    const page = new EventTarget();
    let calls = 0;
    const fetch = t.mock.method(globalThis, 'fetch', async () => {
      calls++;
      return new Response(null, { status });
    });
    const result = Promise.withResolvers();
    t.after(watchCameras(page, createApi(session, assert.fail), assert.fail, result.resolve));
    page.dispatchEvent(new Event('visibilitychange'));
    assert.ok(await result.promise);
    assert.equal(calls, status === 403 ? 1 : 2);
    fetch.mock.restore();
  }
});

test('returning during startup keeps a successful list if the follow-up refresh fails', async t => {
  const page = new EventTarget();
  const first = Promise.withResolvers();
  let calls = 0;
  t.mock.method(globalThis, 'fetch', async () => ++calls === 1 ? first.promise : new Response(null, { status: 503 }));
  const updates = [];
  const failures = [];
  t.after(watchCameras(page, createApi(session, assert.fail), list => updates.push(list), error => failures.push(error)));
  page.dispatchEvent(new Event('visibilitychange'));
  first.resolve(Response.json({ cameras: [front] }));
  await setImmediate();
  assert.equal(calls, 2);
  assert.deepEqual(failures, []);
  assert.deepEqual(updates, [[front]]);
});
