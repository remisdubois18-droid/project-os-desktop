/**
 * Lissage (UC-18, PN-13) : la surcharge annoncée après les reports est celle que la charge recalculée montre. La charge simulée additionne les parts
 * exactes : arrondies d'abord au centième, elles faisaient 2,01 jours pour une capacité de 2. Planning trouvé par tirage au hasard, dates de mars 2027.
 */
import { expect, it } from 'vitest';
import type { Item } from '../../src/core/contracts/entities';
import { calendarFor, type PersonCalendarData, type WorkcalCalendars } from '../../src/core/domain/workcal-resolve';
import { computeWorkloadDetailed, resolveFinanceConfig, withRecommendedFinance, workloadDaysResolver } from '../../src/core/finance';
import { levelTasksOf, proposeLeveling } from '../../src/core/leveling/leveling';
import { simpleMethod_1_3_0 as simple } from '../../src/core/methods/builtin';

const def = withRecommendedFinance({ ...simple, key: 'test.lissage', version: '1.0.0' });
const state = resolveFinanceConfig(def);
const person = (name: string, over: object) => ({ name, rhythm: null, off: [], worked: [], rhythms: [], account: null, ...over }) as unknown as PersonCalendarData;
const calendars: WorkcalCalendars = {
  team: null,
  project: null,
  people: [person('Claire', { off: [{ from: '2027-03-10', to: '2027-03-12' }] }), person('Dan', { rhythm: { weeks: [[1, 2, 4, 5].map((day) => ({ day, part: 'day' }))] } })],
};
const row = (id: string, responsable: string, charge: number, debut: string, echeance: string, by?: string): Item =>
  ({ id, projectId: 'p', typeKey: 'action', ref: id, title: id, state: 'a_faire', fields: { responsable, charge, debut, echeance }, rev: 1, parentId: null, deletedAt: null, ...(by ? { constraintType: 'fnlt', constraintDate: by } : {}) }) as unknown as Item;
const items = [
  row('t0', 'Eve', 5, '2027-03-15', '2027-03-15'),
  row('t1', 'Claire', 1, '2027-03-15', '2027-03-18'),
  row('t2', 'Eve', 4, '2027-03-02', '2027-03-03', '2027-03-09'),
  row('t3', 'Claire', 2, '2027-03-08', '2027-03-15'),
  row('t4', 'Claire', 4, '2027-03-03', '2027-03-15'),
  row('t5', 'Dan', 2, '2027-03-16', '2027-03-23', '2027-03-23'),
  row('t6', 'Eve', 1, '2027-03-15', '2027-03-18'),
  row('t7', 'Eve', 5, '2027-03-10', '2027-03-15'),
  row('t8', 'Eve', 2, '2027-03-11', '2027-03-16'),
];
const links = [
  { pred: 't1', succ: 't3', type: 'ss' as const, lag: -2 },
  { pred: 't0', succ: 't5' },
  { pred: 't3', succ: 't5' },
  { pred: 't1', succ: 't6', type: 'ss' as const },
  { pred: 't4', succ: 't6', type: 'ss' as const, lag: 1 },
  { pred: 't0', succ: 't8', type: 'ss' as const, lag: -2 },
  { pred: 't2', succ: 't8', type: 'ff' as const },
  { pred: 't3', succ: 't8', type: 'ss' as const },
];

it('aucune surcharge d’un centième qui n’existe pas une fois les reports appliqués', () => {
  const days = workloadDaysResolver({ calendars });
  const chargeOf = (list: Item[]) => computeWorkloadDetailed(def, state, list, { Claire: 5, Dan: 4, Eve: 5 }, { calendars }).summary;
  const r = proposeLeveling({
    workload: chargeOf(items),
    tasks: levelTasksOf(def, items, state.config?.workload, () => false, (i) => days(String(i.fields.responsable)).calendar),
    links,
    calendar: calendarFor(null, calendars).calendar,
    days,
    today: '2027-02-20',
  });
  if (r.status !== 'ok') throw new Error(r.status);
  expect(r.proposals.length).toBeGreaterThan(0);
  const after = new Map(r.proposals.flatMap((p) => [p, ...p.followers]).map((m) => [m.id, m.after]));
  const applied = items.map((i) => (after.has(i.id) ? { ...i, fields: { ...i.fields, debut: after.get(i.id)!.start, echeance: after.get(i.id)!.end } } : i));
  const real = chargeOf(applied).resources.flatMap((x) => x.cells.filter((c) => c.overload).map((c) => `${x.resource} ${c.period}`));
  expect(r.remaining.map((o) => `${o.resource} ${o.period}`).sort()).toEqual(real.sort());
});
