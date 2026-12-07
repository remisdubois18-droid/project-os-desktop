/**
 * D-288, tranche Doc-C (L2.3-j, L2.3-h) — copie à l'identique de **toute** version d'un document (XLSX, PPTX, DOCX, PDF, ODT…)
 * à l'emplacement choisi, sans programme tiers, par l'API réelle (base temporaire) : `documents.exportNative` au format
 * `original` (ajout au contrat). Octets relus et comparés à l'empreinte de la version ; destination d'abord (R-41 : jamais dans
 * l'espace, remplacement seulement confirmé, nom utilisable, extension de la version) ; présentation générée : repères invisibles retirés
 * (D-255/D-256, `pptx-outbound`), la version de l'espace reste à l'octet. Pannes : fichier de version altéré ou absent, rien
 * n'est écrit. Accès limité : un compte qui ne lit pas le document n'obtient ni la copie ni le fil de commentaires de sa fiche
 * (fil réutilisé sur la page du document, sans nouveau stockage).
 */
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { extname, join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import type { AccessPermission } from '../../src/core/contracts/api/access';
import type { Binding } from '../../src/core/contracts/api/documents';
import { NOTE_BINDINGS, NOTE_METHOD_KEY, noteMethod } from '../fixtures/documents/method';
import { CORPUS_DIR } from '../fixtures/formats/corpus';
import { readZipPart } from '../fixtures/formats/odf-builder';
import { makePdf } from '../fixtures/visionneuse/pdf-builder';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
let app: BackendApp;
let projectId: string;
let out: string;
const WS = { kind: 'workspace' } as const;
/** Début ou fin de repère invisible (caractères d'étiquette Unicode). */
const MARK = /[\u{E007B}\u{E007D}]/u;

const sha = (path: string) => createHash('sha256').update(readFileSync(path)).digest('hex');

beforeEach(async () => {
  env = testEnv();
  app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'WS' });
  await app.call('methods.importDefinition', { definition: noteMethod() });
  projectId = (await app.call('projects.create', { name: 'Refonte intranet', code: 'PRJ', methodKey: NOTE_METHOD_KEY, fields: { objectif: 'Moderniser l’intranet' } })).id;
  out = join(env.root, 'destinataire');
  mkdirSync(out, { recursive: true });
});
afterEach(() => env.cleanup());

async function importDoc(title: string, sourcePath: string) {
  const d = await app.call('documents.importFile', { projectId, typeKey: 'note', sourcePath, title });
  return { documentId: d.item.id, version: d.versions[0]! };
}

describe('copie à l’identique de toute version (L2.3-j)', () => {
  it('XLSX, PPTX, DOCX, PDF, ODT : octets identiques à la version, empreinte rendue, sans programme tiers', async () => {
    const pdf = join(env.root, 'rapport.pdf');
    writeFileSync(pdf, makePdf(2));
    const sources: Array<[string, string]> = [
      ['Budget', join(CORPUS_DIR, 'tableur', 'note.xlsx')],
      ['Comité', join(CORPUS_DIR, 'presentation', 'note.pptx')],
      ['Courrier', join(CORPUS_DIR, 'texte', 'note.docx')],
      ['Rapport', pdf],
      ['Note libre', join(CORPUS_DIR, 'texte', 'note.odt')],
    ];
    for (const [title, source] of sources) {
      const { documentId, version } = await importDoc(title, source);
      const ext = extname(version.fileName).toLowerCase();
      const target = join(out, `${title} v1${ext}`);
      const r = await app.call('documents.exportNative', { documentId, versionId: version.id, format: 'original', targetPath: target });
      expect(r, title).toMatchObject({ path: target, format: 'original', version: 1, sha256: version.sha256, replaced: false, engine: 'Project OS', identical: true });
      expect(sha(target), title).toBe(version.sha256);
      expect(readFileSync(target).equals(readFileSync(source)), title).toBe(true);
    }
  });

  it('dernière version par défaut ; DOCX (format historique `docx`) : même règle de copie', async () => {
    const { documentId } = await importDoc('Courrier', join(CORPUS_DIR, 'texte', 'note.docx'));
    const d2 = await app.call('documents.importVersion', { documentId, sourcePath: join(__dirname, '..', 'fixtures', 'documents', 'modele-word.docx') });
    const [v1, v2] = d2.versions;
    const r = await app.call('documents.exportNative', { documentId, format: 'original', targetPath: join(out, 'derniere.docx') });
    expect(r).toMatchObject({ version: 2, sha256: v2!.sha256, identical: true });
    // Version désignée : la version 1, pas la dernière.
    const first = await app.call('documents.exportNative', { documentId, versionId: v1!.id, format: 'original', targetPath: join(out, 'premiere.docx') });
    expect(first).toMatchObject({ version: 1, sha256: v1!.sha256 });
    expect(sha(join(out, 'premiere.docx'))).toBe(v1!.sha256);
    const docx = await app.call('documents.exportNative', { documentId, versionId: v1!.id, format: 'docx', targetPath: join(out, 'courrier.docx') });
    expect(docx).toMatchObject({ version: 1, sha256: v1!.sha256, identical: true });
    expect(sha(join(out, 'courrier.docx'))).toBe(v1!.sha256);
    // `docx` reste réservé aux versions Word (refus inchangé) ; `original` copie le classeur.
    const budget = await importDoc('Budget', join(CORPUS_DIR, 'tableur', 'note.xlsx'));
    await expect(app.call('documents.exportNative', { documentId: budget.documentId, format: 'docx', targetPath: join(out, 'x.docx') })).rejects.toMatchObject({ code: 'UNSUPPORTED' });
    expect(existsSync(join(out, 'x.docx'))).toBe(false);
  });

  it('présentation générée : la copie sort sans repères invisibles (D-255), la version de l’espace reste à l’octet', async () => {
    const t = await app.call('documents.importTemplate', { sourcePath: join(CORPUS_DIR, 'presentation', 'note.pptx'), name: 'note.pptx', methodKey: NOTE_METHOD_KEY, typeKey: 'note' });
    await app.call('documents.setBindings', { versionId: t.versions[0]!.id, bindings: NOTE_BINDINGS as unknown as Binding[] });
    await app.call('documents.publishTemplateVersion', { versionId: t.versions[0]!.id });
    const g = await app.call('documents.generate', { projectId, templateId: t.id, title: 'Présentation de lancement' });
    const documentId = g.document.item.id;
    const v = g.document.versions[0]!;
    expect(readZipPart(v.absolutePath, 'ppt/slides/slide1.xml')).toMatch(MARK);
    const target = join(out, 'lancement.pptx');
    const r = await app.call('documents.exportNative', { documentId, versionId: v.id, format: 'original', targetPath: target });
    expect(r).toMatchObject({ version: 1, identical: false, markersRemoved: true });
    expect(r.sha256).not.toBe(v.sha256);
    expect(readZipPart(target, 'ppt/slides/slide1.xml')).not.toMatch(MARK);
    expect(readZipPart(target, 'ppt/slides/slide1.xml')).toContain('Refonte intranet');
    expect(sha(v.absolutePath)).toBe(v.sha256);
  });

  it('destination (R-41) : extension de la version exigée, jamais dans l’espace, remplacement seulement confirmé', async () => {
    const { documentId, version } = await importDoc('Budget', join(CORPUS_DIR, 'tableur', 'note.xlsx'));
    await expect(app.call('documents.exportNative', { documentId, format: 'original', targetPath: join(out, 'budget.docx') })).rejects.toMatchObject({ code: 'VALIDATION', message: expect.stringContaining('.xlsx') });
    expect(existsSync(join(out, 'budget.docx'))).toBe(false);
    // Nom non utilisable (aide commune `checkFileName`) : nom réservé de Windows, « : » — acceptés par Linux, refusés ici.
    for (const name of ['CON.xlsx', 'a:b.xlsx']) {
      await expect(app.call('documents.exportNative', { documentId, format: 'original', targetPath: join(out, name) })).rejects.toMatchObject({ code: 'VALIDATION', message: expect.stringContaining('nom de fichier') });
      expect(existsSync(join(out, name))).toBe(false);
    }
    const inside = join(env.workspacesDir, 'ws', 'budget.xlsx');
    await expect(app.call('documents.exportNative', { documentId, format: 'original', targetPath: inside })).rejects.toThrow();
    expect(existsSync(inside)).toBe(false);
    const target = join(out, 'budget.xlsx');
    writeFileSync(target, 'ancien');
    await expect(app.call('documents.exportNative', { documentId, format: 'original', targetPath: target })).rejects.toMatchObject({ code: 'CONFLICT' });
    expect(readFileSync(target, 'utf8')).toBe('ancien');
    const r = await app.call('documents.exportNative', { documentId, format: 'original', targetPath: target, overwrite: true });
    expect(r).toMatchObject({ replaced: true, sha256: version.sha256 });
    expect(sha(target)).toBe(version.sha256);
  });
});

describe('pannes : rien n’est écrit', () => {
  it('fichier de version altéré sur le disque, puis absent', async () => {
    const { documentId, version } = await importDoc('Budget', join(CORPUS_DIR, 'tableur', 'note.xlsx'));
    const target = join(out, 'budget.xlsx');
    const original = readFileSync(version.absolutePath);
    rmSync(version.absolutePath, { force: true });
    writeFileSync(version.absolutePath, Buffer.concat([original, Buffer.from('altération')]));
    await expect(app.call('documents.exportNative', { documentId, versionId: version.id, format: 'original', targetPath: target })).rejects.toMatchObject({ code: 'WORKSPACE_INVALID' });
    expect(existsSync(target)).toBe(false);
    rmSync(version.absolutePath, { force: true });
    await expect(app.call('documents.exportNative', { documentId, versionId: version.id, format: 'original', targetPath: target })).rejects.toMatchObject({ code: 'NOT_FOUND' });
    expect(existsSync(target)).toBe(false);
  });
});

describe('accès limité', () => {
  it('un compte qui ne lit pas le document n’obtient ni la copie ni les commentaires ; un lecteur du document obtient les deux', async () => {
    const { documentId, version } = await importDoc('Budget', join(CORPUS_DIR, 'tableur', 'note.xlsx'));
    await app.call('comment.add', { itemId: documentId, text: 'À propos de la version 1 : montant du lot 2 à confirmer' });
    const action = await app.call('items.create', { projectId, typeKey: 'action', title: 'Recenser les besoins' });
    await app.call('access.enableTeam', { confirm: true });
    const adminId = (await app.call('access.status')).currentAccount!.id;
    // Max lit les actions du projet, pas les notes ; Lou lit les notes.
    const role = async (name: string, typeKey: string) => {
      const permissions: AccessPermission[] = [
        { grant: { kind: 'capability', method: 'projects.get' }, scope: WS },
        { grant: { kind: 'nature', nature: 'read' }, scope: { kind: 'type', typeKey } },
      ];
      return app.call('access.createRole', { name, permissions });
    };
    const max = await app.call('access.createAccount', { name: 'Max' });
    await app.call('access.assign', { accountId: max.id, roleId: (await role('Lecteur des actions', 'action')).id, scope: WS });
    const lou = await app.call('access.createAccount', { name: 'Lou' });
    await app.call('access.assign', { accountId: lou.id, roleId: (await role('Lecteur des notes', 'note')).id, scope: WS });

    await app.call('access.selectAccount', { accountId: max.id });
    const leak = join(out, 'fuite.xlsx');
    await expect(app.call('documents.exportNative', { documentId, versionId: version.id, format: 'original', targetPath: leak })).rejects.toMatchObject({ code: 'FORBIDDEN' });
    expect(existsSync(leak)).toBe(false);
    await expect(app.call('comment.list', { itemId: documentId })).rejects.toMatchObject({ code: 'FORBIDDEN' });
    // Contrôle positif : Max lit bien le fil d'un élément qu'il lit.
    expect((await app.call('comment.list', { itemId: action.id })).count).toBe(0);

    await app.call('access.selectAccount', { accountId: lou.id });
    const copy = join(out, 'lou.xlsx');
    expect(await app.call('documents.exportNative', { documentId, versionId: version.id, format: 'original', targetPath: copy })).toMatchObject({ sha256: version.sha256, identical: true });
    expect((await app.call('comment.list', { itemId: documentId })).comments.map((c) => c.text)).toEqual(['À propos de la version 1 : montant du lot 2 à confirmer']);

    await app.call('access.selectAccount', { accountId: adminId });
  });
});
