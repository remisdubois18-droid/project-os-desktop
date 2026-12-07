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
 */
import type { MeetingSummary } from '../../../core/contracts/api/meetings';
import { designatedOn } from '../../../core/access/designation';
import { MY_WORK_ENCARTS } from '../../../core/ui/templates';
import type { PhaseOverview, ProjectSummary, Proposal } from '../../../core/contracts/entities';
import type { MethodDefinition } from '../../../core/contracts/method';
import { computeCockpit, type CockpitEntry } from '../../../core/domain/cockpit';
import { addDays, formatDateFr, toIsoDate } from '../../../core/domain/dates';
import { dueThisWeek } from '../../../core/domain/my-work-week';
import { searchFold } from '../../../core/domain/search-text';
import { call, callFor } from '../../api/client';
import { plural } from '../../components/text';
import { loadGenerations, readProjectRights, SupersededLoadError, type ProjectRights } from '../../components/permissions';

/**
 * Encart « À faire cette semaine » (MT-SEMAINE) : clé ajoutée ici, après les encarts du modèle (`MY_WORK_ENCARTS`, contrat d'un
 * autre chantier — voir la demande au coordinateur de la fiche) ; une disposition enregistrée sans cette clé la reçoit à la fin.
 */
export const MY_WORK_WEEK = 'this-week';

/** Tous les encarts connus de l'écran : ceux du modèle, puis « À faire cette semaine ». */
export function myWorkEncarts(): readonly string[] {
  return [...MY_WORK_ENCARTS, MY_WORK_WEEK];
}

/** Lectures faites par projet. */
const READS = ['projects.get', 'items.list', 'meetings.list', 'proposals.list'] as const;
/** Droits lus : les lectures, plus `meetings.get` (participants, PIL-M), qui n'entre jamais dans les lectures sautées. */
const RIGHTS = [...READS, 'meetings.get'] as const;
/** Lecture des étapes (X-F1, fin d'étape à décider) : jamais dans les lectures sautées ; son refus ou son échec est dit à part. */
const EXITS_READ = 'phases.overview';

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
  meetings: MeetingSummary[];
  proposals: Proposal[];
  /** Méthodes non lues faute de droit (aucun appel fait). */
  skipped: string[];
  /** Méthodes dont l'appel a échoué (erreur, pas un refus de droit). */
  failed: string[];
  /**
   * Ce qui me concerne (PIL-M) : éléments désignés et réunions où je suis participant, parmi ce qui est lu ; absent = rien.
   * `decidingIds` (X-F1, EXT-F-2b) : décisions ouvertes dont la personne est le décideur (affichage seulement, hors `itemIds`).
   */
  mine?: { itemIds: string[]; meetingIds: string[]; meetingsUnread?: boolean; decidingIds?: string[] };
  /** Fin de l'étape courante à décider (X-F1) : au plus une ligne ; absent = étapes non demandées par l'appelant. */
  exits?: StageExit[];
  /** Étapes non lues pour un projet à étapes : droit absent (`rights`) ou lecture en échec (`error`) ; absent = lues ou sans objet. */
  exitsUnread?: 'rights' | 'error';
  /** Vue « Ce qui me concerne » seulement (`scopeWork`) : décisions dont la personne est le décideur, hors décisions désignées. */
  deciding?: CockpitEntry[];
}

export interface MyWork {
  today: string;
  weekEnd: string;
  projects: ProjectWork[];
  /** Projets actifs listés (avant lecture du détail). */
  activeCount: number;
  /** Projets clôturés ou archivés (lus seulement s'il n'y a aucun projet actif : message de la liste vide, W4-6). */
  otherCount?: number;
  /** Personne de l'écran (PIL-M) ; absente ou `null` : rien ne la concerne. */
  me?: Me | null;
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
        week: (p.week ?? []).filter((e) => items.has(e.id)),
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
      (shown.has('overdue') && p.overdue.length > 0) ||
      (shown.has('decisions') && p.decisions.length > 0) ||
      (shown.has(MY_WORK_WEEK) && (p.week ?? []).length > 0) ||
      (shown.has('meetings-week') && p.meetings.length > 0) ||
      (shown.has('proposals') && p.proposals.length > 0),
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
 * Pourquoi « Ce qui me concerne » peut être incomplet (G6) : `rights` — lecture sautée faute de droit, ou participants des réunions
 * illisibles (`meetings.get` refusé), ou étapes non lues faute de droit (X-F1) ; `errors` — lecture en échec (erreur, pas un droit),
 * lecture des étapes comprise (X-F1). L'écran le dit au lieu d'affirmer que rien
 * ne concerne la personne.
 */
export function mineCoverage(w: MyWork): { rights: boolean; errors: boolean } {
  return {
    rights: w.projects.some((p) => p.skipped.length > 0 || p.mine?.meetingsUnread === true || p.exitsUnread === 'rights'),
    errors: w.projects.some((p) => p.failed.length > 0 || p.exitsUnread === 'error'),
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
 * décideur d'une décision ou d'une fin d'étape affichée arrive aussi sur ce qui le concerne (X-F1, EXT-F-2b).
 */
export function defaultScope(w: MyWork, encarts: readonly string[]): MyWorkScope {
  return w.activeCount > 0 && !hasMine(w, encarts) && !hasDeciding(w, encarts) ? 'all' : 'mine';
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
export type MyWorkListKind = 'overdue' | 'decisions' | 'week';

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
    ({ p, e }) => (projectId === '' || p.project.id === projectId) && (!q || searchFold(`${e.ref} ${e.title} ${p.project.name}`).includes(q)),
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
    kind === 'overdue' || kind === 'week'
      ? [p.project.name, e.assignee, e.date ? `échéance ${formatDateFr(e.date)}` : null]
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
    x.plannedEnd ? `attendue le ${formatDateFr(x.plannedEnd)}` : 'date non planifiée',
    x.missingPoints > 0 ? `${plural(x.missingPoints, 'point obligatoire', 'points obligatoires')} à décider avant` : null,
  ]
    .filter(Boolean)
    .join(' · ');
}

/** Projets à étapes dont les étapes n'ont pas été lues : droit absent ou lecture en échec (X-F1) — l'encart le dit. */
export function exitCoverage(w: MyWork): { rights: number; errors: number } {
  return { rights: w.projects.filter((p) => p.exitsUnread === 'rights').length, errors: w.projects.filter((p) => p.exitsUnread === 'error').length };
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
export async function loadMyWork(resolveMe?: () => Promise<Me | null>, opts: { stageExits?: boolean } = {}): Promise<MyWork> {
  const isLatest = generations.start();
  const today = toIsoDate(new Date());
  const weekEnd = addDays(today, 6);
  // `stageExits` (X-F1) : seul l'écran lit les étapes ; les autres appelants gardent leur suite d'appels.
  const exits = opts.stageExits === true;
  const rights = await readProjectRights([...(resolveMe ? RIGHTS : READS), ...(exits ? [EXITS_READ] : [])], isLatest);
  // Écran quitté ou chargement dépassé : pas de lecture d'identité (G4).
  rights.ensureCurrent();
  const me = resolveMe ? await resolveMe() : null;
  rights.ensureCurrent();
  // F3D (D-136, Q3) : une copie rendue sort de « Mon travail » ; elle reste dans la liste des projets.
  const projects = (await callFor(rights.account, 'projects.list', { status: ['active'] })).filter((p) => p.handedBack === undefined);
  // Projets lus en parallèle (chargement court : moins de temps exposé à un changement de compte, mesuré,
  // LIV-20261006-0735-U) ; aucun appel d'un chargement dépassé.
  const rows = await Promise.all(projects.map((project) => loadProject(project, rights, today, weekEnd, me, exits)));
  // Aucun projet actif : dire s'il en existe de clôturés ou d'archivés (la personne ne doit pas croire avoir perdu son projet).
  const otherCount = projects.length === 0 ? (await callFor(rights.account, 'projects.list', { status: ['closed', 'archived'] })).filter((p) => p.handedBack === undefined).length : 0;
  return { today, weekEnd, projects: rows, activeCount: projects.length, otherCount, me };
}

/**
 * Personne de l'écran : compte courant en équipe ; nom du profil hors équipe ; `null` en équipe sans compte choisi, sans nom, ou si
 * la lecture échoue (« Mon travail » reste affiché en entier plutôt que de tomber).
 */
export async function currentPerson(): Promise<Me | null> {
  try {
    const status = await call('access.status');
    if (status.team) return status.currentAccount ? { name: status.currentAccount.name, accountId: status.currentAccount.id } : null;
    const name = (await call('profile.get')).name.trim();
    return name ? { name, accountId: null } : null;
  } catch {
    return null;
  }
}

async function loadProject(project: ProjectSummary, rights: ProjectRights, today: string, weekEnd: string, me: Me | null, withExits: boolean): Promise<ProjectWork> {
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
  const detail = await ifCan('projects.get', () => callFor(rights.account, 'projects.get', { id: project.id }), null);
  const items = await ifCan('items.list', () => callFor(rights.account, 'items.list', { projectId: project.id }), []);
  const cockpit = detail ? computeCockpit(detail.method.definition, items, today) : null;
  const meetings = await ifCan('meetings.list', () => callFor(rights.account, 'meetings.list', { projectId: project.id }), [] as MeetingSummary[]);
  const proposals = await ifCan('proposals.list', () => callFor(rights.account, 'proposals.list', { projectId: project.id, status: ['pending'] }), [] as Proposal[]);
  const week = meetings.filter((m) => !!m.date && m.date >= today && m.date <= weekEnd && m.category !== 'cancelled');
  // Ce qui me concerne (PIL-M) : éléments désignés parmi les éléments lus ; réunions dont je suis participant, parmi celles de la
  // semaine et les sources des propositions (participants lus seulement si `meetings.get` est permis ; refus ou échec : non compté,
  // sans toucher aux lectures sautées ni en échec).
  const def = detail?.method.definition;
  const itemIds = me && def ? items.filter((i) => designatedOn({ typeKey: i.typeKey, subject: { fields: i.fields } }, me.name, def)).map((i) => i.id) : [];
  const toCheck = [...new Set([...week.map((m) => m.item.id), ...proposals.filter((x) => x.sourceKind === 'meeting' && x.sourceId).map((x) => x.sourceId!)])];
  const meetingIds: string[] = [];
  const meetingsUnread = !!me && toCheck.length > 0 && !can('meetings.get');
  if (me && toCheck.length > 0 && can('meetings.get')) {
    for (const meetingId of toCheck) {
      rights.ensureCurrent();
      try {
        const detail = await callFor(rights.account, 'meetings.get', { meetingId });
        const isMe = (p: { accountId: string | null; name: string }) => (me.accountId ? p.accountId === me.accountId : p.name === me.name);
        if (detail.participants.some(isMe)) meetingIds.push(meetingId);
      } catch (e) {
        if (e instanceof SupersededLoadError) throw e;
      }
    }
  }
  // Décisions dont je suis le décideur (X-F1, EXT-F-2b) : rôle `assignee` du type, au nom exact (même comparaison que la désignation).
  const decisions = cockpit?.pendingDecisions ?? [];
  const decidingIds = me && me.name !== '' ? decisions.filter((e) => e.assignee === me.name).map((e) => e.id) : [];
  // Fin de l'étape courante (X-F1, EXT-F-1) : projet à étapes seulement ; droit absent ou échec dits, jamais une lecture sautée.
  const phased = withExits && !!def && def.phases.length > 0;
  let exits: StageExit[] | undefined = withExits ? [] : undefined;
  let exitsUnread: 'rights' | 'error' | undefined;
  if (phased && !project.copy) {
    if (!can(EXITS_READ)) exitsUnread = 'rights';
    else {
      rights.ensureCurrent();
      try {
        const o = await callFor(rights.account, 'phases.overview', { projectId: project.id });
        const x = stageExitOf(def, o, me);
        exits = x ? [x] : [];
      } catch (e) {
        if (e instanceof SupersededLoadError) throw e;
        exitsUnread = 'error';
      }
    }
  }
  return {
    project,
    overdue: cockpit?.overdue ?? [],
    week: detail ? dueThisWeek(detail.method.definition, items, today, weekEnd) : [],
    decisions,
    meetings: week,
    proposals,
    skipped,
    failed,
    mine: { itemIds, meetingIds, meetingsUnread, decidingIds },
    ...(exits ? { exits } : {}),
    ...(exitsUnread ? { exitsUnread } : {}),
  };
}
