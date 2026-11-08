/**
 * SM-11 — Fonctions pures des versions (`src/core/studio/versions.ts`) : cible d'une restauration (E12, ARB-I-06 (3)),
 * phrases du canon, nombre de projets sans « (s) », libellés d'état (Q-MOT, D-139).
 */
import { describe, expect, it } from 'vitest';
import { METHOD_STATE_LABELS, projectsUsingPhrase, restoredSentence, restoreAnnouncement, restoreTarget } from '../../src/core/studio/versions';

describe('cible de restauration d’un brouillon archivé', () => {
  it('garde sa version quand elle est libre et supérieure à la dernière diffusée (E12 : 2.3.0)', () => {
    expect(restoreTarget('2.3.0', ['1.0.0', '2.2.0'], ['1.0.0'])).toEqual({ version: '2.3.0', kept: true, because: null, blockedBy: null });
    expect(restoreTarget('1.0.0', [], [])).toEqual({ version: '1.0.0', kept: true, because: null, blockedBy: null });
  });

  it('prend la mineure suivante libre quand la version est prise (après « Nouvelle version » : 2.4.0)', () => {
    expect(restoreTarget('2.3.0', ['1.0.0', '2.2.0', '2.3.0'], ['1.0.0'])).toEqual({ version: '2.4.0', kept: false, because: 'taken', blockedBy: '2.3.0' });
  });

  it('prend la mineure suivante quand la version est libre mais au-dessous d’une version diffusée (1.1.0 libre, 1.2.0 diffusée → 1.3.0)', () => {
    expect(restoreTarget('1.1.0', ['1.0.0', '1.2.0'], ['1.0.0', '1.2.0'])).toEqual({ version: '1.3.0', kept: false, because: 'older', blockedBy: '1.2.0' });
  });

  it('une version archivée qui reste diffusée (archivée) compte comme diffusée', () => {
    // `released` = toutes les versions non brouillon : l'appelant y inclut les archivées ; ici 1.2.0 est dans la liste.
    expect(restoreTarget('1.2.0', ['1.0.0', '1.2.0'], ['1.0.0', '1.2.0']).version).toBe('1.3.0');
  });
});

describe('phrases', () => {
  it('annonce avant restauration (E12)', () => {
    expect(restoreAnnouncement('2.3.0', restoreTarget('2.3.0', ['2.2.0'], ['2.2.0'].slice(0, 0)))).toBe('Il sera restauré en version 2.3.0.');
    expect(restoreAnnouncement('2.3.0', restoreTarget('2.3.0', ['2.2.0', '2.3.0'], []))).toBe('Il sera restauré en version 2.4.0 : la version 2.3.0 existe déjà.');
    expect(restoreAnnouncement('1.1.0', restoreTarget('1.1.0', ['1.2.0'], ['1.2.0']))).toBe('Il sera restauré en version 1.3.0 : la version 1.2.0, plus récente, existe déjà.');
  });

  it('dit le résultat après restauration (canon ARB-I-06 (3))', () => {
    expect(restoredSentence('2.3.0', restoreTarget('2.3.0', ['2.3.0'], []))).toBe('Le brouillon est restauré en version 2.4.0 : la version 2.3.0 existe déjà.');
    expect(restoredSentence('2.3.0', restoreTarget('2.3.0', [], []))).toBe('Le brouillon est restauré en version 2.3.0.');
  });

  it('nombre de projets : jamais « (s) »', () => {
    expect(projectsUsingPhrase(0)).toBe('aucun projet ne l’utilise');
    expect(projectsUsingPhrase(1)).toBe('1 projet qui l’utilise continue');
    expect(projectsUsingPhrase(2)).toBe('2 projets qui l’utilisent continuent');
    for (const n of [0, 1, 2, 12]) expect(projectsUsingPhrase(n)).not.toMatch(/\(s\)/);
  });

  it('libellés d’état (Q-MOT)', () => {
    expect(METHOD_STATE_LABELS).toEqual({ draft: 'Brouillon', published: 'Publiée', deprecated: 'Archivée' });
  });
});
