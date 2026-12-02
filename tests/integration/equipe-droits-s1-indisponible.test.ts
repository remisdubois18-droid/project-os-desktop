/**
 * EQUIPE-DROITS, S1 — sur les API réelles : les profils de droits (D-275) sont au contrat, pas encore construits. Créer un
 * profil, changer le réglage d'un rôle, donner un profil sur un projet : `UNSUPPORTED`, rien n'est écrit. Lecture,
 * Modification et le retrait marchent comme avant ; un compte qui ne gère pas la liste des accès reste refusé avant le
 * gestionnaire.
 */
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';

import { BACKEND_MODULES } from '../../src/backend/modules/registry';
import type { AccessProfile } from '../../src/core/contracts/api/access';
import { PosError } from '../../src/core/contracts/errors';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
afterEach(() => env?.cleanup());

const CONTRIBUTEUR: AccessProfile = { format: 'project-os/access-profile', version: 1, cells: { taches: 'edit', risques: 'edit' } };
const NOT_YET = 'Les profils de droits ne sont pas encore disponibles dans cette version.';

async function refused(p: Promise<unknown>, code: string): Promise<PosError> {
  try {
    await p;
  } catch (e) {
    expect((e as PosError).code).toBe(code);
    return e as PosError;
  }
  throw new Error(`Refus ${code} attendu`);
}

describe('S1 : profils déclarés, pas encore disponibles', () => {
  it('administrateur et Marc : profil refusé UNSUPPORTED sans rien écrire ; rôles et partages d’avant inchangés ; Tom refusé avant', async () => {
    env = testEnv();
    const app = env.makeApp({
      settingsDir: env.settingsDir,
      appName: 'Project OS',
      appVersion: '0.0.0-test',
      platform: process.platform,
      desktop: false,
      defaultWorkspacesDir: env.workspacesDir,
      defaultUserName: 'Nadia',
      modules: BACKEND_MODULES,
    });
    await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Équipe' });
    const admin = (await app.call('access.enableTeam', { confirm: true })).currentAccount!;
    const marc = await app.call('access.createAccount', { name: 'Marc' });
    const paul = await app.call('access.createAccount', { name: 'Paul' });
    const tom = await app.call('access.createAccount', { name: 'Tom' });

    // Administrateur : créer un profil, ou poser un réglage sur un rôle existant, est refusé ; aucun rôle n'est écrit.
    const rolesBefore = await app.call('access.roles', {});
    let e = await refused(app.call('access.createRole', { name: 'Contributeur', profile: CONTRIBUTEUR }), 'UNSUPPORTED');
    expect(e.message).toBe(NOT_YET);
    const role = await app.call('access.createRole', { name: 'Rôle d’avant', permissions: [] });
    e = await refused(app.call('access.updateRole', { id: role.id, rev: role.rev, profile: CONTRIBUTEUR }), 'UNSUPPORTED');
    expect(e.message).toBe(NOT_YET);
    const rolesAfter = await app.call('access.roles', {});
    expect(rolesAfter.length).toBe(rolesBefore.length + 1);
    expect(rolesAfter.find((r) => r.id === role.id)).toEqual(role);
    expect(rolesAfter.some((r) => r.name === 'Contributeur')).toBe(false);
    // S3a-1b : `access.roles` sert le profil de base des trois rôles système (avant : aucun rôle ne portait `profile`).
    // Aucun autre rôle n'en porte : créer un profil reste refusé jusqu'à S3a-2a.
    expect(rolesAfter.filter((r) => r.profile !== undefined).map((r) => r.id).sort()).toEqual(['systeme-lecture', 'systeme-modification', 'systeme-suppression']);
    // Le schéma refuse avant le gestionnaire : profil avec des permissions, rubrique inconnue.
    await refused(app.call('access.createRole', { name: 'Mélange', profile: CONTRIBUTEUR, permissions: [] } as never), 'VALIDATION');
    await refused(app.call('access.createRole', { name: 'Inconnu', profile: { ...CONTRIBUTEUR, cells: { actions: 'edit' } } } as never), 'VALIDATION');
    expect(admin.id).toBeTruthy();

    // Marc, propriétaire d'Alpha : donner un profil est refusé ; Lecture et Modification inchangées.
    await app.call('access.selectAccount', { accountId: marc.id });
    const alpha = await app.call('projects.create', { name: 'Alpha', methodKey: 'builtin.simple' });
    await app.call('access.shareProject', { projectId: alpha.id, accountId: tom.id, level: 'read' });
    const before = await app.call('access.projectShares', { projectId: alpha.id });
    e = await refused(app.call('access.shareProject', { projectId: alpha.id, accountId: paul.id, level: 'profile', profileId: role.id }), 'UNSUPPORTED');
    expect(e.message).toBe(NOT_YET);
    await refused(app.call('access.shareProject', { projectId: alpha.id, accountId: tom.id, level: 'profile', profileId: role.id }), 'UNSUPPORTED');
    expect(await app.call('access.projectShares', { projectId: alpha.id })).toEqual(before);
    expect(before.profileShares).toBeUndefined();
    expect(before.profiles).toBeUndefined();
    await refused(app.call('access.shareProject', { projectId: alpha.id, accountId: paul.id, level: 'profile' } as never), 'VALIDATION');
    const after = await app.call('access.shareProject', { projectId: alpha.id, accountId: paul.id, level: 'write' });
    expect(after.shares.map((s) => [s.accountId, s.level])).toEqual(expect.arrayContaining([[tom.id, 'read'], [paul.id, 'write']]));

    // Tom, en Lecture, ne gère pas la liste des accès : refusé par le contrôle d'accès, pas par le gestionnaire.
    await app.call('access.selectAccount', { accountId: tom.id });
    e = await refused(app.call('access.shareProject', { projectId: alpha.id, accountId: paul.id, level: 'profile', profileId: role.id }), 'FORBIDDEN');
    expect(e.message).not.toBe(NOT_YET);
  });
});
