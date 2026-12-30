/**
 * CONTRAT DE MODULE « surveys » — responsable : chantier SONDAGES (D-258 ; UC-22 en partie). Les méthodes de ce module sont
 * préfixées par `survey.`. Seul le responsable du module modifie ce fichier.
 *
 * Principes :
 * - un sondage appartient à un projet ; sa définition (`survey_defs`) et les réponses **nominatives** (`survey_responses`) sont
 *   des tables répliquées de portée projet ; le contrat de méthode et les champs des éléments ne changent pas ;
 * - états : brouillon → ouvert → clos ; ouvert, le questionnaire n'est plus modifiable ; mode (nominatif ou anonyme) et seuil
 *   sont figés à l'ouverture ; un sondage anonyme clos ne se rouvre pas (une copie reste possible) ;
 * - une ouverture, une clôture (`survey.close`) ou un retrait (`survey.remove`) n'est accepté que pour le sondage tel que
 *   l'appelant le voyait : même révision **et** même `definition` quand elle est donnée (relances 3 et 5) ;
 * - une réponse nominative est **posée en entier** (`survey.answer`), jamais fusionnée ;
 * - **sondage anonyme** (réponse du propriétaire du 2026-11-19 : « Non, anonymat total ») : un bulletin (`survey.castBallot`)
 *   n'écrit que des tables propres au poste de l'urne, sans nom, sans heure, sans ordre, sans identifiant de bulletin ; il n'est
 *   ni journalisé, et n'écrit aucun événement. La synthèse est calculée une seule fois, à la clôture, sur le
 *   poste de l'urne, puis écrite sur le sondage ; les bulletins sont supprimés. Un autre poste ne peut clore que sans résultat
 *   dans la même transaction. Sous le seuil (`max(5, seuil)`, par sondage et par question) : aucune synthèse, aucun chiffre ;
 * - `survey.responses` (réponses nominatives une à une) est refusée pour un sondage anonyme ;
 * - réponse par fichier (`exportForm`, `readForm`, `writeResponseFile`, `importResponse`) : sondages nominatifs seulement ; refusée
 *   pour un sondage anonyme (celui qui reçoit un fichier sait qui l'envoie) ;
 * - un vote n'est jamais une décision (UC-33) : aucune méthode d'ici n'écrit une décision ;
 * - **sondage d'une réunion** (chantier SONDAGES-REUNIONS, D-263) : un sondage peut naître rattaché à une réunion du même projet
 *   (`survey.create { meetingId }`). Réunion supprimée ou inconnue : refus à la création, `meetingId` rendu `null`, liste vide.
 *   `survey.copy` ne garde pas le lien. Rien de cela ne touche un bulletin.
 */
import { z } from 'zod';
import type { FieldValues, Timestamp } from '../entities';
import type { FormLayoutDef } from '../method';
import { QuestionnaireSchema, SurveyFormFileSchema, SURVEY_MAX_THRESHOLD, SURVEY_MIN_THRESHOLD, SURVEY_MODES, type SurveyFormFile, type SurveyMode, type SurveyQuestion, type SurveyState, type SurveySummary } from '../../surveys';
import { FORM_FILE_KINDS, FORM_PAGE_LOOKS } from './forms';
import { fieldValuesSchema, idSchema, revSchema, type ModuleApi } from './common';

/** Nombre maximal de réponses nominatives ou de bulletins d'un sondage : très au-delà de l'usage, borne contre une entrée fabriquée. */
export const SURVEY_MAX_RESPONSES = 2000;
export const SURVEY_RESPONDENT_NAME_MAX = 200;

export const SURVEY_EXPORT_FORMATS = ['csv', 'ods'] as const;
export type SurveyExportFormat = (typeof SURVEY_EXPORT_FORMATS)[number];
/** Contenus d'un export lisible par qui lit le projet : la synthèse, ou les commentaires seuls (mélangés). */
export const SURVEY_EXPORT_CONTENTS = ['summary', 'comments'] as const;
export type SurveyExportContent = (typeof SURVEY_EXPORT_CONTENTS)[number];
export interface SurveyExportResult {
  path: string;
  format: SurveyExportFormat;
  rows: number;
  sha256: string;
  replaced: boolean;
}

/** Où sont tenus les bulletins d'un sondage anonyme ouvert : `here` (ce poste), `elsewhere` (un autre poste), `none` (sans objet). */
export type SurveyUrn = 'none' | 'here' | 'elsewhere';

export interface Survey {
  id: string;
  projectId: string;
  rev: number;
  title: string;
  intro: string;
  info: string;
  questions: SurveyQuestion[];
  layout: FormLayoutDef | null;
  mode: SurveyMode;
  /** Seuil d'anonymat demandé (appliqué : jamais moins de 5). Sans effet en mode nominatif. */
  threshold: number;
  state: SurveyState;
  urn: SurveyUrn;
  /**
   * Nombre de réponses. Nominatif : réponses reçues. Anonyme ouvert : bulletins déposés, **sur le poste de l'urne seulement**
   * (`null` ailleurs). Anonyme clos : nombre figé à la clôture, `null` sous le seuil.
   */
  responses: number | null;
  createdAt: Timestamp;
  createdBy: string;
  updatedAt: Timestamp;
  updatedBy: string;
  openedAt: Timestamp | null;
  closedAt: Timestamp | null;
  /** Réunion à laquelle le sondage est rattaché ; `null` sans réunion, ou réunion supprimée. */
  meetingId: string | null;
}

/** Ligne de la liste des sondages d'un projet : aucun nombre de réponses (la liste ne dit rien d'une urne). */
export type SurveyListEntry = Pick<Survey, 'id' | 'projectId' | 'rev' | 'title' | 'mode' | 'state' | 'updatedAt' | 'openedAt' | 'closedAt' | 'meetingId'> & { questionCount: number };

/** Réponse nominative. */
export interface SurveyResponse {
  id: string;
  surveyId: string;
  respondentName: string;
  answers: FieldValues;
  updatedAt: Timestamp;
}

const threshold = z.number().int().min(SURVEY_MIN_THRESHOLD, `Le seuil d’anonymat ne descend pas sous ${SURVEY_MIN_THRESHOLD} réponses.`).max(SURVEY_MAX_THRESHOLD);
const pathParam = z.string().min(1).max(4096);
const respondentName = z.string().trim().min(1, 'Le nom du répondant est obligatoire.').max(SURVEY_RESPONDENT_NAME_MAX);

/** Ce qu'une ouverture fige : le questionnaire, le mode et le seuil. */
const definitionSchema = z.strictObject({ questionnaire: QuestionnaireSchema, mode: z.enum(SURVEY_MODES), threshold });
export type SurveyDefinition = z.infer<typeof definitionSchema>;

/** Définition d'un sondage tel qu'il est lu (`survey.get`), à joindre à `survey.open` : l'ouverture dit ce qu'elle fige. */
export function surveyDefinition(s: Pick<Survey, 'title' | 'intro' | 'info' | 'questions' | 'layout' | 'mode' | 'threshold'>): SurveyDefinition {
  return { questionnaire: { title: s.title, intro: s.intro, info: s.info, questions: s.questions, ...(s.layout ? { layout: s.layout } : {}) }, mode: s.mode, threshold: s.threshold };
}

export const surveyParams = {
  'survey.list': z.strictObject({ projectId: idSchema, meetingId: idSchema.optional() }),
  'survey.get': z.strictObject({ id: idSchema }),
  'survey.results': z.strictObject({ id: idSchema }),
  'survey.responses': z.strictObject({ surveyId: idSchema }),
  'survey.create': z.strictObject({ projectId: idSchema, mode: z.enum(SURVEY_MODES), threshold: threshold.optional(), questionnaire: QuestionnaireSchema, meetingId: idSchema.optional() }),
  'survey.update': z.strictObject({ id: idSchema, rev: revSchema, mode: z.enum(SURVEY_MODES).optional(), threshold: threshold.optional(), questionnaire: QuestionnaireSchema.optional() }),
  'survey.copy': z.strictObject({ id: idSchema }),
  // `definition` (relance 3) : ce que l'ouverture fige, tel que l'appelant le voit (`surveyDefinition`) ; elle doit être celle du
  // sondage, sinon l'ouverture est refusée (CONFLICT). L'écran l'envoie toujours. Sans elle (appel direct), seule la révision est contrôlée.
  'survey.open': z.strictObject({ id: idSchema, rev: revSchema, definition: definitionSchema.optional() }),
  // `definition` (relance 5) : le sondage tel que l'appelant le voit (`surveyDefinition`), même forme que pour `survey.open`.
  // **La révision est un compteur, pas une version** : une clôture ou un retrait n'est accepté que si cette définition est celle
  // du sondage (refus CONFLICT, `reason: 'definition_changed'`). L'écran l'envoie toujours. Sans elle (appel direct), seule la
  // révision est contrôlée.
  // `withoutResults` (G-reunions-6) : clôture demandée par un poste qui n'a pas les bulletins d'un sondage anonyme ; refusée sans lui.
  // Il n'y aura pas de synthèse, et le poste de l'urne supprime ses bulletins sans les compter. Sans effet là où est l'urne.
  'survey.close': z.strictObject({ id: idSchema, rev: revSchema, definition: definitionSchema.optional(), withoutResults: z.literal(true).optional() }),
  'survey.remove': z.strictObject({ id: idSchema, rev: revSchema, definition: definitionSchema.optional() }),
  // Réponse nominative posée en entier. Même nom déjà présent : `onDuplicate` est exigé (l'écran demande, jamais en silence).
  'survey.answer': z.strictObject({
    surveyId: idSchema,
    respondentName,
    answers: fieldValuesSchema,
    onDuplicate: z.enum(['replace', 'keep']).optional(),
    // Valeur à usage unique d'un fichier de réponse importé (`survey.importResponse` se journalise sous cette méthode).
    nonce: z.string().regex(/^[0-9a-f-]{16,64}$/).optional(),
  }),
  'survey.removeResponse': z.strictObject({ id: idSchema }),
  // Bulletin anonyme : jamais capté ni journalisé (voir l'en-tête). Aucun champ de nom n'existe.
  'survey.castBallot': z.strictObject({ id: idSchema, answers: fieldValuesSchema }),
  // Exports (chemin local : jamais captés). Synthèse ou commentaires : lecture du projet ; anonyme : refusé avant la clôture et sous le seuil.
  'survey.exportResults': z.strictObject({ id: idSchema, content: z.enum(SURVEY_EXPORT_CONTENTS), format: z.enum(SURVEY_EXPORT_FORMATS), targetPath: pathParam, overwrite: z.boolean().optional() }),
  // Réponses nominatives, une ligne par réponse ; jamais pour un sondage anonyme.
  'survey.exportResponses': z.strictObject({ surveyId: idSchema, format: z.enum(SURVEY_EXPORT_FORMATS), pseudonyms: z.boolean().optional(), targetPath: pathParam, overwrite: z.boolean().optional() }),
  // Réponse par fichier — sondages NOMINATIFS seulement (chemins locaux : jamais captés). `exportForm`, `readForm` et
  // `writeResponseFile` n'écrivent que des fichiers ; `importResponse` lit un fichier de réponse et se journalise sous `survey.answer`.
  // `kind` (D-703) : absent, le questionnaire à ouvrir dans Project OS ; `page` ou `workbook` : pour quelqu'un qui n'a pas l'application.
  'survey.exportForm': z.strictObject({ id: idSchema, kind: z.enum(FORM_FILE_KINDS).optional(), look: z.enum(FORM_PAGE_LOOKS).optional(), targetPath: pathParam, overwrite: z.boolean().optional() }),
  'survey.readForm': z.strictObject({ filePath: pathParam }),
  'survey.writeResponseFile': z.strictObject({ form: SurveyFormFileSchema, respondentName, answers: fieldValuesSchema, targetPath: pathParam, overwrite: z.boolean().optional() }),
  'survey.importResponse': z.strictObject({ surveyId: idSchema, filePath: pathParam, onDuplicate: z.enum(['replace', 'keep']).optional() }),
  // Vérification avant d'ouvrir l'urne (projet modifiable, bulletins tenus ici) : n'écrit rien.
  'survey.checkUrn': z.strictObject({ id: idSchema }),
};

export interface SurveyResults {
  'survey.list': SurveyListEntry[];
  'survey.get': Survey;
  'survey.results': SurveySummary;
  'survey.responses': SurveyResponse[];
  'survey.create': Survey;
  'survey.update': Survey;
  'survey.copy': Survey;
  'survey.open': Survey;
  'survey.close': Survey;
  'survey.remove': { id: string };
  'survey.answer': SurveyResponse;
  'survey.removeResponse': { id: string };
  /** Rien de la réponse n'est rendu : seulement l'accusé. */
  'survey.castBallot': { recorded: true };
  'survey.exportResults': SurveyExportResult;
  'survey.exportResponses': SurveyExportResult;
  'survey.exportForm': { path: string; replaced: boolean };
  'survey.readForm': SurveyFormFile;
  'survey.writeResponseFile': { path: string; replaced: boolean };
  /** `notAsked` : questions remplies dans le classeur alors qu'elles n'étaient pas à remplir (D-970) ; leurs réponses ne sont pas gardées. */
  'survey.importResponse': SurveyResponse & { notAsked: string[] };
  'survey.checkUrn': { ok: true };
}

export type SurveysApi = ModuleApi<typeof surveyParams, SurveyResults>;
