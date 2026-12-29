/** Fenêtres ouvertes depuis « … » dans le Gantt : imprimer (D-943), vérifier le planning (D-944), chance de tenir la date (D-1051), jalons qui glissent (D-1053), sur les données que la vue a déjà lues. */
import type { Item } from '../../../../core/contracts/entities';
import type { ViewDef } from '../../../../core/contracts/method';
import type { CriticalPathResult } from '../../../../core/domain/critical-path';
import { checkPlan } from '../../../../core/domain/plan-check';
import type { TimelinePrintLevel } from '../../../../core/documents/timeline-print';
import type { WorkCalendar } from '../../../../core/domain/workdays';
import type { ProjectContext } from '../../types';
import type { GanttModel, GanttRow } from '../gantt/gantt-model';
import { GanttPrintDialog } from './GanttPrintDialog';
import { PlanChanceDialog } from './PlanChanceDialog';
import { PlanCheckDialog } from './PlanCheckDialog';
import { PlanTrendDialog } from './PlanTrendDialog';

export type PlanTool = 'print' | 'check' | 'chance' | 'trend';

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
  /** Jours de l'équipe ; `null` : non lus. */
  calendar: WorkCalendar | null;
  calendarOf: (id: string) => WorkCalendar | null;
  refOf: (id: string) => string;
  today: string;
  onClose: () => void;
}

export function PlanTools({ tool, ctx, view, items, rows, model, cpm, level, reference, calendar, calendarOf, refOf, today, onClose }: PlanToolsProps) {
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
  const open = (id: string) => {
    onClose();
    ctx.openItem(id);
  };
  const itemOf = (id: string) => ctx.items.find((i) => i.id === id);
  if (tool === 'chance') return <PlanChanceDialog {...{ ctx, model, calendar, calendarOf, today, itemOf, onClose }} def={ctx.method.definition} items={ctx.items} finish={cpm.finish} onOpen={open} />;
  if (tool === 'trend') return <PlanTrendDialog ctx={ctx} onOpen={open} onClose={onClose} />;
  return (
    <PlanCheckDialog
      findings={checkPlan({ def: ctx.method.definition, items, tasks: model.cpmTasks, parentIds: model.parentIds, links: model.cpmLinks, cpm, calendarOf, refOf, today })}
      unread={unread}
      itemOf={itemOf}
      onOpen={open}
      onClose={onClose}
    />
  );
}
