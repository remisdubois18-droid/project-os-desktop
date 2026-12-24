/**
 * Ce qu'une case d'une ligne effacée pour de bon garde au registre, pour que ses lots se jugent toujours de même (D-532, D-535) : ce que `judge.ts` lit
 * sans que ce soit un texte saisi. Le nom d'un membre est déjà dans la liste de l'équipe ; de tout autre texte lu, il ne reste qu'une marque.
 */
import type { TeamCell, TeamValue } from '../../contracts/team';
import { memberNameKey } from './judge';
import { PLAIN_COLUMNS, PROJECT_TABLE_RULES } from './tables';

const MARK = '·';
/** Colonnes qui ne portent qu'un état ou un nombre. */
const CODES: ReadonlySet<string> = new Set(['doc_review_circuits state', 'doc_review_reviewers inscribed']);
const SWITCHES: ReadonlySet<string> = new Set(['enabled', 'paused']);

/** `keyPart` : pour une colonne de la clé, ce que la clé en dit. `members` : tous ceux qui sont ou ont été dans l'équipe, par `memberNameKey`. */
export function erasedCell(table: string, cell: TeamCell, keyPart: string | number | undefined, members: ReadonlySet<string>): TeamCell {
  const { column } = cell;
  const blank = (value: TeamValue): TeamCell => ({ column, ...(cell.key === undefined ? {} : { key: cell.key }), value });
  // Un avis donné se juge à sa seule présence.
  if (table === 'doc_review_reviewers' && column === 'verdict' && 'value' in cell && cell.value !== null) return blank(MARK);
  if (cell.key !== undefined || !PLAIN_COLUMNS[table]?.has(column)) return blank(null);
  // Un texte à part dans une colonne qui n'en admet pas : la case garde de quoi être refusée.
  if ('large' in cell) return { column, key: '', value: null };
  const { value } = cell;
  if (value === null || CODES.has(`${table} ${column}`) || (SWITCHES.has(column) && typeof value === 'number')) return blank(value);
  if (keyPart !== undefined) return blank(value === keyPart ? null : MARK);
  if (SWITCHES.has(column) || column.endsWith('_id')) return blank(MARK);
  if (PROJECT_TABLE_RULES[table]?.signer !== column && !(table === 'doc_review_reviewers' && column === 'reviewer_name')) return blank(null);
  return blank(typeof value === 'string' && members.has(memberNameKey(value)) ? value : MARK);
}
