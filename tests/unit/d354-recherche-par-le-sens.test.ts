/**
 * D-354 (US-049) : idées tirées d'une question et classement des éléments trouvés (`question-terms.ts`), fonctions pures.
 * Le jeu d'évaluation sur un espace réel est dans `tests/integration/d354-assistant-tous-projets.test.ts`.
 */
import { describe, expect, it } from 'vitest';
import { QUESTION_CONCEPTS_MAX, QUESTION_TERMS_MAX, questionConcepts, rankFound, stem } from '../../src/core/providers/question-terms';

describe('racine des mots', () => {
  it.each([
    ['prestataires', 'prestatair'],
    ['retards', 'retard'],
    ['travaux', 'trava'],
    ['echeances', 'echeanc'],
    ['deploiement', 'deploi'],
    ['validations', 'validat'],
    ['ecoles', 'ecol'],
  ])('%s → %s', (word, root) => expect(stem(word)).toBe(root));

  it('jamais sous quatre lettres', () => {
    expect(stem('mes')).toBe('mes');
    expect(stem('cout')).toBe('cout');
    expect(stem('elue')).toBe('elue');
  });
});

describe('idées d’une question', () => {
  it('écarte les mots vides et rapproche les mots voisins du vocabulaire de projet', () => {
    const c = questionConcepts('Quels fournisseurs faut-il relancer ?');
    expect(c.map((x) => x.key)).toEqual(['prestataire', 'relanc']);
    expect(c[0]!.terms).toContain('prestatair');
    expect(c[0]!.terms).toContain('titulaire');
  });

  it('reconnaît une expression de plusieurs mots à sa place', () => {
    const c = questionConcepts('Quand a lieu la mise en production de la messagerie ?');
    expect(c.map((x) => x.key)).toEqual(['mise-en-production', 'messageri']);
    expect(c[0]!.terms).toContain('bascule');
  });

  it('une idée n’est comptée qu’une fois ; bornes du nombre d’idées et de mots', () => {
    expect(questionConcepts('retard retards retardé glissement').map((x) => x.key)).toEqual(['retard']);
    const long = questionConcepts('budget risque réunion livrable prestataire marché recette planning formation sécurité réseau logiciel matériel');
    expect(long.length).toBeLessThanOrEqual(QUESTION_CONCEPTS_MAX);
    expect(long.reduce((n, x) => n + x.terms.length, 0)).toBeLessThanOrEqual(QUESTION_TERMS_MAX);
  });

  it('une question sans mot utile ne donne rien à chercher', () => {
    expect(questionConcepts('Où en est-on ?')).toEqual([]);
  });
});

describe('classement des éléments trouvés', () => {
  const h = (key: string, rank = 0, projectId = 'p1') => ({ key, projectId, rank });

  it('une idée rare pèse plus qu’une idée commune, et les idées s’additionnent', () => {
    const ranked = rankFound([
      { concept: 'action', hits: [h('a'), h('b'), h('c'), h('d')] },
      { concept: 'switch', hits: [h('c')] },
    ]);
    expect(ranked[0]!.key).toBe('c');
    expect(ranked[0]!.concepts).toEqual(['action', 'switch']);
  });

  it('un élément d’un projet nommé dans la question passe devant', () => {
    const ranked = rankFound([{ concept: 'retard', hits: [h('a', 0, 'p1'), h('b', 1, 'p2')] }], new Set(['p2']));
    expect(ranked.map((r) => r.key)).toEqual(['b', 'a']);
  });

  it('ordre stable à égalité', () => {
    const ranked = rankFound([{ concept: 'x', hits: [h('b'), h('a')] }]);
    expect(rankFound([{ concept: 'x', hits: [h('b'), h('a')] }])).toEqual(ranked);
  });
});
