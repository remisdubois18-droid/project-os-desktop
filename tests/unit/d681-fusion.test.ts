/** D-681 : règles pures de la fusion de deux éléments. */
import { describe, expect, it } from 'vitest';
import type { ChecklistList } from '../../src/core/contracts/api/checklists';
import type { FieldValues, Item, Link } from '../../src/core/contracts/entities';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { characterCount, COMMENT_TEXT_MAX } from '../../src/core/domain/card-notes';
import { copiedComment, copiedThreads, defaultKeep, dropRefusal, mergeableType, mergeDifferences, mergeLists, pairRefusal, planMerge, replannedBy, type MergeSide } from '../../src/core/merge/item-merge';
import { simpleMethod } from '../../src/core/methods/builtin';

const def = simpleMethod as MethodDefinition;
const item = (id: string, fields: FieldValues = {}, p: Partial<Item> = {}): Item =>
  ({ id, projectId: 'p', typeKey: 'action', ref: id.toUpperCase(), title: 'T', state: null, fields, phase: null, createdAt: `2027-01-0${id.charCodeAt(0) - 96}T00:00:00Z`, rev: 1, deletedAt: null, ...p }) as Item;
const side = (i: Item, p: Partial<MergeSide> = {}): MergeSide => ({ item: i, labelIds: [], lists: [], comments: [], files: [], parts: [], hasTime: false, runsheetIds: [], bookings: [], ...p });
const link = (fromId: string, toId: string, p: Partial<Link> = {}): Link => ({ id: `${fromId}${toId}`, projectId: 'p', fromId, toId, kind: 'depends_on', createdAt: '', createdBy: '', ...p });
const plan = (a: MergeSide, b: MergeSide, p: { items?: Item[]; links?: Link[]; picks?: Record<string, 'keep' | 'drop' | 'both'>; method?: MethodDefinition } = {}) => {
  const r = planMerge({ def: p.method ?? def, items: [a.item, b.item, ...(p.items ?? [])], links: p.links ?? [], keep: a, drop: b, picks: p.picks ?? {}, canPilot: true, dayOf: (at) => at.slice(0, 10) });
  if (!r.ok) throw new Error(r.message);
  return r.plan;
};
const long = def.objectTypes.find((t) => t.key === 'action')!.fields.find((f) => f.type === 'longtext')!.key;

describe('ce qui se fusionne', () => {
  it('actions et risques, pas les réunions ni les documents', () => {
    expect(mergeableType(def, 'action')).toBe(true);
    expect(mergeableType(def, 'risque')).toBe(true);
    for (const t of def.objectTypes.filter((x) => x.traits.includes('meeting') || x.traits.includes('document'))) expect(mergeableType(def, t.key)).toBe(false);
  });
  it('le temps passé, un document attendu ou le rangement décident de celui qui reste', () => {
    const [a, b] = [item('a'), item('b')];
    expect(defaultKeep([a, b], side(a), side(b))).toBe('a');
    expect(defaultKeep([a, b], side(a), side(b, { hasTime: true }))).toBe('b');
    expect(pairRefusal(def, side(a, { hasTime: true }), side(b, { hasTime: true }))).toContain('temps passé');
    const inside = item('b', {}, { parentId: 'c' });
    const all = [a, inside, item('c', {}, { parentId: 'a' })];
    expect(dropRefusal(all, side(inside), side(a))).toContain('rangé sous A');
    expect(dropRefusal(all, side(a), side(inside))).toBeNull();
  });
});

describe('informations', () => {
  it('un champ vide se remplit ; deux valeurs différentes se choisissent', () => {
    const a = side(item('a', { echeance: '2027-02-01', [long]: 'Un' }));
    const b = side(item('b', { echeance: '2027-02-09', [long]: 'Deux', responsable: 'Jeanne Martin' }));
    expect(mergeDifferences(def, a, b).map((d) => [d.key, d.keep, d.both])).toEqual(expect.arrayContaining([['echeance', '01/02/2027', false], [long, 'Un', true]]));
    expect(plan(a, b).fields).toEqual({ responsable: 'Jeanne Martin' });
    expect(plan(a, b, { picks: { echeance: 'drop', [long]: 'both' } }).fields).toEqual({ responsable: 'Jeanne Martin', echeance: '2027-02-09', [long]: 'Un\n\nDeux' });
  });
  it('un élément ne finit jamais par se désigner lui-même ; ceux qui désignaient l’autre désignent celui qui reste', () => {
    // La méthode simple n'a aucun champ « élément lié » sur ses actions : une méthode du Studio peut en avoir un.
    const key = 'lie';
    const linked = { ...def, objectTypes: def.objectTypes.map((t) => (t.key === 'action' ? { ...t, fields: [...t.fields, { key, label: 'Lié à', type: 'reference' as const }] } : t)) } as MethodDefinition;
    const [a, b, c] = [item('a', { [key]: 'b' }), item('b', { [key]: 'a' }), item('c', { [key]: 'b' })];
    const p = plan(side(a), side(b), { items: [c], method: linked });
    expect(p.fields).toEqual({ [key]: null });
    expect(p.refs).toEqual([{ itemId: 'c', key }]);
  });
});

describe('listes dépendantes', () => {
  const f = (key: string, optionsFrom?: string, options: [string, string[]?][] = []) => ({ key, label: key.toUpperCase(), type: 'enum' as const, ...(optionsFrom ? { optionsFrom } : {}), options: options.map(([k, parents]) => ({ key: k, label: k, ...(parents ? { parents } : {}) })) });
  const extra = [f('domaine', undefined, [['mat'], ['log']]), f('cause', 'domaine', [['panne', ['mat']], ['bogue', ['log']]]), f('detail', 'cause', [['d1', ['bogue']]])];
  const method = { ...def, objectTypes: def.objectTypes.map((t) => (t.key === 'action' ? { ...t, fields: [...t.fields, ...extra] } : t)) } as MethodDefinition;
  it('le choix gardé qui ne va plus est vidé dans le plan, et nommé', () => {
    const p = plan(side(item('a', { domaine: 'mat', cause: 'panne' })), side(item('b', { domaine: 'log' })), { method, picks: { domaine: 'drop' } });
    expect(p.fields).toEqual({ domaine: 'log', cause: null });
    expect(p.left.fields).toEqual(['CAUSE']);
  });
  it('un choix écarté écarte ceux qui en dépendent', () => {
    const p = plan(side(item('a', { domaine: 'mat' })), side(item('b', { domaine: 'log', cause: 'bogue', detail: 'd1' })), { method });
    expect(p.fields).toEqual({});
    expect(p.left.fields).toEqual(['CAUSE', 'DETAIL']);
  });
});

describe('ce que les deux ont déjà', () => {
  it('se dit au lieu de se perdre : date limite, affectations, délai d’une dépendance', () => {
    const constraint = { constraintType: 'snet' as const, constraintDate: '2027-01-10' };
    const one = [{ personId: 'p1', name: 'P1', percent: 50 }];
    const two = [{ personId: 'p2', name: 'P2', percent: 50 }];
    const p = plan(side(item('a', {}, constraint), { parts: one }), side(item('b', {}, { deadline: '2027-03-01' }), { parts: two }), { links: [link('a', 'x'), link('b', 'x', { lagDays: 5 })] });
    expect(p.scheduling).toEqual({ constraint: { type: 'snet', date: '2027-01-10' }, deadline: '2027-03-01' });
    expect(p.parts).toEqual([]);
    expect(p.left.other).toEqual(['délai ou type d’une dépendance déjà présente', 'personnes affectées']);
    const q = plan(side(item('a', {}, { deadline: '2027-02-01' })), side(item('b', {}, { deadline: '2027-03-01' })));
    expect([q.scheduling, q.left.other]).toEqual([null, ['date limite du 01/03/2027']]);
  });
});

describe('liens', () => {
  it('ni vers lui-même, ni en double, ni en boucle, ni depuis un autre projet', () => {
    const p = plan(side(item('a')), side(item('b')), {
      links: [link('a', 'b'), link('a', 'x'), link('b', 'x'), link('b', 'y', { lagDays: 3 }), link('z', 'a'), link('b', 'z'), link('o', 'b', { projectId: 'autre' })],
    });
    expect(p.links).toEqual([{ projectId: 'p', fromId: 'a', toId: 'y', kind: 'depends_on', lagDays: 3 }]);
    expect(p.left.links).toBe(2);
    expect(replannedBy(def, item('a'), p)).toEqual(['a', 'y']);
    expect(replannedBy(def, item('a'), plan(side(item('a')), side(item('b', { responsable: 'Jeanne Martin' }))))).toEqual([]);
    expect(replannedBy(def, item('a'), plan(side(item('a')), side(item('b', { echeance: '2027-02-01' }))))).toEqual(['a']);
  });
});

describe('listes et commentaires', () => {
  const list = (id: string, title: string, ...entries: [string, boolean][]): ChecklistList =>
    ({ id, title, entries: entries.map(([text, done], n) => ({ id: `${id}${n}`, position: n, text, done, assignee: null, dueOn: null, convertedItemId: null })) }) as unknown as ChecklistList;
  it('une liste du même nom se complète, une autre s’ajoute, une copie exacte ne change rien', () => {
    expect(mergeLists([list('k', 'Liste', ['Un', false])], [list('d', 'liste', ['un', true], ['Deux', false]), list('e', 'Autre', ['Trois', true])])).toEqual([
      { title: 'liste', into: 'k', add: [{ text: 'Deux', done: false, assignee: null, dueOn: null, convertedItemId: null }], tick: ['k0'], fill: [] },
      { title: 'Autre', into: null, add: [{ text: 'Trois', done: true, assignee: null, dueOn: null, convertedItemId: null }], tick: [], fill: [] },
    ]);
    expect(mergeLists([list('k', 'Liste', ['Un', true])], [list('d', 'Liste', ['Un', false])])).toEqual([]);
  });
  it('une case déjà là reçoit le responsable qui lui manquait ; une échéance différente est nommée', () => {
    const [k, d] = [list('k', 'Liste', ['Un', false]), list('d', 'Liste', ['Un', false])];
    Object.assign(k.entries[0]!, { dueOn: '2027-01-01' });
    Object.assign(d.entries[0]!, { assignee: 'Jeanne Martin', dueOn: '2027-02-01' });
    const left: string[] = [];
    expect(mergeLists([k], [d], left)[0]!.fill).toEqual([{ id: 'k0', assignee: 'Jeanne Martin', dueOn: '2027-01-01', was: { assignee: null, dueOn: '2027-01-01' } }]);
    expect(left).toEqual(['case « Un » : échéance 01/02/2027']);
  });
  it('un commentaire au plafond se coupe sans rien perdre', () => {
    const text = 'x'.repeat(COMMENT_TEXT_MAX);
    const made = copiedComment({ authorName: 'Camille Martin', createdAt: '2027-01-05T10:00:00Z', text }, 'A-2', (at) => at.slice(0, 10));
    expect(made).toHaveLength(2);
    expect(made.every((t) => characterCount(t) <= COMMENT_TEXT_MAX && t.startsWith('Camille Martin, le 05/01/2027, sur A-2 :\n'))).toBe(true);
    expect(made.map((t) => t.split('\n')[1]).join('')).toBe(text);
  });
  it('les réponses suivent leur commentaire, un fil réglé le reste, un commentaire supprimé laisse ses réponses (D-1390)', () => {
    const c = (id: string, text: string, more: object = {}) => ({ id, itemId: 'd', authorName: 'Camille', mine: true, text, createdAt: '2027-01-05T10:00:00Z', editedAt: null, deletedAt: null, deletedBy: null, ...more });
    const parti = { text: '', deletedAt: '2027-01-06T10:00:00Z', deletedBy: 'Camille' };
    const threads = copiedThreads([c('a', 'Un', { settled: { at: '2027-01-07T10:00:00Z', by: 'Camille' } }), c('b', 'Deux', parti), c('c', 'Réponse à deux', { replyTo: 'b' }), c('d', 'Réponse à un', { replyTo: 'a' }), c('e', '', parti)], 'A-2', (at) => at.slice(0, 10));
    expect(threads.map((t) => [t.settled, t.texts.map((x) => x.split('\n')[1])])).toEqual([[true, ['Un', 'Réponse à un']], [false, ['Réponse à deux']]]);
  });
});
