/**
 * Lecture d'un glissement inter-projets (mandat D-288, tranche l4-4 ; situation 10), sans React. Les lectures sont **injectées** (`SlipReads`) :
 * l'écran les branche sur l'application (`screenSlipReads`), les essais sur un serveur réel ou sur des réponses écrites. Aucune écriture.
 *
 * De proche en proche, par les liens entrants : le projet de l'élément de départ est lu (fiche et méthode, éléments, dépendances **avec les liens
 * entrants** d'autres projets, jours de l'équipe et des personnes) ; chaque projet qui tient un lien vers un élément atteint depuis le départ est lu
 * à son tour. Bornes : `SLIP_MAX_PROJECTS` projets lus, et plus de lecture de projet nouveau quand plus de `SHIFT_MAX` éléments sont atteints ;
 * la borne atteinte est dite. Un projet que le compte ne lit pas n'est pas appelé (droit lu sans trace, `callIfAllowed`) et n'est **jamais nommé** ;
 * un projet dont la lecture échoue est compté, jamais nommé.
 *
 * Jours de chaque élément : ceux d'une ligne du Gantt (`rowDaysOf` : personne responsable si le compte lit ses jours, sinon l'équipe du projet avec la
 * mention ; jours de l'équipe non lus : aucun jour, jamais de repli). Le calcul est celui du noyau (`simulateDependencySlip`), la charge portée est
 * lue dans la charge partagée d'aujourd'hui (`portfolio.workload` sans scénario) par `slipCarriedLoad` : l'écran ne compte rien.
 *
 * Tranche l4-4b (S10-b) : la charge **après** le glissement est lue par `portfolio.workload` avec un scénario `slip` aux dates du plan
 * (`slipScenarioRequests`), une demande par unité, pour la personne qui porte le plus des éléments déplacés. Lecture non rendue ou en échec : dite.
 */
import type { SharedWorkload, WorkloadScenarioRequest, WorkloadScenarioResult } from '../../../core/contracts/api/portfolio';
import type { Item, Link, Project } from '../../../core/contracts/entities';
import type { MethodDefinition } from '../../../core/contracts/method';
import type { DueDaysOf } from '../../../core/domain/automation-steps';
import { SHIFT_MAX } from '../../../core/domain/successor-shift';
import type { ResolvedCalendar } from '../../../core/domain/workcal-resolve';
import { DEPENDENCY_KIND } from '../../../core/portfolio/dependencies';
import {
  SLIP_MAX_DAYS,
  SLIP_MAX_PROJECTS,
  SLIP_MIN_DAYS,
  simulateDependencySlip,
  slipCarriedLoad,
  slipScenarioRequests,
  type SlipCarriedLoad,
  type SlipDays,
  type SlipLinkInput,
  type SlipProjectInput,
  type SlipResult,
} from '../../../core/portfolio/dependency-slip';
import { assigneeOf } from '../../../core/reminders/compute';
import { callIfAllowed } from '../../components/permissions';
import { rowDaysOf } from '../projects/gantt/gantt-row-days';
import { loadDueDays } from '../projects/views/use-automations';
import { readScreenScope } from '../projects/views/use-current-person';
import { loadTeamCalendar } from '../projects/views/use-plan-days';

/** Lectures d'une simulation. `null` : non lue (droit absent, rien d'appelé) ; une exception : lecture en échec. */
export interface SlipReads {
  project(projectId: string): Promise<{ project: Project; def: MethodDefinition } | null>;
  items(projectId: string): Promise<Item[] | null>;
  /** Dépendances du projet et liens entrants d'autres projets vers ses éléments. */
  links(projectId: string): Promise<Link[] | null>;
  /** Jours de l'équipe pour ce projet (`loadTeamCalendar`) ; `null` : non lus. */
  team(projectId: string): Promise<Pick<ResolvedCalendar, 'calendar' | 'origin'> | null>;
  /** Jours des personnes (`loadDueDays`). */
  people(projectId: string): Promise<DueDaysOf | null>;
  /** Charge partagée d'aujourd'hui, sans scénario ; `null` : non lue. */
  workload(): Promise<SharedWorkload | null>;
  /**
   * Tranche l4-4b : charge partagée avec la simulation `request` (changement `slip` aux dates du plan) ; `null` : non lue (droit absent). Une
   * réponse sans `scenario` : simulation non rendue pour ce compte (lecteur partiel, filtre d'accès).
   */
  workloadAfter(request: WorkloadScenarioRequest): Promise<SharedWorkload | null>;
}

/** Lectures de l'écran : droits lus sans trace (`callIfAllowed`), jours lus comme le Gantt (`loadTeamCalendar`, `loadDueDays`). */
export function screenSlipReads(today: string): SlipReads {
  let me: Promise<string> | null = null;
  const who = () => (me ??= readScreenScope().then((s) => s.me ?? ''));
  return {
    project: async (id) => {
      const d = await callIfAllowed('projects.get', { id }, id);
      return d ? { project: d.project, def: d.method.definition } : null;
    },
    items: (id) => callIfAllowed('items.list', { projectId: id, includeDeleted: true }, id),
    links: (id) => callIfAllowed('links.list', { projectId: id, kind: DEPENDENCY_KIND, includeIncoming: true }, id),
    team: (id) => loadTeamCalendar(id),
    people: async (id) => loadDueDays(await who(), today, id),
    workload: () => callIfAllowed('portfolio.workload', { period: 'week' }),
    workloadAfter: (scenario) => callIfAllowed('portfolio.workload', { period: 'week', scenario }),
  };
}

/** Nombre de jours saisi : entier de 1 à 130 ; `null` sinon (l'écran le dit et ne lance rien). */
export function parseSlipDays(text: string): number | null {
  const t = text.trim();
  if (!/^\d{1,3}$/.test(t)) return null;
  const n = Number(t);
  return n >= SLIP_MIN_DAYS && n <= SLIP_MAX_DAYS ? n : null;
}

/**
 * Tranche l4-4b : charge après le glissement pour une unité et sa personne visée — la comparaison du moteur (`ok`), une lecture non rendue pour ce
 * compte (`hidden` : droit absent ou lecteur partiel, aucun scénario rendu), ou une lecture en échec (`failed`).
 */
export type SlipLoadAfter =
  | { unit: string; resource: string; state: 'ok'; result: WorkloadScenarioResult }
  | { unit: string; resource: string; state: 'hidden' | 'failed' };

export type SlipOutcome =
  /**
   * `after` : une entrée par unité (tranche l4-4b) ; `null` : charge partagée d'aujourd'hui non lue (droit), `'failed'` : sa lecture a échoué ;
   * dans ces deux cas, aucune demande n'est faite.
   */
  | { kind: 'ok'; result: SlipResult; load: SlipCarriedLoad[] | null; after: SlipLoadAfter[] | 'failed' | null; projectsRead: number }
  /** Le projet de l'élément de départ n'a pas pu être lu (échec, pas un refus de droit). */
  | { kind: 'failed' };

type Capped = 'projects' | 'items' | null;

interface Gathered {
  projects: SlipProjectInput[];
  links: SlipLinkInput[];
  failed: number;
  capped: Capped;
}

/** Lit un projet : `null` s'il n'est pas lu (droit) ; lève si une lecture échoue. */
async function readProject(reads: SlipReads, projectId: string): Promise<{ input: SlipProjectInput; links: Link[] } | null> {
  const detail = await reads.project(projectId);
  if (!detail) return null;
  const items = (await reads.items(projectId)) ?? [];
  const links = ((await reads.links(projectId)) ?? []).filter((l) => l.kind === DEPENDENCY_KIND);
  const team = await reads.team(projectId);
  let days: Map<string, SlipDays> | null = null;
  if (team) {
    const people = await reads.people(projectId);
    days = new Map();
    for (const item of items) {
      const row = rowDaysOf(assigneeOf(detail.def, item), people, team);
      if (row.calendar) days.set(item.id, { calendar: row.calendar, mention: row.mention });
    }
  }
  return { input: { project: detail.project, def: detail.def, items, days }, links };
}

/** De proche en proche : le projet de départ, puis chaque projet qui tient un lien vers un élément atteint depuis le départ. */
async function gather(reads: SlipReads, startProjectId: string, startId: string): Promise<Gathered | null> {
  const projects: SlipProjectInput[] = [];
  const links = new Map<string, Link>();
  const attempted = new Set<string>();
  const queue = [startProjectId];
  let failed = 0;
  let capped: Capped = null;
  while (queue.length > 0) {
    const projectId = queue.shift()!;
    if (attempted.has(projectId)) continue;
    if (attempted.size >= SLIP_MAX_PROJECTS) {
      capped = 'projects';
      break;
    }
    attempted.add(projectId);
    let read: Awaited<ReturnType<typeof readProject>>;
    try {
      read = await readProject(reads, projectId);
    } catch {
      if (projectId === startProjectId) return null;
      failed += 1;
      continue;
    }
    if (!read) continue;
    projects.push(read.input);
    for (const l of read.links) if (!links.has(l.id)) links.set(l.id, l);
    // Éléments atteints depuis le départ par les liens connus (amont → aval) ; un aval hors des projets lus mène au projet qui tient son lien.
    const reach = new Set([startId]);
    let grew = true;
    while (grew) {
      grew = false;
      for (const l of links.values()) {
        if (!reach.has(l.toId) || reach.has(l.fromId)) continue;
        reach.add(l.fromId);
        grew = true;
      }
    }
    if (reach.size > SHIFT_MAX + 1) {
      capped = 'items';
      break;
    }
    const held = new Set(projects.flatMap((p) => p.items.map((i) => i.id)));
    for (const l of links.values()) {
      if (reach.has(l.toId) && !held.has(l.fromId) && !attempted.has(l.projectId) && !queue.includes(l.projectId)) queue.push(l.projectId);
    }
  }
  const slipLinks: SlipLinkInput[] = [...links.values()].map((l) => ({
    id: l.id,
    projectId: l.projectId,
    pred: l.toId,
    succ: l.fromId,
    ...(l.dependencyType ? { type: l.dependencyType } : {}),
    ...(l.lagDays ? { lag: l.lagDays } : {}),
    createdAt: l.createdAt,
    createdBy: l.createdBy,
  }));
  return { projects, links: slipLinks, failed, capped };
}

/**
 * Lit puis simule le glissement de `itemId` (projet `projectId`) de `workdays` jours de travail. Ne lève jamais : un échec de lecture du projet de
 * départ rend `failed` ; tout autre échec est compté et dit par la simulation.
 */
export async function loadDependencySlip(reads: SlipReads, a: { projectId: string; itemId: string; workdays: number }): Promise<SlipOutcome> {
  let g: Gathered | null;
  try {
    g = await gather(reads, a.projectId, a.itemId);
  } catch {
    g = null;
  }
  if (!g) return { kind: 'failed' };
  const result = simulateDependencySlip({ startId: a.itemId, workdays: a.workdays, projects: g.projects, links: g.links, failedProjects: g.failed, capped: g.capped });
  let load: SlipCarriedLoad[] | null = null;
  let after: SlipLoadAfter[] | 'failed' | null = null;
  if (result.status === 'ok') {
    let w: SharedWorkload | null = null;
    try {
      w = await reads.workload();
    } catch {
      w = null;
      after = 'failed';
    }
    if (w) {
      const moved = new Set([result.start.itemId, ...result.projects.flatMap((p) => p.moves.map((m) => m.itemId))]);
      load = slipCarriedLoad(w, moved);
      // Tranche l4-4b : une demande par unité, aux dates du plan (`slipScenarioRequests`) ; l'écran ne compte rien.
      after = [];
      for (const request of slipScenarioRequests(result, w, g.projects)) {
        const head = { unit: request.unit, resource: request.resource };
        try {
          const res = await reads.workloadAfter(request);
          after.push(res?.scenario ? { ...head, state: 'ok', result: res.scenario } : { ...head, state: 'hidden' });
        } catch {
          after.push({ ...head, state: 'failed' });
        }
      }
    }
  }
  return { kind: 'ok', result, load, after, projectsRead: g.projects.length };
}
