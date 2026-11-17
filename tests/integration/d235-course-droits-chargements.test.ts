/**
 * D235-COURSE-DROITS (UC-36), appels de chargement : un chargement lancé juste après une lecture de droit part épinglé
 * au compte de cette lecture (`callFor`), ou relit le droit et s'épingle (`callIfAllowed`). Sans épingle, un changement
 * de compte notifié entre la lecture du droit et l'appel faisait partir l'appel sans compte attendu : il s'exécutait
 * sous le nouveau compte, et le noyau inscrivait un refus pour un compte qui n'avait rien tenté (parcours
 * `corr-course-compte` sous charge : refus `automation.list`).
 *
 * Le vrai client de l'interface et les vrais chargeurs des écrans tournent contre une application backend réelle (pont
 * d'essai comme `d235-course-droits.test.ts`). Seul `useQuery` est remplacé : il garde le chargeur que l'écran lui
 * remet, que l'essai exécute lui-même au moment voulu ; le Journal est celui de l'espace.
 *
 * Écrans : boutons du tableau (`useAutomations`), bandeau « sauvegarde ancienne » (`backupFeature`), catalogue de
 * « Membres et rôles » (`MembersPage`), brouillons archivés du Studio (`StudioPage`), onglet « Partage » (`SharingTab`).
 */
import { join } from 'node:path';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import type { InvokeOptions, ProjectOsBridge } from '../../src/core/contracts/bridge';
import { BACKEND_MODULES } from '../../src/backend/modules/registry';
import { testEnv, type TestEnv } from '../helpers/backend';

/** Chargeurs remis à `useQuery` par le dernier rendu, et donnée que chaque `useQuery` rend à l'écran (selon son chargeur). */
const loaders: (() => Promise<unknown>)[] = [];
let dataFor: (source: string) => unknown = () => undefined;
vi.mock('../../src/renderer/api/hooks', async (orig) => ({
  ...((await orig()) as object),
  useQuery: (fetcher: () => Promise<unknown>) => {
    loaders.push(fetcher);
    return { data: dataFor(String(fetcher)), error: null, loading: false, reload: () => undefined };
  },
}));
vi.mock('../../src/renderer/components/toast', async (orig) => ({
  ...((await orig()) as object),
  useToast: () => ({ success: () => undefined, error: () => undefined, info: () => undefined }),
}));

/* Code de l'interface chargé à l'exécution (comme `sec2b-ecran-import-dossier`) : `tsconfig.node.json` n'a pas les types du DOM. */
const RUNTIME = {
  react: 'react',
  server: 'react-dom/server',
  client: '../../src/renderer/api/client',
  buttons: '../../src/renderer/features/projects/views/use-automations',
  backup: '../../src/renderer/features/backup/index',
  members: '../../src/renderer/features/access/MembersPage',
  studio: '../../src/renderer/features/studio/StudioPage',
  sharing: '../../src/renderer/features/access/SharingTab',
};
type Pin = string | null | undefined;
type Component = (props: never) => unknown;
let createElement: (component: Component, props?: object) => unknown;
let renderToStaticMarkup: (element: unknown) => string;
let call: (method: string, params?: unknown) => Promise<unknown>;
let resetExpectedAccount: () => void;
let useAutomations: (a: { projectId: string; viewKey: string; def: unknown; skip: boolean; writable: boolean }) => unknown;
let backupFeature: { moduleBanners: { render: () => unknown }[] };
let MembersPage: Component;
let StudioPage: Component;
let SharingTab: Component;

/** Pont d'essai : `after` agit après la réponse du noyau à un appel, avant que l'interface ne la reçoive. */
let current: BackendApp | null = null;
let after: ((method: string) => Promise<void>) | null = null;
const sent: { method: string; expected: Pin }[] = [];
const bridge = {
  platform: process.platform,
  invoke: async (method: string, params: unknown, options?: InvokeOptions) => {
    sent.push({ method, expected: options?.expectedAccountId });
    const response = await current!.invoke(method, params, options);
    if (after) await after(method);
    return response;
  },
  on: () => () => undefined,
} as unknown as ProjectOsBridge;
(globalThis as unknown as { window: { projectOs: ProjectOsBridge } }).window = { projectOs: bridge };

describe('D235-COURSE-DROITS — un chargement décidé par un droit lu part épinglé au compte de cette lecture', () => {
  let env: TestEnv;
  let app: BackendApp;
  let ownerId: string;
  let louId: string;
  let n = 0;

  const select = async (accountId: string) => {
    await app.call('access.selectAccount', { accountId });
  };
  /** Le compte du poste change et l'interface en reçoit la notification (`observeChanges` oublie le compte appris). */
  const switchNotified = async (accountId: string) => {
    await select(accountId);
    resetExpectedAccount();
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
  /** Rend l'écran (les enfants peuvent manquer de contexte : seuls les chargeurs remis à `useQuery` comptent) et rend le chargeur de `method`. */
  const loaderOf = (method: string, component: Component, props: object = {}) => {
    loaders.length = 0;
    try {
      renderToStaticMarkup(createElement(component, props));
    } catch {
      /* rendu interrompu après la remise des chargeurs */
    }
    // Le chargeur des données, pas celui qui lit le droit de la même méthode (`permissionFor`, `isAllowed`).
    const reads = (l: () => Promise<unknown>) => String(l).includes('permissionFor') || String(l).includes('isAllowed');
    const found = loaders.filter((l) => !reads(l) && (String(l).includes(`'${method}'`) || String(l).includes(`"${method}"`)));
    expect(found.length, `chargeur de ${method}`).toBe(1);
    return found[0]!;
  };
  const outcome = (loader: () => Promise<unknown>): Promise<{ value?: unknown; code?: string | undefined; reason?: string | undefined }> =>
    loader().then(
      (value) => ({ value }),
      (e: unknown) => ({ code: (e as { code?: string }).code, reason: (e as { details?: { reason?: string } }).details?.reason }),
    );
  /** L'écran s'ouvre sous la propriétaire : le client apprend son compte (lecture du statut), le droit est lu pour elle. */
  const openAsOwner = async () => {
    await select(ownerId);
    resetExpectedAccount();
    return (await call('access.status')) as { team: boolean; canManage: boolean; currentAccount: { id: string } };
  };

  beforeAll(async () => {
    ({ createElement } = (await import(RUNTIME.react)) as { createElement: typeof createElement });
    ({ renderToStaticMarkup } = (await import(RUNTIME.server)) as { renderToStaticMarkup: typeof renderToStaticMarkup });
    ({ call, resetExpectedAccount } = (await import(RUNTIME.client)) as { call: typeof call; resetExpectedAccount: typeof resetExpectedAccount });
    ({ useAutomations } = (await import(RUNTIME.buttons)) as { useAutomations: typeof useAutomations });
    ({ backupFeature } = (await import(RUNTIME.backup)) as { backupFeature: typeof backupFeature });
    ({ MembersPage } = (await import(RUNTIME.members)) as { MembersPage: Component });
    ({ StudioPage } = (await import(RUNTIME.studio)) as { StudioPage: Component });
    ({ SharingTab } = (await import(RUNTIME.sharing)) as { SharingTab: Component });
    env = testEnv();
    app = env.makeApp({ modules: [...BACKEND_MODULES] });
    current = app;
    await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Équipe fictive' });
    ownerId = (await app.call('access.enableTeam', { confirm: true })).currentAccount!.id;
    // « Lou » : lit les projets et les éléments, rien d'autre (comme le parcours `corr-course-compte`).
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
    after = null;
    dataFor = () => undefined;
    sent.length = 0;
  });

  it('boutons du tableau : droit lu sous la propriétaire, compte changé avant `automation.list` — appel épinglé, refusé sans inscription', async () => {
    const projectId = await newProject();
    const def = (await app.call('projects.get', { id: projectId })).method.definition;
    const Probe = (() => {
      useAutomations({ projectId, viewKey: 'kanban', def, skip: false, writable: true });
      return null;
    }) as Component;
    await openAsOwner();
    const loader = loaderOf('automation.list', Probe);
    const d0 = denials();
    sent.length = 0;
    // Après l'aperçu des droits (dernière lecture de `readRights`) : le compte passe à Lou, notification reçue.
    after = async (method) => {
      if (method !== 'access.myPermissions') return;
      after = null;
      await switchNotified(louId);
    };
    expect(await outcome(loader)).toEqual({ code: 'CONFLICT', reason: 'account_changed' });
    expect(sent.find((s) => s.method === 'automation.list')).toEqual({ method: 'automation.list', expected: ownerId });
    expect(denials()).toEqual(d0);
  }, 60_000);

  it('boutons du tableau, sans changement de compte : la propriétaire lit ses boutons, appel épinglé à son compte', async () => {
    const projectId = await newProject();
    const def = (await app.call('projects.get', { id: projectId })).method.definition;
    const Probe = (() => {
      useAutomations({ projectId, viewKey: 'kanban', def, skip: false, writable: true });
      return null;
    }) as Component;
    await openAsOwner();
    const loaded = (await loaderOf('automation.list', Probe)()) as { list: boolean; state: { projectId: string } | null };
    expect(loaded).toMatchObject({ list: true, state: { projectId } });
    expect(sent.find((s) => s.method === 'automation.list')).toEqual({ method: 'automation.list', expected: ownerId });
  }, 60_000);

  it('bandeau « sauvegarde ancienne » et catalogue de « Membres et rôles » : statut lu sous la propriétaire, compte changé — appels épinglés, aucun refus', async () => {
    for (const [method, component] of [
      // Bandeau en tête d'écran (emplacement `moduleBanners`, D-3) ; droit lu méthode par méthode (`decisionFor`, D-250).
      ['backup.freshness', () => backupFeature.moduleBanners[0]!.render()],
      ['access.catalog', MembersPage],
    ] as [string, Component][]) {
      const status = await openAsOwner();
      expect(status).toMatchObject({ team: true, canManage: true });
      dataFor = (source) => (source.includes('access.status') ? status : source.includes('decisionFor') ? { permission: 'yes', account: status.currentAccount.id } : undefined);
      const loader = loaderOf(method, component);
      const d0 = denials();
      sent.length = 0;
      await switchNotified(louId);
      expect(await outcome(loader), method).toEqual({ code: 'CONFLICT', reason: 'account_changed' });
      expect(sent, method).toEqual([{ method, expected: ownerId }]);
      expect(denials(), method).toEqual(d0);
      // Sans changement de compte : la propriétaire est servie.
      await openAsOwner();
      expect((await outcome(loaderOf(method, component))).value, method).toBeTruthy();
    }
  }, 60_000);

  it('brouillons archivés du Studio : droit lu sous la propriétaire, compte changé — le droit est relu, aucun appel, aucun refus', async () => {
    await openAsOwner();
    dataFor = (source) => (source.includes('isAllowed') ? true : undefined);
    const loader = loaderOf('methods.archivedDrafts', StudioPage);
    const d0 = denials();
    sent.length = 0;
    await switchNotified(louId);
    expect(await outcome(loader)).toEqual({ value: [] });
    expect(sent.map((s) => s.method)).toEqual(['access.status', 'access.myPermissions']);
    expect(denials()).toEqual(d0);
    // Sans changement de compte : la propriétaire lit la liste (vide), par un appel épinglé à son compte.
    await openAsOwner();
    sent.length = 0;
    expect(await outcome(loaderOf('methods.archivedDrafts', StudioPage))).toEqual({ value: [] });
    expect(sent.at(-1)).toEqual({ method: 'methods.archivedDrafts', expected: ownerId });
  }, 60_000);

  it('onglet « Partage » : droit lu sous la propriétaire, compte changé — le droit est relu, aucun appel, aucun refus', async () => {
    const projectId = await newProject();
    const ctx = { project: { id: projectId } };
    await openAsOwner();
    dataFor = (source) => (source.includes('permissionFor') ? 'yes' : undefined);
    const loader = loaderOf('access.projectShares', SharingTab, { ctx });
    const d0 = denials();
    sent.length = 0;
    await switchNotified(louId);
    expect(await outcome(loader)).toEqual({ value: null });
    expect(sent.map((s) => s.method)).toEqual(['access.status', 'access.myPermissions']);
    expect(denials()).toEqual(d0);
    // Sans changement de compte : la propriétaire lit la liste des accès, par un appel épinglé à son compte.
    await openAsOwner();
    sent.length = 0;
    expect(((await outcome(loaderOf('access.projectShares', SharingTab, { ctx }))).value as { projectId: string }).projectId).toBe(projectId);
    expect(sent.at(-1)).toEqual({ method: 'access.projectShares', expected: ownerId });
  }, 60_000);
});
