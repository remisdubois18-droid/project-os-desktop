/**
 * Formulaire à faire remplir par quelqu'un qui n'a pas Project OS (D-702). Fonctions pures.
 *
 * Un formulaire est un questionnaire (mêmes questions, mêmes contrôles que les sondages) auquel s'ajoute une **destination** : une demande du
 * portefeuille, ou un élément du projet (un risque, une action…). Chaque question dit où va sa réponse : dans l'intitulé, dans une rubrique de la
 * fiche, ou à la suite du texte principal (« Question : réponse »).
 */
import { z } from 'zod';
import type { FieldValue, FieldValues } from '../contracts/entities';
import type { Issue } from '../contracts/errors';
import { REQUEST_URGENCY_LABELS, type RequestUrgency } from '../contracts/api/portfolio-demand';
import { keySchema, type FieldDef, type ObjectTypeDef } from '../contracts/method';
import { displayValue } from '../domain/fields';
import { numberBounds } from '../domain/number-format';
import { SURVEY_MAX_OPTIONS, SURVEY_MAX_QUESTIONS, SURVEY_QUESTION_TYPES, QuestionnaireSchema, validateQuestionnaire, type SurveyQuestion, type SurveyQuestionType } from '../surveys/model';
import { SURVEY_SCALE_MAX_SPAN } from '../surveys/conditions';

export const FORM_TITLE_PLACE = 'title';
/** À la suite du texte principal, avec l'intitulé de la question. */
export const FORM_MORE_PLACE = 'more';
const FIELD_PREFIX = 'field:';
export const fieldPlace = (key: string): string => `${FIELD_PREFIX}${key}`;
export const placeField = (place: string): string | null => (place.startsWith(FIELD_PREFIX) ? place.slice(FIELD_PREFIX.length) : null);

/** Longueur d'un intitulé : celle d'une demande et d'un élément. */
export const FORM_TITLE_MAX = 200;

export const FormTargetSchema = z.discriminatedUnion('kind', [z.strictObject({ kind: z.literal('request') }), z.strictObject({ kind: z.literal('item'), typeKey: keySchema })]);
export type FormTarget = z.infer<typeof FormTargetSchema>;

export const FormDefinitionSchema = z.strictObject({
  questionnaire: QuestionnaireSchema,
  target: FormTargetSchema,
  places: z.record(keySchema, z.string().max(80)).refine((p) => Object.keys(p).length <= SURVEY_MAX_QUESTIONS, 'Trop de questions.'),
});
export type FormDefinition = z.infer<typeof FormDefinitionSchema>;

/** Ce qu'une réponse peut remplir : les rubriques de la destination, et le texte principal où vont les autres réponses. */
export interface FormSlots {
  label: string;
  fields: FieldDef[];
  /** Rubrique de texte long qui reçoit les réponses sans rubrique ; `null` : la destination n'en a pas. */
  text: string | null;
}

const urgencies = Object.entries(REQUEST_URGENCY_LABELS) as [RequestUrgency, string][];
/** Rubriques d'une demande, sous les noms et les tailles de `portfolio.createRequest`. Le demandeur est la personne qui répond. */
export const REQUEST_SLOTS: FormSlots = {
  label: 'Demande',
  fields: [
    { key: 'direction', label: 'Direction ou service', type: 'text', max: 120 },
    { key: 'sponsor', label: 'Commanditaire pressenti', type: 'text', max: 200 },
    { key: 'need', label: 'Besoin exprimé', type: 'longtext', max: 10_000 },
    { key: 'expectedResult', label: 'Résultat attendu et bénéfices', type: 'longtext', max: 10_000 },
    { key: 'constraints', label: 'Contraintes connues', type: 'longtext', max: 10_000 },
    { key: 'desiredDate', label: 'Date souhaitée', type: 'date' },
    { key: 'urgency', label: 'Urgence', type: 'enum', options: urgencies.map(([key, label]) => ({ key, label })) },
  ],
  text: 'need',
};

/**
 * Une rubrique qu'une personne de l'extérieur peut remplir : ni calculée, ni liée aux personnes ou aux éléments du projet, ni liste qui dépend
 * d'une autre.
 */
function askable(f: FieldDef): boolean {
  if (!(SURVEY_QUESTION_TYPES as readonly string[]).includes(f.type) || f.formula !== undefined || f.optionsFrom !== undefined) return false;
  const choices = openOptions(f).length;
  return (f.type !== 'enum' && f.type !== 'multienum') || (choices >= 2 && choices <= SURVEY_MAX_OPTIONS);
}
const openOptions = (f: FieldDef) => (f.options ?? []).filter((o) => !o.retired);

export function itemSlots(type: Pick<ObjectTypeDef, 'label' | 'fields'>): FormSlots {
  const fields = type.fields.filter(askable);
  return { label: type.label, fields, text: fields.find((f) => f.type === 'longtext')?.key ?? null };
}

/** Rubriques de la destination ; `null` : la méthode du projet n'a plus ce type d'élément. */
export function slotsOf(target: FormTarget, types: readonly Pick<ObjectTypeDef, 'key' | 'label' | 'fields'>[]): FormSlots | null {
  if (target.kind === 'request') return REQUEST_SLOTS;
  const type = types.find((t) => t.key === target.typeKey);
  return type ? itemSlots(type) : null;
}

/** Longueur proposée pour une réponse : assez pour s'expliquer, assez court pour que le texte principal les reçoive toutes. */
const ANSWER_MAX = { text: 200, longtext: 5000 } as const;

/** Clé d'une question : celle de sa rubrique, sous la forme admise (« expectedResult » d'une demande devient « expected_result »). */
const questionKey = (field: string): string => field.replace(/[A-Z]/g, (c) => `_${c.toLowerCase()}`);

/** Question proposée pour une rubrique : même sorte, mêmes choix, mêmes bornes. */
export function questionFor(f: FieldDef, required = f.required === true): SurveyQuestion {
  const field: SurveyQuestion['field'] = { key: questionKey(f.key), label: f.label, type: f.type as SurveyQuestionType };
  // Un champ demandé sous condition n'est pas toujours là : la relecture le réclame si la condition est remplie.
  if (required && f.visibleWhen === undefined) field.required = true;
  if (f.description) field.description = f.description;
  if (f.type === 'enum' || f.type === 'multienum') field.options = openOptions(f).map((o) => ({ key: o.key, label: o.label }));
  if (f.type === 'text' || f.type === 'longtext') field.max = Math.min(f.max ?? ANSWER_MAX[f.type], ANSWER_MAX[f.type]);
  if (f.type === 'number') Object.assign(field, numberBounds(f));
  return f.format === 'rating' && (field.max ?? 0) <= SURVEY_SCALE_MAX_SPAN ? { field, display: 'scale' } : { field };
}

/** Clé libre pour la question de l'intitulé : une rubrique du type peut s'appeler « title ». */
function titleKey(fields: readonly FieldDef[]): string {
  let key = 'intitule';
  while (fields.some((f) => f.key === key)) key += '_x';
  return key;
}

/** Formulaire de départ : l'intitulé, puis une question par rubrique que la personne peut remplir. */
export function starterForm(target: FormTarget, slots: FormSlots): FormDefinition {
  const title = titleKey(slots.fields);
  const fields = slots.fields.slice(0, SURVEY_MAX_QUESTIONS - 1);
  const request = target.kind === 'request';
  return {
    questionnaire: {
      title: request ? 'Demande de projet' : slots.label,
      intro: '',
      info: '',
      questions: [
        { field: { key: title, label: request ? 'Votre demande en une phrase' : 'Intitulé', type: 'text', required: true, max: FORM_TITLE_MAX } },
        ...fields.map((f) => questionFor(f, request ? f.key === 'need' : f.required === true)),
      ],
    },
    target,
    places: { [title]: FORM_TITLE_PLACE, ...Object.fromEntries(fields.map((f) => [questionKey(f.key), fieldPlace(f.key)])) },
  };
}

/** Une réponse à `q` entre-t-elle dans la rubrique `f` sans être changée ? */
export function fits(q: SurveyQuestion, f: FieldDef): boolean {
  const { type, options } = q.field;
  if (type === 'text') return f.type === 'text' || f.type === 'longtext';
  if (type !== f.type) return false;
  if (type !== 'enum' && type !== 'multienum') return true;
  const known = new Set(openOptions(f).map((o) => o.key));
  return (options ?? []).every((o) => known.has(o.key));
}

/** Rubriques où peut aller la réponse à `q`, sans regarder les autres questions. */
export const placesFor = (q: SurveyQuestion, slots: FormSlots): string[] => [
  ...(q.field.type === 'text' ? [FORM_TITLE_PLACE] : []),
  ...slots.fields.filter((f) => fits(q, f)).map((f) => fieldPlace(f.key)),
  ...(slots.text ? [FORM_MORE_PLACE] : []),
];

export function placeLabel(place: string, slots: FormSlots): string {
  if (place === FORM_TITLE_PLACE) return 'Intitulé';
  const text = slots.fields.find((f) => f.key === slots.text)?.label ?? '';
  if (place === FORM_MORE_PLACE) return `À la suite de « ${text} »`;
  return slots.fields.find((f) => f.key === placeField(place))?.label ?? 'Rubrique retirée de la méthode';
}

/** Formulaire lisible, d'où qu'il vienne : la forme fermée, et les bornes d'un questionnaire. `null` : il ne sert plus. */
export function parseFormDefinition(raw: unknown): FormDefinition | null {
  const read = FormDefinitionSchema.safeParse(raw);
  return read.success && validateQuestionnaire(read.data.questionnaire).ok ? read.data : null;
}

export type FormCheck = { ok: true; definition: FormDefinition } | { ok: false; issues: Issue[] };

/** Questionnaire valide, une question obligatoire pour l'intitulé, et une place possible pour chaque réponse. */
export function validateForm(raw: unknown, slots: FormSlots): FormCheck {
  const parsed = FormDefinitionSchema.safeParse(raw);
  const given = typeof raw === 'object' && raw !== null ? (raw as { questionnaire?: unknown }).questionnaire : null;
  const checked = validateQuestionnaire(given);
  if (!checked.ok) return { ok: false, issues: checked.issues };
  if (!parsed.success) return { ok: false, issues: parsed.error.issues.map((i) => ({ path: i.path.join('.'), message: i.message })) };
  const { target, places } = parsed.data;
  const { questions } = checked.questionnaire;
  const issues: Issue[] = [];
  const taken = new Set<string>();
  questions.forEach((q, i) => {
    const place = places[q.field.key];
    const say = (message: string) => issues.push({ path: `questions.${i}`, message: `« ${q.field.label} » : ${message}` });
    if (place === undefined || !placesFor(q, slots).includes(place)) return say('choisissez où va la réponse.');
    if (place === FORM_MORE_PLACE) return;
    if (taken.has(place)) say(`une autre question remplit déjà « ${placeLabel(place, slots)} ».`);
    taken.add(place);
    if (place === FORM_TITLE_PLACE && !q.field.required) say('la question de l’intitulé est obligatoire.');
    if (place === FORM_TITLE_PLACE && q.askIf) say('la question de l’intitulé est toujours posée.');
  });
  if (!taken.has(FORM_TITLE_PLACE)) issues.push({ path: 'places', message: 'Une question courte et obligatoire doit donner l’intitulé.' });
  if (issues.length) return { ok: false, issues };
  const kept = Object.fromEntries(questions.map((q) => [q.field.key, places[q.field.key]!]));
  return { ok: true, definition: { questionnaire: checked.questionnaire, target, places: kept } };
}

/** Fiche proposée à partir d'une réponse. Rien n'est créé : la personne la relit, la complète, puis la confirme. */
export interface FormDraft {
  title: string;
  fields: FieldValues;
  /** « Question : réponse » qu'aucun champ de la fiche ne reçoit : montrées, pour que la personne les recopie si elle y tient. */
  unplaced: string[];
}

/**
 * Range chaque réponse à sa place. Les réponses sans rubrique, et le nom de la personne pour un élément, s'ajoutent au texte principal. Une
 * rubrique que la méthode n'a plus, ou plus sous cette forme, laisse sa réponse dans ce texte ; sans texte principal, elle est dite à part.
 */
export function draftFrom(def: FormDefinition, slots: FormSlots, respondentName: string, answers: FieldValues): FormDraft {
  const fields: FieldValues = {};
  const more: string[] = [];
  let title = '';
  for (const q of def.questionnaire.questions) {
    const value = Object.hasOwn(answers, q.field.key) ? answers[q.field.key] : null;
    if (value === undefined || value === null) continue;
    const place = def.places[q.field.key] ?? FORM_MORE_PLACE;
    const slot = slots.fields.find((f) => f.key === placeField(place));
    if (place === FORM_TITLE_PLACE) title = String(value);
    else if (slot && fits(q, slot)) fields[slot.key] = value as FieldValue;
    else more.push(`${q.field.label} : ${displayValue(q.field, value as FieldValue)}`);
  }
  if (!slots.text) return { title, fields, unplaced: more };
  if (def.target.kind === 'item') more.push(`Transmis par ${respondentName}`);
  if (more.length) {
    const main = fields[slots.text];
    fields[slots.text] = [...(typeof main === 'string' ? [main, ''] : []), ...more].join('\n');
  }
  return { title, fields, unplaced: [] };
}
