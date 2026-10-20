/**
 * Demandes aux assistants « Projet » et « Administration » (UC-41 ; décisions D1, D2, D3, D6 du propriétaire, 18
 * octobre 2026). Fiche `assistants-projet-admin` v8, §2.2 à §2.4 et §2.7, tranche T0 : assistants, tâches et genres
 * de données exigés par chaque tâche. Données pures, sans base ni réseau.
 *
 * - **Chaque tâche nomme ses genres** (`kinds`, clés de `consent.ts`) : l'accord d'une connexion doit les couvrir tous
 *   (`consentCovers`). Une tâche peut déclarer des **sources** qui ajoutent leurs genres (« Réunion — actions » : texte
 *   saisi ou transcription).
 * - Une clé de tâche n'est jamais réutilisée. Tranches suivantes (ajouts) : T11 (`admin.methodDraft`), T12
 *   (`admin.guide`), CF-IA (création assistée d'un connecteur).
 * - Les moteurs (T1, T2) ne sont pas dans cette tranche : `providers.askPreview`, `providers.ask` et
 *   `providers.askRuns` répondent `UNSUPPORTED` jusqu'à eux.
 */
import type { DataKind } from './consent';

/** Assistants interrogés par `providers.ask` (l'assistant « Réunion — actions » reste sur `providers.run`). */
export const ASK_ASSISTANT_KINDS = ['project', 'administration'] as const;
export type AskAssistantKind = (typeof ASK_ASSISTANT_KINDS)[number];

/** Tâches de l'assistant Projet (D1 = B : questions sourcées et point ; propositions de création en T9). */
export const PROJECT_ASK_TASKS = ['project.question', 'project.status'] as const;
/** Tâches de l'assistant Administration (D2 = B + E : questions sur la configuration ; brouillon T11, guide T12). */
export const ADMIN_ASK_TASKS = ['admin.question'] as const;
export type ProjectAskTask = (typeof PROJECT_ASK_TASKS)[number];
export type AdminAskTask = (typeof ADMIN_ASK_TASKS)[number];
export type AskTaskKey = ProjectAskTask | AdminAskTask;

/** Taille maximale d'une question (caractères ; choix de coordination, §2.2). */
export const ASK_QUESTION_MAX = 4000;
/** Nombre maximal de types choisis dans le périmètre d'une demande de projet. */
export const ASK_PERIMETER_TYPES_MAX = 50;

export interface AskTaskDefinition {
  key: string;
  /** Assistant qui porte la tâche (`meeting-actions` pour l'envoi de `providers.run`). */
  assistant: string;
  label: string;
  /** Genres de données toujours envoyés par la tâche. */
  kinds: readonly DataKind[];
  /** Sources possibles et genres qu'elles ajoutent ; la demande en nomme exactement une. */
  sources?: Readonly<Record<string, readonly DataKind[]>>;
}

export const ASK_TASKS: readonly AskTaskDefinition[] = [
  // « Réunion — actions » (`providers.run`) : consignes fixes, et le texte saisi ou la transcription choisie.
  {
    key: 'meeting.actions',
    assistant: 'meeting-actions',
    label: 'Actions d’une réunion',
    kinds: ['instructions.fixed'],
    sources: { text: ['meeting.text'], transcription: ['meeting.transcription'] },
  },
  { key: 'project.question', assistant: 'project', label: 'Question sur le projet', kinds: ['instructions.fixed', 'project.summary', 'project.items'] },
  { key: 'project.status', assistant: 'project', label: 'Point sur le projet', kinds: ['instructions.fixed', 'project.summary', 'project.items'] },
  { key: 'admin.question', assistant: 'administration', label: 'Question sur la configuration', kinds: ['instructions.fixed', 'methods.published'] },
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
    description: 'Répond aux questions sur la configuration des méthodes publiées de l’espace ; ni comptes, ni rôles, ni journal.',
    scope: 'workspace',
    tasks: ADMIN_ASK_TASKS.map(taskEntry),
  },
];
