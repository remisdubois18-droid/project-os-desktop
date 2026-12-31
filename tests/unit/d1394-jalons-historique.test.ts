/** Jalons qui glissent, sans référence (D-1394, UC-16, UC-19) : les dates relues dans l'historique, noyau pur. */
import { describe, expect, it } from 'vitest';
import type { Item, PhaseState } from '../../src/core/contracts/entities';
import { dateTrails, trailColumns, withTrails, type TrendEvent } from '../../src/core/whatif/trend-history';
import { roadmapMethod } from '../fixtures/bao17/methods';

const def = roadmapMethod();
let seq = 0;
const at = (day: string, hour = 10) => new Date(`${day}T${String(hour).padStart(2, '0')}:00:00`).toISOString();
const jalon = (id: string, date: string | null, created: string, extra: Partial<Item> = {}): Item =>
  ({ id, ref: `J-${id}`, title: id, typeKey: 'jalon', state: null, fields: date ? { date_jalon: date } : {}, createdAt: at(created), deletedAt: null, ...extra }) as unknown as Item;
const change = (id: string, day: string, before: string | null, after: string | null, extra: Partial<TrendEvent> & { hour?: number } = {}): TrendEvent => {
  const { hour, ...rest } = extra;
  return { seq: ++seq, at: at(day, hour), action: 'updated', entityId: id, changes: [{ field: 'fields.date_jalon', before, after }], correlationId: null, ...rest };
};
const one = (item: Item, events: TrendEvent[]) => dateTrails(def, [item], events)[0];

describe('dates d’un jalon relues dans l’historique', () => {
  it('première date connue, glissement, nombre de reports et jour du premier changement', () => {
    const t = one(jalon('a', '2031-11-03', '2031-01-05'), [
      change('a', '2031-03-10', '2031-10-20', '2031-10-15'),
      change('a', '2031-02-02', '2031-10-13', '2031-10-20'),
      change('a', '2031-04-01', '2031-10-15', '2031-11-03'),
    ]);
    // L'ordre reçu ne compte pas ; l'avance de mars n'est pas un report.
    expect(t).toMatchObject({ itemId: 'a', label: 'J-a a', now: '2031-11-03', slip: 21, reports: 2, changedOn: '2031-02-02' });
    expect(t!.steps[0]).toEqual({ day: '2031-01-05', date: '2031-10-13' });
  });

  it('un jalon jamais changé est tenu ; un jalon sans date n’a rien à montrer', () => {
    expect(one(jalon('a', '2031-10-13', '2031-01-05'), [])).toMatchObject({ slip: 0, reports: 0, changedOn: null });
    expect(one(jalon('a', null, '2031-01-05'), [])).toBeUndefined();
  });

  it('un changement annulé le jour même ne compte pas, et la mise en place du premier jour non plus', () => {
    const undone = [change('a', '2031-02-02', '2031-10-13', '2031-12-01', { hour: 9 }), change('a', '2031-02-02', '2031-12-01', '2031-10-13', { hour: 10 })];
    expect(one(jalon('a', '2031-10-13', '2031-01-05'), undone)).toMatchObject({ slip: 0, reports: 0, changedOn: null });
    const setUp = [change('a', '2031-01-05', '2030-01-01', '2031-10-01', { hour: 11 }), change('a', '2031-01-05', '2031-10-01', '2031-10-13', { hour: 12 })];
    expect(one(jalon('a', '2031-10-13', '2031-01-05'), setUp)).toMatchObject({ slip: 0, reports: 0, changedOn: null });
    // Deux reports le même jour n'en font qu'un.
    const twice = [change('a', '2031-02-02', '2031-10-13', '2031-10-14', { hour: 9 }), change('a', '2031-02-02', '2031-10-14', '2031-10-20', { hour: 10 })];
    expect(one(jalon('a', '2031-10-20', '2031-01-05'), twice)).toMatchObject({ slip: 7, reports: 1 });
  });

  it('une date donnée plus tard : l’historique commence ce jour-là ; une date retirée est dite', () => {
    expect(one(jalon('a', '2031-10-13', '2031-01-05'), [change('a', '2031-02-02', null, '2031-10-13')])).toMatchObject({ steps: [{ day: '2031-02-02', date: '2031-10-13' }], slip: 0, changedOn: null });
    expect(one(jalon('a', null, '2031-01-05'), [change('a', '2031-02-02', '2031-10-13', null)])).toMatchObject({ now: null, slip: null, reports: 0 });
  });

  it('une nouvelle version de la méthode n’est pas un report : le jalon repart de sa date', () => {
    const moved = change('a', '2031-02-02', '2031-10-13', '2031-12-01', { action: 'migrated', correlationId: 'm1' });
    expect(one(jalon('a', '2031-12-01', '2031-01-05'), [moved])).toMatchObject({ slip: 0, reports: 0, changedOn: null });
    const back = change('a', '2031-02-05', '2031-12-01', '2031-10-13', { action: 'migration_reverted', correlationId: 'm1' });
    const before = change('a', '2031-01-20', '2031-10-01', '2031-10-13');
    // Le retour à l'ancienne version efface l'aller : ce qui a précédé compte toujours.
    expect(one(jalon('a', '2031-10-13', '2031-01-05'), [before, moved, back])).toMatchObject({ slip: 12, reports: 1, changedOn: '2031-01-20' });
  });

  it('un import annulé des jours plus tard ne compte pas', () => {
    const lot = [change('a', '2031-02-02', '2031-10-13', '2031-12-01', { correlationId: 'lot' }), change('a', '2031-02-09', '2031-12-01', '2031-10-13', { correlationId: 'lot' })];
    expect(one(jalon('a', '2031-10-13', '2031-01-05'), lot)).toMatchObject({ slip: 0, reports: 0, changedOn: null });
  });

  it('une même opération qui change la date deux fois sans revenir au départ compte', () => {
    const lot = [change('a', '2031-02-02', '2031-10-13', '2031-12-01', { correlationId: 'lot' }), change('a', '2031-02-09', '2031-12-01', '2031-11-03', { correlationId: 'lot' })];
    expect(one(jalon('a', '2031-11-03', '2031-01-05'), lot)).toMatchObject({ slip: 21, reports: 1, changedOn: '2031-02-02' });
  });

  it('ni les jalons supprimés, ni les autres éléments ; une étape seulement si sa date a changé', () => {
    const phases = [{ key: 'cadrage', label: 'Cadrage', plannedEnd: '2031-05-10' }, { key: 'autre', label: 'Autre', plannedEnd: '2031-06-01' }] as PhaseState[];
    const plan = (day: string, before: string | null, after: string): TrendEvent => ({ seq: ++seq, at: at(day), action: 'milestone_planned', entityId: 'p', changes: [{ field: 'phases.cadrage.plannedEnd', before, after }], correlationId: null });
    const items = [jalon('a', '2031-10-13', '2031-01-05', { deletedAt: at('2031-02-01') }), jalon('b', '2031-10-13', '2031-01-05', { typeKey: 'action' })];
    const trails = dateTrails(def, items, [], phases, [plan('2031-02-02', null, '2031-04-15'), plan('2031-03-02', '2031-04-15', '2031-05-10')]);
    expect(trails).toHaveLength(1);
    expect(trails[0]).toMatchObject({ key: 'phase:cadrage', slip: 25, reports: 1, changedOn: '2031-03-02' });
  });
});

describe('courbe et tableau', () => {
  const trails = dateTrails(def, [jalon('a', '2031-10-20', '2031-01-05'), jalon('b', '2031-12-05', '2031-02-10')], [change('a', '2031-03-01', '2031-10-13', '2031-10-20'), change('b', '2031-04-01', '2031-12-01', '2031-12-05')]);

  it('une colonne par jour où une date a changé, puis aujourd’hui', () => {
    const { days, rows } = trailColumns(trails, '2031-05-01');
    expect(days).toEqual(['2031-01-05', '2031-03-01', '2031-04-01']);
    expect(rows.map((r) => r.slips)).toEqual([[0, 7, 7, 7], [null, 0, 4, 4]]);
    // Un changement fait aujourd'hui se lit dans la dernière colonne, pas deux fois.
    expect(trailColumns(trails, '2031-04-01').days).toEqual(['2031-01-05', '2031-03-01']);
    expect(trailColumns([], '2031-04-01')).toEqual({ days: [], rows: [] });
  });

  it('les références d’abord : l’historique ne complète que les jalons qu’aucune ne connaît', () => {
    const rows = [
      { key: 'end', label: 'Fin du planning', dates: ['2031-12-01', '2031-12-05'], slips: [0, 4] },
      { key: 'a', itemId: 'a', label: 'J-a a', dates: ['2031-10-20', '2031-10-20'], slips: [0, 0] },
      { key: 'b', itemId: 'b', label: 'J-b b', dates: [null, '2031-12-05'], slips: [null, 0] },
    ];
    const full = withTrails(rows, trails);
    expect(full.map((r) => [r.key, r.slips.at(-1), r.trail?.reports])).toEqual([['end', 4, undefined], ['b', 4, 1], ['a', 0, undefined]]);
  });
});
