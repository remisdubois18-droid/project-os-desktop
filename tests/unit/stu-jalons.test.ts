/**
 * stu-T1 — Jalons au Studio (REV-ST-3 a ; UC-09, UC-12) : édition des prérequis, livrables attendus, clôture, et
 * signalement des prérequis jamais remplissables par la simulation.
 */
import { describe, expect, it } from 'vitest';
import type { MethodDefinition, PhaseCheck } from '../../src/core/contracts/method';
import { validateMethodDefinition } from '../../src/core/domain/method-validation';
import { evaluatePhaseCheck } from '../../src/core/domain/phases';
import { BUILTIN_METHODS, phasesMethod_1_0_0 } from '../../src/core/methods/builtin';
import {
  categoryField,
  changeCheckKind,
  checkFields,
  conditionToList,
  describeCheck,
  listToCondition,
  milestoneProblems,
  newCheck,
  typeCategories,
  withClosure,
  withDeliverableTypes,
  withExit,
} from '../../src/core/studio/milestone-editing';
import { simulateMethod } from '../../src/core/studio/simulation';
import type { Item } from '../../src/core/contracts/entities';

/** Méthode faite « de zéro » : un livrable avec workflow, une note sans workflow, une phase sans prérequis. */
function base(): MethodDefinition {
  return {
    format: 'project-os/method',
    formatVersion: 1,
    key: 'user.essai',
    version: '1.0.0',
    name: 'Essai',
    description: '',
    projectFields: [{ key: 'objectif', label: 'Objectif', type: 'longtext' }],
    objectTypes: [
      {
        key: 'livrable',
        label: 'Livrable',
        pluralLabel: 'Livrables',
        refPrefix: 'L',
        traits: ['deliverable'],
        workflow: 'livrable',
        fields: [{ key: 'nature', label: 'Nature', type: 'enum', options: [{ key: 'note', label: 'Note' }] }],
      },
      { key: 'note', label: 'Note', pluralLabel: 'Notes', refPrefix: 'N', traits: [], fields: [] },
    ],
    workflows: [
      {
        key: 'livrable',
        label: 'Livrables',
        initial: 'a_faire',
        states: [
          { key: 'a_faire', label: 'À faire', category: 'todo' },
          { key: 'fait', label: 'Fait', category: 'done' },
        ],
      },
    ],
    phases: [{ key: 'cadrage', label: 'Cadrage' }, { key: 'realisation', label: 'Réalisation' }],
    views: [
      { key: 'livrables', label: 'Livrables', kind: 'list', typeKeys: ['livrable'], columns: ['ref', 'title'] },
      { key: 'notes', label: 'Notes', kind: 'list', typeKeys: ['note'], columns: ['ref', 'title'] },
    ],
  };
}

const item = (over: Partial<Item>): Item =>
  ({ id: 'i1', ref: 'L-1', title: 'Note de cadrage', typeKey: 'livrable', state: 'a_faire', phase: 'cadrage', fields: {}, deletedAt: null, ...over }) as Item;

describe('stu-T1 : édition des jalons', () => {
  it('un prérequis créé au Studio est valide, enregistré dans la définition et évalué par le noyau', () => {
    const def = base();
    const check = newCheck('min_items', def, def.phases[0]!)!;
    expect(check).toMatchObject({ kind: 'min_items', typeKeys: ['livrable'], scope: 'phase', min: 1, condition: { op: 'eq', field: 'category', value: 'done' } });
    const phase = withExit(withDeliverableTypes(def.phases[0]!, ['livrable']), { label: 'Validation du cadrage', derogable: true, checks: [check] });
    const next: MethodDefinition = { ...def, phases: [phase, def.phases[1]!] };
    expect(validateMethodDefinition(next).ok).toBe(true);
    expect(next.phases[0]).toMatchObject({ deliverableTypes: ['livrable'], exit: { derogable: true, checks: [check] } });

    const ctx = (items: Item[]) => ({ def: next, items, projectName: 'P', projectFields: {}, phaseKey: 'cadrage' });
    expect(evaluatePhaseCheck(check, ctx([item({})])).ok).toBe(false);
    expect(evaluatePhaseCheck(check, ctx([item({ state: 'fait' })])).ok).toBe(true);
  });

  it('prérequis de clôture : portée projet par défaut ; retirer le jalon retire la propriété', () => {
    const def = base();
    const check = newCheck('all_items', def, null)!;
    expect(check).toMatchObject({ kind: 'all_items', scope: 'project' });
    const closed = withClosure(def, { derogable: true, checks: [check] });
    expect(validateMethodDefinition(closed).ok).toBe(true);
    expect('closure' in withClosure(closed, undefined)).toBe(false);
    expect('exit' in withExit({ key: 'p', label: 'P', exit: { checks: [] } }, undefined)).toBe(false);
    expect('deliverableTypes' in withDeliverableTypes({ key: 'p', label: 'P', deliverableTypes: ['x'] }, [])).toBe(false);
  });

  it('prérequis sur la fiche du projet, et méthode sans type d’élément', () => {
    const def = base();
    expect(newCheck('project', def, null)).toMatchObject({ kind: 'project', condition: { op: 'filled', field: 'objectif' } });
    expect(newCheck('all_items', { ...def, objectTypes: [] }, null)).toBeNull();
  });

  it('textes par défaut neutres (« éléments « Actions » », « terminés ou annulés »)', () => {
    const def = base();
    expect(newCheck('all_items', def, def.phases[0]!)!.message).toBe('Tous les éléments « Livrables » de l’étape sont terminés ou annulés.');
    expect(newCheck('min_items', def, null)!.message).toBe('Au moins 1 élément « Livrables » du projet est terminé.');
  });

  it('type proposé par défaut : un type qui peut être terminé est préféré à un type sans workflow', () => {
    const def = base();
    const phase = withDeliverableTypes(def.phases[0]!, ['note', 'livrable']);
    expect(newCheck('all_items', def, phase)).toMatchObject({ typeKeys: ['livrable'] });
    expect(milestoneProblems({ ...def, phases: [withExit(phase, { checks: [newCheck('all_items', def, phase)!] })] })).toEqual([]);
  });

  it('changer de nature garde types, portée et message', () => {
    const def = base();
    const all = newCheck('all_items', def, def.phases[0]!)!;
    const min = changeCheckKind({ ...all, message: 'Mon message' }, 'min_items', def, def.phases[0]!)!;
    expect(min).toMatchObject({ kind: 'min_items', typeKeys: ['livrable'], scope: 'phase', min: 1, message: 'Mon message' });
    const back = changeCheckKind({ ...min, condition: undefined } as PhaseCheck, 'all_items', def, def.phases[0]!)!;
    expect(back).toMatchObject({ kind: 'all_items', condition: { op: 'in', field: 'category' } });
    expect(changeCheckKind(min, 'project', def, def.phases[0]!)).toMatchObject({ kind: 'project', message: 'Mon message' });
    expect(changeCheckKind({ kind: 'project', condition: { op: 'filled', field: 'objectif' }, message: 'Projet' }, 'min_items', def, def.phases[0]!)).toMatchObject({ kind: 'min_items', message: 'Projet' });
  });

  it('liste éditable ↔ condition unique', () => {
    expect(listToCondition(undefined)).toBeUndefined();
    const a = { op: 'filled', field: 'x' } as const;
    const b = { op: 'filled', field: 'y' } as const;
    expect(listToCondition([a])).toEqual(a);
    expect(listToCondition([a, b])).toEqual({ op: 'all', conditions: [a, b] });
    expect(conditionToList({ op: 'all', conditions: [a, b] })).toEqual([a, b]);
    expect(conditionToList({ op: 'all', conditions: [a, b], message: 'm' })).toHaveLength(1);
  });

  it('champs proposés : catégorie de statut puis champs des types cités ; description lisible', () => {
    const def = base();
    const check = newCheck('all_items', def, def.phases[0]!)!;
    expect(checkFields(def, check).map((f) => f.key)).toEqual(['category', 'nature']);
    expect(describeCheck(def, check, true)).toBe('Tous les éléments (Livrables) de l’étape : Catégorie de statut fait partie de « Terminé », « Annulé »');
    expect(categoryField(['done']).options).toEqual([{ key: 'done', label: 'Terminé' }]);
    expect(typeCategories(def, 'note')).toEqual([]);
  });
});

describe('stu-T1 : simulation des prérequis (règle impossible_condition)', () => {
  const sim = (def: MethodDefinition) => simulateMethod(def).findings.filter((f) => f.rule === 'impossible_condition');

  it('« terminé » exigé d’un type sans statut terminé ou sans workflow : alerte au bon chemin', () => {
    const def = base();
    const onNote: PhaseCheck = { kind: 'all_items', typeKeys: ['note'], scope: 'phase', condition: { op: 'eq', field: 'category', value: 'done' }, message: 'Notes closes' };
    const next = { ...def, phases: [withExit(def.phases[0]!, { checks: [onNote] }), def.phases[1]!] };
    const f = sim(next);
    expect(f.map((x) => x.path)).toEqual(['phases[0].exit.checks[0]']);
    expect(f[0]!.severity).toBe('warning');
    expect(f[0]!.message).toContain('« Notes closes »');
    expect(f[0]!.message).toContain('type « Note »');
    // Libellés français, jamais la clé interne de la catégorie.
    expect(f[0]!.message).toContain('Catégorie de statut « Terminé » exigée');
    expect(f[0]!.message).not.toMatch(/\bdone\b/);
  });

  it('catégorie absente du workflow, « renseignée » sans workflow, « différent de » impossible : messages en français', () => {
    const def = base();
    const mk = (typeKeys: string[], condition: PhaseCheck extends { condition?: infer C } ? C : never): PhaseCheck =>
      ({ kind: 'all_items', typeKeys, scope: 'project', condition, message: 'm' }) as PhaseCheck;
    const msg = (check: PhaseCheck) => sim(withClosure(def, { checks: [check] })).map((x) => x.message).join(' | ');
    expect(msg(mk(['livrable'], { op: 'eq', field: 'category', value: 'active' }))).toContain('aucun statut de catégorie « En cours »');
    expect(msg(mk(['note'], { op: 'filled', field: 'category' }))).toContain('n’a pas de statuts');
    const oneCat: MethodDefinition = { ...def, workflows: [{ ...def.workflows[0]!, states: [{ key: 'a_faire', label: 'À faire', category: 'todo' }] }] };
    const neq: PhaseCheck = { kind: 'all_items', typeKeys: ['livrable'], scope: 'project', condition: { op: 'neq', field: 'category', value: 'todo' }, message: 'm' };
    expect(sim(withClosure(oneCat, { checks: [neq] })).map((x) => x.message).join()).toContain('sont de catégorie « À faire »');
  });

  it('un vrai champ « category » du type : analyse prudente (aucune fausse alerte), champ réel proposé à l’édition', () => {
    const def = base();
    const withReal: MethodDefinition = {
      ...def,
      objectTypes: def.objectTypes.map((t) =>
        t.key === 'livrable' ? { ...t, fields: [...t.fields, { key: 'category', label: 'Catégorie', type: 'enum', options: [{ key: 'bug', label: 'Bug' }] }] } : t,
      ),
    };
    const check = newCheck('all_items', withReal, null)!;
    expect(sim(withClosure(withReal, { checks: [check] }))).toEqual([]);
    expect(checkFields(withReal, check).map((f) => f.label)).toEqual(['Nature', 'Catégorie']);
  });

  it('valeur hors des options d’une liste, sur la clôture et sur la fiche du projet', () => {
    const def = base();
    const badOption: PhaseCheck = { kind: 'min_items', typeKeys: ['livrable'], scope: 'project', min: 1, condition: { op: 'eq', field: 'nature', value: 'absente' }, message: 'Nature absente' };
    const badProject: PhaseCheck = { kind: 'project', condition: { op: 'all', conditions: [{ op: 'filled', field: 'objectif' }, { op: 'not', condition: { op: 'filled', field: 'objectif' } }] }, message: 'Objectif contradictoire' };
    const next = withClosure(def, { checks: [badOption, badProject] });
    expect(sim(next).map((x) => x.path)).toEqual(['closure.checks[0]', 'closure.checks[1]']);
  });

  it('« au moins N » : alerte seulement si aucun type cité ne peut compter ; « tous » : un seul type suffit', () => {
    const def = base();
    const cond = { op: 'eq', field: 'category', value: 'done' } as const;
    const min: PhaseCheck = { kind: 'min_items', typeKeys: ['livrable', 'note'], scope: 'project', min: 1, condition: cond, message: 'm' };
    const all: PhaseCheck = { kind: 'all_items', typeKeys: ['livrable', 'note'], scope: 'project', condition: cond, message: 'a' };
    expect(sim(withClosure(def, { checks: [min] }))).toEqual([]);
    expect(sim(withClosure(def, { checks: [all] })).map((x) => x.path)).toEqual(['closure.checks[0]']);
  });

  it('un prérequis possible ne donne aucune alerte', () => {
    const def = base();
    const ok = newCheck('all_items', def, def.phases[0]!)!;
    expect(sim({ ...def, phases: [withExit(def.phases[0]!, { checks: [ok] }), def.phases[1]!] })).toEqual([]);
  });

  it('la méthode par phases figée 1.0.0 et toutes les méthodes fournies restent sans alerte', () => {
    expect(milestoneProblems(phasesMethod_1_0_0)).toEqual([]);
    for (const m of BUILTIN_METHODS) expect(milestoneProblems(m), `${m.key}@${m.version}`).toEqual([]);
  });
});
