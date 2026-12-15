/**
 * Sondages — réponse par fichier (chantier SONDAGES, D-258 ; façon D de l'étude), **sondages nominatifs seulement**.
 *
 * Deux fichiers JSON, petits et stricts :
 * - le **fichier de questionnaire**, que l'organisateur remet (courriel, clé, dossier partagé) : titre, consigne, information,
 *   questions, et une clé de formulaire (`formKey`). Il ne porte **aucun identifiant interne** : ni projet, ni sondage, ni compte
 *   (même règle que la copie invitée d'une réunion) ;
 * - le **fichier de réponse**, que la personne écrit depuis son application et renvoie : la clé du formulaire, une valeur
 *   aléatoire à usage unique (`nonce`, qui fait refuser un second import du même fichier), son nom et ses réponses.
 *
 * Un fichier reçu est une entrée hostile : taille bornée, JSON seul, clés interdites refusées (`findForbiddenKey`), textes
 * propres (`isCleanText`), schéma strict, version connue. **Aucun message ne recopie une valeur lue.**
 *
 * Un sondage anonyme n'a pas de fichier : celui qui reçoit un fichier sait qui le lui envoie (réponse du propriétaire du
 * 2026-11-19, « Non, anonymat total »). `buildFormFile` le refuse.
 */
import { z } from 'zod';
import type { FieldValues } from '../contracts/entities';
import { renderCommunication } from '../communications';
import type { CommunicationFormat } from '../communications';
import { findForbiddenKey, isCleanText } from '../domain/project-file';
import { QuestionnaireSchema, checkAnswers, validateQuestionnaire, type Questionnaire, type SurveyMode } from './model';

export const SURVEY_FORM_FORMAT = 'project-os/sondage-questionnaire';
export const SURVEY_RESPONSE_FORMAT = 'project-os/sondage-reponse';
export const SURVEY_FILE_VERSION = 1;
export const SURVEY_FORM_EXTENSION = 'possondage';
export const SURVEY_RESPONSE_EXTENSION = 'posreponse';
/** Taille maximale d'un fichier lu (octets) : très au-delà d'un questionnaire réel. */
export const SURVEY_FILE_MAX_BYTES = 1024 * 1024;
export const SURVEY_FILE_NAME_MAX = 200;

const key = z.string().regex(/^[0-9a-f-]{16,64}$/, 'Clé invalide.');

export const SurveyFormFileSchema = z.strictObject({
  format: z.literal(SURVEY_FORM_FORMAT),
  version: z.literal(SURVEY_FILE_VERSION),
  formKey: key,
  questionnaire: QuestionnaireSchema,
});
export type SurveyFormFile = z.infer<typeof SurveyFormFileSchema>;

export const SurveyResponseFileSchema = z.strictObject({
  format: z.literal(SURVEY_RESPONSE_FORMAT),
  version: z.literal(SURVEY_FILE_VERSION),
  formKey: key,
  nonce: key,
  respondentName: z.string().trim().min(1).max(SURVEY_FILE_NAME_MAX),
  answers: z.record(z.string().max(200), z.union([z.string().max(100_000), z.number(), z.boolean(), z.array(z.string().max(200)).max(100)])),
});
export type SurveyResponseFile = z.infer<typeof SurveyResponseFileSchema>;

export type FileRead<T> = { ok: true; file: T } | { ok: false; message: string };

const NOT_A_FORM = 'Ce fichier n’est pas un questionnaire de sondage lisible par cette version de l’application.';
const NOT_A_RESPONSE = 'Ce fichier n’est pas une réponse à un sondage lisible par cette version de l’application.';
const TOO_BIG = 'Ce fichier est trop volumineux pour être un fichier de sondage.';

function allTextClean(value: unknown): boolean {
  if (typeof value === 'string') return isCleanText(value);
  if (Array.isArray(value)) return value.every(allTextClean);
  if (value && typeof value === 'object') return Object.entries(value).every(([k, v]) => isCleanText(k) && allTextClean(v));
  return true;
}

/** Lecture prudente commune : taille, JSON, clés interdites, textes propres. Jamais d'exception, jamais de valeur recopiée. */
function parseGuarded(text: string, failure: string): { ok: true; value: unknown } | { ok: false; message: string } {
  if (text.length > SURVEY_FILE_MAX_BYTES) return { ok: false, message: TOO_BIG };
  let value: unknown;
  try {
    value = JSON.parse(text.charCodeAt(0) === 0xfeff ? text.slice(1) : text);
  } catch {
    return { ok: false, message: failure };
  }
  if (value === null || typeof value !== 'object' || Array.isArray(value) || findForbiddenKey(value) || !allTextClean(value)) return { ok: false, message: failure };
  return { ok: true, value };
}

/** Contenu du fichier de questionnaire. Refusé pour un sondage anonyme. */
export function buildFormFile(input: { mode: SurveyMode; formKey: string; questionnaire: Questionnaire }): string {
  if (input.mode !== 'named') throw new Error('Un sondage anonyme n’a pas de fichier de questionnaire.');
  const file: SurveyFormFile = { format: SURVEY_FORM_FORMAT, version: SURVEY_FILE_VERSION, formKey: input.formKey, questionnaire: input.questionnaire };
  return `${JSON.stringify(SurveyFormFileSchema.parse(file), null, 2)}\n`;
}

export function parseFormFile(text: string): FileRead<SurveyFormFile> {
  const guarded = parseGuarded(text, NOT_A_FORM);
  if (!guarded.ok) return guarded;
  const parsed = SurveyFormFileSchema.safeParse(guarded.value);
  if (!parsed.success) return { ok: false, message: NOT_A_FORM };
  // Règles du questionnaire (types permis, échelle, options) : les mêmes que pour un sondage créé à l'écran.
  const checked = validateQuestionnaire(parsed.data.questionnaire);
  if (!checked.ok) return { ok: false, message: NOT_A_FORM };
  return { ok: true, file: { ...parsed.data, questionnaire: checked.questionnaire } };
}

/** Contenu du fichier de réponse : réponses contrôlées par le questionnaire du fichier reçu. */
export function buildResponseFile(input: { form: SurveyFormFile; nonce: string; respondentName: string; answers: Record<string, unknown> }): { ok: true; text: string } | { ok: false; issues: { path?: string; message: string }[] } {
  const checked = checkAnswers(input.form.questionnaire.questions, input.answers);
  if (checked.issues.length) return { ok: false, issues: checked.issues };
  const name = input.respondentName.trim();
  if (name === '' || name.length > SURVEY_FILE_NAME_MAX || !isCleanText(name)) return { ok: false, issues: [{ path: 'respondentName', message: 'Votre nom est obligatoire.' }] };
  const file = SurveyResponseFileSchema.parse({ format: SURVEY_RESPONSE_FORMAT, version: SURVEY_FILE_VERSION, formKey: input.form.formKey, nonce: input.nonce, respondentName: name, answers: checked.values });
  return { ok: true, text: `${JSON.stringify(file, null, 2)}\n` };
}

export function parseResponseFile(text: string): FileRead<SurveyResponseFile & { answers: FieldValues }> {
  const guarded = parseGuarded(text, NOT_A_RESPONSE);
  if (!guarded.ok) return guarded;
  const parsed = SurveyResponseFileSchema.safeParse(guarded.value);
  if (!parsed.success) return { ok: false, message: NOT_A_RESPONSE };
  return { ok: true, file: parsed.data as SurveyResponseFile & { answers: FieldValues } };
}

/**
 * Invitation à répondre, prête à copier, dans un des formats existants des communications (texte, mail, Teams, Word). Rien
 * n'est envoyé : la personne colle le texte dans son propre message et y joint le fichier de questionnaire.
 */
export function invitationText(title: string, format: CommunicationFormat): { text: string; html: string | null } {
  const body = [
    'Bonjour,',
    '',
    `Je vous invite à répondre au sondage « ${title} ».`,
    '',
    'Pour répondre :',
    '- enregistrez le fichier de questionnaire joint à ce message ;',
    '- dans l’application, ouvrez la rubrique « Sondages » d’un projet, puis « Répondre à un questionnaire reçu » ;',
    '- répondez, enregistrez votre fichier de réponse, et renvoyez-le-moi.',
    '',
    'Votre réponse est nominative : elle porte votre nom.',
    '',
    'Merci.',
  ].join('\n');
  const rendered = renderCommunication({ title: `Sondage : ${title}`, subject: `Sondage : ${title}`, body }, {}, format);
  return { text: rendered.text, html: rendered.html ?? null };
}
