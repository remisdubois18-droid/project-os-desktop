/**
 * Message « Espace de travail mis à jour », montré une seule fois après qu'une version plus récente du logiciel a mis à jour l'espace **sur
 * ce poste** : nouvelle version, copie d'avant et sa date, jusqu'à ce que la personne le ferme.
 *
 * Deux notes, propres au poste et à l'espace (`backup/rappels.json`, comme les réponses de D-371) :
 * - `opened` : version du logiciel et dossier de la dernière ouverture ;
 * - `updated` : la mise à jour à dire. Écrite seulement après une mise à jour prouvée (évolutions inscrites après la copie), retirée par
 *   « Fermer ». Un espace neuf, une ouverture ordinaire, une restauration ou un autre poste n'en écrivent pas.
 *
 * Une évolution faite par la MÊME version ne se dit pas (logiciel en développement). Le numéro ne suffit pas à le savoir : deux logiciels
 * différents ont porté le numéro 0.9.1. Une évolution est donc tue seulement si les évolutions d'avant portent déjà ce numéro ET si ce poste
 * a déjà ouvert cet espace, dans ce dossier, avec ce numéro.
 */
import { resolve } from 'node:path';
import type { BackupUpdateNotice } from '../../../core/contracts/api/backup';
import type { Db } from '../../db/sqlite';
import type { WorkspaceSession } from '../../workspace/session';
import { beforeUpdateCopySize } from './auto-copies';
import { stampOf } from './erased-copies';
import type { ReminderStore } from './reminder';

/** Mise à jour réussie, telle que l'ouverture l'a prouvée. `from` : version des dernières évolutions d'avant ; `copy` : nom de la copie d'avant. */
export interface FinishedUpdate {
  from: string | null;
  copy: string;
}

/** Version du logiciel qui a fait les dernières évolutions de l'espace. */
export function lastUpdateVersion(db: Db): string | null {
  return db.get<{ app_version: string }>('SELECT app_version FROM _migrations ORDER BY rowid DESC LIMIT 1')?.app_version ?? null;
}

/** À chaque espace ouvert ou créé : note la version qui l'ouvre et, s'il vient d'être mis à jour, le message à montrer. Jamais bloquant. */
export function noteOpening(store: ReminderStore, s: WorkspaceSession, update: FinishedUpdate | undefined): void {
  const directory = resolve(s.info.directory);
  const version = s.appVersion;
  const { opened } = store.get(s.info.id);
  const known = opened?.version === version && opened.directory === directory;
  const told = update !== undefined && !(known && update.from === version);
  if (known && !told) return;
  const size = told ? beforeUpdateCopySize(directory, update.copy) : null;
  try {
    store.set(s.info.id, { opened: { version, directory }, ...(told ? { updated: { version, directory, copy: update.copy, size: size ?? 0 } } : {}) });
  } catch {
    /* réglages non inscriptibles : l'ouverture continue, sans message */
  }
}

/** Message à montrer pour l'espace ouvert, ou `null`. La copie n'est citée que si son fichier est là, entier. */
export function updateNotice(store: ReminderStore, s: WorkspaceSession): BackupUpdateNotice | null {
  const { updated } = store.get(s.info.id);
  if (!updated) return null;
  const size = beforeUpdateCopySize(s.info.directory, updated.copy);
  const copyAt = size !== null && size === updated.size ? stampOf(updated.copy) : null;
  // Même espace ouvert depuis un autre dossier, sans la copie : une restauration, qui n'a pas été mise à jour ici.
  if (copyAt === null && updated.directory !== resolve(s.info.directory)) return null;
  return { version: updated.version, copyAt };
}

/** « Fermer » : le message de cette mise à jour ne revient plus. */
export function closeUpdateNotice(store: ReminderStore, s: WorkspaceSession): null {
  if (store.get(s.info.id).updated) store.set(s.info.id, { updated: undefined });
  return null;
}
