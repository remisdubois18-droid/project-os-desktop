/**
 * EQUIPE-DROITS, S1 puis S3a-2a — sur les API réelles. S1 avait déclaré les profils de droits (D-275) au contrat sans les
 * construire : créer un profil, changer un réglage, donner un profil répondaient `UNSUPPORTED`. **S3a-2a lève ce refus**
 * (point 1 de sa consigne) : cet essai, qui le figeait, fige maintenant que les mêmes appels aboutissent, que les refus du
 * schéma tiennent, que Lecture, Modification et le retrait marchent comme avant, et qu'un compte qui ne gère pas la liste
 * des accès reste refusé avant le service. Le détail des profils est dans `equipe-droits-s3a-profils.test.ts`.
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

describe('S1, repris par S3a-2a : profils déclarés, maintenant disponibles', () => {
  it('administrateur : crée un profil ; Marc le donne sur Alpha ; un rôle d’avant ne reçoit pas de réglage ; refus du schéma inchangés ; Tom refusé avant', async () => {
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

    // Administrateur. Avant S3a-2a : `UNSUPPORTED`, aucun rôle écrit. Depuis : le profil est créé, permissions vides.
    const rolesBefore = await app.call('access.roles', {});
    const contributeur = await app.call('access.createRole', { name: 'Contributeur', profile: CONTRIBUTEUR });
    expect(contributeur.profile).toEqual(CONTRIBUTEUR);
    expect(contributeur.permissions).toEqual([]);
    // Un réglage ne se pose pas sur un rôle d'avant (refus croisé du contrat) : avant S3a-2a `UNSUPPORTED`, depuis `VALIDATION`.
    const role = await app.call('access.createRole', { name: 'Rôle d’avant', permissions: [] });
    let e = await refused(app.call('access.updateRole', { id: role.id, rev: role.rev, profile: CONTRIBUTEUR }), 'VALIDATION');
    expect(e.message).not.toBe(NOT_YET);
    const rolesAfter = await app.call('access.roles', {});
    expect(rolesAfter.length).toBe(rolesBefore.length + 2);
    expect(rolesAfter.find((r) => r.id === role.id)).toEqual(role);
    // Rôles qui portent un profil : les trois rôles système (profil de base, S3a-1b) et le profil créé — aucun autre.
    expect(rolesAfter.filter((r) => r.profile !== undefined).map((r) => r.id).sort()).toEqual([contributeur.id, 'systeme-lecture', 'systeme-modification', 'systeme-suppression'].sort());
    // Le schéma refuse avant le gestionnaire : profil avec des permissions, rubrique inconnue.
    await refused(app.call('access.createRole', { name: 'Mélange', profile: CONTRIBUTEUR, permissions: [] } as never), 'VALIDATION');
    await refused(app.call('access.createRole', { name: 'Inconnu', profile: { ...CONTRIBUTEUR, cells: { actions: 'edit' } } } as never), 'VALIDATION');
    expect(admin.id).toBeTruthy();

    // Marc, propriétaire d'Alpha : un rôle d'avant ne se donne pas comme un profil ; un profil se donne ; Lecture et Modification inchangées.
    await app.call('access.selectAccount', { accountId: marc.id });
    const alpha = await app.call('projects.create', { name: 'Alpha', methodKey: 'builtin.simple' });
    await app.call('access.shareProject', { projectId: alpha.id, accountId: tom.id, level: 'read' });
    const before = await app.call('access.projectShares', { projectId: alpha.id });
    e = await refused(app.call('access.shareProject', { projectId: alpha.id, accountId: paul.id, level: 'profile', profileId: role.id }), 'VALIDATION');
    expect(e.message).not.toBe(NOT_YET);
    await refused(app.call('access.shareProject', { projectId: alpha.id, accountId: tom.id, level: 'profile', profileId: role.id }), 'VALIDATION');
    expect(await app.call('access.projectShares', { projectId: alpha.id })).toEqual(before);
    await refused(app.call('access.shareProject', { projectId: alpha.id, accountId: paul.id, level: 'profile' } as never), 'VALIDATION');
    await app.call('access.shareProject', { projectId: alpha.id, accountId: paul.id, level: 'profile', profileId: contributeur.id });
    const after = await app.call('access.shareProject', { projectId: alpha.id, accountId: paul.id, level: 'write' });
    expect(after.shares.map((s) => [s.accountId, s.level])).toEqual(expect.arrayContaining([[tom.id, 'read'], [paul.id, 'write']]));

    // Tom, en Lecture, ne gère pas la liste des accès : refusé par le contrôle d'accès, pas par le gestionnaire.
    await app.call('access.selectAccount', { accountId: tom.id });
    e = await refused(app.call('access.shareProject', { projectId: alpha.id, accountId: paul.id, level: 'profile', profileId: contributeur.id }), 'FORBIDDEN');
    expect(e.message).not.toBe(NOT_YET);
  });
});
