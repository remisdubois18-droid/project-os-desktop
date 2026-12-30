/**
 * BAO-18, étape B — calcul pur de la duplication d'un projet (`core/domain/project-copy.ts`) : source refusée, prêt à ce poste, dates (garder,
 * décaler en jours du calendrier, vider), plan vérifié avant toute écriture (borne, types, parents d'abord, références, liens et leur type,
 * fiche, étapes). Dates fixes ; aucune base.
 */
import { describe, expect, it } from 'vitest';
import type { FieldValues } from '../../src/core/contracts/entities';
import type { MethodDefinition, ObjectTypeDef } from '../../src/core/contracts/method';
import { phasesMethod } from '../../src/core/methods/builtin';
import {
  applyDate, copyableTypes, copyProjectName, isLentToHere, MEETING_CHOSEN, PARENT_LOOP, planCounts, planProjectCopy, PROJECT_COPY_ITEMS_MAX, SHIFT_INVALID, shiftProblem, SOURCE_DELETED,
  SOURCE_DEPRECATED, SOURCE_FREE_BOARD, SOURCE_HANDED_BACK, SOURCE_LENT_HERE, SOURCE_PARTIAL_COPY, sourceRefusal, TOO_MANY_ITEMS, UNKNOWN_TYPE, type ProjectCopyInput, type SourceItem,
} from '../../src/core/domain/project-copy';

/** Méthode par phases, plus un champ `reference` sur l'action (vers une action) et un champ `reference` sur la fiche. */
function method(): MethodDefinition {
  const def = structuredClone(phasesMethod) as MethodDefinition;
  const action = def.objectTypes.find((t) => t.key === 'action')!;
  action.fields.push({ key: 'suite_de', label: 'Suite de', type: 'reference', refType: 'action' });
  action.fields.push({ key: 'calcule', label: 'Calculé', type: 'text', formula: { op: 'literal', value: 'x' } as never });
  def.projectFields.push({ key: 'pilote', label: 'Action pilote', type: 'reference', refType: 'action' });
  return def;
}
const def = method();
const types = def.objectTypes as ObjectTypeDef[];

let seq = 0;
const it_ = (over: Partial<SourceItem> & { id: string }): SourceItem => ({ typeKey: 'action', title: over.id, fields: {}, phase: 'cadrage', ref: `A-${++seq}`, deletedAt: null, rank: `0000000${seq}V`, ...over });

function input(over: Partial<ProjectCopyInput> = {}): ProjectCopyInput {
  return {
    description: 'Description',
    projectFields: def.projectFields,
    projectValues: { objectifs: 'Livrer', date_debut: '2026-01-05', pilote: 'a1' },
    types,
    phases: [
      { key: 'cadrage', plannedEnd: '2026-02-27' },
      { key: 'realisation', plannedEnd: null },
      { key: 'cloture', plannedEnd: '2026-12-31' },
    ],
    items: [],
    labels: [{ id: 'l1', name: 'Urgent', color: 'rouge' }],
    assignments: [],
    archivedItemIds: new Set(),
    listsOf: new Map(),
    links: [],
    typeKeys: ['action', 'livrable'],
    dates: { mode: 'keep' },
    ...over,
  };
}

const ok = (i: ProjectCopyInput) => {
  const r = planProjectCopy(i);
  if (!r.ok) throw new Error(r.message);
  return r.plan;
};

describe('source refusée', () => {
  const facts = { methodKey: 'builtin.phases', methodStatus: 'published', methodVersion: '1.3.0', phases: 3, types, lentHere: false };
  it('un projet ordinaire se duplique', () => {
    expect(sourceRefusal(facts)).toBeNull();
  });
  it('copie partielle, copie rendue, prêté à ce poste, supprimé : refus dit', () => {
    expect(sourceRefusal({ ...facts, copy: true })).toBe(SOURCE_PARTIAL_COPY);
    expect(sourceRefusal({ ...facts, handedBack: { to: 'Marie', at: '2026-11-01T00:00:00.000Z' } })).toBe(SOURCE_HANDED_BACK);
    expect(sourceRefusal({ ...facts, lentHere: true })).toBe(SOURCE_LENT_HERE);
    expect(sourceRefusal({ ...facts, deletedAt: '2026-11-01T00:00:00.000Z' })).toBe(SOURCE_DELETED);
  });
  it('un tableau libre renvoie vers « Copier le tableau » ; une version archivée est refusée', () => {
    expect(sourceRefusal({ ...facts, methodKey: 'builtin.board', phases: 0, types: [{ fields: [] }] })).toBe(SOURCE_FREE_BOARD);
    expect(sourceRefusal({ ...facts, methodStatus: 'deprecated' })).toBe(SOURCE_DEPRECATED('1.3.0'));
  });
  it('prêté à ce poste : seulement un prêt tenu et ouvert', () => {
    const row = { projectId: 'p', role: 'holds', kind: 'lend', state: 'open' };
    expect(isLentToHere([row], 'p')).toBe(true);
    expect(isLentToHere([row], 'q')).toBe(false);
    expect(isLentToHere([{ ...row, role: 'gave' }], 'p')).toBe(false);
    expect(isLentToHere([{ ...row, kind: 'transfer' }], 'p')).toBe(false);
    expect(isLentToHere([{ ...row, state: 'closed' }], 'p')).toBe(false);
  });
  it('les réunions ne sont pas proposées ; le nom proposé est « Copie de X »', () => {
    expect(copyableTypes(types).map((t) => t.key)).not.toContain('reunion');
    expect(copyableTypes(types).map((t) => t.key)).toContain('action');
    expect(copyProjectName('Refonte')).toBe('Copie de Refonte');
    expect(copyProjectName('x'.repeat(300))).toHaveLength(200);
  });
});

describe('dates', () => {
  it('garder, décaler en jours du calendrier (mois, année, négatif), vider', () => {
    expect(applyDate('2026-01-31', { mode: 'keep' })).toBe('2026-01-31');
    expect(applyDate('2026-01-31', { mode: 'shift', days: 1 })).toBe('2026-02-01');
    expect(applyDate('2026-12-25', { mode: 'shift', days: 10 })).toBe('2027-01-04');
    expect(applyDate('2026-03-01', { mode: 'shift', days: -1 })).toBe('2026-02-28');
    expect(applyDate('2028-02-28', { mode: 'shift', days: 1 })).toBe('2028-02-29');
    expect(applyDate('2026-03-01', { mode: 'clear' })).toBeNull();
  });
  it('décalage borné et entier', () => {
    expect(shiftProblem({ mode: 'shift', days: 3650 })).toBeNull();
    expect(shiftProblem({ mode: 'shift', days: -3650 })).toBeNull();
    expect(shiftProblem({ mode: 'shift', days: 3651 })).toBe(SHIFT_INVALID);
    expect(shiftProblem({ mode: 'shift', days: 1.5 })).toBe(SHIFT_INVALID);
    expect(planProjectCopy(input({ dates: { mode: 'shift', days: Number.NaN } }))).toEqual({ ok: false, message: SHIFT_INVALID });
  });
  it('les fins prévues des étapes suivent le choix ; la fiche du projet garde ses dates', () => {
    const shifted = ok(input({ dates: { mode: 'shift', days: 7 } }));
    expect(shifted.phases).toEqual([{ phaseKey: 'cadrage', plannedEnd: '2026-03-06', from: null }, { phaseKey: 'cloture', plannedEnd: '2027-01-07', from: null }]);
    expect(shifted.projectFields.date_debut).toBe('2026-01-05');
    expect(ok(input({ dates: { mode: 'clear' } })).phases).toEqual([]);
  });
  it('les champs date des éléments suivent le choix ; une date obligatoire ne se vide pas (comptée)', () => {
    const fields: FieldValues = { debut: '2026-03-01', echeance: '2026-03-10' };
    const items = [it_({ id: 'a1', fields })];
    expect(ok(input({ items, dates: { mode: 'shift', days: 30 } })).items[0]!.fields).toMatchObject({ debut: '2026-03-31', echeance: '2026-04-09' });
    const cleared = ok(input({ items, dates: { mode: 'clear' } }));
    expect(cleared.items[0]!.fields).not.toHaveProperty('debut');
    expect(cleared.items[0]!.fields).not.toHaveProperty('echeance');
    const req = structuredClone(types);
    req.find((t) => t.key === 'action')!.fields.find((f) => f.key === 'echeance')!.required = true;
    const kept = ok(input({ types: req, items, dates: { mode: 'clear' } }));
    expect(kept.items[0]!.fields).toEqual({ echeance: '2026-03-10' });
    expect(kept.skipped.requiredDatesKept).toBe(1);
  });
});

describe('plan', () => {
  it('fiche : champs saisis, ni calculés ni `reference` (vidés et comptés) ; description reprise', () => {
    const plan = ok(input());
    expect(plan.projectFields).toEqual({ objectifs: 'Livrer', date_debut: '2026-01-05' });
    expect(plan.skipped.projectRefsCleared).toBe(1);
    expect(plan.description).toBe('Description');
  });
  it('élément : recette de T5 (titre, champs saisis, étiquettes par nom, cases), étape et document attendu repris', () => {
    const items = [it_({ id: 'a1', title: 'Rédiger', fields: { description: 'Texte', calcule: 'x', priorite: 'haute' }, phase: 'realisation', methodElement: 'doc-1' })];
    const plan = ok(input({ items, assignments: [{ itemId: 'a1', labelId: 'l1' }], listsOf: new Map([['a1', [{ title: 'Liste', entries: ['Un', 'Deux'] }]]]) }));
    expect(plan.items).toEqual([
      { sourceId: 'a1', typeKey: 'action', title: 'Rédiger', fields: { description: 'Texte', priorite: 'haute' }, phase: 'realisation', methodElement: 'doc-1', parentSourceId: null, labelNames: ['Urgent'], lists: [{ title: 'Liste', entries: ['Un', 'Deux'] }], laterRefs: {} },
    ]);
    expect(plan.labels).toEqual([{ name: 'Urgent', color: 'rouge' }]);
  });
  it('seuls les types choisis ; les supprimés jamais ; les réunions refusées', () => {
    const items = [it_({ id: 'a1' }), it_({ id: 'd1', typeKey: 'decision' }), it_({ id: 'a2', deletedAt: '2026-01-01T00:00:00.000Z' })];
    const plan = ok(input({ items }));
    expect(plan.items.map((i) => i.sourceId)).toEqual(['a1']);
    expect(plan.skipped.notChosen).toBe(1);
    expect(planProjectCopy(input({ typeKeys: ['reunion'] }))).toEqual({ ok: false, message: MEETING_CHOSEN });
    expect(planProjectCopy(input({ items: [it_({ id: 'x', typeKey: 'inconnu' })], typeKeys: ['inconnu'] }))).toEqual({ ok: false, message: UNKNOWN_TYPE });
  });
  it('parents d’abord, puis l’ordre du projet ; parent non copié : à la racine (compté) ; boucle : rien', () => {
    const items = [it_({ id: 'enfant', parentId: 'parent', rank: '00000001V' }), it_({ id: 'autre', rank: '00000002V' }), it_({ id: 'parent', rank: '00000003V' }), it_({ id: 'orphelin', parentId: 'd1', rank: '00000004V' }), it_({ id: 'd1', typeKey: 'decision' })];
    const plan = ok(input({ items }));
    expect(plan.items.map((i) => [i.sourceId, i.parentSourceId])).toEqual([['autre', null], ['parent', null], ['enfant', 'parent'], ['orphelin', null]]);
    expect(plan.skipped.parentsAtRoot).toBe(1);
    const loop = [it_({ id: 'x', parentId: 'y' }), it_({ id: 'y', parentId: 'x' })];
    expect(planProjectCopy(input({ items: loop }))).toEqual({ ok: false, message: PARENT_LOOP });
  });
  it('références : vers un élément déjà créé (posée à la création), créé plus bas (posée après), non copié (vidée, comptée)', () => {
    const items = [it_({ id: 'a1', rank: '00000001V' }), it_({ id: 'a2', fields: { suite_de: 'a1' }, rank: '00000002V' }), it_({ id: 'a0', fields: { suite_de: 'a3' }, rank: '00000000V' }), it_({ id: 'a3', rank: '00000003V' }), it_({ id: 'a4', fields: { suite_de: 'ailleurs' }, rank: '00000004V' })];
    const plan = ok(input({ items }));
    const of = (id: string) => plan.items.find((i) => i.sourceId === id)!;
    expect(of('a2').fields).toEqual({ suite_de: 'a1' });
    expect(of('a0').fields).toEqual({});
    expect(of('a0').laterRefs).toEqual({ suite_de: 'a3' });
    expect(of('a4').fields).toEqual({});
    expect(plan.skipped.refsCleared).toBe(1);
    expect(planCounts(plan).refs).toBe(1);
  });
  it('liens : dépendances internes avec type et décalage (défauts omis) ; vers un autre projet ou un bout non copié : comptées ; autre genre : compté', () => {
    const items = [it_({ id: 'a1' }), it_({ id: 'a2' }), it_({ id: 'd1', typeKey: 'decision' })];
    const links = [
      { fromId: 'a2', toId: 'a1', kind: 'depends_on', dependencyType: 'ss' as const, lagDays: 2 },
      { fromId: 'a1', toId: 'a2', kind: 'depends_on', dependencyType: 'fs' as const, lagDays: 0 },
      { fromId: 'a1', toId: 'externe', kind: 'depends_on' },
      { fromId: 'a1', toId: 'd1', kind: 'depends_on' },
      { fromId: 'a1', toId: 'a2', kind: 'relates' },
    ];
    const plan = ok(input({ items, links }));
    expect(plan.links).toEqual([{ fromSourceId: 'a2', toSourceId: 'a1', dependencyType: 'ss', lagDays: 2 }, { fromSourceId: 'a1', toSourceId: 'a2' }]);
    expect(plan.skipped.linksOutside).toBe(2);
    expect(plan.skipped.linksOtherKind).toBe(1);
  });
  it(`borne : ${PROJECT_COPY_ITEMS_MAX} éléments passent, un de plus et rien n’est créé`, () => {
    const many = (n: number) => Array.from({ length: n }, (_, i) => it_({ id: `m${i}` }));
    expect(ok(input({ items: many(PROJECT_COPY_ITEMS_MAX) })).items).toHaveLength(PROJECT_COPY_ITEMS_MAX);
    expect(planProjectCopy(input({ items: many(PROJECT_COPY_ITEMS_MAX + 1) }))).toEqual({ ok: false, message: TOO_MANY_ITEMS(PROJECT_COPY_ITEMS_MAX + 1) });
    // Les éléments des types non choisis ne comptent pas dans la borne.
    expect(ok(input({ items: [...many(PROJECT_COPY_ITEMS_MAX), it_({ id: 'd', typeKey: 'decision' })] })).items).toHaveLength(PROJECT_COPY_ITEMS_MAX);
  });
  it('aucun type choisi : la fiche et les étapes seulement (aucune étiquette n’est posée sur un élément copié)', () => {
    const plan = ok(input({ items: [it_({ id: 'a1' })], typeKeys: [] }));
    expect(plan.items).toEqual([]);
    expect(plan.phases).toHaveLength(2);
    expect(planCounts(plan)).toEqual({ phases: 2, labels: 0, items: 0, refs: 0, links: 0 });
    expect(plan.skipped.labelsUnused).toBe(1);
  });
  it('cartes archivées du tableau : jamais copiées, comptées ; un lien, un parent ou une référence vers elles suit la règle du non-copié', () => {
    const items = [it_({ id: 'a1' }), it_({ id: 'arch', title: 'Archivée' }), it_({ id: 'enfant', parentId: 'arch', fields: { suite_de: 'arch' } }), it_({ id: 'd1', typeKey: 'decision' }), it_({ id: 'darch', typeKey: 'decision' })];
    const links = [{ fromId: 'a1', toId: 'arch', kind: 'depends_on' }];
    const plan = ok(input({ items, links, archivedItemIds: new Set(['arch', 'darch']) }));
    expect(plan.items.map((i) => i.sourceId)).toEqual(['a1', 'enfant']);
    // Archivée d'un type coché : comptée « archivée » ; d'un type non coché : comptée « non cochée ».
    expect(plan.skipped.archived).toBe(1);
    expect(plan.skipped.notChosen).toBe(2);
    expect(plan.skipped.parentsAtRoot).toBe(1);
    expect(plan.skipped.refsCleared).toBe(1);
    expect(plan.skipped.linksOutside).toBe(1);
    expect(plan.links).toEqual([]);
    // Les archivées ne comptent pas dans la borne.
    const many = Array.from({ length: PROJECT_COPY_ITEMS_MAX }, (_, i) => it_({ id: `m${i}` }));
    expect(ok(input({ items: [...many, it_({ id: 'x' })], archivedItemIds: new Set(['x']) })).items).toHaveLength(PROJECT_COPY_ITEMS_MAX);
  });
  it('étiquettes : seules celles posées sur un élément copié sont recréées, dans l’ordre du projet ; les autres sont comptées', () => {
    const labels = [{ id: 'l1', name: 'Urgent', color: 'rouge' }, { id: 'l2', name: 'Plus tard', color: 'bleu' }, { id: 'l3', name: 'Décision', color: 'vert' }, { id: 'l4', name: 'Bloqué', color: 'gris' }];
    const items = [it_({ id: 'a1' }), it_({ id: 'a2' }), it_({ id: 'd1', typeKey: 'decision' }), it_({ id: 'arch' })];
    const assignments = [{ itemId: 'a2', labelId: 'l4' }, { itemId: 'a1', labelId: 'l1' }, { itemId: 'a2', labelId: 'l1' }, { itemId: 'd1', labelId: 'l3' }, { itemId: 'arch', labelId: 'l2' }];
    const plan = ok(input({ items, labels, assignments, archivedItemIds: new Set(['arch']) }));
    expect(plan.labels).toEqual([{ name: 'Urgent', color: 'rouge' }, { name: 'Bloqué', color: 'gris' }]);
    expect(plan.skipped.labelsUnused).toBe(2);
  });
});

describe('champs sous condition (D-595)', () => {
  const type: ObjectTypeDef = {
    ...types.find((t) => t.key === 'action')!,
    fields: [
      { key: 'urgent', label: 'Urgent', type: 'boolean' },
      { key: 'limite', label: 'Date limite', type: 'date', requiredWhen: { op: 'eq', field: 'urgent', value: true } },
      { key: 'domaine', label: 'Domaine', type: 'enum', options: [{ key: 'a', label: 'A' }, { key: 'b', label: 'B' }] },
      { key: 'cause', label: 'Cause', type: 'enum', optionsFrom: 'domaine', options: [{ key: 'x', label: 'X', parents: ['a'] }] },
    ],
  };
  const copy = (fields: FieldValues) => ok(input({ types: [type], typeKeys: ['action'], items: [it_({ id: 'a1', fields })], dates: { mode: 'clear' } })).items[0]!.fields;
  it('une date exigée dans la situation de l’élément est gardée, sinon vidée', () => {
    expect(copy({ urgent: true, limite: '2026-02-01' })).toEqual({ urgent: true, limite: '2026-02-01' });
    expect(copy({ urgent: false, limite: '2026-02-01' })).toEqual({ urgent: false });
  });
  it('un choix qui ne va plus avec sa liste est laissé vide', () => {
    expect(copy({ domaine: 'b', cause: 'x' })).toEqual({ domaine: 'b' });
    expect(copy({ domaine: 'a', cause: 'x' })).toEqual({ domaine: 'a', cause: 'x' });
  });
});
