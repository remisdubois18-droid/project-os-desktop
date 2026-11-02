/**
 * CONTRAT DE MODULE « automations » — responsable : chantier T11 (boutons de carte et de tableau du Kanban ; UC-16 en partie, UC-37,
 * UC-42). Les méthodes de ce module sont préfixées par `automation.`. Seul le responsable du module modifie ce fichier.
 *
 * Principes :
 * - trois tables propres répliquées, de portée projet (`automation_buttons`, `automation_settings`, `automation_runs`) ; `Item` et
 *   `items.*` ne changent pas ; **aucune méthode ne déclenche de geste** : les gestes d'un bouton sont des appels de méthodes
 *   existantes (`board.*`, `label.*`, `items.update`, `comment.add`) faits par l'écran de la personne qui appuie ; le rejeu transporte
 *   des lignes et des écritures ordinaires, il n'exécute rien (D-112) ;
 * - un bouton est une liste fermée de gestes (`domain/automation-steps.ts`), jamais un texte qui s'exécute ; il ne change jamais l'étape
 *   d'une carte, ne clôture pas, ne supprime pas ; un bouton retiré est mis de côté (`archivedAt`), jamais supprimé ;
 * - une exécution commence par `automation.beginRun` (ligne « réclamée », clé unique) puis les gestes puis `automation.finishRun` ;
 *   `automation.markUndone` écrit l'état après une annulation ; l'identifiant d'une exécution est **déterministe** (dérivé de sa clé) ;
 * - tous les schémas sont stricts ; une date `today` valide en forme est exigée par l'écran (jamais lue du serveur).
 */
import { z } from 'zod';
import type { Timestamp } from '../entities';
import { RUN_EFFECTS_MAX_BYTES } from '../../domain/automation-limits';
import type { ButtonScope, ButtonSpec, RunEffects, RunKind, RunStatus } from '../../domain/automation-steps';
import { idSchema, replayIdSchema, type ModuleApi } from './common';

export interface ButtonRecord {
  id: string;
  viewKey: string;
  scope: ButtonScope;
  title: string;
  /** `null` : contenu illisible (bouton « Illisible », jamais une exception). */
  spec: ButtonSpec | null;
  paused: boolean;
  archivedAt: Timestamp | null;
}

export interface RunRecord {
  id: string;
  sourceKind: RunKind;
  sourceId: string;
  /** Titre du bouton (vide si le compte ne lit pas la carte visée). */
  buttonTitle: string;
  /** Carte visée par un bouton de carte, `null` pour un bouton de tableau. */
  cardId: string | null;
  occurrenceOn: string;
  status: RunStatus;
  /** `null` : bilan masqué (compte sans lecture de la carte), absent ou illisible. */
  effects: RunEffects | null;
  startedAt: Timestamp;
  startedBy: string;
  /** Poste (identifiant opaque de la session d'écran) qui a démarré l'exécution. */
  startedStation: string;
  /** `true` : démarrée par ce compte, depuis ce poste (« Reprendre » n'est proposé qu'à lui). */
  mine: boolean;
  finishedAt: Timestamp | null;
  undoneAt: Timestamp | null;
  undoneBy: string | null;
}

export interface AutomationState {
  projectId: string;
  /** Interrupteur « Mettre en pause » du projet (arrête les exécutions automatiques des lots suivants ; un bouton reste utilisable). */
  paused: boolean;
  buttons: ButtonRecord[];
  /** Au plus 50 exécutions récentes, les plus récentes d'abord. */
  runs: RunRecord[];
}

const viewKey = z.string().min(1).max(100);
const title = z.string().min(1).max(500);
/** Transport seulement : la forme de la spec est jugée par le noyau (`validateSpec`), avec sa phrase pour la personne. */
const spec = z.strictObject({
  target: z.record(z.string().max(40), z.unknown()),
  steps: z.array(z.record(z.string().max(40), z.unknown())).max(50),
});
const today = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Date invalide.');
const station = z.string().min(1).max(64);

export const automationParams = {
  'automation.list': z.strictObject({ projectId: idSchema }),
  'automation.saveButton': z.strictObject({
    projectId: idSchema,
    /** Absent : création ; présent : modification d'un bouton du projet. */
    id: replayIdSchema.optional(),
    viewKey,
    scope: z.enum(['card', 'board']),
    title,
    spec,
  }),
  'automation.archiveButton': z.strictObject({ projectId: idSchema, id: replayIdSchema }),
  'automation.restoreButton': z.strictObject({ projectId: idSchema, id: replayIdSchema }),
  /** Sans `buttonId` : le projet ; avec : ce bouton. Valeur absolue. */
  'automation.setPaused': z.strictObject({ projectId: idSchema, buttonId: replayIdSchema.optional(), paused: z.boolean() }),
  'automation.beginRun': z.strictObject({
    projectId: idSchema,
    /** Seuls les boutons existent dans ce lot ; les répétitions viennent aux lots suivants. */
    sourceKind: z.enum(['button']),
    sourceId: replayIdSchema,
    /** Bouton de carte : la carte où il est pressé. Bouton de tableau : absent. */
    cardId: replayIdSchema.optional(),
    /** Identifiant de cet appui (forme d'un identifiant de l'application) : chaque appui est une exécution neuve. */
    occurrenceOn: replayIdSchema,
    today,
    station,
  }),
  'automation.finishRun': z.strictObject({
    projectId: idSchema,
    runId: replayIdSchema,
    status: z.enum(['done', 'partial']),
    /** Bilan (JSON, 16 Ko au plus) : validé en forme par le noyau. */
    effects: z.string().max(RUN_EFFECTS_MAX_BYTES * 2),
  }),
  'automation.markUndone': z.strictObject({
    projectId: idSchema,
    runId: replayIdSchema,
    status: z.enum(['undone', 'partly_undone']),
    /** Cartes revenues en arrière (clé lisible du Journal). */
    restored: z.number().int().min(0).max(1000),
  }),
};

export interface AutomationResults {
  'automation.list': AutomationState;
  'automation.saveButton': AutomationState;
  'automation.archiveButton': AutomationState;
  'automation.restoreButton': AutomationState;
  'automation.setPaused': AutomationState;
  'automation.beginRun': RunRecord;
  'automation.finishRun': RunRecord;
  'automation.markUndone': RunRecord;
}

export type AutomationApi = ModuleApi<typeof automationParams, AutomationResults>;
