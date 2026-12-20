/**
 * Données de « Mon travail » (chantier U, lot U3 ; R-50 Q2 ; REP-20261005-1230-U, U-10 (c)) : API existantes par
 * projet actif lisible (`projects.get` pour la méthode, `items.list`, `meetings.list`, `proposals.list`), retards et
 * décisions calculés par le noyau (`computeCockpit`), jamais recalculés à l'écran. Droits lus sans trace
 * (`access.myPermissions`) : une fois pour l'espace, puis par projet seulement si une lecture n'est pas accordée pour
 * l'espace entier (`readProjectRights`, MC73-UB-7) ; une méthode refusée n'est pas appelée, rien n'est inscrit au
 * Journal. Un chargement dépassé ou un écran quitté n'appelle plus le noyau (LIV-20261006-0735-U).
 *
 * « Ce qui me concerne » (tranche PIL-M, REV-PI-5 c) : même définition que la grille (D-PIL-3), sans troisième sens — élément
 * désigné par `designatedOn` (champ « personne » d'un type `action` égal au nom exact du compte, Q-DES (b)), réunion dont la
 * personne est participante (REV-DR-10), proposition d'une telle réunion. Identité : compte courant en équipe (participant
 * reconnu par son compte), nom du profil hors équipe (participant reconnu par son nom). Calculé sur les données déjà lues ;
 * les participants sont lus par `meetings.get` (droit vérifié sans trace) pour les réunions de la semaine et les réunions
 * sources des propositions, sans changer les lectures « sautées » ni le mode « Tous mes projets ».
 * U2 (audit du 18/12/2026, TRV-07) : s'y ajoutent l'élément daté dont la personne est responsable (`responsibleOn` : livrable, risque…)
 * et la réunion de la semaine sans aucun participant inscrit (poste à une seule personne, D-312). Choix de la session, à confirmer.
 *
 * Extension F du mandat D-288 (tranche X-F1) : « qu'est-ce qui attend une décision, et qui doit agir ».
 * - Chaque ligne de décision dit son décideur (rôle `assignee` du type) et sa date attendue (`rowMeta`, EXT-F-2a).
 * - La fin de l'étape courante d'un projet à étapes est une décision à prendre (EXT-F-1) : une ligne par projet, lue de
 *   `phases.overview` (libellé du jalon, date prévue, décideur attendu, points obligatoires restants), seulement pour l'écran
 *   (`stageExits`) et seulement si le droit est acquis ; refus ou échec dits (`exitsUnread`), jamais comptés comme lecture du
 *   contenu sautée.
 * - Choix de la session, à confirmer (EXT-F-2b, D-PIL-3) : en « Ce qui me concerne », les décisions et fins d'étape dont la personne
 *   est le décideur s'ajoutent à l'encart « Décisions à prendre » seulement (`deciding`, `exits`) ; `designatedOn` (droits) et
 *   `mine.itemIds` ne changent pas. Affichage seulement.
 *
 * Extension F, tranche X-F2 : « quel jalon risque de glisser ». Encart « Jalons à surveiller » (`MY_WORK_MILESTONES`) : jalons dépassés ou
 * proches et sortie de l'étape courante dépassée ou proche (lignes du centre de rappels), puis jalons menacés par un prédécesseur en retard
 * (conflits de `portfolio.dependencies`, règle du Gantt) — un seul calcul, `computeMilestoneWatch` du noyau. Lu seulement par l'écran
 * (`milestones`) ; dépendances lues seulement si un projet a un jalon et si le droit est acquis (sans trace) ; jours de travail lus comme
 * le centre de rappels. Choix de la session, à confirmer : en « Ce qui me concerne », un jalon dont la personne est responsable (nom exact)
 * ou une sortie d'étape dont elle est le décideur attendu. Affichage seulement.
 */
import type { MeetingSummary } from '../../../core/contracts/api/meetings';
import { designatedOn } from '../../../core/people/designation';
import { MY_WORK_ENCARTS } from '../../../core/ui/templates';
import type { DependencyEdge } from '../../../core/contracts/api/portfolio';
import type { Item, PhaseOverview, ProjectSummary, Proposal } from '../../../core/contracts/entities';
import type { MethodDefinition } from '../../../core/contracts/method';
import { computeCockpit, type CockpitEntry } from '../../../core/domain/cockpit';
import { addDays, formatDateFr, toIsoDate } from '../../../core/domain/dates';
import { dueThisWeek, openWithDue } from '../../../core/domain/my-work-week';
import { findType } from '../../../core/domain/method-model';
import { searchFold } from '../../../core/domain/search-text';
import { holderAbsenceText } from '../../../core/domain/role-absence';
import { calendarOfPersons, computeMilestoneWatch, hasItemTrait, type CalendarOfPerson, type MilestoneWatchLine } from '../../../core/reminders/compute';
import { lineDueLabel } from '../../../core/reminders/due-label';
import { call } from '../../api/client';
import { loadCalendarsByProject, type CalendarsByProject } from '../../api/workcal';
import { plural } from '../../components/text';
import { loadGenerations, readProjectRights, SupersededLoadError, type ProjectRights } from '../../components/permissions';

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

/** Tous les encarts connus de l'écran : ceux du modèle, puis « À faire cette semaine », puis « Jalons à surveiller ». */
export function myWorkEncarts(): readonly string[] {
  return [...MY_WORK_ENCARTS, MY_WORK_WEEK, MY_WORK_MILESTONES];
}

/** Fenêtre de l'encart replié « À venir » (UX-N11, D-422) : aujourd'hui + 30 jours. */
export const UPCOMING_DAYS = 30;

/** Lectures faites par projet. */
const READS = ['projects.get', 'items.list', 'meetings.list', 'proposals.list'] as const;
/** Droits lus : les lectures, plus `meetings.get` (participants, PIL-M), qui n'entre jamais dans les lectures sautées. */
const RIGHTS = [...READS, 'meetings.get'] as const;
/** Lecture des étapes (X-F1, fin d'étape à décider) : jamais dans les lectures sautées ; son refus ou son échec est dit à part. */
const EXITS_READ = 'phases.overview';
/** Lecture des dépendances (X-F2, jalons menacés) : jamais dans les lectures sautées ; son refus ou son échec est dit dans l'encart. */
const DEPS_READ = 'portfolio.dependencies';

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

/** Personne de l'écran : compte courant (équipe) ou nom du profil (individuel) ; `null` si aucun compte n'est choisi. */
export interface Me {
  name: string;
  accountId: string | null;
}

export interface ProjectWork {
  project: ProjectSummary;
  overdue: CockpitEntry[];
  decisions: CockpitEntry[];
  /** À faire cette semaine : éléments ouverts à échéance entre aujourd'hui et `weekEnd` (MT-SEMAINE) ; absent = rien. */
  week?: CockpitEntry[];
  /**
   * À venir (constat UX-N11, D-422) : éléments ouverts à échéance après la semaine de l'écran, jusqu'à `upcomingEnd` (aujourd'hui + 30
   * jours) ; absent = rien. Montré replié sous « À faire cette semaine ».
   */
  upcoming?: CockpitEntry[];
  /** Tous les éléments ouverts des types qui portent une échéance, quelle que soit la date (UX-N11, liste « Tous mes éléments ouverts »). */
  open?: CockpitEntry[];
  meetings: MeetingSummary[];
  proposals: Proposal[];
  /** Méthodes non lues faute de droit (aucun appel fait). */
  skipped: string[];
  /** Méthodes dont l'appel a échoué (erreur, pas un refus de droit). */
  failed: string[];
  /**
   * Ce qui me concerne (PIL-M) : éléments désignés et réunions où je suis participant, parmi ce qui est lu ; absent = rien.
   * `decidingIds` (X-F1, EXT-F-2b) : décisions ouvertes dont la personne est le décideur (affichage seulement, hors `itemIds`).
   * `openMeetingIds` (U2, TRV-07) : réunions comptées « à moi » parce qu'aucun participant n'y est inscrit (comprises dans `meetingIds`) ;
   * affichées en « Ce qui me concerne », mais elles ne décident pas du mode d'arrivée (`hasMine`).
   */
  mine?: { itemIds: string[]; meetingIds: string[]; meetingsUnread?: boolean; decidingIds?: string[]; openMeetingIds?: string[] };
  /** Fin de l'étape courante à décider (X-F1) : au plus une ligne ; absent = étapes non demandées par l'appelant. */
  exits?: StageExit[];
  /** Étapes non lues pour un projet à étapes : droit absent (`rights`) ou lecture en échec (`error`) ; absent = lues ou sans objet. */
  exitsUnread?: 'rights' | 'error';
  /** Vue « Ce qui me concerne » seulement (`scopeWork`) : décisions dont la personne est le décideur, hors décisions désignées. */
  deciding?: CockpitEntry[];
  /** Jalons à surveiller (X-F2) ; absent = non demandés par l'appelant. */
  watch?: WatchLine[];
  /** Jalons menacés non vérifiés : dépendances non lues faute de droit (`rights`) ou en échec (`error`) ; absent = lues ou sans jalon. */
  watchUnread?: 'rights' | 'error';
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
}

export type MyWorkScope = 'mine' | 'all';

/** Proposition d'une réunion où je suis participant. */
function proposalIsMine(p: ProjectWork, proposal: Proposal): boolean {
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
      const deciding = new Set(p.mine?.decidingIds ?? []);
      return {
        ...p,
        overdue: p.overdue.filter((e) => items.has(e.id)),
        decisions: p.decisions.filter((e) => items.has(e.id)),
        deciding: p.decisions.filter((e) => deciding.has(e.id) && !items.has(e.id)),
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
  // U2 : une réunion « à moi » faute de participant (et ses propositions) ne fait pas arriver sur « Ce qui me concerne ».
  const open = new Set(w.projects.flatMap((p) => p.mine?.openMeetingIds ?? []));
  return scopeWork(w, 'mine').projects.some(
    (p) =>
      (shown.has('overdue') && p.overdue.length > 0) ||
      (shown.has('decisions') && p.decisions.length > 0) ||
      (shown.has(MY_WORK_WEEK) && (p.week ?? []).length > 0) ||
      (shown.has('meetings-week') && p.meetings.some((m) => !open.has(m.item.id))) ||
      (shown.has('proposals') && p.proposals.some((x) => !(x.sourceId && open.has(x.sourceId)))),
  );
}

/**
 * Vrai si l'encart « Décisions à prendre » est affiché et qu'une décision ou une fin d'étape a pour décideur la personne de l'écran
 * (X-F1, EXT-F-2b ; choix de la session, à confirmer). Distinct de `hasMine` (désignation, D-PIL-3), qui ne change pas.
 */
export function hasDeciding(w: MyWork, encarts: readonly string[] = myWorkEncarts()): boolean {
  if (!encarts.includes('decisions')) return false;
  return scopeWork(w, 'mine').projects.some((p) => (p.deciding ?? []).length > 0 || (p.exits ?? []).length > 0);
}

/**
 * Vrai si l'encart « Jalons à surveiller » est affiché et qu'un jalon à surveiller concerne la personne de l'écran (responsable du jalon,
 * décideur attendu de la sortie d'étape ; X-F2, choix de la session, à confirmer). Distinct de `hasMine` (désignation), qui ne change pas.
 */
export function hasWatching(w: MyWork, encarts: readonly string[] = myWorkEncarts()): boolean {
  if (!encarts.includes(MY_WORK_MILESTONES)) return false;
  return w.projects.some((p) => (p.watch ?? []).some((l) => l.mine));
}

/**
 * Pourquoi « Ce qui me concerne » peut être incomplet (G6) : `rights` — lecture sautée faute de droit, ou participants des réunions
 * illisibles (`meetings.get` refusé), ou étapes non lues faute de droit (X-F1) ; `errors` — lecture en échec (erreur, pas un droit),
 * lecture des étapes comprise (X-F1). L'écran le dit au lieu d'affirmer que rien
 * ne concerne la personne.
 */
export function mineCoverage(w: MyWork): { rights: boolean; errors: boolean } {
  return {
    rights: w.projects.some((p) => p.skipped.length > 0 || p.mine?.meetingsUnread === true || p.exitsUnread === 'rights' || p.watchUnread === 'rights'),
    errors: w.projects.some((p) => p.failed.length > 0 || p.exitsUnread === 'error' || p.watchUnread === 'error'),
  };
}

/**
 * Mémoire du mode de « Mon travail » pour la personne de l'écran (PIL-M) : mode par défaut figé au premier chargement qui a des
 * projets, choix fait pendant la visite. `person` : clé de la personne (`''` sans identité connue : rien n'est figé, seul un choix
 * explicite est gardé).
 */
export interface ScopeMemory {
  person: string;
  initial: MyWorkScope | null;
  chosen: MyWorkScope | null;
}

/** Clé de la personne d'un chargement ; `null` sans identité (aucun compte choisi, aucun nom, lecture en échec). */
export function personKeyOf(w: MyWork): string | null {
  return w.me ? `${w.me.accountId ?? ''}|${w.me.name}` : null;
}

/**
 * Mode par défaut selon les données : tout si rien de ce qui est affiché ne concerne la personne, sinon ce qui la concerne ; le
 * décideur d'une décision ou d'une fin d'étape affichée arrive aussi sur ce qui le concerne (X-F1, EXT-F-2b), comme le responsable d'un
 * jalon à surveiller (X-F2).
 */
export function defaultScope(w: MyWork, encarts: readonly string[]): MyWorkScope {
  return w.activeCount > 0 && !hasMine(w, encarts) && !hasDeciding(w, encarts) && !hasWatching(w, encarts) ? 'all' : 'mine';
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

/** Mode affiché : choix de la visite, sinon mode figé, sinon calculé sur les données (aucun affichage intermédiaire). */
export function scopeOf(mem: ScopeMemory | null, w: MyWork | undefined, encarts: readonly string[]): MyWorkScope {
  return mem?.chosen ?? mem?.initial ?? (w ? defaultScope(w, encarts) : 'mine');
}

/**
 * Listes complètes de « Mon travail » (UI-09, constat C04) : les encarts « En retard » et « Décisions à prendre »
 * sont tronqués à douze lignes ; « Voir les N éléments » ouvre la catégorie entière. Tout est calculé ici sur les
 * données déjà chargées — aucune API d'agrégation nouvelle, aucun calcul de retard ou de décision modifié.
 */

/** Catégories dont la liste peut être ouverte en entier (les deux encarts tronqués à douze lignes). */
export type MyWorkListKind = 'overdue' | 'decisions' | 'week' | 'upcoming' | 'open';

/** Élément d'une liste complète : l'entrée du cockpit et son projet d'origine (avec son état de lecture). */
export interface MyWorkRow {
  p: ProjectWork;
  e: CockpitEntry;
}

/**
 * Lectures dont dépend chaque catégorie (`loadProject`) : leur refus ou leur échec rend la liste incomplète —
 * la liste complète le dit, comme l'écran le fait déjà au niveau des projets.
 */
export const MY_WORK_LIST_READS: Record<MyWorkListKind, readonly string[]> = {
  overdue: ['projects.get', 'items.list'],
  decisions: ['projects.get', 'items.list'],
  week: ['projects.get', 'items.list'],
  upcoming: ['projects.get', 'items.list'],
  open: ['projects.get', 'items.list'],
};

/**
 * Tous les éléments d'une catégorie, dans le même ordre que l'encart (projets puis ordre du noyau), sans limite. « Décisions » en
 * « Ce qui me concerne » : les décisions désignées, puis celles dont la personne est le décideur (X-F1), dans l'encart comme dans la
 * liste complète.
 */
export function workRows(w: MyWork | undefined, kind: MyWorkListKind): MyWorkRow[] {
  return (w?.projects ?? []).flatMap((p) => [...(p[kind] ?? []), ...(kind === 'decisions' ? (p.deciding ?? []) : [])].map((e) => ({ p, e })));
}

/**
 * Filtre non destructif de la liste complète : recherche sur la référence, le titre et le nom du projet (même
 * triptyque que l'écran « Réunions ») ; `projectId` vide = tous les projets. La liste passée n'est pas modifiée.
 */
export function filterWorkRows(rows: readonly MyWorkRow[], query: string, projectId: string): MyWorkRow[] {
  const q = searchFold(query.trim());
  return rows.filter(
    ({ p, e }) => (projectId === '' || p.project.id === projectId) && (!q || searchFold(`${p.project.code ?? ''} ${e.ref} ${e.title} ${p.project.name}`).includes(q)),
  );
}

/** Projets dont la lecture de la catégorie est partielle (droit refusé) ou en échec : la liste peut être incomplète. */
export function listCoverage(w: MyWork, kind: MyWorkListKind): { partial: number; failed: number } {
  const reads = MY_WORK_LIST_READS[kind];
  return {
    partial: w.projects.filter((p) => p.skipped.some((m) => reads.includes(m))).length,
    failed: w.projects.filter((p) => p.failed.some((m) => reads.includes(m))).length,
  };
}

/**
 * Ligne secondaire d'un élément — identique dans l'encart et la liste. Retards et semaine : projet, personne, échéance. Décisions
 * (X-F1, EXT-F-2a) : projet, état, décideur (dit « non renseigné » s'il manque) et date attendue.
 */
export function rowMeta(kind: MyWorkListKind, { p, e }: MyWorkRow): string {
  const parts =
    kind !== 'decisions'
      ? [p.project.name, e.assignee, e.date ? `échéance ${formatDateFr(e.date)}` : null]
      : [p.project.name, e.stateLabel, e.assignee ? `décideur : ${e.assignee}` : 'décideur non renseigné', e.date ? `attendue le ${formatDateFr(e.date)}` : null];
  return parts.filter(Boolean).join(' · ');
}

/**
 * Référence affichée d'un élément (U2, constat PAR-T19) : quand l'écran mêle plusieurs projets, le code du projet la précède (« MSG A-1 »),
 * pour ne pas confondre deux « A-1 » de projets différents ; un projet sans code garde la référence seule (son nom est sur la ligne).
 */
export function refLabel(w: MyWork | undefined, p: ProjectWork, ref: string): string {
  const code = p.project.code?.trim();
  return code && (w?.projects.length ?? 0) > 1 ? `${code} ${ref}` : ref;
}

/**
 * Retards de tous les projets cachés par « Ce qui me concerne » (U2, constat PAR-04) : nombre d'éléments en retard de `loaded` (données
 * entières) qui ne sont pas à la personne. L'écran le dit au lieu d'affirmer « aucun retard ».
 */
export function hiddenOverdue(loaded: MyWork | undefined, scope: MyWorkScope): number {
  if (!loaded || scope !== 'mine') return 0;
  return workRows(loaded, 'overdue').length - workRows(scopeWork(loaded, 'mine'), 'overdue').length;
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

/** Projets à étapes dont les étapes n'ont pas été lues : droit absent ou lecture en échec (X-F1) — l'encart le dit. */
export function exitCoverage(w: MyWork): { rights: number; errors: number } {
  return { rights: w.projects.filter((p) => p.exitsUnread === 'rights').length, errors: w.projects.filter((p) => p.exitsUnread === 'error').length };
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
 * avec les jours de la personne responsable (sinon de l'équipe). Jours de travail non lus : jours du calendrier (l'encart le dit). `null` pour
 * une ligne sans date (elle dit déjà « date non planifiée »).
 */
export function watchDue(l: WatchLine): string | null {
  return l.date === null ? null : lineDueLabel(l);
}

/** Ce que l'encart « Jalons à surveiller » n'a pas pu vérifier (X-F2) : dépendances et étapes non lues, par projet ; jours de travail. */
export function watchCoverage(w: MyWork): { dependencies: { rights: number; errors: number }; workdays: boolean } {
  return {
    dependencies: { rights: w.projects.filter((p) => p.watchUnread === 'rights').length, errors: w.projects.filter((p) => p.watchUnread === 'error').length },
    workdays: w.workdaysUnread === true,
  };
}

/**
 * Fin de l'étape courante à décider, d'après la vue du noyau (`phases.overview`) : étape courante encore active ; libellé du jalon,
 * date prévue et points obligatoires tels que le noyau les rend ; décideur attendu = rôle `deciderRole` de la méthode et sa personne
 * attribuée (même lecture que l'onglet « Étapes et jalons »). La personne de l'écran est ce décideur si le rôle porte son compte (en
 * équipe), sinon si le nom attribué est exactement le sien (comparaison de `designatedOn`, sans normalisation).
 */
export function stageExitOf(def: MethodDefinition, o: PhaseOverview, me: Me | null): StageExit | null {
  const current = o.phases.find((ph) => ph.key === o.current && ph.status === 'active');
  if (!current) return null;
  const roleKey = def.phases.find((ph) => ph.key === current.key)?.exit?.deciderRole;
  const role = roleKey ? o.roles?.find((r) => r.key === roleKey) : undefined;
  const mine =
    !!me &&
    !!role?.person &&
    (me.accountId && role.accountId ? role.accountId === me.accountId : me.name !== '' && role.person === me.name);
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
export async function loadMyWork(resolveMe?: () => Promise<Me | null>, opts: { stageExits?: boolean; milestones?: boolean } = {}): Promise<MyWork> {
  const isLatest = generations.start();
  const today = toIsoDate(new Date());
  const weekEnd = addDays(today, 6);
  // « À venir » (UX-N11) : du lendemain de la semaine de l'écran à aujourd'hui + 30 jours.
  const upcomingEnd = addDays(today, UPCOMING_DAYS);
  // `stageExits` (X-F1) et `milestones` (X-F2) : seul l'écran lit les étapes, les dépendances et les jours de travail ; les autres
  // appelants gardent leur suite d'appels.
  const exits = opts.stageExits === true;
  const watch = opts.milestones === true;
  const rights = await readProjectRights([...(resolveMe ? RIGHTS : READS), ...(exits || watch ? [EXITS_READ] : []), ...(watch ? [DEPS_READ] : [])], isLatest);
  // Écran quitté ou chargement dépassé : pas de lecture d'identité (G4).
  rights.ensureCurrent();
  const me = resolveMe ? await resolveMe() : null;
  rights.ensureCurrent();
  // F3D (D-136, Q3) : une copie rendue sort de « Mon travail » ; elle reste dans la liste des projets.
  const projects = (await call('projects.list', { status: ['active'] })).filter((p) => p.handedBack === undefined);
  // Jalons à surveiller (X-F2) : jours de travail lus une fois, comme le centre de rappels (`workcal.get`, toujours permise) ; en échec, la
  // proximité reste comptée en jours du calendrier et l'encart le dit.
  let calendars: CalendarsByProject | null = null;
  let workdaysUnread = false;
  if (watch && projects.length > 0) {
    rights.ensureCurrent();
    try {
      calendars = await loadCalendarsByProject();
    } catch (e) {
      if (e instanceof SupersededLoadError) throw e;
      workdaysUnread = true;
    }
  }
  const watchCtx: WatchContext | null = watch ? { today, calendars, common: calendars ? calendarOfPersons(calendars.common, today) : null } : null;
  // Projets lus en parallèle (chargement court : moins de temps exposé à un changement de compte, mesuré,
  // LIV-20261006-0735-U) ; aucun appel d'un chargement dépassé.
  const rows = await Promise.all(projects.map((project) => loadProject(project, rights, today, weekEnd, me, exits, watchCtx)));
  // Aucun projet actif : dire s'il en existe de clôturés ou d'archivés (la personne ne doit pas croire avoir perdu son projet).
  const otherCount = projects.length === 0 ? (await call('projects.list', { status: ['closed', 'archived'] })).filter((p) => p.handedBack === undefined).length : 0;
  return { today, weekEnd, upcomingEnd, projects: rows, activeCount: projects.length, otherCount, me, ...(workdaysUnread ? { workdaysUnread } : {}) };
}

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

/**
 * Personne de l'écran : la fiche « moi » de la liste des personnes (D-319 : sa marque suit la fiche quand elle est renommée, ses champs
 * « personne » aussi) ; sans fiche « moi » ou liste illisible, le nom du profil ; `null` sans nom ou si la lecture échoue (« Mon travail »
 * reste affiché en entier).
 */
export async function currentPerson(): Promise<Me | null> {
  try {
    const list = await call('people.list', undefined).catch(() => null);
    const own = list?.people.find((p) => p.me);
    if (own) return { name: own.name, accountId: null };
    const name = (await call('profile.get')).name.trim();
    return name ? { name, accountId: null } : null;
  } catch {
    return null;
  }
}

/**
 * U2 (constat TRV-07 de l'audit du 18/12/2026) : élément dont la personne est **responsable** — type qui porte une échéance (rôle `due`) et
 * un responsable (rôle `assignee`), valeur égale au nom exact (même comparaison que `designatedOn`, sans normalisation). Couvre un livrable,
 * un risque, un document à rédiger… que `designatedOn` (actions seulement) ne voit pas. Une décision (date sans échéance) n'y entre pas :
 * son décideur reste traité à part (`decidingIds`, X-F1). Affichage de « Mon travail » seulement : `designatedOn` (droits) ne change pas.
 */
export function responsibleOn(def: MethodDefinition, item: Item, name: string): boolean {
  if (name === '' || item.deletedAt) return false;
  const type = findType(def, item.typeKey);
  const key = type?.roles?.assignee;
  if (!key || !type?.roles?.due) return false;
  const value = item.fields[key];
  return Array.isArray(value) ? value.includes(name) : value === name;
}

async function loadProject(project: ProjectSummary, rights: ProjectRights, today: string, weekEnd: string, me: Me | null, withExits: boolean, watchCtx: WatchContext | null): Promise<ProjectWork> {
  let can: (method: string) => boolean;
  try {
    can = await rights.forProject(project.id, project.copy === true);
  } catch (e) {
    if (e instanceof SupersededLoadError) throw e;
    // Un projet devenu illisible ne masque pas les autres projets de l'espace ; signaler les lectures manquantes.
    return { project, overdue: [], decisions: [], week: [], meetings: [], proposals: [], skipped: [], failed: [...READS], mine: { itemIds: [], meetingIds: [] } };
  }
  const skipped: string[] = [];
  const failed: string[] = [];
  const ifCan = async <T,>(method: string, fn: () => Promise<T>, empty: T): Promise<T> => {
    if (!can(method)) {
      skipped.push(method);
      return empty;
    }
    // Chargement dépassé (relecture après un changement de compte) ou écran quitté : plus aucun appel.
    rights.ensureCurrent();
    try {
      return await fn();
    } catch {
      failed.push(method);
      return empty;
    }
  };
  const detail = await ifCan('projects.get', () => call('projects.get', { id: project.id }), null);
  const items = await ifCan('items.list', () => call('items.list', { projectId: project.id }), []);
  const cockpit = detail ? computeCockpit(detail.method.definition, items, today) : null;
  const meetings = await ifCan('meetings.list', () => call('meetings.list', { projectId: project.id }), [] as MeetingSummary[]);
  const proposals = await ifCan('proposals.list', () => call('proposals.list', { projectId: project.id, status: ['pending'] }), [] as Proposal[]);
  const week = meetings.filter((m) => !!m.date && m.date >= today && m.date <= weekEnd && m.category !== 'cancelled');
  // Ce qui me concerne (PIL-M) : éléments désignés parmi les éléments lus ; réunions dont je suis participant, parmi celles de la
  // semaine et les sources des propositions (participants lus seulement si `meetings.get` est permis ; refus ou échec : non compté,
  // sans toucher aux lectures sautées ni en échec).
  const def = detail?.method.definition;
  const itemIds = me && def ? items.filter((i) => designatedOn({ typeKey: i.typeKey, subject: { fields: i.fields } }, me.name, def) || responsibleOn(def, i, me.name)).map((i) => i.id) : [];
  const toCheck = [...new Set([...week.map((m) => m.item.id), ...proposals.filter((x) => x.sourceKind === 'meeting' && x.sourceId).map((x) => x.sourceId!)])];
  const meetingIds: string[] = [];
  const openMeetingIds: string[] = [];
  const meetingsUnread = !!me && toCheck.length > 0 && !can('meetings.get');
  if (me && toCheck.length > 0 && can('meetings.get')) {
    for (const meetingId of toCheck) {
      rights.ensureCurrent();
      try {
        const detail = await call('meetings.get', { meetingId });
        const isMe = (p: { accountId: string | null; name: string }) => (me.accountId ? p.accountId === me.accountId : p.name === me.name);
        // U2 (TRV-07) : une réunion sans aucun participant inscrit n'appartient à personne d'autre ; sur ce poste à une seule
        // personne (D-312, identité sans compte), elle est à préparer par elle.
        if (detail.participants.some(isMe)) meetingIds.push(meetingId);
        else if (detail.participants.length === 0 && !me.accountId) {
          meetingIds.push(meetingId);
          openMeetingIds.push(meetingId);
        }
      } catch (e) {
        if (e instanceof SupersededLoadError) throw e;
      }
    }
  }
  // Décisions dont je suis le décideur (X-F1, EXT-F-2b) : rôle `assignee` du type, au nom exact (même comparaison que la désignation).
  const decisions = cockpit?.pendingDecisions ?? [];
  const decidingIds = me && me.name !== '' ? decisions.filter((e) => e.assignee === me.name).map((e) => e.id) : [];
  // Fin de l'étape courante (X-F1, EXT-F-1) : projet à étapes seulement ; droit absent ou échec dits, jamais une lecture sautée. Même
  // lecture pour la sortie d'étape des jalons à surveiller (X-F2) : un seul appel.
  const phased = (withExits || watchCtx !== null) && !!def && def.phases.length > 0;
  let exits: StageExit[] | undefined = withExits ? [] : undefined;
  let exitsUnread: 'rights' | 'error' | undefined;
  let overview: PhaseOverview | null = null;
  if (phased && !project.copy) {
    if (!can(EXITS_READ)) exitsUnread = 'rights';
    else {
      rights.ensureCurrent();
      try {
        overview = await call('phases.overview', { projectId: project.id });
        const x = stageExitOf(def, overview, me);
        if (withExits) exits = x ? [x] : [];
      } catch (e) {
        if (e instanceof SupersededLoadError) throw e;
        exitsUnread = 'error';
      }
    }
  }
  const watched = watchCtx && def ? await watchOf(project, def, items, overview, me, can, rights, watchCtx) : null;
  return {
    project,
    overdue: cockpit?.overdue ?? [],
    week: detail ? dueThisWeek(detail.method.definition, items, today, weekEnd) : [],
    upcoming: detail ? dueThisWeek(detail.method.definition, items, addDays(weekEnd, 1), addDays(today, UPCOMING_DAYS)) : [],
    open: detail ? openWithDue(detail.method.definition, items) : [],
    decisions,
    meetings: week,
    proposals,
    skipped,
    failed,
    mine: { itemIds, meetingIds, meetingsUnread, decidingIds, ...(openMeetingIds.length > 0 ? { openMeetingIds } : {}) },
    ...(exits ? { exits } : {}),
    ...(exitsUnread ? { exitsUnread } : {}),
    ...(watchCtx ? { watch: watched?.lines ?? [] } : {}),
    ...(watched?.unread ? { watchUnread: watched.unread } : {}),
  };
}

/**
 * Jalons à surveiller d'un projet (X-F2, EXT-F-3) : `computeMilestoneWatch` du noyau sur les données déjà lues, plus les arêtes de
 * `portfolio.dependencies` — lues seulement si le projet a un jalon (type de trait « jalon ») et si le droit est acquis (sans trace) ; refus
 * ou échec dits (`unread`), jamais une lecture sautée. Copie partielle : rien (comme les rappels), aucun appel.
 */
async function watchOf(
  project: ProjectSummary,
  def: MethodDefinition,
  items: Item[],
  overview: PhaseOverview | null,
  me: Me | null,
  can: (method: string) => boolean,
  rights: ProjectRights,
  ctx: WatchContext,
): Promise<{ lines: WatchLine[]; unread?: 'rights' | 'error' }> {
  if (project.copy) return { lines: [] };
  const hasMilestone = items.some((i) => !i.deletedAt && hasItemTrait(def, i, 'milestone'));
  let edges: DependencyEdge[] = [];
  let unread: 'rights' | 'error' | undefined;
  if (hasMilestone) {
    if (!can(DEPS_READ)) unread = 'rights';
    else {
      rights.ensureCurrent();
      try {
        edges = (await call('portfolio.dependencies', { today: ctx.today, projectId: project.id })).edges;
      } catch (e) {
        if (e instanceof SupersededLoadError) throw e;
        unread = 'error';
      }
    }
  }
  const exit = overview ? stageExitOf(def, overview, me) : null;
  const phases = overview ? { current: overview.current, phases: overview.phases } : null;
  const lines = computeMilestoneWatch(
    [{ id: project.id, name: project.name, definition: def, items, phases, canRead: can, ...projectCalendar(ctx, project.id) }],
    ctx.today,
    ctx.common,
    edges,
  ).map((l) => ({ ...l, mine: l.itemId === null ? !!exit?.mine && exit.phaseKey === l.phaseKey : !!me && me.name !== '' && l.assignee === me.name }));
  return { lines, ...(unread ? { unread } : {}) };
}
