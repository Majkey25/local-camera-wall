import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { normalizeLayout, moveCamera } from './layout.mjs';
import { CameraWall } from './wall.jsx';
import { session } from './player.js';
import { CameraConflict, applyCameraSave, changedMessage, createApi, expiredMessage, removedMessage, watchCameras } from './session.mjs';
import { Settings } from './settings.jsx';
import { Icon } from './icon.jsx';
import { readPreferences, restorePreferences, savePreferences } from './preferences.mjs';
import { deviceLanguage, translate } from './language.mjs';

const initial = readPreferences();
document.documentElement.dataset.theme = initial.theme;

function refreshCameras() {
  document.dispatchEvent(new Event('camera-changed'));
}

function CameraForm({ camera, current, onReload, onClose, onSave, onRemove, t }) {
  const dialog = useRef(null);
  const [busy, setBusy] = useState(false);
  const [confirmRemoval, setConfirmRemoval] = useState(false);
  const [error, setError] = useState(null);
  const changed = camera && current?.revision !== camera.revision;
  const stale = changed || error instanceof CameraConflict;
  const warning = changed ? (current ? changedMessage : removedMessage) : error?.message;

  useEffect(() => { dialog.current.showModal(); }, []);

  async function submit(action, form) {
    setBusy(true);
    setError(null);
    try {
      await action();
      dialog.current.close();
    } catch (error) {
      setError(error);
      if (error instanceof CameraConflict) refreshCameras();
    } finally {
      form.elements.password.value = '';
      setBusy(false);
    }
  }

  function save(event) {
    event.preventDefault();
    if (busy || stale) return;
    const form = event.currentTarget;
    const fields = new FormData(form);
    const data = { name: fields.get('name').trim(), address: fields.get('address').trim(), username: fields.get('username') };
    if (!camera || fields.get('password')) data.password = fields.get('password');
    void submit(() => onSave(camera, data), form);
  }

  return (
    <dialog ref={dialog} aria-labelledby="form-title" onClose={onClose}
      onCancel={event => { if (busy) event.preventDefault(); }}>
      <form onSubmit={save}>
        <div className="dialog-heading">
          <span className="dialog-mark"><Icon name={camera ? 'pencil' : 'camera'} /></span>
          <h2 id="form-title">{t(camera ? 'Upravit kameru' : 'Přidat kameru')}</h2>
        </div>
        <label>{t('Název')}
          <input name="name" required maxLength={60} defaultValue={camera?.name} autoFocus />
        </label>
        <label>{t('Adresa RTSP')}
          <input name="address" required maxLength={512} spellCheck={false} autoComplete="off" autoCapitalize="off"
            defaultValue={camera?.address} placeholder="rtsp://IP_KAMERY:554/stream1" aria-describedby="address-help" />
        </label>
        <p className="hint" id="address-help">{t('Přihlašovací údaje zadejte do polí níže.')}</p>
        <div className="fields">
          <label>{t('Uživatelské jméno')}
            <input name="username" maxLength={128} defaultValue={camera?.username} autoComplete="off"
              spellCheck={false} autoCapitalize="off" />
          </label>
          <label>{t('Heslo kamery')}
            <input name="password" type="password" maxLength={256} autoComplete="new-password"
              aria-describedby={camera ? 'password-help' : undefined} />
          </label>
        </div>
        {camera && <p className="hint" id="password-help">{t('Prázdné pole ponechá uložené heslo.')}</p>}
        {warning && <p className="alert" role="alert">{t(warning)}</p>}
        <div className="dialog-actions">
          {camera && !stale && <button className="remove-camera" type="button" disabled={busy} onClick={event => {
            if (!confirmRemoval) setConfirmRemoval(true);
            else void submit(() => onRemove(camera), event.currentTarget.form);
          }}>{t(confirmRemoval ? 'Potvrdit odebrání' : 'Odebrat')}</button>}
          <button type="button" disabled={busy} onClick={() => dialog.current.close()}>{t('Zrušit')}</button>
          {stale && current && <button className="primary" type="button" disabled={busy}
            onClick={changed ? () => onReload(current) : refreshCameras}>
            <Icon name="reset" />{t(changed ? 'Načíst kameru znovu' : 'Zkusit znovu')}
          </button>}
          {!stale && <button className="primary" type="submit" disabled={busy}><Icon name="check" />{t('Uložit')}</button>}
        </div>
      </form>
    </dialog>
  );
}

function App() {
  const [expired, setExpired] = useState(false);
  const [api] = useState(() => createApi(session, () => setExpired(true)));
  const [loadError, setLoadError] = useState('');
  const [loading, setLoading] = useState(true);
  const [model, renderModel] = useState(null);
  const latestModel = useRef(null);
  const [editor, setEditor] = useState(null);
  const [settings, setSettings] = useState(false);
  const [theme, setTheme] = useState(initial.theme);
  const [language, setLanguage] = useState(initial.language);
  const [storageError, setStorageError] = useState(initial.error);
  const pendingChanges = useRef(null);
  const [systemLanguage, setSystemLanguage] = useState(() => deviceLanguage(navigator.languages));
  const [error, setError] = useState('');
  const [announcement, setAnnouncement] = useState('');
  const addCamera = useRef(null);
  const openSettings = useRef(null);
  const activeLanguage = language === 'system' ? systemLanguage : language;
  const t = (message, values) => translate(activeLanguage, message, values);

  useLayoutEffect(() => {
    document.documentElement.dataset.theme = theme;
    document.documentElement.lang = activeLanguage;
    document.title = translate(activeLanguage, 'Kamery');
  }, [activeLanguage, theme]);

  useEffect(() => {
    const update = () => setSystemLanguage(deviceLanguage(navigator.languages));
    window.addEventListener('languagechange', update);
    return () => window.removeEventListener('languagechange', update);
  }, []);

  function saveChanges(changes) {
    const preferences = { ...pendingChanges.current, ...changes };
    const saved = savePreferences(preferences);
    pendingChanges.current = saved ? null : preferences;
    setStorageError(saved ? '' : 'Změny platí jen na této kartě. Povolte ukládání dat webu nebo uvolněte místo a zkuste to znovu.');
  }

  function changeTheme(theme) {
    setTheme(theme);
    saveChanges({ theme });
  }

  function changeLanguage(language) {
    setLanguage(language);
    saveChanges({ language });
  }

  function setModel(next) {
    // Both saves and background reads can finish before React renders the next model.
    latestModel.current = next;
    renderModel(next);
  }

  function updateCameras(cameras) {
    const current = latestModel.current;
    if (current?.cameras === cameras) return;
    const ids = cameras.map(camera => camera.id);
    const sameTiles = current && current.layout.order.length === ids.length && current.layout.order.every(id => ids.includes(id));
    const layout = sameTiles ? current.layout : normalizeLayout(ids, current?.layout ?? initial.layout, initial.widths);
    // Only explicit layout edits may replace the order saved by another tab.
    setModel({ cameras, layout });
  }

  useEffect(() => {
    if (!session || expired || loadError) return;
    return watchCameras(document, api, cameras => {
      updateCameras(cameras);
      setLoading(false);
    }, setLoadError, () => latestModel.current?.cameras);
  }, [api, expired, loadError]);

  const layout = model?.layout;

  function changeLayout(layout) {
    setModel({ cameras: latestModel.current.cameras, layout });
    saveChanges({ layout });
  }

  async function saveCamera(previous, fields) {
    const { camera } = previous ? await api(`/cameras/${previous.id}`, 'PUT', fields, previous.revision)
      : await api('/cameras', 'POST', fields);
    updateCameras(applyCameraSave(latestModel.current.cameras, previous, camera));
  }

  async function removeCamera(camera) {
    await api(`/cameras/${camera.id}`, 'DELETE', undefined, camera.revision);
    // A restore can bring back the same ID while the delete response is in flight.
    updateCameras(latestModel.current.cameras.filter(item => item.id !== camera.id || item.revision !== camera.revision));
  }

  function changePosition(camera, position) {
    const next = moveCamera(layout.order, camera.id, position);
    if (next === layout.order) return;
    changeLayout({ ...layout, order: next });
    setAnnouncement(t('{name}, pozice {position} z {total}.', { name: camera.name, position: position + 1, total: next.length }));
  }

  function changeSize(camera, size) {
    if ((layout.sizes[camera.id] ?? 1) === size) return;
    const sizes = { ...layout.sizes };
    if (size === 1) delete sizes[camera.id];
    else sizes[camera.id] = size;
    changeLayout({ ...layout, sizes });
    setAnnouncement(t('Změněna velikost záběru {name}.', { name: camera.name }));
  }

  function reset() {
    changeLayout(normalizeLayout(model.cameras.map(camera => camera.id), null));
    setAnnouncement(t('Rozložení obnoveno.'));
  }

  async function restoreSettings(backup) {
    const { cameras, preferences } = await restorePreferences(() => api('/settings/import', 'POST', backup));
    if (!preferences) {
      setModel({ cameras, layout: normalizeLayout(cameras.map(camera => camera.id), layout) });
      throw new Error('Kamery byly nahrazeny. Rozložení, vzhled a jazyk se nepodařilo uložit. Povolte ukládání dat webu nebo uvolněte místo a opakujte import.');
    }
    pendingChanges.current = null;
    setStorageError('');
    setModel({ cameras, layout: preferences.layout });
    setTheme(preferences.theme);
    setLanguage(preferences.language);
  }

  const changed = model && (Object.keys(layout.sizes).length > 0
    || model.cameras.some((camera, index) => camera.id !== layout.order[index]));
  const ready = model && !expired && !loading && !loadError;
  const hasCameras = ready && model.cameras.length > 0;
  return (
    <>
      <header className="toolbar">
        <div className="toolbar-title">
          <span className="brand-mark"><Icon name="layout" /></span>
          <h1>{t('Kamery')}</h1>
        </div>
        {ready && <div className="toolbar-actions">
          {(model.cameras.length > 1 || changed) && <button type="button" onClick={reset} disabled={!changed}>
            <Icon name="reset" />{t('Resetovat rozložení')}
          </button>}
          {hasCameras && <button className="primary" type="button" ref={addCamera}
            onClick={() => setEditor({ camera: null })}><Icon name="plus" />{t('Přidat kameru')}</button>}
          <button className="toolbar-settings" type="button" ref={openSettings}
            aria-label={t('Nastavení')} title={t('Nastavení')} onClick={() => setSettings(true)}>
            <Icon name="settings" /><span>{t('Nastavení')}</span>
          </button>
        </div>}
      </header>
      <main className="feed">
        {!session && <p className="page-message" role="status">{t('Otevřete aplikaci pomocí souboru start.cmd.')}</p>}
        {expired && <p className="page-message alert" role="alert">{t(expiredMessage)}</p>}
        {!expired && loadError && <div className="empty-wall">
          <p role="alert">{t(loadError)}</p>
          <button type="button" className="primary" onClick={() => { setLoading(true); setLoadError(''); }}>
            <Icon name="reset" />{t('Zkusit znovu')}
          </button>
        </div>}
        {session && !expired && loading && !loadError && <p className="page-message" role="status">{t('Načítám kamery…')}</p>}
        {error && <p className="page-message alert" role="alert">{t(error)}</p>}
        {!settings && storageError && <p className="page-message alert" role="alert">{t(storageError)}</p>}
        {ready && !hasCameras && <section className="empty-wall" aria-labelledby="empty-title">
          <span className="dialog-mark"><Icon name="camera" /></span>
          <h2 id="empty-title">{t('Přidejte první kameru.')}</h2>
          <button className="primary" type="button" ref={addCamera}
            onClick={() => setEditor({ camera: null })}><Icon name="plus" />{t('Přidat kameru')}</button>
        </section>}
        {hasCameras && <CameraWall cameras={model.cameras} layout={layout} t={t}
          onMove={changePosition} onResize={changeSize} onEdit={camera => setEditor({ camera })} onError={setError} />}
        <p className="visually-hidden" role="status">{announcement}</p>
      </main>
      {!expired && editor && <CameraForm key={editor.camera?.revision} camera={editor.camera}
        current={model.cameras.find(item => item.id === editor.camera?.id)} onReload={camera => setEditor({ camera })}
        onSave={saveCamera} onRemove={removeCamera} t={t}
        onClose={() => {
          setEditor(null);
          if (!document.activeElement || document.activeElement === document.body) addCamera.current?.focus();
        }} />}
      {!expired && settings && <Settings theme={theme} onTheme={changeTheme} language={language} onLanguage={changeLanguage}
        t={t} onImport={restoreSettings} storageError={storageError}
        onExport={password => api('/settings/export', 'POST', { password, layout, theme, language })}
        onClose={() => { setSettings(false); openSettings.current?.focus(); }} />}
    </>
  );
}

createRoot(document.getElementById('root')).render(<App />);
