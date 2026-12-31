/**
 * Dépendances entre objets, y compris entre projets (UC-21) : lecture des liens `depends_on` du noyau
 * (`fromId` dépend de `toId`) et détection des conflits, chacun expliqué. Aucune règle propre à une organisation :
 * les dates sont lues par les rôles du type (`start`, `due`, à défaut `date`), les états par leur catégorie.
 * Un conflit ne concerne qu'un élément aval encore ouvert : une fois l'aval terminé ou annulé, il n'y a plus rien
 * à arbitrer. Fonctions pures : la date du jour est un paramètre.
 *
 * Conflit de dates d'un lien « fin → début, 0 jour » (MANDAT-AUTONOMIE, lot 1, tranche L1-A) : **la règle du Gantt**, `dependencyGap`
 * (`link-timing.ts`), sur la période que le Gantt lit (`planningSpan`, jalon par `isMilestoneType`) et sur les jours de travail du lien (ceux du
 * responsable de l'amont, sinon de son équipe ; ceux que porte le prêt pour un projet porté : `EdgeContext.calendarOf`). Dates comprises : l'aval doit commencer le premier
 * jour de travail après la fin de l'amont ; l'aval qui commence le jour où l'amont finit a 1 jour de travail de retard, comme au Gantt. Avant : une
 * comparaison de dates civiles (« échéance de l'amont postérieure au début de l'aval »), qui ne voyait ni ce jour ni les jours chômés.
 *
 * Un élément découpé en sous-éléments a leurs dates, comme au Gantt (D-1466) : `EdgeContext.spansOf`. Ses dates propres ne disent plus rien ici.
 */
import { codedRef, withProjectCode } from '../domain/qualified-ref';
import type { Item, Link, LinkEnd, Project } from '../contracts/entities';
import type { MethodDefinition } from '../contracts/method';
import type { DependencyConflict, DependencyConflictKind, DependencyEdge, DependencyEnd } from '../contracts/api/portfolio';
import { formatDateFr } from '../domain/dates';
import { halvesOf } from '../domain/day-halves';
import { plural } from '../domain/text';
import { dependencyGap, isDefaultTiming, isMilestoneType, succSide, type TimedTask } from '../domain/link-timing';
import { findState, findType, findWorkflow, roleDate } from '../domain/method-model';
import { calendarFor } from '../domain/workcal-resolve';
import type { ShownSpans } from '../domain/wbs-rollup';
import { planningSpan } from '../domain/workday-spans';
import type { WorkCalendar } from '../domain/workdays';

export const DEPENDENCY_KIND = 'depends_on';

/**
 * Mention d'une extrémité de remplacement ou réduite : charge servie par le lien quand l'objet cible est absent
 * de la copie détenue sur ce poste.
 */
export const REPLACEMENT_END_LABEL = 'non consultable ici';

/** Extrémité d'une dépendance, décrite selon la méthode de son projet. `spans` : périodes montrées de son projet (un élément découpé). */
export function dependencyEnd(item: Item, def: MethodDefinition, project: Project, spans?: ShownSpans | null): DependencyEnd {
  const bar = spans?.rolled(item) ?? null;
  const type = findType(def, item.typeKey);
  const state = findState(findWorkflow(def, item.typeKey), item.state);
  return {
    itemId: item.id,
    ref: item.ref,
    title: item.title,
    deleted: !!item.deletedAt,
    typeLabel: type?.label ?? item.typeKey,
    stateLabel: state?.label ?? null,
    category: state?.category ?? null,
    start: bar ? bar.start : roleDate(findType(def, item.typeKey), item.fields, 'start'),
    due: bar ? bar.end : roleDate(findType(def, item.typeKey), item.fields, 'due', 'date'),
    ...(bar ? { fromSubItems: true as const } : {}),
    projectId: project.id,
    projectName: project.name,
    ...withProjectCode(project),
    projectStatus: project.status,
    nature: 'real',
  };
}

/** Nom de projet neutre d'une extrémité de remplacement (son projet n'est pas dans cet espace). */
const REPLACEMENT_PROJECT_LABEL = 'projet non accessible';

/**
 * Extrémité de remplacement (lot L5-4, arbitrage REP-20261009-1030 §1-3) : la charge D8 servie par le lien
 * (`link_ends`, lue en base — ligne présente et objet absent d'`items`, même condition que `isReplacementEnd`,
 * MC108) et rien d'autre — référence, titre, état, catégorie, « supprimé » ; jamais de nom ni de statut de projet,
 * de type ni de dates (champs neutres). Non ouvrable à l'écran : `nature: 'replacement'` le dit aux affichages.
 */
export function replacementEnd(end: LinkEnd): DependencyEnd {
  return {
    itemId: end.itemId,
    ref: end.ref,
    title: end.title,
    deleted: end.deleted,
    typeLabel: '',
    stateLabel: end.stateLabel,
    category: end.category,
    start: null,
    due: null,
    projectId: end.projectId,
    projectName: REPLACEMENT_PROJECT_LABEL,
    projectStatus: 'active',
    nature: 'replacement',
  };
}

const isOpen = (e: DependencyEnd) => e.category === 'todo' || e.category === 'active' || e.category === null;
// Une extrémité de remplacement n'a pas de projet à nommer : la charge D8 est sa seule donnée (rien au-delà, §5).
const name = (e: DependencyEnd, other: DependencyEnd) =>
  `${e.projectId !== other.projectId ? codedRef(e, e.ref) : e.ref} « ${e.title} »${e.nature === 'replacement' ? ` (${REPLACEMENT_END_LABEL})` : e.projectId !== other.projectId ? ` (projet ${e.projectName})` : ''}`;

/**
 * Dates d'une dépendance « fin → début, 0 jour » vues par la règle du Gantt : période de l'amont et de l'aval (celle du Gantt, `timedTaskOf` ;
 * `null` : sans date) et jours de travail du lien — ceux de l'amont (`linkCalendar`) ; `null` : jours illisibles, dates non comparées.
 */
export interface DependencyDates {
  up: TimedTask | null;
  down: TimedTask | null;
  calendar: WorkCalendar | null;
}

let departure: WorkCalendar | null = null;
/** Jours de départ du produit (rien de réglé : lundi à vendredi), ceux de `calendarFor` sans aucun calendrier. */
function departureCalendar(): WorkCalendar {
  departure ??= calendarFor(null, { team: null, people: [], project: null }).calendar;
  return departure;
}

/**
 * Période d'un élément telle que le Gantt la lit (`planningSpan`, jalon au soir de sa date) ; `null` sans date. `spans` : périodes montrées de son
 * projet ; un élément découpé prend la barre de ses sous-éléments. Sans elles, l'appelant tient lui-même les barres (`shiftTree`).
 */
export function timedTaskOf(item: Item, def: MethodDefinition, spans?: ShownSpans | null): TimedTask | null {
  const bar = spans?.rolled(item);
  if (bar) {
    const halves = spans!.halves(item);
    return { ...bar, milestone: false, ...(halves ? { halves } : {}) };
  }
  const span = planningSpan(def, item);
  if (!span) return null;
  const milestone = isMilestoneType(def, item.typeKey);
  const halves = halvesOf(item);
  return { start: milestone ? span.end : span.start, end: span.end, milestone, ...(halves ? { halves } : {}) };
}

/** Période déduite des seules dates d'une extrémité (lecture sans élément : extrémité rendue, appel direct) : `planningSpan` sur début et échéance. */
function timedFromEnd(e: DependencyEnd): TimedTask | null {
  const start = e.start ?? e.due;
  const end = e.due ?? e.start;
  if (!start || !end) return null;
  return start <= end ? { start, end, milestone: false } : { start: end, end: start, milestone: false };
}

const workdays = (n: number) => plural(n, 'jour de travail', 'jours de travail');

/** Conflit de dates par la règle du Gantt (`dependencyGap`), ou `null`. Textes d'avant gardés quand ils restent exacts. */
function dateConflict(downstream: DependencyEnd, upstream: DependencyEnd, dates: DependencyDates, up: string, down: string): DependencyConflict | null {
  const { up: p, down: s, calendar } = dates;
  if (!p || !s || !calendar) return null;
  const gap = dependencyGap({}, p, calendar, s, calendar);
  if (gap === null || gap >= 0) return null;
  const late = workdays(-gap);
  const side = succSide('fs', s);
  const sDay = side === 'start' ? s.start : s.end;
  const kind: DependencyConflictKind = side === 'start' && downstream.start ? 'upstream_after_start' : 'upstream_after_due';
  const [pd, sd] = [formatDateFr(p.end), formatDateFr(sDay)];
  if (p.end > sDay && upstream.due === p.end && !upstream.fromSubItems) {
    // Textes d'avant (échéance de l'amont après le début, ou l'échéance, de l'aval), inchangés.
    if (kind === 'upstream_after_start' && downstream.start === sDay) return { kind, message: `L’échéance de ${up} (${pd}) dépasse le début de ${down}, qui l’attend (${sd}).` };
    if (kind === 'upstream_after_due' && downstream.due === sDay) return { kind, message: `L’échéance de ${up} (${pd}) dépasse l’échéance de ${down}, qui l’attend (${sd}).` };
  }
  if (p.end === sDay) {
    return kind === 'upstream_after_start'
      ? { kind, message: `${down} commence le ${sd}, jour où finit ${up} (${pd}) : les dates étant comprises, il ne peut commencer que le premier jour de travail suivant (${late} de retard).` }
      : { kind, message: `L’échéance de ${down} (${sd}) tombe le jour où finit ${up} : les dates étant comprises, ${down} ne peut se placer qu’après ce jour (${late} de retard).` };
  }
  return { kind, message: `${up} finit le ${pd}, après ${kind === 'upstream_after_start' ? 'le début' : 'l’échéance'} de ${down} (${sd}) : ${late} de retard.` };
}

/**
 * Conflits d'une dépendance : `downstream` dépend de `upstream`. `dates` : période et jours de travail lus par `buildEdges` (L1-A) ; absent, déduits
 * des dates de l'extrémité sur les jours de départ ; `null`, dates non comparées (lien typé : contrôlé dans le Gantt du projet).
 */
export function dependencyConflicts(downstream: DependencyEnd, upstream: DependencyEnd, today: string, dates?: DependencyDates | null): DependencyConflict[] {
  if (downstream.deleted || !isOpen(downstream)) return [];
  const up = name(upstream, downstream);
  const down = name(downstream, upstream);
  if (upstream.deleted) return [{ kind: 'upstream_deleted', message: `L’élément attendu ${up} a été supprimé : ${down} dépend d’un élément qui n’existe plus.` }];
  if (upstream.category === 'cancelled') {
    return [{ kind: 'upstream_cancelled', message: `L’élément attendu ${up} est annulé (${upstream.stateLabel ?? 'annulé'}) : ${down} en dépend encore.` }];
  }
  if (upstream.category === 'done') return [];
  const out: DependencyConflict[] = [];
  if (upstream.due && upstream.due < today) {
    out.push({ kind: 'upstream_overdue', message: `L’élément attendu ${up} est en retard : ${upstream.fromSubItems ? `ses sous-éléments devaient finir le ${formatDateFr(upstream.due)}` : `échéance du ${formatDateFr(upstream.due)} dépassée`} et il n’est pas terminé.` });
  }
  if (dates !== null) {
    const conflict = dateConflict(downstream, upstream, dates ?? { up: timedFromEnd(upstream), down: timedFromEnd(downstream), calendar: departureCalendar() }, up, down);
    if (conflict) out.push(conflict);
  }
  return out;
}

export interface EdgeContext {
  item(id: string): { item: Item; def: MethodDefinition; project: Project } | null;
  /**
   * Jours de travail d'une extrémité (L1-A) : ceux de la personne en charge, sinon de l'équipe ou du projet porté, comme une ligne du Gantt ; lus
   * pour l'amont seul (calendrier d'un lien « fin → début, 0 jour »). Absent : jours de départ ; `null` : illisibles, dates non comparées.
   */
  calendarOf?(found: { item: Item; def: MethodDefinition; project: Project }): WorkCalendar | null;
  /** Périodes montrées du projet d'une extrémité (`projectSpans`, D-1466) ; absent : chaque élément à ses dates propres. */
  spansOf?(found: { item: Item; def: MethodDefinition; project: Project }): ShownSpans | null;
}

/**
 * Arêtes de dépendance avec leurs conflits ; les liens dont une extrémité est introuvable sont ignorés — sauf
 * l'extrémité de remplacement (lot L5-4) : quand l'objet amont est hors de la copie détenue, le lien porte sa
 * charge (`toEnd`, servie par `links.list` — le vrai objet prime dès qu'il est détenu, D4) et l'arête est
 * construite sur elle, jamais ignorée. Seul l'amont a un remplacement : `link_ends` décrit la cible (`to_id`) ;
 * l'aval (`from_id`, clé étrangère conservée) est toujours présent.
 */
/** Ordre des références : même règle que `localeCompare(…, 'fr', { numeric: true })`, collateur créé une fois (PERF-N03). */
const REF_ORDER = new Intl.Collator('fr', { numeric: true });

export function buildEdges(links: Link[], ctx: EdgeContext, today: string): DependencyEdge[] {
  const edges: DependencyEdge[] = [];
  for (const l of links) {
    if (l.kind !== DEPENDENCY_KIND) continue;
    const from = ctx.item(l.fromId);
    const to = ctx.item(l.toId);
    if (!from || (!to && !l.toEnd)) continue;
    const spansFrom = ctx.spansOf?.(from);
    const spansTo = to && ctx.spansOf?.(to);
    const downstream = dependencyEnd(from.item, from.def, from.project, spansFrom);
    const upstream = to ? dependencyEnd(to.item, to.def, to.project, spansTo) : replacementEnd(l.toEnd!);
    // GANTT-LIENS (D-258, question 2) : pour un lien autre que « fin → début, 0 jour », les dates ne sont pas comparées ici (elles le sont dans le
    // Gantt du projet) ; « amont supprimé », « amont annulé » et « amont en retard » restent. L1-A : un lien « fin → début, 0 jour » est comparé
    // par la règle du Gantt, sur la période des éléments et les jours de l'amont ; amont de remplacement (sans dates) : rien à comparer.
    const typed = !isDefaultTiming({ type: l.dependencyType, lag: l.lagDays });
    const dates: DependencyDates | null = typed
      ? null
      : { up: to ? timedTaskOf(to.item, to.def, spansTo) : null, down: timedTaskOf(from.item, from.def, spansFrom), calendar: !to ? null : ctx.calendarOf ? ctx.calendarOf(to) : departureCalendar() };
    const conflicts = dependencyConflicts(downstream, upstream, today, dates);
    edges.push({
      linkId: l.id,
      linkProjectId: l.projectId,
      downstream,
      upstream,
      crossProject: downstream.projectId !== upstream.projectId,
      conflicts,
      createdAt: l.createdAt,
      createdBy: l.createdBy,
    });
  }
  return edges.sort((a, b) => Number(b.conflicts.length > 0) - Number(a.conflicts.length > 0) || REF_ORDER.compare(a.downstream.ref, b.downstream.ref));
}

export const DEPENDENCY_RULES = [
  '« A dépend de B » : A attend B, et B bloque A tant qu’il n’est pas fini. Le lien appartient au projet de A ; B peut appartenir à un autre projet.',
  'Conflit signalé seulement si l’élément qui attend est encore ouvert : élément attendu supprimé ou annulé ; élément attendu non terminé dont l’échéance est dépassée ; élément qui attend placé avant le premier jour de travail qui suit la fin de l’autre (dates comprises : commencer le jour où l’autre finit, c’est 1 jour de retard), compté comme au Gantt, sur les jours de travail du responsable de l’élément attendu, sinon ceux de son équipe ; pour un projet tenu par un prêt, ceux que porte le prêt ; jours illisibles : dates non comparées.',
  'Dates lues par les rôles de la méthode de chaque projet : début (rôle « start »), échéance (rôle « due », à défaut « date »). Un élément découpé en sous-éléments a leurs dates, comme au Gantt : du premier début à la dernière fin.',
  'Dépendances circulaires refusées à la création (noyau).',
  'Lien début → début, fin → fin, début → fin ou avec décalage : dates contrôlées dans le Gantt du projet.',
  'Un élément non consultable ici (absent de la copie détenue) est montré par sa référence, son titre et son état — jamais son projet ; il n’est pas ouvrable et les conflits sont calculés sur ces seules données.',
];

/**
 * Dépendances qui seront signalées en conflit si `removed` part à la corbeille (avertissement avant le geste) : règle de `dependencyConflicts`,
 * un aval terminé, annulé, supprimé ou retiré en même temps n'attend plus rien, ni celui d'un projet clôturé ou archivé (le portefeuille ne
 * retient que les dépendances dont l'aval est dans un projet actif).
 */
export function conflictsAfterRemoval(edges: readonly DependencyEdge[], removed: ReadonlySet<string>): number {
  return edges.filter(
    (e) => removed.has(e.upstream.itemId) && !removed.has(e.downstream.itemId) && e.downstream.projectStatus === 'active' && dependencyConflicts(e.downstream, { ...e.upstream, deleted: true }, '').length > 0,
  ).length;
}
