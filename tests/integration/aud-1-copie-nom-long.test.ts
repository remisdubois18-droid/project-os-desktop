/**
 * AUD-1 : copier une méthode dont le nom compte 120 signes (le maximum du contrat) ne doit pas donner un brouillon au nom de 128 signes :
 * « (copie) » ajouté sans rogner, le brouillon ne peut plus être enregistré (le contrat limite le nom à 120).
 */
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv | undefined;
afterEach(() => env?.cleanup());

describe('AUD-1 : copie d’une méthode au nom de 120 signes', () => {
  it('la copie garde un nom d’au plus 120 signes et le brouillon s’enregistre', async () => {
    env = testEnv();
    const app = env.makeApp();
    await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Espace' });
    const nom = 'é'.repeat(120);
    const d = await app.call('methods.createDraft', { from: { key: 'builtin.phases', version: '1.3.0' }, name: nom });
    const p = await app.call('methods.publish', { key: d.key, version: d.version });
    const copie = await app.call('methods.createDraft', { from: { key: p.key, version: p.version }, key: 'user.copie_longue' });
    expect(copie.definition.name.length).toBeLessThanOrEqual(120);
    expect(copie.name).toBe(copie.definition.name);
    // Le brouillon s’enregistre tel que l’écran le lit (rien n’a été modifié par la personne), puis après un changement.
    await app.call('methods.updateDraft', { key: copie.key, version: copie.version, definition: { ...copie.definition, description: 'Une description' } });
  }, 60_000);
});
