/** T8b — chaque phrase du Planning (choix 7 et 10 de la fiche), exacte ; aucun « (s) », aucun mot interdit, jamais « couloir ». */
import { describe, expect, it } from 'vitest';
import * as m from '../../src/renderer/features/projects/views/timeline-messages';
import messagesSource from '../../src/renderer/features/projects/views/timeline-messages.ts?raw';
import controlsSource from '../../src/renderer/features/projects/views/TimelineControls.tsx?raw';
import viewSource from '../../src/renderer/features/projects/views/TimelineView.tsx?raw';

describe('textes du Planning', () => {
  it('libellés des deux groupes de réglages', () => {
    expect(m.SCALE_GROUP).toBe('Échelle du temps');
    expect(m.GROUP_GROUP).toBe('Regrouper par');
    expect(Object.values(m.SCALE_LABELS)).toEqual(['Automatique', 'Par jour', 'Par semaine', 'Par mois']);
    expect(Object.values(m.GROUP_LABELS)).toEqual(['Aucun regroupement', 'Responsable', 'Étiquette', 'Colonne']);
  });
  it('raisons des entrées inactives', () => {
    expect(m.SCALE_TOO_FINE).toBe('Cette échelle est trop fine pour une durée aussi longue.');
    expect(m.LABELS_COPY).toBe('Cette copie ne montre pas les étiquettes.');
    expect(m.COLUMNS_COPY).toBe('Cette copie ne montre pas les colonnes du tableau.');
    expect(m.LABELS_UNREAD).toBe('Les étiquettes de ce projet n’ont pas pu être lues.');
    expect(m.COLUMNS_UNREAD).toBe('Les colonnes du tableau n’ont pas pu être lues.');
    expect(m.NO_ASSIGNEE).toBe('Les éléments de cette vue n’ont pas de responsable.');
    expect(m.columnsReason('none')).toBe('Possible avec un tableau Kanban ; ce projet n’en a pas.');
    expect(m.columnsReason('added')).toBe('Les tableaux ajoutés à ce projet ne servent pas à regrouper.');
    expect(m.columnsReason('partial')).toBe('Le tableau Kanban de ce projet ne montre pas tous les types d’éléments de cette vue.');
    // ERG-06 (audit du 21/12) : Planning sans élément daté.
    expect(m.NOTHING_DATED).toBe('Ajoutez une action avec une date de début ou une échéance pour la voir ici.');
    expect(m.columnsReason('several')).toBe('Ce projet a plusieurs tableaux : choisissez le regroupement dans le tableau.');
    expect(m.columnsReason('mixed')).toBe('Les éléments de cette vue n’ont pas un tableau commun.');
  });
  it('titres de groupe : intitulé et nombre d’éléments, « sans … » en dernier', () => {
    expect(m.groupTitle('assignee', 'Marie', 4)).toBe('Responsable : Marie · 4 éléments');
    expect(m.groupTitle('label', 'Urgent', 1)).toBe('Étiquette : Urgent · 1 élément');
    expect(m.groupTitle('column', 'À faire', 3)).toBe('Colonne : À faire · 3 éléments');
    expect(m.groupTitle('assignee', null, 2)).toBe('Sans responsable · 2 éléments');
    expect(m.groupTitle('label', null, 2)).toBe('Sans étiquette · 2 éléments');
    expect(m.groupTitle('column', null, 2)).toBe('Dans aucune colonne · 2 éléments');
  });
  it('phrase d’un élément à plusieurs étiquettes, dates trop éloignées, annonces', () => {
    expect(m.MANY_LABELS_NOTE).toBe('Un élément qui porte plusieurs étiquettes apparaît dans chacun de ses groupes.');
    expect(m.notDrawn(1)).toBe('1 élément daté trop loin n’est pas dessiné. Il reste compté et exporté.');
    expect(m.notDrawn(3)).toBe('3 éléments datés trop loin ne sont pas dessinés. Ils restent comptés et exportés.');
    expect(m.announceScale('week')).toBe('Échelle du temps : par semaine.');
    expect(m.announceGroup('label')).toBe('Regroupé par étiquette.');
    expect(m.announceGroup('none')).toBe('Aucun regroupement.');
    const fields = [{ key: 'field:equipe' as const, label: 'Participants' }];
    expect([m.announceGroup('field:equipe', fields), m.groupTitle('field:equipe', 'Zoé', 2, fields), m.groupTitle('field:equipe', null, 1, fields)]).toEqual(['Regroupé par participants.', 'Participants : Zoé · 2 éléments', 'Sans participants · 1 élément']);
  });
  it('aucun « (s) », aucun mot interdit, le mot « couloir » n’est jamais écrit à l’écran', () => {
    const screen = [messagesSource, controlsSource, viewSource].join('\n').replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');
    expect(screen).not.toMatch(/\(s\)/);
    for (const w of ['workflow', 'objet', 'trait', 'Studio', 'dérogation']) expect(messagesSource + controlsSource, w).not.toContain(w);
    expect(Object.values(m).filter((v) => typeof v === 'string').join(' ')).not.toMatch(/couloir/i);
    expect(controlsSource).not.toMatch(/couloir/i);
  });
});
