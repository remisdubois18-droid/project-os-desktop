/**
 * SAV-6 (REV-DE-3 e, UC-02) : un dossier synchronisé par OneDrive ou un service semblable est reconnu, même s'il n'existe
 * pas encore ; un dossier du PC est proposé à la place. Chemins Windows et macOS simulés (résolution identité injectée) ;
 * chemins Linux réels pour la résolution par l'aide commune (lien vers une racine synchronisée).
 */
import { mkdirSync, mkdtempSync, rmSync, symlinkSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, win32 } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { defaultWorkspacesRoot, detectSyncedFolder, suggestLocalAlternative } from '../../src/backend/modules/backup/synced-folder';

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

describe('corrections de la relecture du 2026-10-24', () => {
  it('bibliothèque SharePoint synchronisée sous <profil>\\<organisation>', () => {
    const env = { OneDriveCommercial: 'C:\\Users\\marc\\OneDrive - Ville de Exempleville' };
    expect(detectSyncedFolder('C:\\Users\\marc\\Ville de Exempleville\\DSI - Documents\\Project OS\\E', win(env))).toMatchObject({ service: 'OneDrive (SharePoint)' });
    // Organisation connue par le seul chemin d'un dossier OneDrive : non reconnue sans variable (limite écrite).
    expect(detectSyncedFolder('C:\\Users\\marc\\Ville de Exempleville\\DSI - Documents\\E', win())).toBeNull();
    // Le dossier de l'organisation lui-même (sans bibliothèque) n'est pas une bibliothèque.
    expect(detectSyncedFolder('C:\\Users\\marc\\Ville de Exempleville', win(env))).toBeNull();
  });

  it('un enfant nommé « ..x » sous la racine est sous la racine', () => {
    // Hors du profil : seule la variable peut reconnaître le dossier.
    expect(detectSyncedFolder('D:\\OD\\..x\\E', win({ OneDrive: 'D:\\OD' }))).toMatchObject({ service: 'OneDrive' });
    expect(detectSyncedFolder('/data/od/..cache/E', { platform: 'linux', home: '/home/marc', env: { OneDrive: '/data/od' }, resolve: id })).toMatchObject({ service: 'OneDrive' });
  });

  it('chemin relatif ou réseau : rien n’est dit, sans résolution', () => {
    let resolved = 0;
    const counting = { ...win({ OneDrive: 'OneDrive' }), resolve: (p: string) => (resolved++, p) };
    expect(detectSyncedFolder('OneDrive\\x', counting)).toBeNull();
    expect(detectSyncedFolder('\\\\serveur\\partage\\OneDrive\\x', counting)).toBeNull();
    expect(resolved).toBe(0);
    // Variable relative : jamais résolue contre le dossier courant.
    expect(detectSyncedFolder(win32.resolve('OneDrive', 'x'), win({ OneDrive: 'OneDrive' }))).toBeNull();
  });

  it('variable OneDrive comparée telle quelle et résolue', () => {
    const mapped = (m: Record<string, string>) => (p: string) => m[p] ?? p;
    // Racine qui est un lien : le chemin réel du dossier est sous la cible de la variable.
    const viaTarget = { ...win({ OneDrive: 'C:\\Users\\marc\\OneDrive' }), resolve: mapped({ 'C:\\Users\\marc\\OneDrive': 'E:\\Nuage\\OneDrive' }) };
    expect(detectSyncedFolder('E:\\Nuage\\OneDrive\\x', viaTarget)).toMatchObject({ service: 'OneDrive' });
    // Racine résolue ailleurs, chemin resté sous le texte de la variable.
    const viaText = { ...win({ OneDrive: 'D:\\OD' }), resolve: mapped({ 'D:\\OD': 'F:\\autre' }) };
    expect(detectSyncedFolder('D:\\OD\\x', viaText)).toMatchObject({ service: 'OneDrive' });
  });

  it('macOS : casse ignorée aussi pour Library et CloudStorage', () => {
    const mac = { platform: 'darwin' as const, home: '/Users/marc', env: {}, resolve: id };
    expect(detectSyncedFolder('/Users/marc/library/cloudstorage/OneDrive-Perso/E', mac)).toMatchObject({ service: 'OneDrive' });
  });

  it('profil résolu : un profil vu par un lien est reconnu', () => {
    const resolve = (p: string) => p.replace(/^\/home\/lien/, '/data/marc');
    expect(detectSyncedFolder('/data/marc/Dropbox/E', { platform: 'linux', home: '/home/lien', env: {}, resolve })).toMatchObject({ service: 'Dropbox', root: '/data/marc/Dropbox' });
  });

  it('proposition du PC : bornée, prudente, nom fourni gardé entier et contrôlé', () => {
    const always = { ...win(), exists: () => true };
    expect(suggestLocalAlternative('C:\\Users\\marc\\OneDrive\\Projets', always)).toBeNull();
    let calls = 0;
    expect(suggestLocalAlternative('C:\\Users\\marc\\OneDrive\\Projets', { ...win(), exists: () => (calls++, true) })).toBeNull();
    expect(calls).toBeLessThanOrEqual(100);
    const throwing = { ...win(), exists: () => { throw new Error('EACCES'); } };
    expect(suggestLocalAlternative('C:\\Users\\marc\\OneDrive\\Projets', throwing)).toBeNull();
    expect(suggestLocalAlternative('C:\\Users\\marc\\OneDrive\\x', { ...win(), name: 'Travaux' })).toBe('C:\\Users\\marc\\Project OS\\Travaux');
    expect(suggestLocalAlternative('C:\\Users\\marc\\OneDrive\\Projets (2026)', win())).toBe('C:\\Users\\marc\\Project OS\\Projets (2026)');
    expect(suggestLocalAlternative('C:\\x', { ...win(), name: 'Budget (3)' })).toBe('C:\\Users\\marc\\Project OS\\Budget (3)');
    for (const name of ['..\\..\\Windows', 'a/b', 'C:\\Temp', 'Projets.', 'Projets ', ' Projets', '..']) {
      expect(suggestLocalAlternative('C:\\x', { ...win(), name })).toBeNull();
    }
    expect(suggestLocalAlternative('relatif\\Projets', win())).toBeNull();
    expect(suggestLocalAlternative('C:\\', { ...win(), name: '' })).toBeNull();
    expect(suggestLocalAlternative('C:\\x', { ...win(), name: '.' })).toBeNull();
  });
});

describe('corrections de la relecture ciblée du 2026-10-24 (détection)', () => {
  it('SharePoint : ni « OneDrive - Personal », ni une organisation dont OneDrive est hors du profil', () => {
    expect(detectSyncedFolder('C:\\Users\\marc\\Personal\\Lib\\E', win({ OneDrive: 'C:\\Users\\marc\\OneDrive - Personal' }))).toBeNull();
    expect(detectSyncedFolder('C:\\Users\\marc\\Ville\\Lib\\E', win({ OneDriveCommercial: 'D:\\Synchro\\OneDrive - Ville' }))).toBeNull();
    expect(detectSyncedFolder('C:\\Users\\marc\\Ville\\Lib\\E', win({ OneDriveCommercial: 'C:\\Users\\marc\\OneDrive - Ville' }))).toMatchObject({ service: 'OneDrive (SharePoint)' });
  });

  it('Google Drive seulement à la racine d’un lecteur (lecteur réseau résolu en partage : non)', () => {
    const resolve = (p: string) => p.replace(/^Z:\\/i, '\\\\srv\\part\\');
    expect(detectSyncedFolder('Z:\\Mon Drive\\E', { ...win(), resolve })).toBeNull();
    expect(detectSyncedFolder('G:\\Mon Drive\\E', win())).toMatchObject({ service: 'Google Drive' });
  });

  it('sous POSIX, « // » en tête n’est pas un partage', () => {
    expect(detectSyncedFolder('//Users/marc/Dropbox/x', { platform: 'darwin', home: '/Users/marc', env: {}, resolve: id })).toMatchObject({ service: 'Dropbox' });
  });
});

describe('FSE-07 (audit du 21/12/2026) : emplacement proposé pour les nouveaux espaces', () => {
  const documentsVille = 'C:\\Users\\marc\\OneDrive - Ville de Exempleville\\Documents';
  const env = { OneDriveCommercial: 'C:\\Users\\marc\\OneDrive - Ville de Exempleville' };

  it('Documents non synchronisé : Documents\\Project OS, comme avant', () => {
    expect(defaultWorkspacesRoot('C:\\Users\\marc\\Documents', 'C:\\Users\\marc', 'Project OS', win())).toBe('C:\\Users\\marc\\Documents\\Project OS');
  });

  it('Documents redirigé vers OneDrive par la DSI : le dossier du PC est proposé d’abord', () => {
    expect(defaultWorkspacesRoot(documentsVille, 'C:\\Users\\marc', 'Project OS', win(env))).toBe('C:\\Users\\marc\\Project OS');
  });

  it('profil lui-même synchronisé : rien de mieux à proposer, Documents reste', () => {
    const everything = { OneDrive: 'C:\\Users\\marc' };
    expect(defaultWorkspacesRoot('C:\\Users\\marc\\Documents', 'C:\\Users\\marc', 'Project OS', win(everything))).toBe('C:\\Users\\marc\\Documents\\Project OS');
  });
});
