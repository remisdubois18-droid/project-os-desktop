/**
 * T12a/T12b (leçon 8) — chaque promesse de la fenêtre « Règles automatiques » est vraie : comparée au comportement par un essai. Mots simples (pas de « déclencheur »,
 * « événement », « workflow ») ; « Règles automatiques », jamais « règles » seul à l'écran ; phrases exactes.
 */
import { describe, expect, it } from 'vitest';
import { RULE_CAP_MAX, RULE_CAP_MIN } from '../../src/core/domain/automation-rules';
import * as m from '../../src/renderer/features/projects/views/kanban-rules-messages';

describe('T12a : phrases de la fenêtre', () => {
  it('le titre, l’entrée et les états, exacts', () => {
    expect(m.RULES_TITLE).toBe('Règles automatiques');
    expect(m.RULES_ENTRY).toBe('Règles automatiques…');
    expect(m.RULE_STATE).toEqual({ active: 'Active', disabled: 'Désactivée', fix: 'À corriger', aside: 'Mise de côté' });
    expect(m.PAUSE_ON).toBe('Mettre en pause les automatisations');
    expect(m.PAUSE_OFF).toBe('Reprendre les automatisations');
  });
  it('aucun jargon dans aucun texte de l’écran', () => {
    const all = JSON.stringify(m);
    expect(all).not.toMatch(/déclencheur|trigger|webhook|workflow|événement/i);
  });
  it('les promesses de l’aide sont exactement celles que le code tient', () => {
    expect(m.RULES_HELP).toContain('Ce que fait une règle ne réveille pas une autre règle.');
    expect(m.RULES_HELP).toContain('Une règle agit avec vos droits : elle ne fait pas ce que vous ne pouvez pas faire vous-même.');
    expect(m.RULES_HELP).toContain('Rien ne tourne quand l’application est fermée, et rien ne part de cet ordinateur.');
    expect(m.RULES_HELP.join(' ')).toContain('Elle ne change jamais l’échéance, le responsable ni le statut.');
    expect(m.RULES_HELP.join(' ')).toContain('Copier, coller, restaurer, trier, choisir plusieurs cartes à la fois, ou appuyer sur un bouton ne réveille aucune règle.');
  });
  it('la pause : même pause que les automatisations, les boutons restent utilisables', () => {
    expect(m.PAUSE_NOTE).toBe('En pause, aucune règle n’agit. C’est la même pause que dans la fenêtre « Boutons et cartes qui se répètent » : elle arrête aussi les cartes qui se répètent. Les boutons restent utilisables.');
    expect(m.PAUSED_NOW).toBe('Les automatisations sont en pause : aucune règle n’agit.');
  });
  it('le plafond : phrase, bornes dites', () => {
    expect(m.capHelp(100)).toBe('Au plus 100 actions de règles par heure et par projet.');
    expect(m.capHint()).toBe(`De ${RULE_CAP_MIN} à ${RULE_CAP_MAX} (au départ 100). Une heure glissante, pour ce projet.`);
    expect(m.capInvalid()).toBe('Le plafond va de 10 à 500 actions par heure.');
    expect(m.CAP_REACHED).toBe('Plafond atteint : les règles reprennent dans l’heure qui suit.');
  });
  it('pluriels des règles sautées', () => {
    expect(m.skippedLine(0)).toBe('Aucune règle sautée depuis une heure.');
    expect(m.skippedLine(1)).toBe('1 règle sautée depuis une heure.');
    expect(m.skippedLine(7)).toBe('7 règles sautées depuis une heure.');
    expect(m.usedLine(12, 100)).toBe('12 sur 100 actions depuis une heure.');
  });
  it('une ligne d’exécution dit le nom (pour qui lit les règles), le résultat et la raison de la liste fermée', () => {
    const run = (status: 'done' | 'partial' | 'skipped' | 'started', reason: 'rights' | 'cap' | null, ruleName = 'Clore') => ({ id: 'i', ruleId: 'r', ruleName, cardId: 'c', status, reason, startedAt: '2026-03-10T12:00:00.000Z', startedBy: 'Moi' });
    expect(m.runLine(run('done', null))).toBe('« Clore » a agi');
    expect(m.runLine(run('partial', 'rights'))).toBe('« Clore » n’a agi qu’en partie : vos droits ne le permettent pas');
    expect(m.runLine(run('skipped', 'cap'))).toBe('« Clore » n’a pas pu agir : le plafond est atteint');
    expect(m.runLine(run('started', null, ''))).toBe('Règle sans nom interrompue');
  });
});
