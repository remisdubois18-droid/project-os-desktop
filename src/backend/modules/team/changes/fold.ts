/**
 * Une ligne, réunie depuis toutes les écritures acceptées (D-532). Fonction pure : le résultat ne dépend que de l'ensemble des écritures, jamais de
 * leur ordre d'arrivée. Les règles d'une case et de la présence d'une ligne sont celles du socle (`core/team/merge.ts`).
 */
import type { TeamCell, TeamRow, TeamSeen } from '../../../../core/contracts/team';
import { jsonEqual } from '../../../../core/domain/canonical';
import { joinVersions } from '../../../../core/domain/shared-text';
import { sealedRank } from '../../../../core/team/sealed';
import { presenceFrom, knewOp, viewPresence, writeCell, type Cell, type CellWrite, type OpRef, type Presence } from '../../../../core/team/merge';
import type { ExchangedTable, Row, Value } from './catalog';

export interface Write extends OpRef {
  stamp: string;
  seen: TeamSeen;
  kind: TeamRow['kind'];
  cells: readonly TeamCell[];
  /** Nettoyage fait par une suppression définitive : il ne dit pas qu'on tient à la ligne. */
  cleaning: boolean;
}

/** `cell` : « colonne », « colonne/clé », ou « » pour une ligne retirée d'un côté et modifiée de l'autre. */
export interface Conflict {
  cell: string;
  shown: OpRef;
  others: OpRef[];
}

export interface RowView {
  /** `unborn` : aucune création acceptée. */
  presence: 'present' | 'gone' | 'purged' | 'unborn';
  /** Colonnes échangées connues ; vide si la ligne n'est pas présente. */
  values: Row;
  conflicts: Conflict[];
  /** Date de la première création, et de la saisie montrée de chaque colonne. */
  born: string;
  since: ReadonlyMap<string, string>;
}

const ref = ({ deviceId, seq }: OpRef): OpRef => ({ deviceId, seq });
export const cellId = (c: { column: string; key?: string | undefined }): string => (c.key === undefined ? c.column : `${c.column}/${c.key}`);
const NONE: ReadonlyMap<string, string> = new Map();

/** `textOf` : contenu d'un texte long, par son empreinte. */
export function foldRow(table: ExchangedTable, writes: readonly Write[], textOf: (sha256: string) => string): RowView {
  const absent = (presence: 'gone' | 'purged' | 'unborn'): RowView => ({ presence, values: {}, conflicts: [], born: '', since: NONE });
  const presence = viewPresence(presenceFrom(writes.flatMap((w) => presenceOf(table, w))));
  if (presence?.presence === 'purged') return absent('purged');
  const births = writes.filter((w) => w.kind === 'insert').map((w) => w.stamp);
  if (births.length === 0) return absent('unborn');
  if (presence?.presence !== 'present') return absent('gone');

  /** Une ligne au nom choisi (méthode et version) peut être retirée puis refaite ; un identifiant tiré au hasard désigne toujours la même. */
  const isRedone = (w: Write): boolean => table.key[0] !== 'id' && writes.some((d) => d.kind === 'delete' && knewOp(d, w));
  const cells = new Map<string, { column: string; key: string | undefined; cell: Cell<Value> }>();
  for (const w of writes) {
    for (const c of w.cells) {
      const id = cellId(c);
      const at = cells.get(id) ?? { column: c.column, key: c.key, cell: [] };
      const write: CellWrite<Value> = { ...ref(w), stamp: w.stamp, seen: w.seen, value: 'large' in c ? textOf(c.large) : c.value };
      // Une colonne figée garde toutes ses écritures : la réécrire en connaissance de cause ne la change pas non plus.
      if (!table.frozen.has(c.column)) at.cell = writeCell(at.cell, write);
      else if (!isRedone(w)) at.cell = [...at.cell, write];
      cells.set(id, at);
    }
  }

  const conflicts: Conflict[] = [];
  if (presence.removalSetAside) conflicts.push({ cell: '', shown: ref(writes.reduce((a, b) => (a.stamp > b.stamp ? a : b))), others: [ref(presence.removalSetAside)] });
  const values: Row = {};
  const since = new Map<string, string>();
  /** Une valeur fermée vaut depuis sa saisie (D-544) ; les autres, depuis leur lot. */
  const rank = (w: CellWrite<Value>): string => (table.silent ? sealedRank(w.value, w.stamp) : w.stamp);
  const pick = (column: string, cell: Cell<Value>): CellWrite<Value> => {
    if (table.frozen.has(column)) return cell.reduce((a, b) => (a.stamp <= b.stamp ? a : b));
    // La plus récente d'abord : à égalité, elle reste.
    return table.silent ? cell.reduce((a, b) => (rank(b) > rank(a) ? b : a)) : cell[0]!;
  };
  const show = (id: string, column: string, cell: Cell<Value>): CellWrite<Value> => {
    const shown = pick(column, cell);
    const same = (a: Value, b: Value): boolean => a === b || (id !== column && typeof a === 'string' && typeof b === 'string' && jsonEqual(JSON.parse(a), JSON.parse(b)));
    const others = (table.quiet.has(column) && !table.frozen.has(column)) || column === table.trash ? [] : cell.filter((w) => w !== shown && !same(w.value, shown.value));
    if (others.length > 0) conflicts.push({ cell: id, shown: ref(shown), others: others.map(ref) });
    if (!((since.get(column) ?? '') > rank(shown))) since.set(column, rank(shown));
    return shown;
  };
  const whole = new Map<string, CellWrite<Value>>();
  for (const [id, { column, key, cell }] of cells) {
    if (key !== undefined || cell.length === 0) continue;
    const joined = joinedText(table, column, cell, writes, textOf);
    if (joined !== null) {
      since.set(column, cell[0]!.stamp);
      whole.set(column, cell[0]!);
      values[column] = joined === '' && !table.notNull.has(column) ? null : joined;
      continue;
    }
    const shown = show(id, column, cell);
    whole.set(column, shown);
    values[column] = shown.value;
  }
  for (const column of table.split) {
    const base = whole.get(column);
    // Une colonne remise à vide d'un coup retire les clés que son auteur avait vues.
    const keys = [...cells].filter(([, c]) => c.column === column && c.key !== undefined && !(base && c.cell.every((w) => knewOp(base, w))));
    if (keys.length === 0) continue;
    const entries: [string, string][] = [];
    for (const [id, { key, cell }] of keys) {
      const { value } = show(id, column, cell);
      if (value !== null) entries.push([key!, String(value)]);
    }
    entries.sort(([a], [b]) => (a < b ? -1 : 1));
    // Écrit à la main : une clé « __proto__ » reste une clé comme une autre.
    values[column] = `{${entries.map(([k, v]) => `${JSON.stringify(k)}:${v}`).join(',')}}`;
  }

  if (table.trash !== null && values[table.trash] !== null && values[table.trash] !== undefined) {
    const kept = viewPresence(trashPresence(table, table.trash, writes));
    if (kept?.presence === 'present') {
      for (const c of table.together.get(table.trash) ?? [table.trash]) values[c] = null;
      if (kept.removalSetAside) conflicts.push({ cell: '', shown: ref(writes.reduce((a, b) => (a.stamp > b.stamp ? a : b))), others: [ref(kept.removalSetAside)] });
    }
  }
  return { presence: 'present', values, conflicts: table.silent ? [] : conflicts, born: births.reduce((a, b) => (a < b ? a : b)), since };
}

/** Texte écrit par plusieurs personnes à la fois (D-1205) ; `null` : une seule version compte, ou la colonne ne se réunit pas. */
function joinedText(table: ExchangedTable, column: string, cell: Cell<Value>, writes: readonly Write[], textOf: (sha256: string) => string): string | null {
  const max = table.shared[column];
  if (max === undefined || cell.length < 2) return null;
  const versions = writes
    .flatMap((w) => w.cells.filter((c) => c.column === column).map((c) => ({ w, text: String(('large' in c ? textOf(c.large) : c.value) ?? '') })))
    .sort((a, b) => (a.w.stamp < b.w.stamp ? -1 : 1));
  if (versions.some((v) => v.text.length > max)) return null;
  return joinVersions(versions.map(({ w, text }) => ({ text, knows: (i) => knewOp(w, versions[i]!.w) })), max);
}

const isLoud = (table: ExchangedTable, w: Write): boolean => !w.cleaning && w.cells.some((c) => c.column !== table.trash && !table.quiet.has(c.column));

/** Une saisie qui ne change que des dates ou un rang ne retient pas une ligne retirée en même temps. */
function presenceOf(table: ExchangedTable, w: Write): CellWrite<Presence>[] {
  const at = (value: Presence): CellWrite<Presence>[] => [{ ...ref(w), stamp: w.stamp, seen: w.seen, value }];
  if (w.kind === 'purge') return at('purged');
  if (w.kind === 'delete') return at('gone');
  return w.kind === 'insert' || isLoud(table, w) ? at('present') : [];
}

/**
 * Même règle pour la corbeille : une fiche modifiée pendant qu'un autre la supprimait reste. Modifiée par qui la voyait en corbeille, elle y reste : il
 * faut la restaurer.
 */
function trashPresence(table: ExchangedTable, trash: string, writes: readonly Write[]): Cell<Presence> {
  const told: CellWrite<Presence>[] = [];
  // Du plus ancien au plus récent : ce qu'un auteur avait vu est toujours daté d'avant.
  for (const w of [...writes].sort((a, b) => (a.stamp < b.stamp ? -1 : 1))) {
    const cell = w.cells.find((c) => c.column === trash);
    if (!cell && !isLoud(table, w)) continue;
    let value: Presence = 'present';
    if (cell) value = 'value' in cell && cell.value === null ? 'present' : 'gone';
    else if (viewPresence(presenceFrom(told.filter((x) => knewOp(w, x))))?.presence === 'gone') continue;
    told.push({ ...ref(w), stamp: w.stamp, seen: w.seen, value });
  }
  return presenceFrom(told);
}
