/**
 * RES-PERS (UC-18) — la charge du projet et la charge partagée regroupent par personne : un alias de la liste des personnes est compté
 * avec sa personne (charge, capacité, jours de travail), et rien d'autre n'est rapproché. Domaine pur, dates écrites en dur.
 */
import { describe, expect, it } from 'vitest';
import type { FieldValues, Item, Project } from '../../src/core/contracts/entities';
import type { MethodDefinition } from '../../src/core/contracts/method';
import type { PersonCalendarData, WorkcalCalendars } from '../../src/core/domain/workcal-resolve';
import { computeWorkload, resolveFinanceConfig, withRecommendedFinance } from '../../src/core/finance';
import { simpleMethod_1_3_0 as simpleMethod } from '../../src/core/methods/builtin';
import type { PeopleDirectory } from '../../src/core/people';
import { computeSharedWorkload } from '../../src/core/portfolio';

const def: MethodDefinition = withRecommendedFinance({ ...simpleMethod, key: 'test.res-pers', version: '1.0.0' });
const state = resolveFinanceConfig(def);

let seq = 0;
function action(fields: FieldValues, projectId = 'p'): Item {
  seq++;
  return {
    id: `id-${seq}`,
    projectId,
    typeKey: 'action',
    ref: `A-${seq}`,
    title: `Élément ${seq}`,
    state: 'a_faire',
    fields,
    provenance: { kind: 'manual' },
    rev: 1,
    createdAt: '2026-01-01T00:00:00Z',
    createdBy: 't',
    updatedAt: '2026-01-01T00:00:00Z',
    updatedBy: 't',
    deletedAt: null,
  } as unknown as Item;
}
const project = (id: string, name: string) => ({ id, name, status: 'active' }) as unknown as Project;
const person = (name: string, over: Partial<PersonCalendarData> = {}): PersonCalendarData => ({ name, rhythm: null, off: [], worked: [], rhythms: [], account: null, ...over });
const cals = (people: PersonCalendarData[] = []): WorkcalCalendars => ({ team: null, people, project: null });

const people: PeopleDirectory = { people: [{ id: 'p1', name: 'Jean Martin', accountId: null, aliases: ['J. Martin'] }] };
// Semaine du lundi 5 octobre 2026.
const items = () => [
  action({ responsable: 'Jean Martin', charge: 3, echeance: '2026-10-07' }),
  action({ responsable: 'J. Martin', charge: 4, echeance: '2026-10-08' }),
  action({ responsable: 'J Martin', charge: 1, echeance: '2026-10-08' }),
];

describe('charge du projet : un alias est compté avec sa personne', () => {
  it('sans liste des personnes : trois ressources distinctes, comme avant', () => {
    const w = computeWorkload(def, state, items());
    expect(w.resources.map((r) => [r.resource, r.total])).toEqual([
      ['J Martin', 1],
      ['J. Martin', 4],
      ['Jean Martin', 3],
    ]);
    expect(w.explanations.join(' ')).not.toContain('Liste des personnes');
  });
  it('avec la liste : « J. Martin » s’ajoute à « Jean Martin » ; « J Martin », qui n’est pas un alias, reste à part', () => {
    const w = computeWorkload(def, state, items(), {}, undefined, people);
    expect(w.resources.map((r) => [r.resource, r.label, r.total])).toEqual([
      ['J Martin', 'J Martin', 1],
      ['Jean Martin', 'Jean Martin', 7],
    ]);
    const cell = w.resources[1]!.cells.find((c) => c.period === '2026-10-05')!;
    expect(cell.load).toBe(7);
    expect(cell.contributions.map((c) => c.load)).toEqual([3, 4]);
    expect(w.explanations).toContain('Liste des personnes : « J. Martin » est comptée avec « Jean Martin » (fusion confirmée dans la liste des personnes ; les éléments gardent le nom saisi).');
  });
  it('capacité : celle saisie sous le nom de la personne s’applique à toute sa charge ; la surcharge se juge sur la somme', () => {
    const w = computeWorkload(def, state, items(), { 'Jean Martin': 5 }, undefined, people);
    const jean = w.resources.find((r) => r.resource === 'Jean Martin')!;
    expect(jean.capacity).toBe(5);
    expect(jean.overloadedPeriods).toBe(1);
    expect(w.alerts.map((a) => a.resource)).toEqual(['Jean Martin']);
  });
  it('capacité saisie sous un alias seulement : elle vaut pour la personne ; sous le nom et sous un alias : celle du nom, et l’autre est dite non appliquée', () => {
    const alias = computeWorkload(def, state, items(), { 'J. Martin': 10 }, undefined, people);
    expect(alias.resources.map((r) => [r.resource, r.capacity])).toEqual([
      ['J Martin', null],
      ['Jean Martin', 10],
    ]);
    const both = computeWorkload(def, state, items(), { 'J. Martin': 10, 'Jean Martin': 5 }, undefined, people);
    expect(both.resources.find((r) => r.resource === 'Jean Martin')!.capacity).toBe(5);
    expect(both.resources.map((r) => r.resource)).toEqual(['J Martin', 'Jean Martin']);
    expect(both.explanations).toContain('Liste des personnes : la capacité saisie sous « J. Martin » n’est pas appliquée, celle saisie sous « Jean Martin » vaut pour la personne.');
  });
  it('capacités saisies sous deux alias, aucune sous le nom : aucune n’est appliquée, et c’est dit', () => {
    const d: PeopleDirectory = { people: [{ id: 'p1', name: 'Jean Martin', accountId: null, aliases: ['J. Martin', 'Martin J.'] }] };
    const w = computeWorkload(def, state, items(), { 'J. Martin': 10, 'Martin J.': 4 }, undefined, d);
    expect(w.resources.find((r) => r.resource === 'Jean Martin')!.capacity).toBeNull();
    expect(w.alerts).toEqual([]);
    expect(w.explanations).toContain('Liste des personnes : des capacités sont saisies sous plusieurs écritures de « Jean Martin » (« J. Martin », « Martin J. ») et aucune sous son nom : aucune n’est appliquée ; saisissez la capacité sous « Jean Martin ».');
  });
  it('jours de travail : ceux notés sous un alias suivent la personne (une fusion suit les jours rattachés au nom)', () => {
    // « J. Martin » ne travaille pas le mercredi 7 ni le jeudi 8 octobre 2026 : sur 5 de capacité saisie, 3 pour la semaine.
    const days = { calendars: cals([person('J. Martin', { off: [{ from: '2026-10-07', to: '2026-10-08', part: 'day' }] })]) };
    const w = computeWorkload(def, state, [action({ responsable: 'Jean Martin', charge: 4, echeance: '2026-10-06' })], { 'Jean Martin': 5 }, days, people);
    const jean = w.resources.find((r) => r.resource === 'Jean Martin')!;
    expect(jean.days).toEqual({ origin: 'person', person: 'J. Martin' });
    expect(jean.cells[0]).toMatchObject({ load: 4, capacity: 3, overload: true });
    // Sans la liste des personnes, les jours de « J. Martin » ne valent pas pour « Jean Martin ».
    const before = computeWorkload(def, state, [action({ responsable: 'Jean Martin', charge: 4, echeance: '2026-10-06' })], { 'Jean Martin': 5 }, days);
    expect(before.resources[0]!.days).toEqual({ origin: 'default', person: null });
    expect(before.resources[0]!.cells[0]!.overload).toBe(false);
  });
  it('jours notés sous le nom de la personne : ils passent avant ceux d’un alias', () => {
    const days = { calendars: cals([person('J. Martin', { off: [{ from: '2026-10-07', to: '2026-10-08', part: 'day' }] }), person('Jean Martin')]) };
    const w = computeWorkload(def, state, [action({ responsable: 'J. Martin', charge: 4, echeance: '2026-10-06' })], { 'Jean Martin': 5 }, days, people);
    expect(w.resources[0]!.days).toEqual({ origin: 'person', person: 'Jean Martin' });
    expect(w.resources[0]!.cells[0]!.overload).toBe(false);
  });
});

describe('charge partagée : regroupement par personne entre projets', () => {
  const inputs = () => [
    { project: project('a', 'Alpha'), def, items: [action({ responsable: 'Jean Martin', charge: 3, echeance: '2026-10-07' }, 'a')] },
    { project: project('b', 'Beta'), def, items: [action({ responsable: 'J. Martin', charge: 4, echeance: '2026-10-08' }, 'b')] },
  ];
  it('sans liste : deux ressources, et la paire est signalée comme écritures voisines (initiale)', () => {
    const w = computeSharedWorkload(inputs(), 'week', []);
    expect(w.groups[0]!.resources.map((r) => [r.resource, r.total])).toEqual([
      ['J. Martin', 4],
      ['Jean Martin', 3],
    ]);
    expect(w.nameWarnings).toContainEqual({
      unit: 'j',
      kind: 'variants',
      names: ['J. Martin', 'Jean Martin'],
      message: 'Écritures voisines comptées comme des ressources distinctes : « J. Martin », « Jean Martin » (une initiale à la place d’un prénom). Si c’est la même personne, fusionnez-les dans la liste des personnes : rien n’est fusionné sans votre confirmation.',
    });
  });
  it('avec la liste : une seule ressource, sommée sur les deux projets, capacité partagée appliquée à la somme, plus de signalement d’écritures voisines', () => {
    const w = computeSharedWorkload(inputs(), 'week', [{ resource: 'Jean Martin', unit: 'j', period: 'week', capacity: 5, updatedAt: '', updatedBy: '' }], false, undefined, people);
    const [jean] = w.groups[0]!.resources;
    expect(w.groups[0]!.resources).toHaveLength(1);
    expect(jean).toMatchObject({ resource: 'Jean Martin', total: 7, capacity: 5, overloadedPeriods: 1 });
    expect(jean!.byProject.map((p) => [p.projectName, p.total])).toEqual([
      ['Alpha', 3],
      ['Beta', 4],
    ]);
    expect(w.nameWarnings.filter((n) => n.kind === 'variants')).toEqual([]);
    expect(w.explanations).toContain('Liste des personnes : « J. Martin » est comptée avec « Jean Martin » (fusion confirmée dans la liste des personnes ; les éléments gardent le nom saisi).');
  });
  it('capacité partagée saisie sous un alias : elle vaut pour la personne, dans la même unité et la même période seulement', () => {
    const w = computeSharedWorkload(inputs(), 'week', [
      { resource: 'J. Martin', unit: 'j', period: 'week', capacity: 6, updatedAt: '', updatedBy: '' },
      { resource: 'J. Martin', unit: 'j', period: 'month', capacity: 1, updatedAt: '', updatedBy: '' },
    ], false, undefined, people);
    expect(w.groups[0]!.resources.map((r) => [r.resource, r.capacity, r.overloadedPeriods])).toEqual([['Jean Martin', 6, 1]]);
  });
  it('le signalement ancien (casse, accents, espaces) garde son texte', () => {
    const w = computeSharedWorkload(
      [
        { project: project('a', 'Alpha'), def, items: [action({ responsable: 'Hélène  Martin', charge: 3, echeance: '2026-10-07' }, 'a')] },
        { project: project('b', 'Beta'), def, items: [action({ responsable: 'helene martin', charge: 4, echeance: '2026-10-08' }, 'b')] },
      ],
      'week',
      [],
    );
    expect(w.nameWarnings.filter((n) => n.kind === 'variants')).toEqual([
      {
        unit: 'j',
        kind: 'variants',
        names: ['Hélène  Martin', 'helene martin'],
        message: 'Écritures voisines comptées comme des ressources distinctes : « Hélène  Martin », « helene martin ». Si c’est la même personne, harmonisez le nom dans les projets : la charge et la capacité ne s’appliquent aujourd’hui qu’à l’écriture exacte.',
      },
    ]);
  });
});
