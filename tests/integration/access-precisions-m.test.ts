/**
 * Précisions des capacités des méthodes de M (mission 2 de K, demande M-2, RC-03) : `providers.*` et `connectors.*`
 * sortent de la règle par défaut ; lectures et usages à la portée du projet, réglages en administration.
 */
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { ACCESS_RULES } from '../../src/backend/modules/access/service';
import type { AccessPermission } from '../../src/core/contracts/api/access';
import { PosError } from '../../src/core/contracts/errors';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
afterEach(() => env?.cleanup());

const WS = { kind: 'workspace' } as const;
const code = (p: Promise<unknown>) => p.then(() => 'OK').catch((e: PosError) => e.code);

describe('précisions des méthodes de M', () => {
  it('natures et portées demandées par M-2 ; plus aucune méthode de M sous la règle par défaut', () => {
    const m = [...ACCESS_RULES.values()].filter((r) => r.module === 'providers' || ['connectors.catalog', 'connectors.setSecret', 'connectors.clearSecret', 'connectors.setPolicy', 'connectors.testRemote', 'connectors.run'].includes(r.method));
    expect(m.length).toBe(20);
    expect(m.filter((r) => r.status === 'default').map((r) => r.method)).toEqual([]);
    const at = (method: string) => ACCESS_RULES.get(method)!;
    for (const method of ['providers.create', 'providers.update', 'providers.archive', 'providers.setKey', 'providers.enable', 'connectors.setPolicy', 'connectors.setSecret']) expect(at(method).nature, method).toBe('admin');
    for (const method of ['providers.catalog', 'connectors.catalog']) expect(at(method).nature, method).toBe('read');
    expect(at('providers.preview').target).toEqual({ kind: 'project', param: 'projectId' });
    expect(at('providers.run').target).toEqual({ kind: 'project', param: 'projectId' });
    expect(at('connectors.run').target).toEqual({ kind: 'entity', param: 'id' });
  });

  it('sur les API réelles : lecture d’Alpha → demandes d’Alpha seulement ; configurer un fournisseur exige l’administration', async () => {
    env = testEnv();
    const app = env.makeApp();
    await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Équipe' });
    const alpha = await app.call('projects.create', { name: 'Alpha', methodKey: 'builtin.simple' });
    const beta = await app.call('projects.create', { name: 'Bêta', methodKey: 'builtin.simple' });
    const owner = (await app.call('access.enableTeam', { confirm: true })).currentAccount!;
    const lou = await app.call('access.createAccount', { name: 'Lou' });
    const role = await app.call('access.createRole', { name: 'Lecteur', permissions: [{ grant: { kind: 'nature', nature: 'read' }, scope: WS } as AccessPermission] });
    await app.call('access.assign', { accountId: lou.id, roleId: role.id, scope: { kind: 'project', projectId: alpha.id } });
    await app.call('access.selectAccount', { accountId: lou.id });
    expect(await code(app.call('providers.runs', { projectId: alpha.id }))).toBe('OK');
    expect(await code(app.call('providers.runs', { projectId: beta.id }))).toBe('FORBIDDEN');
    expect(await code(app.call('providers.catalog'))).toBe('OK');
    expect(await code(app.call('providers.create', { providerId: 'openai', label: 'x', baseUrl: 'https://api.exemple', model: 'm' } as never))).toBe('FORBIDDEN');
    await app.call('access.selectAccount', { accountId: owner.id });
    expect(await code(app.call('providers.runs', { projectId: beta.id }))).toBe('OK');
  });
});
