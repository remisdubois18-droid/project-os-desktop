/** D-920 à D-923 — conditions d'un filtre : « et », « ou », lignes incomplètes, valeurs vides, mots, personnes ; colonnes communes à plusieurs méthodes. */
import { describe, expect, it } from 'vitest';
import type { Item } from '../../src/core/contracts/entities';
import type { FilterRule, FilterRules, StoredFilter } from '../../src/core/contracts/filter-rules';
import { groupTaskLines, ownFields, shownTaskColumns, sortTaskLines, taskFields, taskValue, type TasksOwner } from '../../src/core/domain/all-tasks-list';
import { filterCites, filledRules, mapFilterPeople, opsOf, readyRules, ruleHolds, ruleNumber, rulesHold, rulesWords, type RuleField, type RuleValue } from '../../src/core/domain/filter-rules';
import { itemFilterFields, itemFilterValue } from '../../src/core/domain/item-filter-fields';
import { boardMethod_1_2_0 as boardMethod } from '../../src/core/methods/builtin/board-1.2.0';
import { rulesReader } from '../../src/renderer/features/projects/views/kanban-filter';
import { simpleMethod } from '../../src/core/methods/builtin/simple';
import { ALL_TASKS_LISTS, documentFitsScope, uiScopeSchema } from '../../src/core/ui/layout';

const TODAY = '2026-12-29';
const rule = (field: string, op: FilterRule['op'], values: string[] = [], people?: string[]): FilterRule => ({ field, op, values, ...(people ? { people } : {}) });
const rules = (match: 'all' | 'any', ...groups: ['all' | 'any', ...FilterRule[]][]): FilterRules => ({ match, groups: groups.map(([m, ...r]) => ({ match: m, rules: r })) });
const FIELDS = new Map<string, RuleField>(
  ([
    { key: 't', label: 'Titre', kind: 'text' },
    { key: 'n', label: 'Coût', kind: 'number', unit: '€' },
    { key: 'd', label: 'Échéance', kind: 'date' },
    { key: 'c', label: 'Priorité', kind: 'choice', options: [{ value: 'h', label: 'Haute' }, { value: 'b', label: 'Basse' }] },
    { key: 'p', label: 'Responsable', kind: 'person' },
    { key: 'f', label: 'Urgent', kind: 'flag' },
  ] satisfies RuleField[]).map((f) => [f.key, f]),
);
const holds = (r: FilterRule, value: RuleValue) => ruleHolds(r, FIELDS.get(r.field)!, value, { today: TODAY });

describe('une condition', () => {
  it('texte : sans accents ni majuscules', () => {
    expect(holds(rule('t', 'contains', ['ETE']), 'Un été chaud')).toBe(true);
    expect(holds(rule('t', 'excludes', ['été']), null)).toBe(true);
    expect(holds(rule('t', 'eq', ['relire']), ' Relire ')).toBe(true);
  });
  it('nombre : virgule comprise ; vide n’est ni plus petit ni égal à zéro', () => {
    expect(ruleNumber('1 200,5')).toBe(1200.5);
    expect(ruleNumber('douze')).toBeNull();
    expect(holds(rule('n', 'gte', ['1,5']), 1.5)).toBe(true);
    expect(holds(rule('n', 'lt', ['10']), null)).toBe(false);
    expect(holds(rule('n', 'eq', ['0']), null)).toBe(false);
    expect(holds(rule('n', 'neq', ['0']), null)).toBe(true);
  });
  it('date : jour choisi ou période, bornes comprises', () => {
    expect(holds(rule('d', 'lt', [TODAY]), '2026-12-28')).toBe(true);
    expect(holds(rule('d', 'period', ['days7']), '2027-01-04')).toBe(true);
    expect(holds(rule('d', 'period', ['days7']), '2027-01-05')).toBe(false);
    expect(holds(rule('d', 'period', ['past']), TODAY)).toBe(false);
    expect(holds(rule('d', 'period', ['last7']), '2026-12-23')).toBe(true);
    expect(holds(rule('d', 'empty'), null)).toBe(true);
  });
  it('choix et personnes : l’un des choix ; « n’est pas » garde le vide', () => {
    expect(holds(rule('c', 'any', ['h', 'b']), ['b'])).toBe(true);
    expect(holds(rule('c', 'none', ['h']), [])).toBe(true);
    expect(holds(rule('p', 'any', [], ['zoe lambda']), ['Zoé Lambda', 'Noa'])).toBe(true);
    expect(holds(rule('f', 'any', ['false']), ['false'])).toBe(true);
  });
  it('chaque genre a ses comparaisons', () => {
    for (const f of FIELDS.values()) expect(opsOf(f.kind).length, f.kind).toBeGreaterThan(0);
  });
});

describe('plusieurs conditions', () => {
  const value: Record<string, RuleValue> = { t: 'Relire', n: 5, c: ['h'], p: [] };
  const keeps = (r: FilterRules) => {
    const ready = readyRules(r, FIELDS);
    return ready === null || rulesHold(ready, FIELDS, (k) => value[k] ?? null, { today: TODAY });
  };
  const yes = rule('c', 'any', ['h']);
  const no = rule('n', 'gt', ['9']);
  it('« et », « ou », et des groupes qui mêlent les deux', () => {
    expect(keeps(rules('all', ['all', yes, no]))).toBe(false);
    expect(keeps(rules('all', ['any', yes, no]))).toBe(true);
    expect(keeps(rules('any', ['all', yes, no], ['all', yes]))).toBe(true);
    expect(keeps(rules('all', ['any', yes, no], ['all', no]))).toBe(false);
  });
  it('une ligne incomplète, illisible ou d’une autre vue ne cache rien et ne vaut pas « vrai » dans un « ou »', () => {
    expect(keeps(rules('all', ['all', rule('n', 'gt', ['douze'])]))).toBe(true);
    expect(keeps(rules('all', ['all', rule('ailleurs', 'filled')]))).toBe(true);
    expect(keeps(rules('all', ['any', no, rule('c', 'any', [])]))).toBe(false);
    expect(filledRules(rules('all', ['all', rule('c', 'any', []), rule('p', 'any', [], [])]))).toBeNull();
  });
  it('se dit en une phrase', () => {
    expect(rulesWords(rules('any', ['all', yes, rule('n', 'gte', ['1.5'])], ['all', rule('p', 'any', [], ['Zoé', 'Noa'])]), FIELDS)).toBe('(Priorité est Haute et Coût est au moins 1,5 €) ou Responsable est Zoé ou Noa');
    expect(rulesWords(rules('all', ['all', rule('c', 'any', ['parti'])]), FIELDS)).toBe('Priorité est choix retiré');
  });
});

it('les noms d’un filtre gardé se réécrivent partout ; rien à changer rend le même objet', () => {
  const f: StoredFilter = { text: '', labelIds: [], noLabel: false, people: ['Zoé'], noPerson: false, due: [], done: 'all', mine: false, rules: rules('all', ['all', rule('p', 'any', [], ['Zoé', 'Noa'])]) };
  expect(filterCites(f, (n) => n === 'Noa')).toBe(true);
  const next = mapFilterPeople(f, (n) => (n === 'Zoé' ? 'Noa' : n));
  expect([next.people, next.rules!.groups[0]!.rules[0]!.people]).toEqual([['Noa'], ['Noa']]);
  expect(mapFilterPeople(f, (n) => n)).toBe(f);
});

const item = (typeKey: string, ref: string, title: string, state: string | null, fields: Record<string, unknown> = {}) => ({ id: ref, ref, typeKey, title, state, fields, phase: null, deletedAt: null, updatedAt: '' }) as unknown as Item;

describe('informations d’une vue', () => {
  const typeKeys = simpleMethod.objectTypes.map((t) => t.key);
  const fields = itemFilterFields({ def: simpleMethod, typeKeys, labels: [{ id: 'x', name: 'Urgent' }], items: [], people: ['Zoé'] });
  it('propose chaque champ des types montrés, une seule fois', () => {
    const keys = fields.map((f) => f.key);
    expect(new Set(keys).size).toBe(keys.length);
    for (const t of simpleMethod.objectTypes) for (const f of t.fields) expect(keys, `${t.key}.${f.key}`).toContain(f.key);
  });
  it('une colonne calculée pas encore lue ne cache rien', () => {
    const f = new Map([['m.x', { key: 'm.x', label: 'X', kind: 'text' as const }]]);
    const r = rules('all', ['all', rule('m.x', 'filled')]);
    const kept = (cells: Record<string, Record<string, never>> | null) => rulesReader({ def: simpleMethod, items: [], fields: f, today: TODAY, cells: cells as never })(item('action', 'A-1', 'X', 'a_faire') as never, r, { labelIdsOf: () => [] } as never);
    expect([kept(null), kept({}), kept({ 'm.x': {} })]).toEqual([true, true, false]);
  });
  it('lit le statut par son libellé, et une information absente comme vide', () => {
    const a = item('action', 'A-1', 'Relire', 'a_faire');
    const read = (key: string) => itemFilterValue(simpleMethod, a, fields.find((f) => f.key === key)!, { labelIdsOf: () => ['x'] });
    expect(read('state')).toEqual(['À faire']);
    expect(read('#label')).toEqual(['x']);
    expect(read('echeance')).toBeNull();
  });
});

describe('« Toutes les tâches » en liste', () => {
  const card = boardMethod.objectTypes[0]!.key;
  const due = ownFields(boardMethod, card).get('due')!.key;
  const task = (i: Item, column: 'todo' | 'done' | 'none', person: string | null, d: string | null) => ({ item: i, column, person, due: d });
  const site: TasksOwner = { project: { id: 's', name: 'Site', code: 'SITE' }, def: simpleMethod, tasks: [task(item('action', 'A-2', 'Écrire', 'terminee', { responsable: 'Zoé', echeance: '2027-01-02' }), 'done', 'Zoé', '2027-01-02'), task(item('action', 'A-10', 'Relire', 'a_faire'), 'todo', null, null)] };
  const idees: TasksOwner = { project: { id: 'i', name: 'Idées', code: null }, def: boardMethod, tasks: [task(item(card, 'C-1', 'Visiter', null, { [due]: '2027-01-01' }), 'none', null, '2027-01-01')] };
  const owners = [idees, site];
  const fields = taskFields(owners, ['Zoé']);
  const byKey = new Map(fields.map((f) => [f.key, f]));
  const lines = owners.flatMap((owner) => owner.tasks.map((t) => ({ owner, task: t })));
  const refs = (key: string, dir: 1 | -1) => sortTaskLines(lines, { key, dir }, byKey).map((l) => l.task.item.ref);

  it('chaque colonne trouve le champ de son type ; aucun nom n’est proposé deux fois', () => {
    expect(ownFields(simpleMethod, 'action').get('person')?.key).toBe('responsable');
    expect(new Set(fields.map((f) => f.key)).size).toBe(fields.length);
    expect(new Set(fields.map((f) => f.label)).size).toBe(fields.length);
    expect(byKey.get('project')!.options).toEqual([{ value: 'i', label: 'Idées' }, { value: 's', label: 'Site' }]);
  });
  it('un choix se compare par son libellé, d’une méthode à l’autre', () => {
    const type = simpleMethod.objectTypes.find((t) => t.key === 'action')!;
    const choice = type.fields.find((f) => f.type === 'enum')!;
    const [column] = [...ownFields(simpleMethod, 'action')].find(([, f]) => f === choice)!;
    const t = task(item('action', 'A-3', 'X', 'a_faire', { [choice.key]: choice.options![0]!.key }), 'todo', null, null);
    expect(taskValue(site, t, byKey.get(column)!)).toEqual([choice.options![0]!.label]);
  });
  it('trie dans les deux sens, le vide en dernier', () => {
    expect(refs('due', 1)).toEqual(['C-1', 'A-2', 'A-10']);
    expect(refs('due', -1)).toEqual(['A-2', 'C-1', 'A-10']);
    expect(refs('ref', 1)).toEqual(['C-1', 'A-2', 'A-10']);
    expect(refs('state', 1)).toEqual(['A-10', 'A-2', 'C-1']);
    // Par projet : le nom qu'on lit, pas l'identifiant (D-1327).
    expect([refs('project', 1), refs('project', -1)]).toEqual([['C-1', 'A-2', 'A-10'], ['A-2', 'A-10', 'C-1']]);
    expect(byKey.get('state')!.options!.map((o) => o.label)).toContain('En cours');
    expect(refs('colonne partie', 1)).toEqual(['C-1', 'A-2', 'A-10']);
  });
  it('regroupe ; « Sans responsable » vient en dernier', () => {
    expect(groupTaskLines(lines, 'none')).toBeNull();
    expect(groupTaskLines(lines, 'person')!.map((g) => [g.label, g.lines.length])).toEqual([['Zoé', 1], ['Sans responsable', 2]]);
    expect(groupTaskLines(lines, 'progress')!.map((g) => g.label)).toEqual(['Sans statut', 'À faire', 'Terminé']);
  });
  it('garde le titre, laisse une colonne qui n’existe plus', () => {
    expect(shownTaskColumns(['due', 'partie'], ['title', 'due'])).toEqual(['title', 'due']);
  });
  it('ses vues ont leur portée', () => {
    const doc = { format: 'project-os/ui-lists' as const, version: 1 as const, projectId: ALL_TASKS_LISTS, lists: {} } as const;
    expect(uiScopeSchema.safeParse('lists:all-tasks').success).toBe(true);
    expect(uiScopeSchema.safeParse('lists:autre').success).toBe(false);
    expect(documentFitsScope('lists:all-tasks', doc as never)).toBe(true);
    expect(documentFitsScope('lists:3f2b8c1e-7a4d-4e5f-9b6a-1c2d3e4f5a6b', doc as never)).toBe(false);
  });
});
