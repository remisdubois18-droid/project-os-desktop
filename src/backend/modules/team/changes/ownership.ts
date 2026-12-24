/**
 * À quel projet appartient vraiment une ligne de ce poste (D-532). Un identifiant se copie : un lot d'un projet partagé peut citer une ligne d'un autre
 * projet, partagé ou non. C'est donc la base qui le dit, jamais le lot.
 */
import type { Db } from '../../../db/sqlite';
import { resolveProjectPath } from '../../projectfile/scopes';
import { ADMINS } from './admin-scope';
import type { ExchangedTable, Row } from './catalog';
import type { Register } from './register';

/** Projet au bout de chaque chemin ; `null` : un parent n'est plus là. */
export const projectsOf = (db: Db, table: ExchangedTable, row: Row): (string | null)[] =>
  table.paths.map((p) => {
    const found = resolveProjectPath(db, row, p);
    return found === 'workspace' || found === 'origin' ? null : found;
  });

/** Vrai : la ligne tient à un autre projet que celui-ci. */
export const isForeign = (db: Db, table: ExchangedTable, row: Row, project: string | null): boolean => table.paths.length > 0 && projectsOf(db, table, row).some((p) => p !== null && p !== project);

/** Portée ouverte qui connaît cette ligne et à laquelle elle appartient ici. `row` : la ligne de la base, ou ce qu'elle était. */
export function homeOf(db: Db, register: Register, table: ExchangedTable, key: string, row: Row | null): string | null {
  // Chez les administrateurs, une ligne `projects` dit seulement qu'un projet est effacé (`admin-scope.ts`).
  return register.scopesOf(table.name, key).find((s) => (s.key !== ADMINS || table.scope === 'admins') && (row === null || !isForeign(db, table, row, s.project)))?.key ?? null;
}
