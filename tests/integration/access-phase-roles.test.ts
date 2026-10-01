/**
 * QA-06 et MC13-Q-2 (ADR-R7) : `phases.assignRole` au catalogue d'accès — écriture sur le projet, accordée au
 * responsable de projet attribué sur ce projet seulement, refusée au contributeur ; la vue des droits
 * (`access.myPermissions`) dit la même chose que la décision réelle de l'appel.
 */
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { phasesMethod } from '../../src/core/methods/builtin';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
afterEach(() => env.cleanup());

const method: MethodDefinition = (() => {
  const d = structuredClone(phasesMethod);
  return { ...d, key: 'exemple.roles', version: '1.0.0', name: 'Méthode à rôles (exemple)', projectRoles: [{ key: 'sponsor', label: 'Sponsor' }] };
})();

describe('QA-06 : phases.assignRole (ADR-R7)', () => {
  it('responsable du projet : attribue sur ce projet, refusé ailleurs ; contributeur refusé ; vue des droits = décision', async () => {
    env = testEnv();
    const app = env.makeApp();
    await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'WS' });
    await app.call('methods.importDefinition', { definition: method });
    const alpha = await app.call('projects.create', { name: 'Alpha', methodKey: 'exemple.roles', methodVersion: '1.0.0' });
    const beta = await app.call('projects.create', { name: 'Beta', methodKey: 'exemple.roles', methodVersion: '1.0.0' });
    const owner = (await app.call('access.enableTeam', { confirm: true })).currentAccount!;
    const lou = await app.call('access.createAccount', { name: 'Lou' });
    const zoe = await app.call('access.createAccount', { name: 'Zoé' });
    const manager = await app.call('access.createRole', { name: 'Responsable', fromPreset: 'responsable-projet' });
    const contributor = await app.call('access.createRole', { name: 'Contributeur', fromPreset: 'contributeur' });
    await app.call('access.assign', { accountId: lou.id, roleId: manager.id, scope: { kind: 'project', projectId: alpha.id } });
    await app.call('access.assign', { accountId: zoe.id, roleId: contributor.id, scope: { kind: 'project', projectId: alpha.id } });

    const view = async (projectId: string) => (await app.call('access.myPermissions', { projectId })).capabilities.find((c) => c.method === 'phases.assignRole')!;
    await app.call('access.selectAccount', { accountId: lou.id });
    expect(await view(alpha.id)).toMatchObject({ status: 'precise', nature: 'write', decision: 'granted' });
    const o = await app.call('phases.assignRole', { projectId: alpha.id, roleKey: 'sponsor', person: 'Dominique Durand' });
    expect(o.roles?.find((r) => r.key === 'sponsor')?.person).toBe('Dominique Durand');
    expect((await view(beta.id)).decision).not.toBe('granted');
    await expect(app.call('phases.assignRole', { projectId: beta.id, roleKey: 'sponsor', person: 'X' })).rejects.toMatchObject({ code: 'FORBIDDEN' });

    await app.call('access.selectAccount', { accountId: zoe.id });
    expect((await view(alpha.id)).decision).toBe('denied');
    await expect(app.call('phases.assignRole', { projectId: alpha.id, roleKey: 'sponsor', person: 'Y' })).rejects.toMatchObject({ code: 'FORBIDDEN' });
    await app.call('access.selectAccount', { accountId: owner.id });
  });
});
