/** AUD-5 : une fermeture d'espace qui échoue ne laisse pas l'application avec une session fermée mais encore attachée. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { join } from 'node:path';
import { MemorySecretStore } from '../../src/backend/app/secrets';
import { VaultManager } from '../../src/backend/app/vault';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
beforeEach(() => {
  env = testEnv();
});
afterEach(() => env.cleanup());

describe('AUD-5 : fermeture en échec', () => {
  it('la session est détachée même si sa fermeture lève, et l’espace n’apparaît plus ouvert', async () => {
    const app = env.makeApp();
    const dir = await app.call('workspace.suggestDirectory', { name: 'Fermeture' });
    await app.call('workspace.create', { directory: dir, name: 'Fermeture' });
    const session = app.currentSession!;
    const realClose = session.close.bind(session);
    session.close = () => {
      throw new Error('EBUSY simulé');
    };
    expect(() => app.dispose()).toThrow('EBUSY simulé');
    expect(app.currentSession).toBeNull();
    // Base réellement fermée après l'essai : sous Windows, un fichier SQLite ouvert ne se retire pas au nettoyage (EBUSY).
    realClose();
  });

  it('V2-4 : le coffre est verrouillé à l’arrêt même si le détachement lève (dispose et shutdown)', async () => {
    for (const arret of ['dispose', 'shutdown'] as const) {
      const vault = new VaultManager({ settingsDir: join(env.root, `reglages-${arret}`), osStore: new MemorySecretStore() });
      const spy = vi.spyOn(vault, 'dispose');
      const app = env.makeApp({ vault });
      const dir = await app.call('workspace.suggestDirectory', { name: `Coffre ${arret}` });
      await app.call('workspace.create', { directory: dir, name: `Coffre ${arret}` });
      const session = app.currentSession!;
      const realClose = session.close.bind(session);
      session.close = () => {
        throw new Error('EBUSY simulé');
      };
      if (arret === 'dispose') expect(() => app.dispose()).toThrow('EBUSY simulé');
      else await expect(app.shutdown()).rejects.toThrow('EBUSY simulé');
      expect(spy).toHaveBeenCalled();
      realClose();
    }
  });
});
