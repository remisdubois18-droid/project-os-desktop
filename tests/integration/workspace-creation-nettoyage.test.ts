/**
 * EC-60, revue MC66-CO-4 : une création refusée ne laisse rien derrière — ni les dossiers parents créés par la
 * tentative, ni `files/`, la base ou le verrou dans un dossier vide préexistant ; un nouvel essai au même endroit
 * n'est pas refusé « dossier pas vide ». Le refus est simulé par un `node:sqlite` qui refuse les chemins marqués
 * (comme la sonde S2 de la revue) : le verrou posé et `files/` créé avant l'échec sont alors réels. Tout autre
 * chemin utilise le vrai SQLite.
 */
import { mkdirSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { testEnv, type TestEnv } from '../helpers/backend';

const MARK = 'BLOQUE';

vi.mock('node:sqlite', async (orig) => {
  const m = await orig<typeof import('node:sqlite')>();
  const DatabaseSync = function (this: unknown, path: unknown, options?: unknown): InstanceType<typeof m.DatabaseSync> {
    if (String(path).includes(MARK)) {
      throw Object.assign(new Error('unable to open database file'), { code: 'ERR_SQLITE_ERROR', errcode: 14 });
    }
    return new m.DatabaseSync(path as ConstructorParameters<typeof m.DatabaseSync>[0], options as ConstructorParameters<typeof m.DatabaseSync>[1]);
  } as unknown as typeof m.DatabaseSync;
  return { ...m, DatabaseSync };
});

let env: TestEnv;
beforeEach(() => {
  env = testEnv();
});
afterEach(() => env.cleanup());

describe('création refusée : nettoyage borné à la tentative (EC-60, MC66-CO-4)', () => {
  it('chaîne de dossiers créée par la tentative : retirée entièrement, dossier préexistant gardé', async () => {
    const app = env.makeApp();
    const parent = join(env.root, 'parent');
    mkdirSync(parent);
    writeFileSync(join(parent, 'garde.txt'), 'x');
    const dir = join(parent, 'a', 'b', `Espace ${MARK}`);
    await expect(app.call('workspace.create', { directory: dir, name: 'X' })).rejects.toMatchObject({
      code: 'VALIDATION',
      message: expect.stringContaining('n’a pas pu être créé dans ce dossier'),
    });
    // Ni « a », ni « b », ni l'espace : toute la chaîne créée par la tentative est retirée ; le contenu
    // préexistant du parent n'est jamais touché.
    expect(readdirSync(parent)).toEqual(['garde.txt']);
    app.dispose();
  });

  it('dossier vide préexistant : files/, base et verrou retirés ; un nouvel essai n’est pas refusé « pas vide »', async () => {
    const app = env.makeApp();
    const dir = join(env.root, `Espace ${MARK}`);
    mkdirSync(dir);
    await expect(app.call('workspace.create', { directory: dir, name: 'X' })).rejects.toMatchObject({
      code: 'VALIDATION',
      message: expect.stringContaining('La base de données de l’espace n’a pas pu être créée à cet emplacement.'),
    });
    // Ni `files/`, ni `workspace.sqlite`, ni le verrou ne subsistent.
    expect(readdirSync(dir)).toEqual([]);
    app.dispose();
    // Un nouvel essai au même endroit aboutit au même refus expliqué, pas à « Le dossier choisi n'est pas vide ».
    const app2 = env.makeApp();
    await expect(app2.call('workspace.create', { directory: dir, name: 'X' })).rejects.toMatchObject({
      code: 'VALIDATION',
      message: expect.stringContaining('La base de données de l’espace n’a pas pu être créée à cet emplacement.'),
    });
    app2.dispose();
  });
});
