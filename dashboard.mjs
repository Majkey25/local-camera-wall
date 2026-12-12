import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { deviceLanguage, translate } from './web/language.mjs';
import { storageErrorPath } from './web/session.mjs';

const html = 'text/html; charset=utf-8';
const javascript = 'text/javascript; charset=utf-8';
const files = [
  ['/', 'public/index.html', html],
  ['/style.css', 'public/style.css', 'text/css; charset=utf-8'],
  ['/startup.js', 'public/startup.js', javascript],
  ['/app.js', '.runtime/app.js', javascript],
];

function errorPage(request, status) {
  const languages = (request.headers['accept-language'] ?? '').split(',').map(tag => tag.trim().split(';')[0]);
  const language = deviceLanguage(languages);
  const title = translate(language, 'Kamery');
  let message = 'Kamery se nepodařilo spustit. Zkontrolujte chybu v okně aplikace a znovu spusťte start.cmd.';
  if (request.url === storageErrorPath) {
    message = 'Relaci se nepodařilo otevřít. Povolte ukládání dat webu nebo uvolněte místo a znovu spusťte start.cmd.';
  } else if (request.url === '/load-error') {
    message = 'Rozhraní se nepodařilo načíst. V okně aplikace stiskněte Ctrl+C a znovu spusťte start.cmd.';
  }
  const body = `<!doctype html>
<html lang="${language}"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="color-scheme" content="light dark">
<title>${title}</title>${status === 503 ? '' : '<link rel="stylesheet" href="/style.css">'}
<header class="toolbar"><h1>${title}</h1></header>
<main class="feed"><p class="page-message alert" role="alert">${translate(language, message)}</p></main></html>`;
  return { status, body, type: html };
}

export async function loadDashboard(root) {
  // A second launch can rebuild app.js while this process is serving a tab.
  const assets = new Map(await Promise.all(files.map(async ([url, file, type]) => {
    const body = await readFile(join(root, file), 'utf8').catch(() => '');
    if (!body.trim()) throw new Error(`Soubor ${file} nelze načíst nebo je prázdný. Zkontrolujte instalaci a spusťte start.cmd.`);
    return [url, { status: 200, body, type }];
  })));
  const startup = Promise.withResolvers();
  return {
    finishStartup: startup.resolve,
    async get(request) {
      const { url } = request;
      if (url === storageErrorPath || url === '/load-error') return errorPage(request, 200);
      const asset = assets.get(url);
      if (url === '/style.css') return asset;
      if (!asset && url !== '/video-rtc.js') return { status: 404, body: { error: 'Stránka neexistuje.' } };
      // Restored tabs can arrive as soon as the server reserves the port.
      const player = await startup.promise;
      if (!player) return errorPage(request, 503);
      return asset ?? { status: 200, body: player, type: javascript };
    },
  };
}
