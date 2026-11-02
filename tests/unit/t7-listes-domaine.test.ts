/** T7a, étape 1 : règles pures des listes à cocher (src/core/domain/checklist-lists.ts). Aucune lecture du jour. */
import { describe, expect, it } from 'vitest';
import {
  CHECKLIST_LIST_TITLE_MAX,
  CHECKLIST_MAX_LISTS,
  defaultListId,
  groupEntriesByList,
  normalizeListTitle,
  progressBadge,
  progressOf,
  sumProgress,
} from '../../src/core/domain/checklist-lists';
import { UUID_PATTERN } from '../../src/core/domain/ids';
import { CHECKLIST_MAX_ENTRIES } from '../../src/core/contracts/api/checklists';

describe('T7a : bornes', () => {
  it('20 listes, 100 signes de titre, 200 cases par carte', () => {
    expect(CHECKLIST_MAX_LISTS).toBe(20);
    expect(CHECKLIST_LIST_TITLE_MAX).toBe(100);
    expect(CHECKLIST_MAX_ENTRIES).toBe(200);
  });
});

describe('T7a : titre de liste', () => {
  it('retire les blancs de bord', () => {
    expect(normalizeListTitle('  Avant la réunion  ')).toEqual({ ok: true, title: 'Avant la réunion' });
  });
  it('refuse le vide, le contrôle et le trop long — jamais coupé', () => {
    expect(normalizeListTitle('   ')).toMatchObject({ ok: false });
    expect(normalizeListTitle('a\u0000b')).toMatchObject({ ok: false });
    expect(normalizeListTitle('a\nb')).toMatchObject({ ok: false });
    expect(normalizeListTitle('x'.repeat(100))).toMatchObject({ ok: true });
    const long = normalizeListTitle('x'.repeat(101));
    expect(long).toMatchObject({ ok: false });
    expect(JSON.stringify(long)).not.toContain('xxxxxxxx');
  });
});

describe('T7a : regroupement et progression', () => {
  const lists = [{ id: 'l1' }, { id: 'l2' }];
  const entries = [
    { listId: 'l2', done: true },
    { listId: 'l1', done: false },
    { listId: 'l2', done: false },
    { listId: 'inconnue', done: true },
  ];
  it('range les cases par liste, dans l’ordre des listes ; une liste inconnue est écartée', () => {
    const g = groupEntriesByList(lists, entries);
    expect(g.map((x) => x.entries.length)).toEqual([1, 2]);
    expect(g[1]!.entries.map((e) => e.done)).toEqual([true, false]);
  });
  it('progression d’une liste et de la carte ; aucune case = aucune progression (ni « 0/0 » ni division)', () => {
    expect(progressOf([])).toEqual({ done: 0, total: 0 });
    expect(sumProgress([])).toBeNull();
    expect(sumProgress([{ done: 0, total: 0 }])).toBeNull();
    expect(sumProgress([{ done: 1, total: 2 }, { done: 1, total: 3 }])).toEqual({ done: 2, total: 5 });
    expect(progressBadge(2, 5)).toBe('Cases 2/5');
    expect(progressBadge(0, 0)).toBeNull();
  });
});

describe('T7a : identifiant déterministe de la liste d’une carte', () => {
  const card = (n: number) => `0192${String(n).padStart(4, '0')}-0000-7000-8000-${String(n * 7919).padStart(12, '0')}`;
  it('même carte, même identifiant ; forme ordinaire ; jamais égal à la carte', () => {
    expect(defaultListId(card(1))).toBe(defaultListId(card(1)));
    expect(defaultListId(card(1))).toMatch(UUID_PATTERN);
    expect(defaultListId(card(1))).not.toBe(card(1));
  });
  it('deux cartes, deux identifiants (milliers de cartes, aucune collision, aucune égale à une carte)', () => {
    const seen = new Set<string>();
    const cards = new Set<string>();
    for (let i = 0; i < 5000; i++) {
      const c = card(i);
      cards.add(c);
      seen.add(defaultListId(c));
    }
    expect(seen.size).toBe(5000);
    for (const id of seen) expect(cards.has(id)).toBe(false);
  });
});
