/** AUD-5 : une fermeture d'espace qui échoue ne laisse pas l'application avec une session fermée mais encore attachée. */
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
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
    session.close = () => {
      throw new Error('EBUSY simulé');
    };
    expect(() => app.dispose()).toThrow('EBUSY simulé');
    expect(app.currentSession).toBeNull();
  });
});
