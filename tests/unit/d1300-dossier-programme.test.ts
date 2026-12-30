/**
 * D-1300 (audit du 30/12/2026, IW-01), côté application : rien de la personne ne se range dans le dossier où Project OS est installé, et
 * l'emplacement proposé pour un nouvel Espace de travail n'y est jamais.
 */
import { describe, expect, it } from 'vitest';
import { defaultWorkspacesRoot } from '../../src/backend/modules/backup/synced-folder';
import { isInProgramFolder, programFolder } from '../../src/backend/util/program-folder';
import { refuseBroadFolder } from '../../src/backend/util/system-folders';

const HOME = 'C:\\Users\\marc';
const DOCUMENTS = `${HOME}\\Documents`;
const installed = (folder: string) => ({ platform: 'win32' as const, execPath: `${folder}\\Project OS.exe` });

describe('dossier du programme (D-1300)', () => {
  it('connu seulement dans l’application installée sous Windows', () => {
    expect(programFolder(installed(`${DOCUMENTS}\\Project OS`))).toBe(`${DOCUMENTS}\\Project OS`);
    expect(programFolder({ platform: 'win32', execPath: 'D:\\depot\\node_modules\\electron\\dist\\electron.exe' })).toBeNull();
    expect(programFolder({ platform: 'linux', execPath: '/opt/Project OS/Project OS.exe' })).toBeNull();
    expect(isInProgramFolder('/tmp/espace')).toBe(false);
  });

  it('ce dossier et ce qu’il contient, casse ignorée ; jamais un voisin au nom proche', () => {
    const app = installed(`${DOCUMENTS}\\Project OS`);
    for (const p of [`${DOCUMENTS}\\Project OS`, `${DOCUMENTS.toUpperCase()}\\PROJECT OS\\Espace`, `${DOCUMENTS}/Project OS/a/b`]) expect(isInProgramFolder(p, app), p).toBe(true);
    for (const p of [DOCUMENTS, `${DOCUMENTS}\\Project OS sauvegardes`, `${DOCUMENTS}\\Projets`, 'D:\\Project OS', '\\\\serveur\\partage\\Project OS']) expect(isInProgramFolder(p, app), p).toBe(false);
  });

  it('refusé pour un Espace de travail, avec une phrase claire ; un autre dossier passe', () => {
    const opts = { ...installed(`${DOCUMENTS}\\Project OS`), home: HOME, env: {} };
    expect(() => refuseBroadFolder(`${DOCUMENTS}\\Project OS\\Travail`, 'un Espace de travail', 'Rien n’a été créé.', opts)).toThrow(
      'Ce dossier est celui où Project OS est installé : un Espace de travail ne peut pas s’y trouver.',
    );
    expect(() => refuseBroadFolder(`${DOCUMENTS}\\Travail`, 'un Espace de travail', 'Rien n’a été créé.', opts)).not.toThrow();
  });

  it('programme installé dans « Documents » : les nouveaux Espaces de travail sont proposés ailleurs', () => {
    const root = (app: string, env: NodeJS.ProcessEnv = {}) => defaultWorkspacesRoot(DOCUMENTS, HOME, 'Project OS', { ...installed(app), env, home: HOME, resolve: (p) => p });
    expect(root(`${DOCUMENTS}\\Project OS`)).toBe(`${HOME}\\Project OS`);
    expect(root(`${HOME}\\AppData\\Local\\Programs\\Project OS`)).toBe(`${DOCUMENTS}\\Project OS`);
    // Documents synchronisé et programme à la place de repli : Documents reste le moins mauvais choix.
    expect(root(`${HOME}\\Project OS`, { OneDrive: DOCUMENTS })).toBe(`${DOCUMENTS}\\Project OS`);
  });
});
