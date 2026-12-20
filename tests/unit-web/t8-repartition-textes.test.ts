/** T8c — chaque phrase de la section de répartition (choix 8 et 10 de la fiche), exacte ; aucun « (s) », aucun mot interdit, jamais « couloir ». */
import { describe, expect, it } from 'vitest';
import * as m from '../../src/renderer/features/projects/board-spread-messages';
import messagesSource from '../../src/renderer/features/projects/board-spread-messages.ts?raw';
import sectionSource from '../../src/renderer/features/projects/BoardSpreadSection.tsx?raw';

describe('textes de la répartition', () => {
  it('titre, phrase de non-effet, tableau sans carte', () => {
    expect(m.spreadTitle('Kanban')).toBe('Répartition des cartes du tableau « Kanban »');
    expect(m.NO_EFFECT_NOTE).toBe('Ces nombres sont propres au tableau : ils ne changent ni l’avancement, ni les rappels, ni les nombres du projet.');
    expect(m.NO_CARDS).toBe('Aucune carte sur ce tableau.');
  });
  it('phrases des droits', () => {
    expect(m.ARCHIVE_UNREAD_NOTE).toBe('Votre compte ne lit pas l’archive : les cartes archivées sont comptées.');
    expect(m.COLUMNS_UNREAD).toBe('Votre compte ne lit pas les colonnes du tableau.');
    expect(m.LABELS_UNREAD).toBe('Votre compte ne lit pas les étiquettes de ce projet.');
    expect(m.NO_ASSIGNEE).toBe('Les cartes de ce tableau n’ont pas de responsable.');
    expect(m.MANY_LABELS_NOTE).toBe('Une carte à plusieurs étiquettes compte dans chacune : le total des lignes peut dépasser le nombre de cartes.');
  });
  it('intitulés, « sans … », nombres en chiffres, lignes restantes', () => {
    expect([m.BY_COLUMN, m.BY_ASSIGNEE, m.BY_LABEL]).toEqual(['Par colonne', 'Par responsable', 'Par étiquette']);
    expect([m.NONE_ASSIGNEE, m.NONE_LABEL, m.NONE_COLUMN]).toEqual(['Sans responsable', 'Sans étiquette', 'Dans aucune colonne']);
    expect([m.cardsCount(0), m.cardsCount(1), m.cardsCount(4)]).toEqual(['0 carte', '1 carte', '4 cartes']);
    expect(m.moreLines(3)).toBe('Voir les 3 autres lignes');
    expect(m.moreLines(1)).toBe('Voir l’autre ligne');
    expect(m.VISIBLE_LINES).toBe(10);
    expect([m.SPREAD_TOGGLE_OPEN, m.SPREAD_TOGGLE_CLOSED]).toEqual(['Replier la répartition du Kanban', 'Voir les cartes du Kanban par colonne, responsable et étiquette']);
  });
  it('aucun « (s) », aucun mot interdit (la liste de m1-mots-ecrans), jamais « couloir »', () => {
    const text = (messagesSource + sectionSource).replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');
    expect(text).not.toMatch(/\(s\)/);
    for (const w of ['workflow', 'objet', 'trait', 'Studio', 'dérogation']) expect(text, w).not.toContain(w);
    expect(text).not.toMatch(/couloir/i);
  });
});
