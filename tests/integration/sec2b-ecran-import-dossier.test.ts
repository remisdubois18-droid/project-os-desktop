/**
 * Tranche SEC-2b (chantier `sec-fuites-modules`, UC-06 ; REV-DO-3 c « un dossier = ligne Import », e « boutons
 * absents » ; REV-DR-11) — partie écran et examen du dossier. L'enchaînement réel de l'écran
 * (`src/renderer/features/imports/DocumentsImport.tsx` : `folderImportAllowed`, `importFolder`) est exécuté contre une
 * application backend réelle, à travers le vrai client de l'interface (`src/renderer/api/client.ts`) branché sur un pont
 * de test qui transmet chaque appel à `app.call` (comme le preload). Rien n'est simulé côté noyau.
 *
 * Affirmé :
 * - Bruno (Contributeur : ligne Documents en écriture, sans ligne Import) : l'import de dossier n'est pas proposé ;
 *   `imports.scanDocuments` met un motif sur chaque fichier ; même si l'écran tentait l'import, rien n'est créé, aucun
 *   lot, aucun refus inscrit au Journal (aucun appel d'écriture) ;
 * - Ivan (ligne Import sans ligne Documents) : pas proposé ; refus clair, rien créé, aucun lot ;
 * - refus en cours d'import (droit retiré entre deux fichiers) : import arrêté, compte rendu des documents créés ;
 * - droit d'enregistrer le lot retiré pendant l'import : le lot n'est pas appelé (aucun refus inscrit), le compte rendu
 *   nomme exactement les documents créés ;
 * - plus de doublon : après un import réussi, une nouvelle lecture du dossier ne coche plus les fichiers importés ;
 * - administrateur et mode individuel inchangés.
 * Hors de cette tranche (D-SEC-1, SD) : l'appel direct à `documents.importFile` avec une provenance d'import.
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import type { AccessPermission } from '../../src/core/contracts/api/access';
import type { DocumentScan, ImportBatchDetail } from '../../src/core/contracts/api/imports';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import { documentsSimpleMethod } from '../fixtures/example-methods';
import { testEnv, type TestEnv } from '../helpers/backend';

/* Code de l'écran chargé à l'exécution (comme `sec2d-extensions-code-plateformes`) : la configuration `tsconfig.node.json`
 * n'a pas les types du DOM ; ces signatures recopient celles de `DocumentsImport.tsx`. */
const RUNTIME = { client: '../../src/renderer/api/client', screen: '../../src/renderer/features/imports/DocumentsImport' };
interface FolderImportReport {
  refused: string | null;
  rows: { fileName: string; outcome: 'created' | 'skipped' | 'error'; itemId?: string; message?: string }[];
  created: { fileName: string; itemId: string; ref: string; title: string }[];
  interrupted: string | null;
  batch: ImportBatchDetail | null;
  batchError: { code: string; message: string } | null;
}
let folderImportAllowed: (projectId: string) => Promise<boolean>;
let importFolder: (projectId: string, scan: DocumentScan, typeKey: string, selected: ReadonlySet<string>) => Promise<FolderImportReport>;
/** Sélection par défaut de l'écran lui-même (`defaultSelection`), pas une copie. */
let defaultSelection: (scan: DocumentScan) => Set<string>;
let resetExpectedAccount: () => void;

const WS = { kind: 'workspace' } as const;
const group = (g: string, nature: 'read' | 'write'): AccessPermission => ({ grant: { kind: 'group', group: g, nature }, scope: WS });
const NO_BATCH = 'Ce compte n’a pas la permission « Enregistrer des documents importés » sur ce projet';

/** Pont de test : chaque appel du client de l'interface part vers l'application ; `before` peut agir avant un appel. */
let current: BackendApp | null = null;
let before: ((method: string, params: unknown) => Promise<void>) | null = null;
const calls: string[] = [];
const bridge = {
  platform: process.platform,
  invoke: async (method: string, params: unknown) => {
    calls.push(method);
    if (before) await before(method, params);
    try {
      return { ok: true, data: await current!.call(method as never, params as never) };
    } catch (e) {
      const err = e as { code?: string; message?: string; details?: unknown };
      return { ok: false, error: { code: err.code ?? 'INTERNAL', message: err.message ?? String(e), details: err.details } };
    }
  },
  on: () => () => undefined,
} as unknown as ProjectOsBridge;
(globalThis as unknown as { window: { projectOs: ProjectOsBridge } }).window = { projectOs: bridge };

describe('SEC-2b — écran d’import d’un dossier : rien de créé hors lot', () => {
  let env: TestEnv;
  let app: BackendApp;
  let ownerId: string;
  let brunoId: string;
  let ivanId: string;
  let ritaId: string;
  let ritaRoleId: string;
  let n = 0;

  const as = async (accountId: string) => {
    await app.call('access.selectAccount', { accountId });
    resetExpectedAccount();
  };
  const newProject = async () => {
    await as(ownerId);
    return (await app.call('projects.create', { name: `Projet ${++n}`, methodKey: 'exemple.simple_documents' })).id;
  };
  const folder = (names: string[]) => {
    const dir = join(env.root, `dossier-${++n}`);
    mkdirSync(dir);
    for (const name of names) writeFileSync(join(dir, name), `contenu ${name}`);
    return dir;
  };
  const denials = () => app.requireSession().db.get<{ n: number }>(`SELECT COUNT(*) AS n FROM events WHERE action = 'access.denied'`)!.n;
  /** Vu par l'administrateur : documents du projet, lots, documents à provenance d'import sans lot qui les trace. */
  async function state(projectId: string, back: string) {
    await as(ownerId);
    try {
      const items = await app.call('items.list', { projectId });
      const untraced: string[] = [];
      for (const i of items) {
        if (i.origin.kind !== 'import') continue;
        let traced = false;
        try {
          const batch = await app.call('imports.get', { id: i.origin.importId });
          traced = batch.rows.some((r) => r.outcome === 'created' && r.itemId === i.id);
        } catch {
          traced = false;
        }
        if (!traced) untraced.push(i.ref);
      }
      return { refs: items.map((i) => i.ref), untraced, batches: (await app.call('imports.list', { projectId })).length };
    } finally {
      await as(back);
    }
  }
  /** Ce que l'écran fait : examen du dossier, sélection par défaut (ou forcée), puis `importFolder`. */
  async function screen(projectId: string, dir: string, force = false) {
    const scan = await app.call('imports.scanDocuments', { projectId, directory: dir });
    const selected = force ? new Set(scan.files.map((f) => f.fileName)) : defaultSelection(scan);
    return { scan, selected, report: await importFolder(projectId, scan, scan.typeKey!, selected) };
  }

  beforeAll(async () => {
    ({ resetExpectedAccount } = (await import(RUNTIME.client)) as { resetExpectedAccount: typeof resetExpectedAccount });
    ({ folderImportAllowed, importFolder, defaultSelection } = (await import(RUNTIME.screen)) as {
      folderImportAllowed: typeof folderImportAllowed;
      importFolder: typeof importFolder;
      defaultSelection: typeof defaultSelection;
    });
    env = testEnv();
    app = env.makeApp();
    current = app;
    await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Équipe' });
    await app.call('methods.importDefinition', { definition: documentsSimpleMethod() });
    ownerId = (await app.call('access.enableTeam', { confirm: true })).currentAccount!.id;
    const member = async (name: string, role: Parameters<BackendApp['call']>[1]) => {
      await as(ownerId);
      const acc = await app.call('access.createAccount', { name });
      const r = await app.call('access.createRole', role as never);
      await app.call('access.assign', { accountId: acc.id, roleId: r.id, scope: WS });
      return { id: acc.id, roleId: r.id };
    };
    brunoId = (await member('Bruno', { name: 'Contributeur', fromPreset: 'contributeur' })).id;
    ivanId = (await member('Ivan', { name: 'Rôle d’Ivan', permissions: [{ grant: { kind: 'nature', nature: 'read' }, scope: WS }, group('imports', 'write')] })).id;
    // Rita : toutes les lectures, lignes Documents et Import en écriture (droits retirés en cours d'import par les essais).
    const rita = await member('Rita', { name: 'Rôle de Rita', permissions: [{ grant: { kind: 'nature', nature: 'read' }, scope: WS }, group('documents', 'write'), group('imports', 'write')] });
    ritaId = rita.id;
    ritaRoleId = rita.roleId;
  }, 120_000);
  afterAll(() => {
    current = null;
    env?.cleanup();
  });
  beforeEach(() => {
    before = null;
    calls.length = 0;
  });

  /** Remet (ou retire) des lignes en écriture au rôle de Rita, au nom de l'administrateur. */
  async function setRita(writes: string[]) {
    const back = app.requireSession().actor.id;
    await as(ownerId);
    const role = (await app.call('access.roles')).find((r) => r.id === ritaRoleId)!;
    await app.call('access.updateRole', { id: role.id, rev: role.rev, permissions: [{ grant: { kind: 'nature', nature: 'read' }, scope: WS }, ...writes.map((g) => group(g, 'write'))] });
    await as(back);
  }

  it('Bruno (Contributeur) : import de dossier non proposé, fichiers marqués à l’examen, rien de créé ni de refus inscrit', async () => {
    const projectId = await newProject();
    const dir = folder(['Compte rendu.docx', 'Planning.docx']);
    await as(brunoId);
    expect(await folderImportAllowed(projectId)).toBe(false);
    const d0 = denials();
    const { scan, selected, report } = await screen(projectId, dir, true);
    expect(scan.files.map((f) => f.problem?.startsWith(NO_BATCH))).toEqual([true, true]);
    expect(selected.size).toBe(2);
    expect(report.refused).toMatch(/« Enregistrer des documents importés ».*Aucun document n’a été créé\./);
    expect(report.created).toEqual([]);
    expect(calls.filter((m) => m === 'documents.importFile' || m === 'imports.recordDocuments')).toEqual([]);
    expect(denials()).toBe(d0);
    expect(await state(projectId, brunoId)).toEqual({ refs: [], untraced: [], batches: 0 });
  }, 60_000);

  it('Ivan (ligne Import sans ligne Documents) : non proposé, refus clair, rien de créé, aucun lot', async () => {
    const projectId = await newProject();
    const dir = folder(['C.docx']);
    await as(ivanId);
    expect(await folderImportAllowed(projectId)).toBe(false);
    const { scan, report } = await screen(projectId, dir);
    expect(scan.files.map((f) => f.problem)).toEqual([null]);
    expect(report.refused).toMatch(/« Importer un document ».*Aucun document n’a été créé\./);
    expect(calls.filter((m) => m === 'documents.importFile' || m === 'imports.recordDocuments')).toEqual([]);
    expect(await state(projectId, ivanId)).toEqual({ refs: [], untraced: [], batches: 0 });
  }, 60_000);

  it('refus en cours d’import (ligne Documents retirée avant le 2e fichier) : import arrêté, lot tracé, documents créés nommés', async () => {
    await setRita(['documents', 'imports']);
    const projectId = await newProject();
    const dir = folder(['A.docx', 'B.docx', 'C.docx']);
    await as(ritaId);
    expect(await folderImportAllowed(projectId)).toBe(true);
    let files = 0;
    before = async (method) => {
      if (method === 'documents.importFile' && ++files === 2) await setRita(['imports']);
    };
    const { report } = await screen(projectId, dir);
    expect(report.refused).toBeNull();
    expect(report.created.map((c) => [c.fileName, c.ref])).toEqual([['A.docx', 'DOC-1']]);
    expect(report.interrupted).toMatch(/Importer un document/);
    expect(report.rows.map((r) => r.outcome)).toEqual(['created', 'error', 'skipped']);
    expect(report.rows[2]!.message).toBe('Non importé : import arrêté après un refus.');
    expect(calls.filter((m) => m === 'documents.importFile')).toHaveLength(2);
    expect(report.batch?.counts).toEqual(expect.objectContaining({ created: 1, error: 1, skipped: 1 }));
    expect(await state(projectId, ritaId)).toEqual({ refs: ['DOC-1'], untraced: [], batches: 1 });
  }, 60_000);

  it('droit du lot retiré pendant l’import : lot non appelé (aucun refus inscrit), compte rendu exact des documents créés', async () => {
    await setRita(['documents', 'imports']);
    const projectId = await newProject();
    const dir = folder(['Note.docx', 'Plan.docx']);
    await as(ritaId);
    let files = 0;
    before = async (method) => {
      if (method === 'documents.importFile' && ++files === 2) await setRita(['documents']);
    };
    const d0 = denials();
    const { report } = await screen(projectId, dir);
    expect(report.batch).toBeNull();
    expect(report.batchError?.message).toMatch(/lot d’import n’a pas été enregistré.*Enregistrer des documents importés/);
    expect(report.created.map((c) => `${c.ref} ${c.title}`)).toEqual(['DOC-1 Note', 'DOC-2 Plan']);
    expect(calls).not.toContain('imports.recordDocuments');
    expect(denials()).toBe(d0);
    // Le compte rendu nomme exactement ce qui reste sans lot (la fermeture de l'API relève de D-SEC-1, SD).
    const seen = await state(projectId, ritaId);
    expect(seen.untraced).toEqual(report.created.map((c) => c.ref));
  }, 60_000);

  it('administrateur : lot tracé ; second import sur une nouvelle lecture du dossier : aucun doublon', async () => {
    const projectId = await newProject();
    const dir = folder(['A.docx', 'B.docx']);
    expect(await folderImportAllowed(projectId)).toBe(true);
    const first = await screen(projectId, dir);
    expect(first.scan.files.map((f) => f.problem)).toEqual([null, null]);
    expect(first.report.batch?.counts).toEqual(expect.objectContaining({ created: 2 }));
    const again = await screen(projectId, dir);
    expect(again.selected.size).toBe(0);
    expect(again.scan.files.map((f) => f.match?.ref)).toEqual(['DOC-1', 'DOC-2']);
    expect(await state(projectId, ownerId)).toEqual({ refs: ['DOC-1', 'DOC-2'], untraced: [], batches: 2 });
  }, 60_000);

  it('mode individuel : import proposé et tracé, sans changement', async () => {
    const solo = testEnv();
    const soloApp = solo.makeApp();
    current = soloApp;
    try {
      await soloApp.call('workspace.create', { directory: join(solo.workspacesDir, 'solo'), name: 'Solo' });
      await soloApp.call('methods.importDefinition', { definition: documentsSimpleMethod() });
      resetExpectedAccount();
      const projectId = (await soloApp.call('projects.create', { name: 'Solo', methodKey: 'exemple.simple_documents' })).id;
      const dir = join(solo.root, 'docs');
      mkdirSync(dir);
      writeFileSync(join(dir, 'Seul.docx'), 'x');
      expect(await folderImportAllowed(projectId)).toBe(true);
      const scan = await soloApp.call('imports.scanDocuments', { projectId, directory: dir });
      expect(scan.files.map((f) => f.problem)).toEqual([null]);
      const report = await importFolder(projectId, scan, scan.typeKey!, new Set(['Seul.docx']));
      expect(report.batch?.counts).toEqual(expect.objectContaining({ created: 1 }));
    } finally {
      current = app;
      solo.cleanup();
    }
  }, 60_000);
});
