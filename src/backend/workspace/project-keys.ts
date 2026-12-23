/**
 * Clé des projets (D-485) : tirée une fois par Espace de travail, elle ouvre la clé de chaque dossier de projet (module `projectcopy`).
 * Elle vit dans la base chiffrée, et dans sa sauvegarde complète ; `isSecretRow` (`recovery-file.ts`) la tient hors de tout le reste.
 * Ici, hors du module, parce que la clé de secours appartient à l'Espace de travail et doit prévenir les dossiers.
 */
import type { Db } from '../db/sqlite';
import type { RecoveryRecipient } from './recovery-key';

/** Ligne de `workspace_meta` qui porte la clé des projets. */
export const PROJECTS_KEY_META = 'cle_des_projets';

/** Marque d'une base sortie d'une sauvegarde : sa clé des projets a pu être renouvelée depuis, une neuve est tirée à la première ouverture. */
export const PROJECTS_KEY_DUE_META = 'cle_des_projets_a_tirer';
export function markProjectsKeyDue(db: Db): void {
  db.run("INSERT OR IGNORE INTO workspace_meta (key, value) SELECT ?, 'oui' WHERE EXISTS (SELECT 1 FROM workspace_meta WHERE key = ?)", PROJECTS_KEY_DUE_META, PROJECTS_KEY_META);
}

/** Ce que le module des dossiers de projet fait des gestes sur les clés de l'Espace de travail. */
export interface ProjectKeysHooks {
  /** Dans la transaction qui note, refait ou retire la clé de secours. Ne lève jamais : un dossier ne fait pas échouer ce geste. */
  onSheet(sheet: RecoveryRecipient | null): void;
  /** Avant un renouvellement, rien n'étant encore écrit : le refuse (exception) si un projet ne peut pas changer de clé. */
  beforeRenewal(): void;
  /** Renouvelle la clé des projets et celle de chaque dossier dans `copy`, la base rechiffrée qui prendra la place de l'ancienne. */
  renewIn(copy: Db): void;
  /** La base renouvelée est en place : les dossiers peuvent suivre. */
  afterRenewal(): void;
}

const attached = new WeakMap<Db, ProjectKeysHooks>();
export const attachProjectKeys = (db: Db, hooks: ProjectKeysHooks): void => void attached.set(db, hooks);
/** `null` : base sans module rattaché (base d'essai). */
export const projectKeysOf = (db: Db): ProjectKeysHooks | null => attached.get(db) ?? null;
export const tellProjectKeys = (db: Db, sheet: RecoveryRecipient | null): void => projectKeysOf(db)?.onSheet(sheet);
