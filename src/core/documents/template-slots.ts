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

/** Le texte tel que la personne le lit : chaque emplacement relié est remplacé par le nom de sa donnée, entre chevrons. */
export function readableText(text: string, bindings: readonly Binding[]): string {
  return text.replace(PLACEHOLDER_RE, (whole, inner: string) => {
    const p = parsePlaceholder(inner);
    const b = p && bindings.find((x) => x.slot === p.slot);
    if (!p || !b) return whole;
    return `‹${b.kind === 'list' ? (b.columns.find((c) => c.column === p.column)?.label ?? b.label) : b.label}›`;
  });
}
