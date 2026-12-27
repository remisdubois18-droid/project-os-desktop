/** Risques et problèmes de tous les projets → document imprimable (D-638), dans l'ordre de l'écran. Fonction pure. */
import type { Project } from '../contracts/entities';
import { formatDateFr } from '../domain/dates';
import { calendarLate, lateBy, type LateCounter } from '../domain/late-days';
import { plural } from '../domain/text';
import { kindOfRisk, type RiskLine } from '../raid/all-projects';
import { NO_VALUE } from './dashboard-print';
import type { PrintDocument } from './print-html';
import type { PrintWorkbookTyped } from './print-workbook';

export interface RisksPrintLine {
  project: Pick<Project, 'id' | 'name'>;
  line: RiskLine;
}

export function risksPrintDocument({ lines, today, count = calendarLate, footer }: { lines: readonly RisksPrintLine[]; today: string; count?: LateCounter; footer: string }): { doc: PrintDocument; typed: PrintWorkbookTyped } {
  return {
    doc: {
      title: 'Risques et problèmes de tous les projets',
      subtitle: `Situation au ${formatDateFr(today)} — ${plural(lines.length, 'ligne affichée', 'lignes affichées')}, ${plural(new Set(lines.map((l) => l.project.id)).size, 'projet', 'projets')}`,
      orientation: 'landscape',
      footer,
      tables: [
        {
          columns: ['Projet', 'Réf.', 'Titre', 'Nature', 'Niveau', 'Statut', 'Responsable', 'Échéance', 'Retard'],
          rows: lines.map(({ project, line: l }) => [
            project.name,
            l.ref,
            l.title,
            kindOfRisk(l),
            l.level?.label ?? NO_VALUE,
            l.stateLabel ?? NO_VALUE,
            l.assignee ?? NO_VALUE,
            l.date ? formatDateFr(l.date) : NO_VALUE,
            l.open && l.date !== null && l.date < today ? lateBy('En retard', count(l.date, today, l.assignee, project.id)) : '',
          ]),
        },
      ],
    },
    typed: { currency: '', tables: [lines.map(({ line: l }) => [null, null, null, null, null, null, null, l.date ? { kind: 'date', value: l.date } : null, null])] },
  };
}
