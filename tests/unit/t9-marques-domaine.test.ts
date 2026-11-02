/**
 * T9a — règles pures des favoris, des récents et de la recherche d'un projet par son nom (UC-04, UC-05 en partie).
 * Aucun essai ne dépend du jour ; aucune écriture.
 */
import { describe, expect, it } from 'vitest';
import {
  FAVORITES_MAX,
  RECENT_MAX,
  SEARCH_MAX_CHARS,
  SEARCH_MIN_PROJECTS,
  addFavorite,
  cutSearch,
  matchesProjectSearch,
  pruneMarks,
  removeFavorite,
  searchFieldShown,
  touchRecent,
} from '../../src/core/domain/project-marks';

const ids = (n: number, from = 0) => Array.from({ length: n }, (_, i) => `00000000-0000-4000-8000-${String(from + i).padStart(12, '0')}`);

describe('favoris', () => {
  it('ajoute à la fin, une seule fois', () => {
    const [a, b] = ids(2);
    const one = addFavorite({ favorites: [], recent: [] }, a!, new Set([a!, b!]));
    expect(one).toEqual({ ok: true, marks: { favorites: [a], recent: [] } });
    const again = addFavorite(one.marks, a!, new Set([a!]));
    expect(again).toEqual({ ok: true, marks: { favorites: [a], recent: [] } });
    const two = addFavorite(one.marks, b!, new Set([a!, b!]));
    expect(two.marks.favorites).toEqual([a, b]);
  });

  it('30e favori accepté, 31e refusé sans rien changer', () => {
    const all = ids(31);
    let marks = { favorites: [] as string[], recent: [] as string[] };
    const known = new Set(all);
    for (const id of all.slice(0, FAVORITES_MAX)) marks = addFavorite(marks, id, known).marks;
    expect(marks.favorites).toHaveLength(30);
    const refused = addFavorite(marks, all[30]!, known);
    expect(refused.ok).toBe(false);
    expect(refused.marks).toBe(marks);
  });

  it('quand la place manque, les identifiants que plus aucune liste ne montre partent d’abord', () => {
    const all = ids(31);
    const known = new Set(all.slice(1)); // le premier a disparu (projet supprimé)
    const marks = { favorites: all.slice(0, 30), recent: [] as string[] };
    const added = addFavorite(marks, all[30]!, known);
    expect(added.ok).toBe(true);
    expect(added.marks.favorites).toHaveLength(30);
    expect(added.marks.favorites).not.toContain(all[0]);
    expect(added.marks.favorites.at(-1)).toBe(all[30]);
  });

  it('retirer un favori absent ne change rien (même objet)', () => {
    const [a, b] = ids(2);
    const marks = { favorites: [a!], recent: [] as string[] };
    expect(removeFavorite(marks, b!)).toBe(marks);
    expect(removeFavorite(marks, a!)).toEqual({ favorites: [], recent: [] });
  });
});

describe('récents', () => {
  it('un projet ouvert remonte en tête, une seule fois', () => {
    const [a, b, c] = ids(3);
    expect(touchRecent([a!, b!], c!)).toEqual([c, a, b]);
    expect(touchRecent([a!, b!, c!], c!)).toEqual([c, a, b]);
  });

  it('déjà premier : aucun changement (même tableau, donc aucune écriture)', () => {
    const [a, b] = ids(2);
    const recent = [a!, b!];
    expect(touchRecent(recent, a!)).toBe(recent);
  });

  it('8 au plus : le plus ancien part', () => {
    const all = ids(9);
    let recent: string[] = [];
    for (const id of all) recent = touchRecent(recent, id);
    expect(recent).toHaveLength(RECENT_MAX);
    expect(recent[0]).toBe(all[8]);
    expect(recent).not.toContain(all[0]);
  });
});

describe('pruneMarks', () => {
  it('retire les identifiants absents des listes, jamais les autres', () => {
    const [a, b, c] = ids(3);
    const out = pruneMarks({ favorites: [a!, b!], recent: [c!, a!] }, new Set([a!, c!]));
    expect(out).toEqual({ favorites: [a], recent: [c, a] });
  });
  it('rend le même objet quand rien ne part', () => {
    const [a] = ids(1);
    const marks = { favorites: [a!], recent: [] as string[] };
    expect(pruneMarks(marks, new Set([a!]))).toBe(marks);
  });
});

describe('recherche d’un projet', () => {
  const p = { name: 'Gestion des Événements', code: 'GEV-2026' };
  it('texte vide ou blanc : tout', () => {
    expect(matchesProjectSearch('', p)).toBe(true);
    expect(matchesProjectSearch('   ', p)).toBe(true);
  });
  it('sans tenir compte des majuscules ni des accents', () => {
    expect(matchesProjectSearch('evenements', p)).toBe(true);
    expect(matchesProjectSearch('ÉVÉNEMENTS', p)).toBe(true);
    expect(matchesProjectSearch('gestion', { name: 'GESTION', code: null })).toBe(true);
  });
  it('tous les mots, dans le désordre, nom ou code', () => {
    expect(matchesProjectSearch('evenements gestion', p)).toBe(true);
    expect(matchesProjectSearch('gev 2026', p)).toBe(true);
    expect(matchesProjectSearch('gestion gev', p)).toBe(true);
  });
  it('un mot absent écarte le projet', () => {
    expect(matchesProjectSearch('gestion budget', p)).toBe(false);
    expect(matchesProjectSearch('zzz', p)).toBe(false);
  });
  it('ne cherche pas dans autre chose que le nom et le code', () => {
    expect(matchesProjectSearch('description', { name: 'Alpha', code: null })).toBe(false);
  });
  it('100 signes au plus, coupure idempotente (accents, paires de substitution)', () => {
    const long = 'é😀'.repeat(80);
    const cut = cutSearch(long);
    expect(Array.from(cut).length).toBeLessThanOrEqual(SEARCH_MAX_CHARS);
    expect(cutSearch(cut)).toBe(cut);
    expect(cutSearch('abc')).toBe('abc');
  });
});

describe('seuil du champ de recherche', () => {
  it('absent à 5 projets, présent à 6', () => {
    expect(SEARCH_MIN_PROJECTS).toBe(6);
    expect(searchFieldShown(5)).toBe(false);
    expect(searchFieldShown(6)).toBe(true);
    expect(searchFieldShown(0)).toBe(false);
  });
});
