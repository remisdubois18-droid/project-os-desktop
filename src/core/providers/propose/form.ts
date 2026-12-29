/**
 * Formulaire proposé par l'IA à partir d'une phrase (D-1015). Une question qui remplit une rubrique en reprend la sorte, les choix et les
 * bornes : la réponse de l'IA n'en change que l'intitulé. Les autres vont à la suite du texte principal. La personne relit tout dans l'éditeur.
 */
import type { ObjectTypeDef } from '../../contracts/method';
import { FORM_MORE_PLACE, FORM_TITLE_MAX, FORM_TITLE_PLACE, fieldPlace, itemSlots, placeField, questionFor, REQUEST_SLOTS, starterForm, validateForm, type FormDefinition, type FormSlots, type FormTarget } from '../../forms';
import { plural } from '../../domain/text';
import { conditionChoices, conditionProblem, generatedOptions, newQuestion, SURVEY_INTRO_MAX, SURVEY_MAX_OPTIONS, SURVEY_MAX_QUESTIONS, SURVEY_SCALE_MAX_SPAN, SURVEY_TITLE_MAX, type QuestionKind, type SurveyQuestion } from '../../surveys';
import { cited, entries, isJson, leftOut, listOf, oneLine, pairs, plain, PROPOSE_SYSTEM_COMMON, proposeText, replyObject, said, saidLong, sizeFor, textsOf, whole, yes, type Json } from './common';

const FORM_SYSTEM =
  'Tu prépares un formulaire pour l’application Project OS, à remplir par une personne qui n’a pas l’application. ' +
  PROPOSE_SYSTEM_COMMON +
  'Forme attendue : {"titre": "…", "message": "à quoi sert ce formulaire", "cree": "clé", "questions": [{"id": "1", "question": "…", "sorte": "court", "obligatoire": "oui", "aide": "", "va_dans": "intitule"}, ' +
  '{"id": "2", "question": "…", "sorte": "choix", "choix": ["…", "…"], "va_dans": "suite", "si": {"question": "1", "reponses": ["Oui"]}}], "impossible": ""}. ' +
  '« sorte » vaut court, long, nombre, oui-non, date, choix (un seul), plusieurs ou note (avec « min » et « max »). ' +
  '« va_dans » vaut intitule (une question courte, une seule fois), la clé d’une rubrique donnée dans la demande (une seule question par rubrique, elle en prend la sorte et les choix), ou suite. ' +
  '« si » est facultatif : la question n’est posée que selon la réponse à une question oui-non, choix, plusieurs ou note placée avant. ' +
  'Ne demande pas le nom de la personne : l’application le demande déjà. ' +
  'Si une partie du besoin ne peut pas se faire ainsi, dis-la en une phrase dans « impossible ».';

const KINDS: ReadonlyMap<string, QuestionKind> = new Map([['court', 'text'], ['long', 'longtext'], ['nombre', 'number'], ['oui-non', 'boolean'], ['date', 'date'], ['choix', 'enum'], ['plusieurs', 'multienum'], ['note', 'scale']]);
const KIND_WORDS = new Map([...KINDS].map(([word, kind]) => [kind as string, word]));

/** Ce qu'une réponse peut créer : les types du projet, ou une demande. */
export interface FormKind {
  key: string;
  target: FormTarget;
  slots: FormSlots;
}
/** `types` `null` : le formulaire des demandes. */
export const formKinds = (types: readonly ObjectTypeDef[] | null): FormKind[] =>
  types === null ? [{ key: 'demande', target: { kind: 'request' }, slots: REQUEST_SLOTS }] : types.map((t) => ({ key: t.key, target: { kind: 'item', typeKey: t.key }, slots: itemSlots(t) }));

const vocabulary = (kinds: readonly FormKind[]): string[] => [
  'Ce que la réponse peut créer (clé = nom), avec ses rubriques :',
  ...kinds.flatMap(({ key, slots }) => [
    `Élément ${pairs([{ key, label: slots.label }])}${slots.text ? '' : ' (pas de place « suite »)'}`,
    ...(slots.fields.length > 0
      ? [`  Rubriques : ${slots.fields.map((f) => `${oneLine(f.key, 200)} = ${oneLine(f.label, 120)} (${KIND_WORDS.get(f.type) ?? f.type}${f.options ? ` : ${f.options.filter((o) => !o.retired).map((o) => oneLine(o.label, 120)).join(' ; ')}` : ''}${f.required ? ', obligatoire' : ''})`).join(' ; ')}`]
      : []),
  ]),
];
/** Mots de la méthode qui partent tels quels. */
export const formWords = (types: readonly ObjectTypeDef[]): string[] => vocabulary(formKinds(types));

export function buildFormRequest(p: { need: string; types: readonly ObjectTypeDef[] | null; token: string; maxTokens: number }): { system: string; text: string } {
  return { system: FORM_SYSTEM, text: proposeText([...vocabulary(formKinds(p.types)), `Propose ${sizeFor(p.maxTokens, 8, 15, 20)} questions au plus.`], p.need, p.token) };
}

export interface ProposedForm {
  definition: FormDefinition;
  warnings: string[];
}

/** Question libre, dans la forme demandée ; à défaut de choix lisibles, une réponse courte. */
function freeQuestion(row: Json, label: string, before: readonly SurveyQuestion[]): { q: SurveyQuestion; isChanged: boolean } {
  const wanted = KINDS.get(plain(said(row['sorte'], 40)));
  const told = entries(row['choix']);
  const choices = [...new Set(textsOf(told, SURVEY_MAX_OPTIONS, 120))];
  const isChoice = wanted === 'enum' || wanted === 'multienum';
  const [min, max] = [whole(row['min'], 0, 1_000_000), whole(row['max'], 0, 1_000_000)];
  const bounds = min !== null && max !== null && min < max ? { min, max } : null;
  // Une échelle trop longue pour des boutons reste un nombre entre les mêmes bornes.
  const isWide = wanted === 'scale' && bounds !== null && bounds.max - bounds.min > SURVEY_SCALE_MAX_SPAN;
  const kind: QuestionKind = wanted === undefined || (isChoice && choices.length < 2) ? 'text' : isWide ? 'number' : wanted;
  const q = newQuestion(before, label, kind);
  if (isChoice && kind !== 'text') q.field.options = generatedOptions(choices);
  if (bounds && (kind === 'scale' || isWide)) Object.assign(q.field, bounds);
  return { q, isChanged: kind !== wanted || (isChoice && choices.length < told.length) };
}

/** `null` : la réponse ne porte aucune question lisible, ou ne dit pas ce qu'elle crée. */
export function readFormReply(raw: string, types: readonly ObjectTypeDef[] | null): ProposedForm | null {
  const reply = replyObject(raw);
  if (!reply) return null;
  const kinds = formKinds(types);
  const made = cited(kinds.map((k) => ({ ...k, label: k.slots.label })), reply['cree']) ?? (kinds.length === 1 ? kinds[0] : undefined);
  if (!made) return null;
  const { slots, target } = made;
  const warnings = leftOut(reply);
  const list = listOf(reply['questions'], SURVEY_MAX_QUESTIONS - 1);
  const asked = entries(reply['questions']).slice(0, SURVEY_MAX_QUESTIONS - 1);
  const questions: SurveyQuestion[] = [];
  const places: Record<string, string> = {};
  const keyOf = new Map<string, string>();
  const wants: { key: string; si: unknown }[] = [];
  let [silent, homeless, reshaped, moved, long] = [asked.length - list.rows.length, 0, 0, 0, 0];
  for (const row of list.rows) {
    const full = said(row['question'], 1000);
    const label = said(full, 120);
    if (!label) {
      silent += 1;
      continue;
    }
    const taken = new Set(Object.values(places));
    const field = cited(slots.fields, row['va_dans']);
    const wish = plain(said(row['va_dans'], 200));
    const isTitle = wish === 'intitule' && !taken.has(FORM_TITLE_PLACE);
    let q: SurveyQuestion;
    let place: string;
    if (isTitle) {
      q = newQuestion(questions, label, 'text');
      q.field.max = FORM_TITLE_MAX;
      place = FORM_TITLE_PLACE;
      if (entries(row['choix']).length > 0) reshaped += 1;
    } else if (field && !taken.has(fieldPlace(field.key))) {
      const own = questionFor(field, false);
      const { key } = newQuestion(questions, label, 'text').field;
      q = { ...own, field: { ...own.field, key: questions.some((x) => x.field.key === own.field.key) ? key : own.field.key, label } };
      place = fieldPlace(field.key);
    } else {
      const free = freeQuestion(row, label, questions);
      if (free.isChanged) reshaped += 1;
      q = free.q;
      place = FORM_MORE_PLACE;
      if (wish !== 'suite' && wish !== '' && slots.text !== null) moved += 1;
    }
    if (place === FORM_MORE_PLACE && slots.text === null) {
      homeless += 1;
      continue;
    }
    if (isTitle || yes(row['obligatoire'])) q.field.required = true;
    // Une question trop longue garde son texte entier dans l'aide, sous l'intitulé.
    if (full.length > label.length) long += 1;
    const help = [full.length > label.length ? full : '', said(row['aide'], 500)].filter(Boolean).join(' ');
    if (help) q.field.description = help;
    questions.push(q);
    places[q.field.key] = place;
    const id = said(row['id'], 60);
    if (id && !keyOf.has(id)) keyOf.set(id, q.field.key);
    const conditions = entries(row['si']);
    if (conditions.length > 0) wants.push({ key: q.field.key, si: conditions.length === 1 && !isTitle ? conditions[0] : null });
  }
  if (questions.length === 0) return null;

  let always = 0;
  for (const { key, si: told } of wants) {
    const si: Json = isJson(told) ? told : {};
    const at = questions.findIndex((x) => x.field.key === key);
    const parent = questions.find((x) => x.field.key === keyOf.get(said(si['question'], 60)));
    const choices = (parent && conditionChoices(parent)) ?? [];
    const words = textsOf(si['reponses'], 100, 200);
    const keys = words.map((w) => cited(choices, w)?.key);
    const next: SurveyQuestion = { ...questions[at]!, askIf: { key: parent?.field.key ?? key, in: [...new Set(keys.filter((k) => k !== undefined))] } };
    // Une réponse citée qui n'existe pas : la question se pose toujours, plutôt que de manquer.
    if (words.length > 0 && !keys.includes(undefined) && conditionProblem(questions.map((x, i) => (i === at ? next : x)), at) === null) questions[at] = next;
    else always += 1;
  }

  if (!Object.values(places).includes(FORM_TITLE_PLACE)) {
    const label = starterForm(target, slots).questionnaire.questions[0]!.field.label;
    const q = newQuestion(questions, label, 'text');
    Object.assign(q.field, { required: true, max: FORM_TITLE_MAX });
    questions.unshift(q);
    places[q.field.key] = FORM_TITLE_PLACE;
    warnings.push(`La question « ${label} » est ajoutée : elle donne l’intitulé de la fiche.`);
  }
  if (list.over > 0) warnings.push(`${plural(list.over, 'question de trop n’est pas reprise', 'questions de trop ne sont pas reprises')} : un formulaire en a ${SURVEY_MAX_QUESTIONS} au plus.`);
  if (silent > 0) warnings.push(`${plural(silent, 'question sans texte lisible n’est pas reprise', 'questions sans texte lisible ne sont pas reprises')}.`);
  if (homeless > 0) warnings.push(`${plural(homeless, 'question n’est pas reprise', 'questions ne sont pas reprises')} : aucune rubrique de « ${slots.label} » ne reçoit la réponse.`);
  if (reshaped > 0) warnings.push(`${plural(reshaped, 'question change de forme', 'questions changent de forme')} : la forme demandée n’existe pas ici, ou ses choix ne conviennent pas.`);
  if (moved > 0) warnings.push(`${plural(moved, 'réponse ira', 'réponses iront')} à la suite du texte : la rubrique demandée n’existe pas, ou une autre question la remplit déjà.`);
  if (long > 0) warnings.push(`${plural(long, 'question trop longue est raccourcie', 'questions trop longues sont raccourcies')} : son texte entier est dans l’aide.`);
  if (always > 0) warnings.push(`${plural(always, 'question sera toujours posée', 'questions seront toujours posées')} : la réponse dont elle dépend n’a pas été comprise.`);
  const missing = slots.fields.filter((f) => f.required && f.visibleWhen === undefined && !Object.values(places).some((p) => placeField(p) === f.key)).map((f) => `« ${f.label} »`);
  if (missing.length > 0) warnings.push(`Aucune question ne remplit ${missing.join(', ')}, obligatoire dans la fiche : vous le remplirez en relisant chaque réponse.`);
  const definition: FormDefinition = { questionnaire: { title: said(reply['titre'], SURVEY_TITLE_MAX) || slots.label, intro: saidLong(reply['message'], SURVEY_INTRO_MAX), info: '', questions }, target, places };
  const checked = validateForm(definition, slots);
  return checked.ok ? { definition: checked.definition, warnings } : { definition, warnings: [...warnings, ...checked.issues.map((i) => i.message)] };
}
