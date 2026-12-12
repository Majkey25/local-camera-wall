import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readPreferences, restorePreferences, savePreferences } from '../web/preferences.mjs';

function mockStorage(t) {
  const data = new Map();
  const storage = {
    getItem: key => data.get(key) ?? null,
    setItem: (key, value) => data.set(key, value),
    removeItem: key => data.delete(key),
  };
  const previous = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: storage });
  t.after(() => {
    if (previous) Object.defineProperty(globalThis, 'localStorage', previous);
    else delete globalThis.localStorage;
  });
  return storage;
}

const original = { layout: { order: ['a'], sizes: { a: 0.75 } }, theme: 'light', language: 'en' };
const restored = { layout: { order: ['b'], sizes: {} }, theme: 'dark', language: 'cs' };
const cameras = [{ id: 'b', name: 'Example' }];

test('individual edits preserve older settings and other saved changes', t => {
  const storage = mockStorage(t);
  storage.setItem('kamery.widths', JSON.stringify(['a']));
  assert.deepEqual(readPreferences().widths, ['a']);
  for (const [name, value] of Object.entries(original)) storage.setItem(`kamery.${name}`, JSON.stringify(value));
  assert.equal(savePreferences({ theme: 'dark' }), true);
  assert.equal(savePreferences({ language: 'cs' }), true);
  const { theme, language, layout } = readPreferences();
  assert.deepEqual({ theme, language, layout }, { ...original, theme: 'dark', language: 'cs' });
});

test('a blocked or full store prevents camera replacement and reports failed edits', async t => {
  const storage = mockStorage(t);
  const denied = () => { throw new DOMException('Denied', 'SecurityError'); };
  const full = () => { throw new DOMException('Full', 'QuotaExceededError'); };
  let replacements = 0;
  for (const failure of [{ getItem: denied }, { setItem: full }, { setItem: () => {} }]) {
    const previous = { ...storage };
    Object.assign(storage, failure);
    if (failure.getItem) assert.ok(readPreferences().error);
    assert.equal(savePreferences(original), false);
    await assert.rejects(restorePreferences(() => { replacements++; }), /Nastavení nebylo nahrazeno/u);
    Object.assign(storage, previous);
  }
  assert.equal(replacements, 0);
});

test('a failed restore preserves every preference, including after the server replaced cameras', async t => {
  const storage = mockStorage(t);
  assert.equal(savePreferences(original), true);
  const previous = readPreferences();
  await assert.rejects(restorePreferences(async () => { throw new Error('Invalid backup'); }), /Invalid backup/u);
  assert.deepEqual(readPreferences(), previous);

  const write = storage.setItem;
  const result = await restorePreferences(async () => {
    storage.setItem = (key, value) => {
      if (value.includes('"cs"')) throw new DOMException('Full', 'QuotaExceededError');
      write(key, value);
    };
    return { cameras, ...restored };
  });
  assert.deepEqual(result, { cameras, preferences: null });
  assert.deepEqual(readPreferences(), previous);

  storage.setItem = write;
  assert.deepEqual(await restorePreferences(async () => ({ cameras, ...restored })), { cameras, preferences: restored });
  const { layout, theme, language } = readPreferences();
  assert.deepEqual({ layout, theme, language }, restored);
});
