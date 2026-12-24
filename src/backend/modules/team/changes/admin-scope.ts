/**
 * Demandes, programmes, essais de choix et arbitrages du portefeuille (D-543). Ils voyagent dans leur propre portée, `admins`, fermée avec une clé que
 * seuls les administrateurs de l'équipe reçoivent. Un projet effacé pour de bon y est dit par une ligne à part, `projects`, sans aucun contenu : un
 * administrateur qui n'a pas ce projet retire ainsi, lui aussi, ce que les arbitrages en gardaient.
 */
import type { TeamCell, TeamRow } from '../../../../core/contracts/team';
import { detailWithoutProjects, rowWithoutProjects } from '../../../../core/portfolio/shared-rows';
import type { Db } from '../../../db/sqlite';
import { isMadeBy, type Register } from './register';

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

/** Membres qui ont un jour partagé ce projet, ou dont un ordinateur l'a créé. */
function sharersOf(db: Db): (projectId: string) => Set<string> {
  const acts = db.all<{ kind: string; device: string; member: string | null; project: string | null }>(
    `SELECT a.value ->> '$.kind' AS kind, coalesce(a.value ->> '$.project.by', a.value ->> '$.device.id') AS device, a.value ->> '$.device.memberId' AS member, a.value ->> '$.project.id' AS project
     FROM team_ops o, json_each(o.acts) a WHERE o.scope = 'team' AND o.state <> 'waiting' AND a.value ->> '$.kind' IN ('open', 'device-add', 'project-share')`,
  );
  const memberOf = new Map(acts.filter((a) => a.member !== null).map((a) => [a.device, a.member!]));
  return (id) =>
    new Set([
      ...acts.filter((a) => a.kind === 'project-share' && a.project === id).map((a) => memberOf.get(a.device) ?? a.device),
      ...[...memberOf].filter(([deviceId]) => isMadeBy(id, deviceId)).map(([, memberId]) => memberId),
    ]);
}

/**
 * Une copie qui s'efface n'est pas le projet qui s'efface : chez une autre personne, il vit peut-être encore. Effacé ici, c'est bien le projet s'il n'a
 * jamais été à personne d'autre que `me`, le membre de cet ordinateur ; appris par la portée du projet, s'il n'a jamais été qu'à une personne.
 */
const isWhole = (sharers: ReadonlySet<string>, me: string | null, here: boolean): boolean =>
  sharers.size === 0 ? here : sharers.size === 1 && (!here || (me !== null && sharers.has(me)));
export const isWholeHere = (db: Db, projectId: string, me: string | null): boolean => isWhole(sharersOf(db)(projectId), me, true);

/** Projets dont cet ordinateur sait l'effacement, par leur propre portée ou par `noteErasure`. */
export function erasedProjects(db: Db, me: string | null): string[] {
  const known = db.all<{ id: string; here: number }>("SELECT id, max(device_id = '') AS here FROM team_purged WHERE scope LIKE 'project.' || id || '.%' OR (scope = 'team' AND device_id = '') GROUP BY id");
  if (known.length === 0) return [];
  const sharers = sharersOf(db);
  return known.filter((r) => isWhole(sharers(r.id), me, r.here === 1)).map((r) => r.id);
}

/** Garde de quoi dire cet effacement le jour où cette personne administrera de nouveau l'équipe : aucun lot ne le porte (ordinateur vide, numéro 0). */
export const noteErasure = (db: Db, projectId: string): void =>
  void db.run("INSERT OR IGNORE INTO team_purged (id, scope, device_id, seq, purge_id, stamp, target) VALUES (?1, 'team', '', 0, ?1, '', 1)", projectId);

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
