/**
 * SAV-6b (UC-02, UC-03, REV-DE-3 e ; chantier SAV-FINALISATION, tranche T-B) : `backup.checkDirectory` dit si le dossier
 * proposé pour un espace (création à l'accueil, restauration) est synchronisé par un service de nuage, et propose un dossier
 * du PC (`<profil>/Project OS/<nom>`). Jamais un refus ; sans espace ouvert (accueil) comme avec.
 * Profil simulé : `HOME` du processus d'essai renvoyé vers un dossier temporaire (détection réelle, `os.homedir()`).
 */
import { existsSync, mkdirSync, realpathSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { testEnv, type TestEnv } from '../helpers/backend';
import { deepFolderWarning } from '../../src/core/domain/deep-folder';

let env: TestEnv;
let home: string;

beforeEach(() => {
  env = testEnv();
  mkdirSync(join(env.root, 'profil', 'Dropbox'), { recursive: true });
  // Profil sous son chemin réel : sous Windows, le dossier temporaire est souvent écrit en nom court (RUNNER~1) et la détection
  // rend la racine du service sous le chemin réel (nom long) ; les attendus partent donc du chemin réel.
  home = realpathSync.native(join(env.root, 'profil'));
  vi.stubEnv('HOME', home);
  vi.stubEnv('USERPROFILE', home);
});

afterEach(() => {
  vi.unstubAllEnvs();
  env.cleanup();
});

describe('backup.checkDirectory (SAV-6b)', () => {
  it('sans espace ouvert : dossier sous ~/Dropbox signalé, dossier du PC proposé avec le nom donné', async () => {
    const app = env.makeApp();
    const path = join(home, 'Dropbox', 'Projets', 'Mon Espace de travail');
    const r = await app.call('backup.checkDirectory', { path, name: 'Mon Espace de travail' });
    // Dossier temporaire des essais : profond sous Windows (D-420), l'avertissement s'y ajoute alors (recette du 17/12).
    expect(r).toEqual({ synced: { service: 'Dropbox', root: join(home, 'Dropbox') }, alternative: join(home, 'Project OS', 'Mon Espace de travail'), deepFolder: deepFolderWarning(path, process.platform) });
    // La vérification n'écrit rien : le dossier proposé n'est pas créé (relecture C de T-B).
    expect(existsSync(join(home, 'Project OS'))).toBe(false);
  });

  it('sans nom : le dernier segment du dossier ; une proposition existante est numérotée', async () => {
    const app = env.makeApp();
    mkdirSync(join(home, 'Project OS', 'Restauré'), { recursive: true });
    const r = await app.call('backup.checkDirectory', { path: join(home, 'Dropbox', 'Restauré') });
    expect(r.alternative).toBe(join(home, 'Project OS', 'Restauré (2)'));
  });

  it('hors d’un dossier synchronisé : rien n’est dit, aucune proposition', async () => {
    const app = env.makeApp();
    for (const path of [join(env.workspacesDir, 'Mon Espace de travail'), join(home, 'Documents', 'Project OS', 'X'), join(home, 'DropboxX', 'Y')]) {
      expect(await app.call('backup.checkDirectory', { path, name: 'X' })).toEqual({ synced: null, alternative: null, deepFolder: deepFolderWarning(path, process.platform) });
    }
  });

  it('chemin relatif : rien n’est dit (jamais un refus)', async () => {
    const app = env.makeApp();
    expect(await app.call('backup.checkDirectory', { path: 'Dropbox/espace' })).toEqual({ synced: null, alternative: null, deepFolder: null });
  });

  it('nom invalide : le dossier reste signalé, sans proposition', async () => {
    const app = env.makeApp();
    const r = await app.call('backup.checkDirectory', { path: join(home, 'Dropbox', 'A'), name: '../B' });
    expect(r.synced).toMatchObject({ service: 'Dropbox' });
    expect(r.alternative).toBeNull();
  });

  it('paramètres contrôlés par le contrat : chemin vide refusé', async () => {
    const app = env.makeApp();
    await expect(app.call('backup.checkDirectory', { path: '' })).rejects.toMatchObject({ code: 'VALIDATION' });
  });
});
