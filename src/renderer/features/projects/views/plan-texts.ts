/** Texte des colonnes du planning qui se lisent (D-941), pour une ligne : une information absente laisse la case vide. */
import type { Item } from '../../../../core/contracts/entities';
import type { MethodDefinition } from '../../../../core/contracts/method';
import type { ScheduledTask } from '../../../../core/domain/critical-path';
import { formatDateFr } from '../../../../core/domain/dates';
import type { ItemNames } from '../../../../core/domain/fields';
import { schedulingOf } from '../../../../core/domain/task-constraint';
import { decimalText } from '../../../../core/domain/text';
import { viewCellText } from '../../../../core/domain/view-table';
import { constraintText } from '../scheduling-text';
import { fieldOfColumn, type PlanReadColumn } from './plan-columns';

export interface PlanTextRow {
  def: MethodDefinition;
  item: Item | undefined;
  /** Jalon d'étape : ses dates seulement. */
  phase: boolean;
  names: ItemNames;
  scheduled: ScheduledTask | undefined;
  preds: readonly string[];
  actual: { actualStart: string | null; actualEnd: string | null } | undefined;
  reference: { start: string; end: string; gap: string } | null;
}

export function planTexts(columns: readonly string[], row: PlanTextRow): Record<string, string> {
  const { item, scheduled: s, reference } = row;
  const { constraint, deadline } = schedulingOf(item ?? {});
  const texts: Record<PlanReadColumn, () => string> = {
    state: () => (item ? viewCellText(row.def, item, 'state', null) : ''),
    totalFloat: () => (s ? `${decimalText(s.totalFloat)} j` : ''),
    freeFloat: () => (s ? `${decimalText(s.freeFloat)} j` : ''),
    critical: () => (s?.critical ? 'oui' : ''),
    preds: () => row.preds.join(', '),
    deadline: () => formatDateFr(deadline),
    constraint: () => (constraint ? constraintText(constraint) : ''),
    actualStart: () => formatDateFr(row.actual?.actualStart ?? null),
    actualEnd: () => formatDateFr(row.actual?.actualEnd ?? null),
    refStart: () => reference?.start ?? '',
    refEnd: () => reference?.end ?? '',
    refGap: () => reference?.gap ?? '',
  };
  return Object.fromEntries(
    columns.flatMap((key) => {
      const field = fieldOfColumn(key);
      if (field !== null) return [[key, item ? viewCellText(row.def, item, field, null, row.names) : '']];
      return Object.hasOwn(texts, key) ? [[key, row.phase ? '' : texts[key as PlanReadColumn]()]] : [];
    }),
  );
}
