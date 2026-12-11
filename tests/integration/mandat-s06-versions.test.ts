/**
 * Tranche s06-versions (mandat D-288, vague 10, ligne S06) — intégration : examen du dossier (`imports.scanDocuments`), import par
 * l'enchaînement réel de l'écran (`importFolder` de `DocumentsImport.tsx`, à travers le vrai client branché sur l'application) et
 * annulation du lot (`imports.revert`). Données fictives (Claire).
 *
 * Affirmé :
 * - trois fichiers « PV recette v1 », « v2 », « final » sont proposés comme trois versions d'un seul document, dans l'ordre ; un conflit
 *   de date est dit ; importés, ils donnent **un** document de trois versions, lot tracé (créé, puis deux versions ajoutées) ;
 * - Claire peut corriger l'ordre (les versions suivent son ordre) ou séparer un fichier (document à part) ;
 * - un groupe dont le titre existe déjà n'est pas coché ; un groupe dont la première version échoue n'ajoute aucune version ;
 * - le lot entier s'annule (le document créé est retiré) ; refusé si le document a reçu une version depuis ;
 * - `imports.recordDocuments` refuse une ligne « version ajoutée » qui ne suit pas la création du même document dans le lot ;
 * - un `.doc` converti (LibreOffice réel) garde son original pour chaque version (règle de doc-f réemployée) ;
 * - accès limité (espace d'équipe simulé, D-291 Q25) : un compte partiel ne reçoit aucun groupe ni titre de document qu'il ne lit pas.
 */
import { spawnSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, utimesSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { converterStatus, resetConverterCache } from '../../src/backend/modules/documents/converter';
import type { DocumentScan, ImportBatchDetail } from '../../src/core/contracts/api/imports';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import { documentsSimpleMethod } from '../fixtures/example-methods';
import { writeWordLikeDocx } from '../fixtures/documents/docx-builder';
import { testEnv, type TestEnv } from '../helpers/backend';
import { exigerLibreOffice } from '../helpers/exigence-composants.mjs';

/* Code de l'écran chargé à l'exécution (comme `sec2b-ecran-import-dossier`) : signatures recopiées de `DocumentsImport.tsx`. */
const RUNTIME = { client: '../../src/renderer/api/client', screen: '../../src/renderer/features/imports/DocumentsImport' };
interface VersionChoice {
  id: string;
  title: string;
  files: string[];
}
interface FolderImportReport {
  refused: string | null;
  rows: { fileName: string; outcome: string; itemId?: string; message?: string }[];
  created: { fileName: string; itemId: string; ref: string; title: string }[];
  interrupted: string | null;
  batch: ImportBatchDetail | null;
  batchError: { code: string; message: string } | null;
}
let importFolder: (
  projectId: string,
  scan: DocumentScan,
  typeKey: string,
  selected: ReadonlySet<string>,
  onProgress?: (text: string) => void,
  isCurrent?: () => boolean,
  groups?: readonly VersionChoice[],
) => Promise<FolderImportReport>;
let defaultSelection: (scan: DocumentScan) => Set<string>;
let defaultGroups: (scan: DocumentScan) => VersionChoice[];
let separateFile: (groups: readonly VersionChoice[], fileName: string) => VersionChoice[];
let moveFile: (groups: readonly VersionChoice[], fileName: string, delta: -1 | 1) => VersionChoice[];

let current: BackendApp | null = null;
let before: ((method: string, params: unknown) => void) | null = null;
const bridge = {
  platform: process.platform,
  invoke: async (method: string, params: unknown) => {
    try {
      if (before) before(method, params);
      return { ok: true, data: await current!.call(method as never, params as never) };
    } catch (e) {
      const err = e as { code?: string; message?: string; details?: unknown };
      return { ok: false, error: { code: err.code ?? 'INTERNAL', message: err.message ?? String(e), details: err.details } };
    }
  },
  on: () => () => undefined,
} as unknown as ProjectOsBridge;
(globalThis as unknown as { window: { projectOs: ProjectOsBridge } }).window = { projectOs: bridge };

let env: TestEnv;
let app: BackendApp;
let projectId: string;
let n = 0;
/** Date de modification locale : le `d` mars 2026 à 9 h. */
const day = (d: number) => new Date(2026, 2, d, 9, 0);

/** Dossier fictif : chaque fichier reçoit un contenu et une date de modification. */
function folder(files: Record<string, { day: number; path?: string }>): string {
  const dir = join(env.root, `dossier-${++n}`);
  mkdirSync(dir, { recursive: true });
  for (const [name, f] of Object.entries(files)) {
    const path = join(dir, name);
    if (f.path) copyFileSync(f.path, path);
    else writeFileSync(path, `Contenu de ${name}`);
    utimesSync(path, day(f.day), day(f.day));
  }
  return dir;
}

async function versionsOf(documentId: string) {
  return (await app.call('documents.get', { documentId })).versions;
}

beforeAll(async () => {
  ({ importFolder, defaultSelection, defaultGroups, separateFile, moveFile } = (await import(RUNTIME.screen)) as {
    importFolder: typeof importFolder;
    defaultSelection: typeof defaultSelection;
    defaultGroups: typeof defaultGroups;
    separateFile: typeof separateFile;
    moveFile: typeof moveFile;
  });
});

beforeEach(async () => {
  env = testEnv();
  app = env.makeApp();
  current = app;
  before = null;
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Espace de Claire' });
  await app.call('methods.importDefinition', { definition: documentsSimpleMethod() });
  projectId = (await app.call('projects.create', { name: 'Recette du portail', methodKey: 'exemple.simple_documents' })).id;
});
afterEach(() => env.cleanup());

describe('S06 — trois versions d’un PV importées comme un seul document', () => {
  it('le plan propose un groupe ordonné v1, v2, final, avec le conflit de date ; l’import donne un document de trois versions', async () => {
    const dir = folder({ 'PV recette v1.docx': { day: 5 }, 'PV recette v2.docx': { day: 3 }, 'PV recette final.docx': { day: 9 }, 'Planning.docx': { day: 1 } });
    const scan = await app.call('imports.scanDocuments', { projectId, directory: dir });
    expect(scan.versionGroups).toEqual([
      {
        title: 'PV recette',
        files: ['PV recette v1.docx', 'PV recette v2.docx', 'PV recette final.docx'],
        notes: ['« PV recette v2.docx » (modifié le 03/03/2026 à 09:00) est plus ancien que « PV recette v1.docx » (modifié le 05/03/2026 à 09:00) : vérifiez l’ordre des versions.'],
        match: null,
      },
    ]);
    expect(scan.files.find((f) => f.fileName === 'PV recette v1.docx')!.modifiedAt).toBe(day(5).toISOString());

    const report = await importFolder(projectId, scan, scan.typeKey!, defaultSelection(scan), undefined, undefined, defaultGroups(scan));
    expect(report.refused).toBeNull();
    expect(report.batchError).toBeNull();
    const items = await app.call('items.list', { projectId });
    expect(items.map((i) => i.title).sort()).toEqual(['PV recette', 'Planning']);
    const pv = items.find((i) => i.title === 'PV recette')!;
    const versions = await versionsOf(pv.id);
    expect(versions.map((v) => v.version)).toEqual([1, 2, 3]);
    expect(versions.map((v) => v.note ?? '')).toEqual([
      '',
      'Importé du dossier « dossier-1 » : fichier « PV recette v2.docx ».',
      'Importé du dossier « dossier-1 » : fichier « PV recette final.docx ».',
    ]);
    const batch = report.batch!;
    expect(batch.counts).toMatchObject({ created: 2, updated: 2, skipped: 0, error: 0 });
    expect(batch.rows.map((r) => [r.outcome, r.ref ?? null, r.message])).toEqual([
      ['created', 'DOC-1', 'Fichier : Planning.docx'],
      ['created', pv.ref, 'Fichier : PV recette v1.docx'],
      ['updated', pv.ref, `Fichier : PV recette v2.docx, ajouté comme nouvelle version de ${pv.ref}`],
      ['updated', pv.ref, `Fichier : PV recette final.docx, ajouté comme nouvelle version de ${pv.ref}`],
    ]);
  });

  it('Claire corrige l’ordre : les versions suivent son ordre, le conflit de date disparaît', async () => {
    const dir = folder({ 'PV recette v1.docx': { day: 5 }, 'PV recette v2.docx': { day: 3 } });
    const scan = await app.call('imports.scanDocuments', { projectId, directory: dir });
    const groups = moveFile(defaultGroups(scan), 'PV recette v2.docx', -1);
    expect(groups).toEqual([{ id: 'PV recette v1.docx', title: 'PV recette', files: ['PV recette v2.docx', 'PV recette v1.docx'] }]);
    const report = await importFolder(projectId, scan, scan.typeKey!, defaultSelection(scan), undefined, undefined, groups);
    const doc = report.created[0]!;
    expect(doc.fileName).toBe('PV recette v2.docx');
    expect((await versionsOf(doc.itemId)).map((v) => v.fileName)).toHaveLength(2);
    expect(report.batch!.rows.map((r) => r.message)).toEqual(['Fichier : PV recette v2.docx', `Fichier : PV recette v1.docx, ajouté comme nouvelle version de ${doc.ref}`]);
  });

  it('Claire sépare un fichier : il devient un document à part, titré d’après son nom ; sans groupe, rien n’est fusionné', async () => {
    const dir = folder({ 'PV recette v1.docx': { day: 1 }, 'PV recette v2.docx': { day: 2 }, 'PV recette v3.docx': { day: 3 } });
    const scan = await app.call('imports.scanDocuments', { projectId, directory: dir });
    const groups = separateFile(defaultGroups(scan), 'PV recette v3.docx');
    expect(groups).toEqual([{ id: 'PV recette v1.docx', title: 'PV recette', files: ['PV recette v1.docx', 'PV recette v2.docx'] }]);
    expect(separateFile(groups, 'PV recette v1.docx')).toEqual([]);
    await importFolder(projectId, scan, scan.typeKey!, defaultSelection(scan), undefined, undefined, groups);
    const titles = (await app.call('items.list', { projectId })).map((i) => i.title).sort();
    expect(titles).toEqual(['PV recette', 'PV recette v3']);

    // Sans groupes transmis (appel d'avant S06) : un document par fichier, comme avant.
    const other = (await app.call('projects.create', { name: 'Autre projet', methodKey: 'exemple.simple_documents' })).id;
    const scan2 = await app.call('imports.scanDocuments', { projectId: other, directory: dir });
    await importFolder(other, scan2, scan2.typeKey!, defaultSelection(scan2));
    expect((await app.call('items.list', { projectId: other })).map((i) => i.title).sort()).toEqual(['PV recette v1', 'PV recette v2', 'PV recette v3']);
  });

  it('un document de même titre existe : le groupe est montré rapproché et n’est pas coché', async () => {
    await app.call('documents.importFile', { projectId, typeKey: 'document', sourcePath: writeWordLikeDocx(join(env.root, 'pv.docx')), title: 'PV recette' });
    const dir = folder({ 'PV recette v1.docx': { day: 1 }, 'PV recette v2.docx': { day: 2 }, 'Autre.docx': { day: 2 } });
    const scan = await app.call('imports.scanDocuments', { projectId, directory: dir });
    expect(scan.versionGroups![0]!.match).toMatchObject({ ref: 'DOC-1', title: 'PV recette' });
    expect([...defaultSelection(scan)]).toEqual(['Autre.docx']);
  });

  it('panne : la première version échoue, aucune version n’est ajoutée ailleurs ; le lot le dit', async () => {
    const dir = folder({ 'PV recette v1.docx': { day: 1 }, 'PV recette v2.docx': { day: 2 } });
    const scan = await app.call('imports.scanDocuments', { projectId, directory: dir });
    before = (method, params) => {
      if (method === 'documents.importFile' && (params as { sourcePath: string }).sourcePath.endsWith('v1.docx')) throw Object.assign(new Error('Disque plein (essai).'), { code: 'INTERNAL' });
    };
    const report = await importFolder(projectId, scan, scan.typeKey!, defaultSelection(scan), undefined, undefined, defaultGroups(scan));
    expect(report.created).toEqual([]);
    expect(report.batch!.rows.map((r) => [r.outcome, r.message])).toEqual([
      ['error', 'Disque plein (essai).'],
      ['skipped', 'Non importé : la version précédente de ce document n’a pas pu être importée.'],
    ]);
    expect(await app.call('items.list', { projectId })).toEqual([]);
  });

  it('panne : une version refusée en cours de groupe arrête le groupe, les versions déjà ajoutées restent', async () => {
    const dir = folder({ 'PV recette v1.docx': { day: 1 }, 'PV recette v2.docx': { day: 2 }, 'PV recette v3.docx': { day: 3 } });
    const scan = await app.call('imports.scanDocuments', { projectId, directory: dir });
    before = (method, params) => {
      if (method === 'documents.importVersion' && (params as { sourcePath: string }).sourcePath.endsWith('v2.docx')) throw Object.assign(new Error('Fichier verrouillé (essai).'), { code: 'CONFLICT' });
    };
    const report = await importFolder(projectId, scan, scan.typeKey!, defaultSelection(scan), undefined, undefined, defaultGroups(scan));
    expect(report.batch!.rows.map((r) => r.outcome)).toEqual(['created', 'error', 'skipped']);
    expect(report.batch!.rows[2]!.message).toBe('Non importé : la version précédente de ce document n’a pas pu être importée.');
    expect(await versionsOf(report.created[0]!.itemId)).toHaveLength(1);
  });
});

describe('S06 — annulation du lot', () => {
  async function imported() {
    const dir = folder({ 'PV recette v1.docx': { day: 1 }, 'PV recette v2.docx': { day: 2 }, 'PV recette final.docx': { day: 3 }, 'Note.docx': { day: 1 } });
    const scan = await app.call('imports.scanDocuments', { projectId, directory: dir });
    return importFolder(projectId, scan, scan.typeKey!, defaultSelection(scan), undefined, undefined, defaultGroups(scan));
  }

  it('le lot entier s’annule : les deux documents créés sont retirés, l’historique le dit', async () => {
    const report = await imported();
    expect(report.batch!.revertible).toEqual({ ok: true, reasons: [] });
    const reverted = await app.call('imports.revert', { id: report.batch!.id, reason: 'Mauvais dossier' });
    expect(reverted.revertedAt).not.toBeNull();
    expect(await app.call('items.list', { projectId })).toEqual([]);
    expect(reverted.revertReason).toBe('Mauvais dossier');
    expect((await app.call('imports.get', { id: report.batch!.id })).revertible.ok).toBe(false);
    // Le guide l'affirme : un document retiré se restaure depuis « Éléments supprimés », avec ses versions et sa copie de travail.
    const pv = report.created.find((c) => c.title === 'PV recette')!;
    const deleted = await app.call('items.get', { id: pv.itemId });
    expect(deleted.deletedAt).not.toBeNull();
    await app.call('items.restore', { id: pv.itemId, rev: deleted.rev });
    const restored = await app.call('documents.get', { documentId: pv.itemId });
    expect(restored.versions.map((v) => v.version)).toEqual([1, 2, 3]);
    expect(restored.workingPath).not.toBeNull();
    expect(readFileSync(restored.workingPath!)).toEqual(readFileSync(restored.versions[2]!.absolutePath));
  });

  it('panne : un document qui a reçu une version depuis l’import empêche l’annulation, rien n’est retiré', async () => {
    const report = await imported();
    const pv = report.created.find((c) => c.title === 'PV recette')!;
    await app.call('documents.importVersion', { documentId: pv.itemId, sourcePath: writeWordLikeDocx(join(env.root, 'pv4.docx')) });
    const batch = await app.call('imports.get', { id: report.batch!.id });
    expect(batch.revertible).toEqual({ ok: false, reasons: [`${pv.ref} a reçu une nouvelle version depuis l’import.`] });
    await expect(app.call('imports.revert', { id: batch.id, reason: 'essai' })).rejects.toMatchObject({ code: 'CONFLICT' });
    expect(await app.call('items.list', { projectId })).toHaveLength(2);
  });

  it('`imports.recordDocuments` refuse une version ajoutée sans création du même document plus haut dans le lot', async () => {
    const dir = folder({ 'A v1.docx': { day: 1 }, 'A v2.docx': { day: 2 } });
    const scan = await app.call('imports.scanDocuments', { projectId, directory: dir });
    const doc = await app.call('documents.importFile', {
      projectId,
      typeKey: scan.typeKey!,
      sourcePath: join(dir, 'A v1.docx'),
      title: 'A',
      origin: { kind: 'import', importId: scan.batchId, sourceLabel: 'A v1.docx' },
    });
    await expect(
      app.call('imports.recordDocuments', { projectId, batchId: scan.batchId, directory: dir, typeKey: scan.typeKey!, results: [{ fileName: 'A v2.docx', outcome: 'updated', itemId: doc.item.id }] }),
    ).rejects.toMatchObject({ code: 'VALIDATION', message: `Ligne 1 : ${doc.item.ref} n’a pas été créé plus haut dans ce lot : une version ne s’ajoute qu’au document créé par le même lot.` });
    expect(await app.call('imports.list', { projectId })).toEqual([]);
  });
});

describe('S06 — relecture indépendante : lots non prouvés, équipe, titre apparu, droit de version', () => {
  it('un lot dont un document « créé » n’a pas la provenance du lot ne s’annule pas ; une création en double est refusée', async () => {
    const dir = folder({ 'A v1.docx': { day: 1 } });
    const doc = await app.call('documents.importFile', { projectId, typeKey: 'document', sourcePath: join(dir, 'A v1.docx'), title: 'Document de Claire' });
    const lot = await app.call('imports.recordDocuments', { projectId, directory: dir, typeKey: 'document', results: [{ fileName: 'A v1.docx', outcome: 'created', itemId: doc.item.id }] });
    expect(lot.revertible).toEqual({ ok: false, reasons: ['Ce lot ne prouve pas avoir créé ses documents (lot ancien ou sans provenance d’import) : supprimez-les depuis l’onglet Documents si nécessaire.'] });
    await expect(app.call('imports.revert', { id: lot.id, reason: 'essai' })).rejects.toMatchObject({ code: 'CONFLICT' });
    expect(await app.call('items.list', { projectId })).toHaveLength(1);
    const scan = await app.call('imports.scanDocuments', { projectId, directory: dir });
    const mine = await app.call('documents.importFile', { projectId, typeKey: 'document', sourcePath: join(dir, 'A v1.docx'), title: 'A', origin: { kind: 'import', importId: scan.batchId, sourceLabel: 'A v1.docx' } });
    await expect(
      app.call('imports.recordDocuments', {
        projectId,
        batchId: scan.batchId,
        directory: dir,
        typeKey: 'document',
        results: [
          { fileName: 'A v1.docx', outcome: 'created', itemId: mine.item.id },
          { fileName: 'A v1.docx', outcome: 'created', itemId: mine.item.id },
        ],
      }),
    ).rejects.toMatchObject({ code: 'VALIDATION', message: `Ligne 2 : ${mine.item.ref} est déjà créé plus haut dans ce lot.` });
  });

  it('en équipe avec un point, l’annulation d’un lot de documents est refusée (elle ne serait pas partagée)', async () => {
    const dir = folder({ 'PV recette v1.docx': { day: 1 }, 'PV recette v2.docx': { day: 2 } });
    const scan = await app.call('imports.scanDocuments', { projectId, directory: dir });
    const report = await importFolder(projectId, scan, scan.typeKey!, defaultSelection(scan), undefined, undefined, defaultGroups(scan));
    await app.call('access.enableTeam', { confirm: true });
    app.requireSession().db.run(`INSERT INTO sync_point (id, url, profile, updated_at, updated_by) VALUES ('point', 'http://192.0.2.2:9', 'serveur-local', '2026-09-28T00:00:00Z', 'x')`);
    const batch = await app.call('imports.get', { id: report.batch!.id });
    expect(batch.revertible).toEqual({ ok: false, reasons: ['En équipe, l’annulation d’un import de documents n’est pas partagée avec les autres postes : supprimez les documents depuis l’onglet Documents.'] });
    await expect(app.call('imports.revert', { id: batch.id, reason: 'essai' })).rejects.toMatchObject({ code: 'CONFLICT' });
    expect(await app.call('items.list', { projectId })).toHaveLength(1);
  });

  it('un document du titre du groupe apparu depuis la lecture : le groupe n’est pas importé, aucun doublon', async () => {
    const dir = folder({ 'PV recette v1.docx': { day: 1 }, 'PV recette v2.docx': { day: 2 }, 'Note.docx': { day: 1 } });
    const scan = await app.call('imports.scanDocuments', { projectId, directory: dir });
    await app.call('documents.importFile', { projectId, typeKey: 'document', sourcePath: writeWordLikeDocx(join(env.root, 'pv.docx')), title: 'PV recette' });
    const report = await importFolder(projectId, scan, scan.typeKey!, defaultSelection(scan), undefined, undefined, defaultGroups(scan));
    expect(report.batch!.rows.map((r) => [r.outcome, r.message])).toEqual([
      ['created', 'Fichier : Note.docx'],
      ['skipped', 'Non importé : le dossier ou le projet a changé depuis la lecture ; relisez le dossier.'],
      ['skipped', 'Non importé : le dossier ou le projet a changé depuis la lecture ; relisez le dossier.'],
    ]);
    expect((await app.call('items.list', { projectId })).map((i) => i.title).sort()).toEqual(['Note', 'PV recette']);
  });

  it('premier fichier du groupe décoché : le suivant crée le document (version 1), le reste suit', async () => {
    const dir = folder({ 'PV recette v1.docx': { day: 1 }, 'PV recette v2.docx': { day: 2 }, 'PV recette v3.docx': { day: 3 } });
    const scan = await app.call('imports.scanDocuments', { projectId, directory: dir });
    const report = await importFolder(projectId, scan, scan.typeKey!, new Set(['PV recette v2.docx', 'PV recette v3.docx']), undefined, undefined, defaultGroups(scan));
    expect(report.batch!.rows.map((r) => r.outcome)).toEqual(['skipped', 'created', 'updated']);
    expect(report.created[0]).toMatchObject({ fileName: 'PV recette v2.docx', title: 'PV recette' });
  });

  it('équipe : sans le droit « Importer une version de document », un groupe coché est refusé avant toute écriture', async () => {
    const WS = { kind: 'workspace' } as const;
    const ownerId = (await app.call('access.enableTeam', { confirm: true })).currentAccount!.id;
    const acc = await app.call('access.createAccount', { name: 'Marie Martin' });
    const role = await app.call('access.createRole', {
      name: 'Rôle de Marie',
      permissions: [
        { grant: { kind: 'nature', nature: 'read' }, scope: WS },
        ...['imports.scanDocuments', 'imports.recordDocuments', 'documents.importFile'].map((method) => ({ grant: { kind: 'capability' as const, method }, scope: WS })),
      ],
    });
    await app.call('access.assign', { accountId: acc.id, roleId: role.id, scope: WS });
    const dir = folder({ 'PV recette v1.docx': { day: 1 }, 'PV recette v2.docx': { day: 2 } });
    await app.call('access.selectAccount', { accountId: acc.id });
    const { resetExpectedAccount } = (await import(RUNTIME.client)) as { resetExpectedAccount: () => void };
    resetExpectedAccount();
    const scan = await app.call('imports.scanDocuments', { projectId, directory: dir });
    const report = await importFolder(projectId, scan, scan.typeKey!, defaultSelection(scan), undefined, undefined, defaultGroups(scan));
    expect(report.refused).toBe(
      'Import refusé : votre compte n’a pas la permission « Importer une version de document » sur ce projet, les versions proposées ne pourraient pas être ajoutées. Séparez-les ou décochez-les. Aucun document n’a été créé.',
    );
    // Groupe séparé : chaque fichier devient un document, sans version ajoutée.
    const separated = await importFolder(projectId, scan, scan.typeKey!, defaultSelection(scan), undefined, undefined, separateFile(defaultGroups(scan), 'PV recette v2.docx'));
    expect(separated.batch!.rows.map((r) => r.outcome)).toEqual(['created', 'created']);
    await app.call('access.selectAccount', { accountId: ownerId });
    resetExpectedAccount();
  });
});

describe('S06 — accès limité (espace d’équipe simulé, D-291 Q25)', () => {
  it('un compte partiel ne reçoit aucun groupe ni le titre d’un document qu’il ne lit pas', async () => {
    const WS = { kind: 'workspace' } as const;
    const ownerId = (await app.call('access.enableTeam', { confirm: true })).currentAccount!.id;
    await app.call('documents.importFile', { projectId, typeKey: 'document', sourcePath: writeWordLikeDocx(join(env.root, 'pv.docx')), title: 'PV secret' });
    const acc = await app.call('access.createAccount', { name: 'Lou' });
    const role = await app.call('access.createRole', {
      name: 'Rôle de Lou',
      permissions: [
        { grant: { kind: 'group', group: 'projects', nature: 'read' }, scope: WS },
        { grant: { kind: 'group', group: 'imports', nature: 'read' }, scope: WS },
        { grant: { kind: 'group', group: 'imports', nature: 'write' }, scope: WS },
        { grant: { kind: 'group', group: 'documents', nature: 'read' }, scope: WS },
      ],
    });
    await app.call('access.assign', { accountId: acc.id, roleId: role.id, scope: WS });
    const dir = folder({ 'PV secret v1.docx': { day: 1 }, 'PV secret v2.docx': { day: 2 } });
    const owner = await app.call('imports.scanDocuments', { projectId, directory: dir });
    expect(owner.versionGroups![0]!.match).toMatchObject({ title: 'PV secret' });
    await app.call('access.selectAccount', { accountId: acc.id });
    const scan = await app.call('imports.scanDocuments', { projectId, directory: dir });
    expect(scan.files.every((f) => f.problem !== null)).toBe(true);
    expect(scan.versionGroups).toEqual([]);
    expect(JSON.stringify(scan)).not.toContain('DOC-1');
    await app.call('access.selectAccount', { accountId: ownerId });
  });
});

// LibreOffice réel (D-305), garde commune (D-228) : exigé quand PROJECT_OS_REQUIRE_LIBREOFFICE=1, sinon ces cas sont sautés.
const status = await converterStatus(true);
resetConverterCache();
const available = exigerLibreOffice(status?.state === 'available', status?.detail ?? 'LibreOffice non trouvé');

describe.skipIf(!available)('S06 — versions d’un ancien format (.doc converti, LibreOffice réel)', () => {
  it('trois .doc deviennent trois versions ; chacune garde son fichier d’origine', async () => {
    const work = mkdtempSync(join(env.root, 'lo-'));
    const docs: Record<string, { day: number; path: string }> = {};
    ['v1', 'v2', 'final'].forEach((mark, i) => {
      const docx = writeWordLikeDocx(join(work, `src-${mark}.docx`), { title: `PV recette ${mark}` });
      spawnSync(status!.path!, ['--headless', `-env:UserInstallation=file://${join(work, 'profil')}`, '--convert-to', 'doc', '--outdir', work, docx], { encoding: 'utf8', timeout: 120_000 });
      const doc = join(work, `src-${mark}.doc`);
      if (!existsSync(doc)) throw new Error(`LibreOffice n'a pas produit ${doc}`);
      docs[`PV recette ${mark}.doc`] = { day: i + 1, path: doc };
    });
    const dir = folder(docs);
    const scan = await app.call('imports.scanDocuments', { projectId, directory: dir });
    expect(scan.versionGroups!.map((g) => g.files)).toEqual([['PV recette v1.doc', 'PV recette v2.doc', 'PV recette final.doc']]);
    const report = await importFolder(projectId, scan, scan.typeKey!, defaultSelection(scan), undefined, undefined, defaultGroups(scan));
    expect(report.batch!.rows.map((r) => r.outcome)).toEqual(['created', 'updated', 'updated']);
    const versions = await versionsOf(report.created[0]!.itemId);
    expect(versions.map((v) => v.original?.fileName)).toEqual(['PV recette v1.doc', 'PV recette v2.doc', 'PV recette final.doc']);
    expect(versions.every((v) => v.fileName.endsWith('.docx'))).toBe(true);
  }, 300_000);
});
