/**
 * QA-N06 (audit du 2026-12-16, D-414) : deux méthodes de l'appel sans essai.
 * - `workspace.forgetRecent` (bouton « Retirer … de la liste » de l'accueil) : retire l'espace de la liste des récents du
 *   poste, sans toucher à son dossier, et le reste de la liste est rendu dans l'ordre.
 * - `workspace.rename` (servie, sans écran à ce jour) : renomme l'espace ouvert, l'inscrit au journal, met à jour la liste
 *   des récents ; refusée sans espace ouvert ou avec un nom vide.
 */
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { MANIFEST_FILE } from '../../src/backend/workspace/layout';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
beforeEach(() => {
  env = testEnv();
});
afterEach(() => env.cleanup());

describe('espaces récents : retirer de la liste (workspace.forgetRecent)', () => {
  it('retire un seul espace de la liste, garde son dossier et l’ordre des autres, et tient après redémarrage', async () => {
    const app = env.makeApp();
    const dirs = ['un', 'deux', 'trois'].map((n) => join(env.workspacesDir, n));
    for (const [i, d] of dirs.entries()) await app.call('workspace.create', { directory: d, name: ['Un', 'Deux', 'Trois'][i]! });
    expect((await app.call('workspace.recent')).map((r) => r.name)).toEqual(['Trois', 'Deux', 'Un']);

    // Chemin écrit autrement (barre finale) : même dossier, même retrait.
    const left = await app.call('workspace.forgetRecent', { directory: `${dirs[1]!}/` });
    expect(left.map((r) => r.name)).toEqual(['Trois', 'Un']);
    expect(await app.call('workspace.recent')).toEqual(left);
    expect(existsSync(join(dirs[1]!, MANIFEST_FILE))).toBe(true);

    // Un dossier inconnu ne change rien.
    expect((await app.call('workspace.forgetRecent', { directory: join(env.root, 'inconnu') })).map((r) => r.name)).toEqual(['Trois', 'Un']);
    app.dispose();

    const app2 = env.makeApp();
    expect((await app2.call('workspace.recent')).map((r) => r.name)).toEqual(['Trois', 'Un']);
    // L'espace retiré s'ouvre toujours par son dossier, et revient alors dans la liste.
    await app2.call('workspace.open', { directory: dirs[1]! });
    expect((await app2.call('workspace.recent')).map((r) => r.name)).toEqual(['Deux', 'Trois', 'Un']);
  });

  it('paramètre vide refusé', async () => {
    const app = env.makeApp();
    const r = await app.invoke('workspace.forgetRecent', { directory: '' });
    expect(r.ok).toBe(false);
  });
});

describe('renommer l’espace ouvert (workspace.rename)', () => {
  it('renomme, inscrit l’ancien et le nouveau nom au journal, et met à jour la liste des récents', async () => {
    const app = env.makeApp();
    const dir = join(env.workspacesDir, 'dsi');
    const ws = await app.call('workspace.create', { directory: dir, name: 'Espace DSI' });
    const info = await app.call('workspace.rename', { name: '  Espace DSI 2027  ' });
    expect(info).toMatchObject({ id: ws.id, name: 'Espace DSI 2027' });
    expect((await app.call('workspace.current'))?.name).toBe('Espace DSI 2027');
    expect((await app.call('workspace.recent')).map((r) => r.name)).toEqual(['Espace DSI 2027']);
    const events = (await app.call('history.list')).filter((e) => e.entityKind === 'workspace' && e.action === 'renamed');
    expect(events).toHaveLength(1);
    expect(events[0]!.changes).toEqual([{ field: 'name', before: 'Espace DSI', after: 'Espace DSI 2027' }]);
    app.dispose();

    // Le nom tient après réouverture.
    const app2 = env.makeApp();
    expect((await app2.call('workspace.open', { directory: dir })).name).toBe('Espace DSI 2027');
  });

  it('refusé sans espace ouvert, ou avec un nom vide', async () => {
    const app = env.makeApp();
    await expect(app.call('workspace.rename', { name: 'X' })).rejects.toMatchObject({ code: 'WORKSPACE_NOT_OPEN' });
    await app.call('workspace.create', { directory: join(env.workspacesDir, 'x'), name: 'X' });
    expect((await app.invoke('workspace.rename', { name: '' })).ok).toBe(false);
    expect((await app.call('workspace.current'))?.name).toBe('X');
  });
});
