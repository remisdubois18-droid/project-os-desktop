/** Ce qu'une ligne échangée dit à la personne (D-537) : de quoi il s'agit, quelle information, quelle valeur. Aucun nom de table ni de colonne n'en sort. */
import type { FieldValue, Project } from '../../../../core/contracts/entities';
import type { FieldDef, MethodDefinition } from '../../../../core/contracts/method';
import { formatDateFr } from '../../../../core/domain/dates';
import { displayValue } from '../../../../core/domain/fields';
import { findState, findType, findWorkflow } from '../../../../core/domain/method-model';
import { renderPlain } from '../../../../core/domain/rich-text';
import type { WorkspaceSession } from '../../../workspace/session';
import type { Row, Value } from '../changes/catalog';
import { codeWord, columnWord, rowWord } from './words';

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
const VALUE_MAX = 4_000;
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

  /** `row` : la ligne telle qu'on la connaît, même si elle n'est pas montrée. */
  subject(table: string, row: Row): Subject {
    if (table === 'items') {
      const here = this.item(row.id);
      const text = this.itemText({ ref: here?.ref ?? String(row.ref ?? ''), title: here?.title ?? String(row.title ?? '') });
      return { text, itemId: here && here.deleted_at === null ? here.id : null };
    }
    const item = ITEM_COLUMNS.map((c) => this.item(row[c])).find((i) => i !== null) ?? null;
    const name = NAME_COLUMNS.map((c) => row[c]).find((v): v is string => typeof v === 'string' && v.trim() !== '');
    const word = `${rowWord(table)}${name ? ` « ${shorten(renderPlain(name).replace(/\s+/g, ' ').trim(), NAME_MAX)} »` : ''}`;
    return { text: item ? `${word}, dans ${this.itemText(item)}` : word, itemId: item && item.deleted_at === null ? item.id : null };
  }

  private method(project: Project | null): MethodDefinition | null {
    return project && this.s.projects.methodOf(project);
  }
  private fieldDef(table: string, project: Project | null, row: Row, key: string): FieldDef | undefined {
    const method = this.method(project);
    if (!method) return undefined;
    const fields = table === 'projects' ? method.projectFields : findType(method, String(row.type_key))?.fields;
    return fields?.find((f) => f.key === key);
  }

  /** Valeur calculée par la méthode : elle ne se choisit pas, elle se recalcule. */
  isComputed(table: string, project: Project | null, row: Row, cell: string): boolean {
    const { column, key } = splitCell(cell);
    return column === 'fields' && key !== null && this.fieldDef(table, project, row, key)?.formula !== undefined;
  }

  label(table: string, project: Project | null, row: Row, cell: string): string {
    const { column, key } = splitCell(cell);
    if (key === null) return columnWord(table, column) ?? 'Contenu';
    if (column === 'role_assignments') return this.method(project)?.projectRoles?.find((r) => r.key === key)?.label ?? 'Rôle du projet';
    return this.fieldDef(table, project, row, key)?.label ?? 'Champ de la fiche';
  }

  /** `value` : comme dans la case ; pour une clé, le texte JSON. */
  value(table: string, project: Project | null, row: Row, cell: string, value: Value): string {
    const { column, key } = splitCell(cell);
    if (value === null || value === '') return '';
    if (key !== null) return this.fieldText(column === 'fields' ? this.fieldDef(table, project, row, key) : undefined, JSON.parse(String(value)) as unknown);
    const code = codeWord(table, column, value);
    if (code !== null) return code;
    const method = this.method(project);
    if (table === 'items' && column === 'state') return (method && findState(findWorkflow(method, String(row.type_key)), String(value))?.label) ?? String(value);
    if (column === 'phase' || column === 'current_phase') return method?.phases.find((p) => p.key === value)?.label ?? String(value);
    if (column.endsWith('_id')) return this.cited(value);
    return this.plain(value);
  }

  private fieldText(def: FieldDef | undefined, value: unknown): string {
    if (value === null || value === undefined) return '';
    if (typeof value === 'object' && !Array.isArray(value)) return DETAILED;
    if (def?.type === 'reference') return this.cited(String(value));
    if (def?.type === 'longtext') return this.plain(String(value));
    return shorten(displayValue(def, value as FieldValue), VALUE_MAX);
  }
  /** Ligne citée : son nom, jamais son identifiant. */
  private cited(id: Value): string {
    const item = this.item(id);
    if (item) return this.itemText(item);
    for (const [table, column] of [['checklist_lists', 'title'], ['document_folders', 'name'], ['board_columns', 'label'], ['labels', 'name'], ['card_files', 'file_name']] as const) {
      const found = this.s.db.get<{ name: string }>(`SELECT ${column} AS name FROM ${table} WHERE id = ?`, id)?.name;
      if (found) return found;
    }
    return 'un élément qui n’est plus là';
  }
  private plain(value: string | number): string {
    if (typeof value === 'number') return String(value).replace('.', ',');
    if (/^\d{4}-\d{2}-\d{2}$/.test(value)) return formatDateFr(value);
    if (/^[[{]/.test(value)) return DETAILED;
    return shorten(renderPlain(value).trim(), VALUE_MAX);
  }
}
