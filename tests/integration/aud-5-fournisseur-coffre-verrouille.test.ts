/** AUD-5 : test de connexion d'un fournisseur avec le coffre verrouillé — l'erreur « coffre verrouillé » remonte et aucun test échoué n'est enregistré. */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { MemorySecretStore, vaultLockedError } from '../../src/backend/app/secrets';
import { PosError } from '../../src/core/contracts/errors';
import { startSimulatedAssistantServer, type SimulatedAssistantServer } from '../helpers/simulated/assistant-server';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
let server: SimulatedAssistantServer;
beforeAll(async () => {
  server = await startSimulatedAssistantServer({ key: 'cle-factice' });
});
afterAll(async () => {
  await server.close();
  env?.cleanup();
});

describe('AUD-5 : fournisseur et coffre verrouillé', () => {
  it('providers.test rejette avec details.vaultLocked et n’enregistre aucun test', async () => {
    env = testEnv();
    const secrets = new MemorySecretStore();
    const app = env.makeApp({ secrets });
    await app.call('workspace.create', { directory: `${env.workspacesDir}/ws`, name: 'WS' });
    let c = await app.call('providers.create', { providerId: 'openai', baseUrl: server.base.openai });
    c = await app.call('providers.setKey', { id: c.id, key: 'cle-factice' });
    secrets.get = () => {
      throw vaultLockedError();
    };
    let erreur: unknown = null;
    try {
      await app.call('providers.test', { id: c.id });
    } catch (e) {
      erreur = e;
    }
    expect(PosError.is(erreur)).toBe(true);
    expect((erreur as PosError).details).toMatchObject({ vaultLocked: true });
    secrets.get = MemorySecretStore.prototype.get.bind(secrets);
    const after = await app.call('providers.get', { id: c.id });
    expect(after.lastTest ?? null).toBeNull();
  }, 60_000);
});
