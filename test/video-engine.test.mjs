import assert from 'node:assert/strict';
import childProcess from 'node:child_process';
import { EventEmitter, once } from 'node:events';
import { mkdir, mkdtemp, rm } from 'node:fs/promises';
import { createServer } from 'node:http';
import { syncBuiltinESMExports } from 'node:module';
import net from 'node:net';
import { join } from 'node:path';
import { PassThrough, Readable } from 'node:stream';
import { test } from 'node:test';
import { setImmediate } from 'node:timers/promises';
import { WebSocket } from 'ws';
import { LOOPBACK, VideoEngine } from '../video-engine.mjs';
import { videoStoppedCode } from '../web/session.mjs';

function openMockTunnel(t) {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const engine = new VideoEngine('.', process.execPath, 'example');
  engine.tunnels.set('mock', { host: LOOPBACK, port: 0, connects: [] });
  const tcp = new PassThrough();
  tcp.setTimeout = ms => { tcp.timeout = ms; };
  const connect = t.mock.method(net, 'createConnection', () => tcp);
  syncBuiltinESMExports();
  t.after(() => {
    connect.mock.restore();
    syncBuiltinESMExports();
    tcp.destroy();
    engine.viewer.close();
    engine.transport.close();
  });
  const writes = [];
  const ws = Object.assign(new EventEmitter(), {
    readyState: WebSocket.OPEN, bufferedAmount: 0,
    send(data, options, done) { writes.push({ data, done }); },
    terminate() {},
  });
  t.mock.method(engine.transport, 'handleUpgrade', (request, socket, head, open) => open(ws));
  assert.ok(engine.openTunnel({ headers: {} }, null, null, 'mock'));
  return { tcp, ws, writes };
}

test('a slow tunnel pauses camera reads until the pending video has been written', async t => {
  const { tcp, ws, writes } = openMockTunnel(t);
  tcp.write('first');
  assert.equal(tcp.isPaused(), false);
  assert.equal(tcp.timeout, 12_000);
  ws.bufferedAmount = 512 * 1024;
  tcp.write('second');
  assert.ok(tcp.isPaused());
  assert.equal(tcp.timeout, 0);
  t.mock.timers.tick(18_000);
  assert.equal(tcp.destroyed, false);
  tcp.write('third');
  assert.equal(writes.length, 2);
  ws.bufferedAmount = 0;
  writes[1].done();
  assert.equal(tcp.isPaused(), false);
  assert.equal(tcp.timeout, 12_000);
  await setImmediate();
  assert.equal(Buffer.concat(writes.map(item => item.data)).toString(), 'firstsecondthird');
  t.mock.timers.tick(30_000);
  assert.equal(tcp.destroyed, false);
  ws.bufferedAmount = 512 * 1024;
  tcp.write('fourth');
  writes[3].done(new Error('Write failed'));
  assert.ok(tcp.destroyed);
});

test('a hung tunnel closes on its own deadline and cannot be revived by a late write', t => {
  const { tcp, ws, writes } = openMockTunnel(t);
  ws.bufferedAmount = 512 * 1024;
  tcp.write('video');
  t.mock.timers.tick(30_000);
  assert.ok(tcp.destroyed);
  writes[0].done();
  assert.equal(tcp.timeout, 0);
});

test('a service exit ends current and new viewers without registering more streams', async t => {
  await mkdir('.reference/tmp', { recursive: true });
  const directory = await mkdtemp(join('.reference/tmp', 'video-'));
  const server = createServer();
  server.listen(0, LOOPBACK);
  await once(server, 'listening');
  const host = `${LOOPBACK}:${server.address().port}`;
  const engine = new VideoEngine(directory, process.execPath, host);
  const camera = { id: 'example', slot: 0, address: 'rtsp://192.168.200.42/stream', username: '' };
  server.on('upgrade', (request, socket, head) => engine.openViewer(request, socket, head, camera));
  const child = new EventEmitter();
  child.stdout = Readable.from(['{"message":"[api] listen","addr":"127.0.0.1:8477"}\n']);
  const spawn = t.mock.method(childProcess, 'spawn', () => child);
  syncBuiltinESMExports();
  t.after(async () => {
    spawn.mock.restore();
    syncBuiltinESMExports();
    server.close();
    child.emit('exit', 0);
    await engine.stop();
    await rm(directory, { recursive: true, force: true });
  });
  let patches = 0;
  t.mock.method(globalThis, 'fetch', async (url, { method }) => {
    if (method === 'PATCH') {
      patches++;
      // The first registration fails transiently. The service exits during the second.
      if (patches === 2) child.emit('exit', 1);
      return new Response(null, { status: 503 });
    }
    return url.endsWith('/api') ? Response.json({ version: '1.9.15' }) : new Response('player');
  });
  await engine.start();

  async function viewerCloseCode() {
    const socket = new WebSocket(`ws://${host}/video/example`);
    socket.once('open', () => socket.send(JSON.stringify({ type: 'mse', value: 'avc1.42E01E' })));
    const [code] = await once(socket, 'close');
    return code;
  }
  assert.equal(await viewerCloseCode(), 1011);
  assert.equal(await viewerCloseCode(), videoStoppedCode);
  assert.equal(await viewerCloseCode(), videoStoppedCode);
  assert.equal(patches, 2);
});
