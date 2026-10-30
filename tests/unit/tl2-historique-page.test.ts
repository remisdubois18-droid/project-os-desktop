/**
 * TL2, étape 5 : calcul pur de la page d'historique (`src/core/domain/history-page.ts`) — curseur, fusion sans doublon ni trou,
 * « il en reste peut-être » (page pleine) ou fin exacte (page courte) **seulement** pour un compte qui lit tout le projet ; pour tout
 * autre compte (lecture partielle) ou une copie, jamais « fin » ni relecture plus ancienne.
 */
import { describe, expect, it } from 'vitest';
import { HISTORY_PAGE, endState, historyMode, mergeOlder, oldestSeq } from '../../src/core/domain/history-page';

const ev = (seq: number) => ({ seq });

describe('mode de l’historique', () => {
  it('lit tout le projet : serveur ; lecture partielle, refusée ou pas encore lue : local ; copie : aucun', () => {
    expect(historyMode({ copy: false, permission: 'yes' })).toBe('server');
    expect(historyMode({ copy: false, permission: 'partial' })).toBe('local');
    expect(historyMode({ copy: false, permission: 'no' })).toBe('local');
    expect(historyMode({ copy: false, permission: null })).toBe('local');
    expect(historyMode({ copy: true, permission: 'yes' })).toBe('none');
  });
});

describe('curseur et fusion', () => {
  it('le plus petit numéro d’ordre déjà affiché, sinon rien', () => {
    expect(oldestSeq([ev(30), ev(12), ev(20)])).toBe(12);
    expect(oldestSeq([])).toBeNull();
  });
  it('fusionne la page plus ancienne sans doublon ni trou, du plus récent au plus ancien', () => {
    const merged = mergeOlder([ev(30), ev(29), ev(28)], [ev(28), ev(27), ev(26)]);
    expect(merged.map((e) => e.seq)).toEqual([30, 29, 28, 27, 26]);
    expect(mergeOlder([], [ev(3), ev(5)]).map((e) => e.seq)).toEqual([5, 3]);
  });
  it('enchaîner des pages par le curseur parcourt tout, une fois', () => {
    const all = Array.from({ length: 11 }, (_, i) => ev(11 - i));
    const page = (before: number | null, limit: number) => all.filter((e) => before === null || e.seq < before).slice(0, limit);
    let shown = page(null, 4);
    for (let guard = 0; guard < 10; guard++) {
      const cursor = oldestSeq(shown)!;
      const next = page(cursor, 4);
      if (next.length === 0) break;
      shown = mergeOlder(shown, next);
    }
    expect(shown.map((e) => e.seq)).toEqual(all.map((e) => e.seq));
  });
});

describe('fin de liste', () => {
  it('compte qui lit tout : page pleine = il en reste peut-être ; page courte = fin exacte', () => {
    expect(endState('server', HISTORY_PAGE)).toBe('more');
    expect(endState('server', HISTORY_PAGE - 1)).toBe('end');
    expect(endState('server', 0)).toBe('end');
  });
  it('autre compte ou copie : jamais « fin » ni « plus », même page vide ou pleine', () => {
    for (const mode of ['local', 'none'] as const) for (const n of [0, 10, HISTORY_PAGE]) expect(endState(mode, n)).toBe('unknown');
  });
});
