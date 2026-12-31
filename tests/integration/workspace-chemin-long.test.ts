/**
 * EC-60 (recette Windows du 2026-10-05, W2) : un espace dont le dossier ne peut pas être créé ou ouvert par le système
 * (chemin trop long, parent qui est un fichier, base impossible à ouvrir) est refusé avec une explication, jamais par
 * « Erreur interne inattendue », et rien n'est laissé derrière. Un défaut du logiciel reste une erreur interne.
 */
import { existsSync, mkdirSync, readdirSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { PosError } from '../../src/core/contracts/errors';
import { DB_FILE, LOCK_FILE } from '../../src/backend/workspace/layout';
import { SqliteDb, type Db } from '../../src/backend/db/sqlite';
import { backupBeforeMigrate } from '../../src/backend/modules/backup';
import { MemorySecretStore } from '../../src/backend/app/secrets';
import { restoreArchive } from '../../src/backend/modules/backup/archive';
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
      message: expect.stringMatching(/^L’Espace de travail n’a pas pu être créé dans ce dossier\. Chemin trop long pour le système\. Choisissez un emplacement plus proche/),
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
    expect(err?.code).toBe('WORKSPACE_LOCKED');
    expect(err?.message).toContain('Le dossier « .project-os.lock » de cet Espace de travail contient un fichier qui ne vient pas de Project OS (« occupe »)');
    app2.dispose();
  });

  it('base SQLite impossible à ouvrir : message de la base ; longueur citée pour un chemin long', () => {
    const cantOpen = Object.assign(new Error('unable to open database file'), { name: 'SqliteError', code: 'SQLITE_CANTOPEN' });
    const short = explainWorkspaceFsFailure(cantOpen, 'C:\\Espaces\\Court', 'créé');
    expect(PosError.is(short)).toBe(true);
    // Sous Windows (CH-102, SEC-D-5) : l'indice « droits NTFS d'un espace copié d'un autre poste » est joint.
    expect((short as PosError).message).toBe(
      'L’Espace de travail n’a pas pu être créé dans ce dossier. La base de données de l’Espace de travail n’a pas pu être créée à cet emplacement. Vérifiez que le dossier est accessible en écriture.' +
        (process.platform === 'win32'
          ? ' Si cet Espace de travail a été copié ou déplacé depuis un autre poste, ses droits NTFS peuvent encore appartenir à un autre compte : reprenez-en possession (Propriétés du dossier, onglet Sécurité).'
          : ''),
    );
    // Chemin long fait de noms courts (séparateur du système) : un seul nom au-delà de 255 relèverait de « chemin trop long ».
    const longDir = join(env.root, ...Array<string>(12).fill('Dossier très long'), 'Espace');
    expect(longDir.length).toBeGreaterThan(LONG_WORKSPACE_PATH);
    const long = explainWorkspaceFsFailure(cantOpen, longDir, 'ouvert') as PosError;
    expect(long.message).toContain('La base de données de l’Espace de travail n’a pas pu être ouverte à cet emplacement.');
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
      message: expect.stringContaining('La base de données de l’Espace de travail n’a pas pu être ouverte à cet emplacement.'),
    });
    app2.dispose();
  });

  // Recette Windows du 2026-10-05 sur 57bbe490 (W2, ouverture à 238 caractères) : base ouverte et lue, mais journal SQLite
  // (`workspace.sqlite-journal`) au-delà de la borne d'un chemin Windows à la première écriture. Simulé par un lien vers
  // un emplacement absent : lecture possible, journal impossible à créer (`SQLITE_CANTOPEN`). Liens réservés aux
  // administrateurs sous Windows : essai sous Linux et macOS ; Windows vérifié par la recette W2.
  it.skipIf(process.platform === 'win32')('ouverture : base lue mais journal impossible à créer à la première écriture : refus expliqué, verrou libéré', async () => {
    const app = env.makeApp();
    const dir = await app.call('workspace.suggestDirectory', { name: 'Journal' });
    await app.call('workspace.create', { directory: dir, name: 'Journal' });
    app.dispose();
    const journal = join(dir, `${DB_FILE}-journal`);
    symlinkSync(join(dir, 'absent', 'journal'), journal);
    const app2 = env.makeApp();
    // Base fermée et verrou libéré après le refus (revue MC78-CO-3).
    const close = vi.spyOn(SqliteDb.prototype, 'close');
    try {
      await expect(app2.call('workspace.open', { directory: dir })).rejects.toMatchObject({
        code: 'VALIDATION',
        message: 'L’Espace de travail n’a pas pu être ouvert dans ce dossier. La base de données de l’Espace de travail n’a pas pu être ouverte à cet emplacement. Vérifiez que le dossier est accessible en écriture.',
        details: expect.objectContaining({ directory: dir, code: 'SQLITE_CANTOPEN' }),
      });
      expect(close).toHaveBeenCalled();
    } finally {
      close.mockRestore();
    }
    expect(existsSync(join(dir, LOCK_FILE))).toBe(false);
    rmSync(journal, { force: true }); // la fermeture retire déjà le journal (D-842)
    await expect(app2.call('workspace.open', { directory: dir })).resolves.toMatchObject({ name: 'Journal' });
    app2.dispose();
  });

  it('nom de dossier du chemin au-delà de 255 : « chemin trop long » quel que soit le code du système (Windows : ENOENT)', () => {
    const dir = join(env.root, 'x'.repeat(300), 'Espace');
    const enoent = explainWorkspaceFsFailure(Object.assign(new Error('ENOENT: no such file or directory'), { code: 'ENOENT' }), dir, 'créé') as PosError;
    expect(enoent.message).toBe(
      'L’Espace de travail n’a pas pu être créé dans ce dossier. Chemin trop long pour le système. Choisissez un emplacement plus proche de la racine du disque ou un nom plus court.',
    );
    expect(enoent.details).toMatchObject({ code: 'ENAMETOOLONG', systemCode: 'ENOENT', length: dir.length });
    const cantOpen = Object.assign(new Error('unable to open database file'), { name: 'SqliteError', code: 'SQLITE_CANTOPEN' });
    expect((explainWorkspaceFsFailure(cantOpen, dir, 'ouvert') as PosError).details).toMatchObject({ code: 'ENAMETOOLONG', systemCode: 'SQLITE_CANTOPEN' });
    const tooLong = explainWorkspaceFsFailure(Object.assign(new Error('ENAMETOOLONG'), { code: 'ENAMETOOLONG' }), dir, 'créé') as PosError;
    expect(tooLong.details).not.toHaveProperty('systemCode');
    // Sans nom de dossier trop long, le code du système est gardé.
    const court = explainWorkspaceFsFailure(Object.assign(new Error('ENOENT'), { code: 'ENOENT' }), join(env.root, 'Espace'), 'ouvert') as PosError;
    expect(court.message).toContain('Dossier ou fichier introuvable');
    expect(court.details).toMatchObject({ code: 'ENOENT' });
    expect(court.details).not.toHaveProperty('systemCode');
  });

  it('autres refus du système rendus par SQLite (lecture seule, disque plein, entrée-sortie) expliqués ; base endommagée non (MC78-CO-1)', () => {
    const sqlite = (code: string, message: string) => Object.assign(new Error(message), { name: 'SqliteError', code });
    const readOnly = explainWorkspaceFsFailure(sqlite('SQLITE_READONLY', 'attempt to write a readonly database'), '/Espaces/E', 'ouvert') as PosError;
    expect(readOnly.message).toBe(
      'L’Espace de travail n’a pas pu être ouvert dans ce dossier. La base de données de l’Espace de travail est en lecture seule : vérifiez l’attribut « Lecture seule » du fichier workspace.sqlite et les droits sur le dossier.',
    );
    expect(readOnly.details).toMatchObject({ code: 'SQLITE_READONLY', message: 'attempt to write a readonly database' });
    // Code étendu (SQLITE_READONLY_DBMOVED) : même famille.
    expect((explainWorkspaceFsFailure(sqlite('SQLITE_READONLY_DBMOVED', 'x'), '/Espaces/E', 'ouvert') as PosError).details).toMatchObject({ code: 'SQLITE_READONLY' });
    const full = explainWorkspaceFsFailure(sqlite('SQLITE_FULL', 'database or disk is full'), '/Espaces/E', 'créé') as PosError;
    expect(full.message).toBe('L’Espace de travail n’a pas pu être créé dans ce dossier. Espace disque insuffisant à l’emplacement choisi. Libérez de la place ou choisissez un autre support.');
    expect(full.details).toMatchObject({ code: 'SQLITE_FULL' });
    const longDir = join(env.root, ...Array<string>(12).fill('Dossier très long'), 'Espace');
    const io = explainWorkspaceFsFailure(sqlite('SQLITE_IOERR_READ', 'disk I/O error'), longDir, 'ouvert') as PosError;
    expect(io.message).toContain('Erreur de lecture ou d’écriture sur le support');
    expect(io.message).toContain(`Le chemin du dossier est long (${longDir.length} caractères)`);
    expect(io.details).toMatchObject({ code: 'SQLITE_IOERR' });
    // Base lue mais endommagée (SQLITE_CORRUPT, SQLITE_NOTADB) : défaut de contenu, rendu tel quel ; manque de mémoire
    // (SQLITE_IOERR_NOMEM) : pas une faute du support (MC79-CO-7). Un code qui ne fait que commencer comme un code connu
    // (SQLITE_IOERRX) n'est pas reconnu.
    for (const code of ['SQLITE_CORRUPT', 'SQLITE_NOTADB', 'SQLITE_IOERR_NOMEM', 'SQLITE_CORRUPT_INDEX', 'SQLITE_IOERRX']) {
      const corrupt = sqlite(code, 'file is not a database');
      expect(explainWorkspaceFsFailure(corrupt, '/Espaces/E', 'ouvert')).toBe(corrupt);
    }
  });

  describe('sauvegarde préalable à une mise à jour (MC78-CO-2, MC79-CO-2, MC79-CO-9)', () => {
    const longDir = () => join(env.root, ...Array<string>(12).fill('Dossier très long'), 'Espace');
    // Base factice : lit l'identifiant de l'espace (clé de sauvegarde gardée au coffre, D-325 : jamais de sauvegarde en
    // clair), puis échoue à l'instantané.
    const failing = (error: unknown) =>
      ({
        get: () => ({ x: 1 }),
        all: () => [{ key: 'id', value: 'espace-essai' }],
        run: () => {
          throw error;
        },
      }) as unknown as Db;
    /** Coffre du poste disponible : la sauvegarde automatique est chiffrée par une clé d'espace qu'il garde. */
    const secrets = () => new MemorySecretStore();
    const prefix = 'La sauvegarde automatique préalable à la mise à jour de l’Espace de travail (sous-dossier « files/backup/auto ») n’a pas pu être menée : ouverture annulée, l’Espace de travail n’a pas été modifié. ';

    it('sauvegarde préalable refusée par le système sur un chemin long : expliquée, rien laissé', async () => {
      const dir = longDir();
      mkdirSync(join(dir, 'files'), { recursive: true });
      const cantOpen = Object.assign(new Error('unable to open database file'), { name: 'SqliteError', code: 'SQLITE_CANTOPEN' });
      const err = await backupBeforeMigrate({ directory: dir, db: failing(cantOpen), pending: ['demo.0001_table'], appVersion: '0.0.0-test', secrets: secrets() }).then(
        () => null,
        (e: unknown) => e as PosError,
      );
      expect(err).toMatchObject({ code: 'VALIDATION', details: expect.objectContaining({ pending: ['demo.0001_table'] }) });
      expect(err!.message.startsWith(prefix)).toBe(true);
      expect((err!.message.match(/caractères\)/g) ?? []).length).toBeLessThanOrEqual(1);
      expect(existsSync(join(dir, 'files', 'backup'))).toBe(false);
      // Sous Windows, le dossier temporaire de la sauvegarde dépasse déjà la borne d'un chemin avant l'instantané : le
      // refus vient de `mkdtemp` (sans préfixe de chemin long), expliqué de même (recette de nuit du 2026-10-06 sur
      // b1355c92). Ailleurs, l'instantané est atteint et refusé par SQLite.
      if (process.platform !== 'win32') {
        expect(err!.details).toMatchObject({ code: 'SQLITE_CANTOPEN' });
        expect(err!.message.match(/caractères\)/g)).toHaveLength(1);
        // Cause liée au chemin : la longueur constatée est dite avant la cause (revue MC80-CO-5).
        expect(err!.message.startsWith(`${prefix}Le chemin du dossier de l’Espace de travail est long (${dir.length} caractères)`)).toBe(true);
        expect(err!.message).toContain('La sauvegarde n’a pas pu être créée : Fichier impossible à créer ou à ouvrir à cet emplacement');
      } else {
        // Sous Windows : la cause réelle est le refus de `mkdtemp` — ENOENT ou ENAMETOOLONG ; pour ENOENT, la
        // longueur est citée exactement une fois (revue MC80-CO-1).
        expect(['ENOENT', 'ENAMETOOLONG']).toContain((err!.details as { code?: string }).code);
        if ((err!.details as { code?: string }).code === 'ENOENT') {
          expect(err!.message.match(/caractères\)/g)).toHaveLength(1);
        }
      }
    });

    it('cause sans lien avec le chemin (un fichier à la place du dossier) : expliquée, longueur non citée', async () => {
      const dir = longDir();
      mkdirSync(join(dir, 'files'), { recursive: true });
      writeFileSync(join(dir, 'files', 'backup'), 'obstacle');
      const err = await backupBeforeMigrate({ directory: dir, db: failing(new Error('inutilisé')), pending: ['demo.0001_table'], appVersion: '0.0.0-test', secrets: secrets() }).then(
        () => null,
        (e: unknown) => e as PosError,
      );
      expect(err).toMatchObject({ code: 'VALIDATION', message: `${prefix}Le chemin indiqué contient un fichier là où un dossier est attendu.` });
      expect(err!.message).not.toContain('caractères');
    });

    // Revue MC80-CO-5 : un ENOENT de chemin long ne commence plus par « le support a peut-être été retiré » — la
    // longueur constatée est dite d'abord. ENOENT réel, partout : dossier sans manifeste (sa lecture rend ENOENT
    // après l'instantané, sous Linux) ou `mkdtemp` refusé (sans préfixe de chemin long, sous Windows : ENOENT
    // relevé en recette, ENAMETOOLONG toléré).
    it('refus ENOENT sur un chemin long : la longueur constatée est dite avant la cause', async () => {
      const dir = longDir();
      expect(dir.length).toBeGreaterThan(LONG_WORKSPACE_PATH);
      mkdirSync(join(dir, 'files'), { recursive: true }); // pas de manifeste : sa lecture rend ENOENT
      const db = new SqliteDb(':memory:');
      // Un espace ouvrable a toujours `workspace_meta` (core.0001_init, appliquée avant l'écriture du manifeste).
      db.exec('CREATE TABLE workspace_meta (key TEXT PRIMARY KEY, value TEXT NOT NULL)');
      db.run("INSERT INTO workspace_meta (key, value) VALUES ('id', 'espace-essai')");
      try {
        const err = await backupBeforeMigrate({ directory: dir, db, pending: ['demo.0001_table'], appVersion: '0.0.0-test', secrets: secrets() }).then(
          () => null,
          (e: unknown) => e as PosError,
        );
        expect(err).toMatchObject({ code: 'VALIDATION' });
        const code = (err!.details as { code?: string }).code;
        if (process.platform === 'win32') expect(['ENOENT', 'ENAMETOOLONG']).toContain(code);
        else expect(code).toBe('ENOENT');
        if (code === 'ENOENT') {
          expect((err!.message.match(/caractères\)/g) ?? []).length).toBe(1);
          const longueur = err!.message.indexOf('est long');
          const introuvable = err!.message.indexOf('introuvable');
          expect(longueur).toBeGreaterThanOrEqual(0);
          expect(introuvable).toBeGreaterThan(longueur);
        }
      } finally {
        db.close();
      }
    });

    it('défaut du logiciel : reste une erreur interne', async () => {
      // Chemin court : le défaut est atteint sur tous les systèmes (un chemin long est refusé plus tôt sous Windows).
      const dir = join(env.root, 'Espace court');
      mkdirSync(join(dir, 'files'), { recursive: true });
      // Le message du défaut simulé est exigé : un refus plus tôt, d'une autre cause, donnerait aussi INTERNAL
      // (revue MC80-CO-4).
      await expect(
        backupBeforeMigrate({ directory: dir, db: failing(new TypeError('Cannot read properties of undefined')), pending: ['demo.0001_table'], appVersion: '0.0.0-test', secrets: secrets() }),
      ).rejects.toMatchObject({ code: 'INTERNAL', message: expect.stringContaining('Cannot read properties of undefined') });
      expect(existsSync(join(dir, 'files', 'backup'))).toBe(false);
    });

    // Revue MC79-B-4 (correction MC79-CO-1 sans essai) : `SQLITE_READONLY` rendu par la base pendant l'instantané
    // est un défaut du logiciel (la connexion de la sauvegarde écrit) — erreur interne, jamais une faute de
    // l'utilisateur expliquée.
    it('lecture seule rendue par SQLite pendant l’instantané : erreur interne (SQLITE_READONLY hors des raisons)', async () => {
      const dir = join(env.root, 'Espace');
      mkdirSync(join(dir, 'files'), { recursive: true });
      const readOnly = Object.assign(new Error('attempt to write a readonly database'), { name: 'SqliteError', code: 'SQLITE_READONLY' });
      await expect(backupBeforeMigrate({ directory: dir, db: failing(readOnly), pending: ['demo.0001_table'], appVersion: '0.0.0-test', secrets: secrets() })).rejects.toMatchObject({
        code: 'INTERNAL',
        message: expect.stringContaining('readonly'),
      });
      expect(existsSync(join(dir, 'files', 'backup'))).toBe(false);
    });
  });

  describe('restauration refusée par le système (revue MC80-CO-5 : longueur constatée citée, information d’abord)', () => {
    it('dossier de restauration au chemin trop long (nom > 255) : refus expliqué, longueur constatée en tête', async () => {
      const target = join(env.root, 'x'.repeat(300), 'Espace de travail restauré');
      const err = await restoreArchive('archive-inexistante.posbackup', target, []).then(
        () => null,
        (e: unknown) => e as PosError,
      );
      expect(err).toMatchObject({ code: 'VALIDATION', details: expect.objectContaining({ directory: target }) });
      // Sous Windows le refus d'un nom de plus de 255 peut rendre ENOENT (recette :26) : les deux mènent à la
      // phrase de longueur en tête.
      expect(['ENOENT', 'ENAMETOOLONG']).toContain((err!.details as { code?: string }).code);
      expect(err!.message).toMatch(new RegExp(`^La restauration a échoué : Le chemin du dossier choisi est long \\(${target.length} caractères\\)`));
    });

    it('dossier de restauration long au-delà de la borne Windows : refus du temporaire expliqué ; archive introuvable non imputée au dossier', async () => {
      const target = join(env.root, ...Array<string>(12).fill('dossier-au-nom-assez-long'), 'Espace de travail restauré');
      expect(target.length).toBeGreaterThan(LONG_WORKSPACE_PATH);
      const archive = join(env.root, 'archive-inexistante.posbackup');
      const err = await restoreArchive(archive, target, []).then(
        () => null,
        (e: unknown) => e as PosError,
      );
      const code = (err!.details as { code?: string }).code;
      if (process.platform === 'win32') {
        expect(err).toMatchObject({ code: 'VALIDATION' });
        // `mkdtemp` (sans préfixe de chemin long) est refusé avant l'ouverture de l'archive — longueur en tête.
        expect(['ENOENT', 'ENAMETOOLONG']).toContain(code);
        expect(err!.message.startsWith(`La restauration a échoué : Le chemin du dossier choisi est long (${target.length} caractères)`)).toBe(true);
        if (code === 'ENOENT') {
          expect(err!.message.indexOf('est long')).toBeLessThan(err!.message.indexOf('introuvable'));
        }
      } else {
        // Ailleurs le temporaire est créé et l'archive introuvable est atteinte : ce `ENOENT` porte l'archive,
        // hors de l'arborescence du dossier — la longueur du dossier n'est pas citée.
        expect(err).toMatchObject({ code: 'NOT_FOUND', details: expect.objectContaining({ path: archive, message: expect.stringContaining('ENOENT') }) });
        expect(err!.message).toContain('introuvable');
        expect(err!.message).not.toContain('caractères');
      }
    });
  });

  it('code SQLite étendu (SQLITE_CANTOPEN_ISDIR) reconnu par son code primaire', () => {
    const isdir = Object.assign(new Error('unable to open database file'), { name: 'SqliteError', code: 'SQLITE_CANTOPEN_ISDIR' });
    expect(PosError.is(explainWorkspaceFsFailure(isdir, '/x', 'ouvert'))).toBe(true);
  });

  it('code du système connu sur un chemin long : message du code et longueur ; inconnu : code cité', () => {
    const longDir = `/${'d'.repeat(LONG_WORKSPACE_PATH)}`;
    const eacces = explainWorkspaceFsFailure(Object.assign(new Error('EACCES: permission denied'), { code: 'EACCES' }), longDir, 'créé') as PosError;
    expect(eacces.message).toContain('Accès refusé');
    expect(eacces.message).toContain(`(${longDir.length} caractères)`);
    const odd = explainWorkspaceFsFailure(Object.assign(new Error('EWHATEVER'), { code: 'EWHATEVER' }), '/court', 'ouvert') as PosError;
    expect(odd.message).toBe('L’Espace de travail n’a pas pu être ouvert dans ce dossier. Le système a refusé l’opération (EWHATEVER).');
  });

  it('code libuv UNKNOWN (lecteur réseau ou support amovible interrompu sous Windows) : expliqué, jamais une erreur interne (MC66-CO-5)', () => {
    const e = explainWorkspaceFsFailure(Object.assign(new Error('UNKNOWN: unknown error, mkdir'), { code: 'UNKNOWN' }), '/Espaces/E', 'créé') as PosError;
    expect(PosError.is(e)).toBe(true);
    expect(e.message).toBe(
      'L’Espace de travail n’a pas pu être créé dans ce dossier. Erreur inconnue du système de fichiers (lecteur réseau ou support amovible interrompu ?).',
    );
    expect(e.details).toMatchObject({ code: 'UNKNOWN', message: 'UNKNOWN: unknown error, mkdir' });
    // Le code porté par `info.code` est admis de même.
    const viaInfo = explainWorkspaceFsFailure(
      Object.assign(new Error('x'), { code: 'ERR_FS_UNKNOWN', info: { code: 'UNKNOWN' } }),
      '/Espaces/E',
      'ouvert',
    ) as PosError;
    expect(PosError.is(viaInfo)).toBe(true);
    expect(viaInfo.details).toMatchObject({ code: 'UNKNOWN' });
  });

  it('défaut du logiciel ou refus déjà expliqué : rendus tels quels', () => {
    const bug = new TypeError('Cannot read properties of undefined');
    expect(explainWorkspaceFsFailure(bug, '/x', 'créé')).toBe(bug);
    const sqliteOther = Object.assign(new Error('no such table'), { name: 'SqliteError', code: 'SQLITE_ERROR' });
    expect(explainWorkspaceFsFailure(sqliteOther, '/x', 'créé')).toBe(sqliteOther);
    const pos = new PosError('WORKSPACE_EXISTS', 'Un espace de travail existe déjà dans ce dossier.');
    expect(explainWorkspaceFsFailure(pos, '/x', 'créé')).toBe(pos);
  });
});
