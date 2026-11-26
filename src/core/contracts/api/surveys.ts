/**
 * CONTRAT DE MODULE « surveys » — responsable : chantier SONDAGES (D-258 ; UC-22 en partie). Les méthodes de ce module sont
 * préfixées par `survey.`. Seul le responsable du module modifie ce fichier.
 *
 * Principes :
 * - un sondage appartient à un projet ; sa définition (`survey_defs`) et les réponses **nominatives** (`survey_responses`) sont
 *   des tables répliquées de portée projet ; le contrat de méthode et les champs des éléments ne changent pas ;
 * - états : brouillon → ouvert → clos ; ouvert, le questionnaire n'est plus modifiable ; mode (nominatif ou anonyme) et seuil
 *   sont figés à l'ouverture ; un sondage anonyme clos ne se rouvre pas (une copie reste possible) ;
 * - **en équipe, le point fait foi** (relance 3) : une modification (`survey.update`) ou une ouverture (`survey.open`) reçue du
 *   point s'applique sur un poste quel que soit l'état qu'il s'était donné seul, questions comprises, sans jamais toucher à ses
 *   bulletins ; le point n'accepte une ouverture, une clôture (`survey.close`) ou un retrait (`survey.remove`) que pour le
 *   sondage tel que l'appelant le voyait : même révision **et** même `definition` (relance 5 — la révision seule ne suffit pas,
 *   deux postes peuvent arriver au même numéro avec deux questionnaires) ;
 * - une réponse nominative est **posée en entier** (`survey.answer`), jamais fusionnée ;
 * - **sondage anonyme** (réponse du propriétaire du 2026-11-19 : « Non, anonymat total ») : un bulletin (`survey.castBallot`)
 *   n'écrit que des tables propres au poste de l'urne, sans nom, sans heure, sans ordre, sans identifiant de bulletin ; il n'est
 *   ni capté, ni journalisé, ni rejoué, et n'écrit aucun événement. La synthèse est calculée une seule fois, à la clôture, sur le
 *   poste de l'urne, puis écrite sur le sondage par l'opération de rejeu `survey.recordClosing` ; les bulletins sont supprimés
 *   dans la même transaction. Sous le seuil (`max(5, seuil)`, par sondage et par question) : aucune synthèse, aucun chiffre ;
 * - `survey.responses` (réponses nominatives une à une) est classée « écriture » au catalogue des droits pour n'être lue que
 *   par qui peut modifier le projet ; elle n'écrit rien. Elle est refusée pour un sondage anonyme ;
 * - réponse par fichier (`exportForm`, `readForm`, `writeResponseFile`, `importResponse`) : sondages nominatifs seulement ; refusée
 *   pour un sondage anonyme (celui qui reçoit un fichier sait qui l'envoie) ;
 * - un vote n'est jamais une décision (UC-33) : aucune méthode d'ici n'écrit une décision ;
 * - **sondage d'une réunion** (chantier SONDAGES-REUNIONS, D-263) : un sondage peut naître rattaché à une réunion du même projet
 *   (`survey.create { meetingId }`), lisible par l'appelant ; tout autre cas reçoit un seul refus, au même message. `meetingId`
 *   n'est rendu qu'à qui lit la réunion (`null` sinon : lecture refusée, réunion supprimée ou inconnue), et le filtre
 *   `survey.list { meetingId }` ne s'applique qu'à une réunion lisible (sinon liste vide, sans refus). `survey.copy` ne garde pas
 *   le lien. Rien de cela ne touche un bulletin. « Lisible » (relance 1, D-272) : la décision de lecture de l'objet (`items.get`)
 *   **et** celle de `meetings.get` admettent l'appelant ; une seule des deux ne suffit pas.
 */
import { z } from 'zod';
import type { FieldValues, Timestamp } from '../entities';
import type { FormLayoutDef } from '../method';
import { QuestionnaireSchema, SurveyFormFileSchema, SURVEY_MAX_THRESHOLD, SURVEY_MIN_THRESHOLD, SURVEY_MODES, SurveySummarySchema, type SurveyFormFile, type SurveyMode, type SurveyQuestion, type SurveyState, type SurveySummary } from '../../surveys';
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
  /**
   * Bulletins anonymes déposés **sur ce poste** qui ne sont pas comptés, `null` s'il n'y en a pas : ce poste a ouvert le sondage
   * en même temps qu'un autre et n'a pas été retenu comme poste de l'urne (ou le sondage désigne un autre poste). Sondage clos :
   * ces bulletins ont été supprimés à la clôture reçue ; leur nombre reste dit. Jamais supprimés en silence.
   *
   * **Quel que soit le mode du sondage** (relance 4) : un poste qui avait ouvert l'ancienne version anonyme tient ses
   * bulletins même si l'équipe a ensuite passé le sondage en nominatif ; leur nombre est dit, et la clôture nominative
   * (faite ici ou reçue) supprime les bulletins bruts en gardant ce nombre.
   */
  uncounted: number | null;
  /**
   * Des bulletins bruts non comptés sont-ils **encore sur ce poste** (relance 5) ? `uncounted` est un nombre gardé : il reste
   * dit après la suppression des bulletins bruts (clôture reçue, clôture nominative, clôture défaite). Ce champ dit s'il reste
   * des lignes de bulletins ici pour ce sondage — donc si une clôture ou un retrait en supprimerait. `false` quand `uncounted`
   * est `null`. Un booléen seulement : aucun contenu, aucun nombre de lignes.
   */
  uncountedRaw: boolean;
  /**
   * Ce poste avait **clos ce sondage anonyme de son côté** sans être le poste de l'urne (deux postes l'avaient ouvert, il a clos
   * avant de se synchroniser) : sa clôture et sa synthèse locale ont été défaites à la synchronisation, et seule la synthèse du
   * poste de l'urne vaut. `uncounted` dit alors le nombre de bulletins que sa synthèse locale comptait, `null` si elle ne disait
   * aucun nombre (clôture sous le seuil). Toujours `false` ailleurs. Reste dit si l'équipe a passé le sondage en nominatif.
   *
   * **Témoin gardé sur le poste, sans colonne nouvelle** : la table du poste `survey_ballot_counts` porte alors pour ce sondage un
   * compteur **négatif** — `-(n + 1)` pour n bulletins que la synthèse locale disait, `-1` quand elle n'en disait aucun. Un
   * compteur positif ou nul est un nombre de bulletins déposés ici ; un compteur négatif n'est **jamais** un nombre de bulletins
   * ni le compteur d'une urne : qui lit cette table (export, sauvegarde, outil) ne doit pas l'additionner. Il ne quitte pas le poste.
   */
  closingUndone: boolean;
  /** Identifiant de ce poste (jamais d'une personne), à renvoyer à `survey.open` ; `null` hors d'une équipe inscrite. */
  station: string | null;
  createdAt: Timestamp;
  createdBy: string;
  updatedAt: Timestamp;
  updatedBy: string;
  openedAt: Timestamp | null;
  closedAt: Timestamp | null;
  /** Réunion à laquelle le sondage est rattaché, **seulement pour qui lit cette réunion** ; `null` sinon (ou sans réunion). */
  meetingId: string | null;
}

/** Ligne de la liste des sondages d'un projet : aucun nombre de réponses (la liste ne dit rien d'une urne). */
export type SurveyListEntry = Pick<Survey, 'id' | 'projectId' | 'rev' | 'title' | 'mode' | 'state' | 'updatedAt' | 'openedAt' | 'closedAt' | 'meetingId'> & { questionCount: number };

/** Réponse nominative. */
export interface SurveyResponse {
  id: string;
  surveyId: string;
  respondentName: string;
  /** Compte du répondant quand il est connu ; `null` : nom libre. */
  respondentAccountId: string | null;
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
  // `station` : poste de l'urne d'un sondage anonyme (valeur `station` de `survey.get`), vérifiée à l'origine, reprise telle quelle au rejeu.
  // `discardBallots` : exigé quand ce poste tient encore des bulletins d'une ouverture non retenue (ils sont alors supprimés, et c'est dit).
  // `definition` (relance 3) : ce que l'ouverture fige, tel que l'appelant le voit (`surveyDefinition`). À l'origine et au point, elle
  // doit être celle du sondage, sinon l'ouverture est refusée ; reçue du point, elle s'applique sur le poste (questions comprises).
  // L'écran l'envoie toujours. Sans elle (appel direct ancien), l'ouverture reçue ne peut pas corriger un brouillon modifié ici seulement.
  'survey.open': z.strictObject({ id: idSchema, rev: revSchema, station: z.string().min(1).max(200).nullable().optional(), discardBallots: z.boolean().optional(), definition: definitionSchema.optional() }),
  // `definition` (relance 5) : le sondage tel que l'appelant le voit (`surveyDefinition`), même forme que pour `survey.open`.
  // **La révision est un compteur, pas une version** : deux postes qui font chacun « modifier puis ouvrir » arrivent à la même
  // révision avec deux questionnaires. À l'origine et au point, une clôture ou un retrait n'est accepté que si cette définition
  // est celle du sondage (refus CONFLICT, `reason: 'definition_changed'`) ; reçus du point, ils s'appliquent sans ce contrôle.
  // L'écran l'envoie toujours. Sans elle (appel direct), seule la révision est contrôlée.
  'survey.close': z.strictObject({ id: idSchema, rev: revSchema, definition: definitionSchema.optional() }),
  'survey.remove': z.strictObject({ id: idSchema, rev: revSchema, definition: definitionSchema.optional() }),
  // Réponse nominative posée en entier. Même nom déjà présent : `onDuplicate` est exigé (l'écran demande, jamais en silence).
  'survey.answer': z.strictObject({
    surveyId: idSchema,
    respondentName,
    respondentAccountId: idSchema.nullable().optional(),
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
  // Réponses nominatives, une ligne par réponse : droit de modifier le projet ; jamais pour un sondage anonyme.
  'survey.exportResponses': z.strictObject({ surveyId: idSchema, format: z.enum(SURVEY_EXPORT_FORMATS), pseudonyms: z.boolean().optional(), targetPath: pathParam, overwrite: z.boolean().optional() }),
  // Réponse par fichier — sondages NOMINATIFS seulement (chemins locaux : jamais captés). `exportForm`, `readForm` et
  // `writeResponseFile` n'écrivent que des fichiers ; `importResponse` lit un fichier de réponse et se journalise sous `survey.answer`.
  'survey.exportForm': z.strictObject({ id: idSchema, targetPath: pathParam, overwrite: z.boolean().optional() }),
  'survey.readForm': z.strictObject({ filePath: pathParam }),
  'survey.writeResponseFile': z.strictObject({ form: SurveyFormFileSchema, respondentName, answers: fieldValuesSchema, targetPath: pathParam, overwrite: z.boolean().optional() }),
  'survey.importResponse': z.strictObject({ surveyId: idSchema, filePath: pathParam, onDuplicate: z.enum(['replace', 'keep']).optional() }),
  // Vérification avant d'ouvrir l'urne (droit d'écrire, projet modifiable, bulletins tenus ici) : n'écrit rien.
  'survey.checkUrn': z.strictObject({ id: idSchema }),
  // Rejeu seul : résultat figé d'un sondage anonyme, calculé une fois sur le poste de l'urne.
  // `station` : poste qui a clos ; une clôture venue d'un poste que le sondage ne désigne pas est refusée au rejeu.
  // Facultatif et `null` permis : hors d'une équipe inscrite au point un poste n'a pas d'identifiant (le sondage n'en désigne alors
  // aucun), et un poste inscrit peut ne pas pouvoir lire le sien au moment de clore. Sans `station`, le contrôle ne s'applique pas.
  'survey.recordClosing': z.strictObject({ id: idSchema, rev: revSchema, results: SurveySummarySchema, station: z.string().min(1).max(200).nullable().optional() }),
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
  'survey.importResponse': SurveyResponse;
  'survey.checkUrn': { ok: true };
  'survey.recordClosing': Survey;
}

export type SurveysApi = ModuleApi<typeof surveyParams, SurveyResults>;
