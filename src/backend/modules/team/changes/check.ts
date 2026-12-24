/** Ce qu'un lot reçu a le droit de contenir (D-532), jugé sur lui seul : deux ordinateurs rendent le même verdict. */
import { TEAM_LIMITS, type TeamCell, type TeamRow, type TeamScope } from '../../../../core/contracts/team';
import { UUID_PATTERN } from '../../../../core/domain/ids';
import type { Catalog, ExchangedTable } from './catalog';
import { projectOf } from './time-scope';

/** `later` : écrit par une version plus récente ; le lot attend la mise à jour de ce poste. `wrong` : à refuser. */
export type RowsProblem = 'later' | 'wrong';

export interface Author {
  /** Il a exactement les mêmes tables qu'ici : un nom inconnu ne vient alors pas d'une version plus récente. */
  sameVersion: boolean;
  /** Nombre de lots de cette portée qu'il avait reçus ou écrits. */
  known: number;
}

export function rowsProblem(catalog: Catalog, scope: TeamScope, rows: readonly TeamRow[], { sameVersion, known }: Author): RowsProblem | null {
  const unknown: RowsProblem = sameVersion ? 'wrong' : 'later';
  const highest = Math.min(MAX_NUMBER, NUMBERS + known * NUMBERS_PER_LOT);
  let later = false;
  for (const row of rows) {
    const table = catalog.byName.get(row.table);
    const problem = table ? rowProblem(table, scope, row, unknown, highest) : unknown;
    if (problem === 'wrong') return 'wrong';
    later ||= problem === 'later';
  }
  return later ? 'later' : null;
}

/** L'identifiant de ces lignes fait partie du chemin d'un fichier. */
const NAMES_FOLDER = new Set(['items', 'document_versions', 'document_templates', 'document_template_versions', 'card_files', 'meeting_attachments']);

function rowProblem(table: ExchangedTable, scope: TeamScope, row: TeamRow, unknown: RowsProblem, highest: number): RowsProblem | null {
  // Aux administrateurs, un projet effacé se dit sans rien d'autre.
  if (scope.kind === 'admins' && table.name === 'projects') return row.kind === 'purge' && row.cells.length === 0 && row.key.length === 1 && UUID_PATTERN.test(String(row.key[0])) ? null : 'wrong';
  if (table.scope !== scope.kind) return unknown;
  const project = projectOf(scope);
  if (row.key.length !== table.key.length) return 'wrong';
  if (table.name === 'projects' && row.key[0] !== project) return 'wrong';
  const direct = table.paths[0] && !table.paths[0].via && table.name !== 'projects' ? table.paths[0].column : null;
  // Un projet partagé ne quitte l'équipe qu'effacé pour de bon ; le Journal ne perd pas de ligne.
  if (row.kind === 'delete' && (table.name === 'projects' || table.name === 'events')) return 'wrong';
  // La clé porte parfois le projet : une ligne d'un autre projet n'a rien à faire ici.
  if (direct !== null && table.key.includes(direct) && row.key[table.key.indexOf(direct)] !== project) return 'wrong';
  const whole = new Map<string, TeamCell>();
  for (const cell of row.cells) {
    if (!table.columns.includes(cell.column)) return unknown;
    if (row.kind === 'update' && (table.key.includes(cell.column) || cell.column === direct || table.frozen.has(cell.column))) return 'wrong';
    if (!isFit(table, cell, highest)) return 'wrong';
    if (cell.key === undefined) whole.set(cell.column, cell);
  }
  if (row.kind !== 'insert') return null;
  if (NAMES_FOLDER.has(table.name) && !row.key.every((k) => typeof k === 'string' && UUID_PATTERN.test(k))) return 'wrong';
  const value = (c: string): unknown => {
    const cell = whole.get(c);
    return cell && 'value' in cell ? cell.value : undefined;
  };
  if (table.key.some((c, i) => value(c) !== row.key[i])) return 'wrong';
  return direct !== null && value(direct) !== project ? 'wrong' : null;
}

/** Un nombre plus grand n'est pas une saisie : il empêcherait de donner le numéro ou le rang suivant. */
const MAX_NUMBER = 4e15;
/**
 * Le plus grand nombre permis monte avec les lots que l'auteur connaît, de plus que ce qu'un lot peut faire monter ceux d'ici. Le numéro qui suit le
 * plus grand qu'on voit est donc toujours permis, et aucun lot n'amène les autres d'un coup au bout de la numérotation.
 */
const NUMBERS = 1e15;
const NUMBERS_PER_LOT = 2 * TEAM_LIMITS.rows;

/** Un partage neuf repart de la borne la plus basse : un nombre au-delà, reçu dans un partage d'avant, y ferait tout refuser. */
export const hasHugeNumber = (rows: readonly TeamRow[]): boolean => rows.some((r) => r.cells.some((c) => 'value' in c && typeof c.value === 'number' && Math.abs(c.value) > NUMBERS));

function isFit(table: ExchangedTable, cell: TeamCell, highest: number): boolean {
  if ('value' in cell && typeof cell.value === 'string' && isTooDeep(cell.value)) return false;
  if (cell.key !== undefined) return table.split.has(cell.column) && (!('value' in cell) || cell.value === null || (typeof cell.value === 'string' && isJson(cell.value)));
  if (!('value' in cell)) return !table.numeric.has(cell.column);
  if (cell.value === null) return !table.notNull.has(cell.column);
  // Un numéro d'événement voyage sous l'identifiant de l'événement.
  if (cell.column === table.eventNumber) return typeof cell.value === 'string';
  if (!table.numeric.has(cell.column)) return typeof cell.value === 'string';
  // Numéros, rangs, quantités : au-delà, le suivant serait un entier que l'application ne sait pas lire.
  if (typeof cell.value !== 'number' || Math.abs(cell.value) > highest) return false;
  return !table.unique.some((u) => u.kind === 'number' && u.number === cell.column) || (Number.isInteger(cell.value) && cell.value >= 0);
}

/** Texte long arrivé à part : mêmes règles que dans une case. */
export const isLargeFit = (cell: TeamCell, text: string): boolean => !isTooDeep(text) && (cell.key === undefined || isJson(text));

const MAX_DEPTH = 200;
/** JSON imbriqué au point d'épuiser qui le parcourt. Un texte qui n'est pas du JSON ne sera pas parcouru. */
function isTooDeep(text: string): boolean {
  if (!/^\s*[[{]/.test(text)) return false;
  let depth = 0;
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c === '\\') i++;
      else if (c === '"') quoted = false;
    } else if (c === '"') quoted = true;
    else if (c === '[' || c === '{') {
      if (++depth > MAX_DEPTH) return true;
    } else if (c === ']' || c === '}') depth--;
  }
  return false;
}

function isJson(text: string): boolean {
  try {
    JSON.parse(text);
    return true;
  } catch {
    return false;
  }
}
