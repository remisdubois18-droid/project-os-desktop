/** Ce qu'un lot reçu a le droit de contenir (D-532), jugé sur lui seul : deux ordinateurs rendent le même verdict. */
import type { TeamCell, TeamRow, TeamScope } from '../../../../core/contracts/team';
import type { Catalog, ExchangedTable } from './catalog';

/** `later` : écrit par une version plus récente ; le lot attend la mise à jour de ce poste. `wrong` : à refuser. */
export type RowsProblem = 'later' | 'wrong';

/** `sameVersion` : l'auteur a exactement les mêmes tables qu'ici ; un nom inconnu ne vient alors pas d'une version plus récente. */
export function rowsProblem(catalog: Catalog, scope: TeamScope, rows: readonly TeamRow[], sameVersion: boolean): RowsProblem | null {
  const unknown: RowsProblem = sameVersion ? 'wrong' : 'later';
  let later = false;
  for (const row of rows) {
    const table = catalog.byName.get(row.table);
    const problem = table ? rowProblem(table, scope, row, unknown) : unknown;
    if (problem === 'wrong') return 'wrong';
    later ||= problem === 'later';
  }
  return later ? 'later' : null;
}

function rowProblem(table: ExchangedTable, scope: TeamScope, row: TeamRow, unknown: RowsProblem): RowsProblem | null {
  if (!(scope.kind === 'team' ? table.scope === 'team' : scope.kind === 'project' && table.scope === 'project')) return unknown;
  if (row.key.length !== table.key.length) return 'wrong';
  if (table.name === 'projects' && scope.kind === 'project' && row.key[0] !== scope.id) return 'wrong';
  const direct = table.paths[0] && !table.paths[0].via && table.name !== 'projects' ? table.paths[0].column : null;
  // La clé porte parfois le projet : une ligne d'un autre projet n'a rien à faire ici.
  if (direct !== null && scope.kind === 'project' && table.key.includes(direct) && row.key[table.key.indexOf(direct)] !== scope.id) return 'wrong';
  const whole = new Map<string, TeamCell>();
  for (const cell of row.cells) {
    if (!table.columns.includes(cell.column)) return unknown;
    if (row.kind === 'update' && (table.key.includes(cell.column) || cell.column === direct || table.frozen.has(cell.column))) return 'wrong';
    if (!isFit(table, cell)) return 'wrong';
    if (cell.key === undefined) whole.set(cell.column, cell);
  }
  if (row.kind !== 'insert') return null;
  const value = (c: string): unknown => {
    const cell = whole.get(c);
    return cell && 'value' in cell ? cell.value : undefined;
  };
  if (table.key.some((c, i) => value(c) !== row.key[i])) return 'wrong';
  return direct !== null && scope.kind === 'project' && value(direct) !== scope.id ? 'wrong' : null;
}

function isFit(table: ExchangedTable, cell: TeamCell): boolean {
  if (cell.key !== undefined) return table.split.has(cell.column) && (!('value' in cell) || cell.value === null || (typeof cell.value === 'string' && isJson(cell.value)));
  if (!('value' in cell)) return !table.numeric.has(cell.column);
  if (cell.value === null) return !table.notNull.has(cell.column);
  // Un numéro d'événement voyage sous l'identifiant de l'événement.
  if (cell.column === table.eventNumber) return typeof cell.value === 'string';
  return typeof cell.value === (table.numeric.has(cell.column) ? 'number' : 'string');
}

function isJson(text: string): boolean {
  try {
    JSON.parse(text);
    return true;
  } catch {
    return false;
  }
}
