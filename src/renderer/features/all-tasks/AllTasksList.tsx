/**
 * « Toutes les tâches » en liste (D-922, D-923) : les tâches de tous les projets, à trier et à corriger sur place. Chaque case écrit dans son projet
 * par les gestes de ses listes : règles, motif demandé, « Annuler ». Colonnes, tri, regroupement et vues enregistrées appartiennent à la personne.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { Item } from '../../../core/contracts/entities';
import { TASK_GROUPS, ownFields, shownTaskColumns, sortTaskLines, taskGroupLevels, taskTotals, type TaskLine } from '../../../core/domain/all-tasks-list';
import type { RuleField } from '../../../core/domain/filter-rules';
import { groupsOf, sortsOf, storedSorts, type ColumnSort } from '../../../core/domain/list-levels';
import { itemWritable } from '../../../core/domain/project-writable';
import { codedRef, qualifiedRef } from '../../../core/domain/qualified-ref';
import { referenceChoices } from '../../../core/domain/reference-choices';
import type { ListDisplay } from '../../../core/ui/layout';
import { Sign } from '../../components/icons';
import { MoreButton, useSlices } from '../../components/slices';
import { useStableCallbacks } from '../../components/stable-callbacks';
import { Button, EmptyState } from '../../components/ui';
import type { CellEdit } from '../projects/tasks/ListCellEditor';
import { ListDisplayDialog } from '../projects/tasks/ListDisplayDialog';
import { useListHead } from '../projects/tasks/ListHead';
import { ListRow } from '../projects/tasks/ListRow';
import { GroupTotals, ListTotals } from '../projects/tasks/ListTotals';
import { ListViewsRow } from '../projects/tasks/ListViewsRow';
import { useSheetOrder } from '../projects/sheet-order';
import { cellPatch } from '../projects/tasks/list-edit';
import { moveInTable, useCellEditing } from '../projects/tasks/use-cell-editing';
import type { ListDisplayState } from '../projects/tasks/use-list-display';
import { useTaskGestures, type TaskGestures } from '../projects/tasks/use-task-gestures';
import type { CommonViewProps } from './AllTasksPage';
import type { ProjectTasks } from './data';

/** Affichage de départ : l'échéance la plus proche d'abord. */
export const START_DISPLAY: ListDisplay = { columns: null, groupBy: 'none', sort: { key: 'due', dir: 1 }, hideClosed: false };

type Line = TaskLine<ProjectTasks>;
const NO_GESTURES = {
  open: (_id: string): void => undefined,
  select: (): void => undefined,
  check: (_item: Item, _done: boolean): void => undefined,
  edit: (_rowKey: string, _column: string): void => undefined,
  references: (_item: Item, _refType: string | undefined): ReturnType<typeof referenceChoices> => [],
  save: async (_item: Item, _edit: CellEdit): Promise<boolean> => false,
  done: (_rowKey: string, _column: string, _refocus: boolean): void => undefined,
};
/** Colonne sans champ dans ce type : la case reste vide. Aucun champ ne commence par ce signe. */
const absent = (column: string) => `!${column}`;
const NO_CELLS = {};

/** Colonnes montrées. L'avancement commun est un filtre et un regroupement : le statut est déjà une colonne. */
export const listColumns = (fields: readonly RuleField[], display: Pick<ListDisplay, 'columns'>): string[] => shownTaskColumns(display.columns, fields.flatMap((f) => (f.key === 'progress' ? [] : [f.key])));
/** Lignes dans l'ordre de l'écran, tri puis groupes. */
export function listLines(projects: readonly ProjectTasks[], display: Pick<ListDisplay, 'sort' | 'sortThen' | 'groupBy' | 'groupThen'>, fields: ReadonlyMap<string, RuleField>): Line[] {
  const lines = sortTaskLines(projects.flatMap((owner) => owner.tasks.map((task): Line => ({ owner, task }))), sortsOf(display), fields);
  return taskGroupLevels(lines, groupsOf(display))?.flatMap((g) => (g.leaf ? g.lines : [])) ?? lines;
}

export interface AllTasksListProps extends CommonViewProps {
  fields: readonly RuleField[];
  display: ListDisplay;
  state: ListDisplayState;
  /** Filtres de la page, sous la forme qu'une vue garde. */
  stored: Pick<ListDisplay, 'filter' | 'project'>;
  onDisplay: (display: ListDisplay) => void;
  onReset: () => void;
}

export function AllTasksList({ projects, everyProject, tools, onOpen, colorOf, back, fields, display, state, stored, onDisplay, onReset }: AllTasksListProps) {
  const gesturesOf = useRef(new Map<string, TaskGestures>());
  const register = useCallback((id: string, own: TaskGestures | null) => void (own ? gesturesOf.current.set(id, own) : gesturesOf.current.delete(id)), []);
  const byKey = useMemo(() => new Map(fields.map((f) => [f.key, f])), [fields]);
  const choices = useMemo(() => ({ columns: fields.filter((f) => f.key !== 'progress').map(({ key, label }) => ({ key, label })), groups: TASK_GROUPS }), [fields]);
  const columns = useMemo(() => listColumns(fields, display), [fields, display]);
  const { sort, sortThen, groupBy, groupThen } = display;
  const sorts = useMemo(() => sortsOf({ sort, sortThen }), [sort, sortThen]);
  const lines = useMemo(() => {
    const all = projects.flatMap((owner) => owner.tasks.map((task): Line => ({ owner, task })));
    return sortTaskLines(all, sorts, byKey);
  }, [projects, sorts, byKey]);
  const groups = useMemo(() => taskGroupLevels(lines, groupsOf({ groupBy, groupThen })), [lines, groupBy, groupThen]);
  useSheetOrder(useMemo(() => (groups ? groups.flatMap((g) => (g.leaf ? g.lines : [])) : lines).map((l) => l.task.item.id), [groups, lines]));
  const totals = {
    columns: useMemo(() => columns.map((key) => ({ key, total: byKey.get(key)?.kind === 'number' ? byKey.get(key)!.label : null })), [columns, byKey]),
    totals: display.totals ?? {},
    read: useMemo(() => taskTotals(everyProject), [everyProject]),
  };
  const ownerOf = useMemo(() => new Map(everyProject.flatMap((p) => p.tasks.map((t) => [t.item.id, p] as const))), [everyProject]);
  const [folded, setFolded] = useState<ReadonlySet<string>>(new Set());
  const [dialog, setDialog] = useState(false);
  const slices = useSlices();
  const limit = Math.max(slices.limitOf('all-tasks'), back === null ? 0 : lines.findIndex((l) => l.task.item.id === back) + 1);
  const { editing, edit, done } = useCellEditing(lines);

  const [on, latest] = useStableCallbacks(NO_GESTURES);
  const own = (item: Item) => gesturesOf.current.get(ownerOf.get(item.id)?.project.id ?? '');
  latest.current = {
    open: (id) => {
      const owner = ownerOf.get(id);
      if (owner) onOpen(owner.project.id, id);
    },
    select: () => undefined,
    check: (item, isDone) => void own(item)?.check([item], isDone),
    edit,
    references: (item, refType) => referenceChoices(ownerOf.get(item.id)?.items ?? [], refType, item.id),
    save: async (item, { column, value, from }) => {
      const gestures = own(item);
      const def = ownerOf.get(item.id)?.def;
      if (!gestures || !def) return false;
      if (column === 'state') return gestures.status([item], String(value), typeof from === 'string' ? from : undefined);
      const label = def.objectTypes.find((t) => t.key === item.typeKey)?.fields.find((f) => f.key === column)?.label ?? column;
      return gestures.values([item], cellPatch(def, column, value, from), `« ${label} » changé`);
    },
    done,
  };

  let room = limit;
  let hidden = 0;
  // Un groupe replié cache aussi les siens (D-1386).
  const open = (groups ?? [{ key: '', label: '', lines, depth: 0, parents: [], leaf: true }]).filter((g) => !g.parents.some((p) => folded.has(p)));
  const shown = open.map((g) => {
    if (!g.leaf || folded.has(g.key)) return { ...g, rows: [] as Line[] };
    const rows = g.lines.slice(0, Math.max(0, room));
    room -= rows.length;
    hidden += g.lines.length - rows.length;
    return { ...g, rows };
  });
  const head = useListHead({
    columns: columns.map((key) => ({ key, label: byKey.get(key)!.label })),
    sorts,
    onSort: (next: ColumnSort[]) => {
      const { sortThen: _then, ...rest } = display;
      onDisplay({ ...rest, ...storedSorts(next) });
    },
    onColumns: (next) => onDisplay({ ...display, columns: next }),
    widths: display.widths,
    onWidths: (widths) => onDisplay({ ...display, widths }),
  });
  const fold = (key: string) => {
    const next = new Set(folded);
    if (!next.delete(key)) next.add(key);
    setFolded(next);
  };

  return (
    <div className="view view-list" data-testid="all-tasks-list">
      {tools(
        <>
          <label className="check">
            <input type="checkbox" checked={display.hideClosed} onChange={(e) => onDisplay({ ...display, hideClosed: e.target.checked })} />
            Masquer les terminées
          </label>
          <Button size="sm" aria-haspopup="dialog" onClick={() => setDialog(true)}>
            Affichage…
          </Button>
        </>,
      )}
      <ListViewsRow saved={state.saved} display={display} columns={columns} stored={stored} onApply={onDisplay} />
      {dialog && <ListDisplayDialog choices={choices} columns={columns} display={display} stored={stored} state={state} onChange={onDisplay} onReset={onReset} onClose={() => setDialog(false)} />}
      {lines.length === 0 ? (
        <EmptyState title="Aucune tâche avec ces filtres">{display.hideClosed ? '« Tout montrer » les retire. Les tâches terminées sont masquées.' : '« Tout montrer » les retire.'}</EmptyState>
      ) : (
        <div className="table-wrap">
          <table aria-label="Toutes les tâches" className="table" onKeyDown={moveInTable} {...head.table}>
            {head.cols}
            {head.head}
            {shown.map((g) => (
              <tbody key={g.key}>
                {groups && (
                  <tr className="list-group" data-depth={g.depth || undefined}>
                    <th scope="rowgroup" colSpan={columns.length}>
                      <button type="button" className="list-group-name" aria-expanded={!folded.has(g.key)} onClick={() => fold(g.key)}>
                        <Sign kind={folded.has(g.key) ? 'closed' : 'open'} /> {g.label} <span className="list-group-count">{g.lines.length}</span>
                      </button>
                      <GroupTotals {...totals} rows={g.lines} />
                    </th>
                  </tr>
                )}
                {g.rows.map(({ owner, task }) => {
                  const { item } = task;
                  const mine = ownFields(owner.def, item.typeKey);
                  const key = `${g.key} ${item.id}`;
                  return (
                    <ListRow
                      key={item.id}
                      item={item}
                      // « A-3 » n'est unique que dans son projet : la référence en porte le code, ou le nom si la colonne « Projet » n'est pas là.
                      refText={columns.includes('project') ? codedRef({ projectCode: owner.project.code ?? undefined }, item.ref) : qualifiedRef(owner.project, item.ref)}
                      rowKey={key}
                      def={owner.def}
                      columns={columns.map((c) => (c === 'title' || c === 'ref' || c === 'state' ? c : (mine.get(c)?.key ?? absent(c))))}
                      cells={NO_CELLS}
                      links={{ [absent('project')]: owner.project.name }}
                      lateColumn={task.late ? (columns.includes('state') ? 'state' : 'title') : null}
                      labels={null}
                      writable={itemWritable(owner.project, owner.def, item.typeKey)}
                      color={colorOf(item.id)}
                      selected={false}
                      choosable={false}
                      editing={editing?.row === key ? editing.column : null}
                      onOpen={on.open}
                      onSelect={on.select}
                      onCheck={on.check}
                      onEdit={on.edit}
                      references={on.references}
                      onSave={on.save}
                      onDone={on.done}
                    />
                  );
                })}
              </tbody>
            ))}
            {hidden > 0 && (
              <tbody>
                <tr>
                  <td colSpan={columns.length}>
                    <MoreButton what="lignes" rest={hidden} onMore={() => slices.more('all-tasks')} />
                  </td>
                </tr>
              </tbody>
            )}
            <ListTotals {...totals} rows={lines} extra={0} onChange={(next) => onDisplay({ ...display, totals: next })} />
          </table>
          {head.layer}
        </div>
      )}
      {everyProject.map((p) => (
        <ProjectGestures key={p.project.id} data={p} register={register} />
      ))}
    </div>
  );
}

/** Les gestes d'un projet et leurs fenêtres : un composant par projet, car ils suivent sa méthode. */
function ProjectGestures({ data, register }: { data: ProjectTasks; register: (projectId: string, own: TaskGestures | null) => void }) {
  const { project, def } = data;
  const gestures = useTaskGestures(project.id, def);
  useEffect(() => {
    register(project.id, gestures);
  });
  useEffect(() => () => register(project.id, null), [project.id, register]);
  return gestures.dialog;
}
