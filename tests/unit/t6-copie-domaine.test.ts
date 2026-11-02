/**
 * T6c (UC-16, UC-42) : les règles pures de la copie d'une colonne (`board-arrange.ts`) — nom « Copie de X » coupé à 60 signes de façon
 * idempotente, rang juste à droite de la source (archivées comprises), plafond de 30 colonnes, bornes de « la colonne avec ses cartes »
 * (celles de T5, `COPY_MAX_CARDS`), rangs des cartes copiées, résumé du Journal. Aucun accès à la base.
 */
import { describe, expect, it } from 'vitest';
import { BOARD_LABEL_MAX, compareFreeColumns, cutColumnName, type FreeColumn } from '../../src/core/domain/board';
import { COPY_NAME_PREFIX, COPY_WITH_CARDS_EMPTY, columnCopiedSummary, copyCardRanks, copyColumnName, copyColumnProblem, copyWithCardsProblem, rankAfterSource } from '../../src/core/domain/board-arrange';
import { COPY_MAX_CARDS } from '../../src/core/domain/board-selection';
import { compareRank, isValidRank } from '../../src/core/domain/rank';

describe('T6c — nom de la copie', () => {
  it('« Copie de X » ; coupé à 60 signes au plus', () => {
    expect(copyColumnName('À faire')).toBe('Copie de À faire');
    expect(COPY_NAME_PREFIX).toBe('Copie de ');
    expect(copyColumnName('x'.repeat(100)).length).toBeLessThanOrEqual(BOARD_LABEL_MAX);
    expect(copyColumnName('x'.repeat(100)).startsWith('Copie de xxx')).toBe(true);
  });
  it('idempotent : cut(cut(x)) = cut(x), même avec des accents décomposés ou des signes hors plan de base', () => {
    for (const name of ['é'.repeat(80), `${'x'.repeat(48)}😀😀😀`, `${'x'.repeat(50)}éééé`, ' ' + 'a b '.repeat(30), 'court']) {
      const once = copyColumnName(name);
      expect(cutColumnName(once)).toBe(once);
      expect(once.length).toBeLessThanOrEqual(BOARD_LABEL_MAX);
      expect(once).not.toMatch(/[\uD800-\uDBFF]$/);
      expect(once).toBe(once.trim());
    }
  });
});

describe('T6c — rang et plafond', () => {
  const cols = (...ranks: string[]): FreeColumn[] => ranks.map((r, i) => ({ id: `c${i}`, label: `C${i}`, rank: r }));
  it('juste à droite de la source, une archivée intercalée comprise', () => {
    const all = cols('0000000A', '0000000B', '0000000C');
    const r = rankAfterSource(all, 'c0');
    if (!r.ok) throw new Error(r.message);
    const after = [...all, { id: 'new', label: 'Copie', rank: r.rank }].sort(compareFreeColumns).map((c) => c.id);
    expect(after).toEqual(['c0', 'new', 'c1', 'c2']);
    const last = rankAfterSource(all, 'c2');
    if (!last.ok) throw new Error(last.message);
    expect(compareRank(last.rank, '0000000C')).toBeGreaterThan(0);
  });
  it('source inconnue ou dépassement de longueur : la phrase, rien d’envoyé', () => {
    expect(rankAfterSource(cols('A'), 'inconnue')).toMatchObject({ ok: false });
    const long = [{ id: 'a', label: 'A', rank: 'z'.repeat(128) }, { id: 'b', label: 'B', rank: 'z'.repeat(128) }];
    const r = rankAfterSource(long, 'a');
    expect(r.ok === true ? isValidRank(r.rank) : r.message.length > 0).toBe(true);
  });
  it('30 colonnes (archivées comprises) : la 31e est refusée', () => {
    expect(copyColumnProblem(29)).toBeNull();
    expect(copyColumnProblem(30)).toBe('Un tableau compte 30 colonnes au plus.');
  });
});

describe('T6c — « La colonne avec ses cartes »', () => {
  it('possible de 1 carte à la borne de T5 ; au-delà, inactive avec sa raison ; aucune carte, inactive avec sa raison', () => {
    expect(COPY_MAX_CARDS).toBe(25);
    expect(copyWithCardsProblem(1, COPY_MAX_CARDS)).toBeNull();
    expect(copyWithCardsProblem(COPY_MAX_CARDS, COPY_MAX_CARDS)).toBeNull();
    expect(copyWithCardsProblem(COPY_MAX_CARDS + 1, COPY_MAX_CARDS)).toEqual({ reason: 'Cette colonne a plus de 25 cartes : la copie de cartes en compte 25 au plus.' });
    expect(copyWithCardsProblem(0, COPY_MAX_CARDS)).toEqual({ reason: COPY_WITH_CARDS_EMPTY });
  });
  it('rangs des copies : ceux des originaux quand ils sont distincts, sinon des rangs ajoutés ; toujours dans l’ordre', () => {
    const reuse = copyCardRanks([{ id: 'a', rank: 'B1' }, { id: 'b', rank: 'B2' }, { id: 'c', rank: 'B3' }]);
    expect([...reuse.values()]).toEqual(['B1', 'B2', 'B3']);
    const mixed = copyCardRanks([{ id: 'a', rank: 'B1' }, { id: 'b' }, { id: 'c', rank: 'B1' }, { id: 'd', rank: '' }]);
    const ranks = [...mixed.values()];
    expect(new Set(ranks).size).toBe(4);
    expect(ranks.every(isValidRank)).toBe(true);
    expect([...ranks].sort(compareRank)).toEqual(ranks);
    expect([...mixed.keys()]).toEqual(['a', 'b', 'c', 'd']);
  });
});

describe('T6c — Journal', () => {
  it('cite le nom de la source et celui de la copie, jamais un nombre de cartes', () => {
    expect(columnCopiedSummary('À faire', 'Copie de À faire')).toBe('Colonne « À faire » copiée sous le nom « Copie de À faire »');
    expect(columnCopiedSummary('A', 'B')).not.toMatch(/\d+ cartes?/);
  });
});
