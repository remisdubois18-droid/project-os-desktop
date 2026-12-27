/** Tâches de tous les projets → document imprimable (D-636) : une table, projet par projet, dans l'ordre de l'écran. Fonction pure. */
import type { Item, Project } from '../contracts/entities';
import type { MethodDefinition } from '../contracts/method';
import { columnOfTask, taskDue, taskPerson } from '../domain/all-tasks';
import { formatDateFr } from '../domain/dates';
import { calendarLate, lateBy, type LateCounter } from '../domain/late-days';
import { findState, findType, findWorkflow, roleDate } from '../domain/method-model';
import { plural } from '../domain/text';
import { NO_VALUE } from './dashboard-print';
import type { PrintDocument } from './print-html';
import type { PrintWorkbookCell, PrintWorkbookTyped } from './print-workbook';

export interface TasksPrintProject {
  project: Pick<Project, 'id' | 'name' | 'code'>;
  def: MethodDefinition;
  items: readonly Item[];
  /** Cartes sans statuts dont la case « Terminé » est cochée. */
  done: ReadonlySet<string>;
}

export function tasksPrintDocument({ projects, today, count = calendarLate, footer }: { projects: readonly TasksPrintProject[]; today: string; count?: LateCounter; footer: string }): { doc: PrintDocument; typed: PrintWorkbookTyped } {
  const lines = projects.flatMap(({ project, def, items, done }) =>
    items.map((i) => {
      const type = findType(def, i.typeKey);
      const start = roleDate(type, i.fields, 'start');
      const due = taskDue(def, i);
      const person = taskPerson(def, i);
      const column = columnOfTask(def, i, done);
      const late = due !== null && due < today && column !== 'done' && column !== null ? count(due, today, person, project.id) : null;
      const state = findState(findWorkflow(def, i.typeKey), i.state)?.label ?? (done.has(i.id) ? 'Terminé' : NO_VALUE);
      return {
        row: [project.name, i.ref, i.title, type?.label ?? NO_VALUE, state, person ?? NO_VALUE, start ? formatDateFr(start) : NO_VALUE, due ? formatDateFr(due) : NO_VALUE, late ? lateBy('En retard', late) : ''],
        typed: [null, null, null, null, null, null, date(start), date(due), null],
      };
    }),
  );
  return {
    doc: {
      title: 'Tâches de tous les projets',
      subtitle: `Situation au ${formatDateFr(today)} — ${plural(lines.length, 'élément affiché', 'éléments affichés')}, ${plural(projects.length, 'projet', 'projets')}`,
      orientation: 'landscape',
      footer,
      tables: [{ columns: ['Projet', 'Réf.', 'Titre', 'Type', 'Statut', 'Responsable', 'Début', 'Échéance', 'Retard'], rows: lines.map((l) => l.row) }],
    },
    typed: { currency: '', tables: [lines.map((l) => l.typed)] },
  };
}

const date = (value: string | null): PrintWorkbookCell | null => (value ? { kind: 'date', value } : null);
