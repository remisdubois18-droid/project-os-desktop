/**
 * Demandes, programmes, essais de choix, arbitrages (D-543), objectifs, gains et périodes interdites (D-1170) du portefeuille. Ils voyagent dans leur propre portée, `admins`, fermée avec une clé que
 * seuls les administrateurs de l'équipe reçoivent. Un projet effacé pour de bon y est dit par une ligne à part, `projects`, sans aucun contenu : un
 * administrateur qui n'a pas ce projet retire ainsi, lui aussi, ce que les arbitrages en gardaient.
 */
import type { TeamCell, TeamRow } from '../../../../core/contracts/team';
import { detailWithoutProjects, isProjectPart, rowWithoutProjects } from '../../../../core/portfolio/shared-rows';
import type { TeamActOp, TeamState } from '../../../../core/team/acts';
import { memberNameKey } from '../../../../core/team/names';
import type { Db } from '../../../db/sqlite';
import { isMadeBy, type ProjectOwners, type Register } from './register';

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
  'portfolio_goals',
  'portfolio_goal_projects',
  'portfolio_goal_measures',
  'portfolio_goal_gains',
  'portfolio_freezes',
  'portfolio_freeze_projects',
  'portfolio_release_types',
] as const;
const NAMES: ReadonlySet<string> = new Set(ADMIN_TABLES);
export const isAdminTable = (table: string): boolean => NAMES.has(table);

/** Colonnes par lesquelles une ligne tient à une autre, et part avec elle. */
export const PARENT_COLUMNS: ReadonlySet<string> = new Set(['request_id', 'arbitration_id', 'goal_id', 'freeze_id']);

export const erasedProjectRow = (projectId: string): TeamRow => ({ table: 'projects', key: [projectId], kind: 'purge', cells: [] });

/** Ordinateurs dont une ligne des administrateurs cite ce projet ; `removals` : aussi ceux qui n'ont fait que l'en retirer. Un texte long est à part : la ligne ne dit pas ce qu'il cite. */
const citingDevices = (db: Db, projectId: string, { removals }: { removals: boolean }): string[] =>
  db
    .all<{ d: string }>(
      `SELECT DISTINCT r.device_id AS d FROM team_rows r WHERE r.scope = 'admins' AND r.tbl <> 'projects' ${removals ? '' : "AND r.kind <> 'delete' "}AND (instr(r.key, ?1) > 0 OR instr(r.cells, ?1) > 0
       OR EXISTS (SELECT 1 FROM json_each(r.cells) c JOIN team_texts t ON t.sha256 = json_extract(c.value, '$.large') WHERE instr(t.text, ?1) > 0))`,
      projectId,
    )
    .map((r) => r.d);

/** Vrai : l'effacement de ce projet reste à dire aux autres administrateurs. */
export const isErasureToTell = (db: Db, projectId: string): boolean =>
  db.get("SELECT 1 AS x FROM team_purged WHERE tbl = 'projects' AND scope = 'admins' AND id = ?", projectId) === undefined && citingDevices(db, projectId, { removals: true }).length > 0;

/** Une personne admise de nouveau est la même sous ses deux identités. */
export function projectOwners(ops: readonly TeamActOp[], state: TeamState | null): ProjectOwners {
  const acts = ops.flatMap((op) => op.acts.filter((_, i) => !state?.refusedActs.get(`${op.deviceId} ${op.seq}`)?.includes(i)));
  const memberOf = new Map(acts.flatMap((a) => (a.kind === 'open' || a.kind === 'device-add' ? [[a.device.id, a.device.memberId] as const] : [])));
  const members = state?.listMembers() ?? [];
  const present = new Map(members.filter((m) => !m.removed).map((m) => [memberNameKey(m.name), m.id]));
  const now = new Map(members.map((m) => [m.id, m.removed ? (present.get(memberNameKey(m.name)) ?? m.id) : m.id]));
  const ofDevice = (deviceId: string): string => {
    const memberId = memberOf.get(deviceId) ?? deviceId;
    return now.get(memberId) ?? memberId;
  };
  return {
    ofDevice,
    ofProject: (id) => new Set([...acts.flatMap((a) => (a.kind === 'project-share' && a.project.id === id ? [a.project.by] : [])), ...[...memberOf.keys()].filter((deviceId) => isMadeBy(id, deviceId))].map(ofDevice)),
  };
}

/**
 * Une copie qui s'efface n'est pas le projet qui s'efface : chez une autre personne, il vit peut-être encore. Effacé ici, c'est bien le projet s'il n'est
 * à personne d'autre que `me`, le membre de cet ordinateur. Un projet d'avant l'équipe, jamais partagé, ne dit pas à qui il est : il est à `me` si lui
 * seul l'a cité.
 */
export function isWholeHere(db: Db, owners: ProjectOwners, projectId: string, me: string | null): boolean {
  const known = owners.ofProject(projectId);
  const all = known.size > 0 ? [...known] : citingDevices(db, projectId, { removals: false }).map((d) => owners.ofDevice(d));
  return me !== null && all.every((m) => m === me);
}

/** Projets dont cet ordinateur sait l'effacement : par leur propre portée, s'ils n'ont jamais été qu'à une personne, ou par `noteErasure`. */
export function erasedProjects(db: Db, owners: () => ProjectOwners): string[] {
  const known = db.all<{ id: string; noted: number }>("SELECT id, max(device_id = '') AS noted FROM team_purged WHERE tbl = 'projects' AND (scope LIKE 'project.' || id || '.%' OR (scope = 'team' AND device_id = '')) GROUP BY id");
  if (known.length === 0) return [];
  const { ofProject } = owners();
  return known.filter((r) => r.noted === 1 || ofProject(r.id).size === 1).map((r) => r.id);
}

/** Garde de quoi dire cet effacement le jour où cette personne administrera de nouveau l'équipe : aucun lot ne le porte (ordinateur vide, numéro 0). */
export const noteErasure = (db: Db, projectId: string): void =>
  void db.run("INSERT OR IGNORE INTO team_purged (tbl, id, scope, device_id, seq, purge_id, stamp, target) VALUES ('projects', ?1, 'team', '', 0, ?1, '', 1)", projectId);

/** Ce qu'une écriture garde d'une ligne, sans ces projets : le ménage du registre dit alors la même chose que les tables. */
export function cellsWithoutProjects(register: Register, table: string, key: readonly (string | number)[], cells: readonly TeamCell[], ids: ReadonlySet<string>): TeamCell[] {
  if (isProjectPart(table)) return ids.has(String(key[1])) ? cells.map((c) => ({ column: c.column, value: null })) : [...cells];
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
