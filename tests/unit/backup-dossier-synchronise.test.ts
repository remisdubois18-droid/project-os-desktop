/**
 * SAV-6 (REV-DE-3 e, UC-02) : un dossier synchronisé par OneDrive ou un service semblable est reconnu, même s'il n'existe
 * pas encore ; un dossier du PC est proposé à la place. Chemins Windows et macOS simulés (résolution identité injectée) ;
 * chemins Linux réels pour la résolution par l'aide commune (lien vers une racine synchronisée).
 */
import { mkdirSync, mkdtempSync, rmSync, symlinkSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { detectSyncedFolder, suggestLocalAlternative } from '../../src/backend/modules/backup/synced-folder';

const id = (p: string) => p;
const win = (env: NodeJS.ProcessEnv = {}) => ({ platform: 'win32' as const, home: 'C:\\Users\\marc', env, resolve: id, exists: () => false });

describe('dossier synchronisé sous Windows', () => {
  it.each([
    ['OneDrive personnel (variable)', 'C:\\Users\\marc\\OneDrive\\Documents\\Project OS\\Projets 2026', { OneDrive: 'C:\\Users\\marc\\OneDrive' }, 'OneDrive'],
    ['OneDrive professionnel, Documents redirigé', 'C:\\Users\\marc\\OneDrive - Ville de Exempleville\\Documents\\Project OS\\Espace', { OneDriveCommercial: 'C:\\Users\\marc\\OneDrive - Ville de Exempleville' }, 'OneDrive'],
    ['OneDrive sans variable, dossier du profil', 'C:\\Users\\marc\\OneDrive - Contoso\\Project OS\\A', {}, 'OneDrive'],
    ['casse différente', 'c:\\users\\MARC\\onedrive\\documents\\x', { OneDrive: 'C:\\Users\\marc\\OneDrive' }, 'OneDrive'],
    ['racine OneDrive hors du profil (variable)', 'D:\\Synchro\\OneDrive\\Projets', { OneDrive: 'D:\\Synchro\\OneDrive' }, 'OneDrive'],
    ['Dropbox', 'C:\\Users\\marc\\Dropbox\\Project OS\\Espace', {}, 'Dropbox'],
    ['Dropbox d’équipe', 'C:\\Users\\marc\\Dropbox (Ville)\\Espace', {}, 'Dropbox'],
    ['Google Drive, lecteur virtuel', 'G:\\Mon Drive\\Project OS\\Espace', {}, 'Google Drive'],
    ['Google Drive, anglais', 'G:\\My Drive\\Espace', {}, 'Google Drive'],
    ['iCloud Drive', 'C:\\Users\\marc\\iCloudDrive\\Espace', {}, 'iCloud Drive'],
    ['Nextcloud', 'C:\\Users\\marc\\Nextcloud\\Espace', {}, 'Nextcloud'],
    ['Box', 'C:\\Users\\marc\\Box\\Espace', {}, 'Box'],
  ])('%s', (_label, path, env, service) => {
    expect(detectSyncedFolder(path, win(env))).toMatchObject({ service });
  });

  it.each([
    ['Documents non redirigé', 'C:\\Users\\marc\\Documents\\Project OS\\Espace'],
    ['dossier au nom proche hors du profil', 'D:\\OneDrive-notes\\Espace'],
    ['dossier au nom proche dans le profil', 'C:\\Users\\marc\\OneDriveArchive\\Espace'],
    ['« ..x » à côté de la racine', 'C:\\Users\\marc\\OneDrive..x\\Espace'],
    ['racine de la variable seulement préfixe', 'C:\\Users\\marc\\OneDriveTemp\\x'],
    ['disque local', 'D:\\Projets\\Espace'],
    ['Mon Drive hors d’une racine de lecteur', 'C:\\Users\\marc\\Documents\\Mon Drive\\x'],
    ['partage réseau', '\\\\serveur\\partage\\Espace'],
  ])('non signalé : %s', (_label, path) => {
    expect(detectSyncedFolder(path, win({ OneDrive: 'C:\\Users\\marc\\OneDrive' }))).toBeNull();
  });

  it('variable vide ou relative ignorée ; jamais d’exception', () => {
    expect(detectSyncedFolder('C:\\Projets\\x', win({ OneDrive: '' }))).toBeNull();
    expect(detectSyncedFolder('C:\\Projets\\x', win({ OneDrive: 'OneDrive' }))).toBeNull();
    expect(detectSyncedFolder('C:\\x', { ...win(), resolve: () => { throw new Error('boom'); } })).toBeNull();
  });
});

describe('dossier synchronisé sous macOS', () => {
  const mac = { platform: 'darwin' as const, home: '/Users/marc', env: {}, resolve: id };
  it.each([
    ['/Users/marc/Library/CloudStorage/OneDrive-Personnel/Espace', 'OneDrive'],
    ['/Users/marc/Library/CloudStorage/GoogleDrive-marc@exemple.fr/Mon Drive/Espace', 'Google Drive'],
    ['/Users/marc/Library/Mobile Documents/com~apple~CloudDocs/Espace', 'iCloud Drive'],
    ['/Users/marc/Dropbox/Espace', 'Dropbox'],
    ['/users/MARC/dropbox/Espace', 'Dropbox'],
  ])('%s', (path, service) => {
    expect(detectSyncedFolder(path, mac)).toMatchObject({ service });
  });
  it('dossier du profil ordinaire non signalé', () => {
    expect(detectSyncedFolder('/Users/marc/Documents/Project OS/Espace', mac)).toBeNull();
    expect(detectSyncedFolder('/Users/marc/Library/Application Support/x', mac)).toBeNull();
  });
});

describe('résolution réelle (Linux) : dossier proposé inexistant, lien vers une racine synchronisée', () => {
  let root: string;
  afterEach(() => rmSync(root, { recursive: true, force: true }));
  it.runIf(process.platform !== 'win32')('dossier absent sous OneDrive, et lien du profil vers la racine', () => {
    root = mkdtempSync(join(tmpdir(), 'sav-synchro-'));
    const home = join(root, 'home');
    const cloud = join(home, 'OneDrive');
    mkdirSync(join(cloud, 'Documents'), { recursive: true });
    // Dossier proposé encore inexistant : l'ancêtre existant est résolu.
    expect(detectSyncedFolder(join(cloud, 'Documents', 'Project OS', 'Neuf'), { platform: 'linux', home, env: {} })).toMatchObject({ service: 'OneDrive' });
    // « Documents » du profil devenu un lien vers OneDrive : reconnu par la cible.
    mkdirSync(join(root, 'ailleurs'), { recursive: true });
    symlinkSync(join(cloud, 'Documents'), join(home, 'Documents'));
    expect(detectSyncedFolder(join(home, 'Documents', 'Project OS', 'Neuf'), { platform: 'linux', home, env: {} })).toMatchObject({ service: 'OneDrive' });
    expect(detectSyncedFolder(join(root, 'ailleurs', 'Espace'), { platform: 'linux', home, env: {} })).toBeNull();
  });
});

describe('dossier du PC proposé à la place', () => {
  it('<profil>\\Project OS\\<nom>, numéroté s’il existe', () => {
    const taken = new Set(['C:\\Users\\marc\\Project OS\\Projets 2026']);
    const opts = { ...win({ OneDrive: 'C:\\Users\\marc\\OneDrive' }), exists: (p: string) => taken.has(p) };
    expect(suggestLocalAlternative('C:\\Users\\marc\\OneDrive\\Documents\\Project OS\\Projets 2026', opts)).toBe('C:\\Users\\marc\\Project OS\\Projets 2026 (2)');
    expect(suggestLocalAlternative('C:\\Users\\marc\\OneDrive\\Documents\\Project OS\\Autre', opts)).toBe('C:\\Users\\marc\\Project OS\\Autre');
  });
  it('aucune proposition si le profil lui-même est synchronisé', () => {
    const opts = { ...win({ OneDrive: 'C:\\Users\\marc' }) };
    expect(suggestLocalAlternative('C:\\Users\\marc\\Documents\\Project OS\\X', opts)).toBeNull();
  });
});
