/**
 * Demandes, programmes, essais de choix et arbitrages du portefeuille (D-543). Ils voyagent dans leur propre portée, `admins`, fermée avec une clé que
 * seuls les administrateurs de l'équipe reçoivent. Un projet effacé pour de bon y est dit par une ligne à part, `projects`, sans aucun contenu : un
 * administrateur qui n'a pas ce projet retire ainsi, lui aussi, ce que les arbitrages en gardaient.
 */
import type { TeamCell, TeamRow } from '../../../../core/contracts/team';
import { detailWithoutProjects, rowWithoutProjects } from '../../../../core/portfolio/shared-rows';
import type { Db } from '../../../db/sqlite';
import type { Register } from './register';

export const ADMINS = 'admins';

/** Parentes d'abord : l'ordre d'un premier partage. */
export const ADMIN_TABLES = [
  'portfolio_programs',
  'portfolio_selections',
  'portfolio_requests',
  'portfolio_request_scores',
  'portfolio_request_decisions',
  'portfolio_arbitrations',
  'portfolio_arbitration_projects',
] as const;
const NAMES: ReadonlySet<string> = new Set(ADMIN_TABLES);
export const isAdminTable = (table: string): boolean => NAMES.has(table);

export const erasedProjectRow = (projectId: string): TeamRow => ({ table: 'projects', key: [projectId], kind: 'purge', cells: [] });

/** Des lignes des administrateurs citent-elles ce projet ? Un texte long est à part : la ligne ne dit pas ce qu'il cite. */
const citesProject = (db: Db, projectId: string): boolean =>
  db.get(
    `SELECT 1 AS x FROM team_rows r WHERE r.scope = 'admins' AND r.tbl <> 'projects' AND (instr(r.key, ?1) > 0 OR instr(r.cells, ?1) > 0
     OR EXISTS (SELECT 1 FROM json_each(r.cells) c JOIN team_texts t ON t.sha256 = json_extract(c.value, '$.large') WHERE instr(t.text, ?1) > 0)) LIMIT 1`,
    projectId,
  ) !== undefined;

/** Vrai : l'effacement de ce projet reste à dire aux autres administrateurs. */
export const isErasureToTell = (db: Db, projectId: string): boolean =>
  db.get("SELECT 1 AS x FROM team_purged WHERE scope = 'admins' AND id = ?", projectId) === undefined && citesProject(db, projectId);

/** Projets partagés dont cet ordinateur a appris l'effacement, dans leur propre portée. */
export const erasedProjects = (db: Db): string[] => db.all<{ id: string }>("SELECT DISTINCT id FROM team_purged WHERE scope LIKE 'project.' || id || '.%'").map((r) => r.id);

/** Ce qu'une écriture garde d'une ligne, sans ces projets : le ménage du registre dit alors la même chose que les tables. */
export function cellsWithoutProjects(register: Register, table: string, key: readonly (string | number)[], cells: readonly TeamCell[], ids: ReadonlySet<string>): TeamCell[] {
  if (table === 'portfolio_arbitration_projects') return ids.has(String(key[1])) ? cells.map((c) => ({ column: c.column, value: null })) : [...cells];
  const small = Object.fromEntries(cells.flatMap((c) => ('value' in c ? [[c.column, c.value]] : [])));
  const clean = rowWithoutProjects(table, small, ids) ?? small;
  return cells.map((c) => {
    if ('value' in c) return { ...c, value: clean[c.column] ?? null };
    if (!register.hasText(c.large)) return c;
    const text = register.text(c.large);
    const kept = detailWithoutProjects(table, c.column, text, ids);
    return kept === text ? c : { ...c, large: register.keepText(kept) };
  });
}
