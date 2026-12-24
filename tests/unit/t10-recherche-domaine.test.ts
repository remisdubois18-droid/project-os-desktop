/** T10a étape 1 : règle de mots de la recherche globale (`search-text.ts`). Aucun essai ne dépend du jour. */
import { describe, expect, it } from 'vitest';
import { cutQuery, cutText, excerptAround, matchKind, matchText, parseQuery, searchFold, SEARCH_SNIPPET_MAX, SEARCH_TOO_SHORT } from '../../src/core/domain/search-text';
import { foldText } from '../../src/core/domain/text';

const finds = (text: string, query: string): boolean => {
  const q = parseQuery(query);
  if (q.problem) return false;
  const m = matchText(text, q.words);
  return new Set(m.hits.map((h) => h.word)).size === q.words.length;
};

describe('t10 — pliage et correspondance', () => {
  it('accents, casse, œ/æ, apostrophes, espaces insécables', () => {
    expect(finds('Réunion Équipe', 'reunion')).toBe(true);
    expect(finds('Réunion', 'RÉUNION')).toBe(true);
    expect(finds('Une œuvre', 'oeuvre')).toBe(true);
    expect(finds('Une oeuvre', 'œuvre')).toBe(true);
    expect(finds('Cæsar', 'caesar')).toBe(true);
    expect(finds("l’espace de travail", "l'Espace de travail")).toBe(true);
    expect(finds("l'espace de travail", 'l’Espace de travail')).toBe(true);
    expect(finds('Bonjour : voir ici', 'bonjour : voir ici')).toBe(true);
    expect(searchFold('a   b')).toBe('a b');
  });
  it('un morceau de mot suffit ; tous les mots doivent se trouver, dans deux champs possibles', () => {
    expect(finds('Réunion du comité', 'réuni')).toBe(true);
    expect(finds('Réunion du comité', 'union')).toBe(true);
    expect(finds('Réunion du comité', 'réunion absent')).toBe(false);
    const q = parseQuery('budget marie');
    const a = matchText('Budget 2027', q.words);
    const b = matchText('Marie Dupont', q.words);
    expect([...a.hits, ...b.hits].map((h) => h.word).sort()).toEqual([0, 1]);
  });
  it('types de correspondance : mot entier, début, morceau', () => {
    expect(matchKind('la reunion du lundi', 'reunion')).toBe('word');
    expect(matchKind('reunions du lundi', 'reunion')).toBe('prefix');
    expect(matchKind('prereunion', 'reunion')).toBe('part');
    expect(matchKind('prereunion et reunion', 'reunion')).toBe('word');
    expect(matchKind('abc', 'zz')).toBeNull();
  });
  it('deux lettres acceptées, une lettre refusée avec sa phrase', () => {
    expect(parseQuery('RH')).toEqual({ words: ['rh'], problem: null });
    expect(parseQuery('a')).toEqual({ words: [], problem: 'short' });
    expect(parseQuery('   ')).toEqual({ words: [], problem: 'empty' });
    expect(parseQuery('a pc').words).toEqual(['pc']);
    expect(SEARCH_TOO_SHORT).toBe('Tapez au moins deux lettres.');
  });
  it('signes ordinaires : % _ * " \\ NUL ne sont ni jokers ni expressions', () => {
    for (const sign of ['%%', '__', '**', '""', '\\\\', '\0\0', '.*', '(a', '[a']) {
      expect(() => parseQuery(sign)).not.toThrow();
      const q = parseQuery(sign);
      if (!q.problem) expect(finds('texte ordinaire sans rien', sign)).toBe(false);
    }
    expect(finds('taux 50%% remise', '50%%')).toBe(true);
    expect(finds('a.b', '.*')).toBe(false);
    expect(finds('un_deux', '_d')).toBe(true);
  });
  it('ponctuation, guillemets et parenthèses aux deux bouts d’un mot : ignorés ; les autres signes comptent', () => {
    const words = (query: string) => parseQuery(query).words;
    expect(words('budget,')).toEqual(['budget']);
    expect(words('budget, marie. (plan) fini ?!')).toEqual(['budget', 'marie', 'plan', 'fini']);
    expect(words('"note de cadrage"')).toEqual(['note', 'de', 'cadrage']);
    for (const site of ['« site »', '«\u00a0site\u00a0»', '«site»', '“site”', '„site“', '‹site›', "'site'", '‘site’', '(« site ».)', 'site…', 'site...']) expect(words(site), site).toEqual(['site']);
    expect(words('C++ C# 50% A-3 l’accord 1.2 a_b [rh]')).toEqual(['c++', 'c#', '50%', 'a-3', "l'accord", '1.2', 'a_b', '[rh]']);
  });
  it('virgule et point-virgule séparent les mots même sans espace, sauf entre deux chiffres', () => {
    expect(parseQuery('budget,marie;plan').words).toEqual(['budget', 'marie', 'plan']);
    expect(parseQuery('3,5 budget,2027').words).toEqual(['3,5', 'budget', '2027']);
    expect(finds('Charge de 3,5 jours', '3,5')).toBe(true);
    expect(finds('Charge de 3 jours et 5 lots', '3,5')).toBe(false);
  });
  it('rien que de la ponctuation : la phrase habituelle, jamais une recherche vide', () => {
    for (const x of [',', '"', '« »', '...', '(a', 'a,b']) expect(parseQuery(x), x).toEqual({ words: [], problem: 'short' });
  });
  it('requête de 10 000 signes : coupée, jamais une exception ; mots en double', () => {
    const long = 'abcd '.repeat(2000);
    expect(() => parseQuery(long)).not.toThrow();
    expect(cutQuery(long).length).toBeLessThanOrEqual(200);
    expect(parseQuery('plan plan PLAN').words).toEqual(['plan']);
    expect(cutQuery(Array.from({ length: 30 }, (_, i) => `mot${i}`).join(' ')).split(' ')).toHaveLength(10);
    // Dix mots au plus, quel que soit ce qui les sépare ; un signe seul ne prend pas la place d'un mot.
    expect(parseQuery(Array.from({ length: 30 }, (_, i) => `mot${i}`).join(',')).words).toHaveLength(10);
    expect(parseQuery('un : deux : trois : quatre : cinq : six : sept').words).toHaveLength(7);
  });
  it('idempotence : cutQuery, cutText, extrait (leçon 7)', () => {
    for (const x of ['x'.repeat(500), 'é'.repeat(300), '😀'.repeat(150), 'é'.repeat(150), 'a b  c\t d '.repeat(40), 'œ'.repeat(121), '3,5,a;"b" (« c,d »). '.repeat(20), `${'x'.repeat(197)}3,5`]) {
      expect(cutQuery(cutQuery(x))).toBe(cutQuery(x));
      for (const n of [119, 120, 121]) expect(cutText(cutText(x, n), n)).toBe(cutText(x, n));
    }
    const text = `${'début '.repeat(30)}trouvaille${' fin'.repeat(50)}`;
    const m = matchText(text, ['trouvaille']);
    expect(m.snippet.length).toBeLessThanOrEqual(SEARCH_SNIPPET_MAX);
    expect(m.snippet).toContain('trouvaille');
    expect(matchText(m.snippet, ['trouvaille']).snippet).toBe(m.snippet);
  });
  it('extrait : 120 et 121 signes, accents, émoji, œ, jamais au milieu d’un signe composé', () => {
    for (const filler of ['é', 'œ', '😀', 'é']) {
      for (const n of [118, 119, 120, 121, 122, 300]) {
        const text = `${filler.repeat(n)} cible ${filler.repeat(n)}`;
        const s = matchText(text, ['cible']).snippet;
        expect(s.length).toBeLessThanOrEqual(SEARCH_SNIPPET_MAX);
        expect(s).toContain('cible');
        // Aucune moitié de paire de substitution ni accent combinant en tête ou en queue.
        expect(/^[\uDC00-\uDFFF]/.test(s) || /[\uD800-\uDBFF]$/.test(s)).toBe(false);
        expect(/^\p{M}/u.test(s)).toBe(false);
      }
    }
    expect(excerptAround('court', 0)).toBe('court');
    expect(matchText('x'.repeat(120), ['xx']).snippet).toHaveLength(120);
  });
  it('texte énorme : coupé avant pliage, jamais une exception', () => {
    const huge = 'zz '.repeat(200_000);
    expect(() => matchText(huge, ['zz'])).not.toThrow();
    expect(matchText(`${'a'.repeat(30_000)} cible`, ['cible']).hits).toHaveLength(0);
  });
});

/** Parité bornée avec le filtre du tableau (`wordsOf` + `foldText` + `includes`, kanban-filter.ts). */
describe('t10 — parité avec le filtre du tableau', () => {
  const filterSays = (text: string, query: string): boolean => {
    const words = query.split(/\s+/).filter((w) => w !== '');
    const hay = foldText(text);
    return words.every((w) => hay.includes(foldText(w)));
  };
  const cases: [string, string][] = [
    ['Réunion de lancement', 'reunion'],
    ['Réunion de lancement', 'réuni lance'],
    ['Budget 2027 prévisionnel', 'budget 2027'],
    ['Plan de MIGRATION', 'migration plan'],
    ['Référence AC-12', 'ac-12'],
    ['Rapport RH annuel', 'rh'],
    ['Rien à voir', 'absent'],
    ['Risque élevé', 'élev'],
    ['Décision prise', 'decision'],
    ['Ça va', 'ça'],
    ['Budget, planning et « site »', 'budget, « site »'],
    ['Suivi (budget,planning)', '(budget,planning)'],
    ['Version 1.2 en C++', '1.2 C++'],
  ];
  it('mots de deux lettres et plus : filtre oui ⇒ recherche oui', () => {
    for (const [text, query] of cases) if (filterSays(text, query)) expect(finds(text, query), `${text} / ${query}`).toBe(true);
  });
  it('écarts écrits : une lettre (recherche refuse), œ/æ, apostrophes, insécables (recherche plus tolérante)', () => {
    expect(filterSays('x y z', 'y')).toBe(true);
    expect(finds('x y z', 'y')).toBe(false); // une lettre : refusée
    expect(filterSays('Plan (a)', '(a)')).toBe(true);
    expect(finds('Plan (a)', '(a)')).toBe(false); // une lettre une fois les parenthèses retirées : refusée
    expect(filterSays('Budget annuel', 'budget,')).toBe(false);
    expect(finds('Budget annuel', 'budget,')).toBe(true); // ponctuation : la recherche est plus tolérante
    expect(filterSays('Une œuvre', 'oeuvre')).toBe(false);
    expect(finds('Une œuvre', 'oeuvre')).toBe(true);
    expect(filterSays("l’Espace de travail", "l'Espace de travail")).toBe(false);
    expect(finds("l’Espace de travail", "l'Espace de travail")).toBe(true);
    // Fine insécable : le filtre découpe sur \s (qui la couvre) et la recherche la replie sur une espace : les deux disent oui.
    expect(filterSays('voir\u202fici', 'voir ici')).toBe(true);
    expect(finds('voir\u202fici', 'voir ici')).toBe(true);
  });
});
