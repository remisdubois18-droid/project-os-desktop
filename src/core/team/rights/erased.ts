/**
 * Ce qu'une ligne effacée pour de bon garde au registre, pour que ses lots se jugent toujours de même (D-532, D-535) : ce que `judge.ts` lit sans
 * que ce soit un texte saisi. Le nom d'un membre est déjà dans la liste de l'équipe ; de tout autre texte lu, il ne reste qu'une marque.
 */
import { KEY_PATTERN, METHOD_KEY_PATTERN } from '../../contracts/method';
import type { TeamCell, TeamRow, TeamValue } from '../../contracts/team';
import { memberNameKey } from '../names';
import { LABELS, withoutPeople, workOf } from './judge';
import { isRuledAction } from './journal-lines';
import { ERASED, isErased, markNumber } from './marks';
import { ACTING_TABLES, authoredColumns, PLAIN_COLUMNS, PROJECT_TABLE_RULES } from './tables';
import { isSoundCell } from './values';

const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;
const VERSION = /^\d{1,6}(\.\d{1,6}){0,3}$/;
const STATES: ReadonlySet<TeamValue> = new Set(['open', 'closed', 'withdrawn', 'approved', 'refused']);

type Kept = (value: TeamValue) => TeamValue;
const keptIf =
  (ok: (text: string) => boolean): Kept =>
  (value) =>
    typeof value !== 'string' || ok(value) ? value : ERASED;
const typeKeys: Kept = (value) => {
  try {
    const list: unknown = JSON.parse(String(value));
    return Array.isArray(list) && list.every((t) => typeof t === 'string') ? JSON.stringify(list.map((t: string) => (KEY_PATTERN.test(t) ? t : ERASED))) : ERASED;
  } catch {
    return ERASED;
  }
};
/** Colonnes qui ne portent qu'un état, un nombre ou le nom d'une chose de la méthode. */
const CODES: Readonly<Record<string, Kept>> = {
  state: keptIf((x) => STATES.has(x)),
  status: keptIf((x) => x === 'skipped'),
  inscribed: keptIf(() => false),
  undone: keptIf(() => false),
  enabled: keptIf(() => false),
  paused: keptIf(() => false),
  view_key: keptIf((x) => KEY_PATTERN.test(x)),
  method_key: keptIf((x) => METHOD_KEY_PATTERN.test(x)),
  method_version: keptIf((x) => VERSION.test(x)),
  type_keys: typeKeys,
  action: keptIf(isRuledAction),
};

export interface ErasedLine {
  key: TeamRow['key'];
  cells: readonly TeamCell[];
}

/**
 * Toutes les lignes d'un même objet, ensemble. `keyColumns` : les colonnes de la clé. `isFact` : la case ne porte qu'un identifiant ou une sorte, le
 * relevé la garde. `members` : tous ceux qui sont ou ont été dans l'équipe, par `memberNameKey`. Refait sur son propre résultat, ne change rien.
 */
export function eraseLines(table: string, keyColumns: readonly string[], lines: readonly ErasedLine[], isFact: (cell: TeamCell) => boolean, members: ReadonlySet<string>): TeamCell[][] {
  const acting = ACTING_TABLES[table];
  const marks = acting && new Marks(lines);
  return lines.map(({ key, cells }) => {
    const unproven = unprovenColumn(table, key, cells);
    return cells.map((c): TeamCell => {
      if (isFact(c)) return c;
      if (acting && marks && !(Object.hasOwn(CODES, c.column) && PLAIN_COLUMNS[table]!.has(c.column)) && !LABELS.has(c.column)) return marks.acting(table, c, acting.does);
      return erasedCell(table, c, key[keyColumns.indexOf(c.column)], members, unproven);
    });
  });
}

/** Un identifiant calculé se retrouve encore après, ou reste introuvable : la colonne à marquer pour cela, « » s'il se retrouve, `null` si la ligne ne le dit pas. */
function unprovenColumn(table: string, key: TeamRow['key'], cells: readonly TeamCell[]): string | null {
  const derived = PROJECT_TABLE_RULES[table]?.derived;
  if (typeof derived !== 'object') return null;
  const from = derived.from.map((column) => cells.find((c) => c.column === column && c.key === undefined)).map((c) => c && ('value' in c ? c.value : ERASED));
  if (from.includes(null)) return null;
  return from.every((v) => typeof v === 'string') && derived.id(...(from as string[])) === key[0] ? '' : derived.from.at(-1)!;
}

function erasedCell(table: string, cell: TeamCell, keyPart: string | number | undefined, members: ReadonlySet<string>, unproven: string | null): TeamCell {
  const { column } = cell;
  const blank = (value: TeamValue): TeamCell => ({ column, ...(cell.key === undefined ? {} : { key: cell.key }), value });
  const empty = 'value' in cell && cell.value === null;
  // Une valeur qui a fait refuser le lot : la marque le refuse encore.
  if (!isSoundCell(table, cell)) return { column, value: ERASED };
  // Un avis donné se juge à sa seule présence.
  if (table === 'doc_review_reviewers' && column === 'verdict') return empty ? cell : { column, value: ERASED };
  const derived = PROJECT_TABLE_RULES[table]?.derived;
  if (cell.key === undefined && unproven !== null && typeof derived === 'object' && derived.from.includes(column)) return unproven === '' ? cell : blank(ERASED);
  // Un interrupteur se contrôle dans toutes les tables.
  if ((column === 'enabled' || column === 'paused') && !PLAIN_COLUMNS[table]?.has(column)) return blank('value' in cell ? CODES[column]!(cell.value) : ERASED);
  if (!PLAIN_COLUMNS[table]?.has(column)) return blank(null);
  // Un texte à part, ou un morceau, dans une colonne qui n'en admet pas : la case garde de quoi être refusée.
  if (!('value' in cell) || cell.key !== undefined) return { column, key: '', value: null };
  const { value } = cell;
  if (value === null || isErased(value)) return cell;
  if (keyPart !== undefined) return blank(value === keyPart ? null : ERASED);
  if (Object.hasOwn(CODES, column)) return blank(CODES[column]!(value));
  const isName = PROJECT_TABLE_RULES[table]?.signer === column || PROJECT_TABLE_RULES[table]?.signs === column || authoredColumns(table, 4).includes(column) || (table === 'doc_review_reviewers' && column === 'reviewer_name');
  return blank(isName && typeof value === 'string' && members.has(memberNameKey(value)) ? value : ERASED);
}

/**
 * Un automatisme se juge en comparant ce qu'il devient à ce qu'il était : deux valeurs différentes gardent deux marques différentes, et ses gestes ce
 * qu'ils demandent comme droits.
 */
class Marks {
  private readonly numbers = new Map<string, number>();
  private last = 0;

  constructor(lines: readonly ErasedLine[]) {
    for (const { cells } of lines) for (const c of cells) if ('value' in c) this.last = Math.max(this.last, markNumber(c.value) ?? 0);
  }

  acting(table: string, cell: TeamCell, does: string): TeamCell {
    const { column } = cell;
    if (!('value' in cell) || cell.key !== undefined) return PLAIN_COLUMNS[table]!.has(column) ? { column, key: '', value: null } : { column, value: this.mark(null) };
    const { value } = cell;
    if (value === null || (typeof value === 'string' && UUID.test(value))) return cell;
    if (column !== does || (does !== 'spec' && does !== 'steps')) return markNumber(value) !== null ? cell : { column, value: this.mark(`${column} ${typeof value} ${value}`) };
    const text = String(value);
    const work = workOf(text, does);
    // Le nom d'une personne citée ne compte pas : deux gestes qui ne diffèrent que par lui sont les mêmes.
    if (markNumber(text) !== null) return cell;
    const mark = this.mark(`${column} ${withoutPeople(text) ?? `? ${text}`}`);
    if (!work) return { column, value: mark };
    const steps = work.types.map((t, i) => ({ kind: i === 0 && work.archives ? 'archive' : 'other', typeKey: t === '' || KEY_PATTERN.test(t) ? t : ERASED }));
    const template = work.template === null ? {} : { target: { template: UUID.test(work.template) ? work.template : ERASED } };
    return { column, value: JSON.stringify({ erased: mark, [does === 'steps' ? 'steps' : 'then']: steps, ...template }) };
  }

  /** `null` : une valeur qui n'est jamais égale à une autre. */
  private mark(of: string | null): string {
    const known = of === null ? undefined : this.numbers.get(of);
    const n = known ?? (this.last += 1);
    if (of !== null) this.numbers.set(of, n);
    return `${ERASED} ${n}`;
  }
}
