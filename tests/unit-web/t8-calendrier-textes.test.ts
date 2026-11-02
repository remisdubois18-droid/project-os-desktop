/** T8a — chaque phrase du Calendrier (choix 10 de la fiche), exacte, comparée au comportement des fonctions de texte. */
import { describe, expect, it } from 'vitest';
import * as m from '../../src/renderer/features/projects/views/calendar-messages';
import { dayLongName, weekTitle } from '../../src/core/domain/calendar-weeks';
import { LIST_LABELS_HEADER, LIST_LABELS_LIMITED } from '../../src/renderer/features/projects/views/list-labels-messages';
import messagesSource from '../../src/renderer/features/projects/views/calendar-messages.ts?raw';

describe('textes du Calendrier', () => {
  it('mots de la barre d’outils', () => {
    expect(m.MODE_MONTH).toBe('Mois');
    expect(m.MODE_WEEK).toBe('Semaine');
    expect(m.PREVIOUS_MONTH).toBe('Mois précédent');
    expect(m.NEXT_MONTH).toBe('Mois suivant');
    expect(m.PREVIOUS_WEEK).toBe('Semaine précédente');
    expect(m.NEXT_WEEK).toBe('Semaine suivante');
    expect(m.TODAY_BUTTON).toBe('Aujourd’hui');
  });
  it('« +N autres », son nom accessible qui contient le texte visible, la fenêtre', () => {
    expect(m.moreText(3)).toBe('+3 autres');
    expect(m.moreText(1)).toBe('+1 autre');
    expect(m.moreName(3, dayLongName('2026-11-05'))).toBe('+3 autres, jeudi 5 novembre');
    expect(m.moreName(3, 'jeudi 5 novembre')).toContain(m.moreText(3));
    expect(m.dialogTitle('jeudi 5 novembre', 7)).toBe('Jeudi 5 novembre : 7 éléments');
  });
  it('en-tête de semaine et intitulé', () => {
    expect(m.weekHeader('lun.', 2)).toBe('lun. 2');
    expect(weekTitle('2026-11-04')).toBe('Semaine du 2 au 8 novembre 2026');
  });
  it('colonne « Étiquettes » de la Liste', () => {
    expect(LIST_LABELS_HEADER).toBe('Étiquettes');
    expect(LIST_LABELS_LIMITED).toBe('Les étiquettes de ce projet ne sont pas montrées à votre compte.');
  });
  it('aucun « (s) », aucun mot interdit, aucun « couloir »', () => {
    expect(messagesSource).not.toMatch(/\(s\)/);
    for (const w of ['workflow', 'objet', 'trait', 'Studio', 'dérogation', 'couloir']) expect(messagesSource + LIST_LABELS_LIMITED, w).not.toContain(w);
  });
});
