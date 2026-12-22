/**
 * Clé des projets (D-485) : tirée une fois par Espace de travail, elle ouvre la clé de chaque dossier de projet (module `projectcopy`).
 * Elle vit dans la base chiffrée, et dans sa sauvegarde complète ; `isSecretRow` (`recovery-file.ts`) la tient hors de tout le reste.
 * Ici, hors du module, parce que la clé de secours appartient à l'Espace de travail et doit prévenir les dossiers.
 */
import type { Db } from '../db/sqlite';
import type { RecoveryRecipient } from './recovery-key';

/** Ligne de `workspace_meta` qui porte la clé des projets. */
export const PROJECTS_KEY_META = 'cle_des_projets';

/** Appelé dans la transaction qui note, refait ou retire la clé de secours. Ne lève jamais : un dossier ne fait pas échouer ce geste. */
export type OnRecoverySheet = (sheet: RecoveryRecipient | null) => void;

const listeners = new WeakMap<Db, OnRecoverySheet>();
export const attachProjectKeys = (db: Db, onSheet: OnRecoverySheet): void => void listeners.set(db, onSheet);
export const tellProjectKeys = (db: Db, sheet: RecoveryRecipient | null): void => listeners.get(db)?.(sheet);
