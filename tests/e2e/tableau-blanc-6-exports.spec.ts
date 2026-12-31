/**
 * TABLEAU-BLANC TB-6 (UC-27) — exports du tableau blanc sur le produit construit, par les chemins des schémas (aucun code de
 * rendu nouveau) :
 * - SVG écrit par le service, relu (octets égaux au SVG du noyau) ;
 * - PNG dessiné dans la fenêtre, contrôlé par le service, relu (signature, dimensions, pixels non uniformes) ;
 * - PDF par l'impression réelle, relu par `pdfjs-dist` : chaque ligne de note au moins deux fois (figure, puis plan), plus de
 *   dix chemins, les tracés au crayon dits par le plan ;
 * - `.vsdx` : aucun bouton à l'écran ; refus nommé du service ;
 * - TB-D11 (réemploi) : (i) un tableau blanc de deux notes éloignées de 17 000 points → PNG réduit par `pngScaleFor`, phrase
 *   `PNG_REDUCED` affichée ; (ii) le pire cas de taille (`worstCaseSvgWhiteboard`, SVG de 34 Mio) → SVG écrit et relu, PNG
 *   réduit relu **ou** refus dit (`PNG_TOO_LARGE` ou message du service), impression refusée au-delà de 20 Mio ; la fenêtre
 *   répond encore après chaque geste ;
 * - aucune requête hors du poste, aucune violation de la politique de contenu, aucune erreur de console.
 */
import { expect, test, type ElectronApplication, type Page } from '@playwright/test';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { inflateSync } from 'node:zlib';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import { DIAGRAM_PNG_LIMITS, diagramSvg, pngScaleFor, pngSize, type AnyDiagramModel } from '../../src/core/diagrams';
import { EXPORT_NOTE_LINES, exportWhiteboard, FAR_APART, farApartWhiteboard } from '../fixtures/tableau-blanc/exports';
import { worstCaseSvgWhiteboard } from '../fixtures/tableau-blanc/models';
import { launch, sandbox } from './app';
import { ongletProjet } from './helpers/onglets-projet';
import { nouveauProjet } from './helpers/espaces';
import { exporterSchema, pdfSurUnePageA4, menuExporter } from './helpers/schemas';

async function api<T>(page: Page, method: string, params: unknown): Promise<T> {
  return page.evaluate(
    async ({ method, params }) => {
      const b = (globalThis as unknown as { projectOs: ProjectOsBridge }).projectOs;
      const r = await b.invoke(method as never, params as never);
      if (!r.ok) throw new Error(`${r.error.code} ${r.error.message}`);
      return r.data as never;
    },
    { method, params },
  ) as Promise<T>;
}
/** Appel du service dont on attend le refus : rend son message (ou `null` s'il a réussi). */
async function apiRefusal(page: Page, method: string, params: unknown): Promise<string | null> {
  return page.evaluate(
    async ({ method, params }) => {
      const b = (globalThis as unknown as { projectOs: ProjectOsBridge }).projectOs;
      const r = await b.invoke(method as never, params as never);
      return r.ok ? null : `${r.error.code} ${r.error.message}`;
    },
    { method, params },
  );
}
const saveDialogTo = (app: ElectronApplication, filePath: string) =>
  app.evaluate(({ dialog }, target) => {
    dialog.showSaveDialog = async () => ({ canceled: false, filePath: target });
  }, filePath);
type Reading = { title: string; version: number; content: AnyDiagramModel };

/** Texte et nombre de tracés de toutes les pages d'un PDF, lus par pdfjs-dist (comme `schemas-t4-exports`). */
async function pdfContent(file: string): Promise<{ pages: number; text: string; paths: number }> {
  const pdfjs = (await import('pdfjs-dist/legacy/build/pdf.mjs')) as any;
  const doc = await pdfjs.getDocument({ data: new Uint8Array(readFileSync(file)), useSystemFonts: true, isEvalSupported: false }).promise;
  let text = '';
  let paths = 0;
  for (let n = 1; n <= doc.numPages; n++) {
    const page = await doc.getPage(n);
    text += `${(await page.getTextContent()).items.map((i: { str?: string }) => i.str ?? '').join(' ')}\n`;
    const ops = await page.getOperatorList();
    paths += ops.fnArray.filter((f: number) => f === pdfjs.OPS.constructPath).length;
  }
  return { pages: doc.numPages, text: text.replace(/\s+/g, ' '), paths };
}

/** En-tête d'un PNG relu : signature, `IHDR`, dimensions, `IEND` ; pixels décompressés non uniformes. */
function readPng(file: string): { width: number; height: number; colors: number } {
  const png = readFileSync(file);
  expect([...png.subarray(0, 8)]).toEqual([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  expect(png.subarray(12, 16).toString('latin1')).toBe('IHDR');
  expect(png.subarray(png.length - 8, png.length - 4).toString('latin1')).toBe('IEND');
  const width = png.readUInt32BE(16);
  const height = png.readUInt32BE(20);
  const idat: Buffer[] = [];
  for (let at = 8; at < png.length; ) {
    const length = png.readUInt32BE(at);
    if (png.subarray(at + 4, at + 8).toString('latin1') === 'IDAT') idat.push(png.subarray(at + 8, at + 8 + length));
    at += 12 + length;
  }
  const raw = inflateSync(Buffer.concat(idat));
  const bytesPerPixel = png[25] === 6 ? 4 : 3;
  expect(raw.length).toBe((width * bytesPerPixel + 1) * height);
  const seen = new Set<number>();
  for (let k = 0; k < raw.length && seen.size < 40; k += 97) seen.add(raw[k]!);
  return { width, height, colors: seen.size };
}

test('exports d’un tableau blanc : SVG, PNG et PDF relus, .vsdx refusé, grand tableau réduit, pire cas de 34 Mio dit ; aucun réseau', async () => {
  test.setTimeout(600_000);
  const s = sandbox();
  const { app, page } = await launch(s);
  const requests: string[] = [];
  const errors: string[] = [];
  page.context().on('request', (r) => requests.push(r.url()));
  page.on('request', (r) => requests.push(r.url()));
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('crash', () => errors.push('fenêtre plantée'));
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text());
  });
  await page.evaluate(() => {
    const g = globalThis as unknown as { __csp: string[]; document: { addEventListener(t: string, f: (e: { blockedURI: string; violatedDirective: string }) => void): void } };
    g.__csp = [];
    g.document.addEventListener('securitypolicyviolation', (e) => g.__csp.push(`${e.violatedDirective} ${e.blockedURI}`));
  });
  /** La fenêtre répond (ni plantée, ni figée) : un aller-retour simple en moins de 10 secondes. */
  const responds = async () => expect(await Promise.race([page.evaluate(() => 1 + 1), new Promise((r) => setTimeout(() => r('figée'), 10_000))])).toBe(2);

  await page.getByLabel('Nom de l’Espace de travail').fill('Tableau blanc');
  await page.getByLabel('Dossier de l’Espace de travail').fill(join(s.workspaces, 'TableauBlanc'));
  await page.getByLabel('Votre nom').fill('Camille');
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
  await expect(page.getByRole('navigation', { name: 'Parties de l’application' })).toBeVisible();
  await nouveauProjet(page);
  await page.getByRole('radio', { name: /Méthode simple/ }).check();
  await page.getByRole('button', { name: 'Continuer' }).click();
  await page.getByLabel('Nom du projet').fill('Atelier de quartier');
  await page.getByRole('button', { name: 'Créer le projet' }).click();
  const projectId = (await api<{ id: string; name: string }[]>(page, 'projects.list', {})).find((p) => p.name === 'Atelier de quartier')!.id;
  const create = (title: string, content: unknown) => api<{ item: { id: string; ref: string } }>(page, 'documents.createDiagram', { projectId, typeKey: 'document', title, content });
  const board = await create('Atelier du lundi', exportWhiteboard());
  const far = await create('Quartier entier', farApartWhiteboard());
  const worst = await create('Tableau le plus lourd', worstCaseSvgWhiteboard());
  const windowsBefore = app.windows().length;

  await ongletProjet(page, 'Schémas', { exact: true });
  const editor = page.getByTestId('whiteboard-editor');
  const canvas = page.getByTestId('whiteboard-canvas');
  const open = async (documentId: string, nodes: number) => {
    await page.locator(`[data-diagram-row="${documentId}"]`).click();
    await expect(editor).toBeVisible({ timeout: 120_000 });
    await expect(canvas.locator('[data-whiteboard-node]')).toHaveCount(nodes, { timeout: 120_000 });
  };
  const close = async () => {
    await page.getByTestId('diagram-close').click();
    await expect(page.getByTestId('diagrams-tab')).toBeVisible();
  };

  // ===== Tableau blanc ordinaire : boutons, .vsdx, SVG, PNG, PDF.
  await open(board.item.id, 4);
  await expect(page.getByTestId('diagram-version')).toContainText('Tableau blanc · version 1');
  const exports = await menuExporter(page);
  await expect(exports.getByTestId('diagram-export-svg')).toBeVisible();
  await expect(exports.getByTestId('diagram-export-pdf')).toBeVisible();
  await expect(exports.getByTestId('diagram-export-png')).toBeVisible();
  await expect(page.getByTestId('diagram-export-vsdx')).toHaveCount(0);
  await page.keyboard.press('Escape');
  // Refus nommé du service, rien d'écrit.
  const vsdxPath = join(s.root, 'atelier.vsdx');
  expect(await apiRefusal(page, 'documents.exportDiagram', { documentId: board.item.id, format: 'vsdx', targetPath: vsdxPath, overwrite: false })).toBe(
    'VALIDATION Un tableau blanc ne s’exporte pas en .vsdx : exportez-le en SVG, en PNG ou en PDF. Rien n’a été écrit.',
  );
  expect(existsSync(vsdxPath)).toBe(false);

  const read = await api<Reading>(page, 'documents.readDiagram', { documentId: board.item.id });
  const drawing = diagramSvg(read.content, { title: read.title });

  // --- SVG : octets écrits égaux au SVG du noyau ; les lignes des notes y sont.
  const svgPath = join(s.root, 'atelier.svg');
  await saveDialogTo(app, svgPath);
  await exporterSchema(page, 'svg');
  await expect.poll(() => existsSync(svgPath), { timeout: 30_000 }).toBe(true);
  const svg = readFileSync(svgPath, 'utf8');
  expect(svg).toBe(drawing.svg);
  for (const line of EXPORT_NOTE_LINES) expect(svg).toContain(`>${line}<`);

  // --- PNG : à deux fois la taille du dessin, pixels non uniformes.
  expect(pngScaleFor(drawing)).toBe(2);
  const pngPath = join(s.root, 'atelier.png');
  await saveDialogTo(app, pngPath);
  await exporterSchema(page, 'png');
  await expect.poll(() => existsSync(pngPath), { timeout: 30_000 }).toBe(true);
  const png = readPng(pngPath);
  expect([png.width, png.height]).toEqual([drawing.width * 2, drawing.height * 2]);
  expect(png.colors).toBeGreaterThan(8);
  await expect(page.getByText(/exportée en image \(\d+ × \d+\)/)).toBeVisible();

  // --- PDF (impression réelle) : figure puis plan.
  const pdfPath = join(s.root, 'atelier.pdf');
  await saveDialogTo(app, pdfPath);
  await exporterSchema(page, 'pdf');
  await expect.poll(() => existsSync(pdfPath), { timeout: 120_000 }).toBe(true);
  expect(readFileSync(pdfPath).subarray(0, 5).toString('latin1')).toBe('%PDF-');
  const pdf = await pdfContent(pdfPath);
  expect(pdf.pages).toBeGreaterThanOrEqual(1);
  const plain = (text: string) => text.replace(/[^\p{Ll}\p{Lu}\p{N}]+/gu, ' ').trim();
  const text = plain(pdf.text);
  const count = (needle: string) => text.split(plain(needle)).length - 1;
  expect(text).toContain(plain('Atelier du lundi'));
  expect(text).toContain(plain(`${board.item.ref} · Tableau blanc · version 1`));
  // Chaque ligne de note paraît au moins deux fois (figure, puis plan) ; la figure a ses chemins (formes, flèche, tracés).
  for (const line of EXPORT_NOTE_LINES) expect(count(line), line).toBeGreaterThanOrEqual(2);
  for (const label of ['Salle des fêtes', 'ensuite']) expect(count(label), label).toBeGreaterThanOrEqual(2);
  expect(pdf.paths).toBeGreaterThan(10);
  // Les tracés au crayon sont dans la figure (chemins) et dits par le plan, qui suit la figure.
  expect(text).toContain(plain('2 tracés à main levée, sans équivalent textuel'));
  expect(text.indexOf(plain(EXPORT_NOTE_LINES[0]))).toBeLessThan(text.indexOf(plain(`Note : ${EXPORT_NOTE_LINES[0]}`)));
  await expect.poll(() => app.windows().length).toBe(windowsBefore);
  await responds();
  await close();

  // ===== (i) Deux notes éloignées de 17 000 points : PNG réduit par le mécanisme des schémas, phrase dite.
  await open(far.item.id, 2);
  const farRead = await api<Reading>(page, 'documents.readDiagram', { documentId: far.item.id });
  const farDrawing = diagramSvg(farRead.content, { title: farRead.title });
  expect(farDrawing.width).toBeGreaterThan(FAR_APART);
  expect(farDrawing.width).toBeGreaterThan(DIAGRAM_PNG_LIMITS.maxSide);
  const farScale = pngScaleFor(farDrawing)!;
  expect(farScale).toBe(1 / 2);
  const farPath = join(s.root, 'quartier.png');
  await saveDialogTo(app, farPath);
  await exporterSchema(page, 'png');
  await expect.poll(() => existsSync(farPath), { timeout: 60_000 }).toBe(true);
  const farPng = readPng(farPath);
  const farSize = pngSize(farDrawing, farScale);
  expect([farPng.width, farPng.height]).toEqual([farSize.width, farSize.height]);
  expect(farPng.width).toBeLessThanOrEqual(DIAGRAM_PNG_LIMITS.maxSide);
  await expect(page.getByText(/il a été réduit pour tenir dans 16\s384 points de côté et 67\s108\s864 points de surface\. Le SVG et le PDF gardent tout le détail\./)).toBeVisible();
  await responds();
  await close();

  // ===== (ii) Pire cas de taille : SVG de 34 Mio, dessin de 200 159 × 202 048 points.
  const t0 = Date.now();
  await open(worst.item.id, 2000);
  const openedMs = Date.now() - t0;
  await responds();
  const worstRead = await api<Reading>(page, 'documents.readDiagram', { documentId: worst.item.id });
  const worstDrawing = diagramSvg(worstRead.content, { title: worstRead.title });
  const worstBytes = Buffer.byteLength(worstDrawing.svg);
  expect(worstBytes).toBeGreaterThan(33 * 1024 * 1024);

  // SVG : servi par le service, octets écrits relus.
  const worstSvgPath = join(s.root, 'lourd.svg');
  await saveDialogTo(app, worstSvgPath);
  const t1 = Date.now();
  await exporterSchema(page, 'svg');
  await expect.poll(() => existsSync(worstSvgPath) && statSync(worstSvgPath).size === worstBytes, { timeout: 120_000 }).toBe(true);
  expect(readFileSync(worstSvgPath, 'utf8') === worstDrawing.svg).toBe(true);
  const svgMs = Date.now() - t1;
  await responds();

  // PNG : deux issues admises si elles sont dites — un PNG réduit relu, ou un refus dit (PNG_TOO_LARGE, message du service).
  const worstScale = pngScaleFor(worstDrawing)!;
  expect(worstScale).toBe(1 / 25);
  const worstPngPath = join(s.root, 'lourd.png');
  await saveDialogTo(app, worstPngPath);
  const t2 = Date.now();
  // Guetté dès maintenant : sur un ordinateur lent, le message peut venir bien après le fichier, ou passer pendant qu'on le lit.
  const message = page.getByText(/il a été réduit pour tenir dans 16\s384 points de côté/);
  await expect(message).toHaveCount(0);
  const reduit = message.waitFor({ timeout: 300_000 }).then(() => true, () => false);
  await exporterSchema(page, 'png');
  const refusal = page.getByRole('alert').filter({ hasText: /PNG|image/ });
  await expect.poll(async () => existsSync(worstPngPath) || (await refusal.count()) > 0, { timeout: 300_000, intervals: [1_000] }).toBe(true);
  const pngMs = Date.now() - t2;
  let worstOutcome: string;
  if (existsSync(worstPngPath)) {
    expect(await reduit, 'le message dit que l’image est réduite').toBe(true);
    const worstPng = readPng(worstPngPath);
    const worstSize = pngSize(worstDrawing, worstScale);
    expect([worstPng.width, worstPng.height]).toEqual([worstSize.width, worstSize.height]);
    worstOutcome = `PNG réduit relu ${worstPng.width} × ${worstPng.height}, ${statSync(worstPngPath).size} octets, ${worstPng.colors} valeurs d'octets vues`;
  } else {
    worstOutcome = `refus dit : ${await refusal.first().innerText()}`;
  }
  await responds();

  // PDF : le document à imprimer dépasse 20 Mio ; refus dit, rien d'écrit, le SVG reste exporté (ci-dessus).
  const worstPdfPath = join(s.root, 'lourd.pdf');
  await saveDialogTo(app, worstPdfPath);
  const t3 = Date.now();
  await exporterSchema(page, 'pdf');
  await pdfSurUnePageA4(page);
  await expect(page.getByRole('alert').filter({ hasText: 'Impression impossible : le document dépasse 20 Mio. Réduisez le contenu, puis recommencez.' })).toBeVisible({ timeout: 120_000 });
  const pdfMs = Date.now() - t3;
  expect(existsSync(worstPdfPath)).toBe(false);
  await responds();
  console.log(`[TB-6] pire cas : ouverture ${openedMs} ms ; SVG ${worstBytes} octets en ${svgMs} ms ; PNG en ${pngMs} ms → ${worstOutcome} ; PDF refusé en ${pdfMs} ms`);
  await close();

  // Aucune fenêtre de plus, aucune requête hors du poste (l'imprimeur sert le document en mémoire), aucune violation, aucune erreur.
  await expect.poll(() => app.windows().length).toBe(windowsBefore);
  const printed = requests.filter((u) => /^pos-print:\/\/document\/[0-9a-f-]{36}$/.test(u));
  expect(new Set(printed).size).toBe(1);
  const outside = requests.filter((u) => !/^(app|data|blob|devtools|chrome-extension|about):/i.test(u) && !printed.includes(u));
  expect(outside).toEqual([]);
  expect(await page.evaluate(() => (globalThis as unknown as { __csp: string[] }).__csp)).toEqual([]);
  expect(errors).toEqual([]);
  await app.close();
});
