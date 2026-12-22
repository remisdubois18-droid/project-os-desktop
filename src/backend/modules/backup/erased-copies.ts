/**
 * Copies qui gardent un élément effacé définitivement (D-421, SEC-N15) : **lecture seule**. Après un effacement (corbeille
 * vidée, projet effacé, règle de conservation appliquée), l'écran dit quelles sauvegardes le contiennent encore et quand
 * les sauvegardes programmées seront remplacées par leur rotation. Aucune sauvegarde n'est ouverte, modifiée ni effacée :
 * seules les dates (état de la programmation, nom ou date des fichiers, journal) sont lues.
 */
import { existsSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { AUTO_BACKUP_DIR, BACKUP_EXTENSION } from '../../../core/backup/format';
import { safetyCopyDate } from '../../../core/backup/port';
import type { BackupCopiesBefore } from '../../../core/contracts/api/backup';
import type { WorkspaceSession } from '../../workspace/session';
import { copiesPlacement, nextSlot, ROTATION_MAX_DELETIONS, type CopyPlacement } from './schedule';
import { SCHEDULE_FILES_MAX, type ScheduleEntry, type ScheduleWrittenFile } from './schedule-store';

/** `avant-migration-2026-12-17T10-20-30-123Z.posbak` → `2026-12-17T10:20:30.123Z` ; `null` si le nom ne suit pas ce modèle. */
export function stampOf(fileName: string): string | null {
  const m = /^avant-migration-(\d{4}-\d{2}-\d{2})T(\d{2})-(\d{2})-(\d{2})-(\d{3})Z\./.exec(fileName);
  if (!m) return null;
  const iso = `${m[1]}T${m[2]}:${m[3]}:${m[4]}.${m[5]}Z`;
  return Number.isNaN(Date.parse(iso)) ? null : iso;
}

/** Sauvegardes de sécurité faites avant une mise à jour de l'espace (dossier de l'espace), antérieures à `at`. */
export function beforeUpdateCopies(directory: string, at: string): BackupCopiesBefore['beforeUpdate'] {
  const dir = join(directory, ...AUTO_BACKUP_DIR.split('/'));
  const dates: string[] = [];
  try {
    if (existsSync(dir)) {
      for (const name of readdirSync(dir)) {
        if (!name.endsWith(`.${BACKUP_EXTENSION}`) || safetyCopyDate(name) !== null) continue;
        let when = stampOf(name);
        if (when === null) {
          try {
            when = statSync(join(dir, name)).mtime.toISOString();
          } catch {
            continue;
          }
        }
        if (when < at) dates.push(when);
      }
    }
  } catch {
    /* dossier illisible : rien à dire de plus que la phrase générale */
  }
  dates.sort();
  return { count: dates.length, oldest: dates[0] ?? null, newest: dates.at(-1) ?? null };
}

/** Copies de sécurité faites juste avant un effacement à l'échéance (D-469) : dossier de l'espace, effacées d'elles-mêmes après leur délai. */
export function beforeErasureCopies(directory: string, at: string): Pick<BackupCopiesBefore, 'beforeErasure'> {
  let dates: string[] = [];
  try {
    dates = readdirSync(join(directory, ...AUTO_BACKUP_DIR.split('/')))
      .flatMap((name) => safetyCopyDate(name) ?? [])
      .filter((when) => when <= at)
      .sort();
  } catch {
    /* dossier absent ou illisible */
  }
  return dates.length === 0 ? {} : { beforeErasure: { count: dates.length, oldest: dates[0]!, newest: dates.at(-1)! } };
}

/**
 * Sauvegardes programmées faites avant `at` qui le gardent encore, et date à laquelle la rotation « garder les N dernières »
 * aura remplacé celles qu'elle suit, si chaque passage réussit. Mêmes règles que la rotation (`copiesPlacement`) : la
 * fenêtre des N ne compte que les sauvegardes présentes par leurs attributs ; une sauvegarde d'un ancien dossier, gelée
 * après une incohérence, de nom non sûr, en lecture seule ou de taille changée n'est jamais effacée par elle (comptée dans
 * `outside`, sans date) ; une sauvegarde d'un dossier injoignable maintenant (clé débranchée) est comptée à part
 * (`unreachable`, sans date). Les sauvegardes d'avant sortent de la fenêtre au `keep − after`-ième passage (au plus tôt le
 * prochain : si elles en sont déjà sorties, un passage précédent ne les a pas encore effacées — plafond par passage, budget
 * de temps, erreur passagère) ; au plus `ROTATION_MAX_DELETIONS` effacements par passage. `keep` nul (tout garder) : jamais
 * remplacées. Programmation arrêtée sur ce poste (`running` faux) : pas de date. Liste suivie pleine : des sauvegardes plus
 * anciennes, sorties de la liste, peuvent encore être dans le dossier (`listFull`). Une sauvegarde retenue pour les fichiers d'un projet
 * dont le dossier manque aux suivantes (D-485) est comptée dans `held`, sans date.
 */
export function scheduledCopies(
  entry: ScheduleEntry,
  at: string,
  now: Date,
  running: boolean,
  workspaceDir: string,
  placement: Map<ScheduleWrittenFile, CopyPlacement> = copiesPlacement(entry.files, entry.destination, workspaceDir, now),
): NonNullable<BackupCopiesBefore['scheduled']> {
  const place = (f: ScheduleWrittenFile) => placement.get(f) ?? 'gone';
  const beforeFiles = entry.files.filter((f) => f.createdAt < at && place(f) !== 'gone');
  const before = beforeFiles.map((f) => f.createdAt).sort();
  const rotated = beforeFiles.filter((f) => place(f) === 'rotated').length;
  const held = beforeFiles.filter((f) => place(f) === 'held').length;
  const after = entry.files.filter((f) => f.createdAt >= at && ['rotated', 'held'].includes(place(f))).length;
  let replacedBy: string | null = null;
  if (entry.keep !== null && rotated > 0 && running) {
    const passes = Math.max(entry.keep - after, 1) + Math.ceil(rotated / ROTATION_MAX_DELETIONS) - 1;
    let slot = nextSlot(entry.rhythm, now);
    for (let i = 1; i < passes; i++) slot = nextSlot(entry.rhythm, slot);
    replacedBy = slot.toISOString();
  }
  return {
    keep: entry.keep,
    rhythm: entry.rhythm.kind,
    running,
    before: before.length,
    oldest: before[0] ?? null,
    newest: before.at(-1) ?? null,
    replacedBy,
    outside: beforeFiles.filter((f) => place(f) === 'outside').length,
    unreachable: beforeFiles.filter((f) => place(f) === 'unreachable').length,
    ...(entry.keep !== null && held > 0 ? { held } : {}),
    listFull: entry.files.length >= SCHEDULE_FILES_MAX,
  };
}

/** Dernière sauvegarde faite à la main (journal `backup.created` de cet espace) avant `at`, ou `null`. */
export function lastManualBefore(s: WorkspaceSession, at: string): string | null {
  const row = s.db.get<{ at: string | null }>(
    "SELECT MAX(at) AS at FROM events WHERE entity_id = ? AND entity_kind = 'workspace' AND action = 'backup.created' AND at < ?",
    s.info.id,
    at,
  );
  return row?.at ?? null;
}
