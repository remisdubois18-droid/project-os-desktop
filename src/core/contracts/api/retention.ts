/**
 * CONTRAT DE MODULE « retention » (FDP-09, options A et B, D-469 ; UC-36, UC-37 en partie) : durée de conservation des projets clôturés ou
 * archivés, rappel, gel d'un projet, effacement à l'échéance. Règles et valeurs : `src/core/retention/`.
 *
 * Rien ne s'efface tant que la personne n'a pas choisi une durée (`retention.setRule`, toujours « annoncer seulement » la première fois)
 * **puis** activé l'effacement par un second geste. Chaque réglage exige l'empreinte de l'aperçu qui vient d'être montré.
 *
 * D-1431 : dans un projet en cours, `retention.oldData*` montre les données personnelles qui dépassent une durée choisie par famille, réglage de
 * l'ordinateur. Rien n'y est annoncé ni effacé sans une personne. D-1433 : `retention.exportRegister` écrit la fiche du registre.
 */
import { z } from 'zod';
import type { RetentionBlock, RetentionHold, RetentionMode } from '../../retention';
import { OLD_DATA_KINDS, OLD_DATA_MONTHS, type OldDataKind, type OldDataMonths } from '../../retention/old-data';
import { RETENTION_RULES } from '../../retention/rules';
import { idSchema, noParams, type ModuleApi } from './common';

const mode = z.enum(['announce', 'erase']);
const years = z
  .number('Indiquez une durée en années entières.')
  .int('Indiquez une durée en années entières.')
  .min(RETENTION_RULES.minYears, `La durée est d’au moins ${RETENTION_RULES.minYears} an.`)
  .max(RETENTION_RULES.maxYears, `La durée est d’au plus ${RETENTION_RULES.maxYears} ans.`);

const oldKind = z.enum(OLD_DATA_KINDS);

export const retentionParams = {
  /** La règle, les projets clôturés ou archivés et ce qui les attend, le dernier compte rendu non lu. Lecture seule. */
  'retention.state': noParams,
  /** Ce que ce réglage effacerait **aujourd'hui** ; rend l'empreinte à redonner à `retention.setRule`. Lecture seule. */
  'retention.preview': z.strictObject({ years, mode }),
  /**
   * Règle la durée et le mode. Première fois : `announce` seulement. Durée raccourcie ou effacement activé : un délai de prévenance entier
   * recommence pour tous les projets. `CONFLICT` si l'aperçu n'est plus celui qui a été montré.
   */
  'retention.setRule': z.strictObject({ years, mode, fingerprint: z.string().min(1).max(128) }),
  /** Retire la règle : plus rien n'est annoncé ni effacé. Les projets gelés le restent. */
  'retention.clearRule': noParams,
  /**
   * Gèle un projet, clôturé ou en cours (contentieux, demande en cours) : ni lui, ni ses sons, ni ses transcriptions, ni sa corbeille ne
   * s'effacent tant qu'il est gelé (D-1440).
   */
  'retention.hold': z.strictObject({ projectId: idSchema, reason: z.string().trim().min(3, 'Indiquez le motif du gel.').max(500, 'Le motif tient en 500 signes au plus.') }),
  'retention.release': z.strictObject({ projectId: idSchema }),
  /** Le rappel des derniers jours vient d'être **montré** : sans lui, rien ne s'efface (application restée fermée ou réduite). */
  'retention.reminderShown': noParams,
  /** Efface maintenant un projet arrivé à échéance, sans attendre la date annoncée ; `confirmName` : son nom, tapé par la personne. */
  'retention.eraseNow': z.strictObject({ projectId: idSchema, confirmName: z.string().min(1).max(500) }),
  /** Compte rendu lu : il quitte le bandeau. */
  'retention.reportSeen': noParams,
  /** Durée choisie pour chaque famille, et nombre de données qui la dépassent. Lecture seule. */
  'retention.oldData': noParams,
  /** Règle la durée d'une famille sur cet ordinateur ; `null` : aucune. */
  'retention.setOldData': z.strictObject({ kind: oldKind, months: z.literal(OLD_DATA_MONTHS).nullable() }),
  /** Les données d'une famille qui dépassent sa durée, les plus anciennes d'abord. Lecture seule. */
  'retention.oldDataList': z.strictObject({ kind: oldKind }),
  /** Efface pour de bon les données choisies dans cette liste ; une donnée qui n'y est plus est laissée. */
  'retention.eraseOldData': z.strictObject({ kind: oldKind, ids: z.array(idSchema).min(1).max(500) }),
  /** Écrit en Word la fiche du registre des traitements, remplie d'après l'Espace de travail et les réglages de cet ordinateur (D-1433). */
  'retention.exportRegister': z.strictObject({ targetPath: z.string().min(1).max(4096), overwrite: z.boolean().optional() }),
};

export interface RetentionProject {
  id: string;
  name: string;
  /** `active` : projet en cours gelé (seul cas où un projet en cours est listé, pour pouvoir le dégeler). */
  status: 'active' | 'closed' | 'archived';
  trashed: boolean;
  closedOn: string | null;
  /** Jour où la durée est dépassée ; `null` : date de clôture inconnue ou aucune règle. */
  dueOn: string | null;
  due: boolean;
  block: RetentionBlock;
  hold: RetentionHold | null;
  /** Jour de l'effacement annoncé ; `null` hors du mode « effacer à l'échéance ». Ce jour recule tant que le rappel n'a pas été montré. */
  eraseOn: string | null;
  /** Rappel des derniers jours à montrer maintenant. */
  reminder: boolean;
  items: number;
  meetings: number;
  files: number;
}

export interface RetentionReport {
  at: string;
  /** Effacés par l'échéance, ou à la demande de la personne. */
  automatic: boolean;
  projects: number;
  items: number;
  files: number;
  people: number;
  filesLeft: number;
  /** Copie de sécurité faite juste avant, et jour où elle s'efface d'elle-même. */
  copyName: string;
  copyUntil: string;
}

export interface RetentionState {
  today: string;
  rule: { years: number; mode: RetentionMode; setAt: string; setBy: string } | null;
  projects: RetentionProject[];
  /** Dernier passage empêché : pourquoi rien n'a été effacé. */
  blocked: { at: string; message: string } | null;
  /** Comptes rendus d'effacement pas encore lus, réunis. */
  report: RetentionReport | null;
}

export interface RetentionPreview {
  fingerprint: string;
  /** Projets que ce réglage effacerait aujourd'hui s'il n'y avait pas de délai. */
  projects: RetentionProject[];
  /** Un délai de prévenance entier recommence. */
  restartsNotice: boolean;
  /** Premier jour où un effacement pourrait avoir lieu ; `null` : aucun (annoncer seulement, ou aucun projet arrivé à échéance). */
  firstEraseOn: string | null;
}

export interface OldDataState {
  /** `count` : `null` tant qu'aucune durée n'est choisie. */
  kinds: { kind: OldDataKind; months: OldDataMonths | null; count: number | null }[];
}

export interface OldDataEntry {
  id: string;
  label: string;
  detail: string;
  projectId: string | null;
  projectName: string | null;
  /** Jour d'où part la durée. */
  on: string;
  /** Projet partagé avec l'équipe : l'effacement y vaut pour tous. */
  shared: boolean;
}

export interface OldDataList {
  total: number;
  /** Les plus anciennes ; `total` dit combien il y en a en tout. */
  entries: OldDataEntry[];
}

export interface OldDataErased {
  erased: number;
  refused: { label: string; reason: string }[];
  state: OldDataState;
}

export interface RetentionResults {
  'retention.state': RetentionState;
  'retention.preview': RetentionPreview;
  'retention.setRule': RetentionState;
  'retention.clearRule': RetentionState;
  'retention.hold': RetentionState;
  'retention.release': RetentionState;
  'retention.reminderShown': RetentionState;
  'retention.eraseNow': RetentionState;
  'retention.reportSeen': RetentionState;
  'retention.oldData': OldDataState;
  'retention.setOldData': OldDataState;
  'retention.oldDataList': OldDataList;
  'retention.eraseOldData': OldDataErased;
  /** `blanks` : passages laissés à la personne. */
  'retention.exportRegister': { path: string; replaced: boolean; blanks: number };
}

export type RetentionApi = ModuleApi<typeof retentionParams, RetentionResults>;
