/** Tâches de tous les projets → document imprimable (D-636, D-1169) : une table, projet par projet, ou les colonnes, l'ordre, les couleurs et les totaux de l'affichage en liste. Fonction pure. */
import type { ExportSheet } from '../contracts/api/documents-exports';
import type { ExportColors } from '../contracts/api/export-looks';
import type { FieldValue, Item, Project } from '../contracts/entities';
import type { FieldDef, MethodDefinition } from '../contracts/method';
import { columnOfTask, taskDue, taskPerson } from '../domain/all-tasks';
import { ownFields, taskTotals, type TaskFacts, type TasksOwner } from '../domain/all-tasks-list';
import { shownField } from '../domain/amount-fields';
import { formatDateFr } from '../domain/dates';
import { displayValue } from '../domain/fields';
import { calendarLate, lateBy, type LateCounter } from '../domain/late-days';
import { totalText } from '../domain/list-totals';
import { findState, findType, findWorkflow, roleDate } from '../domain/method-model';
import { unitOf } from '../domain/number-format';
import { codedRef, qualifiedRef } from '../domain/qualified-ref';
import { plural } from '../domain/text';
import { NO_VALUE } from './dashboard-print';
import type { PrintDocument } from './print-html';
import type { PrintWorkbookCell, PrintWorkbookTyped } from './print-workbook';
import { rowTints } from './tints';

export interface TasksPrintProject {
  project: Pick<Project, 'id' | 'name' | 'code'> & { fields?: Project['fields'] };
  def: MethodDefinition;
  items: readonly Item[];
  /** Tous les éléments du projet, pour la TVA d'un montant qui dépend d'une autre fiche ; absent : ceux du fichier. */
  all?: readonly Item[];
  /** Cartes sans statuts dont la case « Terminé » est cochée. */
  done: ReadonlySet<string>;
}

interface TasksPrintInput {
  projects: readonly TasksPrintProject[];
  today: string;
  count?: LateCounter;
  footer: string;
  /** Couleurs de l'écran (D-1169). */
  colors?: ExportColors | undefined;
  /** Colonnes, ordre et totaux de l'affichage en liste ; absent : la table de départ. */
  list?: Extract<ExportSheet, { kind: 'tasks' }>['list'];
  /** Classeur : un nombre s'écrit comme un nombre, et son unité dans le titre de sa colonne. */
  sheet?: boolean;
}

type Owner = TasksOwner & { items: readonly Item[]; project: TasksPrintProject['project'] };
interface Line {
  owner: Owner;
  task: TaskFacts;
}
interface Cell {
  text: string;
  typed: PrintWorkbookCell | null;
}
const cell = (text: string | null | undefined, typed: PrintWorkbookCell | null = null): Cell => ({ text: text || NO_VALUE, typed });
const day = (value: string | null): Cell => (value ? cell(formatDateFr(value), { kind: 'date', value }) : cell(null));

export function tasksPrintDocument({ projects, today, count = calendarLate, footer, colors, list, sheet = false }: TasksPrintInput): { doc: PrintDocument; typed: PrintWorkbookTyped } {
  const done = new Set(projects.flatMap((p) => [...p.done]));
  const owners = projects.map(
    ({ project, def, items, all, done: closed }): Owner => ({ project, def, items: all ?? items, tasks: items.map((item) => ({ item, column: columnOfTask(def, item, closed) ?? 'none', person: taskPerson(def, item), due: taskDue(def, item) })) }),
  );
  const lines = inOrder(owners.flatMap((owner) => owner.tasks.map((task): Line => ({ owner, task }))), list?.order);
  const lateOf = ({ owner, task: { item, due, person } }: Line): Cell => {
    const column = columnOfTask(owner.def, item, done);
    const late = due !== null && due < today && column !== 'done' && column !== null ? count(due, today, person, owner.project.id) : null;
    return { text: late ? lateBy('En retard', late) : '', typed: null };
  };
  const columns = list ? [...listColumns(list.columns, lines, done, sheet), { label: 'Retard', cell: lateOf }] : startColumns(done, lateOf);
  const read = taskTotals(owners);
  const foot = list?.totals ? [...list.columns.map(({ key }) => totalText(list.totals![key] ?? null, lines.map((l) => read(l, key)))), ''] : [];
  const cells = lines.map((l) => columns.map((c) => c.cell(l)));
  const tints = rowTints(lines.map((l) => l.task.item.id), colors);
  return {
    doc: {
      title: 'Tâches de tous les projets',
      subtitle: `Situation au ${formatDateFr(today)} — ${plural(lines.length, 'élément affiché', 'éléments affichés')}, ${plural(projects.length, 'projet', 'projets')}`,
      ...(tints ? { legend: tints.legend } : {}),
      orientation: 'landscape',
      footer,
      tables: [{ columns: columns.map((c) => c.label), rows: cells.map((r) => r.map((c) => c.text)), ...(tints ? { tints: tints.tints } : {}), ...(foot.some((t) => t !== '') ? { foot } : {}) }],
    },
    typed: { currency: '', tables: [cells.map((r) => r.map((c) => c.typed))] },
  };
}

interface Column {
  label: string;
  cell: (line: Line) => Cell;
}
const stateOf = (done: ReadonlySet<string>) => ({ owner, task: { item } }: Line) => cell(findState(findWorkflow(owner.def, item.typeKey), item.state)?.label ?? (done.has(item.id) ? 'Terminé' : null));
const startOf = ({ owner, task: { item } }: Line) => day(roleDate(findType(owner.def, item.typeKey), item.fields, 'start'));

/** Table de départ (D-636) : la même pour le Kanban, le calendrier et le planning communs. */
const startColumns = (done: ReadonlySet<string>, late: Column['cell']): Column[] => [
  { label: 'Projet', cell: ({ owner }) => cell(owner.project.name) },
  { label: 'Réf.', cell: ({ task }) => cell(task.item.ref) },
  { label: 'Titre', cell: ({ task }) => ({ text: task.item.title, typed: null }) },
  { label: 'Type', cell: ({ owner, task }) => cell(findType(owner.def, task.item.typeKey)?.label) },
  { label: 'Statut', cell: stateOf(done) },
  { label: 'Responsable', cell: ({ task }) => cell(task.person) },
  { label: 'Début', cell: startOf },
  { label: 'Échéance', cell: ({ task }) => day(task.due) },
  { label: 'Retard', cell: late },
];

/** Colonnes choisies à l'écran, chacune lue dans le champ de son projet (D-1169). Une information qu'un projet n'a pas reste sans valeur. */
function listColumns(chosen: readonly { key: string; label: string }[], lines: readonly Line[], done: ReadonlySet<string>, sheet: boolean): Column[] {
  const withProject = chosen.some((c) => c.key === 'project');
  const own: Record<string, Column['cell']> = {
    project: ({ owner }) => cell(owner.project.name),
    // Sans la colonne « Projet », « A-3 » ne dirait pas de quel projet.
    ref: ({ owner, task }) => cell(withProject ? codedRef({ projectCode: owner.project.code ?? undefined }, task.item.ref) : qualifiedRef(owner.project, task.item.ref)),
    title: ({ task }) => ({ text: task.item.title, typed: null }),
    state: stateOf(done),
    person: ({ task }) => cell(task.person),
    start: startOf,
    due: ({ task }) => day(task.due),
  };
  return chosen.map(({ key, label }) => {
    if (own[key]) return { label, cell: own[key] };
    const fieldOf = ({ owner, task }: Line): FieldDef | null => {
      const field = ownFields(owner.def, task.item.typeKey).get(key);
      return field ? shownField(owner.def, task.item.typeKey, field) : null;
    };
    // Des unités différentes dans une même colonne : chaque nombre garde la sienne, en texte.
    const units = new Set(lines.flatMap((l) => (typeof valueOf(l, fieldOf(l)) === 'number' ? unitOf(fieldOf(l)!) : [])));
    const numbers = sheet && units.size === 1;
    const unit = numbers ? [...units][0]! : '';
    return {
      label: unit ? `${label} (${unit})` : label,
      cell: (line) => {
        const field = fieldOf(line);
        const value = valueOf(line, field);
        if (field === null || value === null) return cell(null);
        if (typeof value === 'number') return cell(displayValue(field, value), numbers ? { kind: 'number', value } : null);
        return field.type === 'date' && typeof value === 'string' ? day(value) : cell(displayValue(field, value));
      },
    };
  });
}
const valueOf = ({ task }: Line, field: FieldDef | null): FieldValue | null => (field ? (task.item.fields[field.key] ?? null) : null);

/** Lignes dans l'ordre de l'écran ; celles qu'il ne cite pas restent à la fin. */
function inOrder(lines: readonly Line[], order: readonly string[] | undefined): readonly Line[] {
  if (!order) return lines;
  const byId = new Map(lines.map((l) => [l.task.item.id, l]));
  const cited = new Set(order);
  return [...[...cited].flatMap((id) => byId.get(id) ?? []), ...lines.filter((l) => !cited.has(l.task.item.id))];
}
