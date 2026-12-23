/**
 * Écart EC-24 (réponse A-6), par l'API réelle : un espace ouvert sur un autre poste n'est repris qu'après une
 * confirmation qui cite le verrou affiché ; la reprise est tracée dans l'historique de l'espace ; un espace local
 * n'est pas signalé comme rangé dans un dossier réseau.
 */
import { mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { hostname, userInfo } from 'node:os';
import { stationIdIn } from '../../src/backend/workspace/lock';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
let app: BackendApp;
let wsDir: string;
const foreign = { nonce: '01234567-89ab-cdef-0123-456789abcdef', pid: 4242, host: 'poste-bureau-2', since: '2026-09-26T17:30:00.000Z', appVersion: '0.4.0', user: 'Camille' };

beforeEach(async () => {
  env = testEnv();
  app = env.makeApp();
  wsDir = join(env.workspacesDir, 'partage');
  const info = await app.call('workspace.create', { directory: wsDir, name: 'Espace partagé' });
  expect(info.networkShare).toBe(false);
  await app.call('workspace.close');
});
afterEach(() => env.cleanup());

function modernLock(info: typeof foreign): void {
  const path = join(wsDir, '.project-os.lock');
  mkdirSync(path);
  writeFileSync(join(path, `${info.nonce}.json`), JSON.stringify(info));
}
const readOwner = () => {
  const path = join(wsDir, '.project-os.lock');
  return JSON.parse(readFileSync(join(path, readdirSync(path)[0]!), 'utf8'));
};


describe('reprise d’un espace ouvert sur un autre poste (EC-24)', () => {
  it('refus expliqué, puis reprise confirmée et tracée ; le verrou porte ensuite ce poste et cette personne', async () => {
    modernLock(foreign);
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
    expect(readOwner()).toEqual(foreign);

    const info = await app.call('workspace.open', { directory: wsDir, takeOverLock: { host: foreign.host, since: foreign.since } });
    expect(info).toMatchObject({ name: 'Espace partagé', networkShare: false });
    // FDP-15 : le verrou porte l'identifiant de ce poste (gardé dans les réglages du poste) et le compte du système, jamais le
    // nom de l'ordinateur.
    const owner = readOwner();
    expect(owner.host).toBe(stationIdIn(env.settingsDir));
    expect(owner.host).toMatch(/^poste-[a-f0-9]{32}$/);
    expect(JSON.stringify(owner)).not.toContain(hostname());
    expect(owner).toMatchObject({ user: userInfo().username, account: true });
    const events = await app.call('history.list', { limit: 50 });
    const takeOver = events.find((e) => e.action === 'lock_taken_over');
    expect(takeOver).toMatchObject({
      entityKind: 'workspace',
      data: {
        previousUser: 'Camille',
        previousSince: foreign.since,
        summary: 'Espace de travail repris sur ce poste après confirmation : il était ouvert sur un autre poste par « Camille »',
      },
    });
  });

  it('migration d’un ancien verrou fichier : refus conservateur sans reprise ni journal trompeur', async () => {
    const path = join(wsDir, '.project-os.lock');
    const legacy = JSON.stringify({ ...foreign, host: hostname(), pid: 2 ** 22 + 12345 });
    writeFileSync(path, legacy);
    await expect(app.call('workspace.open', { directory: wsDir })).rejects.toMatchObject({
      code: 'WORKSPACE_LOCKED', details: { legacyLock: true },
      message: expect.stringContaining('Vérifiez l’arrêt de toutes les anciennes instances sur tous les postes'),
    });
    expect(await app.call('workspace.current')).toBeNull();
    expect(readFileSync(path, 'utf8')).toBe(legacy);
  });

  it('verrou orphelin du même poste : repris comme avant, sans confirmation ni trace de reprise', async () => {
    modernLock({ ...foreign, host: hostname(), pid: 2 ** 22 + 12345 });
    await app.call('workspace.open', { directory: wsDir });
    expect((await app.call('history.list', { limit: 50 })).some((e) => e.action === 'lock_taken_over')).toBe(false);
  });
});
