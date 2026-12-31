/** Quelles sauvegardes sont les dernières à contenir les fichiers d'un projet (`last-copies.ts`) : calcul seul, sans la base ni le disque. */
import type { ScheduleWrittenFile } from './schedule-store';
import { pushTo } from '../../../core/domain/grouping';

export interface TrackedProject {
  projectId: string;
  name: string;
  /** Où vivent ses fichiers : dans son dossier, dans l'Espace de travail depuis une restauration, ou dans l'Espace de travail. */
  place: 'folder' | 'restored' | 'workspace';
  /** `rel` : chemin dans l'Espace de travail ; `key` : ce qui le désigne dans l'état du poste ; `since` : date de son ajout au projet. */
  files: { key: string; rel: string; name: string; since: string }[];
}

/** Ce pour quoi une sauvegarde est retenue : un projet, et les noms de ses fichiers qui ne sont que là (`null` : tous). */
export interface HeldFor {
  projectId: string;
  name: string;
  files: string[] | null;
}

/** Un fichier ajouté pendant une sauvegarde, datée de son début, peut y être. */
const ADDED_DURING_MS = 60 * 60_000;

/**
 * Pour chaque sauvegarde qui est la dernière à contenir des fichiers d'un projet, alors qu'une plus récente ne les a pas : lesquels.
 * `copies` : dans l'ordre d'écriture. `present` : seules comptent les sauvegardes retrouvées dans le dossier ; demandé seulement si besoin.
 *
 * Une sauvegarde plus ancienne qu'un fichier ne l'a pas. Une date d'ajout démentie (postérieure à la dernière sauvegarde, ou à une
 * sauvegarde où il manquait déjà) vient d'une horloge avancée : dans le doute, la sauvegarde est réputée l'avoir, et reste.
 */
export function lastCopies(copies: readonly ScheduleWrittenFile[], present: (f: ScheduleWrittenFile) => boolean, projects: () => readonly TrackedProject[]): Map<ScheduleWrittenFile, HeldFor[]> {
  const held = new Map<ScheduleWrittenFile, HeldFor[]>();
  const newest = copies.at(-1);
  // La plus récente a tout : rien à retenir, la base n'est pas lue.
  if (newest?.absent === undefined) return held;
  const known = new Map<ScheduleWrittenFile, boolean>([[newest, true]]);
  const isPresent = (f: ScheduleWrittenFile) => known.get(f) ?? (known.set(f, present(f)), known.get(f)!);
  const until = (f: ScheduleWrittenFile) => new Date(Date.parse(f.createdAt) + ADDED_DURING_MS).toISOString();
  for (const { projectId, name, files } of projects()) {
    const missingFrom = (f: ScheduleWrittenFile) => f.absent?.find((a) => a.projectId === projectId)?.files;
    const lists = copies.flatMap((f) => {
      const missing = missingFrom(f);
      return Array.isArray(missing) ? [{ until: until(f), missing: new Set(missing) }] : [];
    });
    const wrongDate = (f: TrackedProject['files'][number]) => f.since > until(newest) || lists.some((l) => f.since > l.until && l.missing.has(f.key));
    let needed = files.map((f) => ({ ...f, since: wrongDate(f) ? '' : f.since }));
    for (const copy of [...copies].reverse()) {
      if (needed.length === 0) break;
      const missing = missingFrom(copy);
      if (missing === 'all') continue;
      const absent = new Set(missing);
      const has = new Set(needed.filter((f) => f.since <= until(copy) && !absent.has(f.key)));
      if (has.size === 0 || !isPresent(copy)) continue;
      if (copy !== newest) pushTo(held, copy, { projectId, name, files: has.size === files.length ? null : [...has].map((f) => f.name) });
      needed = needed.filter((f) => !has.has(f));
    }
  }
  return held;
}
