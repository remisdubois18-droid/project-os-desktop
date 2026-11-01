/**
 * T5a, étape 1 — règles pures `board-selection.ts` et `card-copy.ts` (UC-16, UC-37). Aucun accès à la base, aucun `.tsx`.
 * Essai écrit dans la même passe que le code (écart à la règle « essais d'abord », dit au journal de la fiche).
 */
import { describe, expect, it } from 'vitest';
import { ARCHIVE_MAX_CARDS } from '../../src/core/domain/board-archive';
import { COPY_MAX_CARDS, orderSelection, planMoveCards, pruneSelection, validateSelection } from '../../src/core/domain/board-selection';
import { copyRecipe, planCopyRanks } from '../../src/core/domain/card-copy';
import { compareRank } from '../../src/core/domain/rank';
import type { ObjectTypeDef } from '../../src/core/contracts/method';

const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const col = (name: string, cards: [number, string?][]) => ({ id: name, cards: cards.map(([n, rank]) => ({ id: id(n), rank })) });

describe('validateSelection', () => {
  it('liste vide, doublon, 501 cartes, forme hostile : refusées ; une liste correcte : valide', () => {
    expect(validateSelection([])).toMatch(/Aucune carte choisie/);
    expect(validateSelection([id(1), id(1)])).toMatch(/deux fois/);
    expect(validateSelection(Array.from({ length: ARCHIVE_MAX_CARDS + 1 }, (_, i) => id(i + 1)))).toMatch(/pas plus de 500/);
    expect(validateSelection(['', '__proto__'])).toMatch(/pas reconnue/);
    expect(validateSelection([id(1), id(2)])).toBeNull();
    expect(validateSelection(Array.from({ length: ARCHIVE_MAX_CARDS }, (_, i) => id(i + 1)))).toBeNull();
    expect(COPY_MAX_CARDS).toBe(25);
  });
});

describe('pruneSelection et orderSelection', () => {
  it('garde, dans l’ordre d’affichage, les cartes encore affichées ; une carte masquée ou disparue sort du choix', () => {
    expect(pruneSelection([id(3), id(1), id(9)], [id(1), id(2), id(3)])).toEqual([id(1), id(3)]);
    expect(pruneSelection([id(3)], [])).toEqual([]);
    expect(pruneSelection([], [id(1)])).toEqual([]);
  });
  it('ordre de l’écran : colonne par colonne, rang par rang ; une carte inconnue est ignorée', () => {
    const columns = [col('a', [[1, 'A'], [2, 'B']]), col('b', [[3, 'A'], [4, 'B']])];
    expect(orderSelection(columns, [id(4), id(2), id(3), id(99)])).toEqual([id(2), id(3), id(4)]);
  });
});

describe('planMoveCards', () => {
  const columns = [col('a', [[1, 'a1'], [2, 'a2'], [3, 'a3']]), col('b', [[4, 'b1'], [5, 'b2']]), col('c', [])];
  it('cartes de deux colonnes vers une troisième sans carte : rangs absolus croissants, ordre de l’écran, anciens couples pour « Annuler »', () => {
    const plan = planMoveCards(columns, [id(4), id(1), id(3)], 'c')!;
    expect(plan.moves.map((m) => m.itemId)).toEqual([id(1), id(3), id(4)]);
    expect(plan.moves.every((m) => m.columnId === 'c')).toBe(true);
    const ranks = plan.moves.map((m) => m.rank);
    expect([...ranks].sort(compareRank)).toEqual(ranks);
    expect(new Set(ranks).size).toBe(3);
    expect(plan.undo).toEqual([
      { itemId: id(1), columnId: 'a', rank: 'a1' },
      { itemId: id(3), columnId: 'a', rank: 'a3' },
      { itemId: id(4), columnId: 'b', rank: 'b1' },
    ]);
  });
  it('vers une colonne qui a des cartes : à la suite de son dernier rang, y compris cartes masquées (l’état entier est reçu)', () => {
    const plan = planMoveCards(columns, [id(1)], 'b')!;
    expect(compareRank(plan.moves[0]!.rank, 'b2')).toBeGreaterThan(0);
  });
  it('une carte choisie déjà dans la colonne d’arrivée est déplacée à la fin comme les autres', () => {
    const plan = planMoveCards(columns, [id(4)], 'b')!;
    expect(compareRank(plan.moves[0]!.rank, 'b2')).toBeGreaterThan(0);
    expect(plan.undo[0]).toEqual({ itemId: id(4), columnId: 'b', rank: 'b1' });
  });
  it('colonne inconnue ou aucune carte trouvée : null', () => {
    expect(planMoveCards(columns, [id(1)], 'zz')).toBeNull();
    expect(planMoveCards(columns, [id(99)], 'c')).toBeNull();
    expect(planMoveCards(columns, [], 'c')).toBeNull();
  });
  it('une carte sans rang d’origine : « Annuler » rend sa colonne et lui garde le rang reçu', () => {
    const plan = planMoveCards([col('a', [[1]]), col('c', [])], [id(1)], 'c')!;
    expect(plan.undo[0]).toEqual({ itemId: id(1), columnId: 'a', rank: plan.moves[0]!.rank });
  });
});

const type = (traits: string[]): ObjectTypeDef =>
  ({
    key: 'action', label: 'Action', pluralLabel: 'Actions', refPrefix: 'A', traits,
    fields: [
      { key: 'description', label: 'Description', type: 'longtext' },
      { key: 'owner', label: 'Responsable', type: 'person' },
      { key: 'total', label: 'Total', type: 'number', formula: { kind: 'literal', value: 1 } },
      { key: 'urgent', label: 'Urgent', type: 'boolean' },
    ],
  }) as unknown as ObjectTypeDef;

describe('copyRecipe', () => {
  const item = { typeKey: 'action', title: 'x'.repeat(500), fields: { description: 'Texte', owner: null, total: 5, urgent: false, inconnu: 'z' } };
  it('titre identique même de 500 signes ; champ calculé, vide et inconnu écartés ; faux gardé', () => {
    const r = copyRecipe(item, type(['action']), ['Urgent', 'Urgent', 'Bas'], ['a', 'b']);
    expect(r.title).toBe(item.title);
    expect(r.fields).toEqual({ description: 'Texte', urgent: false });
    expect(r.labelNames).toEqual(['Urgent', 'Bas']);
    expect(r.entries).toEqual(['a', 'b']);
    expect(copyRecipe(item, type(['action']), [], [])).toMatchObject({ labelNames: [], entries: [] });
  });
  it('type sans le trait action : pas de liste à cocher', () => {
    expect(copyRecipe(item, type([]), [], ['a']).entries).toEqual([]);
  });
  it('ne partage pas ses tableaux avec la carte d’origine', () => {
    const tags = { typeKey: 'action', title: 't', fields: { description: ['a'] as unknown as string } };
    const r = copyRecipe(tags, type([]), [], []);
    expect(r.fields.description).toEqual(['a']);
    expect(r.fields.description).not.toBe(tags.fields.description);
  });
});

describe('planCopyRanks', () => {
  it('la copie se range juste sous son original', () => {
    const column = [{ id: 'x', rank: 'B' }, { id: 'y', rank: 'D' }, { id: 'z', rank: 'F' }];
    const r = planCopyRanks(column, ['x'])!.get('x')!;
    expect(compareRank('B', r)).toBeLessThan(0);
    expect(compareRank(r, 'D')).toBeLessThan(0);
  });
  it('colonne à une carte et original en dernier : après lui', () => {
    expect(compareRank('B', planCopyRanks([{ id: 'x', rank: 'B' }], ['x']).get('x')!)).toBeLessThan(0);
    const last = planCopyRanks([{ id: 'x', rank: 'B' }, { id: 'y', rank: 'D' }], ['y']).get('y')!;
    expect(compareRank('D', last)).toBeLessThan(0);
  });
  it('plusieurs originaux voisins : chaque copie sous son original, rangs distincts et dans l’ordre', () => {
    const column = [{ id: 'x', rank: 'B' }, { id: 'y', rank: 'C' }];
    const m = planCopyRanks(column, ['x', 'y']);
    const rx = m.get('x')!;
    const ry = m.get('y')!;
    expect(compareRank('B', rx)).toBeLessThan(0);
    expect(compareRank(rx, 'C')).toBeLessThan(0);
    expect(compareRank('C', ry)).toBeLessThan(0);
  });
  it('cartes masquées : la colonne entière est reçue, la copie tient entre l’original et la carte suivante, masquée ou non', () => {
    const column = [{ id: 'x', rank: 'B' }, { id: 'cachee', rank: 'BM' }, { id: 'y', rank: 'D' }];
    const r = planCopyRanks(column, ['x']).get('x')!;
    expect(compareRank('B', r)).toBeLessThan(0);
    expect(compareRank(r, 'BM')).toBeLessThan(0);
  });
  it('original sans rang ou inconnu : null (la copie reste à la fin)', () => {
    expect(planCopyRanks([{ id: 'x' }], ['x']).get('x')).toBeNull();
    expect(planCopyRanks([{ id: 'x', rank: 'B' }], ['absent']).get('absent')).toBeNull();
  });
  it('clé trop longue : null, jamais une exception', () => {
    const long = 'z'.repeat(128);
    expect(planCopyRanks([{ id: 'x', rank: long }], ['x']).get('x')).toBeNull();
  });
});
