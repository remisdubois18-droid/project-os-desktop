/** D-1386 — listes : tri et regroupement sur plusieurs niveaux, choix multiples, largeurs gardées, export dans le même ordre. */
import { describe, expect, it } from 'vitest';
import type { Item } from '../../src/core/contracts/entities';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { sortTaskLines, taskGroupLevels, type TaskFacts, type TaskLine } from '../../src/core/domain/all-tasks-list';
import { groupChoices, groupLevels, groupList, presetFields } from '../../src/core/domain/list-display';
import { clickSort, groupsOf, sortsOf, storedGroups, storedSorts, type ColumnSort } from '../../src/core/domain/list-levels';
import { viewRows, viewTable } from '../../src/core/domain/view-table';
import { simpleMethod } from '../../src/core/methods/builtin';
import { ListsLayoutSchema, type ListDisplay } from '../../src/core/ui/layout';

const def = simpleMethod as MethodDefinition;
const view = def.views.find((v) => v.kind === 'list' && v.typeKeys.includes('action'))!;
const item = (n: number, over: Partial<Item> = {}): Item => ({ id: `i${n}`, projectId: 'p', typeKey: 'action', ref: `A-${n}`, title: `T${n}`, state: 'a_faire', phase: null, fields: {}, deletedAt: null, rev: 1, ...over }) as Item;
const TODAY = '2026-12-24';
const refs = (items: readonly Item[]) => items.map((i) => i.ref).join(' ');
const up = (key: string): ColumnSort => ({ key, dir: 1 });
const down = (key: string): ColumnSort => ({ key, dir: -1 });

describe('tris', () => {
  const items = [
    item(1, { state: 'en_cours', fields: { responsable: 'Zoé', echeance: '2027-01-02' } }),
    item(2, { fields: { responsable: 'Alix', echeance: '2027-01-05' } }),
    item(3, { fields: { responsable: 'Alix', echeance: '2027-01-03' } }),
    item(4, { state: 'en_cours', fields: { responsable: 'Alix' } }),
    item(5, { fields: { echeance: '2027-01-01' } }),
  ];
  const sorted = (...[sort, ...sortThen]: ColumnSort[]) => refs(viewRows(def, view, items, { query: '', hideClosed: false, sort: sort!, sortThen }, null));

  it('le deuxième départage le premier, chacun dans son sens ; sans valeur en dernier ; puis la référence', () => {
    expect(sorted(up('responsable'))).toBe('A-2 A-3 A-4 A-1 A-5');
    expect(sorted(up('responsable'), up('echeance'))).toBe('A-3 A-2 A-4 A-1 A-5');
    expect(sorted(up('responsable'), down('echeance'))).toBe('A-2 A-3 A-4 A-1 A-5');
    expect(sorted(down('state'), up('responsable'), up('echeance'))).toBe('A-4 A-1 A-3 A-2 A-5');
  });
  it('le tableau exporté suit le même ordre', () => {
    const table = viewTable(def, view, items, { query: '', hideClosed: false, sort: up('responsable'), sortThen: [up('echeance')], columns: ['ref', 'title'] }, null);
    expect(table.rows.map((r) => r.ref)).toEqual(['A-3', 'A-2', 'A-4', 'A-1', 'A-5']);
  });
  it('un clic garde un seul tri et l’inverse ; Maj et un clic ajoutent, inversent, puis retirent ; trois au plus', () => {
    expect(clickSort([up('a')], 'b', false)).toEqual([up('b')]);
    expect(clickSort([up('a'), up('b')], 'a', false)).toEqual([down('a')]);
    expect(clickSort([up('a'), up('b')], 'b', false)).toEqual([up('b')]);
    expect(clickSort([up('a')], 'b', true)).toEqual([up('a'), up('b')]);
    expect(clickSort([up('a'), up('b')], 'b', true)).toEqual([up('a'), down('b')]);
    expect(clickSort([up('a'), down('b')], 'b', true)).toEqual([up('a')]);
    // Le seul tri ne se retire pas : il s'inverse.
    expect(clickSort([down('a')], 'a', true)).toEqual([up('a')]);
    expect(clickSort([up('a'), up('b'), up('c')], 'd', true)).toEqual([up('a'), up('b'), up('d')]);
  });
  it('sans doublon, et la forme gardée reste celle d’avant avec un seul tri', () => {
    expect(sortsOf({ sort: up('a'), sortThen: [down('a'), up('b')] })).toEqual([up('a'), up('b')]);
    expect(storedSorts([up('a')])).toEqual({ sort: up('a') });
    expect(storedSorts([up('a'), down('b')])).toEqual({ sort: up('a'), sortThen: [down('b')] });
  });
});

describe('regroupements l’un dans l’autre', () => {
  const items = [item(1, { state: 'en_cours', fields: { responsable: 'Zoé' } }), item(2, { fields: { responsable: 'Alix' } }), item(3, { fields: { responsable: 'Zoé' } }), item(4)];
  const levels = (by: string[], own = def) => groupLevels({ def: own, view, items, by, today: TODAY })!;

  it('chaque parent juste avant les siens, avec toutes ses lignes', () => {
    const groups = levels(['state', 'field:responsable']);
    expect(groups.map((g) => [g.depth, g.leaf, g.label, refs(g.items)])).toEqual([
      [0, false, 'À faire', 'A-2 A-3 A-4'],
      [1, true, 'Alix', 'A-2'],
      [1, true, 'Zoé', 'A-3'],
      [1, true, 'Sans responsable', 'A-4'],
      [0, false, 'En cours', 'A-1'],
      [1, true, 'Zoé', 'A-1'],
    ]);
    // « Zoé » sous deux statuts : deux groupes distincts, repliés chacun de leur côté.
    expect(new Set(groups.map((g) => g.key)).size).toBe(6);
    expect(groups[1]!.parents).toEqual([groups[0]!.key]);
  });
  it('une tâche ajoutée reçoit ce que demandent les deux groupes', () => {
    const [, alix] = levels(['state', 'field:responsable']);
    const outer = groupList({ def, view, items, by: 'state', today: TODAY })![0]!;
    const inner = groupList({ def, view, items, by: 'field:responsable', today: TODAY })![0]!;
    expect(alix!.preset).toEqual(outer.preset && inner.preset && { ...outer.preset, ...inner.preset, fields: { ...outer.preset.fields, ...inner.preset.fields } });
    expect(levels(['field:responsable', 'due']).find((g) => g.depth === 1)!.preset?.fields).toMatchObject({ responsable: 'Alix' });
  });
  it('un niveau disparu est sauté ; aucun niveau : pas de groupe', () => {
    expect(levels(['field:disparu', 'field:responsable']).map((g) => [g.depth, g.leaf, g.label])).toEqual([[0, true, 'Alix'], [0, true, 'Zoé'], [0, true, 'Sans responsable']]);
    expect(levels(['state', 'field:disparu']).every((g) => g.leaf)).toBe(true);
    expect(groupLevels({ def, view, items, by: [], today: TODAY })).toBeNull();
  });
  it('« Aucun » en premier retire tout, un doublon ne compte pas', () => {
    expect(groupsOf({ groupBy: 'none', groupThen: ['state'] })).toEqual([]);
    expect(groupsOf({ groupBy: 'state', groupThen: ['state', 'none', 'due'] })).toEqual(['state', 'due']);
    expect(storedGroups([])).toEqual({ groupBy: 'none' });
    expect(storedGroups(['state', 'due'])).toEqual({ groupBy: 'state', groupThen: ['due'] });
  });
  it('un champ « lien » sous un autre groupe : dans l’ordre des références, et les noms ne se lisent qu’une fois pour tous les groupes', () => {
    const linked: MethodDefinition = { ...def, objectTypes: def.objectTypes.map((t) => (t.key === 'action' ? { ...t, fields: [...t.fields, { key: 'attend', label: 'Attend', type: 'references' as const, refType: 'action' }] } : t)) };
    let reads = 0;
    const targets = [10, 2, 7].map((n) => Object.defineProperty(item(n), 'title', { get: () => ((reads += 1), `Cible ${n}`) }));
    const people = Array.from({ length: 40 }, (_, n) => `P${String(n).padStart(2, '0')}`);
    const rows = people.map((responsable, n) => item(100 + n, { fields: { responsable, attend: n === 0 ? ['i10', 'i2', 'effacé'] : n === 1 ? [] : ['i7'] } }));
    const groups = groupLevels({ def: linked, view, items: rows, by: ['field:responsable', 'field:attend'], today: TODAY, linkable: targets })!;
    expect(groups.slice(0, 5).map((g) => [g.depth, g.label, refs(g.items)])).toEqual([[0, 'P00', 'A-100'], [1, 'A-2 — Cible 2', 'A-100'], [1, 'A-10 — Cible 10', 'A-100'], [0, 'P01', 'A-101'], [1, 'Sans attend', 'A-101']]);
    expect(groups[1]!.preset).toEqual({ fields: { responsable: 'P00', attend: ['i2'] } });
    expect(groups).toHaveLength(81);
    expect(reads).toBe(3);
  });
  it('un choix multiple : l’élément est sous chacun de ses choix, dans l’ordre de la méthode', () => {
    const many = { ...def, objectTypes: def.objectTypes.map((t) => (t.key === 'action' ? { ...t, fields: [...t.fields, { key: 'canaux', label: 'Canaux', type: 'multienum', options: [{ key: 'web', label: 'Site' }, { key: 'tel', label: 'Téléphone' }] }] } : t)) } as MethodDefinition;
    expect(groupChoices(many, view, false)).toContainEqual({ key: 'field:canaux', label: 'Canaux' });
    const rows = [item(1, { fields: { canaux: ['tel', 'web'] } }), item(2, { fields: { canaux: ['tel'] } }), item(3, { fields: { canaux: ['tel', 'tel'] } }), item(4)];
    const groups = groupList({ def: many, view, items: rows, by: 'field:canaux', today: TODAY })!;
    expect(groups.map((g) => [g.label, refs(g.items)])).toEqual([['Site', 'A-1'], ['Téléphone', 'A-1 A-2 A-3'], ['Sans canaux', 'A-4']]);
    // Une tâche ajoutée dans « Site » porte ce choix, sous la forme d'une liste.
    expect(presetFields(many.objectTypes.find((t) => t.key === 'action')!, groups[0]!.preset!)).toEqual({ canaux: ['web'] });
  });
});

describe('« Toutes les tâches »', () => {
  const owner = (name: string) => ({ project: { id: name, name, code: name.slice(0, 2).toUpperCase() }, def, tasks: [] as TaskFacts[] });
  const [a, b] = [owner('Alpha'), owner('Bravo')];
  const line = (o: typeof a, i: Item) => ({ owner: o, task: { item: i, due: (i.fields.echeance as string) ?? null, start: null, person: i.id === 'i2' ? 'Alix' : null, column: 'todo', late: false, progress: 'todo' } }) as unknown as TaskLine<typeof a>;
  const lines = [line(b, item(1, { fields: { echeance: '2027-01-02' } })), line(a, item(2, { fields: { echeance: '2027-01-05' } })), line(a, item(3, { fields: { echeance: '2027-01-03' } }))];
  const order = (sorts: ColumnSort[]) => sortTaskLines(lines, sorts, new Map([['project', { key: 'project', label: 'Projet', kind: 'choice' }]]) as never).map((l) => l.task.item.ref).join(' ');
  it('trie par projet puis par échéance', () => {
    expect(order([up('project'), up('due')])).toBe('A-3 A-2 A-1');
    expect(order([up('project'), down('due')])).toBe('A-2 A-3 A-1');
  });
  it('groupe par projet, puis par responsable', () => {
    const groups = taskGroupLevels(lines, ['project', 'person'])!;
    expect(groups.filter((g) => g.depth === 0).map((g) => [g.label, g.lines.length, g.leaf])).toEqual([['AL · Alpha', 2, false], ['BR · Bravo', 1, false]]);
    expect(groups.filter((g) => g.leaf).flatMap((g) => g.lines)).toHaveLength(3);
    expect(groups.filter((g) => g.leaf).map((g) => g.label)).toEqual(['Alix', 'Sans responsable', 'Sans responsable']);
  });
});

describe('ce qui se garde', () => {
  const display: ListDisplay = { columns: ['ref', 'title'], groupBy: 'state', groupThen: ['due'], sort: up('ref'), sortThen: [down('title')], widths: { ref: 90, 'labels.list': 200 }, hideClosed: false };
  const doc = (d: unknown) => ({ format: 'project-os/ui-lists', version: 1, projectId: '6f1f2f36-6a3b-4a0f-9a53-0d9a9d2b6f11', lists: { liste: { current: d, saved: [] } } });
  it('tris, regroupements et largeurs sont acceptés ; un affichage d’avant aussi', () => {
    expect(ListsLayoutSchema.safeParse(doc(display)).success).toBe(true);
    expect(ListsLayoutSchema.safeParse(doc({ columns: null, groupBy: 'none', sort: up('ref'), hideClosed: false })).success).toBe(true);
  });
  it('trop de niveaux ou une largeur sans mesure sont refusés', () => {
    expect(ListsLayoutSchema.safeParse(doc({ ...display, sortThen: [up('a'), up('b'), up('c')] })).success).toBe(false);
    expect(ListsLayoutSchema.safeParse(doc({ ...display, widths: { ref: 5 } })).success).toBe(false);
    expect(ListsLayoutSchema.safeParse(doc({ ...display, widths: { ref: 99999 } })).success).toBe(false);
  });
});
