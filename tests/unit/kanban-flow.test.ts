/** Mesures du tableau Kanban (D-553) : calculs sur les changements de statut. Heures de midi : le même jour dans tous les fuseaux d'Europe. */
import { describe, expect, it } from 'vitest';
import { daysSince, flowReport, sinceOf, stillCards, type FlowCard, type FlowState } from '../../src/core/domain/board-flow';

const states: FlowState[] = [
  { key: 'todo', label: 'À faire', category: 'todo' },
  { key: 'doing', label: 'En cours', category: 'active' },
  { key: 'done', label: 'Terminé', category: 'done' },
  { key: 'dropped', label: 'Abandonné', category: 'cancelled' },
];
const at = (day: string) => `${day}T11:00:00.000Z`;
const card = (itemId: string, created: string, ...moves: [string, string][]): FlowCard => {
  let from = 'todo';
  const steps = moves.map(([day, to]) => { const s = { at: at(day), from, to }; from = to; return s; });
  return { itemId, createdAt: at(created), state: from, steps };
};
const TODAY = '2026-12-23';
const report = (cards: FlowCard[], period = 10) => flowReport(cards, states, period, TODAY);
const band = (r: ReturnType<typeof report>, key: string) => r.bands.find((b) => b.key === key)!.counts;

describe('cartes par statut au fil des jours', () => {
  it('une carte compte dans le statut où elle finit la journée', () => {
    const r = report([card('a', '2026-12-16', ['2026-12-18', 'doing'], ['2026-12-21', 'done'])]);
    expect(r.days[0]).toBe('2026-12-14');
    expect(r.days.at(-1)).toBe(TODAY);
    expect(band(r, 'todo')).toEqual([0, 0, 1, 1, 0, 0, 0, 0, 0, 0]);
    expect(band(r, 'doing')).toEqual([0, 0, 0, 0, 1, 1, 1, 0, 0, 0]);
    expect(band(r, 'done')).toEqual([0, 0, 0, 0, 0, 0, 0, 1, 1, 1]);
  });
  it('une carte d’avant la période y est dès le premier jour ; chaque jour, chaque carte une seule fois', () => {
    const r = report([card('a', '2026-01-02'), card('b', '2026-12-20', ['2026-12-20', 'doing'], ['2026-12-20', 'todo'])]);
    expect(band(r, 'todo')).toEqual([1, 1, 1, 1, 1, 1, 2, 2, 2, 2]);
    expect(band(r, 'doing').every((n) => n === 0)).toBe(true);
  });
});

describe('cartes terminées et délais', () => {
  it('délai depuis « en cours », délai depuis la création, semaine de la fin', () => {
    const r = report([card('a', '2026-12-10', ['2026-12-15', 'doing'], ['2026-12-18', 'done']), card('b', '2026-12-20', ['2026-12-21', 'doing'], ['2026-12-22', 'done'])]);
    expect(r.finished).toBe(2);
    expect(r.cycle).toEqual({ median: 1, most: 3, count: 2 });
    expect(r.lead).toEqual({ median: 2, most: 8, count: 2 });
    expect(r.weeks).toEqual([{ monday: '2026-12-14', done: 1 }, { monday: '2026-12-21', done: 1 }]);
    expect(r.stays).toEqual([{ key: 'todo', label: 'À faire', days: 3, count: 2 }, { key: 'doing', label: 'En cours', days: 2, count: 2 }]);
  });
  it('rouverte puis refermée : une seule fin, la dernière ; encore ouverte : aucune', () => {
    const again = report([card('a', '2026-12-10', ['2026-12-15', 'done'], ['2026-12-16', 'doing'], ['2026-12-19', 'done'])]);
    expect(again.finished).toBe(1);
    expect(again.lead?.median).toBe(9);
    expect(report([card('a', '2026-12-10', ['2026-12-15', 'done'], ['2026-12-16', 'doing'])]).finished).toBe(0);
  });
  it('une carte abandonnée n’est pas terminée ; sans carte terminée, aucun délai', () => {
    const r = report([card('a', '2026-12-10', ['2026-12-15', 'dropped'])]);
    expect([r.finished, r.cycle, r.lead]).toEqual([0, null, null]);
    expect(report([]).bands).toHaveLength(4);
  });
  it('terminée avant la période : elle ne compte pas dans les délais', () => {
    expect(report([card('a', '2026-10-01', ['2026-10-05', 'done'])]).finished).toBe(0);
  });
});

describe('changement de version de la méthode', () => {
  it('un statut renommé n’est pas un passage : la carte garde sa vraie date de fin', () => {
    const steps = [{ at: at('2026-12-15'), from: 'todo', to: 'fini' }, { at: at('2026-12-21'), from: 'fini', to: 'done', renamed: true }];
    const r = report([{ itemId: 'a', createdAt: at('2026-12-14'), state: 'done', steps }]);
    expect([r.finished, r.lead?.median]).toEqual([1, 1]);
    expect(band(r, 'done')).toEqual([0, 1, 1, 1, 1, 1, 1, 1, 1, 1]);
    expect(sinceOf({ itemId: 'a', createdAt: at('2026-12-14'), state: 'done', steps })).toBe(at('2026-12-15'));
  });
});

describe('cartes qui n’avancent plus', () => {
  it('les plus anciennes d’abord, sans les terminées', () => {
    const cards = [card('a', '2026-12-20'), card('b', '2026-11-01', ['2026-12-13', 'doing']), card('c', '2026-01-01', ['2026-01-02', 'done'])];
    expect(stillCards(cards, states, TODAY)).toEqual([{ itemId: 'b', state: 'doing', days: 10 }]);
    expect(stillCards(cards, states, TODAY, 1)).toHaveLength(1);
    expect(stillCards(cards, states, TODAY, 0)).toHaveLength(0);
    expect(daysSince(sinceOf(cards[2]!), TODAY)).toBe(355);
  });
});
