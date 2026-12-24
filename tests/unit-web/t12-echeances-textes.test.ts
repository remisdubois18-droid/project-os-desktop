/**
 * T12c (leçon 8) — chaque promesse faite à la personne sur les règles d'échéance est vraie. « Les règles d'échéance agissent quand vous ouvrez l'application, une
 * fois par carte » : comparée au code (un pilote d'écran, un tour par projet et par jour, la marque de l'échéance), jamais à un minuteur du processus principal.
 * Mots simples : pas de « déclencheur », « événement », « workflow ». Phrases exactes. Aucun titre de carte dans les phrases du tour. Les promesses comparées au
 * code source sont dans `tests/integration/t12-echeances-ecrans-sources.test.ts` (un essai du projet web n'a pas accès aux fichiers).
 */
import { describe, expect, it } from 'vitest';
import * as due from '../../src/renderer/features/projects/views/rules-due-messages';
import * as m from '../../src/renderer/features/projects/views/kanban-rules-messages';
import { WHEN_CHOICES } from '../../src/core/domain/automation-rule-text';

describe('T12c : phrases', () => {
  it('phrases du tour, exactes, sans titre de carte', () => {
    expect(due.dueActed(1)).toBe('Une règle d’échéance a agi sur 1 carte.');
    expect(due.dueActed(3)).toBe('Des règles d’échéance ont agi sur 3 cartes.');
    expect(due.duePartial(1)).toBe('1 règle d’échéance n’a agi qu’en partie.');
    expect(due.duePartial(2)).toBe('2 règles d’échéance n’ont agi qu’en partie.');
    expect(due.dueBlocked(1, due.DUE_PAUSED)).toBe('Règles d’échéance non appliquées sur 1 carte : les automatisations sont en pause.');
    expect(due.dueBlocked(4, due.DUE_LENT)).toBe('Règles d’échéance non appliquées sur 4 cartes : le projet est prêté depuis ce poste, les règles d’échéance reprendront quand il sera rendu.');
    expect(due.dueDenied(2)).toBe('Règles d’échéance sans effet sur 2 cartes : la modification a été refusée.');
    expect(due.DUE_CAP).toBe('Plafond de règles atteint : les cartes restantes seront traitées à une prochaine ouverture de l’application.');
  });
  it('aucun jargon', () => {
    expect(JSON.stringify({ ...due, d: [due.dueActed(2), due.dueBlocked(2, due.DUE_REFUSED)] })).not.toMatch(/déclencheur|trigger|webhook|workflow|événement/i);
    expect(JSON.stringify(m)).not.toMatch(/déclencheur|trigger|webhook|workflow|événement/i);
    for (const c of WHEN_CHOICES) expect(c.label).not.toMatch(/déclencheur|trigger|événement|workflow/i);
  });
  it('l’aide dit que les règles d’échéance agissent à l’ouverture, une fois par carte et par échéance, et ne touchent pas à l’échéance', () => {
    const help = m.RULES_HELP.join(' ');
    expect(help).toContain('Une règle d’échéance agit, elle, quand vous ouvrez l’application.');
    expect(help).toContain('Une règle d’échéance agit une seule fois par carte et par échéance : si l’échéance de la carte change, elle peut agir de nouveau. Elle ne touche jamais l’échéance elle-même.');
    expect(help).toContain('Rien ne tourne quand l’application est fermée.');
    expect(help).toContain('Dans un projet partagé, une règle agit aussi quand un collègue fait le geste, sur son ordinateur.');
    // Intégration de CAL-d (D-160) : la conséquence de PD-2 est dite à l'écran (D-158), et l'éditeur dit le compte en jours de travail (Demande 27).
    expect(help).toContain('Une règle « dans N jours de travail ou moins » agit aussi après l’échéance, une seule fois, si elle existait déjà avant l’échéance : une règle créée ensuite n’agit pas sur les cartes déjà en retard.');
    expect(m.DUE_EDITOR_NOTE).toBe('Cette règle agit quand vous ouvrez l’application, une fois par carte et par échéance. « Dans N jours » compte les jours de travail de la personne responsable de la carte, sinon ceux de l’équipe. Elle ne touche pas aux cartes sans échéance, ni à celles qui suivent des étapes.');
  });
});
