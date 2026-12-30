/**
 * Demandes aux assistants « Projet » et « Administration » (UC-41 ; décisions D1, D2, D3, D6 du propriétaire, 18
 * octobre 2026). Fiche `assistants-projet-admin`, §2.2 à §2.4 et §2.7 : assistants, tâches et genres
 * de données exigés par chaque tâche. Données pures, sans base ni réseau.
 *
 * - **Chaque tâche nomme ses genres** (`kinds`, clés de `consent.ts`) : l'accord d'une connexion doit les couvrir tous
 *   (`consentCovers`). Une tâche peut déclarer des **sources** qui ajoutent leurs genres (« Réunion — actions » : texte
 *   saisi ou transcription).
 * - Une clé de tâche n'est jamais réutilisée. Tranches suivantes (ajouts) : T11 (`admin.methodDraft`), T12
 *   (`admin.guide`), CF-IA (création assistée d'un connecteur).
 * - Les moteurs des deux assistants sont dans `backend/modules/providers/ask-service.ts`.
 */
import type { DataKind } from './consent';

/**
 * Assistants interrogés par `providers.ask` (l'assistant « Réunion — actions » reste sur `providers.run`). Le troisième,
 * « Réunion — résumé » (C1, D-59), rédige un résumé de la transcription d'une réunion : réponse en texte brut non
 * officielle, jamais gardée hors du brouillon du compte rendu.
 */
export const ASK_ASSISTANT_KINDS = ['project', 'administration', 'meeting-summary', 'portfolio'] as const;
export type AskAssistantKind = (typeof ASK_ASSISTANT_KINDS)[number];

/** Tâches de l'assistant Projet (D1 = B : questions sourcées et point ; propositions de création en T9). */
export const PROJECT_ASK_TASKS = ['project.question', 'project.status'] as const;
/** Tâches de l'assistant Administration (D2 = B + E : questions sur la configuration ; brouillon T11, guide T12). */
export const ADMIN_ASK_TASKS = ['admin.question'] as const;
/** Tâche de l'assistant « Réunion — résumé » (C1). */
export const MEETING_SUMMARY_TASKS = ['meeting.summary'] as const;
/**
 * Tâche de l'assistant « Tous les projets » (US-049, D-354) : une question sur l'ensemble des projets en cours, avec
 * l'état de chaque projet et les éléments trouvés pour la question par la recherche par le sens.
 */
export const PORTFOLIO_ASK_TASKS = ['portfolio.question'] as const;
export type ProjectAskTask = (typeof PROJECT_ASK_TASKS)[number];
export type AdminAskTask = (typeof ADMIN_ASK_TASKS)[number];
export type MeetingSummaryTask = (typeof MEETING_SUMMARY_TASKS)[number];
export type PortfolioAskTask = (typeof PORTFOLIO_ASK_TASKS)[number];
export type AskTaskKey = ProjectAskTask | AdminAskTask | MeetingSummaryTask | PortfolioAskTask;

/**
 * Taille maximale du texte envoyé pour un résumé (caractères) : une seule demande, jamais découpée (résumer des
 * résumés est hors mission). Proposition de départ, à ratifier ; au-delà : refus clair.
 */
export const SUMMARY_MAX_CHARS = 120_000;

/** Taille maximale d'une question (caractères ; choix de coordination, §2.2). */
export const ASK_QUESTION_MAX = 4000;
/**
 * Conversation avec l'assistant Projet (chantier ASSISTANT-IA-CLAUDE) : nombre maximal d'échanges précédents joints à
 * une demande, et taille maximale d'une réponse précédente reçue de l'écran (caractères ; la réponse gardée en fait au
 * plus 20 000). Le serveur n'en garde ensuite que ce qui tient dans `ASK_HISTORY_CHARS`, du plus récent au plus ancien.
 */
export const ASK_HISTORY_MAX = 10;
export const ASK_HISTORY_ANSWER_MAX = 25_000;
/** Part du texte envoyé réservée aux échanges précédents (caractères) ; chaque réponse y est raccourcie à `ASK_HISTORY_ANSWER_KEPT`. */
export const ASK_HISTORY_CHARS = 12_000;
export const ASK_HISTORY_ANSWER_KEPT = 2_000;
/** Nombre maximal de types choisis dans le périmètre d'une demande de projet. */
export const ASK_PERIMETER_TYPES_MAX = 50;

export interface AskTaskDefinition {
  key: string;
  /** Assistant qui porte la tâche (`meeting-actions` pour l'envoi de `providers.run`). */
  assistant: string;
  label: string;
  /** Genres de données toujours envoyés par la tâche. */
  kinds: readonly DataKind[];
  /** Genres joints seulement si l'accord les nomme ; sans eux, la demande part quand même et l'aperçu le dit. */
  optional?: readonly DataKind[];
  /** Sources possibles et genres qu'elles ajoutent ; la demande en nomme exactement une. */
  sources?: Readonly<Record<string, readonly DataKind[]>>;
}

export const ASK_TASKS: readonly AskTaskDefinition[] = [
  // « Réunion — actions » (`providers.run`) : consignes fixes, le texte saisi ou la transcription choisie, et la date de la réunion.
  {
    key: 'meeting.actions',
    assistant: 'meeting-actions',
    label: 'Actions d’une réunion',
    kinds: ['instructions.fixed'],
    optional: ['meeting.date'],
    sources: { text: ['meeting.text'], transcription: ['meeting.transcription'] },
  },
  { key: 'project.question', assistant: 'project', label: 'Question sur le projet', kinds: ['instructions.fixed', 'project.summary', 'project.items'] },
  { key: 'project.status', assistant: 'project', label: 'Point sur le projet', kinds: ['instructions.fixed', 'project.summary', 'project.items'] },
  { key: 'admin.question', assistant: 'administration', label: 'Question sur la configuration', kinds: ['instructions.fixed', 'methods.published'] },
  // « Réunion — résumé » (C1) : consignes fixes et la transcription retenue de la réunion, rien d'autre.
  { key: 'meeting.summary', assistant: 'meeting-summary', label: 'Résumé d’une réunion', kinds: ['instructions.fixed', 'meeting.transcription'] },
  // « Tous les projets » (US-049, D-354) : l'état de chaque projet en cours et les éléments trouvés pour la question.
  { key: 'portfolio.question', assistant: 'portfolio', label: 'Question sur tous les projets', kinds: ['instructions.fixed', 'portfolio.projects', 'portfolio.found'] },
];

/** Tâche par clé, `undefined` si inconnue de cette version. */
export function askTask(key: string): AskTaskDefinition | undefined {
  return ASK_TASKS.find((t) => t.key === key);
}

export interface AskAssistantDefinition {
  kind: AskAssistantKind;
  label: string;
  description: string;
  /** Portée d'une demande : un seul projet, ou l'espace (jamais les deux ni plusieurs projets). */
  scope: 'project' | 'workspace';
  tasks: { key: AskTaskKey; label: string; kinds: DataKind[] }[];
}

const taskEntry = (key: AskTaskKey) => {
  const t = askTask(key)!;
  return { key, label: t.label, kinds: [...t.kinds] };
};

export const ASK_ASSISTANTS: readonly AskAssistantDefinition[] = [
  {
    kind: 'project',
    label: 'Projet — questions et point',
    description: 'Répond aux questions sur un projet et fait le point, en citant ses sources ; la réponse n’est pas officielle et rien n’est modifié par l’assistant.',
    scope: 'project',
    tasks: PROJECT_ASK_TASKS.map(taskEntry),
  },
  {
    kind: 'administration',
    label: 'Administration — configuration',
    description: 'Répond aux questions sur la configuration des méthodes publiées de l’Espace de travail ; ni vos projets, ni le journal. Sert aussi à proposer un plan, un schéma, une méthode, un automatisme, un formulaire ou un rapport à partir de votre description.',
    scope: 'workspace',
    tasks: ADMIN_ASK_TASKS.map(taskEntry),
  },
  {
    kind: 'meeting-summary',
    label: 'Réunion — résumé',
    description: 'Rédige un résumé de la transcription d’une réunion ; ce résumé est une proposition non officielle, à relire, et n’entre dans le compte rendu que si vous le reprenez.',
    scope: 'project',
    tasks: MEETING_SUMMARY_TASKS.map(taskEntry),
  },
  {
    kind: 'portfolio',
    label: 'Tous les projets — questions',
    description:
      'Répond à une question sur l’ensemble de vos projets en cours, à partir de l’état de chaque projet et des éléments trouvés pour la question, en citant ses sources ; la réponse n’est pas officielle et rien n’est modifié.',
    scope: 'workspace',
    tasks: PORTFOLIO_ASK_TASKS.map(taskEntry),
  },
];
