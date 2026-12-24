/**
 * Politique de signature et code non signé : la même règle à l'installation et à l'exécution, et un message qui dit la vraie raison.
 * L'hôte est le DOUBLE DE TEST `FakeHost` (aucune isolation).
 */
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { registerExtensionHost } from '../../src/backend/modules/extensions/host-port';
import { buildCodeExtension, buildExtension, publisherKey } from '../fixtures/extensions/builder';
import { FakeHost } from '../fixtures/extensions/fake-host';
import { testEnv, type TestEnv } from '../helpers/backend';

const ID = 'exemple.lecture';
const APPROVED = [{ fingerprint: 'a'.repeat(64), name: 'Éditeur approuvé' }];
let env: TestEnv;
let app: BackendApp;

beforeEach(async () => {
  env = testEnv();
  app = env.makeApp();
  registerExtensionHost(app, new FakeHost());
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'espace'), name: 'Espace' });
});
afterEach(() => env.cleanup());

const policy = (requireSignature: boolean, approvedPublishers: typeof APPROVED) => app.call('extensions.setPolicy', { requireSignature, approvedPublishers });
async function code(sign?: { key: ReturnType<typeof publisherKey> }) {
  const path = buildCodeExtension(join(env.root, `e${Math.random().toString(36).slice(2)}.posext`), 'return 1;', { permissions: ['data.read'], ...(sign ? { sign } : {}) });
  return { path, inspection: await app.call('extensions.inspect', { path }) };
}
const install = (x: Awaited<ReturnType<typeof code>>) => app.call('extensions.install', { path: x.path, checksum: x.inspection.checksum, acceptUnsigned: true, grants: [] });
const blockers = (x: Awaited<ReturnType<typeof code>>) => x.inspection.findings.filter((f) => f.severity === 'blocking');

describe('signature non exigée, au moins un éditeur approuvé', () => {
  it('du code non signé est refusé dès l’inspection, avec la vraie raison et le geste possible', async () => {
    await policy(false, APPROVED);
    const x = await code();
    expect(x.inspection.installable).toBe(false);
    expect(blockers(x)).toMatchObject([{ code: 'signature_approved_only', message: expect.stringMatching(/n’est pas signée[\s\S]*éditeurs approuvés/) }]);
    await expect(install(x)).rejects.toMatchObject({ code: 'VALIDATION' });
    expect(await app.call('extensions.list', {})).toEqual([]);
  });

  it('une extension de contenu non signée s’installe toujours : elle n’exécute rien', async () => {
    await policy(false, APPROVED);
    const path = buildExtension(join(env.root, 'contenu.posext'));
    expect((await app.call('extensions.inspect', { path })).installable).toBe(true);
  });

  it('code non signé installé avant : l’exécution reste refusée, sans parler d’une clé qui signerait', async () => {
    await policy(false, []);
    await install(await code());
    expect((await app.call('extensions.run', { id: ID })).run.outcome).toBe('completed');
    await policy(false, APPROVED);
    const refusal = await app.call('extensions.run', { id: ID }).then(() => null, (e: Error) => e.message);
    expect(refusal).toMatch(/n’est pas signée/);
    expect(refusal).toMatch(/éditeurs approuvés/);
    expect(refusal).not.toMatch(/la clé qui signe/);
  });

  it('clé valide mais inconnue : approbation demandée à l’installation, et le refus d’exécution parle bien de la clé', async () => {
    await policy(false, []);
    const x = await code({ key: publisherKey() });
    await install(x);
    await policy(false, APPROVED);
    expect((await app.call('extensions.inspect', { path: x.path })).requiresKeyApproval).toBe(true);
    await expect(app.call('extensions.run', { id: ID })).rejects.toMatchObject({ message: expect.stringContaining('la clé qui signe cette extension') });
  });
});

describe('signature exigée', () => {
  it('avec des éditeurs approuvés, le geste indiqué suffit vraiment pour du code', async () => {
    await policy(true, APPROVED);
    const x = await code();
    expect(blockers(x)).toMatchObject([{ code: 'signature_required', message: expect.stringMatching(/décochez[\s\S]*retirez les éditeurs approuvés/) }]);
    await policy(true, []);
    const y = await code();
    expect(blockers(y)).toMatchObject([{ code: 'signature_required' }]);
    expect(blockers(y)[0]!.message).not.toContain('retirez les éditeurs approuvés');
  });
});
