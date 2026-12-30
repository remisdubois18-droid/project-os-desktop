/** Une ligne de la vue Liste : la choisir, la terminer, ouvrir sa fiche, modifier une information sur place (UC-16, D-561). */
import { memo, type ReactNode } from 'react';
import type { Item, ModuleCell } from '../../../../core/contracts/entities';
import type { MethodDefinition } from '../../../../core/contracts/method';
import type { LabelColorKey, LabelRecord } from '../../../../core/domain/labels';
import { findType, findWorkflow } from '../../../../core/domain/method-model';
import { isModuleColumn } from '../../../../core/domain/view-columns';
import { dueDate } from '../../../../core/domain/work-due';
import { assigneeOf } from '../../../../core/reminders/compute';
import { viewCellText } from '../../../../core/domain/view-table';
import { Avatar } from '../../../components/Avatar';
import { OverdueTag } from '../../../components/overdue';
import { sameProps } from '../../../components/stable-callbacks';
import { StateBadge } from '../StateBadge';
import { ListLabelsCell } from '../views/ListLabelsCell';
import { ModuleCellView } from '../views/module-columns';
import { cellEditable } from './list-edit';
import { ListCellEditor, type CellEdit, type ListCellEditorProps } from './ListCellEditor';
import { TaskCheck } from './TaskLine';
import type { RowBlock } from './use-cell-block';

export interface ListRowProps {
  item: Item;
  /** Référence écrite, avec le code du projet dans une liste qui en mêle plusieurs. */
  refText?: string;
  /** Cette ligne parmi toutes : un élément à deux étiquettes est dans deux groupes. */
  rowKey: string;
  def: MethodDefinition;
  columns: readonly string[];
  /** Valeurs des colonnes calculées par un module. */
  cells: Readonly<Record<string, ModuleCell | undefined>>;
  /** Textes des champs « lien vers un élément » affichés. */
  links: Readonly<Record<string, string>>;
  /** Colonne qui porte la mention « En retard » ; `null` : l'élément n'est pas en retard. */
  lateColumn: string | null;
  /** Étiquettes de l'élément ; `null` : la colonne n'est pas affichée. */
  labels: readonly LabelRecord[] | null;
  /** Projet modifiable : cases et modification sur place. */
  writable: boolean;
  /** Couleur donnée par une condition (D-1092) ; la légende de la vue dit laquelle. */
  color?: LabelColorKey | undefined;
  selected: boolean;
  /** Case pour choisir la ligne ; `false` : la liste n'a pas de geste sur plusieurs lignes. */
  choosable?: boolean;
  /** Cases de cette ligne prises dans le bloc choisi (D-1000). */
  block?: RowBlock | null;
  /** Colonne en cours de modification sur cette ligne. */
  editing: string | null;
  onOpen: (id: string) => void;
  onSelect: (id: string, on: boolean, range: boolean) => void;
  onCheck: (item: Item, done: boolean) => void;
  onEdit: (rowKey: string, column: string) => void;
  references: ListCellEditorProps['references'];
  onSave: (item: Item, edit: CellEdit) => Promise<boolean>;
  onDone: (rowKey: string, column: string, refocus: boolean) => void;
}

/** Fond des cases choisies, et trait du côté où le bloc finit. */
const blockClass = (b: RowBlock | null | undefined, at: number): string | undefined =>
  b && at >= b.from && at <= b.to ? ['in-block', b.first ? 'block-top' : '', b.last ? 'block-bottom' : '', at === b.from ? 'block-left' : '', at === b.to ? 'block-right' : ''].filter(Boolean).join(' ') : undefined;

/** Redessinée seulement si ce qu'elle montre a changé (RCI-11). */
export const ListRow = memo(function ListRow(p: ListRowProps) {
  const { item: i, def, columns, cells, links, lateColumn, labels, writable } = p;
  const type = findType(def, i.typeKey);
  const plain = (c: string): ReactNode => {
    const field = type?.fields.find((f) => f.key === c);
    const text = links[c] ?? viewCellText(def, i, c, null);
    return field?.type === 'person' && text ? (
      <span className="list-person">
        <Avatar name={text} />
        {text}
      </span>
    ) : (
      text
    );
  };
  const value = (c: string): ReactNode => {
    if (c === 'state') return <StateBadge workflow={findWorkflow(def, i.typeKey)} state={i.state} />;
    if (c === 'phase') return def.phases.find((x) => x.key === i.phase)?.label ?? '';
    if (isModuleColumn(c)) return <ModuleCellView cell={cells[c]} column={c} />;
    return plain(c);
  };
  const cell = (c: string): ReactNode => {
    if (c === 'ref') return <span className="ref">{p.refText ?? i.ref}</span>;
    if (c === 'title')
      return (
        <button type="button" className="link-button" onClick={() => p.onOpen(i.id)}>
          {i.title}
        </button>
      );
    if (!writable || !cellEditable(def, i, c)) return value(c);
    if (p.editing === c) return <ListCellEditor item={i} def={def} column={c} references={p.references} onSave={p.onSave} onDone={(refocus) => p.onDone(p.rowKey, c, refocus)} />;
    const shown = value(c);
    return (
      // Hors de l'ordre de Tab : on y va avec les flèches depuis le titre, une longue liste garde un seul arrêt par ligne.
      <button type="button" className="list-cell" tabIndex={-1} title="Modifier" data-cell={`${p.rowKey} ${c}`} onClick={() => p.onEdit(p.rowKey, c)}>
        {shown || <span className="sr-only">Vide</span>}
      </button>
    );
  };
  return (
    <tr data-item-id={i.id} data-item-ref={i.ref} data-row={p.rowKey} data-item-color={p.color} className={[lateColumn ? 'is-overdue' : '', p.selected ? 'is-chosen' : ''].filter(Boolean).join(' ') || undefined}>
      {columns.map((c, at) => (
        <td key={c} className={blockClass(p.block, at)}>
          {at === 0 && writable && p.choosable !== false && (
            <input
              type="checkbox"
              className="list-choose"
              aria-label={`Choisir ${i.ref}`}
              checked={p.selected}
              onChange={(e) => p.onSelect(i.id, e.target.checked, (e.nativeEvent as MouseEvent).shiftKey === true)}
            />
          )}
          {c === 'title' && writable ? (
            <span className="list-title">
              <TaskCheck item={i} def={def} onCheck={p.onCheck} />
              {cell(c)}
            </span>
          ) : (
            cell(c)
          )}
          {c === lateColumn && <> <OverdueTag compact due={dueDate(def, i) ?? undefined} who={assigneeOf(def, i)} /></>}
        </td>
      ))}
      {labels && <ListLabelsCell labels={labels} />}
    </tr>
  );
}, sameProps<ListRowProps>);
