/**
 * COORD-FUITES-D268, relance 3, point « Migration » (UC-08) contre le vrai serveur — un refus d'accès inscrit dans l'historique du
 * projet (trace d'un refus, rendu neutre ou non) n'est pas une activité du projet : il ne rend pas une migration de méthode
 * non annulable. Sinon tout compte de l'espace, même sans droit sur le projet, empêcherait l'annulation par un simple appel refusé.
 * Attendus écrits en dur.
 */
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { AccessPermission } from '../../src/core/contracts/api/access';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv | undefined;
afterEach(() => {
  env?.cleanup();
  env = undefined;
});

const WS = { kind: 'workspace' } as const;

async function world() {
  env = testEnv();
  const a = env.makeApp();
  await a.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Espace' });
  const alpha = await a.call('projects.create', { name: 'Alpha', methodKey: 'builtin.simple', methodVersion: '1.3.0' });
  const action = await a.call('items.create', { projectId: alpha.id, typeKey: 'action', title: 'Visible' });
  const decision = await a.call('items.create', { projectId: alpha.id, typeKey: 'decision', title: 'Décision cachée' });
  const admin = (await a.call('access.enableTeam', { confirm: true, accountName: 'Marc Petit' })).currentAccount!;
  const as = (accountId: string) => a.call('access.selectAccount', { accountId });
  const member = async (name: string, permissions: AccessPermission[]) => {
    await as(admin.id);
    const acc = await a.call('access.createAccount', { name });
    const r = await a.call('access.createRole', { name: `Rôle de ${name}`, permissions });
    await a.call('access.assign', { accountId: acc.id, roleId: r.id, scope: WS });
    return acc;
  };
  // Tom liste Alpha et n'y lit que les actions.
  const tom = await member('Tom', [{ grant: { kind: 'capability', method: 'projects.list' }, scope: WS }, { grant: { kind: 'capability', method: 'projects.get' }, scope: WS }, { grant: { kind: 'nature', nature: 'read' }, scope: { kind: 'type', typeKey: 'action', projectId: alpha.id } }]);
  await as(admin.id);
  const rev = async () => (await a.call('projects.get', { id: alpha.id })).project.rev;
  const migrated = await a.call('projects.migrate', { id: alpha.id, rev: await rev(), toVersion: '1.6.0' });
  const projectDenials = () => a.requireSession().db.get<{ n: number }>("SELECT COUNT(*) AS n FROM events WHERE project_id = ? AND action = 'access.denied'", alpha.id)!.n;
  const revertible = async () => (await a.call('projects.migrations', { id: alpha.id })).find((m) => m.id === migrated.migration.id)!.revertible;
  return { a, alpha, action, decision, admin, tom, as, rev, migrated, projectDenials, revertible };
}

const code = (p: Promise<unknown>) => p.then(() => 'OK', (e: { code: string }) => e.code);

describe('COORD-FUITES-D268, relance 3 — un refus d’accès ne rend pas une migration non annulable', () => {
  it('refus rendu neutre (élément non lu) puis refus ordinaire (écriture) de Tom sur Alpha : la migration reste annulable, et son annulation réussit', async () => {
    const w = await world();
    expect(await w.revertible()).toBe(true);
    await w.as(w.tom.id);
    expect(await code(w.a.call('items.get', { id: w.decision.id }))).toBe('FORBIDDEN');
    expect(await code(w.a.call('items.update', { id: w.action.id, rev: w.action.rev, title: 'Refusé' }))).toBe('FORBIDDEN');
    // Les deux refus sont bien inscrits dans l'historique du projet (sinon l'essai ne prouverait rien).
    expect(w.projectDenials()).toBe(2);
    await w.as(w.admin.id);
    expect(await w.revertible()).toBe(true);
    const reverted = await w.a.call('projects.revertMigration', { id: w.alpha.id, rev: await w.rev(), migrationId: w.migrated.migration.id });
    expect(reverted.methodVersion).toBe('1.3.0');
  }, 60_000);

  it('témoin : une vraie modification du projet après la migration la rend non annulable (inchangé)', async () => {
    const w = await world();
    await w.a.call('items.create', { projectId: w.alpha.id, typeKey: 'action', title: 'Après la migration' });
    expect(await w.revertible()).toBe(false);
    expect(await code(w.a.call('projects.revertMigration', { id: w.alpha.id, rev: await w.rev(), migrationId: w.migrated.migration.id }))).toBe('CONFLICT');
  }, 60_000);
});
