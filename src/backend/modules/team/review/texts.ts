/** Ce qu'une ligne échangée dit à la personne (D-537) : de quoi il s'agit, quelle information, quelle valeur. Aucun nom de table ni de colonne n'en sort. */
import { historyValue, toolFieldDef } from '../../../../core/domain/tool-fields';
import { projectSheetFields } from '../../../../core/vat';
import { isLinkField, linkedIds } from '../../../../core/domain/link-fields';
import type { FieldValue, Project } from '../../../../core/contracts/entities';
import { ABSENT_PROJECT } from '../../../../core/contracts/api/portfolio-demand';
import type { SelectionEntry } from '../../../../core/contracts/api/portfolio-selection';
import type { FieldDef, MethodDefinition } from '../../../../core/contracts/method';
import { formatDateFr } from '../../../../core/domain/dates';
import { applyFormulas } from '../../../../core/domain/expressions';
import { displayValue } from '../../../../core/domain/fields';
import { isFormattedNumber } from '../../../../core/domain/number-format';
import { jsonEqual } from '../../../../core/domain/canonical';
import { UUID_PATTERN } from '../../../../core/domain/ids';
import { findState, findType, findWorkflow } from '../../../../core/domain/method-model';
import { renderPlain } from '../../../../core/domain/rich-text';
import { diagramOutline, parseDiagramBytes } from '../../../../core/diagrams';
import { parseProjectTemplate, projectTemplateOutline } from '../../../../core/project-templates/model';
import { parseWorkTemplate, workTemplateOutline } from '../../../../core/work-templates/model';
import { formatAmount, formatMoney } from '../../../../core/finance/format';
import { SELECTION_MODE_LABELS, selectionKey } from '../../../../core/portfolio/selection';
import type { WorkspaceSession } from '../../../workspace/session';
import type { Row, Value } from '../changes/catalog';
import { codeWord, columnWord, rowWord } from './words';
import { charterSchema } from '../../../../core/contracts/api/documents';
import { charterSummary } from '../../../../core/documents/charter';

export interface Subject {
  text: string;
  itemId: string | null;
}
interface ItemLine {
  id: string;
  ref: string;
  title: string;
  type_key: string;
  deleted_at: string | null;
}

/** Colonnes qui citent la fiche dont une ligne est un détail, de la plus parlante à la moins. */
const ITEM_COLUMNS = ['item_id', 'meeting_id', 'document_id', 'target_item_id', 'from_id'] as const;
const NAME_COLUMNS = ['title', 'name', 'text', 'label', 'file_name', 'reviewer_name', 'person'] as const;
/** Ce qu'une ligne peut citer, avec de quoi le nommer. */
const NAMED = [
  ['checklist_lists', 'title'], ['document_folders', 'name'], ['board_columns', 'label'], ['labels', 'name'], ['card_files', 'file_name'], ['document_templates', 'name'], ['projects', 'name'], ['portfolio_programs', 'name'], ['bookings_things', 'name'],
  ['portfolio_criteria', 'name'], ['portfolio_requests', "ref || ' « ' || title || ' »'"], ['portfolio_arbitrations', "ref || ' « ' || title || ' »'"],
  ['portfolio_goals', "'l’objectif « ' || title || ' »'"], ['portfolio_freezes', "'la période « ' || title || ' »'"],
] as const;
/** Détails d'une demande, d'un arbitrage, d'un objectif ou d'une période : ce dont la ligne fait partie, et ce qu'elle nomme. */
const PORTFOLIO_PARTS: Readonly<Record<string, { of: string; about: string | null }>> = {
  portfolio_request_scores: { of: 'request_id', about: 'criterion_id' },
  portfolio_request_decisions: { of: 'request_id', about: null },
  portfolio_arbitration_projects: { of: 'arbitration_id', about: 'project_id' },
  portfolio_goal_projects: { of: 'goal_id', about: 'project_id' },
  portfolio_freeze_projects: { of: 'freeze_id', about: 'project_id' },
};
/** Détails datés d'un objectif. */
const GOAL_DAYS: Readonly<Record<string, { word: string; day: string }>> = {
  portfolio_goal_measures: { word: 'Mesure', day: 'measured_on' },
  portfolio_goal_gains: { word: 'Gain', day: 'gained_on' },
};
const MONEY = new Set(['cost', 'budget', 'envelope']);
const VALUE_MAX = 4_000;
/** Au-delà, un texte se montre à partir de ce qui change. */
const WHOLE_MAX = 300;
const BEFORE_CHANGE = 80;
const NAME_MAX = 80;
export const shorten = (text: string, max: number): string => (text.length <= max ? text : `${text.slice(0, max - 1).trimEnd()}…`);
const DETAILED = 'Contenu détaillé';

/** Colonne et clé d'une case : `fields/echeance`. */
export function splitCell(cell: string): { column: string; key: string | null } {
  const at = cell.indexOf('/');
  return at < 0 ? { column: cell, key: null } : { column: cell.slice(0, at), key: cell.slice(at + 1) };
}

export class ReviewTexts {
  constructor(private readonly s: WorkspaceSession) {}

  private item(id: Value | undefined): ItemLine | null {
    return typeof id === 'string' ? (this.s.db.get<ItemLine>('SELECT id, ref, title, type_key, deleted_at FROM items WHERE id = ?', id) ?? null) : null;
  }
  private itemText(i: { ref: string; title: string }): string {
    return `${i.ref} « ${shorten(i.title, NAME_MAX)} »`;
  }

  /** « A-12 « Titre » », ou `null` : la fiche n'est pas ici. */
  itemName(id: Value | undefined): string | null {
    const item = this.item(id);
    return item && this.itemText(item);
  }

  /** `row` : la ligne telle qu'on la connaît, même si elle n'est pas montrée. */
  subject(table: string, row: Row): Subject {
    if (table === 'items') {
      const here = this.item(row.id);
      const text = this.itemText({ ref: here?.ref ?? String(row.ref ?? ''), title: here?.title ?? String(row.title ?? '') }).trim();
      return { text, itemId: here && here.deleted_at === null ? here.id : null };
    }
    const part = PORTFOLIO_PARTS[table];
    if (part) {
      const [of, about] = [this.named(row[part.of]), part.about === null ? null : (this.named(row[part.about]) ?? (part.about === 'project_id' ? ABSENT_PROJECT : null))];
      return { text: `${rowWord(table)}${about ? ` « ${shorten(about, NAME_MAX)} »` : ''}${of ? `, dans ${shorten(of, NAME_MAX)}` : ''}`, itemId: null };
    }
    const dated = GOAL_DAYS[table];
    if (dated) {
      const of = this.named(row.goal_id);
      return { text: `${dated.word} du ${formatDateFr(String(row[dated.day]))}${of ? `, dans ${shorten(of, NAME_MAX)}` : ''}`, itemId: null };
    }
    if (table === 'portfolio_release_types') return { text: `${rowWord(table)} « ${this.typeName(String(row.type_key))} »`, itemId: null };
    if (table === 'links') {
      const [from, to] = [this.item(row.from_id), this.item(row.to_id)];
      if (from && to) return { text: `Lien vers ${this.itemText(to)}, dans ${this.itemText(from)}`, itemId: from.deleted_at === null ? from.id : null };
    }
    const item = ITEM_COLUMNS.map((c) => this.item(row[c])).find((i) => i !== null) ?? null;
    const name = table === 'document_template_links' ? this.deliverable(row) : NAME_COLUMNS.map((c) => row[c]).find((v): v is string => typeof v === 'string' && v.trim() !== '');
    const ref = table === 'portfolio_requests' || table === 'portfolio_arbitrations' ? ` ${String(row.ref ?? '')}`.trimEnd() : '';
    const word = `${rowWord(table)}${ref}${name ? ` « ${shorten(renderPlain(name).replace(/\s+/g, ' ').trim(), NAME_MAX)} »` : ''}`;
    return { text: item ? `${word}, dans ${this.itemText(item)}` : word, itemId: item && item.deleted_at === null ? item.id : null };
  }

  /** Nom d'un type d'éléments, lu dans les méthodes d'ici ; sans elles, on ne montre pas sa clé. */
  private typeName(key: string): string {
    for (const m of this.s.methods.list({ includeDrafts: false }).reverse()) {
      const found = findType(this.s.methods.get(m.key, m.version).definition, key);
      if (found) return found.label;
    }
    return 'type absent de cet ordinateur';
  }

  /** Nom du livrable auquel un modèle est rattaché, lu dans la dernière version de la méthode qui le demande. */
  private deliverable(row: Row): string | undefined {
    const versions = this.s.methods.list({ includeDrafts: true }).filter((m) => m.key === row.method_key).reverse();
    for (const m of versions) {
      const found = this.s.methods.get(m.key, m.version).definition.deliverables?.find((d) => d.id === row.deliverable_id);
      if (found) return found.label;
    }
    return undefined;
  }

  private method(project: Project | null): MethodDefinition | null {
    return project && this.s.projects.methodOf(project);
  }
  private fieldDef(table: string, project: Project | null, row: Row, key: string): FieldDef | undefined {
    const method = this.method(project);
    if (!method) return undefined;
    const fields = table === 'projects' ? projectSheetFields(method) : findType(method, String(row.type_key))?.fields;
    return fields?.find((f) => f.key === key) ?? (table === 'items' ? toolFieldDef(key) : undefined);
  }

  /** Valeur calculée par la méthode : elle ne se choisit pas, elle se recalcule. */
  isComputed(table: string, project: Project | null, row: Row, cell: string): boolean {
    const { column, key } = splitCell(cell);
    return column === 'fields' && key !== null && this.fieldDef(table, project, row, key)?.formula !== undefined;
  }

  /** Cette valeur calculée n'est plus celle que donnent les autres champs. Sans `cell` : une au moins. */
  isStale(table: string, project: Project | null, row: Row, cell: string | null): boolean {
    const key = cell === null ? null : splitCell(cell).key;
    const method = this.method(project);
    const fields = table === 'projects' ? method?.projectFields : method && findType(method, String(row.type_key))?.fields;
    if (!fields || (cell !== null && key === null)) return cell !== null;
    const values = JSON.parse(String(row.fields ?? '{}')) as Record<string, FieldValue>;
    const right = applyFormulas(fields, values, String(row.title ?? row.name ?? ''));
    return (key === null ? fields.flatMap((f) => (f.formula ? [f.key] : [])) : [key]).some((k) => !jsonEqual(right[k] ?? null, values[k] ?? null));
  }

  label(table: string, project: Project | null, row: Row, cell: string): string {
    const { column, key } = splitCell(cell);
    if (key === null) return columnWord(table, column) ?? 'Contenu';
    if (column === 'role_assignments') return this.method(project)?.projectRoles?.find((r) => r.key === key)?.label ?? 'Rôle du projet';
    return this.fieldDef(table, project, row, key)?.label ?? 'Champ de la fiche';
  }

  /** Nom d'un champ que la méthode du projet n'a plus : celui d'une autre de ses versions. */
  formerLabel(project: Project | null, row: Row, key: string): string {
    const known = this.fieldDef('items', project, row, key)?.label;
    if (known !== undefined || !project) return known ?? key;
    for (const { definition } of this.s.db.all<{ definition: string }>("SELECT definition FROM method_versions WHERE method_key = ? AND status <> 'draft' ORDER BY published_at DESC", project.methodKey)) {
      const label = (JSON.parse(definition) as MethodDefinition).objectTypes.find((t) => t.key === row.type_key)?.fields.find((f) => f.key === key)?.label;
      if (label !== undefined) return label;
    }
    return key;
  }

  /** `value` : comme dans la case ; pour une clé, le texte JSON. `against` : l'autre valeur ; d'un contenu long ou détaillé, montre ce qui les distingue. */
  value(table: string, project: Project | null, row: Row, cell: string, value: Value, against: Value = null): string {
    const { column, key } = splitCell(cell);
    if (value === null || value === '') return '';
    if (key !== null) return this.fieldText(column === 'fields' ? this.fieldDef(table, project, row, key) : undefined, JSON.parse(String(value)) as unknown, against === null ? null : (JSON.parse(String(against)) as unknown));
    const code = codeWord(table, column, value);
    if (code !== null) return code;
    const method = this.method(project);
    if (table === 'items' && column === 'state') return (method && findState(findWorkflow(method, String(row.type_key)), String(value))?.label) ?? String(value);
    if (column === 'phase' || column === 'current_phase') return method?.phases.find((p) => p.key === value)?.label ?? String(value);
    if (column === 'project_id') return this.named(value) ?? ABSENT_PROJECT;
    if (column.endsWith('_id')) return this.cited(value);
    if (table === 'portfolio_selections' && column === 'entries') return this.choices(value, against);
    if (table === 'diagram_templates' && column === 'content') return this.plain(drawingText(value), against === null ? null : drawingText(against));
    if (table === 'document_charter' && column === 'logo') return 'Un logo';
    if (table === 'document_charter' && column === 'content') return this.plain(charterText(value), null);
    if (table === 'project_templates' && column === 'content') return this.plain(templateText(value), against === null ? null : templateText(against));
    if (table === 'work_templates' && column === 'content') return this.plain(workTemplateText(value), against === null ? null : workTemplateText(against));
    if (MONEY.has(column) && typeof value === 'number') return formatMoney(value);
    return this.plain(value, against);
  }

  private fieldText(def: FieldDef | undefined, value: unknown, against: unknown): string {
    if (value === null || value === undefined) return '';
    if (typeof value === 'object' && !Array.isArray(value)) return detailed(value, against);
    if (def && isLinkField(def)) return linkedIds(value).map((id) => this.cited(id)).join(', ');
    const shown = historyValue(def, value as FieldValue);
    // Paiements d'une facture : leurs dates et leurs sommes, pas leur écriture.
    if (def && typeof value === 'string' && shown !== value && toolFieldDef(def.key)) return shorten(shown, VALUE_MAX);
    if (def?.type === 'longtext') return this.plain(String(value), against === null ? null : String(against));
    if (typeof value === 'number' && !(def && isFormattedNumber(def))) return plainNumber(value);
    return shorten(displayValue(def, value as FieldValue), VALUE_MAX);
  }
  /** Ligne citée : son nom, jamais son identifiant. */
  private cited(id: Value): string {
    return this.named(id) ?? 'un élément qui n’est plus là';
  }
  private named(id: Value | undefined): string | null {
    if (typeof id !== 'string') return null;
    const item = this.item(id);
    if (item) return this.itemText(item);
    for (const [table, name] of NAMED) {
      const found = this.s.db.get<{ name: string }>(`SELECT ${name} AS name FROM ${table} WHERE id = ?`, id)?.name;
      if (found) return found;
    }
    return null;
  }
  /** Choix d'un essai, un par ligne ; face à une autre valeur, ceux qui diffèrent. */
  private choices(value: Value, against: Value): string {
    const read = (v: Value) => new Map(((parsed(v) ?? []) as SelectionEntry[]).map((e) => [selectionKey(e), e]));
    const said = ({ kind, id, mode, cost, loadDays }: SelectionEntry): string =>
      `${this.named(id) ?? (kind === 'project' ? ABSENT_PROJECT : 'Demande qui n’est plus là')} : ${[SELECTION_MODE_LABELS[mode], cost !== null && `coût ${formatMoney(cost)}`, loadDays !== null && `${formatAmount(loadDays)} j`].filter(Boolean).join(', ')}`;
    const [mine, other] = [read(value), read(against)];
    // Un choix que seul l'autre a fait est ici laissé au calcul.
    const left = [...other.values()].filter((e) => !mine.has(selectionKey(e))).map((e): SelectionEntry => ({ ...e, mode: 'auto', cost: null, loadDays: null }));
    const lines = [...mine.values(), ...left].flatMap((e) => {
      const theirs = other.get(selectionKey(e));
      return theirs && said(theirs) === said(e) ? [] : [said(e)];
    });
    return shorten(lines.join('\n'), VALUE_MAX) || DETAILED;
  }
  private plain(value: string | number, against: Value): string {
    if (typeof value === 'number') return String(value).replace('.', ',');
    if (/^\d{4}-\d{2}-\d{2}$/.test(value)) return formatDateFr(value);
    const held = parsed(value);
    if (held !== null) return detailed(held, parsed(against));
    return excerpt(renderPlain(value).trim(), typeof against === 'string' ? renderPlain(against).trim() : '');
  }
}

/** Valeurs de cases qui vont ensemble : « 12 000,00 € ». Une devise ne se dit pas sans son montant. */
export function together(parts: readonly { cell: string; text: string }[]): string {
  const said: string[] = [];
  for (const [i, { cell, text }] of parts.entries()) {
    if (cell !== 'currency' || i === 0) said.push(...(text === '' || said.includes(text) ? [] : [text]));
    else if (parts[i - 1]!.text !== '') said.push(`${said.pop()} ${text}`);
  }
  return said.join(', ');
}

/** Tous ses chiffres : deux valeurs différentes ne se lisent jamais pareil. Les milliers se séparent à partir de 10 000 ; une année reste entière. */
function plainNumber(n: number): string {
  const [int, dec] = String(n).split('.') as [string, string?];
  return `${/^-?\d{5,}$/.test(int) ? int.replace(/\B(?=(\d{3})+$)/g, '\u00a0') : int}${dec ? `,${dec}` : ''}`;
}

/** Dessin d'un modèle de schéma : son plan, lisible, plutôt que ses coordonnées. */
function drawingText(value: Value): string {
  try {
    return diagramOutline(parseDiagramBytes(new TextEncoder().encode(String(value))));
  } catch {
    return 'Dessin illisible sur cet ordinateur';
  }
}

function charterText(value: Value): string {
  const read = charterSchema.safeParse(parsed(value));
  return read.success ? charterSummary(read.data) : 'Charte illisible sur cet ordinateur';
}

/** Modèle de projet : ses rôles et ses éléments, lisibles. */
function templateText(value: Value): string {
  try {
    return projectTemplateOutline(parseProjectTemplate(String(value)));
  } catch {
    return 'Modèle illisible sur cet ordinateur';
  }
}

/** Modèle de page, de rapport, de sondage ou de tâche : son contenu, lisible. */
function workTemplateText(value: Value): string {
  try {
    return workTemplateOutline(parseWorkTemplate(String(value)));
  } catch {
    return 'Modèle illisible sur cet ordinateur';
  }
}

/** Contenu JSON d'une case, ou `null` si c'est un texte ordinaire. */
function parsed(value: Value): object | null {
  if (typeof value !== 'string' || !/^[[{]/.test(value)) return null;
  try {
    return JSON.parse(value) as object;
  } catch {
    return null;
  }
}
/** Textes et nombres d'un contenu, sans ses identifiants. */
function leaves(x: unknown): string[] {
  if (typeof x === 'object' && x !== null) return Object.values(x).flatMap(leaves);
  return (typeof x === 'string' && x.trim() !== '' && !UUID_PATTERN.test(x)) || typeof x === 'number' ? [renderPlain(String(x)).trim()] : [];
}
function detailed(value: object, against: unknown): string {
  if (against === null || against === undefined) return DETAILED;
  const other = new Set(leaves(against));
  return shorten([...new Set(leaves(value))].filter((x) => !other.has(x)).join('\n'), VALUE_MAX) || DETAILED;
}
/** Un texte plus long que ce qui se montre commence un peu avant sa première différence. */
function excerpt(text: string, against: string): string {
  let at = 0;
  while (at < text.length && text[at] === against[at]) at += 1;
  if (text.length <= WHOLE_MAX || at <= BEFORE_CHANGE) return shorten(text, VALUE_MAX);
  const start = text.lastIndexOf(' ', at - BEFORE_CHANGE) + 1;
  return start === 0 ? shorten(text, VALUE_MAX) : `…${shorten(text.slice(start), VALUE_MAX - 1)}`;
}
