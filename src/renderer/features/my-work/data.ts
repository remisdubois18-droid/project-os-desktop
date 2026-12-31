/**
 * Données de « Mon travail » (chantier U, lot U3 ; R-50 Q2 ; REP-20261005-1230-U, U-10 (c)) : API existantes par
 * projet actif lisible (`projects.get` pour la méthode, `items.list`, `meetings.list`, `proposals.list`), retards et
 * décisions calculés par le noyau (`computeCockpit`), jamais recalculés à l'écran. Un chargement dépassé ou un écran quitté
 * n'appelle plus le noyau (LIV-20261006-0735-U).
 *
 * « Ce qui me concerne » (tranche PIL-M, REV-PI-5 c) : élément dont la personne est responsable, quel que soit son type, ou action où
 * son nom figure (`concernsPerson`, même responsable que la recherche et les rapports), réunion dont la
 * personne est participante, reconnue par son nom (REV-DR-10), proposition d'une telle réunion. Calculé sur les données déjà lues ;
 * les participants sont lus par `meetings.get` pour les réunions de la semaine et les réunions sources des propositions, sans
 * changer le mode « Tous mes projets ».
 *
 * Extension F du mandat D-288 (tranche X-F1) : « qu'est-ce qui attend une décision, et qui doit agir ».
 * - Chaque ligne de décision dit son décideur (rôle `assignee` du type) et sa date attendue (`rowMeta`, EXT-F-2a).
 * - La fin de l'étape courante d'un projet à étapes est une décision à prendre (EXT-F-1) : une ligne par projet, lue de
 *   `phases.overview` (libellé du jalon, date prévue, décideur attendu, points obligatoires restants), seulement pour l'écran
 *   (`stageExits`) ; un échec est dit à part (`exitsUnread`).
 * - Choix de la session, à confirmer (EXT-F-2b, D-PIL-3) : en « Ce qui me concerne », les fins d'étape dont la personne est le
 *   décideur s'ajoutent à l'encart « Décisions à prendre » (`exits`). Affichage seulement.
 *
 * Extension F, tranche X-F2 : « quel jalon risque de glisser ». Encart « Jalons à surveiller » (`MY_WORK_MILESTONES`) : jalons dépassés ou
 * proches et sortie de l'étape courante dépassée ou proche (lignes du centre de rappels), puis jalons menacés par un prédécesseur en retard
 * (conflits de `portfolio.dependencies`, règle du Gantt) — un seul calcul, `computeMilestoneWatch` du noyau. Lu seulement par l'écran
 * (`milestones`) ; dépendances lues seulement si un projet a un jalon ; jours de travail lus comme
 * le centre de rappels. Choix de la session, à confirmer : en « Ce qui me concerne », un jalon dont la personne est responsable (nom exact)
 * ou une sortie d'étape dont elle est le décideur attendu. Affichage seulement.
 */
import { qualifiedRef } from '../../../core/domain/qualified-ref';
import type { MeetingSummary } from '../../../core/contracts/api/meetings';
import { meetingHere, type MeetingHere } from '../../../core/meetings/here';
import { concernsPerson } from '../../../core/people/designation';
import { MY_WORK_ENCARTS } from '../../../core/ui/templates';
import type { DependencyEdge } from '../../../core/contracts/api/portfolio';
import type { Item, PhaseOverview, ProjectSummary, Proposal } from '../../../core/contracts/entities';
import type { MethodDefinition } from '../../../core/contracts/method';
import { deliverablesToAccept } from '../../../core/deliverables/for-acceptor';
import { computeCockpit, type CockpitEntry } from '../../../core/domain/cockpit';
import { addDays, dayNumber, formatDateFr, toIsoDate } from '../../../core/domain/dates';
import { dueThisWeek, openFreeCards, openWork } from '../../../core/domain/my-work-week';
import { hiddenIds } from '../../../core/domain/board-archive';
import { cardHasDoneBox } from '../../../core/domain/board-done';
import { isSetAside } from '../../../core/domain/work-due';
import { offPartOf } from '../../../core/domain/workday-spans';
import { isWorkday } from '../../../core/domain/workdays';
import { searchFold } from '../../../core/domain/search-text';
import { holderAbsenceText } from '../../../core/domain/role-absence';
import { calendarOfPersons, computeMilestoneWatch, hasItemTrait, type CalendarOfPerson, type MilestoneWatchLine } from '../../../core/reminders/compute';
import type { LateUnit } from '../../../core/domain/late-days';
import { lineDueLabel } from '../../../core/reminders/due-label';
import { call } from '../../api/client';
import { isMe, namesOf, type Me } from '../../api/me';
import { stageDecider } from '../../../core/reminders/mine';
import { loadCalendarsByProject, type CalendarsByProject } from '../../api/workcal';
import { plural } from '../../components/text';
import { itemWritable } from '../../../core/domain/project-writable';
import { canCheck } from '../projects/tasks/task-gestures';
import type { WorkCache } from './work-cache';
export { currentPerson, type Me } from '../../api/me';
import { ensureLatest, loadGenerations, SupersededLoadError } from '../../api/load-generations';

/**
 * Encart « À faire cette semaine » (MT-SEMAINE) : clé ajoutée ici, après les encarts du modèle (`MY_WORK_ENCARTS`, contrat d'un
 * autre chantier — voir la demande au coordinateur de la fiche) ; une disposition enregistrée sans cette clé la reçoit à la fin.
 */
export const MY_WORK_WEEK = 'this-week';

/**
 * Encart « Jalons à surveiller » (X-F2, EXT-F-3) : clé ajoutée ici comme `MY_WORK_WEEK`, sans toucher au modèle ; une disposition enregistrée
 * sans cette clé la reçoit juste après « Décisions à prendre » (`orderedEncarts` de l'écran).
 */
export const MY_WORK_MILESTONES = 'milestones-watch';

/** Encart « Mes projets » (D-516) : clé ajoutée ici comme les deux précédentes ; une disposition enregistrée sans elle la reçoit à la fin. */
export const MY_WORK_PROJECTS = 'my-projects';

/** Encart « Confié par vos collègues » (D-540) : même règle ; il ne paraît que dans une équipe, avec au moins un élément confié. */
export const MY_WORK_HANDED = 'handed-over';
/** Fiches suivies (D-1105). */
export const MY_WORK_FOLLOWS = 'followed';

/** « Mon plan du jour » et « Mes temps de la semaine » (D-1294) : toujours à leur place, le premier en tête, le second en bas ; ils se masquent. */
export const MY_WORK_PLAN = 'day-plan';
export const MY_WORK_TIMES = 'week-times';

/** Tous les encarts connus de l'écran : ceux du modèle, puis « À faire cette semaine », « Jalons à surveiller », « Confié par vos collègues » et « Mes projets ». */
export function myWorkEncarts(): readonly string[] {
  return [MY_WORK_PLAN, ...MY_WORK_ENCARTS, MY_WORK_WEEK, MY_WORK_MILESTONES, MY_WORK_HANDED, MY_WORK_FOLLOWS, MY_WORK_PROJECTS, MY_WORK_TIMES];
}

/** Fenêtre de l'encart replié « À venir » (UX-N11, D-422) : aujourd'hui + 30 jours. */
export const UPCOMING_DAYS = 30;

/** Ligne de « Jalons à surveiller » (X-F2) : celle du noyau, et `mine` — la personne de l'écran est responsable du jalon ou décideur de la sortie. */
export interface WatchLine extends MilestoneWatchLine {
  mine: boolean;
}

/**
 * Fin de l'étape courante à décider (EXT-F-1), telle que `phases.overview` la décrit : aucun calcul de plus. `decider` : rôle décideur
 * du jalon (ADR-R7, information) et personne attribuée (`null` : non attribuée) ; `null` si la méthode ne nomme aucun rôle décideur.
 * `mine` : la personne de l'écran est ce décideur attendu (EXT-F-2b, affichage seulement).
 */
export interface StageExit {
  phaseKey: string;
  /** Libellé du jalon de sortie (`milestoneLabel` du noyau). */
  label: string;
  phaseLabel: string;
  /** Date prévue du jalon (AAAA-MM-JJ) ; `null` : non planifiée. */
  plannedEnd: string | null;
  decider: { role: string; person: string | null } | null;
  /** Points de validation obligatoires encore à décider avant le passage (SM-14), en nombre. */
  missingPoints: number;
  mine: boolean;
  /**
   * Approbation réservée du jalon (mandat D-288, jalons-suites, EXT-A-6), lue de `phases.overview().approval` : rôle à qui elle est
   * réservée, et, pendant une absence datée du titulaire, la phrase unique de j4a (`holderAbsenceText`) ; absent pour un jalon indicatif.
   */
  reserved?: { role: string; absence: string | null };
}

/** Ligne d'une liste ; `accept` : livrable remis que la personne de l'écran doit valider. */
export type WorkEntry = CockpitEntry & { accept?: true };
/** Élément bloqué et la clé de son statut actuel : le motif n'est dit que s'il vient du passage dans ce statut. */
export type BlockedEntry = CockpitEntry & { state?: string | null | undefined };

export interface ProjectWork {
  project: ProjectSummary;
  /** Méthode du projet (D-563 : cocher, reporter, ajouter) ; absente : projet non lu. */
  def?: MethodDefinition;
  /** Éléments qui ont un statut « terminé », ou la case « Terminé » d'un tableau : leur case se coche. */
  checkable?: ReadonlySet<string>;
  /** Cartes d'un tableau sans statuts parmi les listes ci-dessous : elles ne comptent dans aucun nombre du projet (D-69). */
  cards?: ReadonlySet<string>;
  /** Projet partagé : éléments que la personne peut modifier ; absent : tous. */
  writable?: ReadonlySet<string>;
  overdue: CockpitEntry[];
  /** Éléments bloqués du projet, avec ou sans échéance (D-516) : montrés à part, avant les retards ; absent = rien. */
  blocked?: BlockedEntry[];
  /** Décisions en attente, puis livrables remis que la personne de l'écran doit valider (`accept`). */
  decisions: WorkEntry[];
  /** À faire cette semaine : éléments ouverts à échéance entre aujourd'hui et `weekEnd` (MT-SEMAINE) ; absent = rien. */
  week?: CockpitEntry[];
  /**
   * À venir (constat UX-N11, D-422) : éléments ouverts à échéance après la semaine de l'écran, jusqu'à `upcomingEnd` (aujourd'hui + 30
   * jours) ; absent = rien. Montré replié sous « À faire cette semaine ».
   */
  upcoming?: CockpitEntry[];
  /** Tous les éléments ouverts des types qui portent une échéance, quelle que soit la date (UX-N11, liste « Tous mes éléments ouverts »). */
  open?: CockpitEntry[];
  /** À leur jour et à leur heure d'ici (D-1256). */
  meetings: MeetingHere[];
  proposals: Proposal[];
  /** Méthodes dont l'appel a échoué. */
  failed: string[];
  /**
   * Ce qui me concerne (PIL-M) : éléments à mon nom et réunions où je suis participant, parmi ce qui est lu ; absent = rien.
   * `meetingsUnread` : participants d'une réunion non lus (échec).
   */
  mine?: { itemIds: string[]; meetingIds: string[]; meetingsUnread?: boolean };
  /** Fin de l'étape courante à décider (X-F1) : au plus une ligne ; absent = étapes non demandées par l'appelant. */
  exits?: StageExit[];
  /** Étapes d'un projet à étapes dont la lecture a échoué ; absent = lues ou sans objet. */
  exitsUnread?: true;

  /** Jalons à surveiller (X-F2) ; absent = non demandés par l'appelant. */
  watch?: WatchLine[];
  /** Jalons menacés non vérifiés : lecture des dépendances en échec ; absent = lues ou sans jalon. */
  watchUnread?: true;
}

export interface MyWork {
  today: string;
  weekEnd: string;
  /** Fin de la fenêtre « À venir » (UX-N11) : aujourd'hui + 30 jours. Absente des anciens chargements : rien d'« à venir ». */
  upcomingEnd?: string;
  projects: ProjectWork[];
  /** Projets actifs listés (avant lecture du détail). */
  activeCount: number;
  /** Projets clôturés ou archivés (lus seulement s'il n'y a aucun projet actif : message de la liste vide, W4-6). */
  otherCount?: number;
  /** Personne de l'écran (PIL-M) ; absente ou `null` : rien ne la concerne. */
  me?: Me | null;
  /** Jalons à surveiller (X-F2) : jours de travail non lus, la proximité est comptée en jours du calendrier (dit dans l'encart). */
  workdaysUnread?: boolean;
  /** Jours non travaillés de la personne, d'aujourd'hui à `weekEnd` (D-516) ; absent : jours de travail non lus. */
  daysOff?: string[];
  /** Jours non travaillés de la personne, des `OFF_AHEAD` jours à venir : reporter sans tomber sur un jour chômé (D-1513). */
  offAhead?: string[];
  /** Aujourd'hui, une demi-journée non travaillée (D-1391). */
  halfOff?: 'am' | 'pm';
}

export type MyWorkScope = 'mine' | 'all';

/** Proposition d'une réunion où je suis participant, ou déposée par mon application Claude ou ChatGPT (D-1141). */
function proposalIsMine(p: ProjectWork, proposal: Proposal): boolean {
  if (proposal.onlyHere) return true;
  return proposal.sourceKind === 'meeting' && proposal.sourceId !== null && (p.mine?.meetingIds ?? []).includes(proposal.sourceId);
}

/**
 * Vue de « Mon travail » selon le mode (PIL-M) : `all` rend les données telles quelles ; `mine` ne garde que ce qui me concerne,
 * projet par projet (états de lecture inchangés). Aucune donnée n'est recalculée : seulement filtrée.
 */
export function scopeWork(w: MyWork, scope: MyWorkScope): MyWork {
  if (scope === 'all') return w;
  return {
    ...w,
    projects: w.projects.map((p) => {
      const items = new Set(p.mine?.itemIds ?? []);
      const meetings = new Set(p.mine?.meetingIds ?? []);
      return {
        ...p,
        overdue: p.overdue.filter((e) => items.has(e.id)),
        ...(p.blocked ? { blocked: p.blocked.filter((e) => items.has(e.id)) } : {}),
        decisions: p.decisions.filter((e) => e.accept || items.has(e.id)),
        ...(p.exits ? { exits: p.exits.filter((x) => x.mine) } : {}),
        ...(p.watch ? { watch: p.watch.filter((l) => l.mine) } : {}),
        week: (p.week ?? []).filter((e) => items.has(e.id)),
        upcoming: (p.upcoming ?? []).filter((e) => items.has(e.id)),
        open: (p.open ?? []).filter((e) => items.has(e.id)),
        meetings: p.meetings.filter((m) => meetings.has(m.item.id)),
        proposals: p.proposals.filter((x) => proposalIsMine(p, x)),
      };
    }),
  };
}

/**
 * Vrai si au moins une ligne d'un encart **affiché** me concerne (sinon l'écran montre « Tous mes projets » au premier affichage) ;
 * `encarts` : clés des encarts visibles (disposition R-51), tous par défaut.
 */
export function hasMine(w: MyWork, encarts: readonly string[] = myWorkEncarts()): boolean {
  const shown = new Set(encarts);
  return scopeWork(w, 'mine').projects.some(
    (p) =>
      (shown.has('overdue') && (p.overdue.length > 0 || (p.blocked ?? []).length > 0)) ||
      (shown.has('decisions') && p.decisions.length > 0) ||
      (shown.has(MY_WORK_WEEK) && (p.week ?? []).length > 0) ||
      (shown.has('meetings-week') && p.meetings.length > 0) ||
      (shown.has('proposals') && p.proposals.length > 0),
  );
}

/**
 * Vrai si l'encart « Décisions à prendre » est affiché et qu'une fin d'étape a pour décideur la personne de l'écran (X-F1, EXT-F-2b ;
 * choix de la session, à confirmer) ; ses décisions sont déjà dans `hasMine`.
 */
export function hasDeciding(w: MyWork, encarts: readonly string[] = myWorkEncarts()): boolean {
  if (!encarts.includes('decisions')) return false;
  return scopeWork(w, 'mine').projects.some((p) => (p.exits ?? []).length > 0);
}

/**
 * Vrai si l'encart « Jalons à surveiller » est affiché et qu'un jalon à surveiller concerne la personne de l'écran (responsable du jalon,
 * décideur attendu de la sortie d'étape ; X-F2, choix de la session, à confirmer).
 */
export function hasWatching(w: MyWork, encarts: readonly string[] = myWorkEncarts()): boolean {
  if (!encarts.includes(MY_WORK_MILESTONES)) return false;
  return w.projects.some((p) => (p.watch ?? []).some((l) => l.mine));
}

/**
 * « Ce qui me concerne » peut être incomplet (G6) : une lecture d'un projet (contenu, participants, étapes, dépendances) a échoué.
 * L'écran le dit au lieu d'affirmer que rien ne concerne la personne.
 */
export function mineIncomplete(w: MyWork): boolean {
  return w.projects.some((p) => p.failed.length > 0 || p.mine?.meetingsUnread === true || p.exitsUnread === true || p.watchUnread === true);
}

/**
 * Mémoire du mode de « Mon travail » pour la personne de l'écran (PIL-M) : mode par défaut figé au premier chargement qui a des
 * projets, choix fait depuis l'ouverture de l'application (`keepScope`). `person` : clé de la personne (`''` sans identité connue : rien n'est figé, seul un choix
 * explicite est gardé).
 */
export interface ScopeMemory {
  person: string;
  initial: MyWorkScope | null;
  chosen: MyWorkScope | null;
}

/** Clé de la personne d'un chargement ; `null` sans identité (aucun nom, lecture en échec). */
export function personKeyOf(w: MyWork): string | null {
  return w.me ? w.me.name : null;
}

/**
 * Mode par défaut selon les données : tout si rien de ce qui est affiché ne concerne la personne, sinon ce qui la concerne ; le
 * décideur d'une fin d'étape affichée arrive aussi sur ce qui le concerne (X-F1, EXT-F-2b), comme le responsable d'un
 * jalon à surveiller (X-F2). Quand tous les projets sont partagés, ce qui reste est le travail
 * d'autres personnes : l'écran ne l'ouvre pas de lui-même, sauf pour une personne qu'il ne connaît pas.
 */
export function defaultScope(w: MyWork, encarts: readonly string[]): MyWorkScope {
  return w.activeCount > 0 && (w.me === null || w.projects.some((p) => !p.project.teamRights)) && !hasMine(w, encarts) && !hasDeciding(w, encarts) && !hasWatching(w, encarts) ? 'all' : 'mine';
}

/**
 * Mémoire après un chargement : inchangée pour la même personne (le mode ne bouge jamais seul à une relecture) ; remise à zéro
 * quand la personne change ; mode par défaut figé seulement avec une identité et au moins un projet (G1, G3).
 */
export function nextScopeMemory(mem: ScopeMemory | null, w: MyWork | undefined, encarts: readonly string[]): ScopeMemory | null {
  if (!w) return mem;
  const key = personKeyOf(w);
  if (key === null) return mem?.person === '' ? mem : null;
  if (mem?.person === key && mem.initial !== null) return mem;
  const chosen = mem?.person === key ? mem.chosen : null;
  if (w.activeCount === 0) return chosen === null ? null : { person: key, initial: null, chosen };
  return { person: key, initial: defaultScope(w, encarts), chosen };
}

/** Étendue choisie, gardée tant que l'application est ouverte : fermer une fiche ramène à la même liste. */
let kept: ScopeMemory | null = null;
export const keptScope = (): ScopeMemory | null => kept;
/** Seul le choix de la personne est gardé : sans choix, l'étendue de départ se recalcule à chaque visite. */
export function keepScope(mem: ScopeMemory): void {
  kept = { ...mem, initial: null };
}

/** Mode affiché : choix de la personne, sinon mode figé, sinon calculé sur les données (aucun affichage intermédiaire). */
export function scopeOf(mem: ScopeMemory | null, w: MyWork | undefined, encarts: readonly string[]): MyWorkScope {
  return mem?.chosen ?? mem?.initial ?? (w ? defaultScope(w, encarts) : 'mine');
}

/**
 * Listes complètes de « Mon travail » (UI-09, constat C04) : les encarts « En retard » et « Décisions à prendre »
 * sont tronqués à douze lignes ; « Voir les N éléments » ouvre la catégorie entière. Tout est calculé ici sur les
 * données déjà chargées — aucune API d'agrégation nouvelle, aucun calcul de retard ou de décision modifié.
 */

/** Catégories dont la liste peut être ouverte en entier (encarts tronqués). */
export type MyWorkListKind = 'blocked' | 'overdue' | 'decisions' | 'week' | 'upcoming' | 'open';

/** Élément d'une liste complète : l'entrée du cockpit et son projet d'origine (avec son état de lecture). */
export interface MyWorkRow {
  p: ProjectWork;
  e: BlockedEntry & WorkEntry;
}

/**
 * Lectures dont dépend chaque catégorie (`loadProject`) : leur échec rend la liste incomplète —
 * la liste complète le dit, comme l'écran le fait déjà au niveau des projets.
 */
export const MY_WORK_LIST_READS: Record<MyWorkListKind, readonly string[]> = {
  blocked: ['projects.get', 'items.list'],
  overdue: ['projects.get', 'items.list', 'board.getDone'],
  decisions: ['projects.get', 'items.list'],
  week: ['projects.get', 'items.list', 'board.getDone'],
  upcoming: ['projects.get', 'items.list', 'board.getDone'],
  open: ['projects.get', 'items.list', 'board.getDone'],
};

/** Tous les éléments d'une catégorie, dans le même ordre que l'encart (projets puis ordre du noyau), sans limite. Décisions : la plus ancienne date d'abord (D-641). */
export function workRows(w: MyWork | undefined, kind: MyWorkListKind): MyWorkRow[] {
  const rows = (w?.projects ?? []).flatMap((p) => (p[kind] ?? []).map((e) => ({ p, e })));
  return kind === 'decisions' ? rows.sort((a, b) => (a.e.date ?? '9999').localeCompare(b.e.date ?? '9999')) : rows;
}

/** Livrables en retard que la personne doit valider : rangés dans « Décisions à prendre », donc comptés à part des retards, comme dans « Rappels » (D-1294). */
export function lateToAcceptCount(w: MyWork | undefined): number {
  const late = new Set(workRows(w, 'overdue').map((r) => r.e.id));
  return workRows(w, 'decisions').filter(({ e }) => !!e.accept && !!e.date && !!w && e.date < w.today && !late.has(e.id)).length;
}

/**
 * Filtre non destructif de la liste complète : recherche sur la référence, le titre et le nom du projet (même
 * triptyque que l'écran « Réunions ») ; `projectId` vide = tous les projets. La liste passée n'est pas modifiée.
 */
export function filterWorkRows(rows: readonly MyWorkRow[], query: string, projectId: string): MyWorkRow[] {
  const q = searchFold(query.trim());
  return rows.filter(
    ({ p, e }) => (projectId === '' || p.project.id === projectId) && (!q || searchFold(`${qualifiedRef(p.project, e.ref)} ${e.title} ${p.project.name}`).includes(q)),
  );
}

/** Retards, semaine et « À venir » sans les éléments bloqués, montrés à part en tête de l'écran (D-516) : un élément n'est listé et compté qu'une fois. */
export function withoutBlocked(w: MyWork): MyWork {
  return {
    ...w,
    projects: w.projects.map((p) => {
      const ids = new Set((p.blocked ?? []).map((e) => e.id));
      if (ids.size === 0) return p;
      const others = (list: CockpitEntry[]) => list.filter((e) => !ids.has(e.id));
      return { ...p, overdue: others(p.overdue), ...(p.week ? { week: others(p.week) } : {}), ...(p.upcoming ? { upcoming: others(p.upcoming) } : {}) };
    }),
  };
}

/** Nombre de projets dont une lecture de la catégorie a échoué : la liste peut être incomplète. */
export function listUnreadProjects(w: MyWork, kind: MyWorkListKind): number {
  const reads = MY_WORK_LIST_READS[kind];
  return w.projects.filter((p) => p.failed.some((m) => reads.includes(m))).length;
}

/**
 * Ligne secondaire d'un élément — identique dans l'encart et la liste. Retards et semaine : projet, personne, échéance. Décisions
 * (X-F1, EXT-F-2a) : projet, état, décideur (dit « non renseigné » s'il manque) et date attendue.
 */
export function rowMeta(kind: MyWorkListKind, { p, e }: MyWorkRow): string {
  const parts =
    kind !== 'decisions'
      ? [p.project.name, e.assignee, e.date ? `${e.dateLabel ? `${e.dateLabel} :` : 'échéance'} ${formatDateFr(e.date)}` : kind === 'open' ? 'sans date' : null]
      : e.accept
        ? [p.project.name, 'livrable à valider par vous', e.assignee ? `produit par ${e.assignee}` : null, e.date ? `échéance ${formatDateFr(e.date)}` : null]
        : [p.project.name, e.stateLabel, e.assignee ? `décideur : ${e.assignee}` : 'décideur non renseigné', e.date ? `attendue le ${formatDateFr(e.date)}` : null];
  return parts.filter(Boolean).join(' · ');
}

/** Ligne secondaire d'une fin d'étape à décider (X-F1) : projet, nature, décideur attendu, date prévue, points obligatoires restants. */
export function exitMeta(p: ProjectWork, x: StageExit): string {
  const decider = !x.decider ? 'décideur non désigné par la méthode' : x.decider.person ? `décideur : ${x.decider.person} (${x.decider.role})` : `décideur : ${x.decider.role}, non attribué`;
  return [
    p.project.name,
    'fin d’étape à décider',
    decider,
    x.reserved ? `réservée à « ${x.reserved.role} »` : null,
    x.plannedEnd ? `attendue le ${formatDateFr(x.plannedEnd)}` : 'date non planifiée',
    x.missingPoints > 0 ? `${plural(x.missingPoints, 'point obligatoire', 'points obligatoires')} à décider avant` : null,
  ]
    .filter(Boolean)
    .join(' · ');
}

/**
 * Phrase d'une absence datée du titulaire pendant laquelle un délégataire peut décider la fin d'étape réservée (jalons-suites,
 * EXT-A-6) : « Absence de Marie Martin du 10/12 au 20/12 : Luc Petit peut décider à sa place. » ; `null` sans absence ou sans réserve.
 */
export function exitReservation(x: StageExit): string | null {
  return x.reserved?.absence ?? null;
}

/** Nombre de projets à étapes dont les étapes n'ont pas pu être lues (X-F1) — l'encart le dit. */
export function exitsUnreadProjects(w: MyWork): number {
  return w.projects.filter((p) => p.exitsUnread === true).length;
}

/** Jalons à surveiller de tous les projets, dans l'ordre du noyau (date, puis référence ; sans date à la fin). */
export function watchRows(w: MyWork | undefined): { p: ProjectWork; l: WatchLine }[] {
  const rows = (w?.projects ?? []).flatMap((p) => (p.watch ?? []).map((l) => ({ p, l })));
  return rows.sort((a, b) => (a.l.date === b.l.date ? 0 : (a.l.date ?? '9999') < (b.l.date ?? '9999') ? -1 : 1));
}

/** Mots de la raison d'un jalon à surveiller (X-F2) : la raison est décidée par le noyau (`computeMilestoneWatch`), jamais ici. */
const WATCH_REASON: Record<WatchLine['reason'], string> = { overdue: 'dépassé', soon: 'proche', threatened: 'menacé par un prédécesseur en retard' };

/**
 * Ligne secondaire d'un jalon à surveiller (X-F2) : projet, responsable (dit « non renseigné » s'il manque) ou « sortie d'étape », raison
 * (dépassé, proche, menacé) et date prévue (« date non planifiée » sinon).
 */
export function watchMeta(l: WatchLine): string {
  return [
    l.projectName,
    l.itemId === null ? 'sortie d’étape' : l.assignee ? `responsable : ${l.assignee}` : 'responsable non renseigné',
    WATCH_REASON[l.reason],
    l.date ? `prévu le ${formatDateFr(l.date)}` : 'date non planifiée',
  ].join(' · ');
}

/**
 * Échéance d'un jalon à surveiller en toutes lettres (mandat D-288, tranche suites-v2, EXT-F-3) : « dans 3 jours de travail », « en retard de
 * 2 jours de travail », « demain »… — la règle du centre de rappels (`lineDueLabel`, noyau), sur le compte que `computeMilestoneWatch` a fait
 * avec les jours de la personne responsable (sinon de l'équipe). Jours de travail non lus : jours du calendrier (l'encart le dit). `late` : comment la personne compte un retard (D-620). `null` pour
 * une ligne sans date (elle dit déjà « date non planifiée »).
 */
export function watchDue(l: WatchLine, late?: LateUnit): string | null {
  return l.date === null ? null : lineDueLabel(l, late);
}

/** Ce que l'encart « Jalons à surveiller » n'a pas pu lire (X-F2) : nombre de projets sans dépendances lues ; jours de travail. */
export function watchUnreadOf(w: MyWork): { dependencies: number; workdays: boolean } {
  return { dependencies: w.projects.filter((p) => p.watchUnread === true).length, workdays: w.workdaysUnread === true };
}

/**
 * Fin de l'étape courante à décider, d'après la vue du noyau (`phases.overview`) : étape courante encore active ; libellé du jalon,
 * date prévue et points obligatoires tels que le noyau les rend ; décideur attendu = rôle `deciderRole` de la méthode et sa personne
 * attribuée (même lecture que l'onglet « Étapes et jalons »). La personne de l'écran est ce décideur si
 * le nom attribué est exactement le sien (sans normalisation).
 */
export function stageExitOf(def: MethodDefinition, o: PhaseOverview, me: Me | null): StageExit | null {
  const current = o.phases.find((ph) => ph.key === o.current && ph.status === 'active');
  if (!current) return null;
  const role = stageDecider(def, o);
  const mine = isMe(me, role?.person);
  return {
    phaseKey: current.key,
    label: o.milestoneLabel ?? current.label,
    phaseLabel: current.label,
    plannedEnd: current.plannedEnd,
    decider: role ? { role: role.label, person: role.person } : null,
    missingPoints: o.missingPoints?.length ?? 0,
    mine,
    // Jalon réservé (jalons-suites) : rôle et absence lus de la vue du noyau, sans calcul de plus.
    ...(o.approval ? { reserved: { role: o.approval.role.label, absence: o.approval.holderAbsence ? holderAbsenceText(o.approval.holderAbsence) : null } } : {}),
  };
}

/** Un seul chargement actif : une relecture plus récente, ou l'écran quitté, arrête le précédent (LIV-20261006-0735-U). */
const generations = loadGenerations();

/** À appeler quand l'écran « Mon travail » est quitté : le chargement en cours cesse d'appeler le noyau. */
export const cancelMyWork = (): void => generations.cancel();

/**
 * `resolveMe` (PIL-M) : lecture de la personne de l'écran, faite **après** le début du chargement (un écran quitté n'appelle plus
 * rien) ; absente, aucune lecture d'identité et rien ne « concerne » (suite d'appels inchangée pour les autres appelants).
 */
export async function loadMyWork(resolveMe?: () => Promise<Me | null>, opts: { stageExits?: boolean; milestones?: boolean; cache?: WorkCache<ProjectWork> } = {}): Promise<MyWork> {
  const isLatest = generations.start();
  const today = toIsoDate(new Date());
  const weekEnd = addDays(today, 6);
  // « À venir » (UX-N11) : du lendemain de la semaine de l'écran à aujourd'hui + 30 jours.
  const upcomingEnd = addDays(today, UPCOMING_DAYS);
  // `stageExits` (X-F1) et `milestones` (X-F2) : seul l'écran lit les étapes, les dépendances et les jours de travail ; les autres
  // appelants gardent leur suite d'appels.
  const exits = opts.stageExits === true;
  const watch = opts.milestones === true;
  const me = resolveMe ? await resolveMe() : null;
  ensureLatest(isLatest);
  // F3D (D-136, Q3) : une copie rendue sort de « Mon travail » ; elle reste dans la liste des projets.
  const projects = (await call('projects.list', { status: ['active'] })).filter((p) => p.handedBack === undefined);
  // Jalons à surveiller (X-F2) : jours de travail lus une fois, comme le centre de rappels (`workcal.get`, toujours permise) ; en échec, la
  // proximité reste comptée en jours du calendrier et l'encart le dit.
  let calendars: CalendarsByProject | null = null;
  let workdaysUnread = false;
  if (watch && projects.length > 0) {
    ensureLatest(isLatest);
    try {
      calendars = await loadCalendarsByProject();
    } catch (e) {
      if (e instanceof SupersededLoadError) throw e;
      workdaysUnread = true;
    }
  }
  const watchCtx: WatchContext | null = watch ? { today, calendars, common: calendars ? calendarOfPersons(calendars.common, today) : null } : null;
  // Projets lus en parallèle ; aucun appel d'un chargement dépassé.
  const rows = await Promise.all(
    projects.map((project) => {
      const read = () => loadProject(project, isLatest, today, weekEnd, me, exits, watchCtx);
      // Tout ce dont la lecture dépend en plus du contenu du projet (D-621).
      const key = JSON.stringify([project, today, me, exits, watch, calendars?.common, calendars?.byProject.has(project.id) ? calendars.byProject.get(project.id) : 'communs']);
      return opts.cache ? opts.cache.get(project.id, key, read) : read().then((r) => r.value);
    }),
  );
  // Aucun projet actif : dire s'il en existe de clôturés ou d'archivés (la personne ne doit pas croire avoir perdu son projet).
  const otherCount = projects.length === 0 ? (await call('projects.list', { status: ['closed', 'archived'] })).filter((p) => p.handedBack === undefined).length : 0;
  return { today, weekEnd, upcomingEnd, projects: rows, activeCount: projects.length, otherCount, me, ...(workdaysUnread ? { workdaysUnread } : {}), ...daysOffOf(watchCtx, me, today) };
}

/** Trois mois : au-delà, un jour choisi à la main se lit sans la mention « jour non travaillé ». */
const OFF_AHEAD = 92;

/** Jours de la semaine de l'écran où la personne ne travaille pas, d'après les jours de travail déjà lus. */
function daysOffOf(ctx: WatchContext | null, me: Me | null, today: string): Pick<MyWork, 'daysOff' | 'offAhead' | 'halfOff'> {
  if (!ctx?.common) return {};
  const cal = ctx.common(me?.name || null);
  const half = offPartOf(cal, dayNumber(today));
  const offAhead = Array.from({ length: OFF_AHEAD }, (_, i) => addDays(today, i + 1)).filter((d) => !isWorkday(cal, d));
  return { daysOff: weekDays(today).filter((d) => !isWorkday(cal, d)), offAhead, ...(half === 'am' || half === 'pm' ? { halfOff: half } : {}) };
}

/** Les sept jours de l'écran, à partir d'aujourd'hui. */
export const weekDays = (today: string): string[] => Array.from({ length: 7 }, (_, i) => addDays(today, i));

/** Jours de travail du chargement (X-F2) : communs, et ceux portés par le prêt d'un projet (`null` : jours portés illisibles). */
interface WatchContext {
  today: string;
  calendars: CalendarsByProject | null;
  common: CalendarOfPerson | null;
}

/** Calendrier propre d'un projet tenu par un prêt (CAL-i) : absent, les jours communs ; `null`, jours portés illisibles. */
function projectCalendar(ctx: WatchContext, projectId: string): { calendarOf?: CalendarOfPerson | null } {
  if (!ctx.calendars?.byProject.has(projectId)) return {};
  const cals = ctx.calendars.byProject.get(projectId) ?? null;
  return { calendarOf: cals ? calendarOfPersons(cals, ctx.today) : null };
}

/** La case « Terminer » a un effet : statut « terminé », ou repère « Terminé » du tableau. */
export const tickable = (def: MethodDefinition, item: Pick<Item, 'typeKey'>): boolean => canCheck(def, item) || cardHasDoneBox(def, item.typeKey);

async function loadProject(project: ProjectSummary, isLatest: () => boolean, today: string, weekEnd: string, me: Me | null, withExits: boolean, watchCtx: WatchContext | null): Promise<{ value: ProjectWork; others: ReadonlySet<string>; whole: boolean }> {
  const failed: string[] = [];
  const read = async <T,>(method: string, fn: () => Promise<T>, empty: T): Promise<T> => {
    // Chargement dépassé ou écran quitté : plus aucun appel.
    ensureLatest(isLatest);
    try {
      return await fn();
    } catch {
      failed.push(method);
      return empty;
    }
  };
  const detail = await read('projects.get', () => call('projects.get', { id: project.id }), null);
  const items = await read('items.list', () => call('items.list', { projectId: project.id }), []);
  const cockpit = detail ? computeCockpit(detail.method.definition, items, today) : null;
  const meetings = await read('meetings.list', () => call('meetings.list', { projectId: project.id }), [] as MeetingSummary[]);
  const proposals = await read('proposals.list', () => call('proposals.list', { projectId: project.id, status: ['pending'] }), [] as Proposal[]);
  const week = meetings.map((m) => meetingHere(m)).filter((m) => !!m.date && m.date >= today && m.date <= weekEnd && m.category !== 'cancelled');
  // Ce qui me concerne (PIL-M) : éléments à mon nom parmi les éléments lus ; réunions dont je suis participant, parmi celles de la
  // semaine et les sources des propositions ; participants non lus : la réunion n'est pas comptée, et c'est dit (`meetingsUnread`).
  const def = detail?.method.definition;
  const itemIds = def ? items.filter((i) => namesOf(me).some((n) => concernsPerson({ typeKey: i.typeKey, subject: { fields: i.fields } }, n, def))).map((i) => i.id) : [];
  const toCheck = [...new Set([...week.map((m) => m.item.id), ...proposals.filter((x) => x.sourceKind === 'meeting' && x.sourceId).map((x) => x.sourceId!)])];
  const meetingIds: string[] = [];
  let meetingsUnread = false;
  if (me) {
    for (const meetingId of toCheck) {
      ensureLatest(isLatest);
      try {
        const detail = await call('meetings.get', { meetingId });
        if (detail.participants.some((p) => isMe(me, p.name))) meetingIds.push(meetingId);
      } catch (e) {
        // Réunion source à la corbeille : sa proposition attend encore, mais rien n'a échoué.
        const { code } = e as { code?: unknown };
        if (code !== 'IMMUTABLE' && code !== 'NOT_FOUND') meetingsUnread = true;
      }
    }
  }
  // Livrables remis dont je suis la personne qui valide (D-574) : une réponse attendue de moi, comme une décision.
  const toAccept: WorkEntry[] = def && !project.copy ? deliverablesToAccept(def, items, namesOf(me)).map((e) => ({ ...e, accept: true as const })) : [];
  // Fin de l'étape courante (X-F1, EXT-F-1) : projet à étapes seulement ; un échec est dit. Même
  // lecture pour la sortie d'étape des jalons à surveiller (X-F2) : un seul appel.
  const phased = (withExits || watchCtx !== null) && !!def && def.phases.length > 0;
  let exits: StageExit[] | undefined = withExits ? [] : undefined;
  let exitsUnread = false;
  let overview: PhaseOverview | null = null;
  if (phased && !project.copy) {
    ensureLatest(isLatest);
    try {
      overview = await call('phases.overview', { projectId: project.id });
      const x = stageExitOf(def, overview, me);
      if (withExits) exits = x ? [x] : [];
    } catch {
      exitsUnread = true;
    }
  }
  // Cartes d'un tableau sans statuts : ouvertes tant qu'elles ne sont ni cochées « Terminé », ni archivées. Cases non lues : aucune carte, et c'est
  // dit ; archive non lue : mieux vaut montrer une carte archivée qu'en taire une.
  let cards: CockpitEntry[] = [];
  const aside = new Set<string>();
  if (def && !project.copy && items.some((i) => !i.deletedAt && cardHasDoneBox(def, i.typeKey))) {
    const ticked = await read('board.getDone', async () => (await call('board.getDone', { projectId: project.id })).done, null);
    const archive = ticked && (await read('board.getArchive', () => call('board.getArchive', { projectId: project.id }), null));
    if (ticked) {
      const marks = { done: new Set(ticked.map((r) => r.itemId)), archived: archive ? hiddenIds(archive.cards, archive.columns) : new Set<string>() };
      cards = openFreeCards(def, items, marks);
      for (const i of items) if (isSetAside(def, i, marks)) aside.add(i.id);
    }
  }
  /** Éléments à échéance de la méthode encore à faire, et cartes de cette période, par date. */
  const dated = (list: CockpitEntry[], from: string, to: string): CockpitEntry[] =>
    [...list.filter((e) => !aside.has(e.id)), ...cards.filter((e) => e.date !== null && e.date >= from && e.date <= to)].sort((a, b) => (a.date ?? '').localeCompare(b.date ?? ''));
  const watched = watchCtx && def ? await watchOf(project, def, items, overview, me, isLatest, watchCtx) : null;
  const value: ProjectWork = {
    project,
    ...(def ? { def, checkable: new Set(items.filter((i) => tickable(def, i) && itemWritable(project, def, i.typeKey)).map((i) => i.id)) } : {}),
    ...(def && project.teamRights ? { writable: new Set(items.filter((i) => itemWritable(project, def, i.typeKey)).map((i) => i.id)) } : {}),
    ...(cards.length > 0 ? { cards: new Set(cards.map((e) => e.id)) } : {}),
    overdue: dated(cockpit?.overdue ?? [], '', addDays(today, -1)),
    ...(cockpit?.blocked.length ? { blocked: cockpit.blocked.map((e) => ({ ...e, state: items.find((i) => i.id === e.id)?.state })) } : {}),
    week: dated(def ? dueThisWeek(def, items, today, weekEnd) : [], today, weekEnd),
    upcoming: dated(def ? dueThisWeek(def, items, addDays(weekEnd, 1), addDays(today, UPCOMING_DAYS), today) : [], addDays(weekEnd, 1), addDays(today, UPCOMING_DAYS)),
    open: [...(def ? openWork(def, items, today).filter((e) => !aside.has(e.id)) : []), ...cards],
    decisions: [...(cockpit?.pendingDecisions ?? []), ...toAccept],
    meetings: week,
    proposals,
    failed,
    mine: { itemIds, meetingIds, ...(meetingsUnread ? { meetingsUnread } : {}) },
    ...(exits ? { exits } : {}),
    ...(exitsUnread ? { exitsUnread: true as const } : {}),
    ...(watchCtx ? { watch: watched?.lines ?? [] } : {}),
    ...(watched?.unread ? { watchUnread: true as const } : {}),
  };
  return { value, others: watched?.others ?? new Set(), whole: failed.length === 0 && !meetingsUnread && !exitsUnread && !watched?.unread };
}

/**
 * Jalons à surveiller d'un projet (X-F2, EXT-F-3) : `computeMilestoneWatch` du noyau sur les données déjà lues, plus les arêtes de
 * `portfolio.dependencies` — lues seulement si le projet a un jalon (type de trait « jalon ») ; un échec est dit
 * (`unread`), une fiche liée qui ne se lit pas aussi (D-532). Copie partielle : rien (comme les rappels), aucun appel.
 */
async function watchOf(
  project: ProjectSummary,
  def: MethodDefinition,
  items: Item[],
  overview: PhaseOverview | null,
  me: Me | null,
  isLatest: () => boolean,
  ctx: WatchContext,
): Promise<{ lines: WatchLine[]; unread: boolean; others: ReadonlySet<string> }> {
  if (project.copy) return { lines: [], unread: false, others: new Set() };
  const hasMilestone = items.some((i) => !i.deletedAt && hasItemTrait(def, i, 'milestone'));
  let edges: DependencyEdge[] = [];
  let unread = false;
  if (hasMilestone) {
    ensureLatest(isLatest);
    try {
      const dependencies = await call('portfolio.dependencies', { today: ctx.today, projectId: project.id });
      edges = dependencies.edges;
      unread = !!dependencies.unreadable;
    } catch {
      unread = true;
    }
  }
  const exit = overview ? stageExitOf(def, overview, me) : null;
  const phases = overview ? { current: overview.current, phases: overview.phases } : null;
  const lines = computeMilestoneWatch(
    [{ id: project.id, name: project.name, code: project.code, definition: def, items, phases, ...projectCalendar(ctx, project.id) }],
    ctx.today,
    ctx.common,
    edges,
  ).map((l) => ({ ...l, mine: l.itemId === null ? !!exit?.mine && exit.phaseKey === l.phaseKey : isMe(me, l.assignee) }));
  const others = new Set(edges.flatMap((e) => [e.upstream.projectId, e.downstream.projectId]).filter((id) => id !== project.id));
  return { lines, unread, others };
}
