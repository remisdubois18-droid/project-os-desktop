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
import type { RepeatUnit } from '../../domain/automation-dates';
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
  /** `true` : démarrée sous ce profil (« Reprendre » n'est proposé qu'à lui). */
  mine: boolean;
  finishedAt: Timestamp | null;
  undoneAt: Timestamp | null;
  undoneBy: string | null;
}

/** Réponse de `automation.beginRun`. */
export interface StartedRun extends RunRecord {
  /** Échéance avancée de nouveau : la carte suivante d'une avance annulée est revenue dans le projet. Elle reprend sa place, rien n'est créé (D-564). */
  returned?: string;
}

/** Échéance qui se répète (T11b) : une série, portée par la carte vivante du moment. Une règle retirée est mise de côté (`archivedAt`). */
export interface DueRepeatRecord {
  /** Identifiant de la série (stable : il suit la répétition de carte en carte). */
  series: string;
  /** La carte qui porte la répétition en ce moment (la dernière occurrence, propre). */
  cardId: string;
  viewKey: string;
  /** `day`, `week`, `month` : jours du calendrier ; `workday` (CAL-l) : tous les N jours de travail, comptés avec les jours de la personne de la carte créée, sinon de l'équipe. */
  unit: RepeatUnit;
  every: number;
  anchorDay: number;
  paused: boolean;
  archivedAt: Timestamp | null;
}

/** Une occurrence rangée d'une série (« Mois précédents ») : la carte telle qu'elle était, archivée, restaurable, jamais supprimée. */
export interface DueOccurrenceRecord {
  /** Identifiant de l'exécution qui l'a rangée (dérivé de la série, de l'échéance et du numéro de l'avance). */
  id: string;
  series: string;
  /** La carte rangée (archivée). */
  cardId: string;
  /** La carte propre qui l'a remplacée. */
  nextCardId: string;
  /** Échéance de cette occurrence (AAAA-MM-JJ). */
  dueOn: string;
  /** `true` : l'avance a été annulée (la carte est revenue sur le tableau). */
  undone: boolean;
  doneAt: Timestamp;
}

/** Carte qui se répète à l'ouverture du tableau (T11c). Une répétition retirée est mise de côté (`archivedAt`), jamais supprimée. */
export interface CardRepeatRecord {
  id: string;
  viewKey: string;
  /** Modèle de carte (T5b) dont la carte est faite. */
  templateId: string;
  /** Colonne où ranger la carte ; `''` : la colonne qui reçoit les cartes nouvelles. */
  column: string;
  /** `day`, `week`, `month` : jours du calendrier ; `workday` (CAL-l) : tous les N jours de travail, la date suivante venant N jours de travail après la précédente. */
  unit: RepeatUnit;
  every: number;
  /** Première date (AAAA-MM-JJ). */
  firstOn: string;
  /** Échéance de la carte créée : `null` aucune ; 0 le jour même de la date ; N jours après. */
  dueOffset: number | null;
  paused: boolean;
  archivedAt: Timestamp | null;
  /** `false` : cadence illisible (contenu discordant reçu) ; la répétition ne s'exécute pas. */
  readable: boolean;
  /** La plus récente date pour laquelle une exécution existe (faite, annulée ou interrompue : une date n'est jamais refaite), `null` : aucune. */
  lastOn: string | null;
}

export interface AutomationState {
  projectId: string;
  /** Interrupteur « Mettre en pause » du projet (arrête les exécutions automatiques des lots suivants ; un bouton reste utilisable). */
  paused: boolean;
  buttons: ButtonRecord[];
  /** Au plus 50 exécutions récentes, les plus récentes d'abord. */
  runs: RunRecord[];
  /** Échéances qui se répètent (T11b), mises de côté comprises. */
  dueRepeats: DueRepeatRecord[];
  /** Occurrences rangées des séries, les plus récentes d'abord (200 au plus). */
  dueOccurrences: DueOccurrenceRecord[];
  /** Cartes qui se répètent (T11c), mises de côté comprises. */
  cardRepeats: CardRepeatRecord[];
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
    /** Un bouton, la série d'une échéance qui se répète (T11b), ou une carte qui se répète à l'ouverture (T11c : la date de l'occurrence, pas de carte). */
    sourceKind: z.enum(['button', 'due', 'repeat']),
    sourceId: replayIdSchema,
    /** Bouton de carte : la carte où il est pressé. Bouton de tableau : absent. Échéance : la carte cochée « Terminé ». */
    cardId: replayIdSchema.optional(),
    /** Bouton : identifiant de cet appui (chaque appui est une exécution neuve). Échéance : l'échéance de la carte cochée. Carte qui se répète : la date de l'occurrence (AAAA-MM-JJ). */
    occurrenceOn: z.string().min(1).max(40),
    today,
    station,
  }),
  'automation.finishRun': z.strictObject({
    projectId: idSchema,
    runId: replayIdSchema,
    status: z.enum(['done', 'partial']),
    /** Bilan (JSON, 16 Ko au plus) : validé en forme par le noyau. */
    effects: z.string().max(RUN_EFFECTS_MAX_BYTES * 2),
    /** Échéance qui se répète : la carte propre qui remplace l'occurrence rangée (absente : rien n'a avancé). */
    nextCard: replayIdSchema.optional(),
  }),
  /**
   * T11b : régler l'échéance qui se répète d'une carte (valeur absolue). `rule = null` : la mettre de côté. La carte est sans étapes, dans un
   * tableau Kanban du projet, et a une échéance. `paused` absent : inchangé (nouvelle règle : en marche).
   */
  'automation.setDueRepeat': z.strictObject({
    projectId: idSchema,
    itemId: replayIdSchema,
    rule: z.strictObject({ unit: z.enum(['day', 'workday', 'week', 'weekdays', 'month', 'monthday', 'year']), every: z.number().int().min(1).max(365), anchorDay: z.number().int().min(1).max(127) }).nullable(),
    paused: z.boolean().optional(),
    /**
     * CAL-l (D-184 QL-3) : marque d'un changement explicite de la façon de compter (geste « Changer la façon de compter… »). Absente : opération ordinaire, qui ne
     * peut pas changer de façon de compter une série en service (refusée à l'origine et au point). L'échéance de la carte ne bouge pas.
     */
    modeChange: z.literal(true).optional(),
  }),
  /**
   * T11c : créer ou modifier une carte qui se répète (valeurs absolues). `column` vide : la colonne des cartes nouvelles. Le modèle et la colonne sont
   * ceux **de ce projet** (une opération forgée est refusée en entier). `paused` absent : inchangé (nouvelle répétition : en marche).
   */
  'automation.saveRepeat': z.strictObject({
    projectId: idSchema,
    id: replayIdSchema.optional(),
    viewKey,
    templateId: replayIdSchema,
    column: z.union([z.literal(''), replayIdSchema]),
    /** « Jours choisis » et « 2e mardi du mois » sont refusés au point (`validateRepeat`) : ils règlent l'échéance d'une tâche (D-564). */
    unit: z.enum(['day', 'workday', 'week', 'weekdays', 'month', 'monthday', 'year']),
    every: z.number().int().min(1).max(365),
    firstOn: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Date invalide.'),
    dueOffset: z.number().int().min(0).max(365).nullable(),
    paused: z.boolean().optional(),
    /**
     * CAL-l (D-184 QL-3) : jour du geste « Changer la façon de compter… » (AAAA-MM-JJ), marque d'un changement explicite ; `firstOn` est alors la prochaine date
     * (la dernière carte faite n'est pas touchée). Absent : opération ordinaire, qui ne change pas la façon de compter d'une répétition existante.
     */
    modeChangeOn: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Date invalide.').optional(),
  }),
  'automation.archiveRepeat': z.strictObject({ projectId: idSchema, id: replayIdSchema }),
  'automation.restoreRepeat': z.strictObject({ projectId: idSchema, id: replayIdSchema }),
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
  'automation.beginRun': StartedRun;
  'automation.finishRun': RunRecord;
  'automation.markUndone': RunRecord;
  'automation.setDueRepeat': AutomationState;
  'automation.saveRepeat': AutomationState;
  'automation.archiveRepeat': AutomationState;
  'automation.restoreRepeat': AutomationState;
}

export type AutomationApi = ModuleApi<typeof automationParams, AutomationResults>;
