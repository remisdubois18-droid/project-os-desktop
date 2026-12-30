/**
 * Sondages — forme d'un questionnaire et contrôle d'une réponse (chantier SONDAGES, D-258 ; étude
 * `docs/conception/SONDAGES_2026-11-18.md`). Fonctions pures : le serveur fait autorité, l'écran les emploie pour le retour immédiat.
 *
 * Une question **est** un champ de méthode (`FieldDef`), restreint : sept types permis, aucune clé de calcul, de référence ni de
 * valeur par défaut (une réponse préremplie fausse un avis ; un champ « personne » proposerait des noms à un répondant). Deux
 * ajouts : l'affichage `scale` (boutons de note) d'un nombre à bornes entières, et la condition `askIf` (`conditions.ts`, D-970).
 * Le contrat de méthode n'est pas modifié.
 *
 * Une réponse est contrôlée par les aides de `domain/fields.ts` (`initialFieldValues`, `missingRequired`,
 * `normalizeFieldValue`) : aucune seconde règle (CH-12). Deux bornes propres au sondage s'y ajoutent, parce que ces aides ne
 * les portent pas : la longueur d'un texte (`max` de la question) et la note entière d'une échelle.
 */
import { z } from 'zod';
import type { FieldValue } from '../contracts/entities';
import type { Issue } from '../contracts/errors';
import { FormLayoutSchema, OptionSchema, keySchema, labelSchema, type FieldDef, type OptionDef } from '../contracts/method';
import { LONGTEXT_MAX, TEXT_MAX, initialFieldValues, isEmpty, missingRequired, type NormalizeResult } from '../domain/fields';
import { newField } from '../studio/editing';
import { askedQuestions, conditionProblem, SURVEY_SCALE_MAX_SPAN, SurveyConditionSchema, tidyCondition } from './conditions';

/** Types de question permis (étude § 1.1). */
export const SURVEY_QUESTION_TYPES = ['text', 'longtext', 'number', 'boolean', 'date', 'enum', 'multienum'] as const;
export type SurveyQuestionType = (typeof SURVEY_QUESTION_TYPES)[number];

export const SURVEY_MODES = ['named', 'anonymous'] as const;
export type SurveyMode = (typeof SURVEY_MODES)[number];
export const SURVEY_MODE_LABELS: Record<SurveyMode, string> = { named: 'Nominatif', anonymous: 'Anonyme' };

export const SURVEY_STATES = ['draft', 'open', 'closed'] as const;
export type SurveyState = (typeof SURVEY_STATES)[number];
export const SURVEY_STATE_LABELS: Record<SurveyState, string> = { draft: 'Brouillon', open: 'Ouvert', closed: 'Clos' };

/** Seuil d'anonymat : jamais moins de cinq réponses avant de montrer une synthèse anonyme (question 1 au propriétaire, valeur prudente). */
export const SURVEY_MIN_THRESHOLD = 5;
export const SURVEY_MAX_THRESHOLD = 1000;
export const SURVEY_MAX_QUESTIONS = 50;
export const SURVEY_MAX_OPTIONS = 30;
/** Longueur proposée d'un commentaire (étude § 2.2) : posée dans `max` de la question, modifiable par l'organisateur. */
export const SURVEY_TEXT_ANSWER_MAX = 2000;
export const SURVEY_TITLE_MAX = 200;
export const SURVEY_INTRO_MAX = 2000;
export const SURVEY_INFO_MAX = 2000;

const TYPE_LABELS: Record<string, string> = { person: 'personne', reference: 'référence', url: 'adresse web' };
const FORBIDDEN_KEYS: Record<string, string> = {
  formula: 'Une question de sondage n’est jamais calculée.',
  refType: 'Une question de sondage ne désigne jamais un élément du projet.',
  defaultValue: 'Une question de sondage n’a pas de réponse préremplie : elle fausserait l’avis.',
};

const SurveyFieldSchema = z.strictObject({
  key: keySchema,
  label: labelSchema,
  type: z.enum(SURVEY_QUESTION_TYPES),
  required: z.boolean().optional(),
  description: z.string().max(2000).optional(),
  options: z.array(OptionSchema.omit({ color: true }).strict()).max(SURVEY_MAX_OPTIONS).optional(),
  min: z.number().optional(),
  max: z.number().optional(),
});

export const SurveyQuestionSchema = z.strictObject({
  field: SurveyFieldSchema,
  /** Affichage en boutons de note d'un nombre à bornes entières. */
  display: z.literal('scale').optional(),
  /** Posée seulement selon la réponse à une question placée avant (D-970) ; absente : toujours posée. */
  askIf: SurveyConditionSchema.optional(),
});
export type SurveyQuestion = z.infer<typeof SurveyQuestionSchema>;

export const QuestionnaireSchema = z.strictObject({
  title: z.string().trim().min(1, 'Le titre du sondage est obligatoire.').max(SURVEY_TITLE_MAX),
  /** Consigne montrée en tête du questionnaire. */
  intro: z.string().max(SURVEY_INTRO_MAX),
  /** Texte d'information sur l'usage des réponses, montré en tête de la page de réponse. */
  info: z.string().max(SURVEY_INFO_MAX),
  questions: z.array(SurveyQuestionSchema).min(1, 'Un sondage porte au moins une question.').max(SURVEY_MAX_QUESTIONS),
  layout: FormLayoutSchema.optional(),
});
export type Questionnaire = z.infer<typeof QuestionnaireSchema>;

export type QuestionnaireCheck = { ok: true; questionnaire: Questionnaire } | { ok: false; issues: Issue[] };

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const isInt = (n: unknown): n is number => typeof n === 'number' && Number.isInteger(n);

/** Règles d'une question que le schéma ne porte pas : options, bornes, échelle. */
function questionIssues(q: SurveyQuestion, path: string): Issue[] {
  const f = q.field;
  const issues: Issue[] = [];
  const say = (message: string) => issues.push({ path, message });
  const name = `« ${f.label} »`;
  const choice = f.type === 'enum' || f.type === 'multienum';
  if (choice) {
    const options = f.options ?? [];
    if (options.length < 2) say(`${name} : une question à choix propose au moins deux options.`);
    if (new Set(options.map((o) => o.key)).size !== options.length) say(`${name} : deux options portent la même clé.`);
  } else if (f.options !== undefined) say(`${name} : seules les questions à choix portent des options.`);
  if (f.type === 'text' || f.type === 'longtext') {
    const limit = f.type === 'text' ? TEXT_MAX : LONGTEXT_MAX;
    if (f.min !== undefined) say(`${name} : un texte n’a pas de minimum.`);
    if (f.max !== undefined && (!isInt(f.max) || f.max < 1 || f.max > limit)) say(`${name} : la longueur maximale est un nombre entier entre 1 et ${limit}.`);
  } else if (f.type === 'number') {
    if (f.min !== undefined && f.max !== undefined && f.min > f.max) say(`${name} : le minimum dépasse le maximum.`);
  } else if (f.min !== undefined || f.max !== undefined) say(`${name} : seuls un nombre ou un texte portent des bornes.`);
  if (q.display === 'scale') {
    if (f.type !== 'number') say(`${name} : seule une question « nombre » s’affiche en échelle de note.`);
    else if (!isInt(f.min) || !isInt(f.max) || f.min >= f.max) say(`${name} : une échelle de note a deux bornes entières, la première plus petite que la seconde.`);
    else if (f.max - f.min > SURVEY_SCALE_MAX_SPAN) say(`${name} : une échelle de note compte au plus ${SURVEY_SCALE_MAX_SPAN + 1} valeurs.`);
  }
  return issues;
}

/**
 * Valide un questionnaire venu d'un écran ou d'un fichier : schéma strict (toute clé inconnue est refusée), puis règles des
 * questions. Les refus les plus attendus (type ou clé interdits) ont leur phrase ; aucun message ne recopie une valeur lue.
 */
export function validateQuestionnaire(raw: unknown): QuestionnaireCheck {
  const issues: Issue[] = [];
  if (isRecord(raw) && Array.isArray(raw.questions)) {
    raw.questions.forEach((q, i) => {
      const field = isRecord(q) && isRecord(q.field) ? q.field : null;
      if (!field) return;
      const path = `questions.${i}`;
      if (typeof field.type === 'string' && TYPE_LABELS[field.type]) issues.push({ path, message: `Le type « ${TYPE_LABELS[field.type]} » n’est pas permis dans un sondage.` });
      for (const [key, message] of Object.entries(FORBIDDEN_KEYS)) if (key in field) issues.push({ path, message });
    });
  }
  if (issues.length) return { ok: false, issues };
  const parsed = QuestionnaireSchema.safeParse(raw);
  if (!parsed.success) {
    return { ok: false, issues: parsed.error.issues.map((i) => ({ path: i.path.join('.'), message: i.code === 'unrecognized_keys' ? 'Information inconnue : ce questionnaire n’est pas accepté.' : i.message })) };
  }
  const questionnaire = parsed.data;
  const keys = questionnaire.questions.map((q) => q.field.key);
  if (new Set(keys).size !== keys.length) issues.push({ path: 'questions', message: 'Deux questions portent la même clé.' });
  questionnaire.questions.forEach((q, i) => {
    issues.push(...questionIssues(q, `questions.${i}`));
    const problem = conditionProblem(questionnaire.questions, i);
    if (problem) issues.push({ path: `questions.${i}`, message: `« ${q.field.label} » : ${problem}` });
  });
  return issues.length ? { ok: false, issues } : { ok: true, questionnaire: { ...questionnaire, questions: questionnaire.questions.map((q) => tidyCondition(questionnaire.questions, q)) } };
}

/** Champs des questions, pour les aides du noyau (`layoutSections`, `displayValue`…). */
export function questionFields(questions: readonly SurveyQuestion[]): FieldDef[] {
  return questions.map((q) => q.field);
}

export interface AnswersCheck extends NormalizeResult {
  /** Questions qui n'étaient pas posées, et qui portaient pourtant une réponse. */
  notAsked: SurveyQuestion[];
}

/**
 * Contrôle d'une réponse : valeurs normalisées et refus lisibles. Aides existantes seulement, plus les deux bornes propres
 * au sondage (longueur d'un texte, note entière d'une échelle). Une question qui n'est pas posée (D-970) n'est ni exigée, ni gardée : si une
 * réponse y était donnée, elle est dite dans `notAsked`.
 */
export function checkAnswers(questions: readonly SurveyQuestion[], raw: Record<string, unknown>): AnswersCheck {
  const read = initialFieldValues(questionFields(questions), raw);
  const asked = askedQuestions(questions, read.values);
  const off = questions.filter((q) => !asked.includes(q));
  const offKeys = new Set(off.map((q) => q.field.key));
  const values = Object.fromEntries(Object.entries(read.values).filter(([k]) => !offKeys.has(k)));
  const out: Issue[] = read.issues.filter((i) => !offKeys.has(i.path?.replace(/^fields\./, '') ?? ''));
  for (const q of asked) {
    const f = q.field;
    const value = values[f.key];
    if ((f.type === 'text' || f.type === 'longtext') && typeof value === 'string' && f.max !== undefined && value.length > f.max) {
      out.push({ path: `fields.${f.key}`, message: `« ${f.label} » dépasse ${f.max} caractères.` });
    }
    if (q.display === 'scale' && typeof value === 'number' && !Number.isInteger(value)) {
      out.push({ path: `fields.${f.key}`, message: `« ${f.label} » doit être une note entière.` });
    }
  }
  // Une question déjà refusée n'est pas dite « obligatoire » en plus.
  const refused = new Set(out.map((i) => i.path));
  out.push(...missingRequired(questionFields(asked), values).filter((i) => !refused.has(i.path)));
  return { values, issues: out, notAsked: off.filter((q) => Object.hasOwn(raw, q.field.key) && !isEmpty(raw[q.field.key] as FieldValue)) };
}

/**
 * Options à clés générées (`c1`, `c2`…) : une date ou un créneau ne peut pas servir de clé (`keySchema`), il reste un libellé.
 * `taken` : clés déjà prises (jamais réattribuées, même après un retrait).
 */
export function generatedOptions(labels: readonly string[], taken: readonly string[] = []): OptionDef[] {
  // On repart après le plus grand numéro connu : une clé retirée du milieu n'est pas reprise par une autre option.
  let n = Math.max(0, ...taken.map((k) => (/^c(\d+)$/.exec(k) ? Number(k.slice(1)) : 0)));
  return labels.map((label) => ({ key: `c${++n}`, label }));
}

/** Sortes de question proposées par l'éditeur : les sept types, plus l'échelle de note. */
export const QUESTION_KINDS = ['scale', 'boolean', 'enum', 'multienum', 'longtext', 'text', 'number', 'date'] as const;
export type QuestionKind = (typeof QUESTION_KINDS)[number];
export const QUESTION_KIND_LABELS: Record<QuestionKind, string> = {
  scale: 'Note sur une échelle',
  boolean: 'Oui ou non',
  enum: 'Un choix',
  multienum: 'Plusieurs choix',
  longtext: 'Commentaire',
  text: 'Réponse courte',
  number: 'Nombre',
  date: 'Date',
};

export function kindOf(q: SurveyQuestion): QuestionKind {
  return q.display === 'scale' ? 'scale' : q.field.type;
}

/** Nouvelle question, clé unique (aides du Studio : `newField`, `uniqueFieldKey`). */
export function newQuestion(questions: readonly SurveyQuestion[], label: string, kind: QuestionKind): SurveyQuestion {
  const type: SurveyQuestionType = kind === 'scale' ? 'number' : kind;
  // La clé d'une question retirée, encore citée par une condition, n'est pas reprise : la condition viserait une autre question.
  const cited = questions.flatMap((q): FieldDef[] => (q.askIf ? [{ key: q.askIf.key, label: q.askIf.key, type: 'text' }] : []));
  const created = newField([...questionFields(questions), ...cited], label, type);
  const field: SurveyQuestion['field'] = { key: created.key, label: created.label, type };
  if (kind === 'scale') return { field: { ...field, min: 1, max: 5 }, display: 'scale' };
  if (type === 'enum' || type === 'multienum') field.options = generatedOptions(['Option 1', 'Option 2']);
  if (type === 'longtext') field.max = SURVEY_TEXT_ANSWER_MAX;
  return { field };
}

/** Seuil appliqué : celui du sondage, jamais sous `SURVEY_MIN_THRESHOLD`. */
export function effectiveThreshold(threshold: number): number {
  return Number.isFinite(threshold) ? Math.max(SURVEY_MIN_THRESHOLD, Math.floor(threshold)) : SURVEY_MIN_THRESHOLD;
}

export type SurveyTransition = { ok: true; state: SurveyState } | { ok: false; message: string };

/**
 * États d'un sondage : brouillon → ouvert → clos. Un sondage nominatif clos se rouvre ; un sondage anonyme clos jamais
 * (l'organisateur lirait la réponse suivante par différence entre deux synthèses) : une copie reste possible.
 */
export function surveyTransition(state: SurveyState, mode: SurveyMode, action: 'open' | 'close'): SurveyTransition {
  if (action === 'open') {
    if (state === 'draft') return { ok: true, state: 'open' };
    if (state === 'open') return { ok: false, message: 'Ce sondage est déjà ouvert.' };
    if (mode === 'anonymous') return { ok: false, message: 'Un sondage anonyme clos ne se rouvre pas : faites-en une copie.' };
    return { ok: true, state: 'open' };
  }
  if (state === 'open') return { ok: true, state: 'closed' };
  return { ok: false, message: state === 'draft' ? 'Ce sondage n’est pas encore ouvert.' : 'Ce sondage est déjà clos.' };
}

/** Change la sorte d'une question en gardant sa clé, son libellé, son aide et son caractère obligatoire ; options et bornes repartent des valeurs de départ. */
export function changeQuestionKind(q: SurveyQuestion, kind: QuestionKind): SurveyQuestion {
  if (kindOf(q) === kind) return q;
  const fresh = newQuestion([], q.field.label || 'Question', kind);
  const field: SurveyQuestion['field'] = { ...fresh.field, key: q.field.key, label: q.field.label };
  if (q.field.required) field.required = true;
  if (q.field.description) field.description = q.field.description;
  return { field, ...(fresh.display ? { display: fresh.display } : {}), ...(q.askIf ? { askIf: q.askIf } : {}) };
}

/** Texte d'un problème de questionnaire pour l'écran : « Question 2 : … » quand le chemin désigne une question. */
export function questionnaireIssueText(issue: Issue): string {
  const m = /^questions\.(\d+)/.exec(issue.path ?? '');
  return m ? `Question ${Number(m[1]) + 1} : ${issue.message}` : issue.message;
}
