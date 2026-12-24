/** D-561 — affichage d'une liste : colonnes choisies, regroupements, vues enregistrées ; ce qui s'écrit depuis une case ou une sélection. */
import { describe, expect, it } from 'vitest';
import type { Item } from '../../src/core/contracts/entities';
import type { MethodDefinition, ObjectTypeDef } from '../../src/core/contracts/method';
import { availableColumns, chosenColumns, groupChoices, groupList, presetFields, weekEndOf } from '../../src/core/domain/list-display';
import { viewColumnKeys } from '../../src/core/domain/view-table';
import { simpleMethod } from '../../src/core/methods/builtin';
import { documentFitsScope, ListsLayoutSchema, uiScopeSchema } from '../../src/core/ui/layout';

const def = simpleMethod as MethodDefinition;
const view = def.views.find((v) => v.kind === 'list' && v.typeKeys.includes('action'))!;
const item = (n: number, over: Partial<Item> = {}): Item => ({ id: `i${n}`, projectId: 'p', typeKey: 'action', ref: `A-${n}`, title: `T${n}`, state: 'a_faire', phase: null, fields: {}, deletedAt: null, rev: 1, ...over }) as Item;
const TODAY = '2026-12-24'; // un jeudi
const group = (items: Item[], by: string, more = {}) => groupList({ def, view, items, by, today: TODAY, weekEnd: weekEndOf(TODAY), ...more })?.map((g) => [g.label, g.items.map((i) => i.ref).join(' ')]);

describe('colonnes choisies', () => {
  it('sans choix : celles de la méthode', () => {
    expect(chosenColumns(def, view, null)).toBeNull();
    expect(viewColumnKeys(def, view, undefined)).toEqual(viewColumnKeys(def, view));
  });
  it('ordre de la personne, doublons et colonnes disparues ignorés, le titre reste', () => {
    expect(chosenColumns(def, view, ['echeance', 'disparue', 'title', 'echeance'])).toEqual(['echeance', 'title']);
    expect(chosenColumns(def, view, ['ref', 'echeance'])).toEqual(['ref', 'title', 'echeance']);
    expect(chosenColumns(def, view, ['disparue'])).toBeNull();
  });
  it('toutes les informations du type sont proposées, sauf un long texte', () => {
    const all = availableColumns(def, view);
    const type = def.objectTypes.find((t) => t.key === 'action')!;
    for (const f of type.fields) expect(all.includes(f.key), f.key).toBe(f.type !== 'longtext');
  });
});

describe('regroupements', () => {
  it('aucun, inconnu : pas de groupe', () => {
    expect(group([item(1)], 'none')).toBeUndefined();
    expect(group([item(1)], 'field:disparu')).toBeUndefined();
    expect(groupChoices(def, view, false)[0]).toEqual({ key: 'none', label: 'Aucun' });
    expect(groupChoices(def, view, true).some((g) => g.key === 'label')).toBe(true);
  });
  it('par statut, dans l’ordre de la méthode', () => {
    expect(group([item(1, { state: 'terminee' }), item(2), item(3, { state: 'en_cours' }), item(4)], 'state')).toEqual([['À faire', 'A-2 A-4'], ['En cours', 'A-3'], ['Terminée', 'A-1']]);
  });
  it('par échéance, comme au Kanban : une tâche finie dont la date est passée n’est pas en retard (parcours-4)', () => {
    const fields = { echeance: '2026-12-23' };
    expect(group([item(1, { fields }), item(2, { fields, state: 'terminee' }), item(3, { fields: { echeance: '2027-01-04' } })], 'due')).toEqual([['En retard', 'A-1'], ['Date passée', 'A-2'], ['Plus tard', 'A-3']]);
  });
  it('par échéance : la semaine finit le dimanche', () => {
    expect(['2026-12-21', '2026-12-24', '2026-12-27'].map(weekEndOf)).toEqual(['2026-12-27', '2026-12-27', '2026-12-27']);
    const at = (n: number, echeance?: string) => item(n, { fields: echeance ? { echeance } : {} });
    expect(group([at(1), at(2, '2026-12-28'), at(3, '2026-12-27'), at(4, '2026-12-25'), at(5, TODAY), at(6, '2026-12-23')], 'due')).toEqual([
      ['En retard', 'A-6'], ['Aujourd’hui', 'A-5'], ['Demain', 'A-4'], ['Cette semaine', 'A-3'], ['Semaine prochaine', 'A-2'], ['Sans échéance', 'A-1'],
    ]);
  });
  it('par personne : une ligne ajoutée reçoit la personne du groupe', () => {
    const groups = groupList({ def, view, items: [item(1, { fields: { responsable: 'Zoé' } }), item(2, { fields: { responsable: 'Alix' } }), item(3)], by: 'field:responsable', today: TODAY, weekEnd: TODAY })!;
    expect(groups.map((g) => g.label)).toEqual(['Alix', 'Zoé', 'Sans responsable']);
    expect(groups.map((g) => g.preset)).toEqual([{ fields: { responsable: 'Alix' } }, { fields: { responsable: 'Zoé' } }, {}]);
  });
  it('par « Plusieurs personnes » (D-613) : un élément est sous chacune ; une ligne ajoutée la cite', () => {
    const many = { ...def, objectTypes: def.objectTypes.map((t) => (t.key === 'action' ? { ...t, fields: [...t.fields, { key: 'equipe', label: 'Participants', type: 'people' }] } : t)) } as MethodDefinition;
    expect(groupChoices(many, view, false)).toContainEqual({ key: 'field:equipe', label: 'Participants' });
    const groups = groupList({ def: many, view, items: [item(1, { fields: { equipe: ['Zoé', 'Alix'] } }), item(2, { fields: { equipe: ['Zoé'] } }), item(3)], by: 'field:equipe', today: TODAY, weekEnd: TODAY })!;
    expect(groups.map((g) => [g.label, g.items.map((i) => i.ref).join(' '), g.preset])).toEqual([['Alix', 'A-1', { fields: { equipe: ['Alix'] } }], ['Zoé', 'A-1 A-2', { fields: { equipe: ['Zoé'] } }], ['Sans participants', 'A-3', {}]]);
  });
  it('même clé, une personne dans un type et plusieurs dans l’autre : chacun est rangé et rempli selon son type', () => {
    const type = (key: string, field: object) => ({ ...def.objectTypes.find((t) => t.key === 'action')!, key, fields: [{ key: 'equipe', label: 'Équipe', ...field }] });
    const one = type('action', { type: 'person' });
    const several = type('autre', { type: 'people' });
    const choice = type('choix', { type: 'enum', options: [{ key: 'haute', label: 'Haute' }] });
    const items = [item(1, { fields: { equipe: 'Zoé' } }), item(2, { typeKey: 'autre', fields: { equipe: ['Alix', 'Zoé'] } })];
    for (const objectTypes of [[one, several], [several, one]]) {
      const mixed = { ...def, objectTypes } as MethodDefinition;
      const groups = groupList({ def: mixed, view: { ...view, typeKeys: objectTypes.map((t) => t.key) }, items, by: 'field:equipe', today: TODAY, weekEnd: TODAY })!;
      expect(groups.map((g) => [g.label, g.items.map((i) => i.ref).join(' ')])).toEqual([['Alix', 'A-2'], ['Zoé', 'A-1 A-2']]);
      for (const g of groups) expect([presetFields(one as ObjectTypeDef, g.preset!), presetFields(several as ObjectTypeDef, g.preset!)]).toEqual([{ equipe: g.label }, { equipe: [g.label] }]);
    }
    // Un choix se lit par son libellé ; un texte qui porte la même clé ne fait jamais un groupe.
    const note = type('note', { type: 'longtext' });
    const every = { ...def, objectTypes: [several, choice, note] } as MethodDefinition;
    const mixedItems = [items[1]!, item(3, { typeKey: 'choix', fields: { equipe: 'haute' } }), item(4, { typeKey: 'note', fields: { equipe: 'Un texte' } })];
    expect(groupList({ def: every, view: { ...view, typeKeys: ['autre', 'choix', 'note'] }, items: mixedItems, by: 'field:equipe', today: TODAY, weekEnd: TODAY })!.map((g) => [g.label, g.items.map((i) => i.ref).join(' ')])).toEqual([['Alix', 'A-2'], ['Haute', 'A-3'], ['Zoé', 'A-2'], ['Sans équipe', 'A-4']]);
    const all = [one, several, choice] as ObjectTypeDef[];
    const given = (t: object, value: string) => presetFields(t as ObjectTypeDef, { fields: { equipe: value } }, all, { equipe: ['Marie'] });
    expect([given(several, 'Alix'), given(several, 'haute'), given(one, 'haute'), given(choice, 'Alix'), given(choice, 'haute')]).toEqual([{ equipe: ['Marie', 'Alix'] }, {}, {}, {}, { equipe: 'haute' }]);
  });
  it('par étiquette : un élément est dans chacun de ses groupes', () => {
    const labels = [{ id: 'l1', name: 'Urgent', color: 'rouge' }, { id: 'l2', name: 'Achat', color: 'bleu' }];
    expect(group([item(1), item(2)], 'label', { labels, labelsOf: (id: string) => (id === 'i1' ? labels : []) })).toEqual([['Urgent', 'A-1'], ['Achat', 'A-1'], ['Sans étiquette', 'A-2']]);
  });
});

describe('préférence « lists:<projet> »', () => {
  const id = '0b8f8f5e-5d2c-4a57-9f0c-6f5a2f1f0a11';
  const doc = (projectId: string) => ({ format: 'project-os/ui-lists' as const, version: 1 as const, projectId, lists: { actions: { current: null, saved: [{ name: 'Mes retards', display: { columns: ['title'], groupBy: 'due', sort: { key: 'ref', dir: 1 as const }, hideClosed: true } }] } } });
  it('le document va avec son projet, et seulement avec lui', () => {
    expect(uiScopeSchema.safeParse(`lists:${id}`).success).toBe(true);
    expect(uiScopeSchema.safeParse('lists:autre').success).toBe(false);
    expect(documentFitsScope(`lists:${id}`, ListsLayoutSchema.parse(doc(id)))).toBe(true);
    expect(documentFitsScope(`lists:${id}`, ListsLayoutSchema.parse(doc(id.replace('0b', '1b'))))).toBe(false);
  });
});
