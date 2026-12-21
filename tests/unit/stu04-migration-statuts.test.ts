/**
 * STU-04 (audit du 21/12/2026) : statut proposé pour un statut qui disparaît à la migration. Même nom d'abord, sinon le seul statut
 * de même catégorie, sinon aucun : la personne choisit. Avant : « En cours » disparu → « Bloquée » présélectionné (premier statut de
 * même catégorie), et à défaut l'état initial.
 */
import { describe, expect, it } from 'vitest';
import type { WorkflowDef } from '../../src/core/contracts/method';
import { suggestState } from '../../src/core/domain/migration';

const wf = (states: [string, string, string][]): WorkflowDef =>
  ({ key: 'action', initial: states[0]![0], states: states.map(([key, label, category]) => ({ key, label, category })), transitions: [] }) as unknown as WorkflowDef;

const OLD = wf([
  ['a_faire', 'À faire', 'todo'],
  ['en_cours', 'En cours', 'in_progress'],
  ['bloquee', 'Bloquée', 'in_progress'],
  ['faite', 'Faite', 'done'],
]);

describe('STU-04 — statut proposé', () => {
  it('« En cours » disparaît, « Bloquée » et « En réalisation » restent dans la catégorie : rien n’est présélectionné', () => {
    const next = wf([
      ['a_faire', 'À faire', 'todo'],
      ['bloquee', 'Bloquée', 'in_progress'],
      ['en_realisation', 'En réalisation', 'in_progress'],
      ['faite', 'Faite', 'done'],
    ]);
    expect(suggestState(OLD, next, 'en_cours')).toBe('');
  });
  it('un statut de même nom (clé changée) est proposé, même parmi plusieurs de la catégorie', () => {
    const next = wf([
      ['a_faire', 'À faire', 'todo'],
      ['bloquee', 'Bloquée', 'in_progress'],
      ['encours', ' en cours ', 'in_progress'],
      ['faite', 'Faite', 'done'],
    ]);
    expect(suggestState(OLD, next, 'en_cours')).toBe('encours');
  });
  it('un seul statut de même catégorie : proposé', () => {
    const next = wf([
      ['a_faire', 'À faire', 'todo'],
      ['en_cours', 'En cours', 'in_progress'],
      ['faite', 'Faite', 'done'],
    ]);
    expect(suggestState(OLD, next, 'bloquee')).toBe('en_cours');
  });
  it('aucun statut de même catégorie : aucun, jamais l’état initial par défaut', () => {
    const next = wf([
      ['a_faire', 'À faire', 'todo'],
      ['faite', 'Faite', 'done'],
    ]);
    expect(suggestState(OLD, next, 'bloquee')).toBe('');
  });
});
