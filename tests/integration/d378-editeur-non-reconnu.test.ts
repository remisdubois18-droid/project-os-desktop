// D-378, constat SEC-N16 de l'audit du 16/12 : une extension signée par une clé que personne n'a approuvée, sous un nom
// d'éditeur usurpé, ne passe plus la règle « signature exigée » d'un espace neuf sans approbation explicite de son
// empreinte, et n'est jamais présentée comme « éditeur vérifié ». Une clé approuvée l'est, sous le nom approuvé.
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

const USURPE = 'Project OS (éditeur officiel)';

describe('éditeur non reconnu (SEC-N16, D-378)', () => {
  it('clé neuve, nom usurpé, politique par défaut : « non reconnu », refusée sans approbation, rien d’installé', async () => {
    const path = buildExtension(join(env.root, 'usurpee.posext'), { sign: { key: publisherKey(), publisher: USURPE } });
    const inspection = await app.call('extensions.inspect', { path });
    expect(inspection.signature).toMatchObject({ status: 'valid', publisher: USURPE });
    expect(inspection.signature.approvedName).toBeUndefined();
    expect(inspection.requiresKeyApproval).toBe(true);
    expect(inspection.findings.find((f) => f.code === 'publisher_unknown')).toMatchObject({ severity: 'warning' });
    expect(inspection.findings.find((f) => f.code === 'publisher_unknown')!.message).toMatch(/rien ne le prouve/);
    // Sans approbation, ou avec l'empreinte d'une autre clé : refus, et rien n'est écrit.
    await expect(app.call('extensions.install', { path, checksum: inspection.checksum })).rejects.toMatchObject({ code: 'VALIDATION' });
    await expect(app.call('extensions.install', { path, checksum: inspection.checksum, approveKey: 'a'.repeat(64) })).rejects.toMatchObject({ code: 'VALIDATION' });
    expect(await app.call('extensions.list')).toEqual([]);
    expect((await app.call('extensions.policy')).approvedPublishers).toEqual([]);
  });

  it('approbation de l’empreinte à l’installation : clé ajoutée aux éditeurs approuvés, tracée, « éditeur vérifié » ensuite', async () => {
    const key = publisherKey();
    const path = buildExtension(join(env.root, 'a.posext'), { sign: { key, publisher: 'Éditeur sérieux' } });
    const inspection = await app.call('extensions.inspect', { path });
    const fingerprint = inspection.signature.fingerprint!;
    await app.call('extensions.install', { path, checksum: inspection.checksum, approveKey: fingerprint });
    const policy = await app.call('extensions.policy');
    expect(policy).toMatchObject({ requireSignature: true, approvedPublishers: [{ fingerprint, name: 'Éditeur sérieux' }] });
    const [summary] = await app.call('extensions.list');
    expect(summary!.signature).toMatchObject({ status: 'valid', approvedName: 'Éditeur sérieux' });
    const history = await app.call('history.list', { limit: 100 });
    expect(history.some((h) => h.action === 'extensions.publisher_approved')).toBe(true);
    // Une autre extension de la même clé : reconnue d'emblée, sans nouvelle approbation.
    const second = await app.call('extensions.inspect', { path: buildExtension(join(env.root, 'b.posext'), { id: 'org.exemple.seconde', sign: { key, publisher: 'Autre nom déclaré' } }) });
    expect(second.requiresKeyApproval).toBe(false);
    expect(second.signature.approvedName).toBe('Éditeur sérieux');
    expect(second.findings.map((f) => f.code)).not.toContain('publisher_unknown');
  });

  it('nom choisi à l’approbation ; mise à jour par une clé encore jamais approuvée : approbation redemandée', async () => {
    const key = publisherKey();
    const v1 = buildExtension(join(env.root, 'v1.posext'), { sign: { key, publisher: 'Mairie de Exempleville' } });
    const i1 = await app.call('extensions.inspect', { path: v1 });
    await app.call('extensions.install', { path: v1, checksum: i1.checksum, approveKey: i1.signature.fingerprint!, approveName: 'Prestataire X (empreinte vérifiée par téléphone)' });
    expect((await app.call('extensions.policy')).approvedPublishers).toEqual([{ fingerprint: i1.signature.fingerprint, name: 'Prestataire X (empreinte vérifiée par téléphone)' }]);
    const [summary] = await app.call('extensions.list');
    expect(summary!.signature.approvedName).toBe('Prestataire X (empreinte vérifiée par téléphone)');
    // Clé retirée, puis mise à jour signée par la même clé : redevenue inconnue, l'approbation est redemandée.
    await app.call('extensions.setPolicy', { requireSignature: true, approvedPublishers: [] });
    const v2 = buildExtension(join(env.root, 'v2.posext'), { version: '1.1.0', sign: { key, publisher: 'Mairie de Exempleville' } });
    const i2 = await app.call('extensions.inspect', { path: v2 });
    expect(i2.requiresKeyApproval).toBe(true);
    await expect(app.call('extensions.install', { path: v2, checksum: i2.checksum })).rejects.toMatchObject({ code: 'VALIDATION' });
  });

  it('signature non exigée et aucun éditeur approuvé : installable sans approbation, mais jamais « vérifié »', async () => {
    await app.call('extensions.setPolicy', { requireSignature: false, approvedPublishers: [] });
    const path = buildExtension(join(env.root, 'libre.posext'), { sign: { key: publisherKey(), publisher: USURPE } });
    const inspection = await app.call('extensions.inspect', { path });
    expect(inspection.requiresKeyApproval).toBe(false);
    expect(inspection.findings.map((f) => f.code)).toContain('publisher_unknown');
    await app.call('extensions.install', { path, checksum: inspection.checksum });
    const [summary] = await app.call('extensions.list');
    expect(summary!.signature.approvedName).toBeUndefined();
  });
});
