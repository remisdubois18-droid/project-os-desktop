/**
 * EC-60 (recette Windows du 2026-10-05, W2) : un espace dont le dossier ne peut pas être créé ou ouvert par le système
 * (chemin trop long, parent qui est un fichier, base impossible à ouvrir) est refusé avec une explication, jamais par
 * « Erreur interne inattendue », et rien n'est laissé derrière. Un défaut du logiciel reste une erreur interne.
 */
import { existsSync, mkdirSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { PosError } from '../../src/core/contracts/errors';
import { DB_FILE, LOCK_FILE } from '../../src/backend/workspace/layout';
import { LONG_WORKSPACE_PATH, explainWorkspaceFsFailure } from '../../src/backend/workspace/fs-failure';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
beforeEach(() => {
  env = testEnv();
});
afterEach(() => env.cleanup());

describe('EC-60 : création et ouverture d’un espace refusées par le système, expliquées', () => {
  it('nom de dossier trop long pour le système : refus expliqué, aucun dossier créé', async () => {
    const app = env.makeApp();
    const parent = join(env.root, 'parent');
    mkdirSync(parent);
    const dir = join(parent, 'x'.repeat(300), 'Espace');
    await expect(app.call('workspace.create', { directory: dir, name: 'Long' })).rejects.toMatchObject({
      code: 'VALIDATION',
      message: expect.stringMatching(/^L’espace n’a pas pu être créé dans ce dossier\. Chemin trop long pour le système\. Choisissez un emplacement plus proche/),
      details: expect.objectContaining({ code: 'ENAMETOOLONG', length: dir.length }),
    });
    expect(readdirSync(parent)).toEqual([]);
    app.dispose();
  });

  it('un fichier à la place d’un dossier parent : refus expliqué (ENOTDIR), le fichier est intact', async () => {
    const app = env.makeApp();
    const file = join(env.root, 'fichier');
    writeFileSync(file, 'garde');
    await expect(app.call('workspace.create', { directory: join(file, 'Espace'), name: 'X' })).rejects.toMatchObject({
      code: 'VALIDATION',
      message: expect.stringContaining('Le chemin indiqué contient un fichier là où un dossier est attendu.'),
    });
    expect(existsSync(file)).toBe(true);
    app.dispose();
  });

  it('ouverture : verrou impossible à poser (un dossier à sa place) : refus expliqué, jamais une erreur interne', async () => {
    const app = env.makeApp();
    const dir = await app.call('workspace.suggestDirectory', { name: 'Verrou' });
    await app.call('workspace.create', { directory: dir, name: 'Verrou' });
    app.dispose();
    rmSync(join(dir, LOCK_FILE), { force: true });
    mkdirSync(join(dir, LOCK_FILE));
    writeFileSync(join(dir, LOCK_FILE, 'occupe'), 'x');
    const app2 = env.makeApp();
    const err = await app2.call('workspace.open', { directory: dir }).then(
      () => null,
      (e: unknown) => e as { code?: string; message?: string },
    );
    expect(err).not.toBeNull();
    expect(err?.code).not.toBe('INTERNAL');
    expect(err?.message).toMatch(/^L’espace n’a pas pu être ouvert dans ce dossier\. /);
    app2.dispose();
  });

  it('base SQLite impossible à ouvrir : message de la base ; longueur citée pour un chemin long', () => {
    const cantOpen = Object.assign(new Error('unable to open database file'), { code: 'ERR_SQLITE_ERROR', errcode: 14 });
    const short = explainWorkspaceFsFailure(cantOpen, 'C:\\Espaces\\Court', 'créé');
    expect(PosError.is(short)).toBe(true);
    expect((short as PosError).message).toBe(
      'L’espace n’a pas pu être créé dans ce dossier. La base de données de l’espace n’a pas pu être créée à cet emplacement. Vérifiez que le dossier est accessible en écriture.',
    );
    const longDir = `C:\\${'Dossier très long\\'.repeat(20)}Espace`;
    expect(longDir.length).toBeGreaterThan(LONG_WORKSPACE_PATH);
    const long = explainWorkspaceFsFailure(cantOpen, longDir, 'ouvert') as PosError;
    expect(long.message).toContain('La base de données de l’espace n’a pas pu être ouverte à cet emplacement.');
    expect(long.message).toContain(`Le chemin du dossier est long (${longDir.length} caractères)`);
    expect(long.details).toMatchObject({ code: 'SQLITE_CANTOPEN', length: longDir.length, message: 'unable to open database file' });
  });

  it('ouverture : base impossible à ouvrir par le système (un dossier à sa place) : refus expliqué, pas « endommagée »', async () => {
    const app = env.makeApp();
    const dir = await app.call('workspace.suggestDirectory', { name: 'Base' });
    await app.call('workspace.create', { directory: dir, name: 'Base' });
    app.dispose();
    rmSync(join(dir, DB_FILE), { force: true });
    mkdirSync(join(dir, DB_FILE));
    const app2 = env.makeApp();
    await expect(app2.call('workspace.open', { directory: dir })).rejects.toMatchObject({
      code: 'VALIDATION',
      message: expect.stringContaining('La base de données de l’espace n’a pas pu être ouverte à cet emplacement.'),
    });
    app2.dispose();
  });

  it('code SQLite étendu (SQLITE_CANTOPEN_ISDIR = 526) reconnu par son octet bas', () => {
    const isdir = Object.assign(new Error('unable to open database file'), { code: 'ERR_SQLITE_ERROR', errcode: 526 });
    expect(PosError.is(explainWorkspaceFsFailure(isdir, '/x', 'ouvert'))).toBe(true);
  });

  it('code du système connu sur un chemin long : message du code et longueur ; inconnu : code cité', () => {
    const longDir = `/${'d'.repeat(LONG_WORKSPACE_PATH)}`;
    const eacces = explainWorkspaceFsFailure(Object.assign(new Error('EACCES: permission denied'), { code: 'EACCES' }), longDir, 'créé') as PosError;
    expect(eacces.message).toContain('Accès refusé');
    expect(eacces.message).toContain(`(${longDir.length} caractères)`);
    const odd = explainWorkspaceFsFailure(Object.assign(new Error('EWHATEVER'), { code: 'EWHATEVER' }), '/court', 'ouvert') as PosError;
    expect(odd.message).toBe('L’espace n’a pas pu être ouvert dans ce dossier. Le système a refusé l’opération (EWHATEVER).');
  });

  it('défaut du logiciel ou refus déjà expliqué : rendus tels quels', () => {
    const bug = new TypeError('Cannot read properties of undefined');
    expect(explainWorkspaceFsFailure(bug, '/x', 'créé')).toBe(bug);
    const sqliteOther = Object.assign(new Error('no such table'), { code: 'ERR_SQLITE_ERROR', errcode: 1 });
    expect(explainWorkspaceFsFailure(sqliteOther, '/x', 'créé')).toBe(sqliteOther);
    const pos = new PosError('WORKSPACE_EXISTS', 'Un espace de travail existe déjà dans ce dossier.');
    expect(explainWorkspaceFsFailure(pos, '/x', 'créé')).toBe(pos);
  });
});
