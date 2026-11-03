/**
 * T9b (UC-04, UC-05, UC-37) : forme, bornes et modèles fournis d'un contenu de tableau (`board-model.ts`). Aucun jour, aucune horloge.
 */
import { describe, expect, it } from 'vitest';
import { boardContentProblem, contentBytes, EMPTY_CONTENT, modelContentProblem, modelNameProblem, MODEL_CARDS_MAX, PROVIDED_MODELS, type BoardContent } from '../../src/core/domain/board-model';
import { LABEL_COLORS } from '../../src/core/domain/labels';

const base = (): BoardContent => ({
  columns: [{ name: 'À faire', limit: 3 }, { name: 'Fait', limit: null }],
  intake: 1,
  labels: [{ name: 'Urgent', color: LABEL_COLORS[0]!.key }],
  templates: [{ typeKey: 'carte', title: 'Modèle', fields: { description: 'x' }, labelNames: ['Urgent'], entries: ['Une case'] }],
  cards: [{ column: 0, typeKey: 'carte', title: 'Une carte', fields: { echeance: '2026-03-01' }, labelNames: ['Urgent'], lists: [{ title: 'Liste', entries: ['a', 'b'] }] }],
});
const card = (i: number) => ({ column: 0, typeKey: 'carte', title: `C${i}`, fields: {}, labelNames: [], lists: [] });

describe('T9b : contenu d’un tableau', () => {
  it('un contenu complet et le contenu vide sont valides', () => {
    expect(boardContentProblem(base())).toBeNull();
    expect(boardContentProblem(EMPTY_CONTENT)).toBeNull();
  });
  it('aucun identifiant dans un contenu : une clé inconnue (id, projectId…) refuse le contenu en entier', () => {
    for (const bad of [{ ...base(), id: 'x' }, { ...base(), projectId: 'x' }, { ...base(), columns: [{ name: 'A', limit: null, id: 'x' }] }]) expect(boardContentProblem(bad)).not.toBeNull();
    expect(boardContentProblem({ ...base(), cards: [{ ...card(1), id: 'abc' }] })).not.toBeNull();
  });
  it('formes hostiles refusées : types, noms de 10 000 signes ou à sauts de ligne, couleur hors palette, limite hors bornes', () => {
    const cases: unknown[] = [
      null, 'x', [], { columns: [] },
      { ...base(), columns: [{ name: 'x'.repeat(10_000), limit: null }] },
      { ...base(), columns: [{ name: 'Deux\nlignes', limit: null }] },
      { ...base(), columns: [{ name: ' A', limit: null }] },
      { ...base(), columns: [{ name: 'A', limit: 0 }] },
      { ...base(), columns: [{ name: 'A', limit: 1000 }] },
      { ...base(), columns: [{ name: 'A', limit: 1.5 }] },
      { ...base(), labels: [{ name: 'U', color: 'fuchsia-fluo' }] },
      { ...base(), labels: [{ name: 'U', color: LABEL_COLORS[0]!.key }, { name: 'U', color: LABEL_COLORS[1]!.key }] },
      { ...base(), labels: [{ name: 'x'.repeat(41), color: LABEL_COLORS[0]!.key }] },
      { ...base(), cards: [{ ...card(1), title: 'a\u0000b' }] },
      { ...base(), cards: [{ ...card(1), title: '' }] },
      { ...base(), cards: [{ ...card(1), column: 2 }] },
      { ...base(), cards: [{ ...card(1), column: null }] },
      { ...base(), cards: [{ ...card(1), labelNames: ['Inconnue'] }] },
      { ...base(), cards: [{ ...card(1), fields: { __proto__x: 1, constructor: 2 } }] },
      { ...base(), intake: 2 },
      { ...base(), intake: -1 },
    ];
    for (const c of cases) expect(boardContentProblem(c), JSON.stringify(c).slice(0, 80)).not.toBeNull();
  });
  it('bornes : 30 colonnes passent, 31 refusent ; 30 étiquettes passent, 31 refusent ; 50 modèles de carte passent, 51 refusent', () => {
    const cols = (n: number) => Array.from({ length: n }, (_, i) => ({ name: `C${i}`, limit: null }));
    expect(boardContentProblem({ ...EMPTY_CONTENT, columns: cols(30) })).toBeNull();
    expect(boardContentProblem({ ...EMPTY_CONTENT, columns: cols(31) })).not.toBeNull();
    const labs = (n: number) => Array.from({ length: n }, (_, i) => ({ name: `L${i}`, color: LABEL_COLORS[0]!.key }));
    expect(boardContentProblem({ ...EMPTY_CONTENT, labels: labs(30) })).toBeNull();
    expect(boardContentProblem({ ...EMPTY_CONTENT, labels: labs(31) })).not.toBeNull();
    const tpls = (n: number) => Array.from({ length: n }, (_, i) => ({ typeKey: 'carte', title: `M${i}`, fields: {}, labelNames: [], entries: [] }));
    expect(boardContentProblem({ ...EMPTY_CONTENT, templates: tpls(50) })).toBeNull();
    expect(boardContentProblem({ ...EMPTY_CONTENT, templates: tpls(51) })).not.toBeNull();
  });
  it('un modèle garde 50 cartes d’exemple au plus (le contenu d’une copie en admet davantage)', () => {
    const withCards = (n: number): BoardContent => ({ ...base(), cards: Array.from({ length: n }, (_, i) => card(i)) });
    expect(modelContentProblem(withCards(MODEL_CARDS_MAX))).toBeNull();
    expect(modelContentProblem(withCards(MODEL_CARDS_MAX + 1))).not.toBeNull();
    expect(boardContentProblem(withCards(MODEL_CARDS_MAX + 1))).toBeNull();
  });
  it('nom d’un modèle : obligatoire, 60 signes au plus, sans contrôle', () => {
    expect(modelNameProblem('Mon modèle')).toBeNull();
    expect(modelNameProblem('x'.repeat(60))).toBeNull();
    for (const bad of ['', ' ', ' A', 'x'.repeat(61), 'A\nB', 42, null]) expect(modelNameProblem(bad)).not.toBeNull();
  });
  it('la taille se mesure en octets UTF-8', () => {
    expect(contentBytes({ a: 'é' })).toBe(JSON.stringify({ a: 'é' }).length + 1);
  });
  it('trois modèles fournis, neutres et immuables, valides, sans carte ni identifiant', () => {
    expect(PROVIDED_MODELS.map((m) => m.name)).toEqual(['Suivi simple', 'Idées à trier', 'Cinq jours']);
    expect(PROVIDED_MODELS.map((m) => m.content.columns.map((c) => c.name))).toEqual([['À faire', 'En cours', 'Fait'], ['Idées', 'À étudier', 'Retenues'], ['Lundi', 'Mardi', 'Mercredi', 'Jeudi', 'Vendredi']]);
    for (const m of PROVIDED_MODELS) {
      expect(modelContentProblem(m.content), m.name).toBeNull();
      expect(m.content.cards).toEqual([]);
      expect(JSON.stringify(m.content)).not.toMatch(/[0-9a-f]{8}-[0-9a-f]{4}/);
      expect(Object.isFrozen(m)).toBe(true);
      expect(Object.isFrozen(m.content)).toBe(true);
      expect(() => ((m as unknown as { name: string }).name = 'x')).toThrow();
    }
  });
});
