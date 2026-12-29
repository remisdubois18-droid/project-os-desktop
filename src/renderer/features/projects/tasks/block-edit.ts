/**
 * Coller et recopier dans les cases d'une liste (D-1000 à D-1002, UC-16) : ce que chaque case accepte, ce qu'on écrit, ce qu'on laisse de côté
 * et pourquoi. Sans React.
 */
import type { FieldValue, Item } from '../../../../core/contracts/entities';
import type { FieldDef, MethodDefinition } from '../../../../core/contracts/method';
import { clearDependents, isShown, withOfferedOptions } from '../../../../core/domain/field-rules';
import { isEmpty } from '../../../../core/domain/empty';
import { isPersonField, splitNames } from '../../../../core/domain/fields';
import { findType, findWorkflow } from '../../../../core/domain/method-model';
import { sameName } from '../../../../core/domain/workcal-resolve';
import { autoMatch, convertCell } from '../../../../core/imports/convert';
import type { PersonChoice } from '../../../components/people-context';
import { editsInPlace } from './list-edit';

export interface BlockContext {
  def: MethodDefinition;
  /** Tous les éléments du projet : un lien se colle par la référence de l'élément. */
  items: readonly Item[];
  /** Personnes connues ; `null` : la liste n'est pas lue, le nom est pris tel quel. */
  people: readonly PersonChoice[] | null;
  /** Texte montré d'une case, tel qu'il se copie. */
  textOf(item: Item, column: string): string;
  canWrite(item: Item): boolean;
}

export interface BlockProblem {
  ref: string;
  column: string;
  why: string;
  /** La case perd un choix : il ne va plus avec celui dont il dépend. */
  emptied?: true;
}

/** Ce qui change sur un élément. `state` : clé du statut. */
export interface BlockRow {
  item: Item;
  fields: Record<string, FieldValue>;
  phase?: string | null;
  state?: string;
}

export interface BlockPlan {
  rows: BlockRow[];
  /** Cases à changer. */
  cells: number;
  problems: BlockProblem[];
}

/** Une case de la liste, et ce qu'on veut y mettre : un texte collé, ou la valeur d'une autre ligne. */
export interface BlockCell {
  item: Item;
  column: string;
  text: string;
  /** Recopie : ligne d'où vient la valeur. */
  source?: Item;
}

type Read = { value: FieldValue } | { why: string } | 'same';
const same = (a: unknown, b: unknown) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);
const plain = (text: string) => text.replace(/\s+/g, ' ').trim();

/** Champ qu'un collage remplit : ceux d'une case, et les listes de choix ou de personnes. */
const fills = (f: FieldDef): boolean => editsInPlace(f) || (!f.formula && (f.type === 'multienum' || f.type === 'people'));

function readField(ctx: BlockContext, item: Item, field: FieldDef, values: Item['fields'], cell: BlockCell): Read {
  const text = cell.text.trim();
  if (!cell.source && plain(text) === plain(ctx.textOf(item, field.key))) return 'same';
  let value: FieldValue;
  if (cell.source?.typeKey === item.typeKey) value = cell.source.fields[field.key] ?? null;
  else {
    const known = (name: string) => ctx.people?.find((p) => sameName(p.name, name) || p.aliases?.some((a) => sameName(a, name)));
    if (isPersonField(field) && ctx.people) {
      const unknown = (field.type === 'person' ? [text] : splitNames(text)).filter((n) => n !== '' && !known(n));
      if (unknown.length > 0) return { why: `« ${unknown[0]} » n’est pas dans la liste des personnes` };
    }
    const read = convertCell(withOfferedOptions(field, values), text, {
      personName: (name) => known(name)?.name ?? name,
      // Un lien se lit « S-2 — Titre » : la référence suffit.
      lookupRef: (ref) => ctx.items.find((i) => !i.deletedAt && i.ref.toUpperCase() === ref.split(' — ')[0]!.trim().toUpperCase()) ?? null,
    });
    // Le nom de la colonne est déjà dit à côté de la raison.
    if (read.error) return { why: read.error.replace(`« ${field.label} » : `, '').replace(/\.$/, '') };
    value = read.value;
  }
  if (same(value, item.fields[field.key])) return 'same';
  if (field.type === 'reference' && value === item.id) return { why: 'un élément ne peut pas se désigner lui-même' };
  return { value };
}

function readCell(ctx: BlockContext, item: Item, values: Item['fields'], cell: BlockCell): Read {
  const { def } = ctx;
  const { column } = cell;
  const text = cell.text.trim();
  if (!ctx.canWrite(item)) return plain(text) === plain(ctx.textOf(item, column)) ? 'same' : { why: 'vous ne pouvez pas modifier cette ligne' };
  if (column === 'state') {
    const states = findWorkflow(def, item.typeKey)?.states ?? [];
    if (text === '') return item.state ? { why: 'un statut ne peut pas être vide' } : 'same';
    const key = autoMatch(states, text);
    if (key === null) return { why: `statut inconnu « ${text} »` };
    return key === item.state ? 'same' : { value: key };
  }
  if (column === 'phase') {
    const key = text === '' ? null : autoMatch(def.phases, text);
    if (text !== '' && key === null) return { why: `étape inconnue « ${text} »` };
    return key === (item.phase ?? null) ? 'same' : { value: key };
  }
  const field = findType(def, item.typeKey)?.fields.find((f) => f.key === column);
  if (field && fills(field)) return readField(ctx, item, field, values, cell);
  // Référence, titre, valeur calculée : jamais changés, mais un tableau copié d'ici et recollé les contient.
  if (plain(text) === plain(ctx.textOf(item, column))) return 'same';
  if (column === 'title') return { why: 'le titre collé n’est pas celui de la ligne' };
  if (column === 'ref') return { why: 'la référence collée n’est pas celle de la ligne' };
  return { why: field || column.includes('.') ? 'ne se change pas depuis la liste' : 'cette ligne n’a pas cette information' };
}

/** Prépare l'écriture : rien n'est écrit ici. Une case déjà à la bonne valeur ne compte pas. */
export function planBlock(ctx: BlockContext, cells: readonly BlockCell[]): BlockPlan {
  const byItem = new Map<string, BlockCell[]>();
  for (const c of cells) byItem.set(c.item.id, [...(byItem.get(c.item.id) ?? []), c]);
  const rows: BlockRow[] = [];
  const problems: BlockProblem[] = [];
  let count = 0;
  for (const mine of byItem.values()) {
    const item = mine[0]!.item;
    const fields = findType(ctx.def, item.typeKey)?.fields ?? [];
    const row: BlockRow = { item, fields: {} };
    const values = { ...item.fields };
    const seen = new Map<string, string>();
    let writes = 0;
    // Une liste qui dépend d'une autre se lit après elle : elles sont peut-être collées ensemble.
    const depth = (key: string, seen: readonly string[] = []): number => {
      const from = fields.find((f) => f.key === key)?.optionsFrom;
      return from && !seen.includes(from) ? 1 + depth(from, [...seen, key]) : 0;
    };
    for (const c of [...mine].sort((a, b) => depth(a.column) - depth(b.column))) {
      const refuse = (why: string) => void problems.push({ ref: item.ref, column: c.column, why });
      // Un élément à deux étiquettes est dans deux groupes : une seule valeur par information.
      const before = seen.get(c.column);
      if (before !== undefined) {
        if (before !== c.text) refuse('cette ligne paraît deux fois, avec deux valeurs : la première est gardée');
        continue;
      }
      seen.set(c.column, c.text);
      const read = readCell(ctx, item, values, c);
      if (read === 'same') continue;
      if ('why' in read) {
        refuse(read.why);
        continue;
      }
      if (c.column === 'state') row.state = read.value as string;
      else if (c.column === 'phase') row.phase = read.value as string | null;
      else row.fields[c.column] = values[c.column] = read.value;
      writes += 1;
    }
    // Une information que la situation ne demande pas (D-595) ne se remplit pas, une fois tout le reste collé.
    // Une information écartée peut en écarter une autre : on recommence tant qu'il en part.
    for (let gone = true; gone; ) {
      gone = false;
      for (const key of Object.keys(row.fields)) {
        const field = fields.find((f) => f.key === key)!;
        const before = item.fields[key] ?? null;
        if (isShown(field, fields, { ...values, [key]: before }, { title: item.title, state: row.state ?? item.state })) continue;
        delete row.fields[key];
        values[key] = before;
        gone = true;
        writes -= 1;
        problems.push({ ref: item.ref, column: key, why: 'cette information n’est pas demandée pour cette ligne' });
      }
    }
    // Un choix qui ne va plus avec celui dont il dépend est vidé à l'enregistrement : la personne le sait avant.
    const kept = clearDependents(fields, item.fields, values, new Set(Object.keys(row.fields)));
    for (const { key } of fields) {
      if (key in row.fields || isEmpty(item.fields[key]) || same(kept[key], item.fields[key])) continue;
      const at = problems.findIndex((p) => p.ref === item.ref && p.column === key);
      if (at >= 0) problems.splice(at, 1);
      problems.push({ ref: item.ref, column: key, why: `« ${ctx.textOf(item, key)} » ne va plus avec le nouveau choix`, emptied: true });
    }
    count += writes;
    if (writes > 0) rows.push(row);
  }
  return { rows, cells: count, problems };
}

/** Colonnes qu'une recopie peut remplir : le titre, la référence et les calculs, pris dans le bloc, ne sont pas une erreur. */
export const fillsColumn = (def: MethodDefinition, column: string): boolean =>
  column === 'state' || column === 'phase' || def.objectTypes.some((t) => t.fields.some((f) => f.key === column && fills(f)));
