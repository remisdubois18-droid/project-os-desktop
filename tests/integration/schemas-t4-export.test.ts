/**
 * SCHEMAS T4 — exports PDF et PNG d'un schéma.
 * PDF : par le port d'impression existant ; la figure passe à `printHtml` sous forme de **modèle** relu par le service, jamais
 * de SVG venu de l'écran ; le plan textuel suit la figure ; `%PDF-` contrôlé avant écriture. (Imprimeur : double d'essai ;
 * l'impression réelle est éprouvée par `tests/e2e/schemas-t4-exports.spec.ts`.)
 * PNG : seule exception — dessiné dans la fenêtre ; le service contrôle le droit de lire le document, la signature, la
 * structure, les dimensions (celles du dessin du noyau, à un facteur entier près) et la taille avant d'écrire.
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { crc32 } from 'node:zlib';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { diagramSvg, DIAGRAM_PNG_LIMITS, type DiagramModel } from '../../src/core/diagrams';
import { PRINT_CSP } from '../../src/core/documents/print-html';
import { hostileMindmap, sampleMindmap, sampleProcedure } from '../fixtures/schemas/models';
import { makePng } from '../fixtures/visionneuse/image-builder';
import { testEnv, type TestEnv } from '../helpers/backend';
import { FAKE_PDF, fakePrinter, type FakePrinter } from '../helpers/print';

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

const create = async (content: DiagramModel, title: string) => (await app.call('documents.createDiagram', { projectId, typeKey: 'document', title, content })).item.id;
const events = () => Number(app.requireSession().db.get<{ n: number }>('SELECT COUNT(*) AS n FROM events')!.n);
const refusal = async (call: Promise<unknown>): Promise<{ code: string; message: string }> => {
  try {
    await call;
  } catch (e) {
    return e as { code: string; message: string };
  }
  throw new Error('Un refus était attendu.');
};

describe('SCHEMAS T4 — export PDF', () => {
  it('le document imprimé porte la figure (SVG du noyau, en ligne) puis le plan ; le PDF est écrit tel que rendu par l’imprimeur', async () => {
    const id = await create(sampleProcedure(), 'Instruction d’une demande');
    const before = events();
    const target = join(env.root, 'procedure.pdf');
    const r = await app.call('documents.exportDiagram', { documentId: id, format: 'pdf', targetPath: target });
    expect(r).toMatchObject({ path: target, format: 'pdf', version: 1, replaced: false });
    expect(readFileSync(target).equals(Buffer.from(FAKE_PDF))).toBe(true);
    expect(printer.calls).toHaveLength(1);
    const { html, options } = printer.calls[0]!;
    expect(options).toEqual({ orientation: 'landscape', pageSize: 'A4' });
    expect(html).toContain(`content="${PRINT_CSP.replace(/"/g, '&quot;')}"`);
    expect(html).toContain('<h1>Instruction d’une demande</h1>');
    // La figure est exactement le dessin du noyau pour la version rangée.
    const drawn = diagramSvg(sampleProcedure()).svg;
    expect(html).toContain(drawn.replace('<svg ', '<svg style="max-width: 100%; height: auto;" '));
    // Le plan suit la figure.
    expect(html.indexOf('1. Début : Réception de la demande')).toBeGreaterThan(html.indexOf('</svg>'));
    expect(html).toContain('si « Oui » alors étape 4 ; si « Non » alors étape 2');
    expect(html).toMatch(/Produit par Project OS le \d+ \S+ \d{4} à \d\d:\d\d/);
    expect(html).not.toMatch(/<script|<img|<link|<iframe|href=|url\(/i);
    expect(events()).toBe(before);
  });

  it('une version ancienne s’imprime par son identifiant ; la version dit laquelle', async () => {
    const id = await create(sampleMindmap(), 'Carte');
    const d = await app.call('documents.saveDiagramVersion', { documentId: id, baseVersion: 1, content: sampleProcedure() });
    const r = await app.call('documents.exportDiagram', { documentId: id, versionId: d.versions[0]!.id, format: 'pdf', targetPath: join(env.root, 'v1.pdf') });
    expect(r.version).toBe(1);
    expect(printer.calls[0]!.html).toContain('>Refonte du site</tspan>');
    expect(printer.calls[0]!.html).toContain('version 1');
    expect(printer.calls[0]!.html).not.toContain('tache-secrete-0001');
  });

  it('libellés et titre hostiles : échappés dans le document imprimé', async () => {
    const id = await create(hostileMindmap(), '<script>alert(0)</script>');
    await app.call('documents.exportDiagram', { documentId: id, format: 'pdf', targetPath: join(env.root, 'hostile.pdf') });
    const html = printer.calls[0]!.html;
    for (const tag of html.match(/<[^>]*>/g) ?? []) expect(tag).toMatch(/^<\/?[a-zA-Z!][a-zA-Z0-9]*(\s+[a-zA-Z][a-zA-Z0-9:-]*(="[^"<>]*")?)*\s*\/?>$/);
    expect(html.replace(/<[^>]*>/g, '')).not.toMatch(/[<>]/);
    expect(html).toContain('<h1>&lt;script&gt;alert(0)&lt;/script&gt;</h1>');
  });

  it('l’imprimeur ne rend pas un PDF : rien n’est écrit', async () => {
    const id = await create(sampleMindmap(), 'Carte');
    printer.htmlToPdf = async () => new TextEncoder().encode('<html>pas un PDF</html>');
    const target = join(env.root, 'faux.pdf');
    const r = await refusal(app.call('documents.exportDiagram', { documentId: id, format: 'pdf', targetPath: target }));
    expect(r.code).toBe('VALIDATION');
    expect(r.message).toBe('L’impression n’a pas produit un PDF ; rien n’a été écrit.');
    expect(existsSync(target)).toBe(false);
  });

  it('destination refusée : rien n’est imprimé ; sans imprimeur (hors de l’application) : refus propre', async () => {
    const id = await create(sampleMindmap(), 'Carte');
    const existing = join(env.root, 'existe.pdf');
    writeFileSync(existing, 'ancien');
    expect((await refusal(app.call('documents.exportDiagram', { documentId: id, format: 'pdf', targetPath: existing }))).code).toBe('CONFLICT');
    expect((await refusal(app.call('documents.exportDiagram', { documentId: id, format: 'pdf', targetPath: join(env.workspacesDir, 'ws', 'dedans.pdf') }))).code).toBeDefined();
    expect(printer.calls).toHaveLength(0);
    expect(readFileSync(existing, 'utf8')).toBe('ancien');
    const bare = env.makeApp({ settingsDir: join(env.root, 'reglages-2') });
    await bare.call('workspace.create', { directory: join(env.workspacesDir, 'ws2'), name: 'WS2' });
    const p2 = (await bare.call('projects.create', { name: 'P2', methodKey: 'builtin.simple' })).id;
    const id2 = (await bare.call('documents.createDiagram', { projectId: p2, typeKey: 'document', title: 'Carte', content: sampleMindmap() })).item.id;
    const out = join(env.root, 'sans-imprimeur.pdf');
    expect((await refusal(bare.call('documents.exportDiagram', { documentId: id2, format: 'pdf', targetPath: out }))).code).toBe('UNSUPPORTED');
    expect(existsSync(out)).toBe(false);
  });

  it('version non valide : rien n’est imprimé', async () => {
    const id = await create(sampleMindmap(), 'Carte');
    const d = await app.call('documents.get', { documentId: id });
    writeFileSync(d.workingPath!, '{"schemaVersion":1,"kind":"mindmap","nodes":[],"edges":[],"svg":"<svg onload=alert(1)/>"}');
    await app.call('documents.syncExternal', { documentId: id });
    expect((await refusal(app.call('documents.exportDiagram', { documentId: id, format: 'pdf', targetPath: join(env.root, 'refuse.pdf') }))).code).toBe('VALIDATION');
    expect(printer.calls).toHaveLength(0);
  });
});

describe('SCHEMAS T4 — export PNG (dessiné dans la fenêtre, contrôlé par le service)', () => {
  const dims = (model: DiagramModel, title: string) => diagramSvg(model, { title });
  const b64 = (bytes: Uint8Array) => Buffer.from(bytes).toString('base64');
  const png = async (documentId: string, bytes: Uint8Array, name = 'schema.png', extra: Record<string, unknown> = {}) => app.call('documents.exportDiagramPng', { documentId, png: b64(bytes), targetPath: join(env.root, name), ...extra } as never);

  it('PNG aux dimensions du dessin (facteur 2) : écrit à l’octet près ; dimensions rendues', async () => {
    const id = await create(sampleMindmap(), 'Carte');
    const { width, height } = dims(sampleMindmap(), 'Carte');
    const image = makePng(width * 2, height * 2);
    const before = events();
    const r = await png(id, image);
    expect(r).toMatchObject({ format: 'png', version: 1, width: width * 2, height: height * 2, size: image.length, replaced: false });
    expect(readFileSync(r.path).equals(image)).toBe(true);
    expect(events()).toBe(before);
    // Facteur 1 accepté aussi ; l'extension est complétée.
    expect((await png(id, makePng(width, height), 'petit')).path).toBe(join(env.root, 'petit.png'));
  });

  it.each([
    ['un JPEG', () => Buffer.from('/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAIBAQEBAQIBAQECAgICAgQDAgICAgUEBAMEBgUGBgYFBgYGBwkIBgcJBwYGCAsICQoKCgoKBggLDAsKDAkKCgr/', 'base64'), /n’est pas un PNG/],
    ['un SVG', () => Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" onload="alert(1)"/>'), /n’est pas un PNG/],
    ['un programme renommé', () => Buffer.concat([Buffer.from('MZ'), Buffer.alloc(200)]), /n’est pas un PNG/],
    ['la seule signature', () => Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), /PNG incomplet|n’est pas un PNG/],
    ['un PNG tronqué', (w: number, h: number) => makePng(w, h).subarray(0, 60), /PNG incomplet/],
    ['un PNG suivi d’autres octets', (w: number, h: number) => Buffer.concat([makePng(w, h), Buffer.from('<script>alert(1)</script>')]), /octets après la fin/],
    ['un PNG à la somme de contrôle fausse', (w: number, h: number) => { const b = Buffer.from(makePng(w, h)); b[b.length - 20] = b[b.length - 20]! ^ 0xff; return b; }, /somme de contrôle/],
    ['un PNG d’autres dimensions', (w: number, h: number) => makePng(w + 1, h), /dimensions/],
    ['un PNG d’un autre rapport', (w: number, h: number) => makePng(w * 2, h * 3), /dimensions/],
    ['un PNG plus large que la borne', () => makePng(DIAGRAM_PNG_LIMITS.maxSide + 1, 1), /dimensions hors des bornes/],
  ])('refusé : %s ; rien n’est écrit', async (_name, make, message) => {
    const id = await create(sampleMindmap(), 'Carte');
    const { width, height } = dims(sampleMindmap(), 'Carte');
    const r = await refusal(png(id, make(width, height), 'refuse.png'));
    expect(r.code).toBe('VALIDATION');
    expect(r.message).toMatch(message);
    expect(existsSync(join(env.root, 'refuse.png'))).toBe(false);
  });

  it('base64 non valide ou trop long : refusé à la frontière', async () => {
    const id = await create(sampleMindmap(), 'Carte');
    expect((await refusal(app.call('documents.exportDiagramPng', { documentId: id, png: 'pas du base64 !', targetPath: join(env.root, 'a.png') }))).code).toBe('VALIDATION');
    const tooLong = 'A'.repeat(Math.ceil(DIAGRAM_PNG_LIMITS.maxBytes / 3) * 4 + 4);
    expect((await refusal(app.call('documents.exportDiagramPng', { documentId: id, png: tooLong, targetPath: join(env.root, 'b.png') }))).code).toBe('VALIDATION');
    expect(existsSync(join(env.root, 'a.png'))).toBe(false);
  });

  it('un PNG valide mais plus lourd que la borne (données compressibles) : refusé', async () => {
    const id = await create(sampleMindmap(), 'Carte');
    const { width, height } = dims(sampleMindmap(), 'Carte');
    // Morceau de texte ajouté avant la fin : structure valide, taille au-delà de 16 Mio.
    const image = makePng(width, height);
    const end = image.subarray(image.length - 12);
    const head = image.subarray(0, image.length - 12);
    const data = Buffer.alloc(DIAGRAM_PNG_LIMITS.maxBytes, 0x61);
    const chunk = (type: string, body: Buffer) => {
      const len = Buffer.alloc(4);
      len.writeUInt32BE(body.length);
      const typed = Buffer.concat([Buffer.from(type, 'latin1'), body]);
      const crc = Buffer.alloc(4);
      crc.writeUInt32BE(crc32(typed) >>> 0);
      return Buffer.concat([len, typed, crc]);
    };
    const heavy = Buffer.concat([head, chunk('tEXt', data), end]);
    const r = await refusal(app.call('documents.exportDiagramPng', { documentId: id, png: heavy.toString('base64'), targetPath: join(env.root, 'lourd.png') }));
    expect(r.code).toBe('VALIDATION');
    expect(existsSync(join(env.root, 'lourd.png'))).toBe(false);
  });

  it('droits et document : lecture du document exigée ; un document qui n’est pas un schéma est refusé', async () => {
    const id = await create(sampleMindmap(), 'Carte');
    const { width, height } = dims(sampleMindmap(), 'Carte');
    const txt = join(env.root, 'note.txt');
    writeFileSync(txt, 'Une note.\n');
    const note = await app.call('documents.importFile', { projectId, typeKey: 'document', sourcePath: txt, title: 'Note' });
    expect((await refusal(png(note.item.id, makePng(width, height), 'note.png'))).message).toMatch(/n’est pas un schéma/);
    const owner = await app.call('access.enableTeam', { confirm: true });
    const tiers = await app.call('access.createAccount', { name: 'Tiers' });
    await app.call('access.selectAccount', { accountId: tiers.id });
    expect((await refusal(png(id, makePng(width, height), 'tiers.png'))).code).toBe('FORBIDDEN');
    expect(existsSync(join(env.root, 'tiers.png'))).toBe(false);
    expect((await refusal(app.call('documents.exportDiagram', { documentId: id, format: 'pdf', targetPath: join(env.root, 'tiers.pdf') }))).code).toBe('FORBIDDEN');
    await app.call('access.selectAccount', { accountId: owner.currentAccount!.id });
  });
});
