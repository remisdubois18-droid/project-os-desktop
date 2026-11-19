/**
 * SONDAGES, tranche 1 — synthèse (résultats attendus 3 et 4 de la fiche) : calcul pur, seuil d'anonymat par sondage
 * et par question, commentaires mélangés par une source injectée.
 */
import { describe, expect, it } from 'vitest';
import type { FieldValue } from '../../src/core/contracts/entities';
import { INSUFFICIENT_MESSAGE, NOT_CLOSED_MESSAGE, SurveySummarySchema, anonymousSummary, answersByQuestion, summarize, validateQuestionnaire } from '../../src/core/surveys';

const built = validateQuestionnaire({
  title: 'Réunion',
  intro: '',
  info: '',
  questions: [
    { field: { key: 'note', label: 'Note', type: 'number', min: 1, max: 5 }, display: 'scale' },
    { field: { key: 'utile', label: 'Utile ?', type: 'boolean' } },
    { field: { key: 'choix', label: 'Option', type: 'enum', options: [{ key: 'c1', label: 'A' }, { key: 'c2', label: 'B' }] } },
    { field: { key: 'quand', label: 'Créneaux', type: 'multienum', options: [{ key: 'c1', label: 'Lundi' }, { key: 'c2', label: 'Mardi' }, { key: 'c3', label: 'Jeudi' }] } },
    { field: { key: 'jour', label: 'Date souhaitée', type: 'date' } },
    { field: { key: 'avis', label: 'Commentaire', type: 'longtext' } },
  ],
});
if (!built.ok) throw new Error('questionnaire d’essai invalide');
const questions = built.questionnaire.questions;

const RESPONSES: Record<string, FieldValue>[] = [
  { note: 5, utile: true, choix: 'c1', quand: ['c1', 'c2'], jour: '2026-05-04', avis: 'Clair' },
  { note: 3, utile: true, choix: 'c1', quand: ['c2'], jour: '2026-05-02', avis: 'Trop long' },
  { note: 4, utile: false, choix: 'c2', quand: ['c2', 'c3'], jour: '2026-05-04' },
  { note: 1, utile: true, choix: 'c1', quand: ['c1', 'c2'], avis: 'À refaire' },
  { note: 4, utile: true, quand: ['c2'] },
];
const reversed = <T,>(list: readonly T[]): T[] => [...list].reverse();
const byKey = (s: ReturnType<typeof summarize>, key: string) => s.questions.find((x) => x.key === key)!;

describe('SONDAGES — synthèse, calcul pur', () => {
  const s = summarize(questions, answersByQuestion(questions, RESPONSES), RESPONSES.length);

  it('choix simple, choix multiple, oui / non : effectifs et parts', () => {
    expect(s.status).toBe('ok');
    expect(s.responses).toBe(5);
    expect(byKey(s, 'choix')).toMatchObject({ kind: 'choice', answered: 4, options: [{ key: 'c1', label: 'A', count: 3, share: 0.75 }, { key: 'c2', label: 'B', count: 1, share: 0.25 }] });
    expect(byKey(s, 'utile')).toMatchObject({ kind: 'choice', answered: 5, options: [{ key: 'true', label: 'Oui', count: 4, share: 0.8 }, { key: 'false', label: 'Non', count: 1, share: 0.2 }] });
    // Choix multiple : la part est celle des personnes qui ont répondu à la question.
    expect(byKey(s, 'quand')).toMatchObject({ kind: 'choice', answered: 5, options: [{ key: 'c1', count: 2, share: 0.4 }, { key: 'c2', count: 5, share: 1 }, { key: 'c3', count: 1, share: 0.2 }] });
  });

  it('le créneau le plus choisi est mis en avant, jamais retenu', () => {
    const quand = byKey(s, 'quand');
    expect(quand).toMatchObject({ top: ['c2'] });
    expect(JSON.stringify(s)).not.toMatch(/retenu|selected|decision|décision/i);
    // Égalité : tous les premiers sont mis en avant.
    const tie = summarize(questions, { choix: ['c1', 'c2'] }, 2);
    expect(byKey(tie, 'choix')).toMatchObject({ top: ['c1', 'c2'] });
    // Aucune réponse : rien n'est mis en avant.
    expect(byKey(summarize(questions, {}, 0), 'choix')).toMatchObject({ top: [], answered: 0 });
  });

  it('nombre : moyenne, médiane, minimum, maximum, répartition', () => {
    expect(byKey(s, 'note')).toMatchObject({
      kind: 'number',
      answered: 5,
      mean: 3.4,
      median: 4,
      min: 1,
      max: 5,
      distribution: [{ value: 1, count: 1 }, { value: 2, count: 0 }, { value: 3, count: 1 }, { value: 4, count: 2 }, { value: 5, count: 1 }],
    });
    // Nombre pair de réponses : la médiane est la moyenne des deux du milieu.
    expect(byKey(summarize(questions, { note: [1, 2, 4, 5] }, 4), 'note')).toMatchObject({ median: 3, mean: 3 });
  });

  it('date : liste triée avec effectifs ; textes : listés', () => {
    expect(byKey(s, 'jour')).toMatchObject({ kind: 'dates', answered: 3, values: [{ value: '2026-05-02', count: 1 }, { value: '2026-05-04', count: 2 }] });
    expect(byKey(s, 'avis')).toMatchObject({ kind: 'texts', answered: 3, texts: ['Clair', 'Trop long', 'À refaire'] });
  });

  it('l’ordre des commentaires vient de la source injectée (aucun aléa caché)', () => {
    const mixed = summarize(questions, answersByQuestion(questions, RESPONSES), RESPONSES.length, { shuffle: reversed });
    expect(byKey(mixed, 'avis')).toMatchObject({ texts: ['À refaire', 'Trop long', 'Clair'] });
    const again = summarize(questions, answersByQuestion(questions, RESPONSES), RESPONSES.length, { shuffle: reversed });
    expect(again).toEqual(mixed);
  });

  it('la synthèse est valide pour le schéma strict qui la fige', () => {
    expect(SurveySummarySchema.safeParse(s).success).toBe(true);
    expect(SurveySummarySchema.safeParse({ ...s, respondent: 'Jean' }).success).toBe(false);
  });
});

describe('SONDAGES — seuil d’anonymat', () => {
  const answers = answersByQuestion(questions, RESPONSES);
  const numbers = (value: unknown) => JSON.stringify(value).match(/\d/g) ?? [];

  it('sondage ouvert : aucune synthèse, aucun chiffre', () => {
    const s = anonymousSummary({ questions, answers, ballots: 5, threshold: 5, closed: false, shuffle: reversed });
    expect(s).toEqual({ status: 'not-closed', responses: null, message: NOT_CLOSED_MESSAGE, questions: [] });
    expect(numbers(s)).toEqual([]);
  });

  it('clos sous le seuil : seulement « pas assez de réponses », aucun chiffre', () => {
    const s = anonymousSummary({ questions, answers: answersByQuestion(questions, RESPONSES.slice(0, 4)), ballots: 4, threshold: 5, closed: true, shuffle: reversed });
    expect(s).toEqual({ status: 'insufficient', responses: null, message: INSUFFICIENT_MESSAGE, questions: [] });
    expect(INSUFFICIENT_MESSAGE).toContain('pas assez de réponses pour garantir l’anonymat');
    expect(numbers(s)).toEqual([]);
  });

  it('clos au seuil : synthèse rendue, commentaires mélangés', () => {
    const s = anonymousSummary({ questions, answers, ballots: 5, threshold: 5, closed: true, shuffle: reversed });
    expect(s.status).toBe('ok');
    expect(s.responses).toBe(5);
    expect(byKey(s as never, 'note')).toMatchObject({ kind: 'number', answered: 5 });
  });

  it('le seuil vaut aussi par question : sous le seuil, ni chiffre ni commentaire pour elle', () => {
    const s = anonymousSummary({ questions, answers, ballots: 5, threshold: 5, closed: true, shuffle: reversed });
    for (const key of ['choix', 'jour', 'avis']) {
      const withheld = byKey(s as never, key);
      expect(withheld).toEqual({ key, label: withheld.label, type: withheld.type, kind: 'withheld', message: INSUFFICIENT_MESSAGE });
    }
    expect(JSON.stringify(s)).not.toContain('Trop long');
    expect(JSON.stringify(s)).not.toContain('2026-05-04');
  });

  it('un seuil du sondage plus haut s’applique ; plus bas que 5, c’est 5', () => {
    expect(anonymousSummary({ questions, answers, ballots: 5, threshold: 6, closed: true, shuffle: reversed }).status).toBe('insufficient');
    expect(anonymousSummary({ questions, answers, ballots: 5, threshold: 1, closed: true, shuffle: reversed }).status).toBe('ok');
    expect(anonymousSummary({ questions, answers: answersByQuestion(questions, RESPONSES.slice(0, 4)), ballots: 4, threshold: 1, closed: true, shuffle: reversed }).status).toBe('insufficient');
  });

  it('sans source de mélange, la synthèse anonyme est refusée (jamais l’ordre d’arrivée)', () => {
    expect(() => anonymousSummary({ questions, answers, ballots: 5, threshold: 5, closed: true, shuffle: undefined as never })).toThrow();
  });
});
