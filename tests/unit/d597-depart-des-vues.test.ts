/** D-597 : départ d'une vue réglé par la méthode (condition, tri, regroupement, éléments terminés cachés). */
import { describe, expect, it } from 'vitest';
import type { Item } from '../../src/core/contracts/entities';
import { METHOD_FORMAT, ViewSchema, type Condition, type MethodDefinition, type ViewDef } from '../../src/core/contracts/method';
import { DEFAULT_DISPLAY } from '../../src/core/domain/board-display';
import { viewCardEntries } from '../../src/core/domain/cockpit';
import { diffMethods } from '../../src/core/domain/method-diff';
import { validateMethodDefinition } from '../../src/core/domain/method-validation';
import { startDisplay, startFields, startGroup, startGroups, startOptions, viewShows, withoutLostStart } from '../../src/core/domain/view-start';
import { DEFAULT_VIEW_TABLE_OPTIONS } from '../../src/core/domain/view-table';
import { removeTypeField } from '../../src/core/studio/editing';
import { viewStartWords } from '../../src/core/studio/method-words';
import { simulateMethod } from '../../src/core/studio/simulation';

const JOUR = '2027-01-15';
const def = {
  format: METHOD_FORMAT,
  formatVersion: 1,
  description: '',
  key: 'm',
  name: 'Méthode',
  version: '1.0.0',
  phases: [{ key: 'p1', label: 'Cadrage' }],
  workflows: [{ key: 'w', label: 'Suivi', initial: 'ouvert', states: [{ key: 'ouvert', label: 'Ouvert', category: 'todo' }, { key: 'clos', label: 'Clos', category: 'done' }] }],
  objectTypes: [
    {
      key: 'risque', label: 'Risque', pluralLabel: 'Risques', refPrefix: 'R', traits: ['risk'], workflow: 'w', roles: { assignee: 'qui', due: 'fin' },
      fields: [
        { key: 'niveau', label: 'Niveau', type: 'enum', options: [{ key: 'fort', label: 'Fort' }, { key: 'faible', label: 'Faible' }] },
        { key: 'themes', label: 'Thèmes', type: 'multienum', options: [{ key: 'a', label: 'A' }, { key: 'b', label: 'B' }] },
        { key: 'qui', label: 'Pilote', type: 'person' },
        { key: 'fin', label: 'Échéance', type: 'date' },
        { key: 'note', label: 'Note', type: 'number' },
      ],
    },
  ],
  projectFields: [],
  views: [],
  modules: {},
} as unknown as MethodDefinition;
const FORT: Condition = { op: 'eq', field: 'niveau', value: 'fort' };
const list = (over: Partial<ViewDef> = {}): ViewDef => ({ key: 'v', label: 'Risques', kind: 'list', typeKeys: ['risque'], ...over });
const board = (over: Partial<ViewDef> = {}): ViewDef => list({ kind: 'kanban', ...over });
const item = (id: string, fields: Record<string, unknown> = {}, over: Partial<Item> = {}): Item => ({ id, ref: `R-${id}`, title: `Risque ${id}`, typeKey: 'risque', state: 'ouvert', phase: null, fields, deletedAt: null, ...over }) as Item;
const withView = (v: ViewDef): MethodDefinition => ({ ...def, views: [v] });
const issues = (v: ViewDef) => validateMethodDefinition(withView(v)).issues.map((i) => ({ path: i.path ?? '' }));

describe('départ d’une vue', () => {
  it('une vue sans départ se lit comme avant', () => {
    expect(ViewSchema.parse(list())).toEqual(list());
    expect(viewShows(def, list(), item('1'), JOUR)).toBe(true);
    expect(startOptions(def, list())).toEqual(DEFAULT_VIEW_TABLE_OPTIONS);
    expect(startGroup(def, list())).toBe('none');
    expect(startDisplay(def, board())).toBe(DEFAULT_DISPLAY);
    expect(viewStartWords(def, list())).toEqual([]);
  });

  it('la condition lit les champs, le titre et le statut', () => {
    const v = list({ showWhen: { op: 'all', conditions: [FORT, { op: 'neq', field: 'state', value: 'clos' }] } });
    expect(viewShows(def, v, item('1', { niveau: 'fort' }), JOUR)).toBe(true);
    expect(viewShows(def, v, item('2', { niveau: 'faible' }), JOUR)).toBe(false);
    expect(viewShows(def, v, item('3', { niveau: 'fort' }, { state: 'clos' }), JOUR)).toBe(false);
    expect(viewShows(def, v, item('4'), JOUR)).toBe(false);
  });

  it('tri, regroupement et terminés cachés ; un réglage inconnu est ignoré', () => {
    const v = list({ sort: { key: 'fin', dir: 'desc' }, groupBy: 'field:niveau', hideClosed: true });
    expect(startOptions(def, v)).toEqual({ query: '', hideClosed: true, sort: { key: 'fin', dir: -1 } });
    expect(startGroup(def, v)).toBe('field:niveau');
    expect(startOptions(def, list({ sort: { key: 'parti', dir: 'asc' } })).sort).toEqual({ key: 'ref', dir: 1 });
    expect(startGroup(def, list({ groupBy: 'field:parti' }))).toBe('none');
    expect(startDisplay(def, board({ groupBy: 'person' }))).toEqual({ ...DEFAULT_DISPLAY, lanes: 'person' });
    expect(startDisplay(def, board({ groupBy: 'state' }))).toBe(DEFAULT_DISPLAY);
    // Les étiquettes appartiennent au projet : une méthode ne les propose pas.
    expect(startGroups(def, list()).map((g) => g.key)).toEqual(['state', 'due', 'field:niveau', 'field:themes', 'field:qui', 'phase']);
    expect(startGroups(def, list({ kind: 'calendar' }))).toEqual([]);
  });

  it('un élément créé depuis la vue reçoit ce qu’elle exige, jamais plus', () => {
    const make = (showWhen: Condition) => startFields(def, list({ showWhen }), 'risque', JOUR);
    expect(make({ op: 'all', conditions: [FORT, { op: 'eq', field: 'themes', value: 'a' }, { op: 'eq', field: 'themes', value: 'b' }] })).toEqual({ niveau: 'fort', themes: ['a', 'b'] });
    expect(make({ op: 'in', field: 'niveau', values: ['faible'] })).toEqual({ niveau: 'faible' });
    expect(make({ op: 'any', conditions: [FORT, { op: 'filled', field: 'qui' }] })).toEqual({});
    expect(make({ op: 'not', condition: FORT })).toEqual({});
    expect(make({ op: 'eq', field: 'state', value: 'clos' })).toEqual({});
    expect(make({ op: 'eq', field: 'niveau', value: null })).toEqual({});
    expect(startFields(def, list({ showWhen: FORT }), 'autre', JOUR)).toEqual({});
    // Un choix qui n'existe pas, ou d'un autre genre, serait refusé : il n'est pas posé.
    expect(make({ op: 'eq', field: 'niveau', value: 'parti' })).toEqual({});
    expect(make({ op: 'eq', field: 'note', value: 'trois' })).toEqual({});
    expect(make({ op: 'eq', field: 'note', value: 3 })).toEqual({ note: 3 });
    expect(make({ op: 'eq', field: 'fin', value: 'demain' })).toEqual({});
    const lien: MethodDefinition = { ...def, objectTypes: [{ ...def.objectTypes[0]!, fields: [{ key: 'lien', label: 'Lien', type: 'reference', refType: 'risque' }] }] };
    expect(startFields(lien, list({ showWhen: { op: 'eq', field: 'lien', value: 'abc' } }), 'risque', JOUR)).toEqual({});
  });

  it('un choix qui dépend d’un autre champ n’est posé qu’avec lui', () => {
    const type = def.objectTypes[0]!;
    const cause = { key: 'cause', label: 'Cause', type: 'enum' as const, optionsFrom: 'niveau', options: [{ key: 'delai', label: 'Délai', parents: ['fort'] }] };
    const linked: MethodDefinition = { ...def, objectTypes: [{ ...type, fields: [...type.fields, cause] }] };
    const make = (showWhen: Condition) => startFields(linked, list({ showWhen }), 'risque', JOUR);
    const DELAI: Condition = { op: 'eq', field: 'cause', value: 'delai' };
    expect(make(DELAI)).toEqual({});
    expect(make({ op: 'all', conditions: [DELAI, FORT] })).toEqual({ cause: 'delai', niveau: 'fort' });
    expect(make({ op: 'all', conditions: [DELAI, { op: 'eq', field: 'niveau', value: 'faible' }] })).toEqual({ niveau: 'faible' });
  });

  it('contrôle de la méthode', () => {
    expect(issues(list({ showWhen: FORT, sort: { key: 'title', dir: 'asc' }, groupBy: 'state', hideClosed: true }))).toEqual([]);
    expect(issues(board({ showWhen: FORT, groupBy: 'field:niveau' }))).toEqual([]);
    expect(issues(list({ showWhen: { op: 'filled', field: 'parti' } })).map((i) => i.path)).toEqual(['views[0].showWhen']);
    expect(issues(list({ showWhen: { op: 'linked', typeKey: 'risque', via: { link: 'x' }, require: 'none' } })).map((i) => i.path)).toEqual(['views[0].showWhen']);
    expect(issues(list({ sort: { key: 'parti', dir: 'asc' }, groupBy: 'label' })).map((i) => i.path)).toEqual(['views[0].sort', 'views[0].groupBy']);
    expect(issues(list({ kind: 'calendar', sort: { key: 'title', dir: 'asc' }, groupBy: 'state', hideClosed: true })).map((i) => i.path)).toEqual(['views[0].sort', 'views[0].groupBy', 'views[0].hideClosed']);
  });

  it('une condition impossible est signalée', () => {
    const never: Condition = { op: 'all', conditions: [FORT, { op: 'eq', field: 'niveau', value: 'faible' }] };
    const of = (c: Condition) => simulateMethod(withView(list({ showWhen: c }))).findings.filter((f) => f.path === 'views[0].showWhen');
    expect(of(never).map((f) => f.rule)).toEqual(['unusable_view']);
    expect(of(FORT)).toEqual([]);
  });

  it('retirer un champ retire le tri et le regroupement qui le citaient, pas la condition', () => {
    const v = list({ showWhen: FORT, sort: { key: 'niveau', dir: 'asc' }, groupBy: 'field:niveau', hideClosed: true });
    expect(removeTypeField(withView(v), 'risque', 'niveau').views[0]).toEqual(list({ showWhen: FORT, hideClosed: true }));
    expect(removeTypeField(withView(v), 'risque', 'note').views[0]).toEqual(v);
    // Avec des colonnes choisies : le champ retiré n'est plus une colonne connue, le tri part aussi.
    const columned = removeTypeField(withView({ ...v, columns: ['ref', 'title', 'niveau'] }), 'risque', 'niveau');
    expect(columned.views[0]).toEqual(list({ showWhen: FORT, hideClosed: true, columns: ['ref', 'title'] }));
    expect(issues({ ...v, showWhen: undefined, columns: ['ref', 'title'] } as ViewDef)).toEqual([]);
    expect(withoutLostStart(def, { ...v, kind: 'calendar' })).toEqual(list({ kind: 'calendar', showWhen: FORT }));
  });

  it('différences entre versions et mots', () => {
    const v = list({ showWhen: FORT, sort: { key: 'fin', dir: 'desc' }, groupBy: 'state', hideClosed: true });
    expect(JSON.stringify(diffMethods(withView(list()), withView(v)))).toMatch(/condition de la vue modifiée.*tri ou regroupement de départ modifié/);
    expect(viewStartWords(def, v)).toEqual(['montre seulement : Niveau est égal à « Fort »', 'triée par Échéance, ordre décroissant', 'regroupée par Statut', 'éléments terminés masqués']);
  });

  it('l’encart du tableau de bord suit la condition', () => {
    const items = [item('1', { niveau: 'fort' }), item('2', { niveau: 'faible' })];
    expect(viewCardEntries(def, ['risque'], items, { limit: 6 }).total).toBe(2);
    expect(viewCardEntries(def, ['risque'], items, { limit: 6, scope: { showWhen: FORT, today: JOUR } }).entries.map((e) => e.ref)).toEqual(['R-1']);
  });
});
