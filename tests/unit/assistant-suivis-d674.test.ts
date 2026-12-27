/** D-674 : l'assistant demande ce que les projets suivent, et les méthodes fournies portent la charge et des durées conseillées. */
import { describe, expect, it } from 'vitest';
import { validateMethodDefinition } from '../../src/core/domain/method-validation';
import { phasesMethod, simpleMethod } from '../../src/core/methods/builtin';
import { buildWizardDefinition, emptyWizardAnswers, WIZARD_FOLLOWS } from '../../src/core/studio/wizard-model';

const build = (follows: ReturnType<typeof emptyWizardAnswers>['follows']) => buildWizardDefinition({ ...emptyWizardAnswers(), name: 'Essai', stepsText: 'Étude\nRéalisation', follows });
const types = (def: ReturnType<typeof build>) => def.objectTypes.map((t) => t.label);

describe('ce que suivent les projets', () => {
  it('au départ : tout sauf le budget', () => {
    expect(emptyWizardAnswers().follows).toEqual(WIZARD_FOLLOWS.map((f) => f.key).filter((k) => k !== 'budget'));
    const def = build(emptyWizardAnswers().follows);
    expect(types(def)).toEqual(expect.arrayContaining(['Action', 'Risque', 'Décision', 'Document']));
    expect(def.modules).toHaveProperty('risks');
    expect(def.modules).not.toHaveProperty('finance');
  });

  it('rien de coché : des actions seulement ; chaque réponse se construit seule, et toutes ensemble', () => {
    expect(types(build([]))).toEqual(['Action']);
    for (const follows of [[], ...WIZARD_FOLLOWS.map((f) => [f.key]), WIZARD_FOLLOWS.map((f) => f.key)]) {
      const r = validateMethodDefinition(build(follows));
      expect(r.issues, follows.join(', ')).toEqual([]);
    }
    expect(build(['budget']).modules).toHaveProperty('finance');
  });

  it('un document attendu écrit plus loin garde son type, même « Les documents » décoché', () => {
    const def = buildWizardDefinition({ ...emptyWizardAnswers(), name: 'Essai', follows: [], documents: [{ label: 'Bilan', step: null, required: false }] });
    expect(types(def)).toContain('Document');
  });
});

describe('méthodes fournies', () => {
  it('la charge des actions est prête, et un statut où l’on attend porte une durée', () => {
    for (const def of [simpleMethod, phasesMethod]) {
      const action = def.objectTypes.find((t) => t.key === 'action')!;
      expect(action.fields.find((f) => f.key === 'charge')).toMatchObject({ type: 'number' });
      expect((def.modules as { finance: { workload: unknown } }).finance.workload).toEqual({ types: [{ typeKey: 'action', loadField: 'charge' }], period: 'week', unit: 'j' });
      const days = def.workflows.flatMap((w) => w.states).filter((s) => s.maxDays !== undefined);
      expect(days.map((s) => s.label)).toEqual(expect.arrayContaining(['Bloquée', 'À instruire']));
    }
  });
});
