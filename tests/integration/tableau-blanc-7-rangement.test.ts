/**
 * TABLEAU-BLANC TB-7 — un tableau blanc qui porte des images, de bout en bout dans le service : version rangée (format 3,
 * octets des images dans le fichier `.posschema` de la version, aucune table ni fichier à part), relue sur un second poste,
 * exportée en SVG et en PDF (politique `img-src data:` pour ce document seulement) ; un lecteur seul ne crée ni n'enregistre ;
 * export anonymisé : la description d'une image est un texte, remplacé comme les autres, et aucun morceau des octets d'une
 * image n'est dans l'export (TB-D7 : aucun passage sur `anonymize.ts`).
 */
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { mkdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { decryptPayload } from '../../src/backend/modules/backup/crypto';
import { openPointWorkspace, PointAuthority } from '../../src/backend/sync-server/authority';
import { createSyncServer } from '../../src/backend/sync-server/server';
import { checkWhiteboard, diagramOutline, diagramSvg, parseDiagramBytes, type WhiteboardModel } from '../../src/core/diagrams';
import { PRINT_CSP, PRINT_CSP_IMAGES } from '../../src/core/documents/print-html';
import { exif, EXIF_AUTHOR, jpeg, jpegImage, pngImage, base64 } from '../fixtures/tableau-blanc/images';
import { sampleWhiteboard } from '../fixtures/tableau-blanc/models';
import { testEnv, type TestEnv } from '../helpers/backend';
import { fakePrinter, type FakePrinter } from '../helpers/print';

/** Ce que le journal reçoit pendant l'essai du lecteur : rien qui touche un document (relevé à l'exécution). */
const ADDED_EVENTS: string[] = ['access_account.access.account_selected', 'access_denial.access.denied', 'access_denial.access.denied'];
const BOOT = 'jeton-d-amorcage-du-point-0123456789-abcdef';
const PW = 'mot-de-passe-de-test';

/** Tableau blanc d'exemple, plus un PNG décrit et un JPEG sans description. */
const boardWithImages = (): WhiteboardModel =>
  checkWhiteboard({ ...sampleWhiteboard(), schemaVersion: 3, images: [pngImage('i1', 64, 48, { x: 700, y: 0, w: 320, h: 240, label: 'Capture de Bernard' }), jpegImage('i2', 40, 30, { x: 700, y: 300 })] });

let env: TestEnv;
let server: Server | null = null;
let authority: PointAuthority | null = null;
afterEach(async () => {
  if (server) {
    server.closeAllConnections?.();
    await new Promise<void>((r) => server!.close(() => r()));
  }
  server = null;
  authority?.close();
  authority = null;
  env?.cleanup();
});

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

async function team(printer: FakePrinter): Promise<{ a: BackendApp; b: BackendApp }> {
  env = testEnv();
  const app = (name: string) => env.makeApp({ printer, settingsDir: join(env.root, `reglages-${name}`), defaultWorkspacesDir: join(env.root, 'espaces'), defaultUserName: name });
  const a = app('Camille');
  await a.call('workspace.create', { directory: join(env.root, 'espaces', 'A'), name: 'Équipe' });
  const camille = (await a.call('access.enableTeam', { confirm: true, accountName: 'Camille' })).currentAccount!;
  const lou = await a.call('access.createAccount', { name: 'Lou' });
  const rw = await a.call('access.createRole', {
    name: 'Lecture et écriture',
    permissions: [
      { grant: { kind: 'nature', nature: 'read' }, scope: { kind: 'workspace' } },
      { grant: { kind: 'nature', nature: 'write' }, scope: { kind: 'workspace' } },
    ],
  });
  await a.call('access.assign', { accountId: lou.id, roleId: rw.id, scope: { kind: 'workspace' } });
  const archive = join(env.root, 'etat-initial.zip');
  await a.call('backup.create', { destination: archive });
  const point = app('Point');
  const pointDir = join(env.root, 'point');
  await openPointWorkspace(point, pointDir, archive);
  authority = new PointAuthority(point, pointDir);
  server = createSyncServer({ token: BOOT, host: '127.0.0.1', authority });
  await new Promise<void>((r) => server!.listen(0, '127.0.0.1', () => r()));
  const url = `http://127.0.0.1:${(server!.address() as AddressInfo).port}`;
  await a.call('sync.configure', { url, profile: 'poste' });
  await a.call('sync.setToken', { token: (await a.call('sync.issueAccountToken', { accountId: camille.id, bootstrapToken: BOOT })).token });
  await a.call('sync.register');
  const b = app('B');
  await b.call('sync.join', { url, profile: 'poste', token: (await a.call('sync.issueAccountToken', { accountId: lou.id, bootstrapToken: BOOT })).token, directory: join(env.root, 'espaces', 'B') });
  await b.call('access.selectAccount', { accountId: lou.id });
  return { a, b };
}

describe('TB-7 — version avec images : rangée, relue sur un second poste, exportée', () => {
  it('création sur A (format 3, octets dans le fichier de la version), lecture sur B, nouvelle version sur B relue sur A ; SVG et PDF', async () => {
    const printer = fakePrinter();
    const { a, b } = await team(printer);
    const p = await a.call('projects.create', { name: 'Projet partagé', methodKey: 'builtin.simple' });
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

    expect(await a.call('sync.syncNow')).toMatchObject({ ok: true, refused: 0 });
    expect(await b.call('sync.syncNow')).toMatchObject({ ok: true, refused: 0 });
    const onB = await b.call('documents.readDiagram', { documentId: d.item.id });
    expect(onB).toMatchObject({ version: 1, latestVersion: 1, title: 'Tableau à images' });
    expect(onB.content).toEqual(model);

    // B retire une image et décrit l'autre : nouvelle version, relue sur A.
    const next = checkWhiteboard({ ...model, images: [{ ...model.images![1]!, label: 'Photo du tableau de l’atelier' }] });
    await b.call('documents.saveDiagramVersion', { documentId: d.item.id, baseVersion: 1, content: next });
    expect(await b.call('sync.syncNow')).toMatchObject({ ok: true, refused: 0 });
    expect(await a.call('sync.syncNow')).toMatchObject({ ok: true, refused: 0 });
    const again = await a.call('documents.readDiagram', { documentId: d.item.id });
    expect(again).toMatchObject({ version: 2, latestVersion: 2 });
    expect(again.content).toEqual(next);
    // Sans image, B revient à la version 2 du format : même document, relu sur A.
    const plain = checkWhiteboard(sampleWhiteboard());
    await b.call('documents.saveDiagramVersion', { documentId: d.item.id, baseVersion: 2, content: plain });
    expect(await b.call('sync.syncNow')).toMatchObject({ ok: true, refused: 0 });
    expect(await a.call('sync.syncNow')).toMatchObject({ ok: true, refused: 0 });
    expect((await a.call('documents.readDiagram', { documentId: d.item.id })).content).toEqual(plain);

    // Exports de la version 1 (deux images) sur B.
    const first = d.versions[0]!.id;
    const svgTarget = join(env.root, 'tableau.svg');
    const svg = await b.call('documents.exportDiagram', { documentId: d.item.id, versionId: first, format: 'svg', targetPath: svgTarget });
    expect(svg).toMatchObject({ format: 'svg', version: 1 });
    const written = readFileSync(svgTarget, 'utf8');
    expect(written).toBe(diagramSvg(model, { title: 'Tableau à images' }).svg);
    expect((written.match(/<image /g) ?? []).length).toBe(2);
    expect(written).toContain(`href="data:image/png;base64,${model.images![0]!.data}"`);
    expect(written).toContain(`href="data:image/jpeg;base64,${model.images![1]!.data}"`);

    const pdfTarget = join(env.root, 'tableau.pdf');
    printer.calls.length = 0;
    expect(await b.call('documents.exportDiagram', { documentId: d.item.id, versionId: first, format: 'pdf', targetPath: pdfTarget })).toMatchObject({ format: 'pdf', version: 1 });
    expect(printer.calls).toHaveLength(1);
    const html = printer.calls[0]!.html;
    expect(html).toContain(`content="${PRINT_CSP_IMAGES}"`);
    expect(html).not.toContain(`content="${PRINT_CSP}"`);
    expect((html.match(/<image /g) ?? []).length).toBe(2);
    expect(html).not.toMatch(/<img[\s>]|<script|<link|<iframe/i);
    expect(html.indexOf('Image : Capture de Bernard')).toBeGreaterThan(html.indexOf('</svg>'));
    // La dernière version (sans image) s'imprime avec la politique d'avant.
    printer.calls.length = 0;
    await b.call('documents.exportDiagram', { documentId: d.item.id, format: 'pdf', targetPath: join(env.root, 'sans-image.pdf') });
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

describe('TB-7 — un lecteur seul', () => {
  it('lit le tableau blanc à images ; `documents.createDiagram` et `documents.saveDiagramVersion` avec une image : refus du service, aucune écriture', async () => {
    env = testEnv();
    const app = env.makeApp({ printer: fakePrinter() });
    await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'WS' });
    const projectId = (await app.call('projects.create', { name: 'Projet', methodKey: 'builtin.simple' })).id;
    const model = boardWithImages();
    const d = await app.call('documents.createDiagram', { projectId, typeKey: 'document', title: 'Tableau', content: model });
    await app.call('access.enableTeam', { confirm: true });
    const lecture = await app.call('access.createRole', { name: 'Lecture', permissions: [{ grant: { kind: 'nature', nature: 'read' }, scope: { kind: 'project', projectId } }] });
    const lecteur = await app.call('access.createAccount', { name: 'Lecteur' });
    await app.call('access.assign', { accountId: lecteur.id, roleId: lecture.id, scope: { kind: 'project', projectId } });
    const before = counts(app);
    await app.call('access.selectAccount', { accountId: lecteur.id });
    expect((await app.call('documents.readDiagram', { documentId: d.item.id })).content).toEqual(model);
    const created = await refusal(app.call('documents.createDiagram', { projectId, typeKey: 'document', title: 'Par le lecteur', content: model }));
    expect(created.code).toBe('FORBIDDEN');
    const one = checkWhiteboard({ ...sampleWhiteboard(), schemaVersion: 3, images: [pngImage('i9')] });
    const saved = await refusal(app.call('documents.saveDiagramVersion', { documentId: d.item.id, baseVersion: 1, content: one }));
    expect(saved.code).toBe('FORBIDDEN');
    const after = counts(app);
    // Aucun élément, aucun document, aucune version ; le journal ne reçoit que le changement de compte et les deux refus.
    expect({ ...after, events: 0 }).toEqual({ ...before, events: 0 });
    const added = app.requireSession().db.all<{ entity_kind: string; action: string }>('SELECT entity_kind, action FROM events ORDER BY seq DESC LIMIT ?', after.events - before.events);
    expect(added.filter((e) => e.entity_kind === 'document' || e.entity_kind === 'item' || /creat|version|import/i.test(e.action))).toEqual([]);
    expect(added.map((e) => `${e.entity_kind}.${e.action}`).sort()).toEqual(ADDED_EVENTS);
    expect((await app.call('documents.readDiagram', { documentId: d.item.id })).latestVersion).toBe(1);
  });
});

describe('TB-7, TB-D7 — export anonymisé d’un espace qui contient un tableau blanc à images', () => {
  it('la description « Capture de Bernard » est remplacée ; aucun morceau du base64 d’une image n’est dans l’export', async () => {
    env = testEnv();
    const app = env.makeApp({ printer: fakePrinter() });
    await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Espace' });
    const project = await app.call('projects.create', { name: 'Alpha', methodKey: 'builtin.simple' });
    const status = await app.call('access.enableTeam', { confirm: true });
    const bernard = await app.call('access.createAccount', { name: 'Bernard' });
    const admin = (await app.call('access.roles')).find((r) => r.fromPreset === 'administrateur')!;
    await app.call('access.assign', { accountId: bernard.id, roleId: admin.id, scope: { kind: 'workspace' } });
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
      const result = await app.call('backup.exportData', { destination: target, password: PW, ...(privacy ? { privacy } : {}) });
      const raw = (await decryptPayload(target, { password: PW })).plain.toString('utf8');
      // Aucun octet d'image dans l'export, anonymisé ou non : seul l'inventaire des fichiers y est (chemin, taille, empreinte).
      for (const morsel of morsels) expect(raw, name).not.toContain(morsel);
      expect(raw).not.toMatch(/data:image\//);
      if (privacy) {
        expect(result.anonymized).toBe(true);
        expect(raw).not.toContain('Bernard');
        expect(raw).not.toContain(bernard.id);
        expect(raw).toMatch(/Image : Capture de Personne \d+/);
        expect(raw).toContain(status.currentAccount!.name);
      } else {
        expect(raw).toContain('Image : Capture de Bernard');
      }
    }
  });
});
