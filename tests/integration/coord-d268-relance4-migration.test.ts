/**
 * COORD-FUITES-D268, point D16 (b) (UC-08) contre le vrai serveur — **constat**, pas une correction. Le module `access` inscrit
 * trois sortes d'événements dans l'historique d'un projet : la trace d'un refus (`access_denial`), l'attribution ou le retrait
 * d'un rôle de portée « projet », partage compris (`access_assignment`), et le changement de propriétaire
 * (`access.owner_changed`, sur la fiche du projet). Seule la trace d'un refus est sortie du compte d'activité d'une migration
 * (relance 3) : ce n'est pas un geste. Les deux autres sont des gestes volontaires d'administration : ils rendent la migration
 * non annulable, comme toute activité du projet.
 *
 * Relance 4 : ces essais attendaient l'inverse pour `access_assignment` (correction CH-203). Relance 5 (choix de la
 * coordination, CH-207) : correction retirée — la règle « annulable tant que rien n'a été fait dans le projet » n'est pas une
 * fuite et ne se change pas sans décision du propriétaire (question Q2 de la fiche). Attendus en dur.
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

describe('COORD-FUITES-D268, D16 (b), constat — un geste d’administration des droits sur le projet rend une migration non annulable', () => {
  it('rôle de portée « projet » attribué après la migration : un événement dans l’historique du projet, migration non annulable, annulation refusée', async () => {
    const w = await world();
    expect(await w.revertible()).toBe(true);
    await w.a.call('access.assign', { accountId: w.tom.id, roleId: w.role.id, scope: { kind: 'project', projectId: w.alpha.id } });
    // L'événement est bien inscrit dans l'historique du projet (sinon l'essai ne prouverait rien).
    expect(w.projectEvents()).toEqual(['access.assigned']);
    expect(await w.revertible()).toBe(false);
    expect(await code(w.a.call('projects.revertMigration', { id: w.alpha.id, rev: await w.rev(), migrationId: w.migrated.migration.id }))).toBe('CONFLICT');
  }, 60_000);

  it('projet partagé en lecture après la migration (« Partager un projet ») : même constat', async () => {
    const w = await world();
    await w.a.call('access.shareProject', { projectId: w.alpha.id, accountId: w.tom.id, level: 'read' });
    expect(w.projectEvents()).toEqual(['access.assigned']);
    expect(await w.revertible()).toBe(false);
  }, 60_000);

  it('propriétaire du projet changé après la migration : même constat (`access.owner_changed`)', async () => {
    const w = await world();
    await w.a.call('access.transferProjectOwner', { projectId: w.alpha.id, newOwnerId: w.tom.id, formerAccess: 'write', motif: 'Passage de relais' });
    expect(w.projectEvents()).toContain('access.owner_changed');
    expect(await w.revertible()).toBe(false);
  }, 60_000);

  it('témoin : sans aucun geste après la migration, elle est annulable et l’annulation réussit', async () => {
    const w = await world();
    expect(w.projectEvents()).toEqual([]);
    expect(await w.revertible()).toBe(true);
    const reverted = await w.a.call('projects.revertMigration', { id: w.alpha.id, rev: await w.rev(), migrationId: w.migrated.migration.id });
    expect(reverted.methodVersion).toBe('1.3.0');
  }, 60_000);
});
