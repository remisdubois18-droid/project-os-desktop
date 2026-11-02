/**
 * T6a, étape 2 : chaque phrase du repli est exacte (leçon 8 : une promesse faite à la personne est vraie), la troncature d'un nom cité est
 * idempotente (leçon 7) et aucun mot interdit par `m1-mots-ecrans` n'y figure.
 */
import { describe, expect, it } from 'vitest';
import { cutColumnName } from '../../src/core/domain/board';
import * as fold from '../../src/renderer/features/projects/views/kanban-fold-messages';

describe('phrases du repli', () => {
  it('les entrées et l’aide, exactes', () => {
    expect(fold.FOLD_ENTRY).toBe('Replier la colonne');
    expect(fold.FOLD_ALL_ENTRY).toBe('Tout replier sauf la première');
    expect(fold.UNFOLD_ALL_ENTRY).toBe('Tout déplier');
    expect(fold.FOLD_HELP).toBe('Replier ne change rien aux nombres ni au projet.');
  });
  it('le nom du bouton de la bande et les annonces', () => {
    expect(fold.unfoldName('Revue', 4)).toBe('Déplier la colonne « Revue » (4 cartes)');
    expect(fold.unfoldName('Revue', 1)).toBe('Déplier la colonne « Revue » (1 carte)');
    expect(fold.columnFolded('Revue')).toBe('Colonne « Revue » repliée.');
    expect(fold.columnUnfolded('Revue')).toBe('Colonne « Revue » dépliée.');
    expect(fold.ALL_FOLDED).toBe('Toutes les colonnes sont repliées, sauf la première.');
    expect(fold.ALL_UNFOLDED).toBe('Toutes les colonnes sont dépliées.');
    expect(fold.FOLD_SKIPPED).toBe('Les colonnes repliées sont sautées.');
  });
  it('la limite en mots reprend la phrase du noyau', () => {
    expect(fold.foldedLimitWords(3, 5, 0)).toBe('3 cartes sur 5');
    expect(fold.foldedLimitWords(5, 5, 0)).toBe('5 cartes sur 5 : limite atteinte');
    expect(fold.foldedLimitWords(6, 5, 0)).toBe('6 cartes sur 5 : limite dépassée');
    expect(fold.foldedLimitWords(3, null, 0)).toBeNull();
  });
  it('un nom cité est coupé de façon idempotente', () => {
    const long = `${'x'.repeat(59)}éé`;
    const once = fold.columnFolded(long);
    const cited = /« (.*) »/.exec(once)![1]!;
    expect(cutColumnName(cited)).toBe(cited);
    expect(cited.length).toBeLessThanOrEqual(60);
  });
  it('aucun mot interdit (jargon interne)', () => {
    const all = Object.values(fold).filter((v): v is string => typeof v === 'string');
    for (const text of all) for (const word of ['workflow', 'objet', 'trait', 'Studio', 'dérogation']) expect(text.toLowerCase()).not.toContain(word.toLowerCase());
  });
});
