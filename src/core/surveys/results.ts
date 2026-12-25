/**
 * Sondages — synthèse (chantier SONDAGES, D-258). Calcul **pur** : aucune horloge, aucun aléa caché ; l'ordre aléatoire des
 * commentaires vient d'une source injectée (`shuffle`). L'écran ne recalcule rien.
 *
 * Entrée : les réponses **par question** (une liste de valeurs par clé de question), jamais par personne. C'est la forme sous
 * laquelle les bulletins anonymes sont tenus (une ligne par réponse à une question) : la synthèse ne peut donc pas relier un
 * commentaire aux autres réponses de la même personne.
 *
 * Seuil d'anonymat (`anonymousSummary`) : une synthèse anonyme n'est rendue que si le sondage est clos et compte au moins
 * `max(5, seuil)` bulletins ; le seuil vaut aussi par question. Sous le seuil : une phrase, aucun chiffre.
 */
import { z } from 'zod';
import type { FieldValue } from '../contracts/entities';
import { isEmpty } from '../domain/fields';
import { SURVEY_QUESTION_TYPES, effectiveThreshold, type SurveyQuestion } from './model';

export const INSUFFICIENT_MESSAGE = 'Il n’y a pas assez de réponses pour garantir l’anonymat : rien n’est montré.';
export const NOT_CLOSED_MESSAGE = 'La synthèse d’un sondage anonyme n’est montrée qu’après sa clôture.';
/** Sondage anonyme clos par un poste qui n'avait pas ses bulletins (G-reunions-6). */
export const NO_RESULTS_MESSAGE = 'Ce sondage a été clos sans résultat, depuis un poste qui n’avait pas ses bulletins.';

const base = { key: z.string().max(200), label: z.string().max(200), type: z.enum(SURVEY_QUESTION_TYPES) };
const count = z.number().int().min(0);

export const QuestionSummarySchema = z.discriminatedUnion('kind', [
  z.strictObject({
    ...base,
    kind: z.literal('choice'),
    answered: count,
    options: z.array(z.strictObject({ key: z.string().max(200), label: z.string().max(200), count, share: z.number().min(0).max(1) })).max(100),
    /** Options les plus choisies, **mises en avant** seulement : jamais un choix retenu. */
    top: z.array(z.string().max(200)).max(100),
  }),
  z.strictObject({
    ...base,
    kind: z.literal('number'),
    answered: count,
    scale: z.boolean(),
    mean: z.number().nullable(),
    median: z.number().nullable(),
    min: z.number().nullable(),
    max: z.number().nullable(),
    distribution: z.array(z.strictObject({ value: z.number(), count })).max(10_000),
  }),
  z.strictObject({ ...base, kind: z.literal('dates'), answered: count, values: z.array(z.strictObject({ value: z.string().max(10), count })).max(10_000) }),
  z.strictObject({ ...base, kind: z.literal('texts'), answered: count, texts: z.array(z.string().max(100_000)).max(10_000) }),
  /** Question sous le seuil d'anonymat : ni chiffre ni commentaire. */
  z.strictObject({ ...base, kind: z.literal('withheld'), message: z.string().max(300) }),
]);
export type QuestionSummary = z.infer<typeof QuestionSummarySchema>;

export const SurveySummarySchema = z.strictObject({
  status: z.enum(['ok', 'insufficient', 'not-closed']),
  /** Nombre de réponses (bulletins) ; `null` quand aucun chiffre ne doit sortir. */
  responses: count.nullable(),
  message: z.string().max(300).nullable(),
  questions: z.array(QuestionSummarySchema).max(100),
});
export type SurveySummary = z.infer<typeof SurveySummarySchema>;

export type AnswersByQuestion = Readonly<Record<string, readonly FieldValue[]>>;
export type Shuffle = <T>(list: readonly T[]) => T[];

/** Range des réponses entières (nominatives) par question ; les valeurs vides ne comptent pas. */
export function answersByQuestion(questions: readonly SurveyQuestion[], responses: readonly Readonly<Record<string, FieldValue>>[]): Record<string, FieldValue[]> {
  const out: Record<string, FieldValue[]> = {};
  for (const q of questions) out[q.field.key] = [];
  for (const r of responses) {
    for (const q of questions) {
      const v = r[q.field.key];
      if (!isEmpty(v)) out[q.field.key]!.push(v as FieldValue);
    }
  }
  return out;
}

const round2 = (n: number): number => Math.round(n * 100) / 100;

function summarizeQuestion(q: SurveyQuestion, raw: readonly FieldValue[], shuffle: Shuffle | undefined): QuestionSummary {
  const f = q.field;
  const head = { key: f.key, label: f.label, type: f.type };
  const values = raw.filter((v) => !isEmpty(v));
  const answered = values.length;
  switch (f.type) {
    case 'enum':
    case 'multienum':
    case 'boolean': {
      const defs = f.type === 'boolean' ? [{ key: 'true', label: 'Oui' }, { key: 'false', label: 'Non' }] : (f.options ?? []).map((o) => ({ key: o.key, label: o.label }));
      const counts = new Map(defs.map((d) => [d.key, 0]));
      for (const v of values) {
        const chosen = Array.isArray(v) ? [...new Set(v)] : [String(v)];
        for (const k of chosen) if (counts.has(k)) counts.set(k, counts.get(k)! + 1);
      }
      const options = defs.map((d) => ({ key: d.key, label: d.label, count: counts.get(d.key)!, share: answered ? round2(counts.get(d.key)! / answered) : 0 }));
      const best = Math.max(0, ...options.map((o) => o.count));
      return { ...head, kind: 'choice', answered, options, top: best > 0 ? options.filter((o) => o.count === best).map((o) => o.key) : [] };
    }
    case 'number': {
      const numbers = values.filter((v): v is number => typeof v === 'number').sort((a, b) => a - b);
      const n = numbers.length;
      const scale = q.display === 'scale';
      const tally = new Map<number, number>();
      if (scale && f.min !== undefined && f.max !== undefined) for (let v = f.min; v <= f.max; v++) tally.set(v, 0);
      for (const v of numbers) tally.set(v, (tally.get(v) ?? 0) + 1);
      const distribution = [...tally.entries()].sort((a, b) => a[0] - b[0]).map(([value, c]) => ({ value, count: c }));
      if (n === 0) return { ...head, kind: 'number', answered: 0, scale, mean: null, median: null, min: null, max: null, distribution };
      const median = n % 2 === 1 ? numbers[(n - 1) / 2]! : (numbers[n / 2 - 1]! + numbers[n / 2]!) / 2;
      return { ...head, kind: 'number', answered: n, scale, mean: round2(numbers.reduce((a, b) => a + b, 0) / n), median: round2(median), min: numbers[0]!, max: numbers[n - 1]!, distribution };
    }
    case 'date': {
      const tally = new Map<string, number>();
      for (const v of values) if (typeof v === 'string') tally.set(v, (tally.get(v) ?? 0) + 1);
      return { ...head, kind: 'dates', answered, values: [...tally.entries()].sort((a, b) => (a[0] < b[0] ? -1 : 1)).map(([value, c]) => ({ value, count: c })) };
    }
    default: {
      const texts = values.filter((v): v is string => typeof v === 'string');
      return { ...head, kind: 'texts', answered: texts.length, texts: shuffle ? shuffle(texts) : [...texts] };
    }
  }
}

/** Synthèse sans seuil (sondage nominatif). `responses` : nombre de réponses reçues. */
export function summarize(questions: readonly SurveyQuestion[], answers: AnswersByQuestion, responses: number, opts: { shuffle?: Shuffle } = {}): SurveySummary {
  return { status: 'ok', responses, message: null, questions: questions.map((q) => summarizeQuestion(q, answers[q.field.key] ?? [], opts.shuffle)) };
}

export interface AnonymousSummaryInput {
  questions: readonly SurveyQuestion[];
  answers: AnswersByQuestion;
  /** Nombre de bulletins déposés. */
  ballots: number;
  /** Seuil du sondage ; appliqué : `max(5, seuil)`. */
  threshold: number;
  closed: boolean;
  /** Source du mélange des commentaires : obligatoire, pour que l'ordre d'arrivée ne sorte jamais. */
  shuffle: Shuffle;
}

/** Synthèse d'un sondage anonyme, sous les règles du seuil (voir l'en-tête). */
export function anonymousSummary(input: AnonymousSummaryInput): SurveySummary {
  if (typeof input.shuffle !== 'function') throw new Error('La synthèse d’un sondage anonyme exige une source de mélange.');
  if (!input.closed) return { status: 'not-closed', responses: null, message: NOT_CLOSED_MESSAGE, questions: [] };
  const threshold = effectiveThreshold(input.threshold);
  if (!(input.ballots >= threshold)) return { status: 'insufficient', responses: null, message: INSUFFICIENT_MESSAGE, questions: [] };
  const questions = input.questions.map((q): QuestionSummary => {
    const values = (input.answers[q.field.key] ?? []).filter((v) => !isEmpty(v));
    if (values.length < threshold) return { key: q.field.key, label: q.field.label, type: q.field.type, kind: 'withheld', message: INSUFFICIENT_MESSAGE };
    return summarizeQuestion(q, values, input.shuffle);
  });
  return { status: 'ok', responses: input.ballots, message: null, questions };
}
