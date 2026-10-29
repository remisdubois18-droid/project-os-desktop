/**
 * D3-CARTE-TERMINEE, étape 1 : règle unique « carte terminée ou ouverte » (`src/core/domain/item-done.ts`) et ses
 * consommateurs (cockpit, rappels, portefeuille, vues, charge, dépendances). Aucune écriture en base ici.
 */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { Item, Project } from '../../src/core/contracts/entities';
import type { MethodDefinition, ObjectTypeDef } from '../../src/core/contracts/method';
import { computeCockpit, viewCardEntries } from '../../src/core/domain/cockpit';
import { hasDoneBox, isCanonicalInstant, isItemDone, isItemOpen, itemCategory } from '../../src/core/domain/item-done';
import { viewRows } from '../../src/core/domain/view-table';
import { computeReminders } from '../../src/core/reminders/compute';
import { computeProjectRow, type ProjectInput } from '../../src/core/portfolio';
import { dependencyEnd } from '../../src/core/portfolio/dependencies';
import { simpleMethod } from '../../src/core/methods/builtin';
import { boardMethod_1_0_0 } from '../../src/core/methods/builtin/board-1.0.0';
import { addTrialCard, newTrialProject, trialSummary } from '../../src/core/studio/trial';

const TODAY = '2026-10-10';
const DONE_AT = '2026-10-09T10:00:00.000Z';

const carte: ObjectTypeDef = {
  key: 'carte',
  label: 'Carte',
  pluralLabel: 'Cartes',
  refPrefix: 'C',
  traits: ['action'],
  fields: [{ key: 'echeance', label: 'Échéance', type: 'date' }],
  roles: { due: 'echeance' },
};
const withTrait = (trait: ObjectTypeDef['traits'][number], key: string): ObjectTypeDef => ({ ...carte, key, traits: [trait] });

/** Méthode d'essai : type `action` à étapes (celui de la méthode simple) et type `carte` sans étapes, à échéance. */
const method: MethodDefinition = {
  ...simpleMethod,
  objectTypes: [...simpleMethod.objectTypes, carte, withTrait('risk', 'cr'), withTrait('cost', 'cc'), withTrait('meeting', 'cm'), withTrait('milestone', 'cj'), withTrait('decision', 'cd'), withTrait('document', 'cdoc')],
};

let n = 0;
function item(typeKey: string, state: string | null, fields: Item['fields'] = {}, extra: Partial<Item> = {}): Item {
  n++;
  return {
    id: `id-${n}`,
    projectId: 'p',
    typeKey,
    ref: `X-${n}`,
    title: `${typeKey} ${n}`,
    state,
    fields,
    origin: { kind: 'manual' },
    createdAt: '',
    createdBy: '',
    updatedAt: '',
    updatedBy: '',
    rev: 1,
    deletedAt: null,
    phase: null,
    ...extra,
  };
}

describe('item-done : table de vérité', () => {
  it('type à étapes : la catégorie de l’état, la marque est ignorée', () => {
    for (const [state, category] of [['a_faire', 'todo'], ['en_cours', 'active'], ['terminee', 'done'], ['annulee', 'cancelled']] as const) {
      expect(itemCategory(method, item('action', state))).toBe(category);
      expect(itemCategory(method, item('action', state, {}, { doneAt: DONE_AT }))).toBe(category);
    }
    expect(isItemDone(method, item('action', 'en_cours', {}, { doneAt: DONE_AT }))).toBe(false);
  });

  it('type sans étapes : terminé seulement avec un instant canonique', () => {
    expect(itemCategory(method, item('carte', null))).toBeNull();
    expect(itemCategory(method, item('carte', null, {}, { doneAt: DONE_AT }))).toBe('done');
    for (const bad of ['', 'Jan 1 2000', '12', '2026-10-09', '2026-10-09T10:00:00Z', '2026-10-09 10:00:00.000', 'x'.repeat(40)]) {
      expect(itemCategory(method, item('carte', null, {}, { doneAt: bad }))).toBeNull();
    }
    expect(itemCategory(method, { typeKey: 'carte', state: null, doneAt: null })).toBeNull();
  });

  it('la marque est retrouvée quand le type n’a plus d’étapes et ignorée quand il en a', () => {
    const a = item('carte', null, {}, { doneAt: DONE_AT });
    expect(isItemDone(method, a)).toBe(true);
    expect(isItemDone(method, { ...a, typeKey: 'action', state: 'a_faire' })).toBe(false);
    expect(isItemDone(method, { ...a, typeKey: 'carte', state: null })).toBe(true);
  });

  it('type inconnu, risque, coût, réunion, jalon, décision, document : ouvert, marque ignorée, pas de case', () => {
    for (const key of ['inconnu', 'cr', 'cc', 'cm', 'cj', 'cd', 'cdoc']) {
      expect(hasDoneBox(method, key)).toBe(false);
      expect(itemCategory(method, item(key, null, {}, { doneAt: DONE_AT }))).toBeNull();
    }
    expect(hasDoneBox(method, 'carte')).toBe(true);
    expect(hasDoneBox(method, 'action')).toBe(false);
  });

  it('isItemOpen : ouvert = sans catégorie, à faire ou en cours', () => {
    expect(isItemOpen(method, item('carte', null))).toBe(true);
    expect(isItemOpen(method, item('carte', null, {}, { doneAt: DONE_AT }))).toBe(false);
    expect(isItemOpen(method, item('action', 'a_faire'))).toBe(true);
    expect(isItemOpen(method, item('action', 'en_cours'))).toBe(true);
    expect(isItemOpen(method, item('action', 'terminee'))).toBe(false);
    expect(isItemOpen(method, item('action', 'annulee'))).toBe(false);
  });

  it('forme canonique d’un instant', () => {
    expect(isCanonicalInstant(DONE_AT)).toBe(true);
    expect(isCanonicalInstant('2026-10-09T10:00:00Z')).toBe(false);
    expect(isCanonicalInstant(undefined)).toBe(false);
    expect(isCanonicalInstant(null)).toBe(false);
    expect(isCanonicalInstant(12)).toBe(false);
  });
});

describe('item-done : consommateurs', () => {
  const late = { echeance: '2026-10-01' };

  it('cockpit : retard, avancement des types sans étapes, prochaine action, vue de tableau de bord', () => {
    const open = item('carte', null, late);
    const closed = item('carte', null, late, { doneAt: DONE_AT });
    const c = computeCockpit(method, [open, closed], TODAY);
    expect(c.overdue.map((e) => e.ref)).toEqual([open.ref]);
    expect(c.nextAction?.ref).toBe(open.ref);
    expect(computeCockpit(method, [closed], TODAY).overdue).toEqual([]);
    expect(computeCockpit(method, [closed], TODAY).nextAction).toBeNull();
    // Avancement des types sans étapes (étape 1c) : une ligne, terminées sur total.
    expect(c.progress.find((p) => p.typeKey === 'carte')).toMatchObject({ total: 2, done: 1, open: 1, ratio: 0.5 });
    // Ni risque, ni coût, ni réunion, ni jalon, ni décision, ni document ne gagnent de ligne d'avancement.
    const others = computeCockpit(method, ['cr', 'cc', 'cm', 'cj', 'cd', 'cdoc'].map((k) => item(k, null)), TODAY).progress.map((p) => p.typeKey);
    expect(others).toEqual([]);
    // Encart « liste » : ouverts par défaut.
    expect(viewCardEntries(method, ['carte'], [open, closed], { limit: 10 }).entries.map((e) => e.ref)).toEqual([open.ref]);
    expect(viewCardEntries(method, ['carte'], [open, closed], { categories: ['done'], limit: 10 }).entries.map((e) => e.ref)).toEqual([closed.ref]);
  });

  it('rappels : une carte cochée n’est ni en retard ni proche, mêmes nombres que le cockpit', () => {
    const soon = { echeance: '2026-10-12' };
    const items = [item('carte', null, late), item('carte', null, late, { doneAt: DONE_AT }), item('carte', null, soon), item('carte', null, soon, { doneAt: DONE_AT })];
    const r = computeReminders([{ id: 'p', name: 'P', definition: method, items }], TODAY);
    const refs = (JSON.stringify(r).match(/"ref":"X-\d+"/g) ?? []).map((s) => s.slice(7, -1));
    expect(refs).toContain(items[0]!.ref);
    expect(refs).toContain(items[2]!.ref);
    expect(refs).not.toContain(items[1]!.ref);
    expect(refs).not.toContain(items[3]!.ref);
  });

  const project: Project = {
    id: 'p',
    code: null,
    name: 'P',
    description: '',
    methodKey: method.key,
    methodVersion: method.version,
    status: 'active',
    fields: {},
    currentPhase: null,
    createdAt: '2026-01-01T00:00:00Z',
    createdBy: 't',
    updatedAt: '2026-01-01T00:00:00Z',
    updatedBy: 't',
    rev: 1,
  };
  const input = (items: Item[]): ProjectInput => ({ project, methodName: method.name, def: method, items, phases: null, lastEvent: null, dependencyConflicts: 0 });

  it('portefeuille : parité des retards et de l’avancement avec le cockpit', () => {
    const items = [item('carte', null, late), item('carte', null, late, { doneAt: DONE_AT }), item('action', 'terminee'), item('action', 'a_faire', late)];
    const row = computeProjectRow(input(items), TODAY);
    const cockpit = computeCockpit(method, items, TODAY);
    expect(row.overdue.applicable && row.overdue.value.map((o) => o.ref).sort()).toEqual(cockpit.overdue.map((o) => o.ref).sort());
    const total = cockpit.progress.reduce((s, p) => s + p.total, 0);
    const done = cockpit.progress.reduce((s, p) => s + p.done, 0);
    expect(total).toBe(4);
    expect(row.progress).toMatchObject({ applicable: true, value: { counted: total, done } });
    // Méthode sans aucune étape : l'avancement et les retards ne sont plus « sans objet » dès qu'un type porte la case.
    const free: MethodDefinition = { ...method, objectTypes: [carte], workflows: [] };
    const freeRow = computeProjectRow({ ...input([item('carte', null, late)]), def: free }, TODAY);
    expect(freeRow.progress).toMatchObject({ applicable: true });
    expect(freeRow.overdue).toMatchObject({ applicable: true });
  });

  it('Liste : « masquer terminés ou annulés » masque la carte cochée', () => {
    const open = item('carte', null);
    const closed = item('carte', null, {}, { doneAt: DONE_AT });
    const view = { key: 'v', label: 'V', kind: 'list' as const, typeKeys: ['carte'], columns: ['ref', 'title'] };
    const options = { query: '', sort: { key: 'ref', dir: 1 as const }, hideClosed: true };
    expect(viewRows(method, view, [open, closed], options, null).map((i) => i.ref)).toEqual([open.ref]);
    expect(viewRows(method, view, [open, closed], { ...options, hideClosed: false }, null)).toHaveLength(2);
  });

  it('dépendances : l’extrémité cochée a la catégorie « terminé »', () => {
    expect(dependencyEnd(item('carte', null, {}, { doneAt: DONE_AT }), method, project).category).toBe('done');
    expect(dependencyEnd(item('carte', null), method, project).category).toBeNull();
  });
});

describe('item-done : essai de méthode', () => {
  it('l’essai n’a pas de case : son avancement ne montre que les types à étapes', () => {
    const added = addTrialCard(newTrialProject(boardMethod_1_0_0), { typeKey: 'carte', title: 'Une carte' });
    if (!added.ok) throw new Error('carte refusée');
    expect(trialSummary(added.project, TODAY).progress).toEqual([]);
    const withFlow = addTrialCard(newTrialProject(simpleMethod), { typeKey: 'action', title: 'Une action' });
    if (!withFlow.ok) throw new Error('action refusée');
    expect(trialSummary(withFlow.project, TODAY).progress.map((p) => p.typeKey)).toEqual(['action']);
  });
});

describe('item-done : aucune copie de la règle', () => {
  const read = (p: string) => readFileSync(new URL(`../../${p}`, import.meta.url), 'utf8');
  const consumers = [
    'src/core/domain/cockpit.ts',
    'src/core/reminders/compute.ts',
    'src/core/portfolio/indicators.ts',
    'src/core/portfolio/dependencies.ts',
    'src/core/domain/view-table.ts',
    'src/core/finance/workload.ts',
    'src/renderer/features/projects/views/CalendarView.tsx',
    'src/renderer/features/projects/views/TimelineView.tsx',
  ];
  it.each(consumers)('%s emploie la règle unique', (file) => {
    expect(read(file)).toMatch(/item-done/);
  });
  it('aucune liste locale de catégories ouvertes', () => {
    expect(read('src/core/domain/cockpit.ts')).not.toMatch(/const OPEN\b/);
    expect(read('src/core/reminders/compute.ts')).not.toMatch(/OPEN_STATE_CATEGORIES\.includes/);
    expect(read('src/core/portfolio/dependencies.ts')).not.toMatch(/e\.category === 'todo'/);
    expect(read('src/core/portfolio/indicators.ts')).not.toMatch(/category === 'todo'/);
  });
});
