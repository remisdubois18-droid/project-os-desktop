/**
 * Contrat `assistantReading.*` (D-740 à D-743 ; UC-41) : laisser l'application Claude ou ChatGPT de ce poste lire des projets choisis. Coupé par
 * défaut, un accès par application. Proposer des changements se permet à part (D-1140) ; rien n'est écrit dans un projet sans la personne.
 *
 * - `state` : accès, projets et ce qui peut être ouvert. Aucun code n'y figure jamais.
 * - `open` : ouvre l'accès d'une application aux projets et aux données choisis, sur accord explicite ; `change` remplace ce choix.
 * - `newCode` : donne un code neuf, montré une seule fois ; l'ancien ne vaut plus rien.
 * - `saveClaudeFile` : enregistre le fichier à ajouter dans Claude. Il ne contient pas le code.
 * - `connectChatGpt` : écrit l'accès dans le fichier de réglages de ChatGPT de ce poste ; `chatGptText` rend le même texte, à y mettre soi-même.
 * - `close` : coupe l'accès d'une application, ou de toutes, sur-le-champ.
 * - `reads` : lectures faites, sans aucun contenu.
 */
import { z } from 'zod';
import { DATA_CLASS_KEYS, type DataClassKey } from '../../providers/data-classes';
import { READER_APPS, type ReaderApp, type ReadToolName } from '../../providers/reading/tools';
import { idSchema, type ModuleApi } from './common';

export const READING_PROJECTS_MAX = 200;
const app = z.enum(READER_APPS);
const choice = {
  app,
  projectIds: z.array(idSchema).min(1).max(READING_PROJECTS_MAX),
  classes: z.array(z.enum(DATA_CLASS_KEYS)).max(DATA_CLASS_KEYS.length),
  /** L'application peut aussi déposer des propositions ; absent : non. */
  propose: z.boolean().optional(),
  consent: z.literal(true),
};

export const assistantReadingParams = {
  'assistantReading.state': z.strictObject({}).optional(),
  'assistantReading.open': z.strictObject(choice),
  'assistantReading.change': z.strictObject(choice),
  'assistantReading.newCode': z.strictObject({ app: z.literal('claude') }),
  'assistantReading.saveClaudeFile': z.strictObject({ targetPath: z.string().min(1).max(4096), overwrite: z.boolean().optional() }),
  'assistantReading.connectChatGpt': z.strictObject({}).optional(),
  'assistantReading.chatGptText': z.strictObject({}).optional(),
  'assistantReading.close': z.strictObject({ app: app.optional() }),
  'assistantReading.reads': z.strictObject({}).optional(),
};

export interface ReaderAccess {
  app: ReaderApp;
  on: boolean;
  projectIds: string[];
  classes: DataClassKey[];
  propose: boolean;
  /** Son accord couvre aussi les autres champs (D-1356) ; faux pour un accord plus ancien, à refaire. */
  fields: boolean;
  at: string | null;
  by: string | null;
  /** Un code a été donné : l'application peut se présenter. */
  hasCode: boolean;
  lastReadAt: string | null;
}
export interface ReadableProject {
  id: string;
  name: string;
  code: string | null;
  /** Pourquoi il ne peut pas être ouvert ; `null` : il peut l'être. */
  refusal: string | null;
}
export interface ReadingState {
  access: ReaderAccess[];
  projects: ReadableProject[];
  /** `off` : aucun accès ouvert ; `blocked` : l'accès est ouvert, mais une autre application occupe son adresse. */
  door: 'off' | 'on' | 'blocked';
  /** ChatGPT a déjà un dossier de réglages sur ce poste. */
  chatGptFound: boolean;
  /** Propositions déposées par ces applications et pas encore jugées, par projet. */
  waiting: { projectId: string; count: number }[];
}
export type ReadOutcome = 'read' | 'refused';
export interface ReadRecord {
  id: string;
  at: string;
  app: ReaderApp;
  tool: ReadToolName;
  projects: { id: string; name: string }[];
  /** Projets effacés depuis. */
  gone: number;
  items: number;
  chars: number;
  outcome: ReadOutcome;
}

interface AssistantReadingResults {
  'assistantReading.state': ReadingState;
  'assistantReading.open': ReadingState;
  'assistantReading.change': ReadingState;
  'assistantReading.newCode': { code: string };
  'assistantReading.saveClaudeFile': { path: string; replaced: boolean };
  'assistantReading.connectChatGpt': { file: string };
  'assistantReading.chatGptText': { text: string };
  'assistantReading.close': { state: ReadingState; /** Le passage ajouté au fichier de ChatGPT n'a pas pu être retiré ; il n'ouvre plus rien. */ leftInChatGpt: boolean };
  'assistantReading.reads': ReadRecord[];
}

export type AssistantReadingApi = ModuleApi<typeof assistantReadingParams, AssistantReadingResults>;
