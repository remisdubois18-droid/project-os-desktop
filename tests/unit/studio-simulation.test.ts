/** Simulation de méthode (UC-12) : chaque règle en cas positif et négatif. */
import { describe, expect, it } from 'vitest';
import type { Condition, FieldDef, MethodDefinition, WorkflowDef } from '../../src/core/contracts/method';
import { simpleMethod } from '../../src/core/methods/builtin/simple';
import { blankMethod } from '../../src/core/methods/builtin/blank';
import { impossibleReasons, type ConditionScope } from '../../src/core/studio/condition-analysis';
import { simulateMethod, type SimulationRule } from '../../src/core/studio/simulation';
import { runSandbox } from '../../src/core/studio/sandbox';
import { validateMethodDefinition } from '../../src/core/domain/method-validation';

const FIELDS: FieldDef[] = [
  { key: 'responsable', label: 'Responsable', type: 'person' },
  { key: 'charge', label: 'Charge', type: 'number', min: 0, max: 100 },
  {
    key: 'priorite',
    label: 'Priorité',
    type: 'enum',
    options: [
      { key: 'basse', label: 'Basse' },
      { key: 'haute', label: 'Haute' },
    ],
  },
  { key: 'urgent', label: 'Urgent', type: 'boolean' },
  { key: 'echeance', label: 'Échéance', type: 'date' },
];

const STATES: WorkflowDef['states'] = [
  { key: 'a_faire', label: 'À faire', category: 'todo' },
  { key: 'en_cours', label: 'En cours', category: 'active' },
  { key: 'termine', label: 'Terminé', category: 'done' },
];

/** Méthode minimale : un type « tache » sur le workflow donné, affiché dans une liste. */
function method(workflow: Partial<WorkflowDef> = {}, extra: Partial<MethodDefinition> = {}): MethodDefinition {
  const wf: WorkflowDef = { key: 'wf', label: 'Suivi', initial: 'a_faire', states: STATES, ...workflow };
  return {
    format: 'project-os/method',
    formatVersion: 1,
    key: 'user.test',
    version: '1.0.0',
    name: 'Test',
    description: '',
    projectFields: [],
    objectTypes: [{ key: 'tache', label: 'Tâche', pluralLabel: 'Tâches', refPrefix: 'T', traits: ['action'], fields: FIELDS, workflow: 'wf' }],
    workflows: [wf],
    phases: [],
    views: [{ key: 'liste', label: 'Liste', kind: 'list', typeKeys: ['tache'] }],
    ...extra,
  };
}

const rules = (def: MethodDefinition) => simulateMethod(def).findings.map((f) => f.rule);
const only = (def: MethodDefinition, rule: SimulationRule) => simulateMethod(def).findings.filter((f) => f.rule === rule);

const linear = [
  { from: ['a_faire'], to: 'en_cours' },
  { from: ['en_cours'], to: 'termine' },
];

describe('simulation : méthodes fournies', () => {
  it('les méthodes fournies ne produisent aucune alerte', () => {
    expect(simulateMethod(simpleMethod).findings.filter((f) => f.severity === 'warning')).toEqual([]);
    expect(simulateMethod(blankMethod).warnings).toBe(0);
  });
  it('une méthode minimale sans défaut ne produit aucun constat', () => {
    expect(simulateMethod(method({ transitions: linear })).findings).toEqual([]);
    expect(simulateMethod(method()).findings).toEqual([]); // workflow libre
  });
});

describe('règle unreachable_state', () => {
  it('signale un état jamais atteint depuis l’état initial', () => {
    const f = only(method({ transitions: [{ from: ['a_faire'], to: 'termine' }] }), 'unreachable_state');
    expect(f).toHaveLength(1);
    expect(f[0]).toMatchObject({ severity: 'warning', path: 'workflows[0].states[1]' });
    expect(f[0]!.message).toContain('« En cours » n’est jamais atteint');
  });
  it('ne signale rien quand chaque état est atteignable (y compris via « depuis tout état »)', () => {
    expect(only(method({ transitions: linear }), 'unreachable_state')).toEqual([]);
    expect(only(method({ transitions: STATES.map((s) => ({ from: '*' as const, to: s.key })) }), 'unreachable_state')).toEqual([]);
  });
  it('un prérequis impossible isole les états qui en dépendent', () => {
    const def = method({
      transitions: [
        { from: ['a_faire'], to: 'en_cours', conditions: [{ op: 'eq', field: 'priorite', value: 'moyenne' }] },
        { from: ['en_cours'], to: 'termine' },
        { from: ['a_faire'], to: 'termine' },
      ],
    });
    expect(rules(def)).toEqual(expect.arrayContaining(['impossible_condition', 'unreachable_state']));
  });
});

describe('règle dead_end', () => {
  it('signale un état actif sans sortie', () => {
    const f = only(method({ transitions: [{ from: ['a_faire'], to: 'en_cours' }, { from: ['a_faire'], to: 'termine' }] }), 'dead_end');
    expect(f.map((x) => x.path)).toEqual(['workflows[0].states[1]']);
    expect(f[0]!.message).toContain('« En cours » est une impasse');
  });
  it('ne signale pas les états terminés ou annulés, ni un workflow libre', () => {
    expect(only(method({ transitions: linear }), 'dead_end')).toEqual([]);
    expect(only(method(), 'dead_end')).toEqual([]);
  });
  it('un workflow libre à un seul état non final est une impasse', () => {
    const def = method({ initial: 'seul', states: [{ key: 'seul', label: 'Seul', category: 'active' }] });
    expect(rules(def)).toEqual(expect.arrayContaining(['dead_end', 'no_final_state']));
  });
});

describe('règle impossible_condition', () => {
  const withCond = (conditions: Condition[], from: string[] | '*' = ['a_faire']) =>
    method({ transitions: [{ from, to: 'en_cours', conditions }, { from: ['en_cours'], to: 'termine' }, { from: ['a_faire'], to: 'termine' }] });
  const impossible = (conditions: Condition[], from: string[] | '*' = ['a_faire']) => only(withCond(conditions, from), 'impossible_condition');

  it('valeur hors des options d’un champ à liste', () => {
    const f = impossible([{ op: 'eq', field: 'priorite', value: 'moyenne' }]);
    expect(f).toHaveLength(1);
    expect(f[0]!.path).toBe('workflows[0].transitions[0].conditions');
    expect(f[0]!.message).toContain('ne propose pas l’option « moyenne »');
    expect(impossible([{ op: 'eq', field: 'priorite', value: 'haute' }])).toEqual([]);
  });
  it('contradictions évidentes au sein d’un « et »', () => {
    expect(impossible([{ op: 'eq', field: 'priorite', value: 'haute' }, { op: 'eq', field: 'priorite', value: 'basse' }])).toHaveLength(1);
    expect(impossible([{ op: 'filled', field: 'responsable' }, { op: 'not', condition: { op: 'filled', field: 'responsable' } }])).toHaveLength(1);
    expect(impossible([{ op: 'gt', field: 'charge', value: 10 }, { op: 'lt', field: 'charge', value: 5 }])).toHaveLength(1);
    expect(impossible([{ op: 'all', conditions: [{ op: 'eq', field: 'urgent', value: true }, { op: 'neq', field: 'urgent', value: true }] }])).toHaveLength(1);
    // Compatibles : aucune alerte.
    expect(impossible([{ op: 'gte', field: 'charge', value: 5 }, { op: 'lte', field: 'charge', value: 5 }])).toEqual([]);
    expect(impossible([{ op: 'filled', field: 'responsable' }, { op: 'neq', field: 'priorite', value: 'basse' }])).toEqual([]);
  });
  it('bornes du champ et types de valeur incompatibles', () => {
    expect(impossible([{ op: 'gt', field: 'charge', value: 100 }])[0]!.message).toContain('maximum du champ');
    expect(impossible([{ op: 'lt', field: 'charge', value: 0 }])).toHaveLength(1);
    expect(impossible([{ op: 'eq', field: 'charge', value: 'dix' }])).toHaveLength(1);
    expect(impossible([{ op: 'gt', field: 'urgent', value: 1 }])).toHaveLength(1);
    expect(impossible([{ op: 'lt', field: 'charge', value: 100 }])).toEqual([]);
  });
  it('condition sur l’état incompatible avec l’état de départ', () => {
    expect(impossible([{ op: 'eq', field: 'state', value: 'termine' }])).toHaveLength(1);
    // « depuis tout état » filtré par l'état : possible depuis « À faire ».
    expect(impossible([{ op: 'eq', field: 'state', value: 'a_faire' }], '*')).toEqual([]);
  });
  it('« ou » impossible seulement si toutes les alternatives le sont', () => {
    expect(impossible([{ op: 'any', conditions: [{ op: 'eq', field: 'priorite', value: 'x' }, { op: 'eq', field: 'priorite', value: 'y' }] }])).toHaveLength(1);
    expect(impossible([{ op: 'any', conditions: [{ op: 'eq', field: 'priorite', value: 'x' }, { op: 'filled', field: 'responsable' }] }])).toEqual([]);
  });
  it('champ absent du type quand plusieurs types partagent le workflow', () => {
    const def = withCond([{ op: 'filled', field: 'responsable' }]);
    def.objectTypes.push({ key: 'jalon', label: 'Jalon', pluralLabel: 'Jalons', refPrefix: 'J', traits: [], fields: [], workflow: 'wf' });
    def.views[0]!.typeKeys.push('jalon');
    expect(validateMethodDefinition(def).ok).toBe(true); // la validation ne voit pas le problème…
    const f = only(def, 'impossible_condition');
    expect(f).toHaveLength(1); // … la simulation, si : pour « Jalon », le champ n'existe pas.
    expect(f[0]!.message).toContain('(type « Jalon »)');
  });
  it('analyse fine des conditions', () => {
    const scope: ConditionScope = { typeLabel: 'Tâche', fields: FIELDS, states: STATES, fromState: 'a_faire' };
    expect(impossibleReasons(undefined, scope)).toEqual([]);
    expect(impossibleReasons([{ op: 'not', condition: { op: 'filled', field: 'title' } }], scope)).toHaveLength(1);
    expect(impossibleReasons([{ op: 'in', field: 'priorite', values: ['x', 'y'] }], scope)).toHaveLength(1);
    expect(impossibleReasons([{ op: 'in', field: 'priorite', values: ['haute'] }, { op: 'eq', field: 'priorite', value: 'basse' }], scope)).toHaveLength(1);
    expect(impossibleReasons([{ op: 'in', field: 'priorite', values: ['haute'] }, { op: 'in', field: 'priorite', values: ['basse'] }], scope)).toHaveLength(1);
    expect(impossibleReasons([{ op: 'gte', field: 'echeance', value: '2026-01-01' }, { op: 'lt', field: 'echeance', value: '2025-01-01' }], scope)).toHaveLength(1);
    expect(impossibleReasons([{ op: 'eq', field: 'responsable', value: null }, { op: 'filled', field: 'responsable' }], scope)).toHaveLength(1);
    expect(impossibleReasons([{ op: 'neq', field: 'inconnu', value: 'x' }], scope)).toEqual([]);
  });
});

describe('règle trapped_cycle', () => {
  it('signale un cycle d’où aucun état final n’est atteignable', () => {
    const def = method({
      states: [...STATES, { key: 'revue', label: 'En revue', category: 'active' }],
      transitions: [
        { from: ['a_faire'], to: 'en_cours' },
        { from: ['en_cours'], to: 'revue' },
        { from: ['revue'], to: 'en_cours' },
        { from: ['a_faire'], to: 'termine' },
      ],
    });
    const f = only(def, 'trapped_cycle');
    expect(f).toHaveLength(1);
    expect(f[0]!.message).toContain('« En cours », « En revue »');
    expect(rules(def)).not.toContain('dead_end');
  });
  it('un cycle avec une issue n’est pas signalé', () => {
    const def = method({
      transitions: [
        { from: ['a_faire'], to: 'en_cours' },
        { from: ['en_cours'], to: 'a_faire' },
        { from: ['en_cours'], to: 'termine' },
      ],
    });
    expect(only(def, 'trapped_cycle')).toEqual([]);
  });
});

describe('règle no_final_state', () => {
  it('signale un workflow sans état terminé ni annulé', () => {
    const def = method({ states: STATES.slice(0, 2), transitions: [{ from: ['a_faire'], to: 'en_cours' }, { from: ['en_cours'], to: 'a_faire' }] });
    expect(only(def, 'no_final_state')).toHaveLength(1);
    expect(only(method(), 'no_final_state')).toEqual([]);
  });
});

describe('règle unused_workflow', () => {
  it('signale un workflow utilisé par aucun type', () => {
    const def = method();
    def.workflows.push({ key: 'orphelin', label: 'Orphelin', initial: 'a', states: [{ key: 'a', label: 'A', category: 'done' }] });
    expect(only(def, 'unused_workflow')).toEqual([expect.objectContaining({ severity: 'info', path: 'workflows[1]' })]);
    expect(only(method(), 'unused_workflow')).toEqual([]);
  });
});

describe('règle type_without_view', () => {
  it('signale un type absent de toutes les vues', () => {
    const def = method({}, { views: [] });
    expect(only(def, 'type_without_view')).toEqual([expect.objectContaining({ severity: 'info', path: 'objectTypes[0]' })]);
    expect(only(method(), 'type_without_view')).toEqual([]);
  });
});

describe('règle unusable_view', () => {
  it('liste sans colonne et Kanban à un seul état', () => {
    const def = method({ initial: 'seul', states: [{ key: 'seul', label: 'Seul', category: 'done' }] }, {
      views: [
        { key: 'liste', label: 'Liste', kind: 'list', typeKeys: ['tache'], columns: [] },
        { key: 'kanban', label: 'Kanban', kind: 'kanban', typeKeys: ['tache'] },
      ],
    });
    expect(only(def, 'unusable_view').map((f) => f.path)).toEqual(['views[0].columns', 'views[1]']);
  });
  it('Kanban à un seul état : le message dit que la carte n’a aucune autre étape où passer, et que les colonnes du tableau restent libres (K-LIBRE)', () => {
    const def = method({ initial: 'seul', states: [{ key: 'seul', label: 'Seul', category: 'done' }] }, {
      views: [{ key: 'kanban', label: 'Kanban', kind: 'kanban', typeKeys: ['tache'] }],
    });
    const [finding] = only(def, 'unusable_view');
    expect(finding!.message).toBe('La vue Kanban « Kanban » repose sur des statuts qui n’ont qu’un seul statut : les cartes n’ont aucun autre statut où passer. Les colonnes du tableau, elles, restent libres.');
    expect(finding!.message).not.toContain('aucune carte ne peut être déplacée');
  });
  it('vues exploitables : aucune alerte', () => {
    const def = method({}, {
      views: [
        { key: 'liste', label: 'Liste', kind: 'list', typeKeys: ['tache'], columns: ['ref', 'title'] },
        { key: 'kanban', label: 'Kanban', kind: 'kanban', typeKeys: ['tache'] },
      ],
    });
    expect(only(def, 'unusable_view')).toEqual([]);
  });
});

describe('simulateur interactif', () => {
  const def = method({
    transitions: [
      { from: ['a_faire'], to: 'en_cours', conditions: [{ op: 'filled', field: 'responsable' }] },
      { from: ['en_cours'], to: 'termine', commentRequired: true },
    ],
  });
  it('explique les transitions bloquées, autorisées et non prévues', () => {
    const r = runSandbox(def, { typeKey: 'tache', state: 'a_faire', title: 'Exemple', fields: {} });
    expect(r.noWorkflow).toBe(false);
    expect(r.targets).toEqual([
      { to: 'en_cours', label: 'En cours', status: 'blocked', commentRequired: false, reasons: ['Le champ « Responsable » doit être renseigné.'] },
      { to: 'termine', label: 'Terminé', status: 'undeclared', commentRequired: false, reasons: ['Transition non prévue par les statuts.'] },
    ]);
    const ok = runSandbox(def, { typeKey: 'tache', state: 'a_faire', title: 'Exemple', fields: { responsable: 'Alex' } });
    expect(ok.targets[0]!.status).toBe('allowed');
    const fin = runSandbox(def, { typeKey: 'tache', state: 'en_cours', title: 'Exemple', fields: {} });
    expect(fin.targets.find((t) => t.to === 'termine')).toMatchObject({ status: 'allowed', commentRequired: true });
  });
  it('signale les valeurs d’exemple invalides', () => {
    const r = runSandbox(def, { typeKey: 'tache', state: null, title: 'x', fields: { charge: -3 } });
    expect(r.issues.map((i) => i.path)).toEqual(['fields.charge']);
    expect(runSandbox(def, { typeKey: 'inconnu', state: null, title: 'x', fields: {} }).issues).toHaveLength(1);
  });
});

describe('contrat UC-11 : comparaison entre champs, dérogations, contrôles', () => {
  const scope: ConditionScope = { typeLabel: 'Tâche', fields: FIELDS, states: STATES, fromState: 'a_faire' };

  it('comparaison entre champs : champ absent, comparaison stricte à soi-même, types incompatibles', () => {
    expect(impossibleReasons([{ op: 'gte', field: 'echeance', otherField: 'echeance' }], scope)).toEqual([]);
    expect(impossibleReasons([{ op: 'gte', field: 'echeance', otherField: 'inconnu' }], scope)).toHaveLength(1);
    expect(impossibleReasons([{ op: 'gt', field: 'charge', otherField: 'charge' }], scope)).toHaveLength(1);
    expect(impossibleReasons([{ op: 'lt', field: 'charge', otherField: 'echeance' }], scope)).toHaveLength(1);
    // Comparaison fausse si un champ est vide : incompatible avec « non renseigné ».
    expect(
      impossibleReasons([{ op: 'lte', field: 'charge', otherField: 'charge' }, { op: 'not', condition: { op: 'filled', field: 'charge' } }], scope),
    ).toHaveLength(1);
  });

  it('une transition impossible mais dérogeable ne rend pas l’état cible inaccessible', () => {
    const transitions = [
      { from: ['a_faire'], to: 'en_cours', conditions: [{ op: 'eq' as const, field: 'priorite', value: 'x' }], derogable: true },
      { from: ['en_cours'], to: 'termine' },
    ];
    const def = method({ transitions });
    expect(rules(def)).toEqual(['impossible_condition']);
    expect(only(def, 'impossible_condition')[0]!.message).toContain('autrement que par une exception justifiée');
    expect(rules(method({ transitions: [{ ...transitions[0]!, derogable: false }, transitions[1]!] }))).toContain('unreachable_state');
  });

  it('règle impossible_rule : contrôle bloquant ou alerte jamais satisfaits', () => {
    const def = method({}, {});
    def.objectTypes[0]!.rules = [
      { key: 'r1', severity: 'error', message: 'Charge négative interdite', condition: { op: 'lt', field: 'charge', value: 0 } },
      { key: 'r2', severity: 'warning', message: 'Priorité inconnue', condition: { op: 'eq', field: 'priorite', value: 'x' } },
      { key: 'r3', severity: 'error', message: 'Échéance après début', condition: { op: 'any', conditions: [{ op: 'not', condition: { op: 'filled', field: 'echeance' } }, { op: 'gte', field: 'echeance', otherField: 'echeance' }] } },
    ];
    const f = only(def, 'impossible_rule');
    expect(f.map((x) => x.path)).toEqual(['objectTypes[0].rules[0]', 'objectTypes[0].rules[1]']);
    expect(f[0]!.message).toContain('aucun élément de ce type ne pourra être enregistré');
    expect(f[1]!.message).toContain('sera toujours affichée');
  });

  it('prérequis de jalon jamais remplissable : signalé sous impossible_condition (stu-T1)', async () => {
    const { phasesMethod_1_0_0 } = await import('../../src/core/methods/builtin');
    const def = structuredClone(phasesMethod_1_0_0);
    def.phases[0]!.exit!.checks.push({ kind: 'min_items', typeKeys: ['reunion'], scope: 'phase', min: 1, condition: { op: 'eq', field: 'category', value: 'active' }, message: 'Une réunion en cours' });
    const f = simulateMethod(def).findings.filter((x) => x.rule === 'impossible_condition');
    expect(f.map((x) => x.path)).toEqual(['phases[0].exit.checks[2]']);
    expect(f[0]!.severity).toBe('warning');
  });

  it('les méthodes fournies (toutes versions) restent sans alerte', async () => {
    const { BUILTIN_METHODS } = await import('../../src/core/methods/builtin');
    for (const m of BUILTIN_METHODS) expect(simulateMethod(m).warnings, `${m.key}@${m.version}`).toBe(0);
  });
});
