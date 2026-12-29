/**
 * Lissage entre projets (D-1052, UC-18, UC-21) : les reports qui font tenir une personne dans sa capacité, tous projets réunis. Noyau pur, qui n'écrit rien :
 * la règle est celle du lissage d'un projet (`proposeLeveling`), appliquée à la charge partagée ; la simulation d'un arbitrage montre et applique la réponse.
 */
import type { WorkloadSummary } from '../contracts/api/finance';
import type { SharedLeveling, SharedWorkload } from '../contracts/api/portfolio';
import { isMilestoneType } from '../domain/link-timing';
import { workloadDaysResolver } from '../finance';
import { LEVEL_HORIZON, levelTasksOf, proposeLeveling, type LevelProposal, type LevelTask } from '../leveling/leveling';
import { personResolver } from '../people';
import { financeStateOf } from './workload';
import { workloadPersonOf, type WorkloadScenarioBase } from './workload-scenario';

/** Au plus autant de reports qu'un scénario peut en porter. */
const MOVES_MAX = 20;

export function levelShared(base: WorkloadScenarioBase, request: { resource: string; unit: string }, shared: SharedWorkload): SharedLeveling {
  const people = personResolver(base.people ?? null);
  const who = people.canonical(request.resource.trim());
  const group = shared.groups.find((g) => g.unit === request.unit.trim());
  const row = group?.resources.find((r) => r.resource === who);
  if (!group || !row) return { within: [], beyond: [], overloads: { before: 0, left: 0 } };
  const days = workloadDaysResolver(base.days, people);
  const team = days(null).calendar;
  // Les projets où la personne n'a rien ne bougent pas : seule leur charge compte, déjà dans la charge partagée.
  const mine = new Set(row.byProject.map((p) => p.projectId));
  const tasks: LevelTask[] = [];
  const ends = new Map<string, string | null>();
  for (const input of base.projects) {
    if (!mine.has(input.project.id)) continue;
    const own = levelTasksOf(
      input.def,
      input.items,
      financeStateOf(input.def).config?.workload,
      (key) => isMilestoneType(input.def, key),
      (item) => {
        const person = workloadPersonOf(input.def, item);
        return (person ? days(people.canonical(person)).calendar : null) ?? team;
      },
    );
    const end = own.reduce<string | null>((m, t) => (t.category !== 'cancelled' && !t.parent && t.end !== null && (m === null || t.end > m) ? t.end : m), null);
    for (const t of own) {
      ends.set(t.id, end);
      // La marge se compte jusqu'à la fin de son projet, pas jusqu'à celle du plus long.
      const limit = [t.deadline, end].filter((d): d is string => !!d).sort()[0];
      tasks.push({ ...t, ...(limit ? { deadline: limit } : {}) });
    }
  }
  const known = new Set(tasks.map((t) => t.id));
  // Un lien vers un projet laissé de côté compte comme un lien vers un autre projet : jamais suivi, et refusé s'il ne tenait plus.
  const links = (base.links ?? []).filter((l) => known.has(l.pred) || known.has(l.succ)).map((l) => (known.has(l.pred) && known.has(l.succ) ? l : { ...l, external: true }));
  const workload: WorkloadSummary = { configured: true, issues: [], unit: group.unit, period: shared.period, periods: group.periods, resources: group.resources as WorkloadSummary['resources'], unscheduled: [], explanations: [], alerts: [], ignoredCapacities: [] };
  const r = proposeLeveling({ workload, tasks, links, calendar: team, days, today: base.asOf, max: MOVES_MAX, horizon: LEVEL_HORIZON, only: who, finishOf: (id) => ends.get(id) ?? null });
  const before = row.cells.filter((c) => c.overload).length;
  if (r.status !== 'ok') return { within: [], beyond: [], overloads: { before, left: before } };
  const change = (p: LevelProposal): SharedLeveling['within'][number] => ({ kind: 'postpone', itemId: p.id, workdays: p.days });
  const within = r.proposals.filter((p) => p.margin !== 'end');
  const beyond = within.length < r.proposals.length ? r.proposals : [];
  return { within: within.map(change), beyond: beyond.map(change), overloads: { before, left: r.remaining.filter((o) => o.resource === who).length } };
}
