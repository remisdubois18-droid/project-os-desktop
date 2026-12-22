/** D-485, demande A : fiche d'identité, comparaison des emplacements et accès bornés, sans espace ouvert. */
import { describe, expect, it } from 'vitest';
import { parseProjectFolderMarker, PROJECT_FOLDER_CAUSES, PROJECT_FOLDER_STATUSES, serializeProjectFolderMarker, type ProjectFolderMarker } from '../../src/core/contracts/project-folder';
import { newId } from '../../src/core/domain/ids';
import { locationOf } from '../../src/backend/shared/location';
import { relationOf } from '../../src/backend/util/folder-relation';

const marker = (): ProjectFolderMarker => ({
  format: 'project-os/project-folder',
  formatVersion: 1,
  folderId: newId(),
  projectId: newId(),
  projectName: 'Rénovation de l’école',
  workspaceId: newId(),
  createdAt: '2026-12-22T10:00:00.000Z',
});

describe('fiche d’identité', () => {
  it('se relit à l’identique', () => {
    const m = marker();
    expect(parseProjectFolderMarker(serializeProjectFolderMarker(m))).toEqual({ kind: 'ok', marker: m });
  });

  it('une version plus récente est reconnue, même avec des champs inconnus', () => {
    expect(parseProjectFolderMarker(JSON.stringify({ ...marker(), formatVersion: 2, nouveau: true }))).toEqual({ kind: 'newer' });
  });

  it.each([
    ['texte coupé', serializeProjectFolderMarker(marker()).slice(0, 40)],
    ['vide', ''],
    ['null', 'null'],
    ['champ en plus', JSON.stringify({ ...marker(), compte: 'x' })],
    ['champ absent', JSON.stringify({ ...marker(), folderId: undefined })],
    ['identifiant mal formé', JSON.stringify({ ...marker(), projectId: '../..' })],
    ['autre format', JSON.stringify({ ...marker(), format: 'autre', formatVersion: 9 })],
  ])('illisible : %s', (_n, text) => {
    expect(parseProjectFolderMarker(text)).toEqual({ kind: 'damaged' });
  });

  it('chaque état qui demande un geste a sa phrase, de 25 mots au plus par phrase', () => {
    for (const [cause, { status, message }] of Object.entries(PROJECT_FOLDER_CAUSES)) {
      expect(PROJECT_FOLDER_STATUSES, cause).toContain(status);
      for (const sentence of message.split(/(?<=[.!?…])\s/)) expect(sentence.split(/\s+/).length, `${cause} : ${sentence}`).toBeLessThanOrEqual(25);
    }
  });
});

describe('emplacements', () => {
  it.each([
    ['Z:\\Projets\\École', 'win32', 'z:\\'],
    ['\\\\nas\\projets\\École', 'win32', '\\\\nas\\projets\\'],
    ['/media/camille/CLE/École', 'linux', '/media/camille/CLE'],
    ['/mnt/serveur/a/b', 'linux', '/mnt/serveur'],
    ['/home/camille/École', 'linux', '/'],
  ] as const)('%s (%s)', (folder, platform, expected) => {
    expect(locationOf(folder, platform)).toBe(expected);
  });

  it('relation de deux dossiers : casse ignorée sous Windows, « ..x » n’est pas un parent', () => {
    expect(relationOf('C:\\Projets\\École', 'c:\\projets\\école', 'win32')).toBe('same');
    expect(relationOf('C:\\Projets\\École\\Documents', 'c:\\PROJETS', 'win32')).toBe('inside');
    expect(relationOf('C:\\Projets', 'C:\\Projets\\École', 'win32')).toBe('contains');
    expect(relationOf('C:\\Projets', 'D:\\Projets', 'win32')).toBe('apart');
    expect(relationOf('/a/b', '/a/bc', 'linux')).toBe('apart');
    expect(relationOf('/a/..b', '/a', 'linux')).toBe('inside');
    expect(relationOf('/a/B', '/a/b', 'linux')).toBe('apart');
  });
});
