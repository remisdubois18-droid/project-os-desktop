/**
 * T4a, étape 2 (leçon 8 de l'audit croisé) — chaque promesse faite à la personne est écrite exactement comme la fiche la fixe, citée
 * en entier, sans mot interdit par `m1-mots-ecrans.test.ts`, et chaque action d'archive du Journal a un libellé lisible. Essai écrit
 * dans la même passe que le code (écart à la règle « essais d'abord », dit au journal de la fiche).
 */
import { describe, expect, it } from 'vitest';
import { cutColumnName } from '../../src/core/domain/board';
import { cardArchivedSummary, cardRestoredSummary } from '../../src/core/domain/board-archive';
import { journalActionText } from '../../src/core/journal/action-labels';
import * as M from '../../src/renderer/features/projects/views/kanban-archive-messages';
import { BOARD_ENTRY, columnMenuName } from '../../src/renderer/features/projects/views/kanban-menu-messages';

describe('phrases-clés', () => {
  it('l’aide de l’archive dit ce qu’elle fait, ce qu’elle ne change pas, et renvoie à Supprimer', () => {
    expect(M.ARCHIVE_HELP).toBe('Archiver un élément le range hors du tableau Kanban et des autres vues ; il reste dans le projet et ne change ni son avancement ni ses rappels. Pour le retirer du projet, utilisez Supprimer.');
  });
  it('mots du panneau et de la fiche', () => {
    expect(M.PANEL_EMPTY).toBe('Rien n’est archivé sur ce tableau.');
    expect(M.PANEL_TITLE).toBe('Éléments archivés');
    expect(M.ARCHIVE_ENTRY).toBe('Éléments archivés…');
    expect(BOARD_ENTRY.archive).toBe('Éléments archivés…');
    expect(M.ITEM_ARCHIVED).toBe('Cet élément est archivé du tableau.');
    expect(M.CARD_ARCHIVED).toBe('Carte archivée');
    expect(M.CARD_ARCHIVED_BAR_UNDO).toBe('Annuler');
    expect(M.RESTORE_BUTTON).toBe('Restaurer');
    expect(M.ARCHIVE_BUTTON).toBe('Archiver');
  });
  it('restauration vers une colonne disparue : la phrase de la fiche', () => {
    expect(M.restoredFellBack('À faire')).toBe('Sa colonne n’est plus là : la carte est revenue dans « À faire ».');
  });
  it('mention des autres vues : la phrase de la fiche (P3)', () => {
    expect(M.archivedMention(3, false)).toBe('3 éléments archivés masqués. Ils se restaurent depuis « Éléments archivés » du tableau Kanban.');
  });
  it('« Archivée par Marie le 12 novembre » : la personne et la date', () => {
    expect(M.archivedBy('Marie', '12/11/2026 10:00')).toBe('Archivée par Marie le 12/11/2026 10:00');
  });
});

describe('noms accessibles : la référence et le titre en entier', () => {
  const title = 'T'.repeat(300);
  it('jamais coupés', () => {
    expect(M.archiveButtonName('A-1', title)).toContain(title);
    expect(M.restoreName('A-1', title)).toContain(title);
    expect(M.undoName('A-1', title)).toContain(title);
  });
  it('troncature du nom de colonne dans le menu : idempotente (cut(cut(x)) = cut(x))', () => {
    for (const name of ['À faire', 'x'.repeat(200), 'é'.repeat(97) + '́́', '« guillemets » ' + 'y'.repeat(150)]) {
      const once = cutColumnName(name);
      expect(cutColumnName(once)).toBe(once);
      expect(columnMenuName(name)).toBe(columnMenuName(once));
    }
  });
});

describe('Journal', () => {
  it('chaque action d’archive a un libellé lisible : ni titre, ni code brut', () => {
    for (const action of ['board.cardArchived', 'board.cardRestored']) {
      const text = journalActionText(action, 'board');
      expect(text).not.toBe('Autre changement');
      expect(text).not.toMatch(/board\./);
    }
    expect(journalActionText('board.cardArchived', 'board')).toBe('Carte archivée du tableau');
    expect(journalActionText('board.cardRestored', 'board')).toBe('Carte restaurée sur le tableau');
  });
  it('les résumés ne citent que la référence', () => {
    expect(cardArchivedSummary('A-7')).not.toMatch(/«|»|\d+ carte/);
    expect(cardRestoredSummary('A-7')).not.toMatch(/«|»|\d+ carte/);
  });
});
