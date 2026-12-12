import { normalizeLanguage, normalizeTheme } from '../settings-format.mjs';
import { normalizeLayout } from './layout.mjs';

const key = 'kamery.preferences';

function read(name) {
  const value = localStorage.getItem(name);
  try { return JSON.parse(value); } catch { return null; }
}

export function readPreferences() {
  try {
    const saved = read(key);
    const layout = saved?.layout ?? read('kamery.layout');
    return {
      theme: normalizeTheme(saved?.theme ?? read('kamery.theme')),
      language: normalizeLanguage(saved?.language ?? read('kamery.language')),
      layout, widths: layout ? undefined : read('kamery.widths'),
    };
  } catch {
    return { theme: 'system', language: 'system', error: 'Uložené nastavení nelze načíst. Povolte ukládání dat webu a obnovte stránku.' };
  }
}

export function savePreferences(changes) {
  try {
    // Merge edits from other tabs, but commit a restore in a single storage write.
    const { layout, theme, language } = { ...read(key), ...changes };
    const value = JSON.stringify({ layout, theme, language });
    localStorage.setItem(key, value);
    return localStorage.getItem(key) === value;
  } catch {
    return false;
  }
}

export async function restorePreferences(replaceCameras) {
  // The server replaces cameras before returning the decrypted preferences.
  try {
    const probe = 'kamery.storage-check';
    localStorage.setItem(probe, '1');
    try {
      if (localStorage.getItem(probe) !== '1') throw new Error();
    } finally {
      localStorage.removeItem(probe);
    }
  } catch {
    throw new Error('Nastavení nebylo nahrazeno. Povolte ukládání dat webu nebo uvolněte místo a zkuste to znovu.');
  }
  const { cameras, layout, theme, language } = await replaceCameras();
  const preferences = {
    layout: normalizeLayout(cameras.map(camera => camera.id), layout),
    theme: normalizeTheme(theme), language: normalizeLanguage(language),
  };
  return { cameras, preferences: savePreferences(preferences) ? preferences : null };
}
