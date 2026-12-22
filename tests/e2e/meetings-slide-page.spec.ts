/**
 * SCR-E5a (D-42) — essai de faisabilité : une page d'un PDF produit par LibreOffice (copie de `note.pptx`) est rendue
 * par pdf.js en image fixe (canvas → JPEG en `data:`) dans une fenêtre Electron durcie comme la fenêtre principale
 * (mêmes `webPreferences`, session à part depuis D-396 qui limite celle de l'application à ses propres fichiers) et sous la politique de contenu EXACTE de `src/renderer/index.html`
 * (forme de production : sans la source de développement), servie par `app:` avec la règle de contenu de l'interface (SAP-11).
 * Le composant d'essai n'étant branché nulle part dans l'application, la page d'essai est construite ici (Vite) puis ouverte dans l'application réelle.
 * Résultat écrit dans `test-results/essai-pdfjs.json` ; captures dans `test-results/screens/`.
 * UC couvert : UC-30 (essai seulement).
 */
import { expect, test } from '@playwright/test';
import { execFileSync } from 'node:child_process';
import { copyFileSync, mkdirSync, readFileSync, readdirSync, statSync, symlinkSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { build } from 'vite';
import { INTERFACE_CSP, INTERFACE_SCHEME } from '../../src/main/interface-protocol';
import { CONVERTER_ENV, convertFile, locateConverter } from '../../src/backend/modules/documents/converter';
import { exigerLibreOffice } from '../helpers/exigence-composants.mjs';
import { launch, sandbox, shot } from './app';

const repo = resolve('.');

/**
 * LibreOffice du poste (`soffice` du PATH : soffice.com puis soffice.exe sous Windows). Exigé par la seconde passe de la
 * recette Windows (PROJECT_OS_REQUIRE_LIBREOFFICE=1, `scripts/windows/parcours-libreoffice.mjs`) : absent, le parcours
 * échoue au lieu de s'ignorer (`tests/helpers/exigence-composants.mts`).
 */
function hasSoffice(): boolean {
  let present = true;
  try {
    // 2 min : même borne que le contrôle de version de l'installation (premier lancement sous Windows, profil créé).
    execFileSync('soffice', ['--version'], { stdio: 'ignore', timeout: 120_000 });
  } catch {
    present = false;
  }
  return annoterLibreOffice(exigerLibreOffice(present, 'soffice --version en échec ou introuvable dans le PATH'));
}

/**
 * LibreOffice trouvé pendant un parcours : annotation « libreoffice » relue par la seconde passe (`controlerRapport` de
 * `scripts/windows/parcours-libreoffice-plan.mjs` : un parcours à branche joué sans elle est refusé, la branche « sans
 * LibreOffice » ne passant plus pour une preuve). Appelée pendant un parcours seulement (test.info()).
 */
function annoterLibreOffice(present: boolean): boolean {
  if (present) test.info().annotations.push({ type: 'libreoffice', description: 'LibreOffice trouvé par hasSoffice()' });
  return present;
}

/**
 * PDF d'essai produit COMME LE PRODUIT le fait (D-228) : LibreOffice retenu par sa recherche (`locateConverter`, sans
 * `PROJECT_OS_CONVERTER` : `soffice.exe` puis `soffice.com` de chaque dossier du PATH sous Windows, puis Program Files),
 * conversion par `convertFile` (copie isolée, profil jetable désigné par `pathToFileURL(…).href`, délai borné, lancement
 * sans interpréteur de commandes). Avant : `soffice` du PATH (soffice.com sous Windows) et `file://${profil}`, adresse mal
 * formée sous Windows (`file://C:\…`).
 */
async function pdfParLeProduit(source: string): Promise<Buffer> {
  const saved = process.env[CONVERTER_ENV];
  delete process.env[CONVERTER_ENV];
  try {
    const exe = locateConverter().path;
    if (!exe) throw new Error('LibreOffice introuvable par la recherche du produit (PATH, chemins usuels) alors que « soffice --version » répond.');
    return await convertFile(exe, source, 'pdf', 'PDF d’essai de la diapositive');
  } finally {
    if (saved !== undefined) process.env[CONVERTER_ENV] = saved;
  }
}

test('pdf.js rend une page de diapositive en JPEG sous la politique de contenu actuelle', async () => {
  test.skip(!hasSoffice(), 'LibreOffice (soffice) absent : pas de PDF d’essai produit par le convertisseur facultatif.');
  const s = sandbox();

  // 1. PDF d'essai produit par LibreOffice, comme le produit le lance.
  const pdf = await pdfParLeProduit(join(repo, 'tests/fixtures/formats/presentation/note.pptx'));
  expect(pdf.subarray(0, 5).toString('latin1')).toBe('%PDF-');
  writeFileSync(join(s.root, 'note.pdf'), pdf);

  // 2. Page d'essai : politique de contenu de production copiée de index.html, entrée minimale, construite par Vite.
  const src = join(s.root, 'essai-src');
  const out = join(s.root, 'essai-out');
  mkdirSync(src, { recursive: true });
  // Jonction sous Windows (aucun droit requis, contrairement à un lien symbolique « dir » : EPERM sous un compte standard
  // sans mode développeur) ; le type est ignoré ailleurs (lien symbolique, comme avant).
  symlinkSync(join(repo, 'node_modules'), join(src, 'node_modules'), 'junction');
  const csp = /content="(default-src[^"]*)"/.exec(readFileSync(join(repo, 'src/renderer/index.html'), 'utf8'))?.[1];
  if (!csp?.includes(' ws://localhost:5173')) throw new Error('Politique de contenu introuvable dans index.html.');
  const prodCsp = csp.replace(' ws://localhost:5173', '');
  writeFileSync(join(src, 'index.html'), `<!doctype html><html lang="fr"><head><meta charset="UTF-8"><meta http-equiv="Content-Security-Policy" content="${prodCsp}"><title>Essai pdf.js</title></head><body style="margin:0;background:#222"><div id="root"></div><script type="module" src="./entry.ts"></script></body></html>`);
  writeFileSync(
    join(src, 'entry.ts'),
    `import { createElement } from 'react';
import { createRoot } from 'react-dom/client';
import { SlidePage, renderSlide } from ${JSON.stringify(join(repo, 'src/renderer/components/viewer/SlidePage.tsx'))};
const bytes = (b64: string) => Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
(globalThis as any).essai = {
  render: (b64: string, page: number) => renderSlide(bytes(b64), page, 1280),
  show: (b64: string, page: number) => createRoot(document.getElementById('root')!).render(createElement(SlidePage, { pdf: bytes(b64), pageNumber: page })),
  // Pixels sombres de l'image rendue : une image blanche ne prouve rien.
  dark: (url: string) => new Promise<number>((ok) => { const i = new Image(); i.onload = () => { const c = document.createElement('canvas'); c.width = i.width; c.height = i.height; const x = c.getContext('2d')!; x.drawImage(i, 0, 0); const d = x.getImageData(0, 0, c.width, c.height).data; let n = 0; for (let k = 0; k < d.length; k += 4) if ((d[k] ?? 255) < 100) n++; ok(n); }; i.src = url; }),
};`,
  );
  await build({ root: src, base: './', logLevel: 'error', configFile: false, resolve: { dedupe: ['react', 'react-dom'] }, build: { outDir: out, emptyOutDir: true, target: 'chrome130', chunkSizeWarningLimit: 3000 } });
  const files = (d: string): string[] => readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? files(join(d, e.name)) : [join(d, e.name)]));
  const sizes = files(out).map((f) => ({ file: f.slice(out.length + 1), bytes: statSync(f).size }));

  // 3. Fenêtre durcie comme `createWindow()` de `main.ts`, dans l'application réelle.
  const { app } = await launch(s);
  try {
    // D-453 : la page d'essai, construite dans le dossier temporaire, est refusée par la session de l'application depuis
    // D-396 (SEC-N01, vérifié en fin de parcours) ; elle s'ouvre dans une session à part, en mémoire, avec les mêmes
    // `webPreferences` et la même politique de contenu (recette Windows du 17/12 : ERR_BLOCKED_BY_CLIENT). Servie par le
    // protocole de l'interface depuis SAP-11 : le fil de travail de pdf.js y reçoit la même règle de contenu que dans le produit.
    const opened = app.waitForEvent('window');
    await app.evaluate(async ({ BrowserWindow, session }, [dir, scheme, regle]) => {
      const { readFileSync: lire } = process.getBuiltinModule('node:fs');
      session.fromPartition('essai-pdfjs').protocol.handle(scheme, (request) => {
        const chemin = new URL(request.url).pathname;
        const type = chemin.endsWith('.html') ? 'text/html; charset=utf-8' : chemin.endsWith('.css') ? 'text/css' : 'text/javascript';
        return new Response(new Uint8Array(lire(dir + chemin)), { headers: { 'content-type': type, 'content-security-policy': regle, 'x-content-type-options': 'nosniff' } });
      });
      const w = new BrowserWindow({ width: 1400, height: 860, show: true, webPreferences: { partition: 'essai-pdfjs', contextIsolation: true, sandbox: true, nodeIntegration: false, webSecurity: true, navigateOnDragDrop: false, safeDialogs: true } });
      await w.loadURL(`${scheme}://essai/index.html`);
    }, [out, INTERFACE_SCHEME, INTERFACE_CSP] as const);
    const page = await opened;
    await page.waitForLoadState('domcontentloaded');
    const problems: string[] = [];
    page.on('console', (m) => {
      if (['error', 'warning'].includes(m.type())) problems.push(`${m.type()}: ${m.text()}`);
    });
    page.on('pageerror', (e) => problems.push(`pageerror: ${e.message}`));
    await page.waitForFunction(() => 'essai' in globalThis);

    const b64 = pdf.toString('base64');
    type Run = { page: number; ms: number; mode: string; width: number; height: number; jpegBytes: number; darkPixels: number; head: string };
    const runs: Run[] = [];
    // Page 1 : témoin (la maquette `note.pptx` donne une page 1 vide, même pour poppler) ; page 2 : tableau, polices intégrées.
    for (const n of [1, 2, 2, 2, 2]) {
      runs.push(
        await page.evaluate(
          async ([b, num]) => {
            const e = (globalThis as unknown as { essai: { render: (x: string, n: number) => Promise<{ dataUrl: string; ms: number; mode: string; width: number; height: number }>; dark: (u: string) => Promise<number> } }).essai;
            const r = await e.render(b as string, num as number);
            return { page: num as number, ms: r.ms, mode: r.mode, width: r.width, height: r.height, jpegBytes: Math.round((r.dataUrl.length - r.dataUrl.indexOf(',') - 1) * 0.75), darkPixels: await e.dark(r.dataUrl), head: r.dataUrl.slice(0, 23) };
          },
          [b64, n] as const,
        ),
      );
    }
    await page.evaluate((b) => (globalThis as unknown as { essai: { show: (x: string, n: number) => void } }).essai.show(b, 2), b64);
    const img = page.getByRole('img', { name: 'Diapositive 2' });
    await expect(img).toBeVisible({ timeout: 30_000 });
    await shot(page, 'essai-pdfjs-diapositive');
    const naturalWidth = await img.evaluate((e) => (e as unknown as { naturalWidth: number }).naturalWidth);
    const imgSrc = await img.getAttribute('src');
    mkdirSync('test-results/screens', { recursive: true });
    if (imgSrc) writeFileSync('test-results/screens/essai-pdfjs-diapositive-2-1280.jpg', Buffer.from(imgSrc.slice(imgSrc.indexOf(',') + 1), 'base64'));
    copyFileSync(join(s.root, 'note.pdf'), 'test-results/essai-pdfjs-note.pdf');
    writeFileSync('test-results/essai-pdfjs.json', JSON.stringify({ csp: prodCsp, runs, naturalWidth, bundle: sizes, problems }, null, 2));

    for (const r of runs) {
      expect(r.head).toBe('data:image/jpeg;base64,');
      expect(r.width).toBe(1280);
      expect(r.mode).toBe('worker');
      if (r.page === 2) expect(r.darkPixels).toBeGreaterThan(2_000);
    }
    expect(problems).toEqual([]);
    expect(naturalWidth).toBe(1280);
    // Refus de la session de l'application, vérifié après coup : une seconde fenêtre ouverte plus tôt pouvait être prise
    // pour la page d'essai (« Target page closed » sous Windows, run 50176895400).
    const refus = await app.evaluate(async ({ BrowserWindow }, html) => {
      const w = new BrowserWindow({ width: 400, height: 300, show: false, webPreferences: { contextIsolation: true, sandbox: true, nodeIntegration: false, webSecurity: true } });
      try {
        await w.loadFile(html);
        return 'chargée';
      } catch (e) {
        return e instanceof Error ? e.message : String(e);
      } finally {
        w.destroy();
      }
    }, join(out, 'index.html'));
    expect(refus, 'page hors du dossier de l’interface refusée par la session de l’application (D-396)').toContain('ERR_BLOCKED_BY_CLIENT');
  } finally {
    await app.close();
  }
});
