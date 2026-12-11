/**
 * SAV-6b (UC-02, UC-03, REV-DE-3 e ; chantier SAV-FINALISATION, tranche T-B) : `backup.checkDirectory` dit si le dossier
 * proposé pour un espace (création à l'accueil, restauration) est synchronisé par un service de nuage, et propose un dossier
 * du PC (`<profil>/Project OS/<nom>`). Jamais un refus ; sans espace ouvert (accueil) comme avec ; en équipe, toujours
 * permise (ligne `always(…, POSTE)` du catalogue) : un Observateur l'appelle sans qu'aucun refus soit inscrit au Journal.
 * Profil simulé : `HOME` du processus d'essai renvoyé vers un dossier temporaire (détection réelle, `os.homedir()`).
 */
import { existsSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { buildRules } from '../../src/core/access/catalog';
import { API_MODULE_PARAMS } from '../../src/core/contracts/api';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
let home: string;

beforeEach(() => {
  env = testEnv();
  home = join(env.root, 'profil');
  mkdirSync(join(home, 'Dropbox'), { recursive: true });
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
    const r = await app.call('backup.checkDirectory', { path: join(home, 'Dropbox', 'Projets', 'Mon espace'), name: 'Mon espace' });
    expect(r).toEqual({ synced: { service: 'Dropbox', root: join(home, 'Dropbox') }, alternative: join(home, 'Project OS', 'Mon espace') });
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
    for (const path of [join(env.workspacesDir, 'Mon espace'), join(home, 'Documents', 'Project OS', 'X'), join(home, 'DropboxX', 'Y')]) {
      expect(await app.call('backup.checkDirectory', { path, name: 'X' })).toEqual({ synced: null, alternative: null });
    }
  });

  it('chemin relatif : rien n’est dit (jamais un refus)', async () => {
    const app = env.makeApp();
    expect(await app.call('backup.checkDirectory', { path: 'Dropbox/espace' })).toEqual({ synced: null, alternative: null });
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

  it('catalogue : toujours permise, concerne le poste (comme `workspace.suggestDirectory`)', () => {
    const rule = buildRules(API_MODULE_PARAMS).get('backup.checkDirectory');
    expect(rule).toMatchObject({ status: 'always', nature: 'read', group: 'backup' });
    expect(rule?.always).toBe(buildRules(API_MODULE_PARAMS).get('workspace.suggestDirectory')?.always);
  });

  it('en équipe, un Observateur l’appelle : réponse rendue, aucun refus inscrit au Journal', async () => {
    const app = env.makeApp();
    await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Équipe' });
    const owner = (await app.call('access.enableTeam', { confirm: true })).currentAccount!;
    const eve = await app.call('access.createAccount', { name: 'Ève' });
    const role = await app.call('access.createRole', { name: 'Observateur', fromPreset: 'observateur' });
    await app.call('access.assign', { accountId: eve.id, roleId: role.id, scope: { kind: 'workspace' } });
    const seq0 = (await app.call('history.list', { limit: 1 }))[0]?.seq ?? 0;
    await app.call('access.selectAccount', { accountId: eve.id });
    const r = await app.call('backup.checkDirectory', { path: join(env.workspacesDir, 'Autre') });
    expect(r).toEqual({ synced: null, alternative: null });
    await app.call('access.selectAccount', { accountId: owner.id });
    const denied = (await app.call('history.list', { limit: 500 })).filter((e) => e.seq > seq0 && e.action === 'access.denied');
    expect(denied).toEqual([]);
  });
});
