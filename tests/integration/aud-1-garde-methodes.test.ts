/**
 * AUD-1 : gardes du service des méthodes qu’aucun essai ne tenait (constatées par mutation : le correctif retiré, tout restait vert).
 * - une version publiée ne s’archive jamais comme un brouillon ;
 * - une nouvelle version ne reprend pas un numéro déjà pris ;
 * - une restauration dont la version a changé entre-temps est refusée ;
 * - l’import d’une version déjà là avec un contenu différent est refusé, même sur un brouillon de même numéro.
 */
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv | undefined;
afterEach(() => env?.cleanup());

async function ouvrir() {
  env = testEnv();
  const app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Espace' });
  return app;
}

describe('AUD-1 : gardes du service des méthodes', () => {
  it('archiver une version publiée est refusé et la laisse intacte', async () => {
    const app = await ouvrir();
    const d = await app.call('methods.createDraft', { from: { key: 'builtin.phases', version: '1.3.0' }, name: 'Garde' });
    const p = await app.call('methods.publish', { key: d.key, version: d.version });
    await expect(app.call('methods.archiveDraft', { key: p.key, version: p.version, checksum: p.checksum })).rejects.toMatchObject({ code: 'IMMUTABLE' });
    expect((await app.call('methods.get', { key: p.key, version: p.version })).status).toBe('published');
  }, 60_000);

  it('créer un brouillon à un numéro déjà pris est refusé', async () => {
    const app = await ouvrir();
    const d = await app.call('methods.createDraft', { from: { key: 'builtin.phases', version: '1.3.0' }, name: 'Garde' });
    const p = await app.call('methods.publish', { key: d.key, version: d.version });
    await expect(app.call('methods.createDraft', { from: { key: p.key, version: p.version }, version: p.version })).rejects.toMatchObject({ code: 'CONFLICT' });
    await expect(app.call('methods.createDraft', { key: p.key, version: p.version })).rejects.toMatchObject({ code: 'CONFLICT' });
  }, 60_000);

  it('restaurer à une version autre que celle annoncée est refusé', async () => {
    const app = await ouvrir();
    const d = await app.call('methods.createDraft', { from: { key: 'builtin.phases', version: '1.3.0' }, name: 'Garde' });
    const archived = await app.call('methods.archiveDraft', { key: d.key, version: d.version, checksum: d.checksum });
    await expect(app.call('methods.restoreDraft', { id: archived.id, version: '9.9.9' })).rejects.toMatchObject({ code: 'CONFLICT' });
    expect((await app.call('methods.archivedDrafts', {})).map((a) => a.id)).toContain(archived.id);
  }, 60_000);

  it('importer une définition qui a le numéro d’un brouillon est refusé et le brouillon reste', async () => {
    const app = await ouvrir();
    const d = await app.call('methods.createDraft', { from: { key: 'builtin.phases', version: '1.3.0' }, name: 'Garde' });
    await expect(app.call('methods.importDefinition', { definition: d.definition })).rejects.toMatchObject({ code: 'CONFLICT' });
    expect((await app.call('methods.get', { key: d.key, version: d.version })).status).toBe('draft');
  }, 60_000);
});
