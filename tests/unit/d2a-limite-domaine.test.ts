/**
 * D2a, étape 6 (UC-37, UC-42) : noyau pur de la limite de cartes d'une colonne (`src/core/domain/board-limits.ts`). État d'une
 * colonne (aucune, en dessous, atteinte, dépassée), valeurs admises (1 à 999), « ajouter une carte ferait-il atteindre ou
 * dépasser ? », phrases (pluriels par `plural` du noyau). Aucune importation hors du noyau. Une limite ne bloque rien : ce
 * fichier ne décide jamais de refuser un geste, il dit seulement où l'on en est.
 */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  BOARD_LIMIT_MAX,
  BOARD_LIMIT_MIN,
  addWouldExceed,
  confirmSentence,
  limitAnnouncement,
  limitClearedSummary,
  limitHeader,
  limitProblem,
  limitSetSummary,
  limitState,
  reachedByAdding,
} from '../../src/core/domain/board-limits';

const INTERNAL = /(?<![\p{L}\p{N}])(?:workflows?|transitions?|rangs?|revs?|clés?|identifiants?|builtin|wip|tags?|badges?|labels?)(?![\p{L}\p{N}])|\(s\)|[0-9a-f]{8}-[0-9a-f]{4}-/iu;

describe('état d’une colonne', () => {
  it('aucune limite : « aucune », quel que soit le nombre de cartes', () => {
    for (const n of [0, 1, 50]) expect(limitState(n, null)).toBe('none');
  });
  it('limite 5 : 0, 1 et 4 cartes en dessous, 5 atteinte, 6 dépassée', () => {
    expect([0, 1, 4].map((n) => limitState(n, 5))).toEqual(['below', 'below', 'below']);
    expect(limitState(5, 5)).toBe('reached');
    expect(limitState(6, 5)).toBe('exceeded');
    expect(limitState(40, 5)).toBe('exceeded');
  });
  it('limites extrêmes : 1 (atteinte dès la première carte) et 999', () => {
    expect([limitState(0, 1), limitState(1, 1), limitState(2, 1)]).toEqual(['below', 'reached', 'exceeded']);
    expect([limitState(998, 999), limitState(999, 999), limitState(1000, 999)]).toEqual(['below', 'reached', 'exceeded']);
  });
});

describe('valeurs admises', () => {
  it('de 1 à 999, entières', () => {
    expect([BOARD_LIMIT_MIN, BOARD_LIMIT_MAX]).toEqual([1, 999]);
    for (const n of [1, 2, 10, 999]) expect(limitProblem(n)).toBeNull();
  });
  it('refusées en français : 0, 1000, 2,5, texte, négatif, absent', () => {
    for (const bad of [0, 1000, 2.5, -3, '5', NaN, Infinity, undefined]) expect(limitProblem(bad), String(bad)).toBe('La limite est un nombre entier de 1 à 999.');
  });
});

describe('« ajouter une carte ferait-il atteindre ou dépasser ? »', () => {
  it('colonne à sa limite ou au-delà : ajouter une carte venue d’ailleurs la dépasse (confirmation)', () => {
    expect(addWouldExceed(5, 5, false)).toBe(true);
    expect(addWouldExceed(6, 5, false)).toBe(true);
  });
  it('colonne en dessous de sa limite ou sans limite : aucune confirmation', () => {
    expect(addWouldExceed(4, 5, false)).toBe(false);
    expect(addWouldExceed(0, null, false)).toBe(false);
    expect(addWouldExceed(40, null, false)).toBe(false);
  });
  it('une carte déjà dans la colonne : jamais', () => {
    expect(addWouldExceed(5, 5, true)).toBe(false);
    expect(addWouldExceed(6, 5, true)).toBe(false);
    expect(reachedByAdding(4, 5, true)).toBeNull();
  });
  it('le geste fait atteindre ou dépasser la limite : l’annonce dit lequel', () => {
    expect(reachedByAdding(3, 5, false)).toBeNull();
    expect(reachedByAdding(4, 5, false)).toBe('reached');
    expect(reachedByAdding(5, 5, false)).toBe('exceeded');
    expect(reachedByAdding(9, null, false)).toBeNull();
  });
});

describe('phrases (français clair, aucun mot interne, pluriels par `plural`)', () => {
  it('en-tête de colonne : « 3 cartes sur 5 », « 5 cartes sur 5 : limite atteinte », « 6 cartes sur 5 : limite dépassée »', () => {
    expect(limitHeader(3, 5)).toBe('3 cartes sur 5');
    expect(limitHeader(1, 5)).toBe('1 carte sur 5');
    expect(limitHeader(5, 5)).toBe('5 cartes sur 5 : limite atteinte');
    expect(limitHeader(6, 5)).toBe('6 cartes sur 5 : limite dépassée');
    expect(limitHeader(1, 1)).toBe('1 carte sur 1 : limite atteinte');
  });
  it('annonce du tableau quand un geste fait atteindre ou dépasser', () => {
    expect(limitAnnouncement('En cours', 5, 5)).toBe('« En cours » a atteint sa limite : 5 cartes sur 5.');
    expect(limitAnnouncement('En cours', 6, 5)).toBe('« En cours » dépasse sa limite : 6 cartes sur 5.');
  });
  it('confirmation avant d’ajouter', () => {
    expect(confirmSentence('En cours', 5, 5, 'A-7')).toBe('La colonne « En cours » a déjà atteint sa limite (5 cartes sur 5). Placer quand même A-7 ici ?');
    expect(confirmSentence('En cours', 6, 5, 'A-7')).toBe('La colonne « En cours » dépasse déjà sa limite (6 cartes sur 5). Placer quand même A-7 ici ?');
  });
  it('Journal : l’ancienne et la nouvelle valeur sont dans la phrase', () => {
    expect(limitSetSummary('En cours', null, 5)).toBe('Limite de « En cours » : 5 cartes (aucune avant)');
    expect(limitSetSummary('En cours', null, 1)).toBe('Limite de « En cours » : 1 carte (aucune avant)');
    expect(limitSetSummary('En cours', 3, 5)).toBe('Limite de « En cours » : de 3 à 5 cartes');
    expect(limitSetSummary('En cours', 5, 1)).toBe('Limite de « En cours » : de 5 à 1 carte');
    expect(limitClearedSummary('En cours', 5)).toBe('Limite de « En cours » retirée (c’était 5 cartes)');
    expect(limitClearedSummary('En cours', 1)).toBe('Limite de « En cours » retirée (c’était 1 carte)');
  });
  it('aucun mot interne', () => {
    const all = [limitHeader(3, 5), limitHeader(5, 5), limitHeader(6, 5), limitAnnouncement('X', 5, 5), limitAnnouncement('X', 6, 5), confirmSentence('X', 5, 5, 'A-1'), confirmSentence('X', 6, 5, 'A-1'), limitSetSummary('X', null, 5), limitSetSummary('X', 3, 5), limitClearedSummary('X', 5), limitProblem(0) ?? ''];
    for (const p of all) expect(p, p).not.toMatch(INTERNAL);
    for (const p of all) expect(p, p).not.toMatch(/\(s\)/);
  });
});

describe('forme du fichier', () => {
  const src = readFileSync(new URL('../../src/core/domain/board-limits.ts', import.meta.url), 'utf8');
  it('n’importe rien hors du noyau et réutilise `plural` de `text.ts` : aucune copie locale', () => {
    for (const m of src.matchAll(/from '([^']+)'/g)) expect(m[1]!.startsWith('./') || m[1]!.startsWith('../contracts')).toBe(true);
    expect(src).not.toMatch(/renderer|backend/);
    expect(src).toMatch(/import \{[^}]*plural[^}]*\} from '\.\/text'/);
    expect(src).not.toMatch(/(const|function)\s+plural\b/);
  });
  it('aucune décision de refus : le fichier ne lève jamais d’erreur', () => {
    expect(src).not.toMatch(/\bthrow\b/);
  });
});
