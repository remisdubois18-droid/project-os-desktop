/**
 * EQUIPE-DROITS, G0 — sur les API réelles : l'accès personnalisé est au contrat, pas encore construit. Le propriétaire
 * d'un projet qui le demande reçoit `UNSUPPORTED` et rien n'est écrit ; Lecture et Modification marchent comme avant ; un
 * compte qui ne gère pas la liste des accès reste refusé par le contrôle d'accès, avant le gestionnaire.
 */
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';

import { BACKEND_MODULES } from '../../src/backend/modules/registry';
import type { AccessGrid } from '../../src/core/contracts/api/access';
import { PosError } from '../../src/core/contracts/errors';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
afterEach(() => env?.cleanup());

const PAUL: AccessGrid = { format: 'project-os/access-grid', version: 1, cells: { actions: 'view', budget: 'edit', temps: 'validate' } };

async function refused(p: Promise<unknown>, code: string): Promise<PosError> {
  try {
    await p;
  } catch (e) {
    expect((e as PosError).code).toBe(code);
    return e as PosError;
  }
  throw new Error(`Refus ${code} attendu`);
}

describe('G0 : accès personnalisé déclaré, pas encore disponible', () => {
  it('Marc, propriétaire d’Alpha : `custom` répond UNSUPPORTED sans rien écrire ; Lecture et Modification inchangées ; Tom reste refusé', async () => {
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
    await app.call('access.selectAccount', { accountId: marc.id });
    const alpha = await app.call('projects.create', { name: 'Alpha', methodKey: 'builtin.simple' });
    await app.call('access.shareProject', { projectId: alpha.id, accountId: tom.id, level: 'read' });
    const before = await app.call('access.projectShares', { projectId: alpha.id });

    const e = await refused(app.call('access.shareProject', { projectId: alpha.id, accountId: paul.id, level: 'custom', grid: PAUL }), 'UNSUPPORTED');
    expect(e.message).toBe('L’accès personnalisé (grille des droits) n’est pas encore disponible dans cette version.');
    // Un compte qui a déjà Lecture n'est pas touché par la demande refusée.
    await refused(app.call('access.shareProject', { projectId: alpha.id, accountId: tom.id, level: 'custom', grid: PAUL }), 'UNSUPPORTED');
    expect(await app.call('access.projectShares', { projectId: alpha.id })).toEqual(before);
    expect(before.gridShares).toBeUndefined();

    // Le schéma refuse avant le gestionnaire : grille absente, grille avec Lecture, sujet inconnu.
    await refused(app.call('access.shareProject', { projectId: alpha.id, accountId: paul.id, level: 'custom' } as never), 'VALIDATION');
    await refused(app.call('access.shareProject', { projectId: alpha.id, accountId: paul.id, level: 'read', grid: PAUL } as never), 'VALIDATION');
    await refused(app.call('access.shareProject', { projectId: alpha.id, accountId: paul.id, level: 'custom', grid: { ...PAUL, cells: { comptes: 'edit' } } } as never), 'VALIDATION');

    // Le partage simple marche comme avant.
    const after = await app.call('access.shareProject', { projectId: alpha.id, accountId: paul.id, level: 'write' });
    expect(after.shares.map((s) => [s.name, s.level]).sort()).toEqual([['Marc', 'owner'], ['Paul', 'write'], ['Tom', 'read']]);

    // Tom (Lecture) ne gère pas la liste : refus du contrôle d'accès, pas « indisponible ».
    await app.call('access.selectAccount', { accountId: tom.id });
    await refused(app.call('access.shareProject', { projectId: alpha.id, accountId: paul.id, level: 'custom', grid: PAUL }), 'FORBIDDEN');
    await app.call('access.selectAccount', { accountId: admin.id });
    expect((await app.call('access.assignments')).every((a) => a.grid === undefined)).toBe(true);
  });
});
