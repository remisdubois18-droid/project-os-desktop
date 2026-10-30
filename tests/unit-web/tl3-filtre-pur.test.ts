/**
 * TL3, étape 1 (UC-16) : la règle pure du filtre complet (`kanban-filter.ts` étendu) — plusieurs mots, plages d'échéance,
 * terminé / non terminé, « Mes cartes », normalisation d'un filtre reçu. Aucun écran, aucun `.tsx`.
 */
import { describe, expect, it } from 'vitest';
import { periodOf } from '../../src/core/finance/workload';
import {
  EMPTY_FILTER,
  FILTER_MAX_TEXT,
  FILTER_MAX_WORDS,
  applyFilter,
  applyToItems,
  dueRangesOf,
  hiddenCount,
  hiddenCardCount,
  isFilterActive,
  matchesFilter,
  normalizeFilter,
  type FilterEnv,
  type KanbanFilter,
} from '../../src/renderer/features/projects/views/kanban-filter';

interface C {
  id: string;
  ref: string;
  title: string;
}
const card = (n: number, title = `Carte ${n}`): C => ({ id: `id${n}`, ref: `A-${n}`, title });

const env = (o: Partial<FilterEnv> & { people?: Record<string, string>; dues?: Record<string, string>; descs?: Record<string, string> } = {}): FilterEnv => {
  const out: FilterEnv = {
    labelIdsOf: () => [],
    personOf: (c) => o.people?.[c.id] ?? null,
    dueOf: (c) => o.dues?.[c.id] ?? null,
    late: o.late ?? new Set(),
    today: o.today ?? '2026-10-28',
  };
  if (o.doneIds) out.doneIds = o.doneIds;
  if (o.me !== undefined) out.me = o.me;
  if (o.descs) out.descriptionOf = (c) => o.descs?.[c.id] ?? null;
  return out;
};
const f = (o: Partial<KanbanFilter>): KanbanFilter => ({ ...EMPTY_FILTER, ...o });

describe('plusieurs mots', () => {
  const a = card(1, 'Rapport du budget annuel');
  it('tous les mots sont requis, dans n’importe quel ordre', () => {
    expect(matchesFilter(a, f({ text: 'budget rapport' }), env())).toBe(true);
    expect(matchesFilter(a, f({ text: 'budget calendrier' }), env())).toBe(false);
  });
  it('espaces doubles et casse / accents sans effet', () => {
    expect(matchesFilter(a, f({ text: '  RAPPORT    budget  ' }), env())).toBe(true);
    expect(matchesFilter(card(2, 'Écrire la réunion'), f({ text: 'ecrire reunion' }), env())).toBe(true);
  });
  it('la référence compte, la description aussi quand l’écran la fournit', () => {
    expect(matchesFilter(a, f({ text: 'a-1 budget' }), env())).toBe(true);
    expect(matchesFilter(a, f({ text: 'urgent' }), env())).toBe(false);
    expect(matchesFilter(a, f({ text: 'budget urgence' }), env({ descs: { id1: 'À traiter en URGENCE' } }))).toBe(true);
    expect(matchesFilter(a, f({ text: 'urgence' }), env({ descs: { id1: 'À traiter en URGENCE' } }))).toBe(true);
  });
  it('un texte fait d’espaces seuls est un filtre inactif', () => {
    expect(isFilterActive(f({ text: '     ' }))).toBe(false);
    expect(applyFilter([a], f({ text: '     ' }), env())).toEqual([a]);
  });
  it('le texte n’est jamais compilé en expression régulière', () => {
    expect(matchesFilter(card(3, 'prix (hors taxe) [x]'), f({ text: '(hors [x]' }), env())).toBe(true);
    expect(matchesFilter(a, f({ text: '.*' }), env())).toBe(false);
    expect(matchesFilter(a, f({ text: '(' }), env())).toBe(false);
  });
  it('un texte de 200 caractères sans espace se filtre sans erreur', () => {
    const long = 'a'.repeat(FILTER_MAX_TEXT);
    expect(matchesFilter(a, f({ text: long }), env())).toBe(false);
    expect(matchesFilter(card(4, long), f({ text: long }), env())).toBe(true);
  });
});

describe('plages d’échéance', () => {
  const today = '2026-10-28'; // mercredi
  const cards = [1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => card(n));
  const dues: Record<string, string> = { id1: '2026-10-28', id2: '2026-11-03', id3: '2026-11-04', id4: '2026-10-26', id5: '2026-11-01', id6: '2026-10-31', id7: '2026-10-27' };
  // id8 : aucune échéance ; id9 : date illisible.
  dues.id9 = 'bientôt';
  const ids = (r: KanbanFilter) => applyFilter(cards, r, env({ today, dues })).map((c) => c.id);
  it('sans échéance : aucune date ou date illisible, jamais une erreur', () => {
    expect(ids(f({ due: ['none'] }))).toEqual(['id8', 'id9']);
  });
  it('aujourd’hui : le jour même', () => {
    expect(ids(f({ due: ['today'] }))).toEqual(['id1']);
  });
  it('7 jours : aujourd’hui et les six suivants, pas le septième', () => {
    expect(ids(f({ due: ['days7'] }))).toEqual(['id1', 'id2', 'id5', 'id6']);
    expect(ids(f({ due: ['days7'] }))).not.toContain('id3');
  });
  it('7 jours à cheval sur deux années et sur le 29 février', () => {
    const e = (t: string, d: string) => matchesFilter(card(1), f({ due: ['days7'] }), env({ today: t, dues: { id1: d } }));
    expect(e('2026-12-29', '2027-01-04')).toBe(true);
    expect(e('2026-12-29', '2027-01-05')).toBe(false);
    expect(e('2028-02-25', '2028-03-02')).toBe(true);
    expect(e('2028-02-25', '2028-03-03')).toBe(false);
  });
  it('cette semaine : du lundi au dimanche', () => {
    expect(ids(f({ due: ['week'] }))).toEqual(['id1', 'id4', 'id5', 'id6', 'id7']);
    const w = periodOf('week', '2027-01-01'); // un 1er janvier
    const at = (d: string) => matchesFilter(card(1), f({ due: ['week'] }), env({ today: '2027-01-01', dues: { id1: d } }));
    expect(at(w.start)).toBe(true);
    expect(at(w.end)).toBe(true);
    expect(at('2026-12-27')).toBe(false); // dimanche de la semaine précédente
    expect(at('2027-01-04')).toBe(false); // lundi de la suivante
  });
  it('ce mois-ci : mois civil, 31 janvier, décembre, 29 février', () => {
    const at = (t: string, d: string) => matchesFilter(card(1), f({ due: ['month'] }), env({ today: t, dues: { id1: d } }));
    expect(at('2027-01-31', '2027-01-01')).toBe(true);
    expect(at('2027-01-31', '2027-02-01')).toBe(false);
    expect(at('2026-12-10', '2026-12-31')).toBe(true);
    expect(at('2026-12-10', '2027-01-01')).toBe(false);
    expect(at('2028-02-10', '2028-02-29')).toBe(true);
    expect(at('2028-02-10', '2028-03-01')).toBe(false);
  });
  it('en retard : l’ensemble fourni par l’écran', () => {
    expect(applyFilter(cards, f({ due: ['late'] }), env({ late: new Set(['id4', 'id7']) })).map((c) => c.id)).toEqual(['id4', 'id7']);
  });
  it('OU entre plages cochées', () => {
    expect(ids(f({ due: ['today', 'none'] }))).toEqual(['id1', 'id8', 'id9']);
  });
  it('`overdue` et `thisWeek` de D2A restent lisibles et valent `late` et `week`', () => {
    expect(dueRangesOf(f({ overdue: true }))).toEqual(['late']);
    expect(dueRangesOf(f({ thisWeek: true, due: ['today'] })).sort()).toEqual(['today', 'week']);
    expect(isFilterActive(f({ overdue: true }))).toBe(true);
    const n = normalizeFilter({ ...EMPTY_FILTER, overdue: true, thisWeek: true });
    expect(n.due).toEqual(expect.arrayContaining(['late', 'week']));
    expect(n.overdue).toBe(true);
    expect(n.thisWeek).toBe(true);
  });
});

describe('terminé', () => {
  const cards = [card(1), card(2), card(3)];
  const doneIds = new Set(['id2']);
  it('seulement les terminées', () => {
    expect(applyFilter(cards, f({ doneOnly: true }), env({ doneIds })).map((c) => c.id)).toEqual(['id2']);
  });
  it('masquer les terminées', () => {
    expect(applyFilter(cards, f({ hideDone: true }), env({ doneIds })).map((c) => c.id)).toEqual(['id1', 'id3']);
  });
  it('marque non lisible (doneIds absent) : aucune carte masquée, jamais un ensemble vide', () => {
    expect(applyFilter(cards, f({ doneOnly: true }), env())).toHaveLength(3);
    expect(applyFilter(cards, f({ hideDone: true }), env())).toHaveLength(3);
  });
  it('les deux ensemble : `hideDone` gagne, et la normalisation en retire un', () => {
    const n = normalizeFilter({ ...EMPTY_FILTER, hideDone: true, doneOnly: true });
    expect(n.hideDone).toBe(true);
    expect(n.doneOnly).not.toBe(true);
    expect(applyFilter(cards, f({ hideDone: true, doneOnly: true }), env({ doneIds })).map((c) => c.id)).toEqual(['id1', 'id3']);
  });
});

describe('mes cartes', () => {
  const cards = [card(1), card(2), card(3)];
  const people = { id1: 'Marie', id2: 'marie', id3: 'Marie Dupont' };
  it('nom exact : « Marie » n’est pas « marie »', () => {
    expect(applyFilter(cards, f({ mine: true }), env({ people, me: 'Marie' })).map((c) => c.id)).toEqual(['id1']);
  });
  it('le responsable est coupé aux espaces par l’écran ; le nom de la personne est comparé tel quel', () => {
    expect(applyFilter(cards, f({ mine: true }), env({ people: { id1: 'Marie' }, me: 'Marie ' })).map((c) => c.id)).toEqual([]);
  });
  it('nom inconnu : le critère est ignoré', () => {
    expect(applyFilter(cards, f({ mine: true }), env({ people, me: null }))).toHaveLength(3);
    expect(applyFilter(cards, f({ mine: true }), env({ people }))).toHaveLength(3);
  });
});

describe('combinaisons', () => {
  const cards = [card(1, 'Budget'), card(2, 'Budget'), card(3, 'Autre')];
  it('ET entre critères', () => {
    const e = env({ people: { id1: 'Marie', id2: 'Paul', id3: 'Marie' }, me: 'Marie', dues: { id1: '2026-10-28', id2: '2026-10-28', id3: '2026-10-28' } });
    expect(applyFilter(cards, f({ text: 'budget', mine: true, due: ['today'] }), e).map((c) => c.id)).toEqual(['id1']);
  });
  it('mêmes entrées vues comme cartes et comme éléments : mêmes résultats', () => {
    const items = cards.map((c) => ({ ...c, typeKey: 'action', fields: {} }));
    const e = env({ dues: { id1: '2026-10-28' } });
    const flt = f({ text: 'budget', due: ['today', 'none'] });
    expect(applyToItems(items, flt, e).map((c) => c.id)).toEqual(applyFilter(cards, flt, e).map((c) => c.id));
    expect(hiddenCount(items, flt, e)).toBe(hiddenCardCount([{ cards }], flt, e));
  });
});

describe('normalizeFilter', () => {
  it('refuse tout ce qui n’est pas un objet', () => {
    for (const bad of [null, undefined, 3, 'x', [], true]) expect(normalizeFilter(bad)).toEqual(normalizeFilter(EMPTY_FILTER));
    expect(isFilterActive(normalizeFilter(null))).toBe(false);
  });
  it('ignore un champ de mauvais type, jamais recopié', () => {
    const n = normalizeFilter({ text: 4, labelIds: 'a', noLabel: 'oui', people: [1, 'Paul', null], mine: 1, due: ['today', 'hier', 3], extra: { x: 1 } });
    expect(n.text).toBe('');
    expect(n.labelIds).toEqual([]);
    expect(n.noLabel).toBe(false);
    expect(n.people).toEqual(['Paul']);
    expect(n.mine).not.toBe(true);
    expect(n.due).toEqual(['today']);
    expect(Object.keys(n)).not.toContain('extra');
  });
  it('refuse un identifiant d’étiquette qui n’est pas du texte et plafonne les tableaux', () => {
    const n = normalizeFilter({ labelIds: [1, { a: 1 }, 'ok', ...Array.from({ length: 5000 }, (_, i) => `l${i}`)] });
    expect(n.labelIds).not.toContain(1 as unknown as string);
    expect(n.labelIds[0]).toBe('ok');
    expect(n.labelIds.length).toBeLessThanOrEqual(200);
  });
  it('objet à prototype piégé : le prototype n’est jamais touché', () => {
    const raw = JSON.parse('{"__proto__":{"polluted":true},"text":"a","constructor":{"x":1}}') as unknown;
    const n = normalizeFilter(raw);
    expect(({} as Record<string, unknown>).polluted).toBeUndefined();
    expect((n as unknown as Record<string, unknown>).polluted).toBeUndefined();
    expect(n.text).toBe('a');
  });
  it('texte de 10 000 caractères coupé à 200 ; 500 mots d’un caractère réduits à 20', () => {
    expect(normalizeFilter({ text: 'a'.repeat(10_000) }).text).toHaveLength(FILTER_MAX_TEXT);
    const w = normalizeFilter({ text: Array.from({ length: 500 }, () => 'a').join(' ') }).text;
    expect(w.split(/\s+/).filter(Boolean)).toHaveLength(FILTER_MAX_WORDS);
  });
  it('la troncature est idempotente', () => {
    for (const text of ['a'.repeat(10_000), Array.from({ length: 500 }, () => 'b').join(' '), '  mot  '.repeat(60), 'é '.repeat(150)]) {
      const once = normalizeFilter({ text });
      expect(normalizeFilter(once)).toEqual(once);
    }
  });
  it('un filtre normalisé garde le texte tapé tel quel (espaces compris) sous la limite', () => {
    expect(normalizeFilter({ text: 'budget ' }).text).toBe('budget ');
  });
});
