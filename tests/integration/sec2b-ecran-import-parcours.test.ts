/**
 * Tranche SEC-2b, reprise après relecture hostile (`scratchpad/sec2/revue-2b.md`, R1 à R4, N1) — parcours d'écran qui
 * créaient encore un document sans lot. L'enchaînement réel de l'écran (`importFolder`, `defaultSelection` de
 * `src/renderer/features/imports/DocumentsImport.tsx`) est exécuté contre une application backend réelle, à travers le
 * vrai client de l'interface. Le pont de test est fidèle au preload : `app.invoke` avec le compte attendu (garde U-16 a),
 * notifications `data.changed` branchées sur `app.onChange` (le client observe les changements de compte). `before`
 * agit pendant l'appel (avant son exécution : appel déjà parti), `after` entre deux appels (après l'exécution, avant la
 * réponse : l'écran voit le changement avant son appel suivant). `fail` simule la panne d'une lecture (sans l'exécuter).
 *
 * Limite (exacte, mesurée ici) : au plus un document est créé après le changement (celui dont l'appel est en vol) ; si le
 * changement retire le droit du lot ou change le compte, le lot n'est pas enregistré et **tous** les documents déjà
 * créés par l'import restent sans lot ; le compte rendu les nomme si l'écran est encore ouvert ; s'il a été quitté,
 * l'écran retient l'import en mémoire de la fenêtre et le rappelle à sa réouverture, au seul compte du clic.
 *
 * Affirmé :
 * - F1 (R1) : compte changé pendant l'import (appel en vol, ou entre deux fichiers) → aucun appel d'écriture au nom du
 *   nouveau compte, aucun lot enregistré à son nom ; écran quitté → la boucle s'arrête, le lot des fichiers créés est
 *   enregistré (tous tracés) ;
 * - R3 : droit du lot retiré entre deux fichiers → arrêt avant le fichier suivant (le document déjà créé reste sans lot,
 *   aucun refus inscrit) ; droit de création retiré entre deux fichiers → arrêt, lot tracé ;
 * - limite : droit du lot retiré pendant l'appel du 3e fichier sur 4 → 3 documents sans lot, tous nommés ; compte changé
 *   écran quitté → tous sans lot, rappel retenu pour le seul compte du clic ;
 * - F3 (R2) : compte devenu partiel (SEC-4) entre l'examen et le clic → refus, rien de créé ; entre deux fichiers → arrêt
 *   (le document déjà créé reste sans lot) ;
 * - F4 (R4) : écran quitté puis rouvert pendant l'import → aucun doublon ; dossier relu par un second écran pendant
 *   l'appel d'un fichier → le fichier créé entre-temps n'est pas réimporté (R4 résiduel, correspondance relue au clic) ;
 *   deux fichiers de même titre dans un même import restent importés ;
 * - écran quitté pendant les lectures qui précèdent un fichier → aucun appel d'écriture du nouveau compte (contrôle final
 *   de la relecture) ; écran quitté pendant les lectures du clic → import non commencé ;
 * - lecture des droits en échec → message propre (jamais « le compte a changé »), lot enregistré si la relecture finale
 *   confirme le compte et son droit ;
 * - un fichier à motif n'est jamais importé, même coché ;
 * - N1 : pour un compte partiel sans droit du lot, le motif SEC-4 passe avant le motif SEC-2b ;
 * - relecture 3 (bloquant) : les lignes « ignoré » d'un fichier rapproché (« Déjà présent », correspondance gagnée
 *   depuis la lecture) ne portent ni la référence ni le titre du document : Rita, qui lit le lot mais pas ce document,
 *   ne les trouve pas dans `imports.get` ; le compte du clic garde le détail à l'écran (`report.matches`) ;
 * - « J'ai pris note » n'oublie que les rappels affichés (un rappel retenu après l'affichage reste à montrer).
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

/* Code de l'écran chargé à l'exécution (pas de types du DOM dans `tsconfig.node.json`) ; signatures recopiées. */
const RUNTIME = { client: '../../src/renderer/api/client', screen: '../../src/renderer/features/imports/DocumentsImport' };
interface FolderImportReport {
  refused: string | null;
  rows: { fileName: string; outcome: 'created' | 'skipped' | 'error'; itemId?: string; message?: string }[];
  created: { fileName: string; itemId: string; ref: string; title: string }[];
  interrupted: string | null;
  batch: ImportBatchDetail | null;
  batchError: { code: string; message: string } | null;
  accountId: string | null | undefined;
  matches: { fileName: string; ref: string; title: string; gained: boolean }[];
}
type ImportFolder = (
  projectId: string,
  scan: DocumentScan,
  typeKey: string,
  selected: ReadonlySet<string>,
  onProgress?: (text: string) => void,
  isCurrent?: () => boolean,
) => Promise<FolderImportReport>;
let importFolder: ImportFolder;
let defaultSelection: (scan: DocumentScan) => Set<string>;
let clientCall: (method: string, params?: unknown) => Promise<unknown>;
let resetExpectedAccount: () => void;
let rememberUnrecorded: (projectId: string, report: FolderImportReport) => void;
let unrecordedFor: (projectId: string, accountId: string | undefined) => FolderImportReport[];
let forgetUnrecorded: (projectId: string, accountId: string | undefined, shown?: readonly FolderImportReport[]) => void;
/** Messages neutres des lignes « ignoré » d'un fichier rapproché (recopiés de l'écran). */
const ALREADY_PRESENT = 'Déjà présent dans le projet.';
const GAINED_SKIP = 'Non importé : le dossier ou le projet a changé depuis la lecture ; relisez le dossier.';

const WS = { kind: 'workspace' } as const;
const group = (g: string, nature: 'read' | 'write'): AccessPermission => ({ grant: { kind: 'group', group: g, nature }, scope: WS });
const READALL: AccessPermission = { grant: { kind: 'nature', nature: 'read' }, scope: WS };
/** Rôle « partiel » au sens de SEC-4 : ne lit que le type `document` (lignes en écriture ajoutées par l'essai). */
const PARTIAL_READS: AccessPermission[] = [
  group('projects', 'read'),
  group('imports', 'read'),
  group('documents', 'read'),
  { grant: { kind: 'nature', nature: 'read' }, scope: { kind: 'type', typeKey: 'document' } },
];
const SEC4 = 'Ce compte ne peut, par import, que rattacher des fichiers aux documents qu’il voit';
const NO_BATCH = 'Ce compte n’a pas la permission « Enregistrer des documents importés » sur ce projet';
const WRITES = new Set(['documents.importFile', 'imports.recordDocuments']);

type Hook = ((method: string, params: unknown) => Promise<void>) | null;
let current: BackendApp | null = null;
let before: Hook = null;
let after: Hook = null;
/** Panne simulée d'une lecture : l'appel n'est pas exécuté, le client reçoit une erreur. */
let fail: ((method: string) => boolean) | null = null;
const log: { method: string; ok: boolean; code?: string; actor: string }[] = [];
const bridge = {
  platform: process.platform,
  invoke: async (method: string, params: unknown, options?: { expectedAccountId?: string | null }) => {
    if (before) await before(method, params);
    if (fail?.(method)) return { ok: false, error: { code: 'INTERNAL', message: 'panne simulée' } };
    const actor = current!.requireSession().actor.name;
    const r = await current!.invoke(method as never, params as never, options);
    log.push({ method, ok: r.ok, code: r.ok ? undefined : r.error.code, actor });
    if (after) await after(method, params);
    return r;
  },
  on: (event: string, listener: (p: unknown) => void) => (event === 'data.changed' ? current!.onChange(listener as never) : () => undefined),
} as unknown as ProjectOsBridge;
(globalThis as unknown as { window: { projectOs: ProjectOsBridge } }).window = { projectOs: bridge };

/** Hook qui agit une seule fois, au n-ième `documents.importFile`. */
function onFile(n: number, act: () => Promise<void>): Hook {
  let files = 0;
  return async (method) => {
    if (method === 'documents.importFile' && ++files === n) await act();
  };
}

describe('SEC-2b — reprise : import de dossier arrêté au changement de compte, de droit ou d’écran', () => {
  let env: TestEnv;
  let app: BackendApp;
  let ownerId: string;
  let brunoId: string;
  let ritaId: string;
  let ritaRoleId: string;
  let n = 0;
  let offNotices: (() => void) | null = null;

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
  const writes = () => log.filter((l) => WRITES.has(l.method)).map((l) => `${l.method} ${l.actor} ${l.ok ? 'ok' : l.code}`);
  /** Vu par l'administrateur : documents, lots, documents à provenance d'import sans lot qui les trace. */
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
        if (!traced) untraced.push(`${i.ref} ${i.title} par ${i.createdBy}`);
      }
      return { refs: items.map((i) => `${i.ref} ${i.title}`), untraced, batches: (await app.call('imports.list', { projectId })).length };
    } finally {
      await as(back);
    }
  }
  async function setRita(perms: AccessPermission[]) {
    const back = app.requireSession().actor.id;
    await as(ownerId);
    const role = (await app.call('access.roles')).find((r) => r.id === ritaRoleId)!;
    await app.call('access.updateRole', { id: role.id, rev: role.rev, permissions: perms });
    await as(back);
  }
  const ritaFull = () => setRita([READALL, group('documents', 'write'), group('imports', 'write')]);
  /** L'écran : compte appris, dossier lu par le client, sélection par défaut de l'écran. */
  async function open(accountId: string, projectId: string, dir: string) {
    await as(accountId);
    await clientCall('access.status');
    const scan = (await clientCall('imports.scanDocuments', { projectId, directory: dir })) as DocumentScan;
    return { scan, selected: defaultSelection(scan) };
  }

  beforeAll(async () => {
    const client = (await import(RUNTIME.client)) as {
      resetExpectedAccount: () => void;
      call: typeof clientCall;
      onAppEvent: (e: string, l: (p: unknown) => void) => () => void;
    };
    resetExpectedAccount = client.resetExpectedAccount;
    clientCall = client.call;
    ({ importFolder, defaultSelection, rememberUnrecorded, unrecordedFor, forgetUnrecorded } = (await import(RUNTIME.screen)) as {
      importFolder: ImportFolder;
      defaultSelection: typeof defaultSelection;
      rememberUnrecorded: typeof rememberUnrecorded;
      unrecordedFor: typeof unrecordedFor;
      forgetUnrecorded: typeof forgetUnrecorded;
    });
    env = testEnv();
    app = env.makeApp();
    current = app;
    await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Équipe' });
    await app.call('methods.importDefinition', { definition: documentsSimpleMethod() });
    ownerId = (await app.call('access.enableTeam', { confirm: true })).currentAccount!.id;
    // Le client observe les notifications comme dans l'application (un écran abonné suffit).
    offNotices = client.onAppEvent('data.changed', () => undefined);
    const member = async (name: string, role: unknown) => {
      await as(ownerId);
      const acc = await app.call('access.createAccount', { name });
      const r = await app.call('access.createRole', role as never);
      await app.call('access.assign', { accountId: acc.id, roleId: r.id, scope: WS });
      return { id: acc.id, roleId: r.id };
    };
    brunoId = (await member('Bruno', { name: 'Contributeur', fromPreset: 'contributeur' })).id;
    const rita = await member('Rita', { name: 'Rôle de Rita', permissions: [READALL, group('documents', 'write'), group('imports', 'write')] });
    ritaId = rita.id;
    ritaRoleId = rita.roleId;
  }, 120_000);
  afterAll(() => {
    offNotices?.();
    current = null;
    env?.cleanup();
  });
  beforeEach(() => {
    before = null;
    after = null;
    fail = null;
    log.length = 0;
  });
  /** Hook qui agit une seule fois, au k-ième appel de `m`. */
  const onCall = (m: string, k: number, act: () => Promise<void>): Hook => {
    let seen = 0;
    return async (method) => {
      if (method === m && ++seen === k) await act();
    };
  };

  it('F1 — compte changé pendant l’appel du 2e fichier : arrêt, aucun appel d’écriture au nom du nouveau compte, aucun lot', async () => {
    const projectId = await newProject();
    const { scan, selected } = await open(ownerId, projectId, folder(['A.docx', 'B.docx', 'C.docx', 'D.docx']));
    // MembersPage : `call('access.selectAccount', …)` par le même client pendant que l'appel du 2e fichier est parti.
    before = onFile(2, async () => {
      const hook = before;
      before = null;
      await clientCall('access.selectAccount', { accountId: brunoId });
      before = hook;
    });
    const report = await importFolder(projectId, scan, scan.typeKey!, selected);
    before = null;
    expect(report.rows.map((r) => [r.fileName, r.outcome])).toEqual([
      ['A.docx', 'created'],
      ['B.docx', 'error'],
      ['C.docx', 'skipped'],
      ['D.docx', 'skipped'],
    ]);
    expect(report.interrupted).toMatch(/^Import arrêté : le compte de ce poste a changé/);
    expect(report.batch).toBeNull();
    expect(report.batchError?.message).toMatch(/jamais enregistré au nom d’un autre compte/);
    expect(writes()).toEqual(['documents.importFile Testeur ok', 'documents.importFile Bruno CONFLICT']);
    // Le document créé sous l'administrateur avant le changement reste sans lot (le lot n'est pas enregistré : tous les
    // documents déjà créés par l'import restent sans lot) ; le compte rendu le nomme. Bruno n'a rien créé.
    expect(report.created.map((c) => c.ref)).toEqual(['DOC-1']);
    expect(await state(projectId, ownerId)).toEqual({ refs: ['DOC-1 A'], untraced: ['DOC-1 A par Testeur'], batches: 0 });
  }, 60_000);

  it('F1 — compte changé puis rendu pendant l’appel du 2e fichier : refus `account_changed`, arrêt, lot du même compte enregistré', async () => {
    const projectId = await newProject();
    const { scan, selected } = await open(ownerId, projectId, folder(['A.docx', 'B.docx', 'C.docx']));
    // Aller-retour Bruno puis administrateur pendant que l'appel du 2e fichier est parti (il arrive sous Bruno).
    before = onFile(2, async () => {
      const hook = before;
      before = null;
      await app.call('access.selectAccount', { accountId: brunoId });
      after = async () => {
        after = null;
        await app.call('access.selectAccount', { accountId: ownerId });
      };
      before = hook;
    });
    const report = await importFolder(projectId, scan, scan.typeKey!, selected);
    before = null;
    expect(report.rows.map((r) => [r.fileName, r.outcome])).toEqual([
      ['A.docx', 'created'],
      ['B.docx', 'error'],
      ['C.docx', 'skipped'],
    ]);
    expect(report.interrupted).toMatch(/^Import arrêté : le compte de ce poste a changé/);
    expect(writes()).toEqual(['documents.importFile Testeur ok', 'documents.importFile Bruno CONFLICT', 'imports.recordDocuments Testeur ok']);
    expect(await state(projectId, ownerId)).toEqual({ refs: ['DOC-1 A'], untraced: [], batches: 1 });
  }, 60_000);

  it('F1 — compte changé entre deux fichiers : arrêt avant le fichier suivant, aucun appel d’écriture au nom du nouveau compte', async () => {
    const projectId = await newProject();
    const { scan, selected } = await open(ownerId, projectId, folder(['A.docx', 'B.docx', 'C.docx']));
    after = onFile(1, async () => {
      after = null;
      await clientCall('access.selectAccount', { accountId: brunoId });
    });
    const report = await importFolder(projectId, scan, scan.typeKey!, selected);
    expect(report.rows.map((r) => r.outcome)).toEqual(['created', 'skipped', 'skipped']);
    expect(report.interrupted).toMatch(/^Import arrêté : le compte de ce poste a changé/);
    expect(report.batchError?.message).toMatch(/jamais enregistré au nom d’un autre compte/);
    expect(writes()).toEqual(['documents.importFile Testeur ok']);
    expect(log.filter((l) => l.actor === 'Bruno').every((l) => l.method.startsWith('access.'))).toBe(true);
    expect((await state(projectId, ownerId)).untraced).toEqual(['DOC-1 A par Testeur']);
  }, 60_000);

  it('F1 — écran quitté pendant l’import : la boucle s’arrête, le lot des fichiers créés est enregistré (tout est tracé)', async () => {
    const projectId = await newProject();
    const { scan, selected } = await open(ownerId, projectId, folder(['A.docx', 'B.docx', 'C.docx']));
    let mounted = true;
    after = onFile(1, async () => {
      after = null;
      mounted = false; // démontage (navigation vers une autre page)
    });
    const report = await importFolder(projectId, scan, scan.typeKey!, selected, undefined, () => mounted);
    expect(report.interrupted).toMatch(/^Import arrêté : l’écran d’import a été quitté/);
    expect(report.rows.map((r) => r.outcome)).toEqual(['created', 'skipped', 'skipped']);
    expect(report.batch?.counts).toEqual(expect.objectContaining({ created: 1, skipped: 2 }));
    expect(writes()).toEqual(['documents.importFile Testeur ok', 'imports.recordDocuments Testeur ok']);
    expect(await state(projectId, ownerId)).toEqual({ refs: ['DOC-1 A'], untraced: [], batches: 1 });
  }, 60_000);

  it('R3 — droit du lot retiré entre deux fichiers : arrêt avant le fichier suivant, le document déjà créé reste sans lot, aucun refus inscrit', async () => {
    await ritaFull();
    const projectId = await newProject();
    const { scan, selected } = await open(ritaId, projectId, folder(['A.docx', 'B.docx', 'C.docx']));
    after = onFile(1, async () => {
      after = null;
      await setRita([READALL, group('documents', 'write')]);
    });
    const d0 = denials();
    const report = await importFolder(projectId, scan, scan.typeKey!, selected);
    expect(report.rows.map((r) => r.outcome)).toEqual(['created', 'skipped', 'skipped']);
    expect(report.interrupted).toMatch(/plus la permission « Enregistrer des documents importés »/);
    expect(report.batchError?.message).toMatch(/lot d’import n’a pas été enregistré.*Enregistrer des documents importés/);
    expect(writes()).toEqual(['documents.importFile Rita ok']);
    expect(denials()).toBe(d0);
    expect((await state(projectId, ritaId)).untraced).toEqual(['DOC-1 A par Rita']);
  }, 60_000);

  it('R3 — droit de création retiré entre deux fichiers : arrêt avant le fichier suivant, lot tracé, aucun refus inscrit', async () => {
    await ritaFull();
    const projectId = await newProject();
    const { scan, selected } = await open(ritaId, projectId, folder(['A.docx', 'B.docx', 'C.docx']));
    after = onFile(1, async () => {
      after = null;
      await setRita([READALL, group('imports', 'write')]);
    });
    const d0 = denials();
    const report = await importFolder(projectId, scan, scan.typeKey!, selected);
    expect(report.interrupted).toMatch(/plus la permission « Importer un document »/);
    expect(report.batch?.counts).toEqual(expect.objectContaining({ created: 1, skipped: 2, error: 0 }));
    expect(writes()).toEqual(['documents.importFile Rita ok', 'imports.recordDocuments Rita ok']);
    expect(denials()).toBe(d0);
    expect(await state(projectId, ritaId)).toEqual({ refs: ['DOC-1 A'], untraced: [], batches: 1 });
  }, 60_000);

  it('F3 — compte devenu partiel (SEC-4) entre l’examen et le clic : refus, aucun appel d’écriture, rien de créé', async () => {
    await ritaFull();
    const projectId = await newProject();
    const { scan, selected } = await open(ritaId, projectId, folder(['N1.docx', 'N2.docx']));
    expect(scan.files.map((f) => f.problem)).toEqual([null, null]);
    await setRita([...PARTIAL_READS, group('documents', 'write'), group('imports', 'write')]);
    const d0 = denials();
    const report = await importFolder(projectId, scan, scan.typeKey!, selected);
    expect(report.refused).toMatch(/^Import refusé : depuis la lecture du dossier, « N1\.docx » ne peut plus être importé \(Ce compte ne peut, par import.*Aucun document n’a été créé\./);
    expect(report.created).toEqual([]);
    expect(writes()).toEqual([]);
    expect(denials()).toBe(d0);
    expect(await state(projectId, ritaId)).toEqual({ refs: [], untraced: [], batches: 0 });
  }, 60_000);

  it('F3 — compte devenu partiel entre deux fichiers : arrêt avant le fichier suivant (le document déjà créé reste sans lot)', async () => {
    await ritaFull();
    const projectId = await newProject();
    const { scan, selected } = await open(ritaId, projectId, folder(['N1.docx', 'N2.docx', 'N3.docx']));
    after = onFile(1, async () => {
      after = null;
      await setRita([...PARTIAL_READS, group('documents', 'write'), group('imports', 'write')]);
    });
    const report = await importFolder(projectId, scan, scan.typeKey!, selected);
    expect(report.rows.map((r) => r.outcome)).toEqual(['created', 'skipped', 'skipped']);
    expect(report.interrupted).toMatch(/^Import arrêté : « N2\.docx » ne peut plus être importé \(Ce compte ne peut, par import/);
    // Lot refusé par le noyau (compte partiel : aucune ligne « créé », SEC-4) : le document créé avant reste sans lot.
    expect(report.batchError?.code).toBe('VALIDATION');
    expect(writes()).toEqual(['documents.importFile Rita ok', 'imports.recordDocuments Rita VALIDATION']);
    expect((await state(projectId, ritaId)).untraced).toEqual(['DOC-1 N1 par Rita']);
  }, 60_000);

  it('F4 — écran quitté puis rouvert pendant l’import (nouvelle lecture, nouvel import) : aucun doublon, tout est tracé', async () => {
    const projectId = await newProject();
    const dir = folder(['X.docx', 'Y.docx', 'Z.docx']);
    const first = await open(ownerId, projectId, dir);
    let mounted = true;
    let second: FolderImportReport | null = null;
    after = onFile(1, async () => {
      after = null;
      mounted = false; // le premier écran est démonté…
      const again = (await clientCall('imports.scanDocuments', { projectId, directory: dir })) as DocumentScan;
      const selected = defaultSelection(again); // … le nouvel écran coche ce qui n'est pas encore créé
      expect([...selected]).toEqual(['Y.docx', 'Z.docx']);
      second = await importFolder(projectId, again, again.typeKey!, selected);
    });
    const report = await importFolder(projectId, first.scan, first.scan.typeKey!, first.selected, undefined, () => mounted);
    expect(report.interrupted).toMatch(/écran d’import a été quitté/);
    expect(report.created.map((c) => c.fileName)).toEqual(['X.docx']);
    expect(second!.created.map((c) => c.fileName)).toEqual(['Y.docx', 'Z.docx']);
    const seen = await state(projectId, ownerId);
    expect(seen).toEqual({ refs: ['DOC-1 X', 'DOC-2 Y', 'DOC-3 Z'], untraced: [], batches: 2 });
  }, 60_000);

  it('limite — droit du lot retiré pendant l’appel du 3e fichier sur 4 : 1 document créé après le changement, les 3 documents de l’import sans lot, tous nommés', async () => {
    await ritaFull();
    const projectId = await newProject();
    const { scan, selected } = await open(ritaId, projectId, folder(['A.docx', 'B.docx', 'C.docx', 'D.docx']));
    before = onFile(3, async () => {
      const hook = before;
      before = null;
      await setRita([READALL, group('documents', 'write')]);
      before = hook;
    });
    const d0 = denials();
    const report = await importFolder(projectId, scan, scan.typeKey!, selected);
    before = null;
    expect(report.rows.map((r) => [r.fileName, r.outcome])).toEqual([
      ['A.docx', 'created'],
      ['B.docx', 'created'],
      ['C.docx', 'created'],
      ['D.docx', 'skipped'],
    ]);
    expect(report.interrupted).toMatch(/plus la permission « Enregistrer des documents importés »/);
    expect(report.batchError?.message).toMatch(/lot d’import n’a pas été enregistré/);
    expect(report.created.map((c) => c.ref)).toEqual(['DOC-1', 'DOC-2', 'DOC-3']);
    expect(writes()).toEqual(['documents.importFile Rita ok', 'documents.importFile Rita ok', 'documents.importFile Rita ok']);
    expect(denials()).toBe(d0);
    expect((await state(projectId, ritaId)).untraced).toEqual(['DOC-1 A par Rita', 'DOC-2 B par Rita', 'DOC-3 C par Rita']);
  }, 60_000);

  it('limite — écran quitté et compte changé pendant l’appel du 3e fichier : tous les documents sans lot, rappel retenu pour le seul compte du clic', async () => {
    const projectId = await newProject();
    const { scan, selected } = await open(ownerId, projectId, folder(['A.docx', 'B.docx', 'C.docx', 'D.docx']));
    let mounted = true;
    after = onFile(3, async () => {
      after = null;
      mounted = false; // « Membres » : l'écran est démonté…
      await clientCall('access.selectAccount', { accountId: brunoId }); // … puis Bruno est choisi
    });
    const report = await importFolder(projectId, scan, scan.typeKey!, selected, undefined, () => mounted);
    expect(writes()).toEqual(['documents.importFile Testeur ok', 'documents.importFile Testeur ok', 'documents.importFile Testeur ok']);
    expect(report.interrupted).toMatch(/^Import arrêté : l’écran d’import a été quitté/);
    expect(report.batch).toBeNull();
    expect(report.batchError?.message).toMatch(/jamais enregistré au nom d’un autre compte/);
    expect(report.accountId).toBe(ownerId);
    expect((await state(projectId, ownerId)).untraced).toEqual(['DOC-1 A par Testeur', 'DOC-2 B par Testeur', 'DOC-3 C par Testeur']);
    // Ce que fait l'écran quitté (`run`) : l'import est retenu ; rappelé à l'administrateur, jamais à Bruno.
    rememberUnrecorded(projectId, report);
    expect(unrecordedFor(projectId, brunoId)).toEqual([]);
    expect(unrecordedFor(projectId, ownerId).flatMap((r) => r.created.map((c) => c.ref))).toEqual(['DOC-1', 'DOC-2', 'DOC-3']);
  }, 60_000);

  it('écran quitté et Bruno choisi pendant la relecture du dossier avant le 2e fichier : contrôle final, aucun appel d’écriture de Bruno', async () => {
    const projectId = await newProject();
    const { scan, selected } = await open(ownerId, projectId, folder(['A.docx', 'B.docx', 'C.docx']));
    let mounted = true;
    // 1er `imports.scanDocuments` : relecture du clic ; 2e : relecture avant le 2e fichier (après exécution, avant réponse).
    after = onCall('imports.scanDocuments', 2, async () => {
      after = null;
      mounted = false;
      await clientCall('access.selectAccount', { accountId: brunoId });
    });
    const report = await importFolder(projectId, scan, scan.typeKey!, selected, undefined, () => mounted);
    expect(report.rows.map((r) => r.outcome)).toEqual(['created', 'skipped', 'skipped']);
    expect(report.interrupted).toMatch(/^Import arrêté : l’écran d’import a été quitté/);
    expect(writes()).toEqual(['documents.importFile Testeur ok']);
    expect(log.filter((l) => l.actor === 'Bruno').map((l) => l.method)).not.toContain('documents.importFile');
  }, 60_000);

  it('écran quitté pendant les lectures du clic : import non commencé, aucun appel d’écriture, aucun lot', async () => {
    const projectId = await newProject();
    const { scan, selected } = await open(ownerId, projectId, folder(['A.docx', 'B.docx']));
    let mounted = true;
    after = onCall('imports.scanDocuments', 1, async () => {
      after = null;
      mounted = false;
    });
    const d0 = denials();
    const report = await importFolder(projectId, scan, scan.typeKey!, selected, undefined, () => mounted);
    expect(report.refused).toBe('Import non commencé : l’écran d’import a été quitté. Aucun document n’a été créé.');
    expect(writes()).toEqual([]);
    expect(denials()).toBe(d0);
    expect(await state(projectId, ownerId)).toEqual({ refs: [], untraced: [], batches: 0 });
  }, 60_000);

  it('lecture des droits en échec avant le 2e fichier (même compte) : message propre, jamais « le compte a changé », lot enregistré après relecture', async () => {
    const projectId = await newProject();
    const { scan, selected } = await open(ownerId, projectId, folder(['A.docx', 'B.docx', 'C.docx']));
    let reads = 0;
    fail = (m) => m === 'access.myPermissions' && ++reads === 2;
    const report = await importFolder(projectId, scan, scan.typeKey!, selected);
    fail = null;
    expect(report.interrupted).toBe('Import arrêté : les droits de votre compte n’ont pas pu être relus ; les fichiers suivants n’ont pas été importés.');
    expect(report.rows.map((r) => r.outcome)).toEqual(['created', 'skipped', 'skipped']);
    expect(report.batch?.counts).toEqual(expect.objectContaining({ created: 1, skipped: 2 }));
    expect(writes()).toEqual(['documents.importFile Testeur ok', 'imports.recordDocuments Testeur ok']);
    expect(await state(projectId, ownerId)).toEqual({ refs: ['DOC-1 A'], untraced: [], batches: 1 });
  }, 60_000);

  it('lecture des droits en échec au clic, puis à la fin : refus propre ; lot non enregistré avec son propre motif', async () => {
    const projectId = await newProject();
    const dir = folder(['A.docx', 'B.docx']);
    let { scan, selected } = await open(ownerId, projectId, dir);
    fail = (m) => m === 'access.status';
    const refused = await importFolder(projectId, scan, scan.typeKey!, selected);
    fail = null;
    expect(refused.refused).toBe('Import refusé : les droits de votre compte n’ont pas pu être lus. Aucun document n’a été créé.');
    expect(writes()).toEqual([]);
    // Lectures du clic (1), avant le 2e fichier (2) réussies ; la relecture finale (3) échoue.
    ({ scan, selected } = await open(ownerId, projectId, dir));
    let reads = 0;
    fail = (m) => m === 'access.myPermissions' && ++reads === 3;
    const report = await importFolder(projectId, scan, scan.typeKey!, selected);
    fail = null;
    expect(report.interrupted).toBeNull();
    expect(report.batch).toBeNull();
    expect(report.batchError?.message).toBe('Le lot d’import n’a pas été enregistré : les droits de votre compte n’ont pas pu être relus (un lot n’est enregistré qu’une fois le compte du clic et son droit confirmés).');
    expect(report.created.map((c) => c.ref)).toEqual(['DOC-1', 'DOC-2']);
    expect(writes()).toEqual(['documents.importFile Testeur ok', 'documents.importFile Testeur ok']);
  }, 60_000);

  it('R4 résiduel — dossier relu par un second écran pendant l’appel de Y, second import ensuite : Y n’est pas réimporté (correspondance relue au clic)', async () => {
    const projectId = await newProject();
    const dir = folder(['X.docx', 'Y.docx', 'Z.docx']);
    const first = await open(ownerId, projectId, dir);
    let mounted = true;
    let again: DocumentScan | null = null;
    before = onFile(2, async () => {
      const hook = before;
      before = null;
      mounted = false; // premier écran démonté, nouvel écran : lecture faite avant l'exécution de l'appel de Y
      again = (await clientCall('imports.scanDocuments', { projectId, directory: dir })) as DocumentScan;
      before = hook;
    });
    const r1 = await importFolder(projectId, first.scan, first.scan.typeKey!, first.selected, undefined, () => mounted);
    before = null;
    expect(r1.created.map((c) => c.fileName)).toEqual(['X.docx', 'Y.docx']);
    const selected = defaultSelection(again!);
    expect([...selected]).toEqual(['Y.docx', 'Z.docx']); // Y n'existait pas encore à la lecture
    const r2 = await importFolder(projectId, again!, again!.typeKey!, selected);
    expect(r2.rows).toEqual([
      { fileName: 'X.docx', outcome: 'skipped', message: ALREADY_PRESENT },
      { fileName: 'Y.docx', outcome: 'skipped', message: GAINED_SKIP },
      expect.objectContaining({ fileName: 'Z.docx', outcome: 'created' }),
    ]);
    // Le détail (référence, titre) reste à l'écran, au compte du clic.
    expect(r2.matches).toEqual([
      { fileName: 'X.docx', ref: 'DOC-1', title: 'X', gained: false },
      { fileName: 'Y.docx', ref: 'DOC-2', title: 'Y', gained: true },
    ]);
    expect(await state(projectId, ownerId)).toEqual({ refs: ['DOC-1 X', 'DOC-2 Y', 'DOC-3 Z'], untraced: [], batches: 2 });
  }, 60_000);

  it('deux fichiers de même titre dans un même import : tous deux importés (la correspondance gagnée par cet import ne compte pas)', async () => {
    const projectId = await newProject();
    const { scan, selected } = await open(ownerId, projectId, folder(['Plan.docx', 'Plan.txt']));
    expect(selected.size).toBe(2);
    const report = await importFolder(projectId, scan, scan.typeKey!, selected);
    expect(report.rows.map((r) => r.outcome)).toEqual(['created', 'created']);
    expect(await state(projectId, ownerId)).toEqual({ refs: ['DOC-1 Plan', 'DOC-2 Plan'], untraced: [], batches: 1 });
  }, 60_000);

  it('un fichier à motif n’est jamais importé, même coché', async () => {
    const projectId = await newProject();
    const dir = folder(['Bon.docx', '~$verrou.docx']);
    const { scan } = await open(ownerId, projectId, dir);
    expect(scan.files.map((f) => [f.fileName, !!f.problem])).toEqual([
      ['~$verrou.docx', true],
      ['Bon.docx', false],
    ]);
    const report = await importFolder(projectId, scan, scan.typeKey!, new Set(['Bon.docx', '~$verrou.docx']));
    expect(report.rows).toEqual([
      { fileName: '~$verrou.docx', outcome: 'skipped', message: 'Fichier temporaire ou caché : non importé.' },
      expect.objectContaining({ fileName: 'Bon.docx', outcome: 'created' }),
    ]);
    expect(writes().filter((w) => w.startsWith('documents.importFile'))).toHaveLength(1);
    expect(await state(projectId, ownerId)).toEqual({ refs: ['DOC-1 Bon'], untraced: [], batches: 1 });
  }, 60_000);

  it('N1 — compte partiel (SEC-4) sans droit du lot : le motif SEC-4 passe avant le motif SEC-2b', async () => {
    await setRita([...PARTIAL_READS, group('documents', 'write')]);
    const projectId = await newProject();
    const { scan, selected } = await open(ritaId, projectId, folder(['P1.docx', 'P2.docx']));
    expect(scan.files.map((f) => f.problem?.startsWith(SEC4))).toEqual([true, true]);
    expect(scan.files.some((f) => f.problem?.startsWith(NO_BATCH))).toBe(false);
    expect(selected.size).toBe(0);
    await ritaFull();
  }, 60_000);

  it('relecture 3 — lot lu par Rita, qui ne lit pas le document rapproché : ni sa référence ni son titre (correspondance gagnée, « Déjà présent »)', async () => {
    const projectId = await newProject();
    const dirA = folder(['Visible.docx', 'Cachette.docx']);
    const first = await open(ownerId, projectId, dirA);
    expect([...first.selected].sort()).toEqual(['Cachette.docx', 'Visible.docx']);
    // Entre la lecture et le clic, un autre import crée « Cachette » (DOC-1).
    const other = await open(ownerId, projectId, folder(['Cachette.docx']));
    const b1 = await importFolder(projectId, other.scan, other.scan.typeKey!, other.selected);
    expect(b1.created.map((c) => `${c.ref} ${c.title}`)).toEqual(['DOC-1 Cachette']);
    // Lot 2 : Cachette a gagné DOC-1 depuis la lecture (ligne « ignoré »), Visible devient DOC-2.
    const r2 = await importFolder(projectId, first.scan, first.scan.typeKey!, first.selected);
    const visible = r2.created.find((c) => c.fileName === 'Visible.docx')!;
    expect(r2.rows.find((r) => r.fileName === 'Cachette.docx')).toEqual({ fileName: 'Cachette.docx', outcome: 'skipped', message: GAINED_SKIP });
    expect(r2.matches).toEqual([{ fileName: 'Cachette.docx', ref: 'DOC-1', title: 'Cachette', gained: true }]);
    // Lot 3 : relecture du même dossier, rien de coché : deux lignes « Déjà présent » (SEC-7).
    const third = await open(ownerId, projectId, dirA);
    const r3 = await importFolder(projectId, third.scan, third.scan.typeKey!, new Set());
    expect(r3.rows.map((r) => r.message)).toEqual([ALREADY_PRESENT, ALREADY_PRESENT]);
    expect(r3.matches.map((m) => `${m.fileName} ${m.ref} ${m.title}`).sort()).toEqual(['Cachette.docx DOC-1 Cachette', 'Visible.docx DOC-2 Visible']);
    // Lot 4 : « Zcachette » gagne un document pendant l'appel du 1er fichier (relecture avant le fichier suivant).
    const dirD = folder(['Alpha.docx', 'Zcachette.docx']);
    const fourth = await open(ownerId, projectId, dirD);
    let hiddenZ = '';
    before = onFile(1, async () => {
      before = null;
      const z = await open(ownerId, projectId, folder(['Zcachette.docx']));
      hiddenZ = (await importFolder(projectId, z.scan, z.scan.typeKey!, z.selected)).created[0]!.ref;
    });
    const r4 = await importFolder(projectId, fourth.scan, fourth.scan.typeKey!, fourth.selected);
    before = null;
    expect(r4.rows.map((r) => [r.fileName, r.outcome, r.message ?? null])).toEqual([
      ['Alpha.docx', 'created', null],
      ['Zcachette.docx', 'skipped', GAINED_SKIP],
    ]);
    expect(r4.matches).toEqual([{ fileName: 'Zcachette.docx', ref: hiddenZ, title: 'Zcachette', gained: true }]);
    // Rita : lit les projets, les imports et le seul document Visible.
    await setRita([group('projects', 'read'), group('imports', 'read'), { grant: { kind: 'nature', nature: 'read' }, scope: { kind: 'object', objectId: visible.itemId } }]);
    try {
      await as(ritaId);
      await expect(app.call('items.get', { id: b1.created[0]!.itemId })).rejects.toMatchObject({ code: 'FORBIDDEN' });
      const cases = [
        { batch: r2.batch!, file: 'Cachette.docx', ref: 'DOC-1', title: 'Cachette' },
        { batch: r3.batch!, file: 'Cachette.docx', ref: 'DOC-1', title: 'Cachette' },
        { batch: r4.batch!, file: 'Zcachette.docx', ref: hiddenZ, title: 'Zcachette' },
      ];
      // SEC-4A (Q1 de la coordination, D-267 au plus strict) : Rita ne lit pas tout le projet, le lot ne lui est plus
      // montré (réponse d'un identifiant inconnu). Ce que le module a écrit dans le lot (lignes enregistrées, les mêmes
      // pour tout lecteur) reste vérifié sur le détail lu par l'administrateur.
      for (const c of cases) await expect(app.call('imports.get', { id: c.batch.id })).rejects.toMatchObject({ code: 'NOT_FOUND', message: `Lot d’import introuvable : ${c.batch.id}` });
      expect(await app.call('imports.list', { projectId: cases[0]!.batch.projectId })).toEqual([]);
      await as(ownerId);
      for (const c of cases) {
        const seen = await app.call('imports.get', { id: c.batch.id });
        // Hors du nom de fichier (enregistré tel quel, limite du noyau), rien ne cite le document caché ni son titre.
        const hiddenRows = seen.rows.filter((r) => r.title === c.file);
        expect(hiddenRows).toHaveLength(1);
        expect(hiddenRows[0]).toMatchObject({ outcome: 'skipped', itemId: null, ref: null });
        const text = JSON.stringify(seen.rows.map((r) => ({ ...r, title: r.title === c.file ? '<nom du fichier>' : r.title })));
        expect(text).not.toMatch(new RegExp(`${c.ref}(?!\\d)`));
        expect(text).not.toContain(c.title);
        expect([GAINED_SKIP, ALREADY_PRESENT]).toContain(hiddenRows[0]!.message);
      }
    } finally {
      await as(ownerId);
      await ritaFull();
    }
  }, 60_000);

  it('« J’ai pris note » n’oublie que les rappels affichés : un rappel retenu après l’affichage reste à montrer', () => {
    const mk = (ref: string): FolderImportReport => ({
      refused: null,
      rows: [],
      created: [{ fileName: `${ref}.docx`, itemId: `id-${ref}`, ref, title: ref }],
      interrupted: 'arrêt',
      batch: null,
      batchError: { code: 'CONFLICT', message: 'x' },
      accountId: ownerId,
      matches: [],
    });
    const projectId = 'P-note';
    rememberUnrecorded(projectId, mk('DOC-7'));
    rememberUnrecorded(projectId, { ...mk('DOC-9'), accountId: brunoId });
    const shown = unrecordedFor(projectId, ownerId); // affiché au montage
    rememberUnrecorded(projectId, mk('DOC-8')); // import encore en vol, retenu après l'affichage
    forgetUnrecorded(projectId, ownerId, shown);
    expect(unrecordedFor(projectId, ownerId).flatMap((r) => r.created.map((c) => c.ref))).toEqual(['DOC-8']);
    expect(unrecordedFor(projectId, brunoId).flatMap((r) => r.created.map((c) => c.ref))).toEqual(['DOC-9']);
  });
});
