/**
 * D235-COURSE-DROITS (UC-36 ; suite de CORR-COURSE-COMPTE, D-116) : le droit lu sans trace par `decisionFor`
 * (`src/renderer/components/permissions.ts`) vaut pour le compte qui épingle l'appel fait ensuite, ou l'appel n'a pas
 * lieu. Le vrai client de l'interface (`src/renderer/api/client.ts`) et `callIfAllowed` sont exécutés contre une
 * application backend réelle, par un pont d'essai qui remet chaque appel à `app.invoke` avec le compte attendu (comme
 * le preload) ; rien n'est simulé côté noyau, le Journal est celui de l'espace.
 *
 * La course du parcours `tests/e2e/corr-course-compte.spec.ts` est rejouée ici pas à pas : le compte du poste change
 * entre `access.status` et `access.myPermissions` (lecture exemptée de la garde par compte attendu), puis revient avant
 * l'appel. Avant le correctif, l'appel partait sous « Lou » avec le droit lu pour la propriétaire : refus inscrit.
 *
 * Affirmé :
 * - Lou → propriétaire → Lou : aucun appel, aucun refus inscrit ;
 * - Lou → propriétaire (sans retour), propriétaire → Lou, propriétaire → Lou → propriétaire : aucun appel, aucun refus ;
 * - sans changement : l'appel permis part épinglé au compte de la lecture ; l'appel non permis ne part pas ;
 * - mode équipe sans compte choisi : la lecture du droit reste rendue (compte `null` des deux côtés) ;
 * - un vrai refus (droit lu puis retiré au même compte avant l'appel) reste inscrit au Journal.
 *
 * Même règle partout où l'interface lit le statut, puis l'aperçu des droits, puis appelle (décision d'ORCH, D-235) :
 * - `readProjectRights` (chargeur des rappels : `checklist.counts` par `callFor(rights.account, …)`), que l'aperçu d'un
 *   autre compte soit celui de l'espace ou celui du projet : aucun droit, aucun appel, aucun refus inscrit ;
 * - droits des répétitions à l'ouverture, des répétitions à l'échéance et des boutons du tableau (`readOpenRights`,
 *   `readDueRights`, `readRights`) : l'aperçu d'un autre compte ne donne aucun droit ;
 * - import d'un dossier (`importFolder`) : refusé avant toute lecture du dossier.
 */
import { join } from 'node:path';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import type { ChecklistCounts } from '../../src/core/contracts/api/checklists';
import type { DocumentScan } from '../../src/core/contracts/api/imports';
import type { InvokeOptions, ProjectOsBridge } from '../../src/core/contracts/bridge';
import { BACKEND_MODULES } from '../../src/backend/modules/registry';
import { testEnv, type TestEnv } from '../helpers/backend';

/* Code de l'interface chargé à l'exécution (comme `sec2b-ecran-import-dossier`) : `tsconfig.node.json` n'a pas les
 * types du DOM ; ces signatures recopient celles de `permissions.ts` et de `client.ts`. */
const RUNTIME = {
  client: '../../src/renderer/api/client',
  permissions: '../../src/renderer/components/permissions',
  open: '../../src/renderer/features/projects/views/use-open-repeats',
  due: '../../src/renderer/features/projects/views/use-due-repeat',
  buttons: '../../src/renderer/features/projects/views/use-automations',
  imports: '../../src/renderer/features/imports/DocumentsImport',
};
type Pin = string | null | undefined;
let callFor: (account: Pin, method: 'checklist.counts', params: { projectId: string }) => Promise<ChecklistCounts>;
let readProjectRights: (methods: readonly string[]) => Promise<{ account: Pin; forProject(projectId: string): Promise<(method: string) => boolean> }>;
let readOpenRights: (projectId: string) => Promise<{ account: Pin; list: boolean; open: { create: boolean } }>;
let readDueRights: (projectId: string) => Promise<{ account: Pin; list: boolean }>;
let readRights: (projectId: string) => Promise<{ list: boolean; manage: boolean }>;
let importFolder: (projectId: string, scan: DocumentScan, typeKey: string, selected: ReadonlySet<string>) => Promise<{ refused: string | null; accountId: Pin }>;
let callIfAllowed: (method: 'checklist.counts', params: { projectId: string }, projectId?: string | null) => Promise<ChecklistCounts | null>;
let decisionFor: (method: string, projectId?: string | null) => Promise<{ permission: 'yes' | 'no' | 'partial'; account: Pin }>;
let resetExpectedAccount: () => void;

const METHOD = 'checklist.counts';

/** Pont d'essai : chaque appel du client part vers l'application, avec son compte attendu ; `before` agit avant un appel. */
let current: BackendApp | null = null;
let before: ((method: string) => Promise<void>) | null = null;
const sent: { method: string; expected: Pin }[] = [];
const bridge = {
  platform: process.platform,
  invoke: async (method: string, params: unknown, options?: InvokeOptions) => {
    if (before) await before(method);
    sent.push({ method, expected: options?.expectedAccountId });
    return current!.invoke(method, params, options);
  },
  on: () => () => undefined,
} as unknown as ProjectOsBridge;
(globalThis as unknown as { window: { projectOs: ProjectOsBridge } }).window = { projectOs: bridge };

describe('D235-COURSE-DROITS — le droit lu vaut pour le compte qui épingle l’appel', () => {
  let env: TestEnv;
  let app: BackendApp;
  let ownerId: string;
  let louId: string;
  let n = 0;

  /** Changement de compte du poste hors du client de l'interface (autre fenêtre, parcours d'essai) : rien n'est appris. */
  const select = async (accountId: string) => {
    await app.call('access.selectAccount', { accountId });
  };
  /** Un projet neuf par cas : un refus identique répété n'est pas réinscrit (clé compte, méthode, projet). */
  const newProject = async () => {
    await select(ownerId);
    return (await app.call('projects.create', { name: `Projet fictif ${++n}`, methodKey: 'builtin.simple' })).id;
  };
  const denials = () =>
    app
      .requireSession()
      .db.all<{ entity_id: string }>(`SELECT entity_id FROM events WHERE action = 'access.denied' ORDER BY seq`)
      .map((e) => e.entity_id);
  /** Le compte du poste change juste avant chacun des appels nommés, dans l'ordre où l'interface les fait. */
  const switchBefore = (steps: Record<string, string>) => {
    const left = new Map(Object.entries(steps));
    before = async (method) => {
      const accountId = left.get(method);
      if (accountId === undefined) return;
      left.delete(method);
      await select(accountId);
    };
  };
  /** Ce que l'écran fait (`useCardCounts`) : `callIfAllowed`, erreur rendue telle quelle pour l'affirmer. */
  const screen = (projectId: string) => callIfAllowed(METHOD, { projectId }, projectId).catch((e: unknown) => e);
  const sentMethods = () => sent.map((s) => s.method);

  beforeAll(async () => {
    ({ resetExpectedAccount, callFor } = (await import(RUNTIME.client)) as { resetExpectedAccount: typeof resetExpectedAccount; callFor: typeof callFor });
    ({ callIfAllowed, decisionFor, readProjectRights } = (await import(RUNTIME.permissions)) as {
      callIfAllowed: typeof callIfAllowed;
      decisionFor: typeof decisionFor;
      readProjectRights: typeof readProjectRights;
    });
    ({ readOpenRights } = (await import(RUNTIME.open)) as { readOpenRights: typeof readOpenRights });
    ({ readDueRights } = (await import(RUNTIME.due)) as { readDueRights: typeof readDueRights });
    ({ readRights } = (await import(RUNTIME.buttons)) as { readRights: typeof readRights });
    ({ importFolder } = (await import(RUNTIME.imports)) as { importFolder: typeof importFolder });
    env = testEnv();
    app = env.makeApp({ modules: [...BACKEND_MODULES] });
    current = app;
    await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Équipe fictive' });
    ownerId = (await app.call('access.enableTeam', { confirm: true })).currentAccount!.id;
    // « Lou » : lit les projets et les éléments, pas les compteurs des cases (comme le parcours `corr-course-compte`).
    louId = (await app.call('access.createAccount', { name: 'Lou' })).id;
    const role = await app.call('access.createRole', {
      name: 'Lecture des projets et des éléments',
      permissions: [
        { grant: { kind: 'group', group: 'projects', nature: 'read' }, scope: { kind: 'workspace' } },
        { grant: { kind: 'capability', method: 'items.list' }, scope: { kind: 'workspace' } },
        { grant: { kind: 'capability', method: 'items.get' }, scope: { kind: 'workspace' } },
      ],
    });
    await app.call('access.assign', { accountId: louId, roleId: role.id, scope: { kind: 'workspace' } });
  }, 120_000);
  afterAll(() => {
    current = null;
    env?.cleanup();
  });
  beforeEach(() => {
    before = null;
    sent.length = 0;
    resetExpectedAccount();
  });

  it('Lou → propriétaire → Lou entre les deux lectures puis avant l’appel : aucun appel, aucun refus inscrit', async () => {
    const projectId = await newProject();
    await select(louId);
    const d0 = denials();
    // `access.status` sous Lou ; `access.myPermissions` sous la propriétaire ; l'appel décidé arriverait sous Lou.
    switchBefore({ 'access.myPermissions': ownerId, [METHOD]: louId });
    const result = await screen(projectId);
    expect(denials()).toEqual(d0);
    expect(sentMethods()).toEqual(['access.status', 'access.myPermissions']);
    expect(result).toBeNull();
  }, 60_000);

  it('Lou → propriétaire entre les deux lectures, sans retour : le droit de la propriétaire ne décide pas pour Lou, aucun appel', async () => {
    const projectId = await newProject();
    await select(louId);
    const d0 = denials();
    switchBefore({ 'access.myPermissions': ownerId });
    const result = await screen(projectId);
    expect(denials()).toEqual(d0);
    expect(sentMethods()).toEqual(['access.status', 'access.myPermissions']);
    expect(result).toBeNull();

    // La décision elle-même : « non », pour le compte du statut (jamais « oui » ni « selon l'élément » d'un autre compte).
    await select(louId);
    resetExpectedAccount();
    switchBefore({ 'access.myPermissions': ownerId });
    expect(await decisionFor(METHOD, projectId)).toEqual({ permission: 'no', account: louId });
    expect(denials()).toEqual(d0);
  }, 60_000);

  it('propriétaire → Lou entre les deux lectures (avec ou sans retour avant l’appel) : aucun appel, aucun refus inscrit', async () => {
    for (const back of [false, true]) {
      const projectId = await newProject();
      const d0 = denials();
      sent.length = 0;
      resetExpectedAccount();
      switchBefore(back ? { 'access.myPermissions': louId, [METHOD]: ownerId } : { 'access.myPermissions': louId });
      const result = await screen(projectId);
      expect(denials()).toEqual(d0);
      expect(sentMethods()).toEqual(['access.status', 'access.myPermissions']);
      expect(result).toBeNull();
      before = null;
    }
  }, 60_000);

  it('sans changement de compte : l’appel permis part épinglé au compte de la lecture ; l’appel non permis ne part pas', async () => {
    const projectId = await newProject();
    const d0 = denials();
    expect(await decisionFor(METHOD, projectId)).toEqual({ permission: 'yes', account: ownerId });
    sent.length = 0;
    expect(await screen(projectId)).toEqual({ projectId, counts: {} });
    expect(sent).toEqual([
      { method: 'access.status', expected: ownerId },
      { method: 'access.myPermissions', expected: ownerId },
      { method: METHOD, expected: ownerId },
    ]);

    await select(louId);
    resetExpectedAccount();
    sent.length = 0;
    expect(await decisionFor(METHOD, projectId)).toEqual({ permission: 'no', account: louId });
    expect(await screen(projectId)).toBeNull();
    expect(sentMethods()).toEqual(['access.status', 'access.myPermissions', 'access.status', 'access.myPermissions']);
    expect(denials()).toEqual(d0);
  }, 60_000);

  it('mode équipe sans compte choisi : même compte (aucun) aux deux lectures, la lecture du droit est rendue', async () => {
    const projectId = await newProject();
    await app.call('access.leaveAccount');
    const d0 = denials();
    const status = await app.call('access.status');
    expect(status.team && status.currentAccount).toBeNull();
    const workspace = await app.call('access.myPermissions', {});
    expect(workspace.account).toBeNull();
    // `access.status` est « toujours permise » : la décision la rend telle que l'aperçu la donne, le compte `null` ne la masque pas.
    expect(workspace.capabilities.find((c) => c.method === 'access.status')?.decision).toBe('always');
    expect(await decisionFor('access.status')).toEqual({ permission: 'yes', account: null });
    expect(await decisionFor(METHOD, projectId)).toEqual({ permission: 'no', account: null });
    expect(denials()).toEqual(d0);
  }, 60_000);

  it('vrai refus : droit lu pour Lou puis retiré avant l’appel, sans changement de compte — le refus reste inscrit', async () => {
    const projectId = await newProject();
    const role = await app.call('access.createRole', {
      name: 'Compteurs des cases',
      permissions: [{ grant: { kind: 'capability', method: METHOD }, scope: { kind: 'workspace' } }],
    });
    const assignment = await app.call('access.assign', { accountId: louId, roleId: role.id, scope: { kind: 'workspace' } });
    await select(louId);
    expect(await decisionFor(METHOD, projectId)).toEqual({ permission: 'yes', account: louId });
    const d0 = denials();
    sent.length = 0;
    // Le rôle est retiré à Lou par la propriétaire juste avant l'appel ; le poste est de nouveau sous Lou quand il arrive.
    before = async (method) => {
      if (method !== METHOD) return;
      await select(ownerId);
      await app.call('access.unassign', { id: assignment.id });
      await select(louId);
    };
    const result = await screen(projectId);
    expect(sent.at(-1)).toEqual({ method: METHOD, expected: louId });
    expect((result as { code?: string }).code).toBe('FORBIDDEN');
    expect(denials()).toEqual([...d0, METHOD]);
  }, 60_000);

  /** Ce que le chargeur des rappels fait (`reminders/data.ts`) : droit du projet, puis appel épinglé au compte de la lecture. */
  const reminders = async (projectId: string) => {
    const rights = await readProjectRights([METHOD]);
    const can = await rights.forProject(projectId);
    if (can(METHOD)) await callFor(rights.account, METHOD, { projectId }).catch(() => undefined);
    return { account: rights.account, can: can(METHOD) };
  };

  it('readProjectRights, aperçu de l’espace lu sous un autre compte (Lou → propriétaire → Lou) : aucun droit, aucun appel, aucun refus', async () => {
    const projectId = await newProject();
    await select(louId);
    const d0 = denials();
    switchBefore({ 'access.myPermissions': ownerId, [METHOD]: louId });
    expect(await reminders(projectId)).toEqual({ account: louId, can: false });
    expect(sentMethods()).not.toContain(METHOD);
    expect(denials()).toEqual(d0);
  }, 60_000);

  it('readProjectRights, aperçu du projet lu sous un autre compte : aucun droit, aucun appel, aucun refus', async () => {
    const projectId = await newProject();
    await select(louId);
    const d0 = denials();
    // Aperçu de l'espace sous Lou (droit non acquis pour l'espace) ; aperçu du projet sous la propriétaire ; retour à Lou avant l'appel.
    let previews = 0;
    before = async (method) => {
      if (method === 'access.myPermissions' && ++previews === 2) await select(ownerId);
      if (method === METHOD) await select(louId);
    };
    expect(await reminders(projectId)).toEqual({ account: louId, can: false });
    expect(previews).toBe(2);
    expect(sentMethods()).not.toContain(METHOD);
    expect(denials()).toEqual(d0);
  }, 60_000);

  it('readProjectRights sans changement de compte : la propriétaire lit, l’appel part épinglé à son compte ; Lou ne lit pas', async () => {
    const projectId = await newProject();
    const d0 = denials();
    expect(await reminders(projectId)).toEqual({ account: ownerId, can: true });
    expect(sent.at(-1)).toEqual({ method: METHOD, expected: ownerId });
    await select(louId);
    resetExpectedAccount();
    sent.length = 0;
    expect(await reminders(projectId)).toEqual({ account: louId, can: false });
    expect(sentMethods()).not.toContain(METHOD);
    expect(denials()).toEqual(d0);
  }, 60_000);

  it('répétitions à l’ouverture, à l’échéance et boutons du tableau : l’aperçu d’un autre compte ne donne aucun droit', async () => {
    const projectId = await newProject();
    // Sans changement : la propriétaire a ces droits (sinon l'essai ne prouverait rien).
    expect(await readOpenRights(projectId)).toMatchObject({ account: ownerId, list: true, open: { create: true } });
    expect(await readDueRights(projectId)).toMatchObject({ account: ownerId, list: true });
    expect(await readRights(projectId)).toMatchObject({ list: true, manage: true });
    // Statut lu sous Lou, aperçu lu sous la propriétaire.
    for (const read of [readOpenRights, readDueRights]) {
      await select(louId);
      resetExpectedAccount();
      switchBefore({ 'access.myPermissions': ownerId });
      expect(await read(projectId)).toMatchObject({ account: louId, list: false });
    }
    await select(louId);
    resetExpectedAccount();
    switchBefore({ 'access.myPermissions': ownerId });
    expect(await readOpenRights(projectId)).toMatchObject({ open: { create: false } });
    await select(louId);
    resetExpectedAccount();
    switchBefore({ 'access.myPermissions': ownerId });
    expect(await readRights(projectId)).toMatchObject({ list: false, manage: false });
  }, 60_000);

  it('import d’un dossier : statut lu sous Lou, aperçu lu sous la propriétaire — refusé avant toute lecture du dossier', async () => {
    const projectId = await newProject();
    const scan: DocumentScan = { batchId: 'lot-fictif', directory: join(env.root, 'dossier-fictif'), types: [], typeKey: null, files: [] };
    await select(louId);
    const d0 = denials();
    switchBefore({ 'access.myPermissions': ownerId, 'imports.scanDocuments': louId });
    const report = await importFolder(projectId, scan, 'document', new Set());
    expect(report.refused).toMatch(/^Import refusé : votre compte n’a pas la permission « Enregistrer des documents importés »/);
    expect(report.accountId).toBe(louId);
    expect(sentMethods()).toEqual(['access.status', 'access.myPermissions']);
    expect(denials()).toEqual(d0);
  }, 60_000);
});
