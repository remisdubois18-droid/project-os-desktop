/**
 * Copies qui gardent un élément effacé définitivement (D-412, SEC-N15) : **lecture seule**. Après un effacement (corbeille
 * vidée, projet effacé, règle de conservation appliquée), l'écran dit quelles sauvegardes le contiennent encore et quand
 * les sauvegardes programmées seront remplacées par leur rotation. Aucune sauvegarde n'est ouverte, modifiée ni effacée :
 * seules les dates (état de la programmation, nom ou date des fichiers, journal) sont lues.
 */
import { existsSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { AUTO_BACKUP_DIR, BACKUP_EXTENSION } from '../../../core/backup/format';
import type { BackupCopiesBefore } from '../../../core/contracts/api/backup';
import type { WorkspaceSession } from '../../workspace/session';
import { nextSlot, outsideRotation } from './schedule';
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
        if (!name.endsWith(`.${BACKUP_EXTENSION}`)) continue;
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

/**
 * Sauvegardes programmées faites avant `at` et encore présentes, et date à laquelle la rotation « garder les N dernières »
 * les aura toutes remplacées si chaque passage réussit : la N-ième sauvegarde faite depuis l'effacement efface la dernière
 * d'avant. Mêmes règles que la rotation (`outsideRotation`) : une sauvegarde d'un ancien dossier, gelée après une
 * incohérence de dates ou de nom non sûr n'est jamais effacée par elle ; elle est comptée à part, sans date. `keep` nul
 * (tout garder) : jamais remplacées. Programmation arrêtée sur ce poste (`running` faux) : pas de date. Liste suivie pleine :
 * des sauvegardes plus anciennes, sorties de la liste, peuvent encore être dans le dossier (`listFull`).
 */
export function scheduledCopies(
  entry: ScheduleEntry,
  at: string,
  now: Date,
  running: boolean,
  workspaceDir: string,
  probes: { present?: (f: ScheduleWrittenFile) => boolean; outside?: Set<ScheduleWrittenFile> } = {},
): NonNullable<BackupCopiesBefore['scheduled']> {
  const present = probes.present ?? ((f: ScheduleWrittenFile) => existsSync(join(f.directory, f.name)));
  const outside = probes.outside ?? outsideRotation(entry.files, entry.destination, workspaceDir, now);
  const kept = entry.files.filter(present);
  const beforeFiles = kept.filter((f) => f.createdAt < at);
  const before = beforeFiles.map((f) => f.createdAt).sort();
  const rotated = beforeFiles.filter((f) => !outside.has(f));
  const outsideCount = beforeFiles.length - rotated.length;
  const after = kept.filter((f) => f.createdAt >= at && !outside.has(f)).length;
  let replacedBy: string | null = null;
  let stuck = 0;
  if (entry.keep !== null && rotated.length > 0 && running) {
    const remaining = entry.keep - after;
    if (remaining <= 0) {
      // La rotation aurait déjà dû les effacer : elle ne le fera pas (fichier gardé hors de sa vue) ; comptées sans date.
      stuck = rotated.length;
    } else {
      let slot = nextSlot(entry.rhythm, now);
      for (let i = 1; i < remaining; i++) slot = nextSlot(entry.rhythm, slot);
      replacedBy = slot.toISOString();
    }
  }
  return {
    keep: entry.keep,
    rhythm: entry.rhythm.kind,
    running,
    before: before.length,
    oldest: before[0] ?? null,
    newest: before.at(-1) ?? null,
    replacedBy,
    outside: outsideCount + stuck,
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
