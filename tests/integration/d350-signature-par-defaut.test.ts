// D-350 (US-056, constat SEC-09 de l'audit) : un espace neuf refuse toute extension non signée. Seul un changement
// explicite et tracé de la politique (« Exiger une signature valide » décochée) en autorise une, sur consentement.
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { buildExtension, publisherKey } from '../fixtures/extensions/builder';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
let app: BackendApp;

beforeEach(async () => {
  env = testEnv();
  app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'espace'), name: 'Espace' });
});
afterEach(() => env.cleanup());

describe('signature exigée par défaut (D-350)', () => {
  it('espace neuf : politique « signature exigée » sans aucun réglage ; extension non signée refusée, rien d’installé', async () => {
    expect(await app.call('extensions.policy')).toMatchObject({ requireSignature: true, approvedPublishers: [], updatedAt: null });
    const path = buildExtension(join(env.root, 'u.posext'));
    const inspection = await app.call('extensions.inspect', { path });
    expect(inspection.installable).toBe(false);
    expect(inspection.findings.filter((f) => f.severity === 'blocking').map((f) => f.code)).toEqual(['signature_required']);
    await expect(app.call('extensions.install', { path, checksum: inspection.checksum, acceptUnsigned: true })).rejects.toMatchObject({ code: 'VALIDATION' });
    expect(await app.call('extensions.list')).toEqual([]);
  });

  it('extension signée : installable sans changer la politique, sur approbation de sa clé (SEC-N16, D-378)', async () => {
    const path = buildExtension(join(env.root, 's.posext'), { sign: { key: publisherKey() } });
    const inspection = await app.call('extensions.inspect', { path });
    expect(inspection.signature.status).toBe('valid');
    expect(inspection.installable).toBe(true);
    expect(inspection.requiresKeyApproval).toBe(true);
    await app.call('extensions.install', { path, checksum: inspection.checksum, approveKey: inspection.signature.fingerprint! });
    expect((await app.call('extensions.list')).length).toBe(1);
  });

  it('autoriser les non signées est un choix explicite, tracé au journal', async () => {
    await app.call('extensions.setPolicy', { requireSignature: false, approvedPublishers: [] });
    expect(await app.call('extensions.policy')).toMatchObject({ requireSignature: false });
    const history = await app.call('history.list', { limit: 100 });
    expect(history.some((h) => h.action === 'extensions.policy_changed')).toBe(true);
    const inspection = await app.call('extensions.inspect', { path: buildExtension(join(env.root, 'u.posext')) });
    expect(inspection.installable).toBe(true);
  });
});
