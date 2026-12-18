/**
 * D-461 (suite de D-425) — dossiers du système, racine d'un disque, dossier qui contient le dossier personnel : règle unique
 * (`util/system-folders.ts`) de la confirmation d'un chemin tapé, reprise par la création et la restauration d'un espace et par le
 * dossier des documents. Windows simulé (casse ignorée, variables d'environnement du système) et POSIX.
 */
import { mkdirSync, mkdtempSync, rmSync, symlinkSync } from 'node:fs';
import { hostname, networkInterfaces, tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { broadFolderOf, refuseBroadFolder } from '../../src/backend/util/system-folders';

const WIN_ENV = { SystemRoot: 'C:\\Windows', ProgramFiles: 'C:\\Program Files', 'ProgramFiles(x86)': 'C:\\Program Files (x86)', ProgramData: 'C:\\ProgramData' };
const win = (path: string) => broadFolderOf(path, { platform: 'win32', home: 'C:\\Users\\camille', env: WIN_ENV });
const posix = (path: string) => broadFolderOf(path, { platform: 'linux', home: '/home/camille' });

describe('D-461 : dossiers trop larges ou du système', () => {
  it('Windows : racine de disque, dossiers du système (casse ignorée), dossier personnel et ses parents ; dossiers à soi acceptés', () => {
    for (const p of ['D:\\', 'E:/', '\\\\serveur\\partage']) expect(win(p), p).toBe('root');
    for (const p of ['C:\\Windows', 'c:\\windows\\System32', 'C:\\Program Files\\App', 'C:\\PROGRAM FILES (X86)', 'C:\\ProgramData\\Espace']) expect(win(p), p).toBe('system');
    for (const p of ['C:\\', 'C:\\Users', 'C:\\Users\\camille', 'c:\\users\\CAMILLE']) expect(win(p), p).toBe('home');
    for (const p of ['C:\\Users\\camille\\Documents\\Espace', 'D:\\Projets\\Espace', 'E:\\Sauvegardes', 'C:\\Windows-projets', '\\\\serveur\\partage\\Espace']) expect(win(p), p).toBeNull();
  });

  it('POSIX : racine, dossiers du système et ce qu’ils contiennent, points de montage généraux (eux seuls)', () => {
    expect(posix('/')).toBe('home');
    for (const p of ['/etc', '/usr/share/x', '/var/lib/espace', '/System/Library', '/Applications/X']) expect(posix(p), p).toBe('system');
    for (const p of ['/mnt', '/media', '/Volumes', '/opt', '/srv']) expect(posix(p), p).toBe('system');
    for (const p of ['/home', '/home/camille']) expect(posix(p), p).toBe('home');
    for (const p of ['/home/camille/Documents/Espace', '/mnt/cle-usb/Espace', '/media/camille/disque', '/opt/projets', '/etcetera']) expect(posix(p), p).toBeNull();
  });

  const root = mkdtempSync(join(tmpdir(), 'd461-'));
  afterAll(() => rmSync(root, { recursive: true, force: true }));

  it('sur la plateforme du poste : un lien vers un dossier du système est vu comme ce dossier', () => {
    if (process.platform === 'win32') return;
    const link = join(root, 'vers-etc');
    symlinkSync('/etc', link, 'dir');
    expect(broadFolderOf(join(link, 'espace'), { home: join(root, 'maison') })).toBe('system');
    mkdirSync(join(root, 'mien'));
    expect(broadFolderOf(join(root, 'mien', 'espace'), { home: join(root, 'maison') })).toBeNull();
  });

  it('relecture : dossier personnel rangé sous un lien, dossier du système par son chemin réel, racine acceptée pour les documents', () => {
    if (process.platform === 'win32') return;
    // Dossier personnel dont le chemin réel est ailleurs (Fedora Silverblue : /home -> /var/home) : ses sous-dossiers restent à soi.
    const varHome = join(root, 'var', 'home', 'alice');
    mkdirSync(join(varHome, 'Documents'), { recursive: true });
    const homeLink = join(root, 'home-alice');
    symlinkSync(varHome, homeLink, 'dir');
    expect(broadFolderOf(join(homeLink, 'Documents', 'Espace'), { home: homeLink })).toBeNull();
    // Un lien rangé dans le dossier personnel qui mène vers /etc reste un dossier du système.
    symlinkSync('/etc', join(varHome, 'vers-etc'), 'dir');
    expect(broadFolderOf(join(homeLink, 'vers-etc', 'x'), { home: homeLink })).toBe('system');
    // Dossier personnel rangé sous un dossier du système (comme /var/home) : ce qui est dedans n'est pas un dossier du système.
    expect(broadFolderOf('C:\\ProgramData\\maison\\alice\\Documents', { platform: 'win32', home: 'C:\\ProgramData\\maison\\alice', env: WIN_ENV })).toBeNull();
    expect(broadFolderOf('C:\\ProgramData\\autre', { platform: 'win32', home: 'C:\\ProgramData\\maison\\alice', env: WIN_ENV })).toBe('system');
    // Racine d'un disque qui n'est pas le disque système ou d'un partage : acceptée seulement avec `allowRoot` (dossier des documents :
    // disque USB dédié, disque de données, partage, comme avant D-461) ; jamais pour l'espace lui-même.
    const w = { platform: 'win32' as const, home: 'C:\\Users\\camille', env: WIN_ENV, allowRoot: true };
    for (const p of ['\\\\nas\\ProjectOS', 'P:\\', 'E:\\', 'D:\\', '\\\\localhost\\E$', '\\\\?\\E:\\']) {
      expect(broadFolderOf(p, w), p).toBeNull();
      expect(win(p), p).toBe('root');
    }
    expect(broadFolderOf('C:\\', w)).toBe('home');
    expect(broadFolderOf('C:\\Windows', w)).toBe('system');
    expect(broadFolderOf('/', { platform: 'linux', home: '/home/camille', allowRoot: true })).toBe('home');
    expect(broadFolderOf('/', { platform: 'linux', home: '/', allowRoot: true })).toBe('home');
  });

  it('seconde relecture : racine du disque système, dossier personnel à la racine, écritures de périphérique et partages administratifs', () => {
    // Profil sur D: : la racine de C: contient Windows, refusée même là où une racine est acceptée.
    const profilD = { platform: 'win32' as const, home: 'D:\\Users\\alice', env: WIN_ENV };
    expect(broadFolderOf('C:\\', profilD)).toBe('root');
    const docsD = { ...profilD, allowRoot: true };
    for (const p of ['C:\\', '\\\\localhost\\C$', '\\\\localhost.\\c$\\', '\\\\127.1\\C$', '\\\\127.0.1\\C$', '\\\\0x7f.1\\C$', '\\\\2130706433\\C$', '\\\\?\\C:\\']) {
      expect(broadFolderOf(p, docsD), p).toBe('system');
    }
    // Racine d'un autre disque du poste, même écrite en partage administratif : acceptée pour les documents.
    expect(broadFolderOf('\\\\localhost\\E$\\', docsD)).toBeNull();
    expect(broadFolderOf('\\\\127.0.0.2\\E$', docsD)).toBeNull();
    expect(broadFolderOf('\\\\nas\\ProjectOS', docsD)).toBeNull();
    // Dossier personnel à la racine (HOME=/) : aucune exemption, /etc reste du système.
    expect(broadFolderOf('/etc/projectos', { platform: 'linux', home: '/' })).toBe('system');
    expect(broadFolderOf('/srv', { platform: 'linux', home: '/' })).toBe('system');
    expect(broadFolderOf('/etc/projectos', { platform: 'linux', home: '/root' })).toBe('system');
    // Écritures de périphérique et partages administratifs de ce poste ramenées au chemin du disque.
    for (const p of ['\\\\?\\C:\\Windows\\Temp\\espace', '\\\\.\\C:\\Program Files\\x', '\\\\localhost\\C$\\Windows\\x', '\\\\127.0.0.1\\c$\\ProgramData\\x', '//localhost/C$/Windows']) {
      expect(win(p), p).toBe('system');
    }
    expect(win('\\\\?\\D:\\')).toBe('root');
    expect(win('\\\\?\\UNC\\nas\\partage')).toBe('root');
    for (const p of ['\\\\?\\Volume{0b1e2c3d-0000-0000-0000-000000000000}\\Windows', '\\\\?\\GLOBALROOT\\Device\\x', '\\\\.\\PhysicalDrive0']) expect(win(p), p).toBe('system');
    expect(win('\\\\?\\D:\\Projets\\Espace')).toBeNull();
  });

  it('quatrième relecture : valeurs de repli de Windows, écritures du poste, dossiers POSIX ajoutés', () => {
    // Variables du système absentes : %SystemDrive% (sinon C:) et ses dossiers ordinaires.
    const bare = (p: string, env: NodeJS.ProcessEnv = {}) => broadFolderOf(p, { platform: 'win32', home: 'D:\\Users\\alice', env, allowRoot: true });
    for (const p of ['C:\\Windows\\x', 'C:\\Program Files\\x', 'C:\\Program Files (x86)\\x', 'C:\\ProgramData\\x', 'C:\\']) expect(bare(p), p).toBe('system');
    expect(bare('E:\\')).toBeNull();
    for (const p of ['E:\\Windows', 'E:\\']) expect(bare(p, { SystemDrive: 'E:' }), p).toBe('system');
    expect(bare('C:\\', { SystemDrive: 'E:' })).toBeNull();
    expect(bare('C:\\Windows\\x', { windir: 'C:\\Windows' })).toBe('system');
    // Écritures de ce poste ramenées au disque : bouclage sous ses formes courtes, `localhost.`, nom complet du poste.
    const host = hostname().split('.')[0]!;
    for (const server of ['127.1', '127.0.1', '127.255.255.254', '0177.0.0.1', 'localhost.', 'LOCALHOST', host.toUpperCase(), `${host}.structure.local`, `${host}.structure.local.`]) {
      expect(win(`\\\\${server}\\C$\\Windows\\x`), server).toBe('system');
    }
    for (const server of ['128.0.0.1', '10.127.0.1', '127', `autre-${host}.structure.local`]) expect(win(`\\\\${server}\\C$\\Windows\\x`), server).toBeNull();
    // IPv6 de bouclage sous ses écritures ; adresse du poste écrite en un seul nombre hexadécimal.
    for (const server of ['[::1]', '0--1.ipv6-literal.net', '0-0-0-0-0-0-0-1.ipv6-literal.net']) expect(win(`\\\\${server}\\C$\\Windows\\x`), server).toBe('system');
    const own = Object.values(networkInterfaces()).flat().find((a) => a && a.family === 'IPv4' && !a.internal);
    if (own) {
      const hex = `0x${own.address.split('.').map((n) => Number(n).toString(16).padStart(2, '0')).join('')}`;
      expect(win(`\\\\${hex}\\C$\\Windows\\x`), hex).toBe('system');
    }
    // Partages cachés de ce poste : ADMIN$ est le dossier de Windows ; un autre (IPC$, PRINT$) est refusé ; sur un autre serveur, rien.
    const docs = { platform: 'win32' as const, home: 'D:\\Users\\alice', env: WIN_ENV, allowRoot: true };
    for (const p of ['\\\\localhost\\ADMIN$', '\\\\127.0.0.1\\admin$\\Temp', '\\\\localhost\\IPC$', '\\\\localhost\\print$\\x']) expect(broadFolderOf(p, docs), p).toBe('system');
    expect(broadFolderOf('\\\\nas\\ADMIN$', docs)).toBeNull();
    // POSIX : /private, /run, /root, /snap ; exemption du dossier personnel seulement s'il est rangé dans l'un d'eux, pas s'il en est un.
    for (const p of ['/private/etc', '/private/tmp/x', '/run/user/1000/x', '/root/Documents', '/snap/bin']) expect(posix(p), p).toBe('system');
    expect(broadFolderOf('/root/Documents/Espace', { platform: 'linux', home: '/root' })).toBe('system');
    expect(broadFolderOf('/root', { platform: 'linux', home: '/root' })).toBe('home');
    expect(broadFolderOf('/run/home/alice/Espace', { platform: 'linux', home: '/run/home/alice' })).toBeNull();
    expect(broadFolderOf('/run/autre', { platform: 'linux', home: '/run/home/alice' })).toBe('system');
    // Disques et partages montés par le bureau sous /run : ce qu'ils contiennent est à soi ; /run/media et /run/media/<personne>, non.
    for (const p of ['/run/media/camille/CLE', '/run/media/camille/CLE/Documents ProjectOS', '/run/user/1000/gvfs/smb-share:server=nas,share=projets/Docs']) {
      expect(posix(p), p).toBeNull();
    }
    for (const p of ['/run/media', '/run/media/camille', '/run/user/1000', '/run/user/1000/gvfs', '/run/lock/x']) expect(posix(p), p).toBe('system');
  });

  it('refus : phrase claire selon la raison, rien pour un dossier à soi', () => {
    expect(() => refuseBroadFolder('C:\\Windows\\Espace', 'un espace de travail', 'Rien n’a été créé.', { platform: 'win32', home: 'C:\\Users\\camille', env: WIN_ENV })).toThrow(
      'Ce dossier est la racine d’un disque ou un dossier du système : un espace de travail ne peut pas s’y trouver. Choisissez ou créez un dossier à vous, par exemple dans vos Documents. Rien n’a été créé.',
    );
    expect(() => refuseBroadFolder('/home/camille', 'le dossier des documents', 'Le réglage n’a pas été modifié.', { platform: 'linux', home: '/home/camille' })).toThrow(
      /^Ce dossier contient votre dossier personnel : le dossier des documents ne peut pas s’y trouver\./,
    );
    expect(() => refuseBroadFolder('D:\\Projets', 'un espace de travail', '', { platform: 'win32', home: 'C:\\Users\\camille', env: WIN_ENV })).not.toThrow();
  });
});
