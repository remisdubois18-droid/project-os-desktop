/**
 * Brouillons du poste (`ui_drafts`) d'objets effacés pour de bon (D-1524), retirés par le module qui les efface, dans sa transaction.
 * Toujours par identifiant : un objet absent n'est pas un objet effacé, il peut revenir avec une copie du projet mise à part.
 */
import type { Db } from '../db/sqlite';
import { deleteRowsWhere, type PurgedRows } from '../util/purge-rows';

export const forgetDrafts = (db: Db, subjectIds: readonly string[]): PurgedRows => deleteRowsWhere(db, 'ui_drafts', 'subject_id', subjectIds);
