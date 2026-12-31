/** Ce que le calcul « chance de tenir la date » (D-1051) lit dans le planning montré : tâches, dépendances, risques ouverts, réglages gardés. Sans React. */
import type { Item, Link } from '../../../../core/contracts/entities';
import type { MethodDefinition } from '../../../../core/contracts/method';
import { isDone, progressOf } from '../../../../core/domain/actual-progress';
import { stateCategory } from '../../../../core/domain/method-model';
import type { WorkCalendar } from '../../../../core/domain/workdays';
import { pushTo } from '../../../../core/domain/grouping';
import { resolveRisksConfig } from '../../../../core/risks/config';
import { openDelays } from '../../../../core/risks/exposure';
import type { ChanceInput, ChanceRisk, ChanceTask } from '../../../../core/whatif/chance';
import type { ChanceContent } from '../../../../core/whatif/model';
import type { GanttModel } from '../gantt/gantt-model';

export interface ChanceSource {
  def: MethodDefinition;
  items: readonly Item[];
  model: Pick<GanttModel, 'cpmTasks' | 'cpmTreeLinks' | 'parentIds'>;
  calendar: WorkCalendar;
  calendarOf: (id: string) => WorkCalendar | null;
  /** Tous les liens du projet : ils disent quelles tâches un risque retarde. */
  links: readonly Pick<Link, 'fromId' | 'toId'>[];
  today: string;
}

export function chanceRisks(s: Pick<ChanceSource, 'def' | 'items' | 'links' | 'model'>): ChanceRisk[] {
  const { config } = resolveRisksConfig(s.def);
  const leaves = new Map(s.model.cpmTasks.map((t) => [t.id, t]));
  const kids = new Map<string, string[]>();
  for (const i of s.items) if (i.parentId) pushTo(kids, i.parentId, i.id);
  // Un risque lié à une tâche parente compte une fois, sur sa sous-tâche qui finit le plus tard.
  const leafOf = (id: string, seen = new Set<string>()): string | null => {
    if (!s.model.parentIds.has(id)) return leaves.has(id) ? id : null;
    if (seen.has(id)) return null;
    seen.add(id);
    const under = (kids.get(id) ?? []).flatMap((k) => leafOf(k, seen) ?? []);
    return under.sort((a, b) => (leaves.get(b)?.end ?? '').localeCompare(leaves.get(a)?.end ?? ''))[0] ?? null;
  };
  return openDelays(s.def, config, s.items).map((r) => {
    const linked = s.links.flatMap((l) => (l.fromId === r.id ? [l.toId] : l.toId === r.id ? [l.fromId] : []));
    return { ...r, taskIds: [...new Set(linked.flatMap((id) => leafOf(id) ?? []))] };
  });
}

export function chanceInput(s: ChanceSource, settings: Omit<ChanceContent, 'target'>, risks: readonly ChanceRisk[]): ChanceInput {
  const itemById = new Map(s.items.map((i) => [i.id, i]));
  const tasks = s.model.cpmTasks.flatMap((t): ChanceTask[] => {
    const item = itemById.get(t.id);
    if (!item || !t.start || !t.end || s.model.parentIds.has(t.id)) return [];
    const real = progressOf(item);
    const done = isDone(s.def, item) || real.actualEnd !== null;
    const started = real.actualStart !== null || real.percentComplete > 0 || stateCategory(s.def, item.typeKey, item.state) === 'active';
    const end = done ? (real.actualEnd ?? t.end) : t.end;
    const start = real.actualStart ?? t.start;
    return [
      {
        id: t.id,
        start: start <= end ? start : end,
        end,
        milestone: t.milestone === true,
        calendar: s.calendarOf(t.id),
        state: done ? 'done' : started ? 'started' : 'todo',
        progress: Math.min(1, real.percentComplete / 100),
        spread: settings.items[t.id] ?? settings.spread,
        // Une date réelle remplace la date prévue : la demi-journée prévue n'y dit plus rien.
        ...(t.halves ? { halves: { start: t.halves.start && start === t.start, end: t.halves.end && end === t.end } } : {}),
      },
    ];
  });
  return { tasks, links: s.model.cpmTreeLinks, risks: settings.risks ? risks : [], calendar: s.calendar, today: s.today };
}

/** Chance en mots : jamais une certitude que des tirages ne donnent pas. */
export function chanceText(chance: number): string {
  const n = Math.round(chance * 100);
  return n >= 100 || (n === 99 && chance > 0.99) ? 'plus de 99 %' : n <= 0 ? 'moins de 1 %' : `${n} %`;
}
