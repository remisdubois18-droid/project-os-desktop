/**
 * Outils communs des essais de la règle d'usage des connexions (tranche CF0 de la fiche `connecteurs-familles` §2.18) :
 * application réelle, serveur WebDAV simulé local qui enregistre chaque requête, accès à la base de la session pour
 * ranger une connexion sous une forme que la version ne traite pas (comme le ferait une version plus récente ou une copie
 * restaurée), et contrôle « refusée partout, 0 requête, fichier intact ; lire, le secret (`setSecret`, `clearSecret`),
 * les synchronisations (`syncs`, `getSync`) et le retrait restent permis ».
 * Partagé par `connectors-usage-guard.test.ts`, `connectors-usage-guard-catalogue.test.ts` (règle 5) et les quatre fichiers
 * par genre (`-carddav`, `-ldap`, `-feed`, `-git`), que leurs tranches inversent chacune de leur côté sans toucher ce fichier.
 * Option `rest` (tranche CF1a) : démarre aussi le serveur REST simulé (profil générique) à côté du serveur WebDAV, le rend
 * en `g.rest`, le remet à zéro avant chaque essai, et `expectRefusedEverywhere` exige alors aussi son journal vide. Sans
 * elle, rien ne change pour les fichiers qui l'emploient (`connectors-rest.test.ts` l'emploie).
 * Option `secrets` (tranche CF-Ta) : coffre racine du poste donné à l'application (`BackendAppOptions.secrets`), créé avant
 * chaque essai ; `g.secrets` est toujours la vue du coffre du module `connectors` (clés `connectors/…`).
 */
import { afterAll, afterEach, beforeAll, beforeEach, expect } from 'vitest';
import { join } from 'node:path';
import type { BackendApp } from '../../src/backend/app/backend-app';
import type { SecretStore } from '../../src/backend/app/secrets';
import { BACKEND_MODULES } from '../../src/backend/modules/registry';
import { ConnectorService } from '../../src/backend/modules/connectors/service';
import type { UsageContext } from '../../src/backend/modules/connectors/usable';
import type { BackendModule, ModuleContext } from '../../src/backend/modules/types';
import type { SpreadsheetConfig } from '../../src/core/contracts/api/connectors';
import { CSV_BOM, csvLines } from '../../src/core/domain/csv';
import { startSimulatedWebdav, type SimulatedWebdav } from '../helpers/simulated/webdav-server';
import { startSimulatedRest, type SimulatedRest } from '../helpers/simulated/rest-server';
import { testEnv, type TestEnv } from '../helpers/backend';

export const PASSWORD = 'mot-de-passe-application-SIMULE';
export const PATH = '/dav/equipe/suivi.csv';

/** Correspondances d'une source entrante plausible : tous les maîtres « la source ». */
export const SOURCE_CONFIG: SpreadsheetConfig = {
  typeKey: 'action',
  idColumn: 'Référence',
  fields: [
    { target: 'title', column: 'Titre', master: 'file' },
    { target: 'state', column: 'Statut', master: 'file' },
  ],
};

export interface GuardEnv {
  dav: SimulatedWebdav;
  /** Serveur REST simulé (option `rest`), sinon absent. */
  rest?: SimulatedRest;
  env: TestEnv;
  app: BackendApp;
  /** Contexte du module `connectors` (accès à la base de la session). */
  context: ModuleContext;
  /** Vue du coffre du module `connectors` (clés `connectors/…`), celle que reçoit son service. */
  secrets: SecretStore;
  projectId: string;
}

/**
 * Module `connectors` dont le service reçoit l'accès `usage` au catalogue (paramètre du constructeur de
 * `ConnectorService`) : avant chaque appel, le service est rangé dans la session sous la clé qu'utilise le module
 * (`'connectors'`, `index.ts`), si bien que les gestionnaires d'origine reçoivent celui-ci. Si la clé changeait, les
 * essais qui s'en servent tomberaient (le contexte ne serait plus appliqué), jamais silencieusement verts.
 */
function withUsage(m: BackendModule, usage: UsageContext): BackendModule {
  return {
    ...m,
    createHandlers: (ctx) => {
      const handlers = m.createHandlers!(ctx) as Record<string, (p: unknown) => unknown>;
      return Object.fromEntries(
        Object.entries(handlers).map(([method, fn]) => [
          method,
          (p: unknown) => {
            if (method !== 'connectors.catalog') ctx.requireSession().service('connectors', (x) => new ConnectorService(x, ctx.secrets, usage));
            return fn(p);
          },
        ]),
      ) as ReturnType<NonNullable<BackendModule['createHandlers']>>;
    },
  };
}

/**
 * Inscrit les crochets de l'essai et rend l'environnement courant (serveur commun, espace neuf à chaque essai).
 * `usage` : accès de la règle d'usage au catalogue, à la place de celui de la version (`usageContextFor(session)`).
 * `rest` : serveur REST simulé démarré aussi (`g.rest`).
 * `secrets` : coffre racine du poste, créé avant chaque essai (sinon celui de l'application d'essai, en mémoire).
 */
export function useGuardEnvironment(options: { usage?: UsageContext; rest?: boolean; secrets?: () => SecretStore } = {}): GuardEnv {
  const g = {} as GuardEnv;
  const contexts = new Map<string, ModuleContext>();
  beforeAll(async () => {
    g.dav = await startSimulatedWebdav();
    if (options.rest) g.rest = await startSimulatedRest();
  });
  afterAll(async () => {
    await g.dav.close();
    await g.rest?.close();
  });
  beforeEach(async () => {
    g.dav.files.clear();
    g.dav.log.length = 0;
    g.dav.set({ auth: `basic:alice:${PASSWORD}`, failNext: {}, delayMs: 0, noEtag: false, redirect: false, slowBodyMs: 0, hooks: {} });
    g.rest?.reset();
    g.env = testEnv();
    contexts.clear();
    g.app = g.env.makeApp({
      ...(options.secrets ? { secrets: options.secrets() } : {}),
      modules: BACKEND_MODULES.map((m) => (options.usage && m.id === 'connectors' ? withUsage(m, options.usage) : m)).map((m) =>
        m.createHandlers ? { ...m, createHandlers: (ctx) => (contexts.set(m.id, ctx), m.createHandlers!(ctx)) } : m,
      ),
    });
    await g.app.call('workspace.create', { directory: join(g.env.workspacesDir, 'ws'), name: 'Essai de la règle d’usage' });
    g.context = contexts.get('connectors')!;
    g.secrets = g.context.secrets;
    g.projectId = (await g.app.call('projects.create', { name: 'Projet fictif', methodKey: 'builtin.simple' })).id;
  });
  afterEach(() => g.env.cleanup());
  return g;
}

/**
 * Connexion WebDAV ordinaire (tableur), secret enregistré et fichier présent sur le serveur : à la tête, une forme
 * nouvelle rangée sur elle serait lue comme ce fichier (`GET`), jamais bloquée faute de secret.
 */
export async function webdavConnection(g: GuardEnv): Promise<string> {
  g.dav.put(PATH, CSV_BOM + csvLines([['Référence', 'Titre', 'Statut'], ['', 'Ligne distante', '']]));
  const c = await g.app.call('connectors.create', {
    projectId: g.projectId,
    kind: 'spreadsheet',
    label: 'Suivi sur le serveur',
    remote: { kind: 'webdav', url: `${g.dav.url}${PATH}`, auth: 'basic', username: 'alice' },
    spreadsheet: { ...SOURCE_CONFIG, fields: SOURCE_CONFIG.fields.map((f) => ({ ...f, master: 'project' as const })) },
  });
  await g.app.call('connectors.setSecret', { id: c.id, secret: PASSWORD });
  return c.id;
}

/** Range une forme dans la base, telle quelle (JSON jamais validé à la lecture), sans passer par le service. */
export function storeForm(g: GuardEnv, id: string, form: { remote?: (r: Record<string, unknown>) => Record<string, unknown>; config?: (c: Record<string, unknown>) => Record<string, unknown> }): void {
  const db = g.context.requireSession().db;
  const row = db.get<{ remote: string | null; config: string }>('SELECT remote, config FROM connector_connections WHERE id = ?', id)!;
  if (form.remote) db.run('UPDATE connector_connections SET remote = ? WHERE id = ?', JSON.stringify(form.remote(JSON.parse(row.remote ?? '{}') as Record<string, unknown>)), id);
  if (form.config) db.run('UPDATE connector_connections SET config = ? WHERE id = ?', JSON.stringify(form.config(JSON.parse(row.config) as Record<string, unknown>)), id);
}

/** Source entrante plausible d'un genre donné, rangée sur une connexion WebDAV existante. */
export function storeSource(g: GuardEnv, id: string, kind: string, extra: Record<string, unknown> = {}): void {
  storeForm(g, id, {
    remote: (r) => ({ ...r, kind, ...extra }),
    config: (c) => ({ spreadsheet: { ...(c.spreadsheet as object), fields: SOURCE_CONFIG.fields, direction: 'incoming' } }),
  });
}

/**
 * Refus partout, avant toute requête : test, analyse, application, exécution par politique, réglage de la politique,
 * modification d'un simple libellé ; aucune requête reçue par le serveur, fichier distant intact. Lire (liste, détail,
 * historique, détail d'une synchronisation passée), effacer et enregistrer le secret, et retirer restent permis (§2.18),
 * sans aucune requête. `syncId` : synchronisation faite avant que la forme ne soit rangée ; sans elle, l'historique est vide.
 */
export async function expectRefusedEverywhere(g: GuardEnv, id: string, motive: RegExp, opts: { syncId?: string } = {}): Promise<void> {
  const before = new Map(g.dav.files);
  const label = (await g.app.call('connectors.get', { id })).label;
  g.dav.log.length = 0;
  if (g.rest) g.rest.log.length = 0;
  const refused = { code: 'VALIDATION', message: expect.stringMatching(motive) };
  const rev = () => g.app.call('connectors.get', { id }).then((c) => c.rev);
  await expect(g.app.call('connectors.testRemote', { id }), 'test').rejects.toMatchObject(refused);
  await expect(g.app.call('connectors.analyse', { id }), 'analyse').rejects.toMatchObject(refused);
  await expect(g.app.call('connectors.apply', { id, fingerprint: 'empreinte-quelconque' }), 'application').rejects.toMatchObject(refused);
  await expect(g.app.call('connectors.run', { id }), 'exécution par politique').rejects.toMatchObject(refused);
  await expect(g.app.call('connectors.setPolicy', { id, rev: await rev(), policy: { mode: 'confirm' } }), 'politique').rejects.toMatchObject(refused);
  await expect(g.app.call('connectors.update', { id, rev: await rev(), label: 'Nouveau nom' }), 'modification d’un libellé').rejects.toMatchObject(refused);
  expect(g.dav.log.map((l) => `${l.method} ${l.path}`), 'aucune requête').toEqual([]);
  if (g.rest) expect(g.rest.log.map((l) => `${l.method} ${l.path}`), 'aucune requête REST').toEqual([]);
  expect(g.dav.files, 'fichier distant intact').toEqual(before);
  // Lire et retirer une connexion inutilisable restent permis.
  expect((await g.app.call('connectors.get', { id })).label, 'libellé inchangé').toBe(label);
  expect((await g.app.call('connectors.list', { projectId: g.projectId })).map((c) => c.id)).toContain(id);
  if (opts.syncId) {
    expect((await g.app.call('connectors.syncs', { connectionId: id })).map((s) => s.id), 'historique').toEqual([opts.syncId]);
    expect(await g.app.call('connectors.getSync', { id: opts.syncId }), 'détail d’une synchronisation').toMatchObject({ id: opts.syncId, connectionId: id });
  } else expect(await g.app.call('connectors.syncs', { connectionId: id })).toEqual([]);
  expect((await g.app.call('connectors.clearSecret', { id })).hasSecret, 'secret effacé').toBe(false);
  expect((await g.app.call('connectors.setSecret', { id, secret: PASSWORD })).hasSecret, 'secret enregistré').toBe(true);
  await expect(g.app.call('connectors.testRemote', { id }), 'toujours refusée, secret enregistré de nouveau').rejects.toMatchObject(refused);
  expect(g.dav.log, 'aucune requête pour lire ni pour le secret').toEqual([]);
  if (g.rest) expect(g.rest.log, 'aucune requête REST pour lire ni pour le secret').toEqual([]);
  const archived = await g.app.call('connectors.archive', { id, rev: await rev(), reason: 'Forme non traitée par cette version' });
  expect(archived.archivedAt).not.toBeNull();
  expect(g.dav.log, 'aucune requête, retrait compris').toEqual([]);
  if (g.rest) expect(g.rest.log, 'aucune requête REST, retrait compris').toEqual([]);
}
