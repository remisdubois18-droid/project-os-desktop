/**
 * BAO-5 (UC-18) — charge du projet répartie par affectation (`computeWorkload`, paramètre facultatif `assignments`) : chaque part
 * est comptée sous sa personne, avec les jours de travail de cette personne. Sans affectation : résultat inchangé.
 * Semaine du lundi 5 octobre 2026 ; nombres écrits en dur.
 */
import { describe, expect, it } from 'vitest';
import type { FieldValues, Item } from '../../src/core/contracts/entities';
import type { MethodDefinition } from '../../src/core/contracts/method';
import type { PersonCalendarData, WorkcalCalendars } from '../../src/core/domain/workcal-resolve';
import { computeWorkload, resolveFinanceConfig, withRecommendedFinance } from '../../src/core/finance';
import { simpleMethod_1_3_0 as simpleMethod } from '../../src/core/methods/builtin';
import type { PeopleDirectory } from '../../src/core/people';

const def: MethodDefinition = withRecommendedFinance({ ...simpleMethod, key: 'test.bao5.charge', version: '1.0.0' });
const state = resolveFinanceConfig(def);
let seq = 0;
function action(fields: FieldValues): Item {
  seq++;
  return { id: `id-${seq}`, projectId: 'p', typeKey: 'action', ref: `A-${seq}`, title: `Élément ${seq}`, state: 'a_faire', fields, provenance: { kind: 'manual' }, rev: 1, createdAt: '2026-01-01T00:00:00Z', createdBy: 't', updatedAt: '2026-01-01T00:00:00Z', updatedBy: 't', deletedAt: null } as unknown as Item;
}
const person = (name: string, over: Partial<PersonCalendarData> = {}): PersonCalendarData => ({ name, rhythm: null, off: [], worked: [], rhythms: [], account: null, ...over });
const cals = (people: PersonCalendarData[] = []): WorkcalCalendars => ({ team: null, people, project: null });
const people: PeopleDirectory = { people: [{ id: 'm', name: 'Marie Durand', accountId: null, aliases: ['M. Durand'] }, { id: 'p', name: 'Paul Petit', accountId: null, aliases: [] }] };
const total = (w: ReturnType<typeof computeWorkload>, name: string | null) => w.resources.find((r) => r.resource === name)?.total;

describe('BAO-5 — charge répartie par affectation', () => {
  it('10 j à 60 % et 40 % : 6 j pour l’une, 4 j pour l’autre', () => {
    const it10 = action({ responsable: 'Marie Durand', charge: 10, echeance: '2026-10-07' });
    const w = computeWorkload(def, state, [it10], {}, undefined, people, new Map([[it10.id, [{ resource: 'Marie Durand', percent: 60 }, { resource: 'Paul Petit', percent: 40 }]]]));
    expect(w.resources.map((r) => [r.resource, r.total])).toEqual([
      ['Marie Durand', 6],
      ['Paul Petit', 4],
    ]);
    expect(w.resources[0]!.cells[0]!.contributions).toEqual([{ itemId: it10.id, ref: it10.ref, title: it10.title, load: 6 }]);
  });

  it('chaque part est répartie sur les jours de travail de sa personne', () => {
    // Du lundi 5 au vendredi 16 octobre 2026 (deux semaines). Paul ne travaille pas la première semaine : sa part tombe entière dans la seconde.
    const it10 = action({ responsable: 'Marie Durand', charge: 10, debut: '2026-10-05', echeance: '2026-10-16' });
    const startKey = def.objectTypes.find((t) => t.key === 'action')!.roles?.start;
    const items = startKey ? [{ ...it10, fields: { ...it10.fields, [startKey]: '2026-10-05' } } as Item] : [it10];
    const days = { calendars: cals([person('Paul Petit', { off: [{ from: '2026-10-05', to: '2026-10-09', part: 'day' }] })]) };
    const w = computeWorkload(def, state, items, {}, days, people, new Map([[it10.id, [{ resource: 'Marie Durand', percent: 60 }, { resource: 'Paul Petit', percent: 40 }]]]));
    const marie = w.resources.find((r) => r.resource === 'Marie Durand')!;
    const paul = w.resources.find((r) => r.resource === 'Paul Petit')!;
    expect([marie.total, paul.total]).toEqual([6, 4]);
    if (startKey) {
      expect(marie.cells.map((c) => c.load)).toEqual([3, 3]);
      expect(paul.cells.map((c) => c.load)).toEqual([0, 4]);
      expect(paul.days).toEqual({ origin: 'person', person: 'Paul Petit' });
    }
  });

  it('le reste (100 % − total) reste sur la personne du champ « personne », sinon « Sans ressource »', () => {
    const a = action({ responsable: 'Paul Petit', charge: 10, echeance: '2026-10-07' });
    const b = action({ charge: 10, echeance: '2026-10-07' });
    const w = computeWorkload(def, state, [a, b], {}, undefined, people, new Map([[a.id, [{ resource: 'Marie Durand', percent: 60 }]], [b.id, [{ resource: 'Marie Durand', percent: 60 }]]]));
    expect([total(w, 'Marie Durand'), total(w, 'Paul Petit'), total(w, null)]).toEqual([12, 4, 4]);
  });

  it('une part sous une autre écriture ou la même personne que le reste : une seule ligne par personne et par élément', () => {
    const a = action({ responsable: 'M. Durand', charge: 10, echeance: '2026-10-07' });
    const w = computeWorkload(def, state, [a], {}, undefined, people, new Map([[a.id, [{ resource: 'Marie Durand', percent: 60 }]]]));
    expect(w.resources.map((r) => [r.resource, r.total])).toEqual([['Marie Durand', 10]]);
    expect(w.resources[0]!.cells[0]!.contributions).toHaveLength(1);
  });

  it('part d’une personne retirée de la liste (sans nom) : comptée « Sans ressource », jamais perdue', () => {
    const a = action({ responsable: 'Paul Petit', charge: 10, echeance: '2026-10-07' });
    const w = computeWorkload(def, state, [a], {}, undefined, people, new Map([[a.id, [{ resource: '', percent: 50 }]]]));
    expect([total(w, 'Paul Petit'), total(w, null)]).toEqual([5, 5]);
  });

  it('sans affectation (paramètre absent, `null`, vide, ou élément sans part) : résultat identique à aujourd’hui', () => {
    const items = [action({ responsable: 'Marie Durand', charge: 3, echeance: '2026-10-07' }), action({ responsable: 'M. Durand', charge: 4, echeance: '2026-10-08' }), action({ charge: 2 })];
    const before = computeWorkload(def, state, items, { 'Marie Durand': 5 }, undefined, people);
    expect(computeWorkload(def, state, items, { 'Marie Durand': 5 }, undefined, people, null)).toEqual(before);
    expect(computeWorkload(def, state, items, { 'Marie Durand': 5 }, undefined, people, new Map())).toEqual(before);
    expect(computeWorkload(def, state, items, { 'Marie Durand': 5 }, undefined, people, new Map([['autre-element', [{ resource: 'Paul Petit', percent: 50 }]], [items[0]!.id, []]]))).toEqual(before);
  });
});
