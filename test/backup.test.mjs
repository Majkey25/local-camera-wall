import assert from 'node:assert/strict';
import { createCipheriv, randomBytes, randomUUID, scrypt } from 'node:crypto';
import { test } from 'node:test';
import { promisify } from 'node:util';
import { exportBackup, importBackup } from '../backup.mjs';
import { CameraError, cameraPassword, newCamera } from '../camera-store.mjs';

test('restore rejects malformed settings even when the backup authenticates', async t => {
  const password = randomBytes(16).toString('hex');
  const salt = randomBytes(16);
  const key = await promisify(scrypt)(password, salt, 32, { N: 2 ** 17, r: 8, p: 1, maxmem: 192 * 1024 * 1024 });
  t.after(() => key.fill(0));

  // The exporter normalizes preferences, so seal the malformed v1 payloads directly.
  function restore(payload) {
    const iv = randomBytes(12);
    const cipher = createCipheriv('aes-256-gcm', key, iv);
    cipher.setAAD(Buffer.from('kamery-backup:1'));
    const data = Buffer.concat([cipher.update(JSON.stringify(payload)), cipher.final()]);
    const backup = { format: 'kamery-backup', version: 1, salt: salt.toString('base64url'), iv: iv.toString('base64url'),
      tag: cipher.getAuthTag().toString('base64url'), data: data.toString('base64url') };
    return importBackup({ backup, password });
  }

  const valid = { cameras: [], layout: { order: [], sizes: {} }, theme: 'dark', language: 'en' };
  assert.deepEqual(await restore(valid), valid);
  for (const [name, change] of [
    ['missing layout', { layout: undefined }],
    ['unknown camera in order', { layout: { order: [randomUUID()], sizes: {} } }],
    ['invalid sizes', { layout: { order: [], sizes: [] } }],
    ['invalid theme', { theme: 'blue' }],
    ['missing language', { language: undefined }],
  ]) {
    await t.test(name, async () => {
      await assert.rejects(restore({ ...valid, ...change }), CameraError);
    });
  }
});

test('portable backup authenticates data and re-protects camera passwords on import', { skip: process.platform !== 'win32' }, async () => {
  const password = randomBytes(16).toString('hex');
  const cameraSecret = randomBytes(16).toString('hex');
  const address = ['rtsp://', [10, 0, 0, 1].join('.'), '/stream'].join('');
  const camera = await newCamera({ name: 'Test', address, username: 'test', password: cameraSecret }, null, 0);
  const layout = { order: [camera.id], sizes: { [camera.id]: 0.725 } };
  const backup = await exportBackup([camera], { password, layout, theme: 'dark', language: 'en' });
  const file = JSON.stringify(backup);
  for (const secret of [password, cameraSecret, camera.id, address, camera.ciphertext]) {
    assert(!file.includes(secret));
  }

  await assert.rejects(importBackup({ backup, password: randomBytes(16).toString('hex') }), /poškozená/u);
  const changed = Buffer.from(backup.data, 'base64url');
  changed[0] ^= 1;
  await assert.rejects(importBackup({ backup: { ...backup, data: changed.toString('base64url') }, password }), /poškozená/u);
  const restored = await importBackup({ backup: JSON.parse(file), password });
  assert.deepEqual(restored.layout, layout);
  assert.equal(restored.theme, 'dark');
  assert.equal(restored.language, 'en');
  assert.equal(restored.cameras[0].id, camera.id);
  assert.equal(restored.cameras[0].address, address);
  assert.notEqual(restored.cameras[0].ciphertext, camera.ciphertext);
  assert(await cameraPassword(restored.cameras[0]) === cameraSecret);
});
