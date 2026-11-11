/**
 * Transition limitée à certains types d'un workflow partagé (écart EC-11, réponse D-B3) : moteur, validation et
 * simulation. Sans `typeKeys`, rien ne change.
 */
import { describe, expect, it } from 'vitest';
import type { FieldDef, MethodDefinition, TransitionDef } from '../../src/core/contracts/method';
import { validateMethodDefinition } from '../../src/core/domain/method-validation';
import { checkTransition, transitionOptions } from '../../src/core/domain/workflow';
import { simulateMethod } from '../../src/core/studio/simulation';

const ACTION_FIELDS: FieldDef[] = [{ key: 'responsable', label: 'Responsable', type: 'person' }];
const DECISION_FIELDS: FieldDef[] = [{ key: 'motif', label: 'Motif', type: 'text' }];

/** Workflow « suivi » partagé par deux types ; la transition vers « termine » exige un responsable. */
function method(transition: Partial<TransitionDef> = {}): MethodDefinition {
  return {
    format: 'project-os/method',
    formatVersion: 1,
    key: 'user.portee',
    version: '1.0.0',
    name: 'Portée des transitions',
    description: '',
    projectFields: [],
    objectTypes: [
      { key: 'action', label: 'Action', pluralLabel: 'Actions', refPrefix: 'A', traits: ['action'], fields: ACTION_FIELDS, workflow: 'suivi' },
      { key: 'decision', label: 'Décision', pluralLabel: 'Décisions', refPrefix: 'D', traits: ['decision'], fields: DECISION_FIELDS, workflow: 'suivi' },
    ],
    workflows: [
      {
        key: 'suivi',
        label: 'Suivi',
        initial: 'a_faire',
        states: [
          { key: 'a_faire', label: 'À faire', category: 'todo' },
          { key: 'termine', label: 'Terminé', category: 'done' },
        ],
        transitions: [{ from: ['a_faire'], to: 'termine', conditions: [{ op: 'filled', field: 'responsable' }], ...transition }],
      },
    ],
    phases: [],
    views: [{ key: 'liste', label: 'Liste', kind: 'list', typeKeys: ['action', 'decision'] }],
  };
}

const workflowOf = (def: MethodDefinition) => def.workflows[0]!;
const subject = (fields: Record<string, string>) => ({ title: 'X', state: 'a_faire', fields });

describe('moteur de workflow', () => {
  it('sans portée : la transition vaut pour tous les types (comportement inchangé)', () => {
    const wf = workflowOf(method());
    expect(checkTransition(wf, subject({ responsable: 'Alice' }), 'termine', ACTION_FIELDS, 'action').allowed).toBe(true);
    expect(checkTransition(wf, subject({}), 'termine', DECISION_FIELDS, 'decision').allowed).toBe(false);
    expect(transitionOptions(wf, subject({}), DECISION_FIELDS, 'decision').map((o) => o.to)).toEqual(['termine']);
  });

  it('portée limitée : proposée et autorisée pour le type visé, ni proposée ni autorisée pour les autres, avec explication', () => {
    const wf = workflowOf(method({ typeKeys: ['action'] }));
    expect(checkTransition(wf, subject({ responsable: 'Alice' }), 'termine', ACTION_FIELDS, 'action').allowed).toBe(true);
    const other = checkTransition(wf, subject({}), 'termine', DECISION_FIELDS, 'decision');
    expect(other.allowed).toBe(false);
    expect(other.reasons).toEqual(['Le passage de « À faire » à « Terminé » n’est pas prévu pour ce type d’élément.']);
    expect(transitionOptions(wf, subject({}), DECISION_FIELDS, 'decision')).toEqual([]);
    expect(transitionOptions(wf, subject({ responsable: 'Alice' }), ACTION_FIELDS, 'action').map((o) => [o.to, o.allowed])).toEqual([['termine', true]]);
  });

  it('appelant qui ne précise pas le type : portée non restreinte', () => {
    const wf = workflowOf(method({ typeKeys: ['action'] }));
    expect(checkTransition(wf, subject({ responsable: 'Alice' }), 'termine', ACTION_FIELDS).allowed).toBe(true);
  });
});

describe('validation de la méthode', () => {
  it('sans portée, une condition sur un champ d’un seul des types reste acceptée (signalée par la simulation)', () => {
    expect(validateMethodDefinition(method()).ok).toBe(true);
    expect(simulateMethod(method()).findings.filter((f) => f.rule === 'impossible_condition').map((f) => f.message)).toEqual([
      expect.stringContaining('(type « Décision »)'),
    ]);
  });

  it('avec portée : conditions contrôlées sur les champs des seuls types visés', () => {
    expect(validateMethodDefinition(method({ typeKeys: ['action'] })).ok).toBe(true);
    const wrong = validateMethodDefinition(method({ typeKeys: ['decision'] }));
    expect(wrong.ok).toBe(false);
    expect(wrong.issues).toContainEqual({ path: 'workflows[0].transitions[0].conditions', message: 'La condition utilise un champ inconnu : responsable.' });
  });

  it('type inconnu, type qui n’utilise pas ce workflow, type cité deux fois : refusés', () => {
    const def = method({ typeKeys: ['action', 'inconnu', 'action'] });
    def.objectTypes.push({ key: 'risque', label: 'Risque', pluralLabel: 'Risques', refPrefix: 'R', traits: ['risk'], fields: [] });
    def.workflows[0]!.transitions![0]!.typeKeys = ['action', 'inconnu', 'action', 'risque'];
    const messages = validateMethodDefinition(def).issues.filter((i) => i.path === 'workflows[0].transitions[0].typeKeys').map((i) => i.message);
    expect(messages).toEqual([
      'Type cité deux fois : action.',
      'La transition cite un type inconnu : inconnu.',
      'La transition cite le type « risque », qui n’utilise pas ces statuts.',
    ]);
  });

  it('simulation : plus de condition « impossible » pour un type hors de la portée', () => {
    expect(simulateMethod(method({ typeKeys: ['action'] })).findings.filter((f) => f.rule === 'impossible_condition')).toEqual([]);
  });
});
