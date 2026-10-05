// Pilotage de Project OS pour l'audit UX (lecture seule sur le dépôt ; tout est écrit sous $SP/gen/ux).
const { createRequire } = require('node:module');
const { mkdirSync, writeFileSync, appendFileSync } = require('node:fs');
const { join } = require('node:path');

const SP = process.env.POS_UX_DIR || require('node:path').resolve(__dirname, '..', 'travail'); // dossier de travail de l'audit (captures, textes) ; à adapter
const WT = join(SP, 'ux-wt');
const UX = join(SP, 'gen/ux');
const CAP = join(UX, 'captures');
const TXT = join(UX, 'tmp/text');
const SBX = join(UX, 'tmp/sbx');
mkdirSync(CAP, { recursive: true });
mkdirSync(TXT, { recursive: true });
mkdirSync(join(SBX, 'userData'), { recursive: true });
mkdirSync(join(SBX, 'workspaces'), { recursive: true });

const req = createRequire(join(WT, 'package.json'));
const { _electron: electron } = req('@playwright/test');

const LOG = join(UX, 'tmp/tour.log');
function log(...a) {
  const line = a.map((x) => (typeof x === 'string' ? x : JSON.stringify(x))).join(' ');
  console.log(line);
  appendFileSync(LOG, line + '\n');
}

async function launch(size = [1280, 800]) {
  const app = await electron.launch({
    args: ['--no-sandbox', join(WT, 'dist/main/main.js')],
    cwd: WT,
    env: { ...process.env, PROJECT_OS_USER_DATA: join(SBX, 'userData'), PROJECT_OS_WORKSPACES_DIR: join(SBX, 'workspaces') },
  });
  const page = await app.firstWindow();
  page.on('pageerror', (e) => log('[renderer error]', String(e)));
  await page.waitForLoadState('domcontentloaded');
  await resize(app, page, size);
  return { app, page };
}

async function resize(app, page, [w, h]) {
  await app.evaluate(({ BrowserWindow }, [w, h]) => {
    const win = BrowserWindow.getAllWindows()[0];
    win.setContentSize(w, h);
  }, [w, h]);
  await page.waitForTimeout(400);
}

async function shot(page, name, opts = {}) {
  await page.waitForTimeout(opts.wait ?? 350);
  await page.screenshot({
    path: join(CAP, `${name}.png`),
    fullPage: false,
    ...(opts.hideToasts ? { style: '.toasts { visibility: hidden !important; }' } : {}),
  });
  // Texte visible de l'écran (pour citer mot pour mot).
  try {
    const text = await page.evaluate(() => document.body.innerText);
    writeFileSync(join(TXT, `${name}.txt`), text);
  } catch {}
  log('capture', name);
}

async function fullShot(page, name) {
  // Capture de toute la hauteur de la zone de contenu (défilement interne .content).
  await page.waitForTimeout(300);
  const h = await page.evaluate(() => {
    const c = document.querySelector('.content');
    return c ? c.scrollHeight : document.body.scrollHeight;
  });
  log('hauteur contenu', name, h);
  return h;
}

async function step(name, fn) {
  try {
    await fn();
    log('OK', name);
  } catch (e) {
    log('ÉCHEC', name, String(e && e.message ? e.message.split('\n')[0] : e));
  }
}

module.exports = { SP, WT, UX, CAP, TXT, SBX, launch, resize, shot, fullShot, step, log };
