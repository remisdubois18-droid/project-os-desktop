/**
 * TABLEAU-BLANC TB-3 — un tableau blanc rangé comme un schéma, par l'API réelle et **sans méthode nouvelle** :
 * `documents.createDiagram` (version 1), `documents.saveDiagramVersion` (`baseVersion` exigée), `documents.readDiagram`,
 * `documents.exportDiagram` (SVG et PDF depuis la version rangée ; `.vsdx` refusé avant toute écriture) et
 * `documents.exportDiagramPng`. Refus nommés en français, rien d'écrit après un refus, projet non modifiable refusé.
 * (Imprimeur : double d'essai ; l'impression réelle d'un tableau blanc relève de TB-6.)
 */
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { diagramOutline, diagramSvg, parseDiagramBytes, pngScaleFor, pngSize } from '../../src/core/diagrams';
import { PRINT_CSP } from '../../src/core/documents/print-html';
import { whiteboardSvg } from '../../src/core/diagrams/whiteboard-svg';
import { sampleMindmap } from '../fixtures/schemas/models';
import { hostileWhiteboard, sampleWhiteboard, worstCaseSvgWhiteboard } from '../fixtures/tableau-blanc/models';
import { makePng } from '../fixtures/visionneuse/image-builder';
import { testEnv, type TestEnv } from '../helpers/backend';
import { FAKE_PDF, fakePrinter, type FakePrinter } from '../helpers/print';
import { existsSync, readFileSync } from '../../src/backend/util/fs';

let env: TestEnv;
let app: BackendApp;
let printer: FakePrinter;
let projectId: string;

beforeEach(async () => {
  env = testEnv();
  printer = fakePrinter();
  app = env.makeApp({ printer });
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'WS' });
  projectId = (await app.call('projects.create', { name: 'Premier projet', methodKey: 'builtin.simple' })).id;
});
afterEach(() => env.cleanup());

const create = (content: unknown, title = 'Tableau de l’atelier') => app.call('documents.createDiagram', { projectId, typeKey: 'document', title, content: content as never });
const counts = () => {
  const db = app.requireSession().db;
  return {
    items: Number(db.get<{ n: number }>('SELECT COUNT(*) AS n FROM items')!.n),
    details: Number(db.get<{ n: number }>('SELECT COUNT(*) AS n FROM document_details')!.n),
    versions: Number(db.get<{ n: number }>('SELECT COUNT(*) AS n FROM document_versions')!.n),
    events: Number(db.get<{ n: number }>('SELECT COUNT(*) AS n FROM events')!.n),
  };
};
const refusal = async (call: Promise<unknown>): Promise<{ code: string; message: string; text: string }> => {
  try {
    await call;
  } catch (e) {
    const err = e as { code: string; message: string; details?: unknown };
    return { code: err.code, message: err.message, text: `${err.message} ${JSON.stringify(err.details ?? '')}` };
  }
  throw new Error('Un refus était attendu.');
};

describe('TB-3 — créer, enregistrer, relire un tableau blanc', () => {
  it('création : version 1, fichier .posschema écrit par le noyau, plan rangé comme texte de recherche', async () => {
    const d = await create(sampleWhiteboard());
    expect(d.versions).toHaveLength(1);
    const v = d.versions[0]!;
    expect(v.version).toBe(1);
    expect(v.fileName.endsWith('.posschema')).toBe(true);
    expect(v.intact).toBe(true);
    expect(parseDiagramBytes(readFileSync(v.absolutePath))).toEqual(sampleWhiteboard());
    expect(readFileSync(v.absolutePath, 'utf8')).toBe(JSON.stringify(sampleWhiteboard()));
    const text = app.requireSession().db.get<{ content_text: string }>('SELECT content_text FROM document_versions WHERE id = ?', v.id)!.content_text;
    expect(text).toBe(diagramOutline(sampleWhiteboard()));
    expect(text).toContain('Note : À faire lundi');
    expect(text).toContain('  appeler la banque');
    expect(text).toContain('2 tracés à main levée, sans équivalent textuel');
    expect(text).not.toContain('tache-secrete-0001');
    expect((await app.call('documents.search', { projectId, query: 'banque' })).map((h) => h.document.item.id)).toEqual([d.item.id]);
    expect(await app.call('documents.search', { projectId, query: 'tache-secrete' })).toEqual([]);
    expect((await app.call('documents.listDiagrams', { projectId })).map((x) => x.item.id)).toEqual([d.item.id]);
  });

  it('relecture : même tableau blanc, numéro de version, plan ; nouvelle version avec `baseVersion` ; l’ancienne se relit', async () => {
    const d = await create(sampleWhiteboard());
    const read = await app.call('documents.readDiagram', { documentId: d.item.id });
    expect(read).toMatchObject({ documentId: d.item.id, version: 1, latestVersion: 1, title: 'Tableau de l’atelier' });
    expect(read.content).toEqual(sampleWhiteboard());
    expect(read.outline).toBe(diagramOutline(sampleWhiteboard()));

    const next = sampleWhiteboard();
    next.nodes.push({ id: 'e6', label: 'Ajout du mardi', shape: 'note', x: 600, y: 300 });
    next.strokes.push({ id: 't3', color: 'green', width: 'thick', points: [0, 0, 10.5, 10.5] });
    const saved = await app.call('documents.saveDiagramVersion', { documentId: d.item.id, baseVersion: 1, content: next, note: 'Séance du mardi' });
    expect(saved.versions.map((x) => x.version)).toEqual([1, 2]);
    const latest = await app.call('documents.readDiagram', { documentId: d.item.id });
    expect(latest).toMatchObject({ version: 2, latestVersion: 2 });
    expect(latest.content).toEqual(next);
    expect(latest.outline).toContain('Note : Ajout du mardi');
    const first = await app.call('documents.readDiagram', { documentId: d.item.id, versionId: d.versions[0]!.id });
    expect(first).toMatchObject({ version: 1, latestVersion: 2 });
    expect(first.content).toEqual(sampleWhiteboard());
    // Un schéma peut changer de sorte d'une version à l'autre (même document, même règle qu'entre carte et procédure).
    const mixed = await app.call('documents.saveDiagramVersion', { documentId: d.item.id, baseVersion: 2, content: sampleMindmap() });
    expect(mixed.versions).toHaveLength(3);
    expect((await app.call('documents.readDiagram', { documentId: d.item.id })).content.kind).toBe('mindmap');
  });

  it('refus nommés, sans aucune écriture : version, forme, bornes, structure, conflit de version', async () => {
    const d = await create(sampleWhiteboard());
    const before = counts();
    const board = sampleWhiteboard();
    const cases: [unknown, RegExp][] = [
      [{ ...board, schemaVersion: 1 }, /un tableau blanc s’écrit en version 2/],
      // TB-7 : la version 3 est celle d'un tableau blanc à image ; sans image, elle est refusée (version 2 attendue).
      [{ ...board, schemaVersion: 3 }, /un tableau blanc sans image s’écrit en version 2/],
      [{ ...board, schemaVersion: 4 }, /ce tableau blanc s’écrit en version 2/],
      [{ ...board, schemaVersion: 5 }, /ce tableau blanc s’écrit en version 2/],
      [{ ...board, schemaVersion: 6 }, /un tableau blanc s’écrit en version 2/],
      [{ ...board, images: [] }, /Tableau blanc : liste d’images vide/],
      [{ ...board, nodes: [{ id: 'a', label: 'A', shape: 'topic', x: 0, y: 0 }], edges: [] }, /Élément : forme inconnue/],
      [{ ...board, nodes: [{ id: 'a', label: Array.from({ length: 31 }, () => 'x').join('\n'), shape: 'note', x: 0, y: 0 }], edges: [] }, /Note : plus de 30 lignes/],
      [{ ...board, nodes: [{ id: 'a', label: 'deux\nlignes', shape: 'rect', x: 0, y: 0 }], edges: [] }, /ce tableau blanc s’écrit en version 5/],
      [{ ...board, strokes: [{ id: 't1', color: 'red', width: 'thin', points: Array.from({ length: 10_002 }, () => 0) }] }, /Tracé « t1 » : plus de 5000 points/],
      [{ ...board, strokes: [{ id: 't1', color: 'red', width: 'thin', points: [0, 0, 0.123, 0] }] }, /position non arrondie au dixième/],
      [{ ...board, edges: [{ from: 'e1', to: 'absent' }] }, /Flèche vers un élément absent « absent »/],
      [{ ...board, nodes: [{ id: 'a', label: 'A', shape: 'rect', x: 0, y: 0, itemId: 'tache-1' }], edges: [] }, /seule une note peut désigner une tâche/],
    ];
    for (const [content, message] of cases) {
      const created = await refusal(create(content, 'Refusé'));
      expect(created.code).toBe('VALIDATION');
      expect(created.text).toMatch(message);
      const versioned = await refusal(app.call('documents.saveDiagramVersion', { documentId: d.item.id, baseVersion: 1, content: content as never }));
      expect(versioned.code).toBe('VALIDATION');
      expect(versioned.text).toMatch(message);
    }
    expect((await refusal(app.call('documents.saveDiagramVersion', { documentId: d.item.id, content: board } as never))).code).toBe('VALIDATION');
    expect(counts()).toEqual(before);
    await app.call('documents.saveDiagramVersion', { documentId: d.item.id, baseVersion: 1, content: board });
    const stale = counts();
    expect((await refusal(app.call('documents.saveDiagramVersion', { documentId: d.item.id, baseVersion: 1, content: board }))).code).toBe('CONFLICT');
    expect(counts()).toEqual(stale);
  });

  it('projet non modifiable (clos, puis archivé) : création et version refusées, lecture gardée', async () => {
    const d = await create(sampleWhiteboard());
    const p = await app.call('projects.get', { id: projectId });
    const closed = await app.call('projects.close', { id: projectId, rev: p.project.rev, kind: 'approved', comment: 'Fin de l’essai' });
    const before = counts();
    expect(['FORBIDDEN', 'IMMUTABLE']).toContain((await refusal(create(sampleWhiteboard(), 'Autre'))).code);
    expect(['FORBIDDEN', 'IMMUTABLE']).toContain((await refusal(app.call('documents.saveDiagramVersion', { documentId: d.item.id, baseVersion: 1, content: sampleWhiteboard() }))).code);
    expect(counts()).toEqual(before);
    await app.call('projects.archive', { id: projectId, rev: closed.rev });
    const archived = counts();
    await expect(create(sampleWhiteboard(), 'Autre')).rejects.toBeDefined();
    await expect(app.call('documents.saveDiagramVersion', { documentId: d.item.id, baseVersion: 1, content: sampleWhiteboard() })).rejects.toBeDefined();
    expect(counts()).toEqual(archived);
    expect((await app.call('documents.readDiagram', { documentId: d.item.id })).content).toEqual(sampleWhiteboard());
  });
});

describe('TB-3 — exports d’un tableau blanc par le service, depuis la version rangée', () => {
  it('SVG : le dessin de l’écrivain du noyau pour la version rangée, titre du document compris ; aucun événement', async () => {
    const d = await create(sampleWhiteboard());
    const before = counts();
    const target = join(env.root, 'tableau.svg');
    const r = await app.call('documents.exportDiagram', { documentId: d.item.id, format: 'svg', targetPath: target });
    expect(r).toMatchObject({ path: target, format: 'svg', version: 1, replaced: false });
    const svg = readFileSync(target, 'utf8');
    expect(svg).toBe(whiteboardSvg(sampleWhiteboard(), { title: 'Tableau de l’atelier' }).svg);
    expect(svg).toContain('<polyline ');
    expect(svg).not.toContain('tache-secrete-0001');
    expect(counts()).toEqual(before);
  });

  it('SVG d’une version ancienne par son identifiant ; libellés hostiles gardés en texte', async () => {
    const d = await create(hostileWhiteboard(), '<script>alert(0)</script>');
    await app.call('documents.saveDiagramVersion', { documentId: d.item.id, baseVersion: 1, content: sampleWhiteboard() });
    const target = join(env.root, 'ancien.svg');
    const r = await app.call('documents.exportDiagram', { documentId: d.item.id, versionId: d.versions[0]!.id, format: 'svg', targetPath: target });
    expect(r.version).toBe(1);
    const svg = readFileSync(target, 'utf8');
    expect(svg).toBe(whiteboardSvg(hostileWhiteboard(), { title: '<script>alert(0)</script>' }).svg);
    expect(svg).not.toMatch(/<script|<foreignObject|<image|<style|<a[\s>]/i);
    // Les textes hostiles (« href= », « url( ») ne sont que du texte : aucune balise ne porte de lien ni de style.
    for (const tag of svg.match(/<[^>]*>/g) ?? []) {
      expect(tag).toMatch(/^<\/?[a-zA-Z][a-zA-Z0-9]*(\s+[a-zA-Z][a-zA-Z0-9:-]*="[^"<>]*")*\s*\/?>$/);
      expect(tag).not.toMatch(/href|style=|url\(|\son[a-z]+=/i);
    }
    expect(svg).toContain('&lt;script&gt;alert(1)&lt;/script&gt;');
  });

  it('PDF : figure (SVG du noyau, en ligne) puis plan ; libellé « Tableau blanc » ; `%PDF-` contrôlé', async () => {
    const d = await create(sampleWhiteboard());
    const before = counts();
    const target = join(env.root, 'tableau.pdf');
    const r = await app.call('documents.exportDiagram', { documentId: d.item.id, format: 'pdf', targetPath: target });
    expect(r).toMatchObject({ path: target, format: 'pdf', version: 1, replaced: false });
    const pdf = readFileSync(target);
    expect(pdf.subarray(0, 5).toString('latin1')).toBe('%PDF-');
    expect(pdf.equals(Buffer.from(FAKE_PDF))).toBe(true);
    expect(printer.calls).toHaveLength(1);
    const { html, options } = printer.calls[0]!;
    expect(options).toEqual({ orientation: 'landscape', pageSize: 'A4' });
    expect(html).toContain(`content="${PRINT_CSP.replace(/"/g, '&quot;')}"`);
    expect(html).toContain('<h1>Tableau de l’atelier</h1>');
    expect(html).toMatch(/· Tableau blanc · version 1</);
    expect(html).toContain(diagramSvg(sampleWhiteboard()).svg.replace('<svg ', '<svg style="max-width: 100%; max-height: 130mm; height: auto;" '));
    expect(html.indexOf('Note : À faire lundi')).toBeGreaterThan(html.indexOf('</svg>'));
    expect(html).toContain('« Instruction » → « Complet ? » (ensuite)');
    expect(html).not.toContain('tache-secrete-0001');
    expect(html).not.toMatch(/<script|<img|<image|<link|<iframe|href=|url\(/i);
    expect(counts()).toEqual(before);
  });

  it('`.vsdx` : refusé en français avant toute écriture, en renvoyant au SVG, au PNG ou au PDF ; aucun fichier', async () => {
    const d = await create(sampleWhiteboard());
    const before = counts();
    const target = join(env.root, 'tableau.vsdx');
    const r = await refusal(app.call('documents.exportDiagram', { documentId: d.item.id, format: 'vsdx', targetPath: target }));
    expect(r.code).toBe('VALIDATION');
    expect(r.message).toBe('Un tableau blanc ne s’exporte pas en .vsdx : exportez-le en SVG, en PNG ou en PDF. Rien n’a été écrit.');
    expect(existsSync(target)).toBe(false);
    expect(printer.calls).toHaveLength(0);
    expect(counts()).toEqual(before);
    // Une carte d'idées du même projet s'exporte toujours en `.vsdx`.
    const map = await create(sampleMindmap(), 'Carte');
    const ok = join(env.root, 'carte.vsdx');
    expect((await app.call('documents.exportDiagram', { documentId: map.item.id, format: 'vsdx', targetPath: ok })).format).toBe('vsdx');
    expect(existsSync(ok)).toBe(true);
  });

  it('PNG : l’image aux dimensions du dessin du noyau est admise ; d’autres dimensions sont refusées, aucun fichier', async () => {
    const d = await create(sampleWhiteboard());
    const drawing = diagramSvg(sampleWhiteboard(), { title: 'Tableau de l’atelier' });
    const size = pngSize(drawing, pngScaleFor(drawing)!);
    const target = join(env.root, 'tableau.png');
    const r = await app.call('documents.exportDiagramPng', { documentId: d.item.id, targetPath: target, png: makePng(size.width, size.height).toString('base64') });
    expect(r).toMatchObject({ format: 'png', version: 1, width: size.width, height: size.height });
    expect(existsSync(target)).toBe(true);
    const wrong = join(env.root, 'faux.png');
    const refused = await refusal(app.call('documents.exportDiagramPng', { documentId: d.item.id, targetPath: wrong, png: makePng(size.width + 1, size.height).toString('base64') }));
    expect(refused.code).toBe('VALIDATION');
    expect(refused.message).toMatch(/ne sont pas celles du dessin de ce schéma/);
    expect(existsSync(wrong)).toBe(false);
  });

  it('PDF d’un tableau blanc dont le SVG dépasse 20 Mio : refusé en le disant, rien n’est imprimé ni écrit ; le SVG reste possible', async () => {
    const worst = worstCaseSvgWhiteboard();
    const d = await create(worst, 'Pire cas');
    expect(d.versions).toHaveLength(1);
    const target = join(env.root, 'pire.pdf');
    const r = await refusal(app.call('documents.exportDiagram', { documentId: d.item.id, format: 'pdf', targetPath: target }));
    expect(r.code).toBe('VALIDATION');
    expect(r.message).toBe('Impression impossible : le document dépasse 20 Mio. Réduisez le contenu, puis recommencez.');
    expect(existsSync(target)).toBe(false);
    expect(printer.calls).toHaveLength(0);
    const svgTarget = join(env.root, 'pire.svg');
    const svg = await app.call('documents.exportDiagram', { documentId: d.item.id, format: 'svg', targetPath: svgTarget });
    expect(svg.size).toBeGreaterThan(20 * 1024 * 1024);
    expect(existsSync(svgTarget)).toBe(true);
  });
});
