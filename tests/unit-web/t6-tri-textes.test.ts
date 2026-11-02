/**
 * T6b, étape 5 : chaque phrase du tri est exacte (leçon 8 : une promesse faite à la personne est vraie), la troncature d'un nom cité est
 * idempotente (leçon 7) et aucun mot interdit par `m1-mots-ecrans` n'y figure.
 */
import { describe, expect, it } from 'vitest';
import { cutColumnName } from '../../src/core/domain/board';
import * as sort from '../../src/renderer/features/projects/views/kanban-sort-messages';

describe('phrases du tri', () => {
  it('les entrées, les choix et les boutons, exacts', () => {
    expect(sort.SORT_ENTRY).toBe('Trier…');
    expect(sort.sortTitle('À faire')).toBe('Trier la colonne « À faire »');
    expect(sort.SORT_LABEL).toEqual({
      title: 'Par titre',
      due: 'Par échéance',
      newest: 'Par date de création, la plus récente d’abord',
      oldest: 'Par date de création, la plus ancienne d’abord',
    });
    expect(sort.SORT_SUBMIT).toBe('Trier');
    expect(sort.SORT_CANCEL).toBe('Annuler');
    expect(sort.SORT_UNDO).toBe('Annuler');
  });
  it('les promesses', () => {
    expect(sort.SORT_FILTER_IGNORED).toBe('Le filtre est ignoré : toutes les cartes de la colonne sont triées.');
    expect(sort.SORT_ARCHIVED_STAY).toBe('Les cartes archivées ne sont pas déplacées.');
    expect(sort.SORT_AFTER).toBe('Après le tri, vous pouvez toujours glisser une carte à la main.');
    expect(sort.SORT_ALREADY).toBe('Les cartes de cette colonne sont déjà dans cet ordre.');
    expect(sort.SORT_NO_DUE).toBe('Aucune carte de cette colonne n’a d’échéance.');
  });
  it('le message du tri et de l’annulation', () => {
    expect(sort.sortedAnnouncement('À faire', 'title')).toBe('Colonne « À faire » triée par titre.');
    expect(sort.sortBarText('À faire', 'title')).toBe('Colonne « À faire » triée par titre. Annuler');
    expect(sort.undoSortName('À faire')).toBe('Annuler le tri de la colonne « À faire »');
    expect(sort.undoDone('À faire', 0)).toBe('Ordre d’avant rétabli dans la colonne « À faire ».');
    expect(sort.undoDone('À faire', 1)).toBe('Ordre d’avant rétabli dans la colonne « À faire ». 1 carte n’est plus dans la colonne : elle n’a pas été remise.');
    expect(sort.undoDone('À faire', 3)).toBe('Ordre d’avant rétabli dans la colonne « À faire ». 3 cartes ne sont plus dans la colonne : elles n’ont pas été remises.');
    expect(sort.undoFailed('raison')).toBe('Rien n’a été annulé : raison');
    expect(sort.sortFailed('À faire', 'raison')).toBe('La colonne « À faire » n’a pas été triée : raison');
  });
  it('un nom cité est coupé de façon idempotente', () => {
    const long = `${'x'.repeat(59)}éé`;
    for (const text of [sort.sortTitle(long), sort.sortedAnnouncement(long, 'due'), sort.undoSortName(long), sort.sortFailed(long, 'r'), sort.undoDone(long, 0)]) {
      const cited = /« (.*?) »/.exec(text)![1]!;
      expect(cutColumnName(cited)).toBe(cited);
      expect(cited.length).toBeLessThanOrEqual(60);
    }
  });
  it('aucun mot interdit (jargon interne)', () => {
    const all = Object.values(sort).flatMap((v) => (typeof v === 'string' ? [v] : typeof v === 'object' && v !== null ? Object.values(v) : [])) as string[];
    for (const text of all) for (const word of ['workflow', 'objet', 'trait', 'Studio', 'dérogation']) expect(text.toLowerCase()).not.toContain(word.toLowerCase());
  });
});
