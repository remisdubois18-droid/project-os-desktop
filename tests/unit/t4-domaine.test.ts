/**
 * T4a : règle pure de l'archive d'une carte (`board-archive.ts`, UC-16, UC-37, UC-42). Aucun accès à la base ni à l'écran, aucun `.tsx`.
 * Essai écrit dans la même passe que le code (écart à la règle « essais d'abord », dit au journal de la fiche).
 */
import { describe, expect, it } from 'vitest';
import { freeBoardColumns } from '../../src/core/domain/board';
import {
  ARCHIVE_MAX_CARDS,
  cardArchivedSummary,
  cardRestoredSummary,
  hiddenCardIds,
  restoreTarget,
  validateArchiveCards,
  withoutArchived,
} from '../../src/core/domain/board-archive';
import { newId } from '../../src/core/domain/ids';

const ids = (n: number) => Array.from({ length: n }, () => newId());

describe('T4a : carte archivée (une définition, un endroit)', () => {
  it('une carte est masquée si elle a sa ligne ; une carte sans rangement, une carte rangée dans une colonne disparue le sont aussi', () => {
    const [a, b, c] = ids(3) as [string, string, string];
    const archive = [{ itemId: a }, { itemId: c }];
    const hidden = hiddenCardIds(archive);
    expect(hidden.has(a)).toBe(true);
    expect(hidden.has(b)).toBe(false);
    expect(hidden.has(c)).toBe(true);
    // La définition ne dépend ni du rangement ni de l'existence de la colonne.
    expect(withoutArchived([{ id: a }, { id: b }, { id: c }], hidden).map((i) => i.id)).toEqual([b]);
  });

  it('sans archive, la liste est rendue telle quelle (copie, même ordre)', () => {
    const list = [{ id: 'x' }, { id: 'y' }];
    const out = withoutArchived(list, new Set());
    expect(out).toEqual(list);
    expect(out).not.toBe(list);
  });

  it('`freeBoardColumns` n’est pas modifiée : la règle de T4a ne change pas le calcul des colonnes', () => {
    const cols = [{ id: 'c1', label: 'A', rank: '1' }, { id: 'c2', label: 'B', rank: '2' }];
    const cards = [{ id: 'k1', typeKey: 'action' }, { id: 'k2', typeKey: 'action' }];
    expect(freeBoardColumns(cols, cards, [{ itemId: 'k2', columnId: 'gone' }]).columns.map((c) => c.cardIds)).toEqual([['k1', 'k2'], []]);
  });
});

describe('T4a : liste de cartes d’une opération', () => {
  it('1 à 500 cartes de la forme d’un identifiant, sans doublon', () => {
    expect(validateArchiveCards(ids(1))).toBeNull();
    expect(validateArchiveCards(ids(ARCHIVE_MAX_CARDS))).toBeNull();
  });
  it('liste vide, 501 cartes, doublon, formes hostiles : refusées avec une phrase', () => {
    expect(validateArchiveCards([])).toMatch(/Aucune carte/);
    expect(validateArchiveCards(ids(ARCHIVE_MAX_CARDS + 1))).toMatch(/500/);
    const [a] = ids(1) as [string];
    expect(validateArchiveCards([a, a])).toMatch(/deux fois/);
    for (const bad of ['', '__proto__', '../x', 'x'.repeat(10_000), 'a\u0000b']) expect(validateArchiveCards([a, bad]), JSON.stringify(bad).slice(0, 20)).toMatch(/pas reconnue/);
  });
});

describe('T4a : colonne d’arrivée d’une carte restaurée (P5)', () => {
  const cols = [{ id: 'c1', label: 'À faire' }, { id: 'c2', label: 'Fait' }];
  it('rangée dans une colonne qui existe : à sa place, rien à écrire', () => {
    expect(restoreTarget('c2', cols)).toEqual({ columnId: null, fellBack: false, label: 'Fait' });
  });
  it('sans rangement : déjà dans la première colonne, rien à écrire', () => {
    expect(restoreTarget(null, cols)).toEqual({ columnId: null, fellBack: false, label: 'À faire' });
  });
  it('rangée dans une colonne disparue : la première colonne, et l’écran le dit', () => {
    expect(restoreTarget('gone', cols)).toEqual({ columnId: 'c1', fellBack: true, label: 'À faire' });
  });
  it('sans colonne : rien à écrire', () => {
    expect(restoreTarget('gone', [])).toEqual({ columnId: null, fellBack: false, label: null });
  });
});

describe('T4a : résumés du Journal', () => {
  it('la référence seulement : aucun titre, aucun nombre', () => {
    expect(cardArchivedSummary('ACT-12')).toBe('ACT-12 archivée du tableau');
    expect(cardRestoredSummary('ACT-12')).toBe('ACT-12 restaurée sur le tableau');
  });
});
