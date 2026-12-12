export const storageErrorPath = '/session-storage';
export const videoStoppedCode = 4001;
export const expiredMessage = 'Platnost relace vypršela. Znovu otevřete Kamery pomocí souboru start.cmd.';
const unavailableMessage = 'Aplikace Kamery neodpovídá. Zkontrolujte, zda běží, nebo ji spusťte pomocí souboru start.cmd.';
const sessionName = 'kamery.session';

class UnavailableError extends Error {}

function validSession(value) {
  return typeof value === 'string' && /^[a-f0-9]{64}$/u.test(value);
}

export function pairingScript(sessionKey) {
  if (!validSession(sessionKey)) throw new TypeError('Invalid session key.');
  // A browser can silently ignore the write and leave an earlier session in place.
  return `let paired = false;
try {
  sessionStorage.setItem('${sessionName}', '${sessionKey}');
  paired = sessionStorage.getItem('${sessionName}') === '${sessionKey}';
} catch {}
location.replace(paired ? '/' : '${storageErrorPath}');`;
}

export function readSession(page) {
  try {
    const session = page.sessionStorage.getItem(sessionName);
    return validSession(session) ? session : null;
  } catch {
    page.location.replace(storageErrorPath);
    return null;
  }
}

export function createApi(session, onExpired) {
  return async function api(path = '/cameras', method = 'GET', body) {
    let response;
    try {
      response = await fetch(`/api${path}`, {
        method,
        headers: { Authorization: `Bearer ${session}`, ...(body ? { 'Content-Type': 'application/json' } : {}) },
        body: body ? JSON.stringify(body) : undefined,
        redirect: 'error',
        signal: method === 'GET' ? AbortSignal.timeout(5000) : undefined,
      });
      if (response.ok) return await response.json();
    } catch {
      throw new UnavailableError(unavailableMessage);
    }
    if (response.status === 401) {
      onExpired();
      throw new Error(expiredMessage);
    }
    const data = await response.json().catch(() => ({ error: unavailableMessage }));
    const RequestError = response.status >= 500 ? UnavailableError : Error;
    throw new RequestError(data?.error || 'Akci se nepodařilo dokončit.');
  };
}

function sameView(old, camera) {
  return old.name === camera.name && old.address === camera.address && old.username === camera.username;
}

export function applyCameraSave(cameras, previous, saved) {
  const index = cameras.findIndex(camera => camera.id === saved.id);
  if (!previous) return index < 0 ? [...cameras, saved] : cameras;
  if (index < 0) return cameras;
  // A refresh may have applied the edit already. A password-only save still needs a new player.
  const current = cameras[index];
  return current !== previous && sameView(current, saved) ? cameras : cameras.with(index, saved);
}

function reconcileCameras(current, cameras) {
  if (!Array.isArray(cameras)) throw new UnavailableError(unavailableMessage);
  const previous = new Map(current?.map(camera => [camera.id, camera]));
  const seen = new Set();
  const next = cameras.map(camera => {
    if (typeof camera?.id !== 'string' || !camera.id || seen.has(camera.id)
      || typeof camera.name !== 'string' || typeof camera.address !== 'string' || typeof camera.username !== 'string') {
      throw new UnavailableError(unavailableMessage);
    }
    seen.add(camera.id);
    // Stream uses camera identity to decide when to replace its player.
    const old = previous.get(camera.id);
    return old && sameView(old, camera) ? old : camera;
  });
  return current?.length === next.length && next.every((camera, i) => camera === current[i]) ? current : next;
}

export function watchCameras(page, api, onReady, onFailure, getCameras = () => null) {
  const controller = new AbortController();
  let inFlight;
  let retryOnLive = false;
  async function check(event) {
    if (event?.type === 'visibilitychange' && page.hidden) return;
    if (inFlight) {
      // Failed handshakes already retry with backoff. A tab or source change may happen only once.
      if (event.type !== 'handshake-failed') inFlight.changed = true;
      return;
    }
    inFlight = { changed: false, played: false };
    const current = getCameras();
    let next;
    try {
      next = reconcileCameras(current, (await api())?.cameras);
    } catch (error) {
      if (controller.signal.aborted) return;
      if (!event || !(error instanceof UnavailableError)) {
        controller.abort();
        onFailure(error.message);
        return;
      }
    }
    if (controller.signal.aborted) return;
    const { changed, played } = inFlight;
    inFlight = null;
    retryOnLive = !next;
    // The response can predate a source change, local save or import.
    if (changed || current !== getCameras() || (retryOnLive && played)) return check(event);
    if (next) onReady(next);
  }
  // A replacement may reconnect successfully after its list request failed.
  page.addEventListener('playback', event => {
    if (event.detail !== 'live') return;
    if (inFlight) inFlight.played = true;
    else if (retryOnLive) void check(event);
  }, { capture: true, signal: controller.signal });
  for (const type of ['handshake-failed', 'camera-disconnected', 'visibilitychange']) {
    page.addEventListener(type, check, { signal: controller.signal });
  }
  void check();
  return () => controller.abort();
}
