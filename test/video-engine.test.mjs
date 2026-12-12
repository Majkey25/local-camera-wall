import assert from 'node:assert/strict';
import childProcess from 'node:child_process';
import { EventEmitter, once } from 'node:events';
import { mkdir, mkdtemp, rm } from 'node:fs/promises';
import { createServer } from 'node:http';
import { syncBuiltinESMExports } from 'node:module';
import { join } from 'node:path';
import { Readable } from 'node:stream';
import { test } from 'node:test';
import { WebSocket } from 'ws';
import { LOOPBACK, VideoEngine } from '../video-engine.mjs';
import { videoStoppedCode } from '../web/session.mjs';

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
