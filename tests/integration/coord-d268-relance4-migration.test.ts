/**
 * COORD-FUITES-D268, relance 4, point D16 (b) (UC-08) contre le vrai serveur — les autres événements que le module `access`
 * inscrit dans l'historique d'un projet (attribution et retrait d'un rôle de portée « projet ») ne sont pas une activité du
 * projet : comme la trace d'un refus (relance 3), ils ne rendent pas une migration de méthode non annulable. Attendus en dur.
 */
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv | undefined;
afterEach(() => {
  env?.cleanup();
  env = undefined;
});

async function world() {
  env = testEnv();
  const a = env.makeApp();
  await a.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Espace' });
  const alpha = await a.call('projects.create', { name: 'Alpha', methodKey: 'builtin.simple', methodVersion: '1.3.0' });
  await a.call('access.enableTeam', { confirm: true, accountName: 'Marc Petit' });
  const tom = await a.call('access.createAccount', { name: 'Tom' });
  const role = await a.call('access.createRole', { name: 'Lecteur des actions', permissions: [{ grant: { kind: 'nature', nature: 'read' }, scope: { kind: 'type', typeKey: 'action' } }] });
  const rev = async () => (await a.call('projects.get', { id: alpha.id })).project.rev;
  const migrated = await a.call('projects.migrate', { id: alpha.id, rev: await rev(), toVersion: '1.6.0' });
  const projectEvents = () =>
    a
      .requireSession()
      .db.all<{ action: string }>('SELECT action FROM events WHERE project_id = ? AND seq > (SELECT event_seq FROM project_migrations WHERE id = ?) ORDER BY seq', alpha.id, migrated.migration.id)
      .map((e) => e.action);
  const revertible = async () => (await a.call('projects.migrations', { id: alpha.id })).find((m) => m.id === migrated.migration.id)!.revertible;
  return { a, alpha, tom, role, rev, migrated, projectEvents, revertible };
}

const code = (p: Promise<unknown>) => p.then(() => 'OK', (e: { code: string }) => e.code);

describe('COORD-FUITES-D268, relance 4, D16 (b) — une attribution de rôle sur le projet ne rend pas une migration non annulable', () => {
  it('rôle attribué puis retiré sur Alpha après la migration : deux événements dans l’historique du projet, migration toujours annulable, annulation réussie', async () => {
    const w = await world();
    expect(await w.revertible()).toBe(true);
    const assignment = await w.a.call('access.assign', { accountId: w.tom.id, roleId: w.role.id, scope: { kind: 'project', projectId: w.alpha.id } });
    expect(w.projectEvents()).toEqual(['access.assigned']);
    expect(await w.revertible()).toBe(true);
    await w.a.call('access.unassign', { id: assignment.id });
    // Les deux événements sont bien inscrits dans l'historique du projet (sinon l'essai ne prouverait rien).
    expect(w.projectEvents()).toEqual(['access.assigned', 'access.unassigned']);
    expect(await w.revertible()).toBe(true);
    const reverted = await w.a.call('projects.revertMigration', { id: w.alpha.id, rev: await w.rev(), migrationId: w.migrated.migration.id });
    expect(reverted.methodVersion).toBe('1.3.0');
  }, 60_000);

  it('témoin : une vraie modification du projet après l’attribution rend la migration non annulable (inchangé)', async () => {
    const w = await world();
    await w.a.call('access.assign', { accountId: w.tom.id, roleId: w.role.id, scope: { kind: 'project', projectId: w.alpha.id } });
    await w.a.call('items.create', { projectId: w.alpha.id, typeKey: 'action', title: 'Après la migration' });
    expect(await w.revertible()).toBe(false);
    expect(await code(w.a.call('projects.revertMigration', { id: w.alpha.id, rev: await w.rev(), migrationId: w.migrated.migration.id }))).toBe('CONFLICT');
  }, 60_000);
});
