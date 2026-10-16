/**
 * Chaîne des dossiers créés par une restauration (`createdDirectoryChain`, backup/archive.ts), à retirer un à un et
 * seulement vides quand la restauration est annulée ou échoue. Relecture du correctif du 2026-10-16 (défaut majeur) :
 * sous Windows, `mkdirSync(…, { recursive: true })` rend le plus haut dossier créé sous sa forme d'espace de noms
 * (`\\?\C:\…`, d'après les sources de Node 24.21.0 et son essai test-fs-mkdir.js) ; la comparaison stricte avec les
 * parents ordinaires n'aboutissait jamais et aucun dossier créé n'était retiré. Éprouvé ici sous Linux avec `path.win32`
 * (formes rendues sous Windows imitées) et `path.posix`.
 */
import { posix, win32 } from 'node:path';
import { describe, expect, it } from 'vitest';
import { createdDirectoryChain } from '../../src/backend/modules/backup/archive';

describe('createdDirectoryChain : dossiers créés du plus profond au plus haut, jamais au-delà', () => {
  it('Windows, plus haut créé rendu en `\\\\?\\C:\\…` : chaîne jusqu’à lui (forme ordinaire)', () => {
    expect(createdDirectoryChain('C:\\Users\\Lou\\Projets\\A\\B', '\\\\?\\C:\\Users\\Lou\\Projets\\A', win32)).toEqual(['C:\\Users\\Lou\\Projets\\A\\B', 'C:\\Users\\Lou\\Projets\\A']);
  });

  it('Windows, casse différente du disque ou des dossiers : même dossier', () => {
    expect(createdDirectoryChain('C:\\Users\\Lou\\Projets\\A', '\\\\?\\c:\\users\\lou\\projets\\a', win32)).toEqual(['C:\\Users\\Lou\\Projets\\A']);
  });

  it('Windows, partage réseau rendu en `\\\\?\\UNC\\…`', () => {
    expect(createdDirectoryChain('\\\\serveur\\partage\\Equipe\\N1\\N2', '\\\\?\\UNC\\serveur\\partage\\Equipe\\N1', win32)).toEqual(['\\\\serveur\\partage\\Equipe\\N1\\N2', '\\\\serveur\\partage\\Equipe\\N1']);
  });

  it('Windows, forme ordinaire aussi acceptée', () => {
    expect(createdDirectoryChain('D:\\X\\Y', 'D:\\X', win32)).toEqual(['D:\\X\\Y', 'D:\\X']);
  });

  it('Windows et Linux : plus haut créé qui n’est pas un parent → rien', () => {
    expect(createdDirectoryChain('C:\\A\\B', '\\\\?\\C:\\Autre', win32)).toEqual([]);
    expect(createdDirectoryChain('C:\\A\\B', '\\\\?\\D:\\A', win32)).toEqual([]);
    expect(createdDirectoryChain('/home/lou/A/B', '/home/lou/Autre', posix)).toEqual([]);
  });

  it('Linux : chaîne jusqu’au plus haut créé, jamais au-delà ; casse respectée', () => {
    expect(createdDirectoryChain('/home/lou/A/B/C', '/home/lou/A', posix)).toEqual(['/home/lou/A/B/C', '/home/lou/A/B', '/home/lou/A']);
    expect(createdDirectoryChain('/home/lou/A', '/home/lou/A', posix)).toEqual(['/home/lou/A']);
    expect(createdDirectoryChain('/home/lou/A/B', '/home/lou/a', posix)).toEqual([]);
  });
});
