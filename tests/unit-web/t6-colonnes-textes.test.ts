/** T6a, étape 3 : chaque phrase de l'insertion et du déplacement est exacte ; noms cités coupés de façon idempotente ; aucun mot interdit. */
import { describe, expect, it } from 'vitest';
import { cutColumnName } from '../../src/core/domain/board';
import * as m from '../../src/renderer/features/projects/views/kanban-arrange-messages';

describe('phrases des colonnes', () => {
  it('entrées de menu', () => {
    expect(m.INSERT_LEFT_ENTRY).toBe('Ajouter une colonne à gauche…');
    expect(m.INSERT_RIGHT_ENTRY).toBe('Ajouter une colonne à droite…');
    expect(m.MOVE_LEFT_ENTRY).toBe('Déplacer à gauche');
    expect(m.MOVE_RIGHT_ENTRY).toBe('Déplacer à droite');
  });
  it('place annoncée et nom accessible de l’en-tête (1re, 2e)', () => {
    expect(m.columnPlace('Revue', 2, 5)).toBe('Colonne « Revue » : 2e sur 5');
    expect(m.columnPlace('Revue', 1, 5)).toBe('Colonne « Revue » : 1re sur 5');
    expect(m.headerName('Revue', 3, 5)).toBe('Colonne « Revue », 3e sur 5');
  });
  it('insertion et colonne des cartes nouvelles', () => {
    expect(m.columnInserted('Idées', 'before', 'À faire')).toBe('Colonne « Idées » ajoutée à gauche de « À faire ».');
    expect(m.columnInserted('Idées', 'after', 'À faire')).toBe('Colonne « Idées » ajoutée à droite de « À faire ».');
    expect(m.insertTitle('after', 'Fait')).toBe('Ajouter une colonne à droite de « Fait »');
    expect(m.keptAsIntake('À faire')).toBe('« À faire » reste la colonne des cartes nouvelles : aucune carte n’a changé de colonne.');
  });
  it('bords et échecs', () => {
    expect(m.NO_EDGE_LEFT).toBe('Cette colonne est déjà la première.');
    expect(m.NO_EDGE_RIGHT).toBe('Cette colonne est déjà la dernière.');
    expect(m.arrangeFailed('Refusé.')).toBe('La colonne n’a pas été placée : Refusé.');
    expect(m.arrangeFailedAfterIntake('À faire', 'Refusé.')).toBe('La colonne n’a pas été placée : Refusé. « À faire » reste la colonne des cartes nouvelles ; les cartes n’ont pas bougé.');
  });
  it('échec au milieu : la phrase dit quelle colonne reçoit les cartes nouvelles', () => {
    expect(m.arrangeFailedIntakeMoved('En cours', 'À faire', 'Refusé.')).toBe('La colonne n’a pas été placée : Refusé. Les cartes n’ont pas bougé, mais « En cours » reçoit maintenant les cartes nouvelles : choisissez « À faire » dans son menu pour la rétablir.');
    expect(m.insertedAtEnd('Idées')).toBe('La colonne « Idées » a été ajoutée, mais elle est à la fin du tableau.');
  });
  it('un nom cité est coupé de façon idempotente', () => {
    const long = `${'y'.repeat(59)}éé`;
    const cited = /« (.*) »/.exec(m.columnPlace(long, 2, 3))![1]!;
    expect(cutColumnName(cited)).toBe(cited);
  });
  it('aucun mot interdit', () => {
    for (const text of (Object.values(m).filter((v) => typeof v === 'string') as string[])) for (const word of ['workflow', 'objet', 'trait', 'Studio', 'dérogation']) expect(text.toLowerCase()).not.toContain(word.toLowerCase());
  });
});
