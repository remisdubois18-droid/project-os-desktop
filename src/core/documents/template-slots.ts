/**
 * Insérer une donnée dans un modèle écrit dans Project OS (D-622) : le nom de l'emplacement et sa liaison se font seuls, la personne ne
 * tape jamais « {{…}} ». Logique pure, commune aux éditeurs Word, Excel et PowerPoint.
 */
import type { Binding, TemplateSlot } from '../contracts/api/documents';
import { keptBindings } from './auto-bindings';
import { PLACEHOLDER_RE, parsePlaceholder } from './wordml-slots';

export interface DataChoice {
  source: string;
  label: string;
}
export interface ListChoice {
  typeKey: string;
  label: string;
  filter: 'all' | 'open' | 'closed';
  columns: readonly DataChoice[];
}

type ListBinding = Extract<Binding, { kind: 'list' }>;

/** Partie parlante d'un libellé : « Projet — Nom » donne « Projet Nom », « Charte — Budget » donne « Budget ». */
const speaking = (label: string): string => {
  const [head, ...rest] = label.split(' — ');
  const last = rest.at(-1);
  return last === undefined ? label : /^(nom|titre|statut|référence|description|code)$/i.test(last) ? `${head} ${last}` : last;
};

/** Nom d'emplacement tiré d'un libellé : lettres, chiffres et « _ », en minuscules, commençant par une lettre. */
export function slotNameFrom(label: string): string {
  const name = speaking(label)
    .normalize('NFC')
    .toLowerCase()
    .replace(/[^\p{L}\p{M}\p{Nd}]+/gu, '_')
    .replace(/^[^\p{L}]+|_+$/gu, '')
    .slice(0, 40)
    .replace(/_+$/, '');
  return name || 'donnee';
}

function free(name: string, used: ReadonlySet<string>): string {
  if (!used.has(name)) return name;
  for (let n = 2; ; n++) if (!used.has(`${name}_${n}`)) return `${name}_${n}`;
}

const placeholder = (slot: string, column?: string) => `{{${slot}${column ? `.${column}` : ''}}}`;

/** Noms d'emplacement écrits dans un texte. */
export function slotsIn(text: string): Set<string> {
  const out = new Set<string>();
  for (const m of text.matchAll(PLACEHOLDER_RE)) {
    const p = parsePlaceholder(m[1]!);
    if (p) out.add(p.slot);
  }
  return out;
}

/** Liaisons des emplacements écrits dans ce texte, sans les colonnes qui n'y sont pas. */
export function bindingsIn(text: string, bindings: readonly Binding[]): Binding[] {
  const names = [...text.matchAll(PLACEHOLDER_RE)].map((m) => parsePlaceholder(m[1]!)).filter((p) => p !== null);
  return bindings
    .filter((b) => names.some((p) => p.slot === b.slot))
    .map((b) => (b.kind === 'list' ? { ...b, columns: b.columns.filter((c) => names.some((p) => p.slot === b.slot && p.column === c.column)) } : b));
}

/** Une donnée simple : le même emplacement sert de nouveau si la donnée est déjà reliée. `used` : noms déjà écrits dans le modèle. */
export function insertScalar(bindings: readonly Binding[], used: ReadonlySet<string>, choice: DataChoice): { text: string; bindings: Binding[] } {
  const known = bindings.find((b) => b.kind === 'scalar' && b.source === choice.source);
  if (known) return { text: placeholder(known.slot), bindings: [...bindings] };
  const slot = free(slotNameFrom(choice.label), new Set([...used, ...bindings.map((b) => b.slot)]));
  return { text: placeholder(slot), bindings: [...bindings, { slot, kind: 'scalar', source: choice.source, label: choice.label }] };
}

/** Une liste : un tableau dont la dernière ligne se répète pour chaque élément. */
export function insertList(bindings: readonly Binding[], used: ReadonlySet<string>, choice: ListChoice): { header: string[]; row: string[]; bindings: Binding[] } {
  const slot = free(slotNameFrom(choice.label), new Set([...used, ...bindings.map((b) => b.slot)]));
  const names = new Set<string>();
  const columns = choice.columns.map((c) => {
    const column = free(slotNameFrom(c.label), names);
    names.add(column);
    return { column, source: c.source, label: c.label };
  });
  const list: ListBinding = { slot, kind: 'list', typeKey: choice.typeKey, label: choice.label, filter: choice.filter, columns };
  return { header: choice.columns.map((c) => c.label), row: columns.map((c) => placeholder(slot, c.column)), bindings: [...bindings, list] };
}

/**
 * Colonnes d'une liste pour un graphique ou une frise (D-694) : la même liste sert de nouveau si elle est déjà reliée avec le même choix de
 * lignes, et prend les colonnes qui lui manquent. `row` : un emplacement par colonne demandée, dans l'ordre.
 */
export function linkColumns(bindings: readonly Binding[], used: ReadonlySet<string>, choice: ListChoice): { row: string[]; bindings: Binding[] } {
  const known = bindings.find((b): b is ListBinding => b.kind === 'list' && b.typeKey === choice.typeKey && b.filter === choice.filter);
  if (!known) return insertList(bindings, used, choice);
  const columns = [...known.columns];
  const row = choice.columns.map((c) => {
    let found = columns.find((x) => x.source === c.source);
    if (!found) columns.push((found = { column: free(slotNameFrom(c.label), new Set(columns.map((x) => x.column))), source: c.source, label: c.label }));
    return placeholder(known.slot, found.column);
  });
  return { row, bindings: bindings.map((b) => (b === known ? { ...known, columns } : b)) };
}

/** Liste et colonne que désigne un emplacement `{{liste.colonne}}` ; `null` : il n'est relié à rien. */
export function linkedColumn(text: string, bindings: readonly Binding[]): { list: ListBinding; source: string; label: string } | null {
  const p = /^\{\{([^{}]*)\}\}$/.exec(text);
  const name = p && parsePlaceholder(p[1]!);
  const list = name && bindings.find((b): b is ListBinding => b.kind === 'list' && b.slot === name.slot);
  const column = list && list.columns.find((c) => c.column === name.column);
  return list && column ? { list, source: column.source, label: column.label } : null;
}

/** Liaisons gardées à l'enregistrement : celles des emplacements encore écrits, sans les colonnes retirées. */
export function writtenBindings(bindings: readonly Binding[], slots: readonly TemplateSlot[]): Binding[] {
  return keptBindings(bindings, slots).map((b) => {
    if (b.kind === 'scalar') return b;
    const columns = slots.find((s) => s.slot === b.slot)!.columns;
    return { ...b, columns: b.columns.filter((c) => columns.includes(c.column)) };
  });
}

/** Nom d'un emplacement relié, entre chevrons ; `null` : il ne l'est pas. */
function nameOfSlot(inner: string, bindings: readonly Binding[]): string | null {
  const p = parsePlaceholder(inner);
  const b = p && bindings.find((x) => x.slot === p.slot);
  return p && b ? `‹${b.kind === 'list' ? (b.columns.find((c) => c.column === p.column)?.label ?? b.label) : b.label}›` : null;
}
/** Le texte tel que la personne le lit : chaque emplacement relié est remplacé par le nom de sa donnée, entre chevrons. */
export const readableText = (text: string, bindings: readonly Binding[]): string => text.replace(PLACEHOLDER_RE, (whole, inner: string) => nameOfSlot(inner, bindings) ?? whole);

/**
 * Ce que devient un texte quand la personne en modifie la lecture (`readableText`) : elle n'écrit jamais dans le nom d'une donnée. Un nom
 * entamé part en entier ; ce qui est tapé au milieu vient après. `caret` : place du curseur dans la nouvelle lecture.
 */
export function editedText(text: string, bindings: readonly Binding[], next: string): { text: string; caret: number } {
  const parts: { from: number; to: number; raw: string }[] = [];
  let shown = '';
  let at = 0;
  for (const m of text.matchAll(PLACEHOLDER_RE)) {
    const name = nameOfSlot(m[1]!, bindings);
    if (name === null) continue;
    shown += text.slice(at, m.index);
    parts.push({ from: shown.length, to: shown.length + name.length, raw: m[0] });
    shown += name;
    at = m.index + m[0].length;
  }
  shown += text.slice(at);
  const most = Math.min(shown.length, next.length);
  let start = 0;
  while (start < most && shown[start] === next[start]) start++;
  let tail = 0;
  while (tail < most - start && shown[shown.length - 1 - tail] === next[next.length - 1 - tail]) tail++;
  let end = shown.length - tail;
  const typed = next.slice(start, next.length - tail);
  for (const p of parts) {
    if (start === end) {
      if (start > p.from && start < p.to) start = end = p.to;
    } else if (start < p.to && end > p.from) {
      start = Math.min(start, p.from);
      end = Math.max(end, p.to);
    }
  }
  /** Texte d'origine d'un bout de la lecture ; aucun nom n'y est coupé. */
  const back = (from: number, to: number) => {
    let out = '';
    let i = from;
    for (const p of parts) {
      if (p.from < from || p.to > to) continue;
      out += shown.slice(i, p.from) + p.raw;
      i = p.to;
    }
    return out + shown.slice(i, to);
  };
  // Un nom de la même case, collé ailleurs, reste une donnée.
  const known = parts.reduce((t, p) => t.replaceAll(shown.slice(p.from, p.to), p.raw), typed);
  return { text: back(0, start) + known + back(end, shown.length), caret: start + readableText(known, bindings).length };
}
