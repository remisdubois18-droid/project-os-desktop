/**
 * CONTRAT DE MODULE « rules » — responsable : chantier T12 (règles automatiques « Quand… alors… » du Kanban ; UC-37, UC-42). Les méthodes de
 * ce module sont préfixées par `rule.`. Seul le responsable du module modifie ce fichier.
 *
 * Principes :
 * - tables propres répliquées, de portée projet (`automation_rules`, `rule_runs`, puis `rule_settings` au lot T12b) ; **aucune méthode ne
 *   déclenche de geste** : une règle agit à l'écran, à l'occasion d'un geste de la personne, par les méthodes existantes (`board.*`,
 *   `label.*`, `comment.add`) ; le rejeu transporte des lignes et des écritures ordinaires, il n'exécute rien (D-112) ;
 * - une règle est une liste fermée (`domain/automation-rules.ts`), jamais un texte qui s'exécute ; elle ne change jamais l'échéance, le
 *   responsable ni l'étape ; une règle mise de côté (`archivedAt`) n'est jamais supprimée ;
 * - la **pause** est celle de T11 (`automation.setPaused`) : une seule pause pour les boutons et les règles ;
 * - une exécution commence par `rule.begin` (ligne « démarrée », compte pour le plafond de l'heure), puis les gestes, puis `rule.finish` ;
 *   `rule.skip` écrit une exécution sautée (raison de la liste fermée) ;
 * - tous les schémas sont stricts.
 */
import { z } from 'zod';
import type { Timestamp } from '../entities';
import type { RuleSpec, SkipReason } from '../../domain/automation-rules';
import { RULE_CAP_MAX, RULE_CAP_MIN, SKIP_REASONS } from '../../domain/automation-rules';
import { idSchema, replayIdSchema, type ModuleApi } from './common';

export type RuleProblem = 'illegible' | 'column' | 'label';

export interface RuleRecord {
  id: string;
  viewKey: string;
  /** `''` : sans nom. */
  name: string;
  /** `null` : contenu illisible (règle « à corriger », jamais exécutée). */
  spec: RuleSpec | null;
  enabled: boolean;
  /** Rang d'exécution (ordre de création). */
  position: number;
  archivedAt: Timestamp | null;
  /** Pourquoi la règle est « à corriger » (colonne ou étiquette absente du projet, contenu illisible), sinon `null`. */
  problem: RuleProblem | null;
}

export type RuleRunStatus = 'started' | 'done' | 'partial' | 'skipped';

export interface RuleRunRecord {
  id: string;
  ruleId: string;
  /** Nom de la règle au moment de la lecture (vide si elle n'a pas de nom). */
  ruleName: string;
  cardId: string;
  status: RuleRunStatus;
  reason: SkipReason | null;
  startedAt: Timestamp;
  startedBy: string;
}

export interface RulesState {
  projectId: string;
  /** Pause du projet : celle de T11 (`automation.setPaused`). */
  paused: boolean;
  /** Plafond d'actions de règles par heure et par projet. */
  capPerHour: number;
  /** Exécutions de l'heure écoulée (heure glissante) qui comptent pour le plafond : information de l'écran, écrite nulle part. */
  usedInHour: number;
  /** Exécutions sautées de l'heure écoulée (information de l'écran). */
  skippedInHour: number;
  /** Heure du poste à la lecture (sert aux comptes ci-dessus). */
  asOf: Timestamp;
  rules: RuleRecord[];
  /** Au plus 50 exécutions récentes, les plus récentes d'abord. */
  runs: RuleRunRecord[];
}

const name = z.string().max(400);
/** Transport seulement : la forme de la règle est jugée par le noyau (`validateRuleSpec`), avec sa phrase pour la personne. */
const spec = z.strictObject({
  when: z.record(z.string().max(40), z.unknown()),
  only: z.array(z.record(z.string().max(40), z.unknown())).max(20),
  then: z.array(z.record(z.string().max(40), z.unknown())).max(20),
});
const viewKey = z.string().min(1).max(100);
const reason = z.enum(SKIP_REASONS as unknown as [SkipReason, ...SkipReason[]]);

export const ruleParams = {
  'rule.list': z.strictObject({ projectId: idSchema }),
  'rule.create': z.strictObject({ projectId: idSchema, viewKey, name: name.optional(), spec, enabled: z.boolean().optional() }),
  /** Valeurs absolues : `name`, `spec`, `enabled` absents = inchangés. */
  'rule.update': z.strictObject({ projectId: idSchema, id: replayIdSchema, name: name.optional(), spec: spec.optional(), enabled: z.boolean().optional() }),
  'rule.archive': z.strictObject({ projectId: idSchema, id: replayIdSchema }),
  'rule.restore': z.strictObject({ projectId: idSchema, id: replayIdSchema }),
  'rule.begin': z.strictObject({ projectId: idSchema, ruleId: replayIdSchema, cardId: replayIdSchema, station: z.string().min(1).max(64) }),
  'rule.finish': z.strictObject({ projectId: idSchema, runId: replayIdSchema, status: z.enum(['done', 'partial']), reason: reason.optional() }),
  'rule.skip': z.strictObject({ projectId: idSchema, ruleId: replayIdSchema, cardId: replayIdSchema, reason, station: z.string().min(1).max(64) }),
  /** T12b : plafond d'actions de règles par heure et par projet (valeur absolue, de 10 à 500). */
  'rule.setCap': z.strictObject({ projectId: idSchema, maxPerHour: z.number().int().min(RULE_CAP_MIN).max(RULE_CAP_MAX) }),
};

export interface RuleResults {
  'rule.list': RulesState;
  'rule.create': RulesState;
  'rule.update': RulesState;
  'rule.archive': RulesState;
  'rule.restore': RulesState;
  'rule.begin': RuleRunRecord;
  'rule.finish': RuleRunRecord;
  'rule.skip': RuleRunRecord;
  'rule.setCap': RulesState;
}

export type RulesApi = ModuleApi<typeof ruleParams, RuleResults>;
