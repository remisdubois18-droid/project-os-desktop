/**
 * T6b (UC-16, UC-42) : la règle pure du tri d'une colonne (`board-sort.ts`) — chaque critère, égalités départagées par le numéro de
 * référence, cartes sans échéance à la fin, accents et nombres, cartes sans rang, rangs égaux, 500 cartes sans dépassement de longueur,
 * idempotence, indépendance de l'heure, plan d'« Annuler ». Aucun accès à la base.
 */
import { describe, expect, it } from 'vitest';
import { columnSortedSummary, criterionUsable, displayOrder, planRestore, planSort, sortedIds, SORT_MAX_CARDS, type SortCard } from '../../src/core/domain/board-sort';
import { compareRank, isValidRank } from '../../src/core/domain/rank';

let n = 0;
const card = (title: string, over: Partial<SortCard> = {}): SortCard => {
  n += 1;
  return { id: `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`, ref: `A-${n}`, typeKey: 'action', title, rank: `0000000${n}`.slice(-8) + 'V', createdAt: `2026-01-${String((n % 28) + 1).padStart(2, '0')}T00:00:00.000Z`, due: null, ...over };
};
const titles = (cards: readonly SortCard[], ids: readonly string[]) => ids.map((id) => cards.find((c) => c.id === id)!.title);

describe('T6b — critères du tri', () => {
  it('titre : accents et majuscules ignorés, nombres lus comme des nombres, égalité par numéro de référence', () => {
    const cards = [card('zèbre'), card('Éléphant'), card('abeille'), card('Tâche 10'), card('tâche 2'), card('Abeille')];
    expect(titles(cards, sortedIds(cards, 'title'))).toEqual(['abeille', 'Abeille', 'Éléphant', 'tâche 2', 'Tâche 10', 'zèbre']);
    // « abeille » (A-3) avant « Abeille » (A-6) : égalité départagée par le numéro de référence, croissant.
    const ids = sortedIds(cards, 'title');
    expect(ids.indexOf(cards[2]!.id)).toBeLessThan(ids.indexOf(cards[5]!.id));
  });
  it('échéance : la plus proche d’abord, sans échéance à la fin, égalité par numéro de référence', () => {
    const cards = [card('sans'), card('tard', { due: '2026-12-31' }), card('tôt', { due: '2026-01-02' }), card('tôt bis', { due: '2026-01-02' }), card('sans bis')];
    expect(titles(cards, sortedIds(cards, 'due'))).toEqual(['tôt', 'tôt bis', 'tard', 'sans', 'sans bis']);
    expect(criterionUsable(cards, 'due')).toBe(true);
    expect(criterionUsable(cards.filter((c) => c.due === null), 'due')).toBe(false);
    expect(criterionUsable(cards.filter((c) => c.due === null), 'title')).toBe(true);
  });
  it('création : la plus récente d’abord, ou la plus ancienne d’abord ; égalité par numéro de référence', () => {
    const cards = [card('b', { createdAt: '2026-03-01T00:00:00.000Z' }), card('a', { createdAt: '2026-01-01T00:00:00.000Z' }), card('c', { createdAt: '2026-03-01T00:00:00.000Z' })];
    expect(titles(cards, sortedIds(cards, 'newest'))).toEqual(['b', 'c', 'a']);
    expect(titles(cards, sortedIds(cards, 'oldest'))).toEqual(['a', 'b', 'c']);
  });
  it('la fonction ne dépend ni de l’heure ni du jour', () => {
    const cards = [card('b', { due: '2026-05-01' }), card('a', { due: '2026-04-01' })];
    const first = sortedIds(cards, 'due');
    const real = Date.now;
    try {
      Date.now = () => new Date('2031-02-03T04:05:06Z').getTime();
      expect(sortedIds(cards, 'due')).toEqual(first);
      Date.now = () => new Date('2020-12-31T23:59:59Z').getTime();
      expect(sortedIds(cards, 'due')).toEqual(first);
    } finally {
      Date.now = real;
    }
  });
});

describe('T6b — rangs absolus', () => {
  it('réutilise les rangs déjà portés (distincts, ordonnés) : aucun rang nouveau', () => {
    const cards = [card('c'), card('a'), card('b')];
    const pool = cards.map((c) => c.rank!).sort(compareRank);
    const plan = planSort(cards, 'title');
    if (!plan.ok || plan.same) throw new Error('un tri attendu');
    expect(plan.cards.map((c) => c.rank)).toEqual(pool);
    expect(titles(cards, plan.cards.map((c) => c.itemId))).toEqual(['a', 'b', 'c']);
    expect(plan.before.map((b) => b.itemId)).toEqual(displayOrder(cards).map((c) => c.id));
  });
  it('cartes sans rang ou à rang égal : des rangs sont ajoutés à la fin, tous distincts, tous valides', () => {
    const cards = [card('d', { rank: '' }), card('b', { rank: 'M' }), card('c', { rank: 'M' }), card('a', { rank: undefined })];
    const plan = planSort(cards, 'title');
    if (!plan.ok || plan.same) throw new Error('un tri attendu');
    const ranks = plan.cards.map((c) => c.rank);
    expect(new Set(ranks).size).toBe(4);
    expect(ranks.every(isValidRank)).toBe(true);
    expect([...ranks].sort(compareRank)).toEqual(ranks);
    expect(titles(cards, plan.cards.map((c) => c.itemId))).toEqual(['a', 'b', 'c', 'd']);
    expect(ranks[0]).toBe('M');
  });
  it('idempotence : trier un tri ne change rien (aucune écriture)', () => {
    const cards = [card('c'), card('a'), card('b')];
    const first = planSort(cards, 'title');
    if (!first.ok || first.same) throw new Error('un tri attendu');
    const after = cards.map((c) => ({ ...c, rank: first.cards.find((x) => x.itemId === c.id)!.rank }));
    const second = planSort(after, 'title');
    expect(second).toMatchObject({ ok: true, same: true, cards: [] });
  });
  it('500 cartes : rangs distincts et valides, aucun dépassement de longueur, même quand aucune n’a de rang', () => {
    const cards = Array.from({ length: SORT_MAX_CARDS }, (_, i) => card(`Carte ${SORT_MAX_CARDS - i}`, { rank: '' }));
    const plan = planSort(cards, 'title');
    if (!plan.ok || plan.same) throw new Error('un tri attendu');
    expect(new Set(plan.cards.map((c) => c.rank)).size).toBe(SORT_MAX_CARDS);
    expect(plan.cards.every((c) => isValidRank(c.rank))).toBe(true);
    expect(Math.max(...plan.cards.map((c) => c.rank.length))).toBeLessThan(20);
    expect(planSort([...cards, card('x')], 'title')).toMatchObject({ ok: false });
    expect(planSort([], 'title')).toMatchObject({ ok: false });
  });
  it('un rang de départ de 128 signes : la phrase de dépassement, rien à envoyer', () => {
    const cards = [card('b', { rank: 'y'.repeat(128) }), card('a', { rank: 'z'.repeat(128) }), card('c', { rank: '' })];
    const plan = planSort(cards, 'title');
    expect(plan.ok).toBe(false);
    expect(!plan.ok && plan.message).toMatch(/réorganisée trop de fois/);
  });
});

describe('T6b — annuler', () => {
  const before = [
    { itemId: 'a', rank: 'B' },
    { itemId: 'b', rank: 'D' },
    { itemId: 'c', rank: 'F' },
  ];
  it('rend les anciens rangs quand ils sont distincts et que personne n’en porte un identique', () => {
    expect(planRestore(before, [{ id: 'a', rank: 'F' }, { id: 'b', rank: 'B' }, { id: 'c', rank: 'D' }])).toEqual({ ok: true, cards: before, skipped: 0 });
  });
  it('une carte partie (archivée, supprimée, déplacée) n’est pas remise et est comptée', () => {
    const plan = planRestore(before, [{ id: 'a', rank: 'F' }, { id: 'c', rank: 'B' }]);
    expect(plan).toEqual({ ok: true, cards: [{ itemId: 'a', rank: 'B' }, { itemId: 'c', rank: 'F' }], skipped: 1 });
  });
  it('une carte arrivée depuis le tri porte un ancien rang : des rangs sont ajoutés, ordre relatif conservé, aucun doublon', () => {
    const plan = planRestore(before, [{ id: 'a', rank: 'X' }, { id: 'b', rank: 'Y' }, { id: 'c', rank: 'Z' }, { id: 'new', rank: 'D' }]);
    if (!plan.ok) throw new Error('un plan attendu');
    const ranks = plan.cards.map((c) => c.rank);
    expect(plan.cards.map((c) => c.itemId)).toEqual(['a', 'b', 'c']);
    expect(new Set([...ranks, 'D']).size).toBe(4);
    expect([...ranks].sort(compareRank)).toEqual(ranks);
  });
  it('une carte qui n’avait pas de rang en reçoit un ; plus aucune carte à remettre : un refus dit', () => {
    const plan = planRestore([{ itemId: 'a', rank: '' }, { itemId: 'b', rank: 'D' }], [{ id: 'a' }, { id: 'b', rank: 'D' }]);
    if (!plan.ok) throw new Error('un plan attendu');
    expect(plan.cards.every((c) => isValidRank(c.rank))).toBe(true);
    expect(planRestore(before, [{ id: 'z' }])).toMatchObject({ ok: false });
  });
});

describe('T6b — Journal', () => {
  it('le résumé cite le nom de la colonne (coupé, idempotent) et le critère, jamais un titre ni un nombre', () => {
    expect(columnSortedSummary('À faire', 'title')).toBe('Colonne « À faire » triée par titre');
    expect(columnSortedSummary('À faire', 'due')).toBe('Colonne « À faire » triée par échéance');
    expect(columnSortedSummary('À faire', 'newest')).toBe('Colonne « À faire » triée par date de création, la plus récente d’abord');
    expect(columnSortedSummary('À faire', 'oldest')).toBe('Colonne « À faire » triée par date de création, la plus ancienne d’abord');
    expect(columnSortedSummary('À faire', 'restore')).toBe('Colonne « À faire » : ordre d’avant rétabli');
    const long = 'é'.repeat(80);
    const once = columnSortedSummary(long, 'title');
    expect(once.length).toBeLessThan(120);
    for (const k of ['title', 'due', 'newest', 'oldest', 'restore'] as const) expect(columnSortedSummary('Colonne 12', k)).not.toMatch(/\d+ cartes?/);
  });
});
