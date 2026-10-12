/**
 * Écart EC-24 (réponse A-6), par l'API réelle : un espace ouvert sur un autre poste n'est repris qu'après une
 * confirmation qui cite le verrou affiché ; la reprise est tracée dans l'historique de l'espace ; un espace local
 * n'est pas signalé comme rangé dans un dossier réseau.
 */
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { hostname } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
let app: BackendApp;
let wsDir: string;
const foreign = { pid: 4242, host: 'poste-bureau-2', since: '2026-09-26T17:30:00.000Z', appVersion: '0.4.0', user: 'Camille' };

beforeEach(async () => {
  env = testEnv();
  app = env.makeApp();
  wsDir = join(env.workspacesDir, 'partage');
  const info = await app.call('workspace.create', { directory: wsDir, name: 'Espace partagé' });
  expect(info.networkShare).toBe(false);
  await app.call('workspace.close');
});
afterEach(() => env.cleanup());

describe('reprise d’un espace ouvert sur un autre poste (EC-24)', () => {
  it('refus expliqué, puis reprise confirmée et tracée ; le verrou porte ensuite ce poste et cette personne', async () => {
    writeFileSync(join(wsDir, '.project-os.lock'), JSON.stringify(foreign));
    await expect(app.call('workspace.open', { directory: wsDir })).rejects.toMatchObject({
      code: 'WORKSPACE_LOCKED',
      details: { host: 'poste-bureau-2', since: foreign.since, user: 'Camille', otherHost: true },
    });
    expect(await app.call('workspace.current')).toBeNull();

    // Confirmation d'un verrou qui n'est plus celui affiché : rien n'est repris.
    await expect(app.call('workspace.open', { directory: wsDir, takeOverLock: { host: foreign.host, since: '2026-09-26T18:00:00.000Z' } })).rejects.toMatchObject({
      code: 'WORKSPACE_LOCKED',
      message: expect.stringContaining('a changé depuis son affichage'),
    });
    expect(JSON.parse(readFileSync(join(wsDir, '.project-os.lock'), 'utf8'))).toEqual(foreign);

    const info = await app.call('workspace.open', { directory: wsDir, takeOverLock: { host: foreign.host, since: foreign.since } });
    expect(info).toMatchObject({ name: 'Espace partagé', networkShare: false });
    expect(JSON.parse(readFileSync(join(join(wsDir, '.project-os.lock'), readdirSync(join(wsDir, '.project-os.lock'))[0]!), 'utf8'))).toMatchObject({ host: hostname(), user: 'Testeur' });
    const events = await app.call('history.list', { limit: 50 });
    const takeOver = events.find((e) => e.action === 'lock_taken_over');
    expect(takeOver).toMatchObject({
      entityKind: 'workspace',
      data: {
        previousHost: 'poste-bureau-2',
        previousUser: 'Camille',
        previousSince: foreign.since,
        summary: 'Espace repris sur ce poste après confirmation : il était ouvert sur le poste « poste-bureau-2 » par « Camille »',
      },
    });
  });

  it('verrou orphelin du même poste : repris comme avant, sans confirmation ni trace de reprise', async () => {
    writeFileSync(join(wsDir, '.project-os.lock'), JSON.stringify({ ...foreign, host: hostname(), pid: 2 ** 22 + 12345 }));
    await app.call('workspace.open', { directory: wsDir });
    expect((await app.call('history.list', { limit: 50 })).some((e) => e.action === 'lock_taken_over')).toBe(false);
  });
});
