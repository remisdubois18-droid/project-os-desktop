/** D-600 : règles pures de la liste des recherches enregistrées et de l'échéance d'un critère. */
import { describe, expect, it } from 'vitest';
import { putSearch, removeSearch, SAVED_SEARCHES_MAX, type SavedSearch } from '../../src/core/domain/saved-searches';
import { excludedWords, factsMatch, hasCriteria, type SearchFacts } from '../../src/core/domain/search-filters';

const s = (id: string, name: string): SavedSearch => ({ id, name, query: '', sort: 'due' });
const facts = (patch: Partial<SearchFacts>): SearchFacts => ({ stateLabel: null, open: true, done: false, blocked: false, late: false, assignee: null, due: null, ...patch });

describe('liste', () => {
  it('ajoute, renomme à la même place, retire', () => {
    const one = putSearch([s('a', 'Un'), s('b', 'Deux')], s('a', '  Premier   choix '));
    expect(one).toEqual({ ok: true, list: [s('a', 'Premier choix'), s('b', 'Deux')] });
    expect(removeSearch([s('a', 'Un'), s('b', 'Deux')], 'a')).toEqual([s('b', 'Deux')]);
  });
  it('refuse un nom vide, un nom déjà pris et une liste pleine', () => {
    expect(putSearch([], s('a', '  ')).ok).toBe(false);
    expect(putSearch([s('a', 'Été')], s('b', 'ETE')).ok).toBe(false);
    const full = Array.from({ length: SAVED_SEARCHES_MAX }, (_, i) => s(String(i), `R${i}`));
    expect(putSearch(full, s('z', 'Neuve')).ok).toBe(false);
    expect(putSearch(full, s('3', 'Autre nom')).ok).toBe(true);
  });
});

describe('critères', () => {
  // 2026-12-24 : un jeudi ; semaine du 21 au 27.
  const today = '2026-12-24';
  const due = (range: 'today' | 'days7' | 'week' | 'month' | 'none', day: string | null) => factsMatch({ due: range }, facts({ due: day }), today);
  it('bornes de chaque plage de dates', () => {
    expect([due('days7', '2026-12-23'), due('days7', '2026-12-24'), due('days7', '2026-12-30'), due('days7', '2026-12-31')]).toEqual([false, true, true, false]);
    expect([due('week', '2026-12-20'), due('week', '2026-12-21'), due('week', '2026-12-27'), due('week', '2026-12-28')]).toEqual([false, true, true, false]);
    expect([due('month', '2026-12-01'), due('month', '2026-12-31'), due('month', '2027-01-01')]).toEqual([true, true, false]);
    expect([due('none', null), due('none', today), due('today', null)]).toEqual([true, false, false]);
  });
  it('une liste de personnes vide veut dire « sans responsable »', () => {
    expect(factsMatch({ people: [] }, facts({}), today)).toBe(true);
    expect(factsMatch({ people: [] }, facts({ assignee: 'Alex' }), today)).toBe(false);
    expect(hasCriteria({ people: [] })).toBe(true);
    expect(hasCriteria({ type: ' ', without: '' })).toBe(false);
  });
  it('mots à écarter : une lettre seule ne compte pas', () => expect(excludedWords({ without: 'à Relire' })).toEqual(['relire']));
  it('mots à écarter : découpés comme les mots cherchés, ponctuation et guillemets compris', () => {
    expect(excludedWords({ without: 'archive, brouillon' })).toEqual(['archive', 'brouillon']);
    expect(excludedWords({ without: 'archive,brouillon ; « Relire »' })).toEqual(['archive', 'brouillon', 'relire']);
    expect(excludedWords({ without: '3,5' })).toEqual(['3,5']);
    expect(hasCriteria({ without: ' , ' })).toBe(false);
  });
});
