// Intégration g41 (revue de SM-29) : un problème de criticité mène à l'onglet où la criticité se règle (« Champs du projet », FieldsEditor),
// pas à l'onglet des règles de la méthode (RulesEditor n'a aucun réglage de criticité).
import { describe, expect, it } from 'vitest';
import { targetOf } from '../../src/renderer/features/studio/paths';

describe('g41 — revue SM-29', () => {
  it('projectCriticality.field mène à « Champs du projet »', () => {
    expect(targetOf('projectCriticality.field').tab).toBe('projectFields');
  });
  it('une règle de la méthode mène toujours à l’onglet des règles', () => {
    expect(targetOf('conditionalRules[0].then[0]').tab).toBe('rules');
  });
});
