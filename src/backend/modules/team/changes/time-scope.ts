/**
 * Temps et affectations d'un projet partagé (D-539). Ils voyagent dans leur propre portée, `time`, fermée avec sa propre clé : elle s'ouvre, se suit et
 * s'arrête avec celle du projet, sans jamais s'y mêler. Une ligne de temps ne se rattache à sa fiche que par son identifiant : les heures d'une fiche pas
 * encore reçue, ou d'une personne retirée de la liste, restent.
 */
import type { TeamCell, TeamProjectScope, TeamScope } from '../../../../core/contracts/team';
import type { Db } from '../../../db/sqlite';
import type { ProjectPath } from '../../types';
import { blankCells, keyValues } from './register';

const OF_PROJECT: readonly ProjectPath[] = [{ column: 'project_id' }];
/** Tables de cette portée. Un module les déclare propres au poste : elles n'entrent jamais dans un fichier de projet. */
export const TIME_TABLES: Readonly<Record<string, readonly ProjectPath[]>> = {
  resources_assignments: OF_PROJECT,
  timesheets_entries: OF_PROJECT,
  timesheets_remaining: OF_PROJECT,
  timesheets_review_settings: OF_PROJECT,
  timesheets_visas: OF_PROJECT,
};

export const timeScopeOf = ({ id, by }: TeamProjectScope): TeamScope => ({ kind: 'time', id, by });
/** Projet d'une portée, qu'elle porte son contenu ou ses temps ; `null` : la portée de l'équipe. */
export const projectOf = (scope: TeamScope): string | null => ('id' in scope ? scope.id : null);
/** Clé de la portée qui dit ce qui est effacé : celle du projet, pour ses temps aussi. */
export const erasuresOf = (scope: string): string => scope.replace(/^time\./, 'project.');
const timeKeyOf = (scope: string): string => scope.replace(/^project\./, 'time.');

/** Lignes de temps de ces fiches, à revoir : effacées pour de bon, elles ne se montrent plus ; revenues, si. */
export function timesOf(db: Db, scope: string, items: ReadonlySet<string>): { scope: string; table: string; key: string }[] {
  const time = timeKeyOf(scope);
  if (time === scope || items.size === 0) return [];
  return db
    .all<{ tbl: string; key: string }>('SELECT DISTINCT tbl, key FROM team_rows WHERE scope = ?', time)
    .flatMap((r) => (items.has(String(keyValues(r.key)[0])) ? [{ scope: time, table: r.tbl, key: r.key }] : []));
}

/** Ménage : les temps d'une fiche ou d'un projet effacés pour de bon, et que le ménage du projet a déjà retirés, quittent aussi le registre. */
export function tidyTimes(db: Db, scope: string, project: string): boolean {
  const gone = new Set(db.all<{ id: string }>('SELECT DISTINCT id FROM team_purged WHERE scope = ? AND tidied = 1', erasuresOf(scope)).map((r) => r.id));
  if (gone.size === 0) return false;
  let changed = false;
  for (const r of db.all<{ device_id: string; seq: number; n: number; key: string; cells: string }>('SELECT device_id, seq, n, key, cells FROM team_rows WHERE scope = ?', scope)) {
    if (!gone.has(project) && !gone.has(String(keyValues(r.key)[0]))) continue;
    const cells = JSON.stringify(blankCells(JSON.parse(r.cells) as TeamCell[]));
    if (cells === r.cells) continue;
    db.run('UPDATE team_rows SET cells = ? WHERE scope = ? AND device_id = ? AND seq = ? AND n = ?', cells, scope, r.device_id, r.seq, r.n);
    changed = true;
  }
  return changed;
}
