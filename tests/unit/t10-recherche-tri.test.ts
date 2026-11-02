/** T10a étape 1 : classement et coupe (`search-rank.ts`). Pur : aucune horloge. */
import { describe, expect, it } from 'vitest';
import { cutPage, rankLines, scoreOf, SEARCH_SORTS, type FieldHits, type RankInput } from '../../src/core/domain/search-rank';
import { matchText, parseQuery } from '../../src/core/domain/search-text';

const line = (id: string, title: string, o: Partial<RankInput> & { texts?: Partial<Record<FieldHits['field'], string>> } = {}, words: string[] = ['plan']): RankInput => ({
  id,
  title,
  updatedAt: o.updatedAt ?? '2026-01-01T00:00:00.000Z',
  projectName: o.projectName ?? 'Projet',
  fields: Object.entries({ title, ...(o.texts ?? {}) }).flatMap(([field, text]) => {
    const m = matchText(text!, words);
    return m.hits.length ? [{ field: field as FieldHits['field'], hits: m.hits, snippet: m.snippet }] : [];
  }),
});

describe('t10 — score', () => {
  it('titre > référence > description > note ; mot entier > début > morceau', () => {
    const w = parseQuery('plan').words;
    const s = (texts: Partial<Record<FieldHits['field'], string>>) => scoreOf(line('x', 'zzz', { texts }, w).fields, 1).score;
    expect(s({ title: 'le plan' })).toBeGreaterThan(s({ ref: 'plan' }));
    expect(s({ ref: 'plan' })).toBeGreaterThan(s({ description: 'plan' }));
    expect(s({ description: 'plan' })).toBeGreaterThan(s({ comment: 'plan' }));
    expect(s({ description: 'le plan' })).toBeGreaterThan(s({ description: 'plans' }));
    expect(s({ description: 'plans' })).toBeGreaterThan(s({ description: 'explan' }));
  });
  it('un seul champ le plus fort par mot ; somme sur les mots', () => {
    const w = parseQuery('plan budget').words;
    const l = line('x', 'plan budget', { texts: { description: 'plan budget' } }, w);
    expect(scoreOf(l.fields, 2).score).toBe(2 * 40 * 3);
  });
});

describe('t10 — quatre tris, départages déterministes', () => {
  const lines = [
    line('b', 'Plan B', { updatedAt: '2026-03-01', projectName: 'Zèbre' }),
    line('a', 'Plan A', { updatedAt: '2026-03-01', projectName: 'abeille' }),
    line('c', 'zéro plan', { updatedAt: '2026-05-01', projectName: 'Zèbre' }),
    line('d', 'x', { updatedAt: '2026-04-01', projectName: 'Abeille', texts: { description: 'le plan' } }),
  ];
  const ids = (sort: (typeof SEARCH_SORTS)[number], input = lines) => rankLines(input, 1, sort).map((r) => r.line.id);
  it('les plus utiles : score puis récent puis titre puis identifiant', () => {
    expect(ids('relevance')).toEqual(['c', 'a', 'b', 'd']);
  });
  it('les plus récents', () => expect(ids('recent')).toEqual(['c', 'd', 'a', 'b']));
  it('par projet (sans accent ni casse), puis titre', () => expect(ids('project')).toEqual(['a', 'd', 'b', 'c']));
  it('par titre', () => expect(ids('title')).toEqual(['a', 'b', 'd', 'c']));
  it('jamais l’ordre d’arrivée : permutation des entrées, même ordre', () => {
    for (const s of SEARCH_SORTS) {
      expect(ids(s, [...lines].reverse())).toEqual(ids(s));
      expect(ids(s, [lines[2]!, lines[0]!, lines[3]!, lines[1]!])).toEqual(ids(s));
    }
  });
  it('l’ordre entre deux lignes ne dépend d’aucune autre ligne', () => {
    for (const s of SEARCH_SORTS) {
      const full = ids(s);
      for (const drop of full) {
        const without = ids(s, lines.filter((l) => l.id !== drop));
        expect(without).toEqual(full.filter((x) => x !== drop));
      }
    }
  });
  it('couverture : une ligne qui ne couvre pas tous les mots est supprimée', () => {
    const w = parseQuery('plan budget').words;
    const one = line('x', 'plan seul', {}, w);
    const both = line('y', 'plan budget', {}, w);
    expect(rankLines([one, both], 2, 'relevance').map((r) => r.line.id)).toEqual(['y']);
  });
  it('retirer un champ ne change l’ordre que par ce que ce champ apportait', () => {
    const w = parseQuery('plan').words;
    const withNote = line('n', 'sans', { texts: { note: 'plan', title: 'sans' } }, w);
    const withoutNote = { ...withNote, fields: withNote.fields.filter((f) => f.field !== 'note') };
    expect(rankLines([withNote], 1, 'relevance')).toHaveLength(1);
    expect(rankLines([withoutNote], 1, 'relevance')).toHaveLength(0);
    const rich = line('r', 'plan', { texts: { note: 'plan' } }, w);
    const poor = { ...rich, fields: rich.fields.filter((f) => f.field !== 'note') };
    expect(rankLines([rich], 1, 'relevance')[0]!.score).toBe(rankLines([poor], 1, 'relevance')[0]!.score);
  });
  it('l’extrait vient d’un champ fourni, le plus lourd', () => {
    const w = parseQuery('plan').words;
    const l = line('x', 'sans rien', { texts: { description: 'voir le plan ici', comment: 'plan' } }, w);
    const r = rankLines([l], 1, 'relevance')[0]!;
    expect(r.snippetField).toBe('description');
    expect(r.snippet).toBe('voir le plan ici');
    const noDesc = { ...l, fields: l.fields.filter((f) => f.field !== 'description') };
    expect(rankLines([noDesc], 1, 'relevance')[0]!.snippetField).toBe('comment');
  });
  it('date neutralisée : l’ordre suit titre puis identifiant', () => {
    const a = line('2', 'Beta plan', { updatedAt: '' });
    const b = line('1', 'Alpha plan', { updatedAt: '' });
    expect(rankLines([a, b], 1, 'recent').map((r) => r.line.id)).toEqual(['1', '2']);
  });
});

describe('t10 — coupe', () => {
  it('total = lignes conservées ; more ; offset et limit après le filtre', () => {
    const arr = Array.from({ length: 25 }, (_, i) => i);
    expect(cutPage(arr, 0, 10)).toEqual({ page: arr.slice(0, 10), total: 25, more: true });
    expect(cutPage(arr, 20, 10)).toEqual({ page: arr.slice(20), total: 25, more: false });
    expect(cutPage(arr, 30, 10)).toEqual({ page: [], total: 25, more: false });
    expect(cutPage([], 0, 50)).toEqual({ page: [], total: 0, more: false });
  });
});
