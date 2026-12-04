/**
 * EQUIPE-DROITS, S3a-1b — montage commun des essais d'intégration de la bascule : un poste, mode équipe (modèle :
 * `tests/integration/equipe-droits-s1-indisponible.test.ts`). Nadia administre ; Marc est propriétaire d'Alpha ; Paul, Tom,
 * Zoé ; Sophie est la responsable (N+1) de Paul. Aucun profil n'est encore créable par l'API (S3a-2a) : un profil
 * ordinaire ou illisible est **posé en base**, puis l'espace est rouvert (l'état d'accès se relit à l'ouverture).
 */
import { join } from 'node:path';
import { expect } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { BACKEND_MODULES } from '../../src/backend/modules/registry';
import type { BackendModule } from '../../src/backend/modules/types';
import type { EffectiveCapability } from '../../src/core/contracts/api/access';
import { PosError } from '../../src/core/contracts/errors';
import { testEnv, type TestEnv } from '../helpers/backend';

export const MIGRATION = 'access.0005_profiles';
/** Le logiciel d'avant la bascule, pour les migrations seulement : le module `access` sans `access.0005` (précédent : S0-D6). */
export const MODULES_BEFORE: BackendModule[] = BACKEND_MODULES.map((m) => (m.id === 'access' ? { ...m, migrations: m.migrations.filter((x) => x.id !== MIGRATION) } : m));

export async function refused(p: Promise<unknown>, code = 'FORBIDDEN'): Promise<PosError> {
  try {
    await p;
  } catch (e) {
    expect((e as PosError).code, (e as PosError).message).toBe(code);
    return e as PosError;
  }
  throw new Error(`Refus ${code} attendu`);
}

export function appOf(env: TestEnv, modules: BackendModule[] = BACKEND_MODULES): BackendApp {
  return env.makeApp({
    settingsDir: env.settingsDir,
    appName: 'Project OS',
    appVersion: '0.0.0-test',
    platform: process.platform,
    desktop: false,
    defaultWorkspacesDir: env.workspacesDir,
    defaultUserName: 'Nadia',
    modules,
  });
}

export type Team = Awaited<ReturnType<typeof team>>;

export async function team(modules: BackendModule[] = BACKEND_MODULES) {
  const env = testEnv();
  const directory = join(env.workspacesDir, 'ws');
  let app = appOf(env, modules);
  await app.call('workspace.create', { directory, name: 'Équipe' });
  const admin = (await app.call('access.enableTeam', { confirm: true })).currentAccount!;
  const marc = await app.call('access.createAccount', { name: 'Marc' });
  const sophie = await app.call('access.createAccount', { name: 'Sophie' });
  let paul = await app.call('access.createAccount', { name: 'Paul' });
  const tom = await app.call('access.createAccount', { name: 'Tom' });
  const zoe = await app.call('access.createAccount', { name: 'Zoé' });
  paul = await app.call('access.updateAccount', { id: paul.id, rev: paul.rev, managerId: sophie.id });
  const t = {
    env,
    directory,
    get app() {
      return app;
    },
    admin,
    marc,
    sophie,
    paul,
    tom,
    zoe,
    as: (accountId: string) => app.call('access.selectAccount', { accountId }),
    db: () => app.requireSession().db,
    /** Ferme puis rouvre l'espace (avec un autre logiciel, au besoin) : migrations en attente passées, état d'accès relu. */
    async reopen(next: BackendModule[] = BACKEND_MODULES) {
      await app.call('workspace.close');
      app = appOf(env, next);
      await app.call('workspace.open', { directory });
      await app.call('access.selectAccount', { accountId: admin.id });
    },
    /** Aperçu des droits d'un compte sur un projet (ou l'espace), demandé par l'administratrice : méthode → décision. */
    async effective(accountId: string, projectId?: string): Promise<Map<string, EffectiveCapability['decision']>> {
      await app.call('access.selectAccount', { accountId: admin.id });
      const eff = await app.call('access.effective', projectId ? { accountId, projectId } : { accountId });
      return new Map(eff.capabilities.map((c) => [c.method, c.decision]));
    },
  };
  return t;
}

/** Marc crée Alpha (il en devient propriétaire) et une action. */
export async function alphaOf(t: Team) {
  await t.as(t.marc.id);
  const alpha = await t.app.call('projects.create', { name: 'Alpha', methodKey: 'builtin.simple' });
  const action = await t.app.call('items.create', { projectId: alpha.id, typeKey: 'action', title: 'Action d’Alpha' });
  return { alpha, action };
}

/** Pose en base un rôle qui porte un profil (texte de la colonne tel quel), comme une écriture reçue ou une version plus récente. */
export function insertProfileRole(t: Team, id: string, name: string, profile: string, permissions = '[]'): void {
  t.db().run(
    `INSERT INTO access_roles (id, name, description, permissions, from_preset, created_at, created_by, updated_at, updated_by, rev, profile)
     VALUES (?, ?, '', ?, NULL, '2026-12-02T00:00:00.000Z', 'essai', '2026-12-02T00:00:00.000Z', 'essai', 1, ?)`,
    id,
    name,
    permissions,
    profile,
  );
}

/**
 * S3a-2a — Alpha sur une méthode qui a un type par rubrique utile aux profils d'exemple : « action » (Tâches), « risque »
 * (Risques), « depense » (Budget). L'administratrice publie la méthode ; Marc crée Alpha (il en est propriétaire) et un
 * élément de chaque type. Retour sur le compte de Marc.
 */
export async function rubricsOf(t: Team) {
  await t.as(t.admin.id);
  const draft = await t.app.call('methods.createDraft', { from: { key: 'builtin.simple', version: '1.3.0' }, key: 'test.profils', name: 'Méthode à trois rubriques' });
  const action = draft.definition.objectTypes.find((o) => o.key === 'action')!;
  const definition = {
    ...draft.definition,
    objectTypes: [
      ...draft.definition.objectTypes,
      { ...action, key: 'risque', label: 'Risque', pluralLabel: 'Risques', refPrefix: 'K', traits: ['risk'] },
      { ...action, key: 'depense', label: 'Dépense', pluralLabel: 'Dépenses', refPrefix: 'B', traits: ['cost'] },
    ],
  };
  await t.app.call('methods.updateDraft', { key: draft.key, version: draft.version, definition });
  await t.app.call('methods.publish', { key: draft.key, version: draft.version });
  await t.as(t.marc.id);
  const alpha = await t.app.call('projects.create', { name: 'Alpha', methodKey: draft.key, methodVersion: draft.version });
  const task = await t.app.call('items.create', { projectId: alpha.id, typeKey: 'action', title: 'Tâche d’Alpha' });
  const risk = await t.app.call('items.create', { projectId: alpha.id, typeKey: 'risque', title: 'Risque d’Alpha' });
  const cost = await t.app.call('items.create', { projectId: alpha.id, typeKey: 'depense', title: 'Dépense d’Alpha' });
  return { alpha, task, risk, cost };
}
