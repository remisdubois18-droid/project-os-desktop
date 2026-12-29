/** Fenêtres ouvertes depuis « … » dans le Gantt : imprimer (D-943) et vérifier le planning (D-944), sur les données que la vue a déjà lues. */
import type { Item } from '../../../../core/contracts/entities';
import type { ViewDef } from '../../../../core/contracts/method';
import type { CriticalPathResult } from '../../../../core/domain/critical-path';
import { checkPlan } from '../../../../core/domain/plan-check';
import type { TimelinePrintLevel } from '../../../../core/documents/timeline-print';
import type { WorkCalendar } from '../../../../core/domain/workdays';
import type { ProjectContext } from '../../types';
import type { GanttModel, GanttRow } from '../gantt/gantt-model';
import { GanttPrintDialog } from './GanttPrintDialog';
import { PlanCheckDialog } from './PlanCheckDialog';

export type PlanTool = 'print' | 'check';

export interface PlanToolsProps {
  tool: PlanTool;
  ctx: ProjectContext;
  view: ViewDef;
  items: readonly Item[];
  rows: readonly GanttRow[];
  model: GanttModel;
  cpm: CriticalPathResult;
  level: TimelinePrintLevel;
  reference: { id: string; name: string } | null;
  calendarOf: (id: string) => WorkCalendar | null;
  refOf: (id: string) => string;
  today: string;
  onClose: () => void;
}

export function PlanTools({ tool, ctx, view, items, rows, model, cpm, level, reference, calendarOf, refOf, today, onClose }: PlanToolsProps) {
  const unread = cpm.status === 'no_calendar';
  if (tool === 'print') {
    const critical = new Set(cpm.tasks.flatMap((t) => (t.critical ? [t.id] : [])));
    return (
      <GanttPrintDialog
        screen={{ projectId: ctx.project.id, projectName: ctx.project.name, viewKey: view.key, level, rowIds: rows.map((r) => r.id), criticalIds: unread ? null : rows.flatMap((r) => (critical.has(r.id) ? [r.id] : [])), reference, undated: model.unplanned.length }}
        onClose={onClose}
      />
    );
  }
  return (
    <PlanCheckDialog
      findings={checkPlan({ def: ctx.method.definition, items, tasks: model.cpmTasks, parentIds: model.parentIds, links: model.cpmLinks, treeLinks: model.cpmTreeLinks, cpm, calendarOf, refOf, today })}
      unread={unread}
      itemOf={(id) => items.find((i) => i.id === id)}
      onOpen={(id) => {
        onClose();
        ctx.openItem(id);
      }}
      onClose={onClose}
    />
  );
}
