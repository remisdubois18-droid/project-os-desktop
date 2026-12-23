/**
 * SCHEMAS T4 (UC-16, UC-21) — exports PNG et PDF sur le produit construit.
 * - PNG : dessiné dans la fenêtre depuis le SVG du noyau (aucune fenêtre cachée nouvelle), contrôlé par le service ; relu ici :
 *   signature, dimensions (deux fois celles du dessin), fin de fichier, pixels décompressés non uniformes.
 * - PDF : **impression réelle** par le port du processus principal (`printToPDF`) ; relu ici par `pdfjs-dist` : la figure est
 *   présente (ses libellés et ses tracés), le plan textuel la suit. Le SVG en ligne passe la politique du document imprimé
 *   (`img-src 'none'`) : hypothèse de l'étude, éprouvée ici.
 * - Aucune requête hors du poste, aucune violation de la politique de contenu de la fenêtre.
 */
import { expect, test, type ElectronApplication, type Page } from '@playwright/test';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { inflateSync } from 'node:zlib';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import { diagramSvg, type DiagramModel } from '../../src/core/diagrams';
import { launch, sandbox } from './app';
import { ongletProjet } from './helpers/onglets-projet';
import { nouveauProjet } from './helpers/espaces';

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
const saveDialogTo = (app: ElectronApplication, filePath: string) =>
  app.evaluate(({ dialog }, target) => {
    dialog.showSaveDialog = async () => ({ canceled: false, filePath: target });
  }, filePath);

const PROCEDURE: DiagramModel = {
  schemaVersion: 1,
  kind: 'procedure',
  lanes: [
    { id: 'l1', label: 'Accueil' },
    { id: 'l2', label: 'Instruction' },
  ],
  nodes: [
    { id: 's1', label: 'Réception', shape: 'start', x: 0, y: 0, lane: 'l1' },
    { id: 's2', label: 'Vérification', shape: 'step', color: 'blue', x: 220, y: 0, lane: 'l1' },
    { id: 's3', label: 'Complet ?', shape: 'decision', color: 'yellow', x: 480, y: 160, lane: 'l2' },
    { id: 's4', label: 'Clôture', shape: 'end', color: 'green', x: 740, y: 180, lane: 'l2' },
  ],
  edges: [
    { from: 's1', to: 's2' },
    { from: 's2', to: 's3' },
    { from: 's3', to: 's4', label: 'Oui' },
    { from: 's3', to: 's2', label: 'Non' },
  ],
};

/** Texte et nombre de tracés de toutes les pages d'un PDF, lus par pdfjs-dist. */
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

test('exports PNG et PDF d’un schéma : image contrôlée et relue, PDF imprimé avec sa figure et son plan, aucun réseau', async () => {
  test.setTimeout(300_000);
  const s = sandbox();
  const { app, page } = await launch(s);
  const requests: string[] = [];
  const errors: string[] = [];
  page.context().on('request', (r) => requests.push(r.url()));
  page.on('request', (r) => requests.push(r.url()));
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text());
  });
  await page.evaluate(() => {
    const g = globalThis as unknown as { __csp: string[]; document: { addEventListener(t: string, f: (e: { blockedURI: string; violatedDirective: string }) => void): void } };
    g.__csp = [];
    g.document.addEventListener('securitypolicyviolation', (e) => g.__csp.push(`${e.violatedDirective} ${e.blockedURI}`));
  });
  await page.getByLabel('Nom de l’Espace de travail').fill('Schémas');
  await page.getByLabel('Dossier de l’Espace de travail').fill(join(s.workspaces, 'Schemas'));
  await page.getByLabel('Votre nom').fill('Camille');
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
  await expect(page.getByRole('navigation', { name: 'Parties de l’application' })).toBeVisible();
  await nouveauProjet(page);
  await page.getByRole('radio', { name: /Méthode simple/ }).check();
  await page.getByRole('button', { name: 'Continuer' }).click();
  await page.getByLabel('Nom du projet').fill('Guichet unique');
  await page.getByRole('button', { name: 'Créer le projet' }).click();
  const projectId = (await api<{ id: string; name: string }[]>(page, 'projects.list', {})).find((p) => p.name === 'Guichet unique')!.id;
  const doc = await api<{ item: { id: string; ref: string } }>(page, 'documents.createDiagram', { projectId, typeKey: 'document', title: 'Traitement d’un dossier', content: PROCEDURE });
  const windowsBefore = app.windows().length;

  await ongletProjet(page, 'Schémas', { exact: true });
  await page.locator(`[data-diagram-row="${doc.item.id}"]`).click();
  await expect(page.getByTestId('diagram-canvas').locator('[data-diagram-node]')).toHaveCount(4);

  // --- PNG
  const pngPath = join(s.root, 'dossier.png');
  await saveDialogTo(app, pngPath);
  await page.getByTestId('diagram-export-png').click();
  await expect.poll(() => existsSync(pngPath), { timeout: 30_000 }).toBe(true);
  const png = readFileSync(pngPath);
  expect([...png.subarray(0, 8)]).toEqual([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  expect(png.subarray(12, 16).toString('latin1')).toBe('IHDR');
  const drawing = diagramSvg(PROCEDURE, { title: 'Traitement d’un dossier' });
  expect([png.readUInt32BE(16), png.readUInt32BE(20)]).toEqual([drawing.width * 2, drawing.height * 2]);
  expect(png.subarray(png.length - 8, png.length - 4).toString('latin1')).toBe('IEND');
  // Pixels : les morceaux IDAT se décompressent, et l'image n'est pas uniforme (fond blanc, traits, couleurs).
  const idat: Buffer[] = [];
  for (let at = 8; at < png.length; ) {
    const length = png.readUInt32BE(at);
    if (png.subarray(at + 4, at + 8).toString('latin1') === 'IDAT') idat.push(png.subarray(at + 8, at + 8 + length));
    at += 12 + length;
  }
  const raw = inflateSync(Buffer.concat(idat));
  const bytesPerPixel = png[25] === 6 ? 4 : 3;
  expect(raw.length).toBe((drawing.width * 2 * bytesPerPixel + 1) * drawing.height * 2);
  const seen = new Set<number>();
  for (let k = 0; k < raw.length && seen.size < 40; k += 97) seen.add(raw[k]!);
  expect(seen.size).toBeGreaterThan(8);
  await expect(page.getByText(/exportée en image \(\d+ × \d+\)/)).toBeVisible();

  // --- PDF (impression réelle)
  const pdfPath = join(s.root, 'dossier.pdf');
  await saveDialogTo(app, pdfPath);
  await page.getByTestId('diagram-export-pdf').click();
  await expect.poll(() => existsSync(pdfPath), { timeout: 120_000 }).toBe(true);
  expect(readFileSync(pdfPath).subarray(0, 5).toString('latin1')).toBe('%PDF-');
  const pdf = await pdfContent(pdfPath);
  expect(pdf.pages).toBeGreaterThanOrEqual(1);
  // Lecture du texte par pdfjs : selon les polices du poste, « : », « - » et l'apostrophe ne sont pas rendus tels quels ;
  // la comparaison se fait donc sur les lettres et les chiffres seulement.
  const plain = (text: string) => text.replace(/[^\p{Ll}\p{Lu}\p{N}]+/gu, ' ').trim();
  const text = plain(pdf.text);
  const count = (needle: string) => text.split(plain(needle)).length - 1;
  expect(text).toContain(plain('Traitement d’un dossier'));
  expect(text).toContain(plain(`${doc.item.ref} · Procédure · version 1`));
  // La figure est présente : chaque libellé paraît deux fois (dans le dessin, puis dans le plan), et le dessin a des tracés.
  for (const label of ['Réception', 'Vérification', 'Clôture', 'Complet']) expect(count(label), label).toBeGreaterThanOrEqual(2);
  for (const lane of ['Accueil', 'Instruction']) expect(count(lane), lane).toBeGreaterThanOrEqual(2);
  expect(pdf.paths).toBeGreaterThan(10);
  // Le plan suit la figure : étapes numérotées, « si… alors… ».
  expect(text).toContain(plain('1. Début : Réception (couloir : Accueil) — ensuite étape 2'));
  expect(text).toContain(plain('3. Décision : Complet ? (couloir : Instruction) — si « Oui » alors étape 4 ; si « Non » alors étape 2'));
  expect(text).toContain(plain('4. Fin : Clôture (couloir : Instruction)'));
  expect(text).toMatch(/Produit par Project OS le \d+ \S+ \d{4} à \d\d \d\d/);
  expect(text.indexOf('Vérification')).toBeLessThan(text.indexOf(plain('2. Étape : Vérification')));
  expect(text.indexOf('Oui')).toBeLessThan(text.indexOf(plain('1. Début : Réception')));

  // --- PNG d'un grand schéma (relance 1) : une procédure de 64 étapes dépasse la borne de 16 384 points ; l'image est réduite,
  // admise par le service, et la personne le lit (le SVG et le PDF gardent le détail).
  const steps = Array.from({ length: 64 }, (_, k) => ({ id: `s${k + 1}`, label: `Étape ${k + 1}`, x: k * 260, y: 0, shape: (k === 0 ? 'start' : k === 63 ? 'end' : 'step') as 'start' | 'end' | 'step' }));
  const LONG: DiagramModel = { schemaVersion: 1, kind: 'procedure', nodes: steps, edges: steps.slice(1).map((n, k) => ({ from: steps[k]!.id, to: n.id })) };
  const big = await api<{ item: { id: string } }>(page, 'documents.createDiagram', { projectId, typeKey: 'document', title: 'Grande procédure', content: LONG });
  const bigDrawing = diagramSvg(LONG, { title: 'Grande procédure' });
  expect(bigDrawing.width).toBeGreaterThan(16_384);
  await page.getByTestId('diagram-close').click();
  await page.locator(`[data-diagram-row="${big.item.id}"]`).click();
  await expect(page.getByTestId('diagram-canvas').locator('[data-diagram-node]')).toHaveCount(64);
  const bigPath = join(s.root, 'grande.png');
  await saveDialogTo(app, bigPath);
  await page.getByTestId('diagram-export-png').click();
  await expect.poll(() => existsSync(bigPath), { timeout: 60_000 }).toBe(true);
  const bigPng = readFileSync(bigPath);
  expect([bigPng.readUInt32BE(16), bigPng.readUInt32BE(20)]).toEqual([Math.round(bigDrawing.width / 2), Math.round(bigDrawing.height / 2)]);
  await expect(page.getByText(/il a été réduit pour tenir dans 16\s384 points de côté et 67\s108\s864 points de surface\. Le SVG et le PDF gardent tout le détail\./)).toBeVisible();

  // Aucune fenêtre de plus une fois l'impression finie, aucune requête hors du poste, aucune violation, aucune erreur.
  await expect.poll(() => app.windows().length).toBe(windowsBefore);
  // `pos-print://document/<identifiant>` est l'adresse **en mémoire** du document à imprimer, servie par l'imprimeur existant
  // du processus principal dans sa fenêtre cachée (`src/main/print-host.ts`) : aucune requête ne sort du poste.
  const printed = requests.filter((u) => /^pos-print:\/\/document\/[0-9a-f-]{36}$/.test(u));
  expect(printed.length).toBeGreaterThanOrEqual(1);
  expect(new Set(printed).size).toBe(1);
  const outside = requests.filter((u) => !/^(app|data|blob|devtools|chrome-extension|about):/i.test(u) && !printed.includes(u));
  expect(outside).toEqual([]);
  expect(await page.evaluate(() => (globalThis as unknown as { __csp: string[] }).__csp)).toEqual([]);
  expect(errors).toEqual([]);
  await app.close();
});
