/**
 * TABLEAU-BLANC TB-7 — un tableau blanc qui porte des images, de bout en bout dans le service : version rangée (format 3,
 * octets des images dans le fichier `.posschema` de la version, aucune table ni fichier à part), exportée en SVG et en PDF
 * (politique `img-src data:` pour ce document seulement) ; aucun morceau des octets d'une image n'est dans l'export de
 * l'espace, anonymisé ou non (TB-D7 : aucun passage sur `anonymize.ts`). (La relecture sur un second poste, le lecteur seul
 * et le nom d'un autre compte ont été retirés avec le mode équipe, D-313.)
 */
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { decryptPayload } from '../../src/backend/modules/backup/crypto';
import { checkWhiteboard, diagramOutline, diagramSvg, parseDiagramBytes, type WhiteboardModel } from '../../src/core/diagrams';
import { PRINT_CSP, PRINT_CSP_IMAGES } from '../../src/core/documents/print-html';
import { exif, EXIF_AUTHOR, jpeg, jpegImage, pngImage, base64 } from '../fixtures/tableau-blanc/images';
import { sampleWhiteboard } from '../fixtures/tableau-blanc/models';
import { testEnv, type TestEnv } from '../helpers/backend';
import { fakePrinter } from '../helpers/print';
import { readFileSync } from '../../src/backend/util/fs';

const PW = 'mot-de-passe-de-test';

/** Tableau blanc d'exemple, plus un PNG décrit et un JPEG sans description. */
const boardWithImages = (): WhiteboardModel =>
  checkWhiteboard({ ...sampleWhiteboard(), schemaVersion: 3, images: [pngImage('i1', 64, 48, { x: 700, y: 0, w: 320, h: 240, label: 'Capture de Bernard' }), jpegImage('i2', 40, 30, { x: 700, y: 300 })] });

let env: TestEnv;
afterEach(() => env?.cleanup());

const refusal = async (call: Promise<unknown>): Promise<{ code: string; text: string }> => {
  try {
    await call;
  } catch (e) {
    const err = e as { code: string; message: string; details?: unknown };
    return { code: err.code, text: `${err.message} ${JSON.stringify(err.details ?? '')}` };
  }
  throw new Error('Un refus était attendu.');
};
const counts = (app: BackendApp) => {
  const db = app.requireSession().db;
  const n = (table: string) => Number(db.get<{ n: number }>(`SELECT COUNT(*) AS n FROM ${table}`)!.n);
  return { items: n('items'), details: n('document_details'), versions: n('document_versions'), events: n('events') };
};

describe('TB-7 — version avec images : rangée, exportée', () => {
  it('création (format 3, octets dans le fichier de la version), nouvelles versions relues ; SVG et PDF', async () => {
    const printer = fakePrinter();
    env = testEnv();
    const a = env.makeApp({ printer });
    await a.call('workspace.create', { directory: join(env.workspacesDir, 'A'), name: 'Espace' });
    const p = await a.call('projects.create', { name: 'Projet', methodKey: 'builtin.simple' });
    const model = boardWithImages();
    const d = await a.call('documents.createDiagram', { projectId: p.id, typeKey: 'document', title: 'Tableau à images', content: model });
    expect(d.versions).toHaveLength(1);
    const onA = await a.call('documents.readDiagram', { documentId: d.item.id });
    expect(onA.content).toEqual(model);
    expect(onA.content.schemaVersion).toBe(3);
    expect(onA.outline).toBe(diagramOutline(model));
    expect(onA.outline).toContain('Image : Capture de Bernard');
    expect(onA.outline).toContain('Image sans description');
    // Le texte de recherche est le plan : la description y est, jamais les octets.
    const row = a.requireSession().db.get<{ content_text: string }>('SELECT content_text FROM document_versions WHERE document_id = ?', d.item.id)!;
    expect(row.content_text).toBe(diagramOutline(model));
    expect(row.content_text).not.toContain(model.images![0]!.data.slice(0, 24));
    expect((await a.call('documents.search', { projectId: p.id, query: 'Capture' })).map((h) => h.document.item.id)).toEqual([d.item.id]);

    // Une image retirée et l'autre décrite : nouvelle version, relue.
    const next = checkWhiteboard({ ...model, images: [{ ...model.images![1]!, label: 'Photo du tableau de l’atelier' }] });
    await a.call('documents.saveDiagramVersion', { documentId: d.item.id, baseVersion: 1, content: next });
    const again = await a.call('documents.readDiagram', { documentId: d.item.id });
    expect(again).toMatchObject({ version: 2, latestVersion: 2 });
    expect(again.content).toEqual(next);
    // Sans image, retour à la version 2 du format : même document, relu.
    const plain = checkWhiteboard(sampleWhiteboard());
    await a.call('documents.saveDiagramVersion', { documentId: d.item.id, baseVersion: 2, content: plain });
    expect((await a.call('documents.readDiagram', { documentId: d.item.id })).content).toEqual(plain);

    // Exports de la version 1 (deux images).
    const first = d.versions[0]!.id;
    const svgTarget = join(env.root, 'tableau.svg');
    const svg = await a.call('documents.exportDiagram', { documentId: d.item.id, versionId: first, format: 'svg', targetPath: svgTarget });
    expect(svg).toMatchObject({ format: 'svg', version: 1 });
    const written = readFileSync(svgTarget, 'utf8');
    expect(written).toBe(diagramSvg(model, { title: 'Tableau à images' }).svg);
    expect((written.match(/<image /g) ?? []).length).toBe(2);
    expect(written).toContain(`href="data:image/png;base64,${model.images![0]!.data}"`);
    expect(written).toContain(`href="data:image/jpeg;base64,${model.images![1]!.data}"`);

    const pdfTarget = join(env.root, 'tableau.pdf');
    printer.calls.length = 0;
    expect(await a.call('documents.exportDiagram', { documentId: d.item.id, versionId: first, format: 'pdf', targetPath: pdfTarget })).toMatchObject({ format: 'pdf', version: 1 });
    expect(printer.calls).toHaveLength(1);
    const html = printer.calls[0]!.html;
    expect(html).toContain(`content="${PRINT_CSP_IMAGES}"`);
    expect(html).not.toContain(`content="${PRINT_CSP}"`);
    expect((html.match(/<image /g) ?? []).length).toBe(2);
    expect(html).not.toMatch(/<img[\s>]|<script|<link|<iframe/i);
    expect(html.indexOf('Image : Capture de Bernard')).toBeGreaterThan(html.indexOf('</svg>'));
    // La dernière version (sans image) s'imprime avec la politique d'avant.
    printer.calls.length = 0;
    await a.call('documents.exportDiagram', { documentId: d.item.id, format: 'pdf', targetPath: join(env.root, 'sans-image.pdf') });
    expect(printer.calls[0]!.html).toContain(`content="${PRINT_CSP}"`);
    expect(printer.calls[0]!.html).not.toMatch(/<image |img-src data:/);
  });

  it('le fichier rangé est celui du noyau : format 3, images revalidées à la lecture ; une image à métadonnées est refusée, rien n’est écrit', async () => {
    env = testEnv();
    const app = env.makeApp({ printer: fakePrinter() });
    await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'WS' });
    const projectId = (await app.call('projects.create', { name: 'Projet', methodKey: 'builtin.simple' })).id;
    const model = boardWithImages();
    const d = await app.call('documents.createDiagram', { projectId, typeKey: 'document', title: 'Tableau', content: model });
    const v = d.versions[0]!;
    expect(v.fileName.endsWith('.posschema')).toBe(true);
    expect(v.intact).toBe(true);
    // Fichier de la version : le JSON du noyau, format 3, images comprises ; relu et revalidé par le noyau.
    expect(readFileSync(v.absolutePath, 'utf8')).toBe(JSON.stringify(model));
    expect(parseDiagramBytes(readFileSync(v.absolutePath))).toEqual(model);
    expect(readFileSync(v.absolutePath, 'utf8').startsWith('{"schemaVersion":3,"kind":"whiteboard",')).toBe(true);
    const before = counts(app);
    const withExif = { ...model, images: [{ ...model.images![1]!, data: base64(jpeg(40, 30, { extra: [exif()] })) }] };
    for (const [content, message] of [
      [withExif, /métadonnées \(segment APP1\) non admises au rangement/],
      [{ ...model, schemaVersion: 2 }, /un tableau blanc qui porte des images s’écrit en version 3/],
      [{ ...sampleWhiteboard(), schemaVersion: 3 }, /un tableau blanc sans image s’écrit en version 2/],
      [{ ...model, images: [{ ...model.images![0]!, src: 'https://exemple.invalid/x.png' }] }, /Image : champ inconnu « src »/],
      [{ ...model, images: [{ ...model.images![0]!, mime: 'image/jpeg' }] }, /type annoncé \(image\/jpeg\) différent du type des octets \(image\/png\)/],
    ] as [unknown, RegExp][]) {
      const created = await refusal(app.call('documents.createDiagram', { projectId, typeKey: 'document', title: 'Refusé', content: content as never }));
      expect(created.code).toBe('VALIDATION');
      expect(created.text).toMatch(message);
      const versioned = await refusal(app.call('documents.saveDiagramVersion', { documentId: d.item.id, baseVersion: 1, content: content as never }));
      expect(versioned.code).toBe('VALIDATION');
      expect(versioned.text).toMatch(message);
    }
    expect(counts(app)).toEqual(before);
    expect(EXIF_AUTHOR).toBe('Bernard Lemoine');
  });
});

describe('TB-7, TB-D7 — export d’un espace qui contient un tableau blanc à images', () => {
  it('aucun morceau du base64 d’une image n’est dans l’export, anonymisé ou non', async () => {
    env = testEnv();
    const app = env.makeApp({ printer: fakePrinter() });
    await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Espace' });
    const project = await app.call('projects.create', { name: 'Alpha', methodKey: 'builtin.simple' });
    const model = boardWithImages();
    const d = await app.call('documents.createDiagram', { projectId: project.id, typeKey: 'document', title: 'Tableau à images', content: model });
    const text = app.requireSession().db.get<{ content_text: string }>('SELECT content_text FROM document_versions WHERE document_id = ?', d.item.id)!.content_text;
    expect(text).toContain('Image : Capture de Bernard');
    // Les octets des images vivent dans le fichier de la version, et là seulement.
    expect(readFileSync(d.versions[0]!.absolutePath, 'utf8')).toContain(model.images![0]!.data);

    const sorties = join(env.root, 'sorties');
    mkdirSync(sorties, { recursive: true });
    const morsels = model.images!.flatMap((image) => [image.data.slice(0, 40), image.data.slice(40, 80), image.data.slice(-44)]);
    for (const [name, privacy] of [['anonyme.json', { anonymizeOthers: true }], ['complet.json', undefined]] as const) {
      const target = join(sorties, name);
      await app.call('backup.exportData', { destination: target, password: PW, ...(privacy ? { privacy } : {}) });
      const raw = (await decryptPayload(target, { password: PW })).plain.toString('utf8');
      // Aucun octet d'image dans l'export, anonymisé ou non : seul l'inventaire des fichiers y est (chemin, taille, empreinte).
      for (const morsel of morsels) expect(raw, name).not.toContain(morsel);
      expect(raw).not.toMatch(/data:image\//);
    }
  });
});
