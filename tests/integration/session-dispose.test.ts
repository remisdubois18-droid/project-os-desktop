/**
 * Demande L-12 (choix réversible de la coordination) : à la fermeture de l'espace, la session libère les services qui
 * ont une méthode `dispose()`, dans l'ordre inverse de leur création ; un échec n'empêche ni les autres libérations, ni
 * la fermeture de la base, ni la libération du verrou (l'espace se rouvre aussitôt).
 */
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
beforeEach(() => {
  env = testEnv();
});
afterEach(() => env.cleanup());

describe('fermeture de l’espace : libération des services', () => {
  it('appelle dispose() une fois par service, du plus récent au plus ancien, malgré un échec', async () => {
    const app = env.makeApp();
    const directory = join(env.workspacesDir, 'liberation');
    await app.call('workspace.create', { directory, name: 'Libération' });
    const session = app.requireSession();
    const calls: string[] = [];
    session.service('essai.premier', () => ({ dispose: () => calls.push('premier') }));
    session.service('essai.sans', () => ({ valeur: 1 }));
    session.service('essai.echec', () => ({
      dispose: () => {
        calls.push('échec');
        throw new Error('libération impossible');
      },
    }));
    session.service('essai.dernier', () => ({ dispose: () => calls.push('dernier') }));

    await app.call('workspace.close');
    expect(calls).toEqual(['dernier', 'échec', 'premier']);
    expect(session.isClosed).toBe(true);

    session.close();
    expect(calls).toHaveLength(3);

    const info = await app.call('workspace.open', { directory });
    expect(info.name).toBe('Libération');
  });
});
