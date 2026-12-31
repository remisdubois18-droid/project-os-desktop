/**
 * Planning d'un projet → XML de projet de Microsoft Project (MSPDI ; D-337, suite de D-323, D-329 et D-333 ; UC-16, UC-19, UC-21) : noyau pur, sans
 * base ni horloge. Construit le modèle écrit par `mspdiXml` à partir de ce que montre le Gantt : mêmes éléments (types de la vue), même arbre
 * (`buildWbsTree`, barre d'un parent calculée par `computeWbsRollups`), mêmes dates (`exportedPeriod`), mêmes dépendances (`depends_on` d'un même projet,
 * type et décalage), même avancement (D-333 ; une tâche terminée est à 100 %, `exportedProgress`) et, si une référence est choisie, ses dates
 * (`referenceSpans`, D-329) en référence n° 0.
 *
 * Choix (réversibles) :
 * - une tâche feuille non commencée porte une contrainte « Ne pas commencer avant » sa date écrite : Microsoft Project replanifie à l'ouverture, la
 *   contrainte garde chaque tâche où elle est (règle « seulement repousser » du recalcul de Project OS) ; une tâche commencée suit son réel ;
 * - contrainte et date limite choisies dans Project OS (D-559) : écrites telles quelles, à la place de la précédente ;
 * - durée en jours de travail du calendrier de l'équipe, comptée en jours de 8 h (calendrier « Standard » de Microsoft Project) ; sans calendrier lu,
 *   aucune durée (Microsoft Project la déduit du début et de la fin) ;
 * - tâche annulée : écrite inactive (`Active` 0) ; un parent n'a ni pourcentage ni réel propres (Microsoft Project les calcule) ;
 * - référence et identifiant de l'élément : champs texte personnalisés, pour le retrouver au retour (D-559, `imports/planning-return.ts`) ;
 * - ressources : la personne en charge (rôle « responsable »), puis celles qui ont une part de la charge, chacune avec sa part (D-1527) ;
 * - le numéro hiérarchique est recalculé dans l'ordre du Gantt ;
 * - calendrier de l'équipe : ses jours fériés et ses fermetures, pour que Microsoft Project compte les mêmes jours (D-1239) ; sans calendrier lu, aucun.
 * Non écrit : absences des personnes, charge en jours, coûts, liens vers un autre projet (comptés), notes.
 */
import { withPauses } from '../domain/task-pauses';
import type { Item, Link } from '../contracts/entities';
import type { MethodDefinition } from '../contracts/method';
import { isMilestoneType } from '../domain/link-timing';
import { findType, stateCategory } from '../domain/method-model';
import type { ReferenceSpan } from '../domain/reference-spans';
import { countedHalves, halvesOf, WHOLE_DAYS, workDuration, type DayHalves } from '../domain/day-halves';
import { hasScheduling, schedulingOf, storedScheduling } from '../domain/task-constraint';
import { computeWbsRollups } from '../domain/wbs-rollup';
import { comparePlanOrder } from '../domain/rank';
import { buildWbsTree, type WbsNode } from '../domain/wbs-tree';
import type { WorkCalendar } from '../domain/workdays';
import { pushTo } from '../domain/grouping';
import { DEPENDENCY_KIND } from '../portfolio/dependencies';
import { assigneeOf } from '../reminders/work';
import { resolveFinanceConfig } from '../finance';
import { fullShares } from '../imports/several-people';
import type { MspdiResource } from '../imports/mspdi';
import { exportedPeriod, exportedProgress } from '../imports/planning-return';
import { mspdiCalendar, type MspdiCalendar } from './mspdi-calendar';
import type { MspdiWriteTask } from './mspdi-writer';

export interface PlanningExportInput {
  def: MethodDefinition;
  /** Éléments du Planning (types de la vue), non supprimés. */
  viewItems: readonly Item[];
  /** Tous les éléments du projet (un parent hors de la vue n'est pas un parent du planning). */
  projectItems: readonly Item[];
  links: readonly Link[];
  /** Jours de l'équipe ; `null` : non lus (aucune durée écrite). */
  calendar: WorkCalendar | null;
  /** Dates de la référence choisie par élément (`referenceSpans`) ; `null` : aucune référence écrite. */
  reference: ReadonlyMap<string, ReferenceSpan> | null;
  /** Jour du poste : aucune date réelle écrite n'est après lui. */
  today: string;
  /** Parts de la charge par élément (D-1527) ; absent : aucune. Une personne retirée de la liste n'y a pas de nom. */
  parts?: ReadonlyMap<string, readonly { name: string | null; percent: number }[]>;
}

export interface PlanningExport {
  tasks: MspdiWriteTask[];
  resources: MspdiResource[];
  /** Début du projet : la date la plus tôt du planning ; `null` sans tâche datée. */
  startDate: string | null;
  /** Jours de l'équipe sur la période du planning ; `null` : non lus, ou rien de daté. */
  calendar: MspdiCalendar | null;
  /** Éléments de la vue sans date (non écrits). */
  unplanned: number;
  /** Dépendances écrites, et ignorées (vers un autre projet ou un élément non écrit). */
  links: number;
  ignoredLinks: number;
  /** Tâches écrites avec des dates de référence. */
  withReference: number;
}


export function planningToMspdi(a: PlanningExportInput): PlanningExport {
  const viewIds = new Set(a.viewItems.map((i) => i.id));
  const tree = buildWbsTree(a.viewItems, { outsideIds: new Set(a.projectItems.filter((i) => !viewIds.has(i.id)).map((i) => i.id)) });
  const roll = computeWbsRollups(a.def, tree.roots);
  type Row = { item: Item; level: number; outline: string; start: string; end: string; summary: boolean; milestone: boolean };
  const rows: Row[] = [];
  let unplanned = 0;
  const walk = (nodes: readonly WbsNode<Item>[], level: number, prefix: string) => {
    let k = 0;
    for (const n of [...nodes].sort((x, y) => comparePlanOrder(x.item, y.item))) {
      const hasKids = n.children.length > 0;
      const computed = hasKids ? roll.byId.get(n.item.id)?.dates : undefined;
      const span = computed ? { start: computed.start, end: computed.end } : exportedPeriod(a.def, n.item, hasKids);
      if (!span) {
        // Sans période (ni propre ni calculée) : non écrit ; ses sous-éléments datés restent au niveau du parent écrit le plus proche (comme le Gantt).
        unplanned += 1;
        walk(n.children, level, prefix);
        continue;
      }
      k += 1;
      const outline = prefix ? `${prefix}.${k}` : String(k);
      const milestone = !hasKids && isMilestoneType(a.def, n.item.typeKey);
      rows.push({ item: n.item, level, outline, start: span.start, end: span.end, summary: hasKids, milestone });
      if (hasKids) walk(n.children, level + 1, outline);
    }
  };
  walk(tree.roots, 1, '');

  const uidOf = new Map(rows.map((r, i) => [r.item.id, String(i + 1)]));
  const preds = new Map<string, { uid: string; type: string; lagDays?: number }[]>();
  let links = 0;
  let ignoredLinks = 0;
  const seen = new Set<string>();
  for (const l of a.links) {
    if (l.kind !== DEPENDENCY_KIND) continue;
    // `fromId` dépend de `toId` : `toId` est le prédécesseur.
    const pred = uidOf.get(l.toId);
    const succ = uidOf.get(l.fromId);
    const key = `${l.toId}\u0000${l.fromId}`;
    if (!pred || !succ || seen.has(key)) {
      ignoredLinks += 1;
      continue;
    }
    seen.add(key);
    links += 1;
    pushTo(preds, l.fromId, { uid: pred, type: (l.dependencyType ?? 'fs').toUpperCase(), ...(l.lagDays ? { lagDays: l.lagDays } : {}) });
  }

  /** Champ de la personne à qui revient le reste de la charge, par type. */
  const sharedBy = new Map((resolveFinanceConfig(a.def).config?.workload?.types ?? []).map((t) => [t.typeKey, t.resourceField ?? findType(a.def, t.typeKey)?.roles?.assignee]));
  const resources: MspdiResource[] = [];
  const resourceOf = new Map<string, string>();
  let withReference = 0;
  const tasks: MspdiWriteTask[] = rows.map((r, i) => {
    const item = r.item;
    const cancelled = stateCategory(a.def, item.typeKey, item.state) === 'cancelled';
    // Durée en heures de travail (8 h par jour ouvré du calendrier du projet) ; jalon : 0 ; sans calendrier lisible : non écrite.
    const pauses = r.summary || r.milestone ? undefined : item.pauses;
    const hoursOf = (start: string, end: string, cal = a.calendar, halves?: DayHalves): number | null => {
      if (r.milestone) return 0;
      if (!cal) return null;
      try {
        return Math.max(halves ? 0.5 : 1, workDuration(cal, { start, end, halves })) * 8;
      } catch {
        return null;
      }
    };
    // Demi-journées qui comptent dans le calendrier écrit (D-1368) ; sans lui, des journées entières.
    const own = a.calendar && withPauses(a.calendar, pauses);
    const counted = r.summary || !own ? undefined : countedHalves(own, { start: r.start, end: r.end, milestone: r.milestone, halves: halvesOf(item) });
    const halves = counted && (counted.start || counted.end) ? counted : undefined;
    const imposed = storedScheduling({ ...schedulingOf(item), constraint: r.summary ? null : schedulingOf(item).constraint, halves: halves ?? WHOLE_DAYS, pauses: pauses ?? [] });
    const durationHours = hoursOf(r.start, r.end, own, halves);
    const assignee = r.summary ? null : assigneeOf(a.def, item);
    // La part du responsable est ce que les autres laissent ; sans partage, elle ne s'écrit pas.
    const parts = r.summary || sharedBy.get(item.typeKey) !== findType(a.def, item.typeKey)?.roles?.assignee ? [] : (a.parts?.get(item.id) ?? []);
    const shares = parts.length ? fullShares(assignee, parts.flatMap((p) => (p.name ? [{ name: p.name, percent: p.percent }] : []))) : [];
    if (assignee && shares[0]) shares[0].percent = Math.round((shares[0].percent - parts.reduce((n, p) => n + (p.name ? 0 : p.percent), 0)) * 100) / 100;
    const people = parts.length ? shares.map((p) => p.name) : assignee ? [assignee] : [];
    for (const name of people) {
      if (resourceOf.has(name)) continue;
      const uid = String(resources.length + 1);
      resourceOf.set(name, uid);
      resources.push({ uid, id: uid, name, initials: '', group: '', email: '' });
    }
    const ref = a.reference?.get(item.id);
    const span = ref && ref !== 'absent' ? ref : null;
    if (span) withReference += 1;
    const progress = r.summary ? null : exportedProgress(a.def, item, { start: r.start, end: r.end }, a.today);
    // Sans contrainte ni début réel, la tâche est tenue à sa date (« Ne pas commencer avant ») : c'est noté, pour ne pas la reprendre au retour.
    const held = r.summary || progress?.actualStart ? null : r.start;
    return {
      uid: String(i + 1),
      id: String(i + 1),
      name: item.title || item.ref,
      origin: { ref: item.ref, id: item.id, ...(progress?.filled ? { filledActuals: progress.filled } : {}), ...(held && !item.constraintType ? { heldStart: held } : {}) },
      outlineLevel: r.level,
      outlineNumber: r.outline,
      wbs: r.outline,
      start: r.start,
      finish: r.end,
      durationHours,
      milestone: r.milestone,
      summary: r.summary,
      percentComplete: progress?.percentComplete ?? null,
      notes: '',
      predecessors: preds.get(item.id) ?? [],
      resourceNames: people,
      ...(shares.length ? { assignments: shares.map((p) => ({ name: p.name, thing: false, units: p.percent / 100, work: null })) } : {}),
      actualStart: progress?.actualStart ?? null,
      actualFinish: progress?.actualEnd ?? null,
      baselineStart: span ? (r.milestone ? span.end : span.start) : null,
      baselineFinish: span ? span.end : null,
      baselineDurationHours: span ? hoursOf(span.start, span.end) : null,
      constraintStart: held,
      ...(hasScheduling(imposed) ? { scheduling: imposed } : {}),
      ...(cancelled ? { inactive: true } : {}),
    };
  });
  const startDate = rows.reduce<string | null>((m, r) => (m === null || r.start < m ? r.start : m), null);
  const lastDate = rows.reduce<string | null>((m, r) => (m === null || r.end > m ? r.end : m), null);
  const calendar = a.calendar && startDate && lastDate ? mspdiCalendar(a.calendar, startDate, lastDate) : null;
  return { tasks, resources, startDate, calendar, unplanned, links, ignoredLinks, withReference };
}
