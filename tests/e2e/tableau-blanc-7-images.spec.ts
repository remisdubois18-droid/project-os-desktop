/**
 * TABLEAU-BLANC TB-7 (sert UC-27) — images PNG et JPEG d'un tableau blanc, sur le produit construit :
 * - coller un PNG et un JPEG **portant des métadonnées** (Exif : auteur, position GPS ; texte PNG), les décrire, enregistrer,
 *   rouvrir ; le fichier rangé est relu octet par octet : ni Exif, ni auteur, ni position, seuls les morceaux et segments
 *   que le ré-encodage de la fenêtre écrit (relevés et écrits dans la sortie de l'essai) ;
 * - une adresse et un HTML `<img src="http…">` collés, une adresse déposée : refusés, rien n'est chargé ;
 * - SVG écrit par le service (deux `<image>` en `data:`) ; PDF réel relu par `pdfjs-dist` (opérations de dessin d'image) ;
 *   PNG exporté : l'image y paraît (pixels de sa zone égaux à ceux de la source, à une tolérance écrite) ;
 * - tableau blanc aux bornes (20 images, 2 Mio) : lu, modifié, annulé 50 fois, rangé, imprimé ; temps et mémoire écrits
 *   dans la sortie, sans seuil ;
 * - relance 2, point 0 : relevé de ce que le produit **range** (octets 24 à 28 de l'`IHDR`, `PLTE`, `tRNS`, trame et `SOS`
 *   d'un JPEG), pour le PNG et le JPEG collés et pour un PNG à points transparents collé dans un second tableau blanc ;
 * - aucune requête hors du poste, aucune violation de la politique de contenu, aucune erreur de console.
 * Aucun délai fixe : attentes par `expect.poll` ou par l'état de l'écran.
 */
import { expect, test, type ElectronApplication, type Page } from '@playwright/test';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { inflateSync } from 'node:zlib';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import { checkWhiteboard, diagramSvg, emptyWhiteboard, inspectWhiteboardImage, pngScaleFor, readPngChunks, stripJpegColorProfile, whiteboardBounds, whiteboardImageBytes, type WhiteboardModel } from '../../src/core/diagrams';
import { base64, concat, exif, EXIF_AUTHOR, EXIF_GPS, imageOf, latin1, png, pngChunk } from '../fixtures/tableau-blanc/images';
import { launch, sandbox } from './app';
import { ongletProjet } from './helpers/onglets-projet';
import { nouveauProjet } from './helpers/espaces';
import { versionLue } from './helpers/magasin';
import { exporterSchema, pdfSurUnePageA4 } from './helpers/schemas';

/** Marge du dessin SVG du noyau (`svg-parts.ts`, fichier interne). */
const MARGIN = 24;
/** Écart admis par composante entre un pixel du PNG exporté et la couleur de la source (JPEG : compression avec perte). */
const TOLERANCE = 40;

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

/** Image de deux bandes (rouge à gauche, bleu à droite), dessinée et encodée par la fenêtre du produit : un vrai PNG ou JPEG. */
async function twoBands(page: Page, mime: 'image/png' | 'image/jpeg', width: number, height: number): Promise<Uint8Array> {
  const data = await page.evaluate(
    `(() => {
      const c = document.createElement('canvas');
      c.width = ${width}; c.height = ${height};
      const g = c.getContext('2d');
      g.fillStyle = 'rgb(220, 30, 30)'; g.fillRect(0, 0, ${width / 2}, ${height});
      g.fillStyle = 'rgb(30, 30, 220)'; g.fillRect(${width / 2}, 0, ${width / 2}, ${height});
      return c.toDataURL('${mime}', 0.95).split(',')[1];
    })()`,
  );
  return new Uint8Array(Buffer.from(data as string, 'base64'));
}

/**
 * Image dessinée par la fenêtre du produit et encodée par `canvas.toBlob`, l'appel même de l'entrée des images
 * (`whiteboard-image-input.ts`) ; `quality` : qualité d'un JPEG.
 */
async function drawn(page: Page, mime: 'image/png' | 'image/jpeg', width: number, height: number, drawing: string, quality = 0.95): Promise<Uint8Array> {
  const data = await page.evaluate(
    `(async () => {
      const c = document.createElement('canvas');
      c.width = ${width}; c.height = ${height};
      const g = c.getContext('2d');
      ${drawing}
      const blob = await new Promise((resolve) => c.toBlob(resolve, '${mime}', ${mime === 'image/jpeg' ? quality : 'undefined'}));
      const bytes = new Uint8Array(await blob.arrayBuffer());
      let text = '';
      for (const b of bytes) text += String.fromCharCode(b);
      return btoa(text);
    })()`,
  );
  return new Uint8Array(Buffer.from(data as string, 'base64'));
}

/** Relevé d'un PNG (relance 2, point 0) : les cinq derniers octets de l'`IHDR` (24 à 28 du fichier) et ses morceaux. */
function pngFacts(bytes: Uint8Array): string {
  const { types } = readPngChunks(bytes);
  const count = (type: string) => types.filter((t) => t === type).length;
  return `IHDR, octets 24 à 28 : profondeur ${bytes[24]}, type de couleur ${bytes[25]}, compression ${bytes[26]}, filtre ${bytes[27]}, entrelacement ${bytes[28]} ; PLTE ${count('PLTE')}, tRNS ${count('tRNS')}, IDAT ${count('IDAT')} ; morceaux ${types.join(', ')} ; ${bytes.length} octets`;
}

/** Relevé d'un JPEG (relance 2, point 0) : marqueur, précision et composantes de la trame ; longueur et composantes de chaque `SOS`. */
function jpegFacts(bytes: Uint8Array): string {
  const name = (marker: number) => `FF${marker.toString(16).toUpperCase().padStart(2, '0')}`;
  const frames: string[] = [];
  const scans: string[] = [];
  const all: string[] = [];
  let at = 2;
  while (at + 4 <= bytes.length && bytes[at] === 0xff && bytes[at + 1] !== 0xd9) {
    const marker = bytes[at + 1]!;
    const length = (bytes[at + 2]! << 8) | bytes[at + 3]!;
    all.push(name(marker));
    if (marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc) frames.push(`trame ${name(marker)}, précision ${bytes[at + 4]}, ${bytes[at + 9]} composantes (longueur ${length})`);
    at += 2 + length;
    if (marker !== 0xda) continue;
    scans.push(`SOS de longueur ${length}, ${bytes[at - length + 2]} composantes`);
    // Données d'image : jusqu'au marqueur suivant (`FF 00` et reprises `FFD0` à `FFD7` passés).
    while (at + 1 < bytes.length && !(bytes[at] === 0xff && bytes[at + 1] !== 0x00 && !(bytes[at + 1]! >= 0xd0 && bytes[at + 1]! <= 0xd7))) at++;
  }
  return `${frames.join(' ; ') || 'aucune trame'} ; ${scans.length} SOS : ${scans.join(' ; ')} ; fin ${bytes[at] === 0xff && bytes[at + 1] === 0xd9 && at + 2 === bytes.length ? 'FFD9, rien après' : 'inattendue'} ; segments ${all.join(', ')} ; ${bytes.length} octets`;
}

/** Insère des morceaux PNG juste après `IHDR` (8 octets de signature, 25 octets d'en-tête). */
const pngWith = (bytes: Uint8Array, ...chunks: Uint8Array[]) => concat(bytes.slice(0, 33), ...chunks, bytes.slice(33));
/** Insère des segments JPEG juste après `SOI` et le premier segment (`APP0`). */
function jpegWith(bytes: Uint8Array, ...segments: Uint8Array[]): Uint8Array {
  const first = bytes[3] === 0xe0 ? 4 + ((bytes[4]! << 8) | bytes[5]!) : 2;
  return concat(bytes.slice(0, first), ...segments, bytes.slice(first));
}

/** Marqueurs des segments d'un JPEG, jusqu'au premier `SOS` compris. */
function jpegMarkers(bytes: Uint8Array): string[] {
  const out: string[] = [];
  for (let at = 2; at + 4 <= bytes.length; ) {
    const marker = bytes[at + 1]!;
    out.push(`FF${marker.toString(16).toUpperCase().padStart(2, '0')}`);
    if (marker === 0xda) break;
    at += 2 + ((bytes[at + 2]! << 8) | bytes[at + 3]!);
  }
  return out;
}

/** Colle (ou dépose) dans la fenêtre : un fichier fait des octets donnés, ou des textes par type. Rend `defaultPrevented`. */
async function transfer(page: Page, kind: 'paste' | 'drop', what: { file?: { bytes: Uint8Array; name: string; type: string }; texts?: Record<string, string> }, selector?: string): Promise<boolean> {
  const file = what.file ? { b64: Buffer.from(what.file.bytes).toString('base64'), name: what.file.name, type: what.file.type } : null;
  return page.evaluate(
    ({ kind, file, texts, selector }) => {
      const g = globalThis as any;
      const dt = new g.DataTransfer();
      if (file) dt.items.add(new g.File([g.Uint8Array.from(g.atob(file.b64), (c: string) => c.charCodeAt(0))], file.name, { type: file.type }));
      for (const [type, value] of Object.entries(texts ?? {})) dt.setData(type, value);
      const target = selector ? g.document.querySelector(selector) : g.document.activeElement;
      const event = kind === 'paste' ? new g.ClipboardEvent('paste', { clipboardData: dt, bubbles: true, cancelable: true }) : new g.DragEvent('drop', { dataTransfer: dt, bubbles: true, cancelable: true, clientX: 400, clientY: 400 });
      target.dispatchEvent(event);
      return event.defaultPrevented as boolean;
    },
    { kind, file, texts: what.texts ?? {}, selector: selector ?? null },
  );
}

/** Pixels d'un PNG RVB ou RVBA sur 8 bits, non entrelacé : filtres défaits ; rend la lecture d'un pixel. */
function decodePng(file: string): { width: number; height: number; at(x: number, y: number): [number, number, number] } {
  const bytes = readFileSync(file);
  const { types, width, height } = readPngChunks(new Uint8Array(bytes));
  expect(types[0]).toBe('IHDR');
  expect([bytes[24], bytes[28]]).toEqual([8, 0]);
  const bpp = bytes[25] === 6 ? 4 : 3;
  const idat: Buffer[] = [];
  for (let at = 8; at < bytes.length; ) {
    const length = bytes.readUInt32BE(at);
    if (bytes.subarray(at + 4, at + 8).toString('latin1') === 'IDAT') idat.push(bytes.subarray(at + 8, at + 8 + length));
    at += 12 + length;
  }
  const raw = inflateSync(Buffer.concat(idat));
  const stride = width * bpp;
  const out = Buffer.alloc(stride * height);
  for (let y = 0; y < height; y++) {
    const filter = raw[y * (stride + 1)]!;
    for (let x = 0; x < stride; x++) {
      const value = raw[y * (stride + 1) + 1 + x]!;
      const a = x >= bpp ? out[y * stride + x - bpp]! : 0;
      const b = y > 0 ? out[(y - 1) * stride + x]! : 0;
      const c = x >= bpp && y > 0 ? out[(y - 1) * stride + x - bpp]! : 0;
      const p = a + b - c;
      const paeth = Math.abs(p - a) <= Math.abs(p - b) && Math.abs(p - a) <= Math.abs(p - c) ? a : Math.abs(p - b) <= Math.abs(p - c) ? b : c;
      out[y * stride + x] = (value + (filter === 1 ? a : filter === 2 ? b : filter === 3 ? (a + b) >> 1 : filter === 4 ? paeth : 0)) & 0xff;
    }
  }
  return { width, height, at: (x, y) => [out[y * stride + x * bpp]!, out[y * stride + x * bpp + 1]!, out[y * stride + x * bpp + 2]!] };
}

/** Nombre d'opérations de dessin d'image et texte d'un PDF, lus par pdfjs-dist. */
async function pdfImages(file: string): Promise<{ images: number; text: string }> {
  const pdfjs = (await import('pdfjs-dist/legacy/build/pdf.mjs')) as any;
  const doc = await pdfjs.getDocument({ data: new Uint8Array(readFileSync(file)), useSystemFonts: true, isEvalSupported: false }).promise;
  const imageOps = new Set([pdfjs.OPS.paintImageXObject, pdfjs.OPS.paintInlineImageXObject, pdfjs.OPS.paintImageXObjectRepeat, pdfjs.OPS.paintImageMaskXObject].filter((op: unknown) => op !== undefined));
  let images = 0;
  let text = '';
  for (let n = 1; n <= doc.numPages; n++) {
    const page = await doc.getPage(n);
    text += `${(await page.getTextContent()).items.map((i: { str?: string }) => i.str ?? '').join(' ')}\n`;
    images += (await page.getOperatorList()).fnArray.filter((f: number) => imageOps.has(f)).length;
  }
  return { images, text: text.replace(/\s+/g, ' ') };
}

type Detail = { item: { id: string; ref: string }; versions: { version: number; absolutePath: string }[] };
type Reading = { title: string; version: number; content: WhiteboardModel };

test('images d’un tableau blanc : PNG et JPEG collés avec leurs métadonnées, rangés sans elles, relus, exportés ; adresses refusées ; bornes ; aucun réseau', async () => {
  test.setTimeout(900_000);
  const s = sandbox();
  const { app, page } = await launch(s);
  const requests: string[] = [];
  const errors: string[] = [];
  const measures: string[] = [];
  /** Octets des images rangées par le produit (relance 2, point 0) : écrits dans la sortie, pour les fixtures des essais d'unité. */
  const storedBytes: string[] = [];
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
  const create = (title: string, content: unknown) => api<Detail>(page, 'documents.createDiagram', { projectId, typeKey: 'document', title, content });
  const start: WhiteboardModel = { ...emptyWhiteboard(), nodes: [{ id: 'n1', label: 'Photos de l’atelier', shape: 'note', x: 0, y: 0 }] };
  const board = await create('Tableau à images', start);
  // Relance 2, point 0 : second tableau blanc, pour le collage d'un PNG à points transparents.
  const clear = await create('Tableau transparent', start);
  // Tableau blanc aux bornes : 20 images de 174 × 174 points au contenu incompressible, près de 2 Mio en tout.
  const side = 174;
  const heavy = Array.from({ length: 20 }, (_v, k) => imageOf(`i${k + 1}`, 'image/png', png(side, side, { noise: k + 1 }), side, side, { x: (k % 5) * 200, y: Math.floor(k / 5) * 200 + 300, w: side, h: side }));
  const full = checkWhiteboard({ ...start, schemaVersion: 3, images: heavy });
  const weight = heavy.reduce((n, i) => n + Buffer.from(i.data, 'base64').length, 0);
  expect(weight).toBeGreaterThan(1.9 * 1024 * 1024);
  expect(weight).toBeLessThanOrEqual(2 * 1024 * 1024);
  const created = Date.now();
  const big = await create('Tableau aux bornes', full);
  measures.push(`bornes : 20 images, ${weight} octets ; création par le service ${Date.now() - created} ms`);

  await ongletProjet(page, 'Schémas', { exact: true });
  const editor = page.getByTestId('whiteboard-editor');
  const canvas = page.getByTestId('whiteboard-canvas');
  const announce = page.getByTestId('diagram-announce');
  const plan = page.getByTestId('diagram-plan');
  const images = canvas.locator('[data-whiteboard-image]');
  const open = async (documentId: string) => {
    await page.locator(`[data-diagram-row="${documentId}"]`).click();
    await expect(editor).toBeVisible({ timeout: 120_000 });
    await expect(canvas.locator('.react-flow__viewport')).toBeVisible({ timeout: 120_000 });
  };
  /** Chaque image affichée est chargée (dimensions naturelles lues) : la politique de la fenêtre admet son `data:`. */
  const shownSizes = () => images.locator('img').evaluateAll((list) => list.map((img) => `${(img as any).naturalWidth}x${(img as any).naturalHeight}:${String((img as any).src).slice(0, 22)}`));

  await open(board.item.id);
  await expect(canvas.locator('[data-whiteboard-node]')).toHaveCount(1);

  // ===== Sources : un vrai PNG et un vrai JPEG, faits par la fenêtre, puis chargés de métadonnées.
  const cleanPng = await twoBands(page, 'image/png', 64, 48);
  const cleanJpeg = await twoBands(page, 'image/jpeg', 80, 60);
  const dirtyPng = pngWith(cleanPng, pngChunk('tEXt', Buffer.from(`Author\u0000${EXIF_AUTHOR}`, 'latin1')), pngChunk('eXIf', Buffer.from(`MM\u0000*${EXIF_GPS}`, 'latin1')), pngChunk('tIME', [7, 234, 12, 1, 10, 0, 0]));
  const dirtyJpeg = jpegWith(cleanJpeg, exif(), concat([0xff, 0xfe, 0, 2 + EXIF_AUTHOR.length], Buffer.from(EXIF_AUTHOR, 'latin1')));
  for (const dirty of [dirtyPng, dirtyJpeg]) {
    expect(latin1(dirty)).toContain(EXIF_AUTHOR);
    expect(latin1(dirty)).toContain(EXIF_GPS);
    expect(inspectWhiteboardImage(dirty, 'input').ok).toBe(true);
    expect(inspectWhiteboardImage(dirty, 'stored').ok).toBe(false);
  }

  // ===== Le service du produit construit refuse une image à métadonnées, quel que soit l'écran : un JPEG réel portant le
  // seul segment Exif (`APP1`), présenté par l'interface de programmation, n'est jamais rangé.
  const exifOnly = jpegWith(stripJpegColorProfile(cleanJpeg), exif());
  expect(inspectWhiteboardImage(stripJpegColorProfile(cleanJpeg), 'stored')).toEqual({ ok: true, mime: 'image/jpeg', width: 80, height: 60 });
  const refusedByService = await page.evaluate(
    async ({ projectId, content }) => {
      const b = (globalThis as unknown as { projectOs: ProjectOsBridge }).projectOs;
      const r = await b.invoke('documents.createDiagram' as never, { projectId, typeKey: 'document', title: 'Image à Exif', content } as never);
      return r.ok ? 'créé' : `${r.error.code} ${r.error.message} ${JSON.stringify(r.error.details ?? '')}`;
    },
    { projectId, content: { ...start, schemaVersion: 3, images: [imageOf('i1', 'image/jpeg', exifOnly, 80, 60)] } },
  );
  expect(refusedByService).toMatch(/^VALIDATION /);
  expect(refusedByService).toContain('métadonnées (segment APP1) non admises au rangement');
  expect((await api<{ item: { id: string } }[]>(page, 'documents.listDiagrams', { projectId })).map((d) => d.item.id).sort()).toEqual([board.item.id, big.item.id, clear.item.id].sort());

  // ===== Coller le PNG (nommé « .jpg », annoncé JPEG : jugé par ses octets), le décrire.
  await plan.focus();
  expect(await transfer(page, 'paste', { file: { bytes: dirtyPng, name: 'capture.jpg', type: 'image/jpeg' } })).toBe(true);
  await expect(announce).toHaveText('Image ajoutée, sans description. F2 pour la décrire.');
  await expect(images).toHaveCount(1);
  await expect(editor).toHaveAttribute('data-images', '1');
  await expect(page.getByTestId('whiteboard-image-facts')).toContainText('PNG, 64 × 48 points');
  await expect.poll(shownSizes).toEqual(['64x48:data:image/png;base64,']);
  await expect(images.locator('img')).toHaveAttribute('alt', 'Image sans description');
  await plan.focus();
  await page.keyboard.press('F2');
  const label = page.locator('#whiteboard-image-label');
  await expect(label).toBeFocused();
  await label.fill('Capture de Bernard');
  await page.keyboard.press('Enter');
  await expect(announce).toHaveText('Description de l’image : « Capture de Bernard ».');
  await expect(images.locator('img')).toHaveAttribute('alt', 'Image : Capture de Bernard');
  await expect(plan).toContainText('Image : Capture de Bernard');
  // Déplacer au clavier : hors de la place où la seconde image sera posée.
  await plan.focus();
  for (let k = 0; k < 3; k++) await page.keyboard.press('Alt+Shift+ArrowUp');
  await expect(announce).toHaveText('Image : Capture de Bernard : déplacée vers le haut.');

  // ===== Coller le JPEG (Exif : auteur, GPS).
  expect(await transfer(page, 'paste', { file: { bytes: dirtyJpeg, name: 'photo.jpg', type: 'image/jpeg' } })).toBe(true);
  await expect(announce).toHaveText('Image ajoutée, sans description. F2 pour la décrire.');
  await expect(images).toHaveCount(2);
  await expect(page.getByTestId('whiteboard-image-facts')).toContainText('JPEG, 80 × 60 points');
  await expect.poll(async () => (await shownSizes()).sort()).toEqual(['64x48:data:image/png;base64,', '80x60:data:image/jpeg;base64'].sort());
  // Posée au centre de la vue, elle est sous la note (les images sont dessinées dessous) : déplacée au clavier pour la mesure des pixels.
  await plan.focus();
  for (let k = 0; k < 4; k++) await page.keyboard.press('Alt+Shift+ArrowDown');
  await expect(announce).toHaveText('Image sans description : déplacée vers le bas.');

  // ===== Une adresse, un HTML `<img src="http…">` collés ; une adresse déposée : refusés, rien n'est chargé.
  await plan.focus();
  expect(await transfer(page, 'paste', { texts: { 'text/plain': 'http://exemple.invalid/photo.png' } })).toBe(true);
  await expect(announce).toHaveText('Collage refusé : une adresse d’image n’est jamais suivie. Collez ou déposez le fichier PNG ou JPEG lui-même.');
  expect(await transfer(page, 'paste', { texts: { 'text/uri-list': 'http://exemple.invalid/photo.png', 'text/plain': 'http://exemple.invalid/photo.png' } })).toBe(true);
  await expect(announce).toContainText('Collage refusé : ');
  expect(await transfer(page, 'paste', { texts: { 'text/html': '<img src="http://exemple.invalid/photo.png">', 'text/plain': '' } })).toBe(true);
  await expect(announce).toHaveText('Collage refusé : une image ou un fichier ne se colle pas dans un schéma. Saisissez du texte.');
  expect(await transfer(page, 'drop', { texts: { 'text/uri-list': 'http://exemple.invalid/photo.png' } }, '[data-testid="whiteboard-canvas"]')).toBe(true);
  await expect(announce).toHaveText('Dépôt refusé : un schéma ne reçoit ni image, ni fichier, ni contenu mis en forme.');
  // Un fichier qui n'est pas une image (SVG annoncé PNG), déposé : refusé par ses octets.
  expect(await transfer(page, 'drop', { file: { bytes: new Uint8Array(Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" onload="alert(1)"/>')), name: 'dessin.png', type: 'image/png' } }, '[data-testid="whiteboard-canvas"]')).toBe(true);
  await expect(announce).toHaveText('Dépôt refusé : seules les images PNG et JPEG sont reçues (type jugé par les octets du fichier).');
  await expect(images).toHaveCount(2);
  await expect(page.locator('img[src^="http"], image[href^="http"]')).toHaveCount(0);

  // ===== Enregistrer, puis relire le fichier rangé octet par octet.
  await plan.focus();
  await page.keyboard.press('Control+KeyS');
  await expect(announce).toHaveText('Version 2 du tableau blanc enregistrée.');
  await expect(editor).toHaveAttribute('data-dirty', 'false');
  const detail = await api<Detail>(page, 'documents.get', { documentId: board.item.id });
  const file = await versionLue(page, detail.versions.find((v) => v.version === 2)!);
  const stored = checkWhiteboard(JSON.parse(readFileSync(file, 'utf8')));
  expect(stored.schemaVersion).toBe(3);
  expect(stored.images).toHaveLength(2);
  const text = readFileSync(file, 'utf8');
  expect(text).not.toContain(Buffer.from(EXIF_AUTHOR).toString('base64').slice(0, 16));
  for (const image of stored.images!) {
    const decoded = whiteboardImageBytes(image.data);
    expect(decoded.ok).toBe(true);
    if (!decoded.ok) continue;
    const flat = latin1(decoded.bytes);
    for (const secret of [EXIF_AUTHOR, EXIF_GPS, 'Exif', 'Author', 'tEXt', 'eXIf', 'tIME']) expect(flat, `${image.mime} : ${secret}`).not.toContain(secret);
    expect(inspectWhiteboardImage(decoded.bytes, 'stored')).toEqual({ ok: true, mime: image.mime, width: image.width, height: image.height });
    // Ce que le ré-encodage de la fenêtre écrit (relevé pour le journal de la fiche).
    measures.push(image.mime === 'image/png' ? `PNG ré-encodé : morceaux ${[...new Set(readPngChunks(decoded.bytes).types)].join(', ')} ; ${decoded.bytes.length} octets` : `JPEG ré-encodé : segments ${jpegMarkers(decoded.bytes).join(', ')} ; ${decoded.bytes.length} octets`);
    // Relance 2, point 0 : en-tête, palette, transparence, trame et balayages de ce qui est **rangé**.
    measures.push(`relevé, ${image.mime === 'image/png' ? `PNG collé rangé : ${pngFacts(decoded.bytes)}` : `JPEG collé rangé : ${jpegFacts(decoded.bytes)}`}`);
    storedBytes.push(`${image.mime === 'image/png' ? 'PNG collé' : 'JPEG collé'} : ${image.data}`);
    // Les octets rangés ne sont pas ceux reçus.
    expect(base64(decoded.bytes)).not.toBe(base64(image.mime === 'image/png' ? dirtyPng : dirtyJpeg));
  }
  const [storedPng, storedJpeg] = [stored.images!.find((i) => i.mime === 'image/png')!, stored.images!.find((i) => i.mime === 'image/jpeg')!];
  expect(storedPng).toMatchObject({ width: 64, height: 48, w: 64, h: 48, label: 'Capture de Bernard' });
  expect(storedJpeg).toMatchObject({ width: 80, height: 60, w: 80, h: 60 });
  expect(storedJpeg.label).toBeUndefined();

  // ===== Fermer, rouvrir : les deux images sont là, affichées.
  await page.getByTestId('diagram-close').click();
  await expect(page.getByTestId('diagrams-tab')).toBeVisible();
  await open(board.item.id);
  await expect(images).toHaveCount(2);
  await expect.poll(async () => (await shownSizes()).sort()).toEqual(['64x48:data:image/png;base64,', '80x60:data:image/jpeg;base64'].sort());
  await expect(page.getByTestId('diagram-version')).toContainText('Tableau blanc · version 2');
  await expect(plan).toContainText('Image sans description');

  const read = await api<Reading>(page, 'documents.readDiagram', { documentId: board.item.id });
  expect(read.content).toEqual(stored);
  const drawing = diagramSvg(read.content, { title: read.title });

  // ===== SVG : octets du noyau, deux `<image>` en `data:`.
  const svgPath = join(s.root, 'images.svg');
  await saveDialogTo(app, svgPath);
  await exporterSchema(page, 'svg');
  await expect.poll(() => existsSync(svgPath), { timeout: 30_000 }).toBe(true);
  const svg = readFileSync(svgPath, 'utf8');
  expect(svg).toBe(drawing.svg);
  expect((svg.match(/<image [^>]*href="data:image\/(png|jpeg);base64,[A-Za-z0-9+/]+={0,2}"\/>/g) ?? []).length).toBe(2);
  expect(svg).not.toMatch(/https?:\/\/(?!www\.w3\.org\/2000\/svg")/);

  // ===== PDF réel : les deux images y sont dessinées ; le plan les dit.
  const windowsBefore = app.windows().length;
  const pdfPath = join(s.root, 'images.pdf');
  await saveDialogTo(app, pdfPath);
  await exporterSchema(page, 'pdf');
  await pdfSurUnePageA4(page);
  await expect.poll(() => existsSync(pdfPath), { timeout: 120_000 }).toBe(true);
  expect(readFileSync(pdfPath).subarray(0, 5).toString('latin1')).toBe('%PDF-');
  const pdf = await pdfImages(pdfPath);
  expect(pdf.images).toBeGreaterThanOrEqual(2);
  // Lettres et chiffres seuls : la ponctuation d'un PDF se relit avec des espaces variables (comme `tableau-blanc-6-exports`).
  const plain = (value: string) => value.replace(/[^\p{Ll}\p{Lu}\p{N}]+/gu, ' ').trim();
  const pdfText = plain(pdf.text);
  for (const line of ['Image : Capture de Bernard', 'Image sans description', 'Photos de l’atelier', `${board.item.ref} · Tableau blanc · version 2`]) expect(pdfText).toContain(plain(line));
  await expect.poll(() => app.windows().length).toBe(windowsBefore);

  // ===== PNG exporté : chaque image y paraît, à sa place, avec les couleurs de la source.
  const scale = pngScaleFor(drawing)!;
  expect(scale).toBe(2);
  const pngPath = join(s.root, 'images.png');
  await saveDialogTo(app, pngPath);
  await exporterSchema(page, 'png');
  await expect.poll(() => existsSync(pngPath), { timeout: 60_000 }).toBe(true);
  const exported = decodePng(pngPath);
  expect([exported.width, exported.height]).toEqual([drawing.width * scale, drawing.height * scale]);
  const bounds = whiteboardBounds(read.content);
  const near = (found: [number, number, number], wanted: [number, number, number]) => found.every((v, k) => Math.abs(v - wanted[k]!) <= TOLERANCE);
  const note = read.content.nodes[0]!;
  for (const image of [storedPng, storedJpeg]) {
    // La mesure ne vaut que hors de la note (200 × 140), dessinée par-dessus les images.
    expect(image.y + image.h <= note.y || image.y >= note.y + 140 || image.x + image.w <= note.x || image.x >= note.x + 200, `${image.mime} hors de la note`).toBe(true);
    const left = (image.x - bounds.x + MARGIN) * scale;
    const top = (image.y - bounds.y + MARGIN) * scale;
    const red = exported.at(Math.round(left + image.w * scale * 0.25), Math.round(top + image.h * scale * 0.5));
    const blue = exported.at(Math.round(left + image.w * scale * 0.75), Math.round(top + image.h * scale * 0.5));
    measures.push(`PNG exporté, ${image.mime} : pixel du quart gauche ${red.join(',')} (source 220,30,30), du quart droit ${blue.join(',')} (source 30,30,220)`);
    expect(near(red, [220, 30, 30]), `${image.mime} gauche ${red.join(',')}`).toBe(true);
    expect(near(blue, [30, 30, 220]), `${image.mime} droite ${blue.join(',')}`).toBe(true);
  }
  await page.getByTestId('diagram-close').click();
  await expect(page.getByTestId('diagrams-tab')).toBeVisible();

  // ===== Relance 2, point 0 : un PNG à points transparents (moitié gauche rouge, à demi transparente au milieu, moitié
  // droite vide), dessiné par la fenêtre, collé, rangé, relevé.
  const transparentPng = await drawn(page, 'image/png', 64, 48, `g.fillStyle = 'rgb(220, 30, 30)'; g.fillRect(0, 0, 24, 48); g.fillStyle = 'rgba(30, 30, 220, 0.5)'; g.fillRect(24, 0, 8, 48);`);
  measures.push(`relevé, source du PNG transparent (encodeur de la fenêtre, avant collage) : ${pngFacts(transparentPng)}`);
  await open(clear.item.id);
  await expect(images).toHaveCount(0);
  await plan.focus();
  expect(await transfer(page, 'paste', { file: { bytes: transparentPng, name: 'calque.png', type: 'image/png' } })).toBe(true);
  await expect(announce).toHaveText('Image ajoutée, sans description. F2 pour la décrire.');
  await expect(images).toHaveCount(1);
  await expect.poll(shownSizes).toEqual(['64x48:data:image/png;base64,']);
  await plan.focus();
  await page.keyboard.press('Control+KeyS');
  await expect(announce).toHaveText('Version 2 du tableau blanc enregistrée.');
  const clearStored = checkWhiteboard(JSON.parse(readFileSync(await versionLue(page, (await api<Detail>(page, 'documents.get', { documentId: clear.item.id })).versions.find((v) => v.version === 2)!), 'utf8')));
  expect(clearStored.images).toHaveLength(1);
  const clearBytes = whiteboardImageBytes(clearStored.images![0]!.data);
  expect(clearBytes.ok).toBe(true);
  if (clearBytes.ok) {
    expect(inspectWhiteboardImage(clearBytes.bytes, 'stored')).toEqual({ ok: true, mime: 'image/png', width: 64, height: 48 });
    measures.push(`relevé, PNG transparent collé rangé : ${pngFacts(clearBytes.bytes)}`);
    storedBytes.push(`PNG transparent collé : ${clearStored.images![0]!.data}`);
  }
  // Encodeur de la fenêtre seul (l'appel de l'entrée des images, sans collage) : image grise unie, PNG et JPEG. Sert à
  // savoir si un contenu gris change le type de couleur ou le nombre de composantes écrits.
  const gray = `g.fillStyle = 'rgb(128, 128, 128)'; g.fillRect(0, 0, 64, 48);`;
  measures.push(`relevé, encodeur de la fenêtre, gris uni opaque, PNG : ${pngFacts(await drawn(page, 'image/png', 64, 48, gray))}`);
  measures.push(`relevé, encodeur de la fenêtre, gris uni, JPEG (qualité 0,95) : ${jpegFacts(await drawn(page, 'image/jpeg', 64, 48, gray))}`);
  await page.getByTestId('diagram-close').click();
  await expect(page.getByTestId('diagrams-tab')).toBeVisible();

  // ===== Tableau blanc aux bornes : 20 images, près de 2 Mio. Lu, modifié, annulé 50 fois, rangé, imprimé.
  const memory = () => page.evaluate(() => Math.round(((globalThis as any).performance.memory?.usedJSHeapSize ?? 0) / 1024 / 1024));
  const heapBefore = await memory();
  let t = Date.now();
  await open(big.item.id);
  await expect(images).toHaveCount(20, { timeout: 120_000 });
  await expect.poll(async () => (await shownSizes()).filter((v) => v.startsWith(`${side}x${side}:`)).length, { timeout: 120_000 }).toBe(20);
  measures.push(`bornes : ouverture et affichage des 20 images ${Date.now() - t} ms`);
  // 50 déplacements de la note au clavier (chaque geste revalide le modèle entier, images comprises), puis 50 annulations.
  await plan.focus();
  await page.keyboard.press('Home');
  t = Date.now();
  for (let k = 0; k < 50; k++) await page.keyboard.press('Alt+ArrowRight');
  await expect(announce).toHaveText('« Photos de l’atelier » déplacé vers la droite.');
  measures.push(`bornes : 50 déplacements au clavier ${Date.now() - t} ms`);
  const heapMoved = await memory();
  t = Date.now();
  for (let k = 0; k < 50; k++) await page.keyboard.press('Control+KeyZ');
  await expect(page.getByTestId('diagram-undo')).toBeDisabled();
  measures.push(`bornes : 50 annulations ${Date.now() - t} ms ; mémoire JS de la fenêtre ${heapBefore} Mio avant, ${heapMoved} Mio après 50 gestes, ${await memory()} Mio après annulation`);
  await expect(images).toHaveCount(20);
  // Rangé : une nouvelle version, relue égale.
  await page.keyboard.press('Alt+ArrowDown');
  t = Date.now();
  await page.keyboard.press('Control+KeyS');
  await expect(announce).toHaveText('Version 2 du tableau blanc enregistrée.', { timeout: 60_000 });
  measures.push(`bornes : enregistrement ${Date.now() - t} ms`);
  const bigRead = await api<Reading>(page, 'documents.readDiagram', { documentId: big.item.id });
  expect(bigRead.content.images).toEqual(full.images);
  // Imprimé : PDF réel, vingt images dessinées.
  const bigPdf = join(s.root, 'bornes.pdf');
  await saveDialogTo(app, bigPdf);
  t = Date.now();
  await exporterSchema(page, 'pdf');
  await pdfSurUnePageA4(page);
  await expect.poll(() => existsSync(bigPdf), { timeout: 180_000 }).toBe(true);
  measures.push(`bornes : PDF ${Date.now() - t} ms, ${readFileSync(bigPdf).length} octets`);
  expect((await pdfImages(bigPdf)).images).toBeGreaterThanOrEqual(20);
  expect(await Promise.race([page.evaluate(() => 1 + 1), new Promise((r) => setTimeout(() => r('figée'), 10_000))])).toBe(2);

  // ===== Aucune requête hors du poste, aucune violation de politique, aucune erreur de console.
  const printed = requests.filter((u) => /^pos-print:\/\/document\/[0-9a-f-]{36}$/.test(u));
  expect(printed.length).toBeGreaterThanOrEqual(2);
  const outside = requests.filter((u) => !/^(app|data|blob|devtools|chrome-extension|about):/i.test(u) && !printed.includes(u));
  expect(outside).toEqual([]);
  expect(requests.filter((u) => /exemple\.invalid/.test(u))).toEqual([]);
  expect(await page.evaluate(() => (globalThis as unknown as { __csp: string[] }).__csp)).toEqual([]);
  expect(errors).toEqual([]);
  for (const line of measures) console.log(`[TB-7 mesure] ${line}`);
  for (const line of storedBytes) console.log(`[TB-7 octets rangés] ${line}`);
  test.info().annotations.push(...measures.map((description) => ({ type: 'mesure', description })));
  await app.close();
});
