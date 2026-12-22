/**
 * D1A, écran 1/3 — fonctions pures de l'ordre des cartes du tableau (UC-16) : tri comme le noyau, index d'insertion d'après
 * le pointeur, rang à envoyer, dépôt à sa place, cibles du clavier, textes d'annonce.
 */
import { describe, expect, it } from 'vitest';
import { rankBetween, rankForNewItem } from '../../src/core/domain/rank';
import { announceEdge, announcePosition, KEYBOARD_HINT } from '../../src/renderer/features/projects/views/kanban-messages';
import { insertionIndex, orderColumn, planDrop, planKeyMove, verticalScrollStep, type Card } from '../../src/renderer/features/projects/views/kanban-order';

const T = 1_790_000_000_000;
const card = (n: number, rank?: string): Card => ({ id: `id${n}`, ref: `A-${n}`, typeKey: 'action', ...(rank === undefined ? { rank: rankForNewItem(T, n) } : rank === '' ? {} : { rank }) });
const refs = (cards: Card[]) => cards.map((c) => c.ref);

describe('orderColumn', () => {
  it('trie comme le noyau : rang, puis numéro de référence ; sans rang en dernier', () => {
    const cards = [card(3), card(1, ''), card(2), card(5, rankBetween(null, card(2).rank!)), card(4, '')];
    expect(refs(orderColumn(cards))).toEqual(['A-5', 'A-2', 'A-3', 'A-1', 'A-4']);
    // ne modifie pas l'entrée
    expect(refs(cards)).toEqual(['A-3', 'A-1', 'A-2', 'A-5', 'A-4']);
  });
});

describe('insertionIndex', () => {
  const boxes = [
    { id: 'id1', top: 0, bottom: 40 },
    { id: 'id2', top: 48, bottom: 88 },
    { id: 'id3', top: 96, bottom: 136 },
  ];
  it('compte les cartes dont le milieu est au-dessus du pointeur', () => {
    expect(insertionIndex(-5, boxes, null)).toBe(0);
    expect(insertionIndex(10, boxes, null)).toBe(0);
    expect(insertionIndex(25, boxes, null)).toBe(1);
    expect(insertionIndex(70, boxes, null)).toBe(2);
    expect(insertionIndex(120, boxes, null)).toBe(3);
    expect(insertionIndex(900, boxes, null)).toBe(3);
  });
  it('exclut la carte glissée et sait traiter une colonne vide', () => {
    expect(insertionIndex(70, boxes, 'id2')).toBe(1); // id1 seule au-dessus
    expect(insertionIndex(130, boxes, 'id3')).toBe(2);
    expect(insertionIndex(50, [], null)).toBe(0);
  });
});

describe('planDrop', () => {
  const col = [card(1), card(2), card(3), card(4)];
  it('dépôt dans une autre colonne : rang entre les voisines, position finale', () => {
    const other = [card(10), card(11)];
    const p = planDrop(other, card(1), 1);
    expect(p).toMatchObject({ noop: false, position: 2, total: 3 });
    expect(p.rank! > other[0]!.rank! && p.rank! < other[1]!.rank!).toBe(true);
    expect(planDrop(other, card(1), 0).rank! < other[0]!.rank!).toBe(true);
    expect(planDrop(other, card(1), 2)).toMatchObject({ position: 3, total: 3 });
    expect(planDrop(other, card(1), 2).rank! > other[1]!.rank!).toBe(true);
  });
  it('colonne d’arrivée vide : aucun rang n’est envoyé', () => {
    expect(planDrop([], card(1), 0)).toEqual({ rank: null, position: 1, total: 1, noop: false });
  });
  it('dépôt à sa place actuelle : aucune écriture', () => {
    expect(planDrop(col, col[1]!, 1)).toMatchObject({ noop: true, rank: null, position: 2 });
    expect(planDrop(col, col[0]!, 0).noop).toBe(true);
    expect(planDrop(col, col[3]!, 3).noop).toBe(true);
  });
  it('dépôt ailleurs dans la même colonne : nouveau rang, nouvelle position', () => {
    const up = planDrop(col, col[3]!, 0);
    expect(up).toMatchObject({ noop: false, position: 1, total: 4 });
    expect(up.rank! < col[0]!.rank!).toBe(true);
    const mid = planDrop(col, col[0]!, 2); // sans A-1 : A-2, A-3, A-4 → entre A-3 et A-4
    expect(mid).toMatchObject({ noop: false, position: 3, total: 4 });
    expect(mid.rank! > col[2]!.rank! && mid.rank! < col[3]!.rank!).toBe(true);
  });
  it('voisines de rang égal : la carte se place juste après le groupe égal', () => {
    const r = rankBetween(null, card(5).rank!);
    const equal = [{ ...card(1), rank: r }, { ...card(2), rank: r }, card(5)];
    const p = planDrop(equal, card(9, rankForNewItem(T, 9)), 1); // entre les deux cartes égales
    expect(p.rank! > r && p.rank! < card(5).rank!).toBe(true);
    expect(p.position).toBe(3); // après le groupe égal, avant A-5
  });
  it('cartes sans rang : posées après la dernière carte à rang', () => {
    const mixed = [card(1), card(2), card(7, ''), card(8, '')];
    const p = planDrop(mixed, card(9), 3); // entre les deux sans rang
    expect(p.rank! > mixed[1]!.rank!).toBe(true);
  });
});

describe('planKeyMove', () => {
  const columns = [
    { key: 'a_faire', cards: [card(1), card(2), card(3)] },
    { key: 'en_cours', cards: [card(4), card(5)] },
    { key: 'fait', cards: [] as Card[] },
  ];
  it('monter / descendre : un cran dans la colonne, rang entre les nouvelles voisines', () => {
    const up = planKeyMove(columns, 'id2', 'up');
    expect(up).toMatchObject({ kind: 'reorder', position: 1, total: 3 });
    if (up?.kind === 'reorder') expect(up.rank < columns[0]!.cards[0]!.rank!).toBe(true);
    const down = planKeyMove(columns, 'id2', 'down');
    expect(down).toMatchObject({ kind: 'reorder', position: 3, total: 3 });
    if (down?.kind === 'reorder') expect(down.rank > columns[0]!.cards[2]!.rank!).toBe(true);
  });
  it('butées : première / dernière carte, première / dernière colonne', () => {
    expect(planKeyMove(columns, 'id1', 'up')).toEqual({ kind: 'edge', edge: 'first' });
    expect(planKeyMove(columns, 'id3', 'down')).toEqual({ kind: 'edge', edge: 'last' });
    expect(planKeyMove(columns, 'id1', 'left')).toEqual({ kind: 'edge', edge: 'left' });
    expect(planKeyMove(columns, 'id4', 'right')).toMatchObject({ kind: 'transition', to: 'fait' });
    expect(planKeyMove([columns[0]!, columns[1]!], 'id5', 'right')).toEqual({ kind: 'edge', edge: 'right' });
  });
  it('colonne voisine : en bas, avec un rang après la dernière carte, aucun si elle est vide', () => {
    const right = planKeyMove(columns, 'id2', 'right');
    expect(right).toMatchObject({ kind: 'transition', to: 'en_cours', position: 3, total: 3 });
    if (right?.kind === 'transition') expect(right.rank! > columns[1]!.cards[1]!.rank!).toBe(true);
    const empty = planKeyMove(columns, 'id5', 'right');
    expect(empty).toEqual({ kind: 'transition', to: 'fait', rank: null, position: 1, total: 1 });
    expect(planKeyMove(columns, 'id5', 'left')).toMatchObject({ kind: 'transition', to: 'a_faire', position: 4, total: 4 });
  });
  it('carte inconnue : rien', () => {
    expect(planKeyMove(columns, 'inconnue', 'up')).toBeNull();
  });
});

describe('textes d’annonce', () => {
  it('position, butées et ligne d’aide, sans jargon', () => {
    expect(announcePosition('A-2', 2, 4, 'En cours')).toBe('A-2 est maintenant en position 2 sur 4 dans « En cours ».');
    expect(announceEdge('first', 'A-2', 'En cours')).toBe('A-2 est déjà la première carte de « En cours ».');
    expect(announceEdge('last', 'A-2', 'En cours')).toBe('A-2 est déjà la dernière carte de « En cours ».');
    expect(announceEdge('left', 'A-2', 'En cours')).toBe('A-2 est déjà dans la première colonne.');
    expect(announceEdge('right', 'A-2', 'En cours')).toBe('A-2 est déjà dans la dernière colonne.');
    expect(KEYBOARD_HINT).toBe('Au clavier : les flèches passent d’une carte à l’autre, Alt + flèches déplace la carte.');
    for (const t of [announcePosition('A-1', 1, 1, 'X'), KEYBOARD_HINT, announceEdge('first', 'A-1', 'X')]) expect(t).not.toMatch(/rang|workflow|transition|\(s\)/i);
  });
});

describe('verticalScrollStep', () => {
  it('défile près des bords, plus vite au ras du bord ; rien au milieu', () => {
    expect(verticalScrollStep(400, 0, 800)).toBe(0);
    expect(verticalScrollStep(770, 0, 800)).toBeGreaterThan(0);
    expect(verticalScrollStep(795, 0, 800)).toBeGreaterThan(verticalScrollStep(770, 0, 800));
    expect(verticalScrollStep(30, 0, 800)).toBeLessThan(0);
    expect(verticalScrollStep(2, 0, 800)).toBeLessThan(verticalScrollStep(30, 0, 800));
    // zone visible basse : la zone de bord ne dépasse jamais le quart de sa hauteur
    expect(verticalScrollStep(50, 0, 100)).toBe(0);
    expect(verticalScrollStep(45, 0, 800)).toBe(0); // hors de la zone de 40 px
  });
});
