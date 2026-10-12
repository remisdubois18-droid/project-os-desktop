/**
 * Données de « Mon travail » (chantier U, lot U3 ; R-50 Q2 ; REP-20261005-1230-U, U-10 (c)) : API existantes par
 * projet actif lisible (`projects.get` pour la méthode, `items.list`, `meetings.list`, `proposals.list`), retards et
 * décisions calculés par le noyau (`computeCockpit`), jamais recalculés à l'écran. Droits lus sans trace
 * (`access.myPermissions`) : une fois pour l'espace, puis par projet seulement si une lecture n'est pas accordée pour
 * l'espace entier (`readProjectRights`, MC73-UB-7) ; une méthode refusée n'est pas appelée, rien n'est inscrit au
 * Journal. Un chargement dépassé ou un écran quitté n'appelle plus le noyau (LIV-20261006-0735-U).
 */
import type { MeetingSummary } from '../../../core/contracts/api/meetings';
import type { ProjectSummary, Proposal } from '../../../core/contracts/entities';
import { computeCockpit, type CockpitEntry } from '../../../core/domain/cockpit';
import { addDays, formatDateFr, toIsoDate } from '../../../core/domain/dates';
import { call } from '../../api/client';
import { loadGenerations, readProjectRights, SupersededLoadError, type ProjectRights } from '../../components/permissions';

/** Lectures faites par projet. */
const READS = ['projects.get', 'items.list', 'meetings.list', 'proposals.list'] as const;

export interface ProjectWork {
  project: ProjectSummary;
  overdue: CockpitEntry[];
  decisions: CockpitEntry[];
  meetings: MeetingSummary[];
  proposals: Proposal[];
  /** Méthodes non lues faute de droit (aucun appel fait). */
  skipped: string[];
  /** Méthodes dont l'appel a échoué (erreur, pas un refus de droit). */
  failed: string[];
}

export interface MyWork {
  today: string;
  weekEnd: string;
  projects: ProjectWork[];
  /** Projets actifs listés (avant lecture du détail). */
  activeCount: number;
}

/**
 * Listes complètes de « Mon travail » (UI-09, constat C04) : les encarts « En retard » et « Décisions à prendre »
 * sont tronqués à douze lignes ; « Voir les N éléments » ouvre la catégorie entière. Tout est calculé ici sur les
 * données déjà chargées — aucune API d'agrégation nouvelle, aucun calcul de retard ou de décision modifié.
 */

/** Catégories dont la liste peut être ouverte en entier (les deux encarts tronqués à douze lignes). */
export type MyWorkListKind = 'overdue' | 'decisions';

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
};

/** Tous les éléments d'une catégorie, dans le même ordre que l'encart (projets puis ordre du noyau), sans limite. */
export function workRows(w: MyWork | undefined, kind: MyWorkListKind): MyWorkRow[] {
  return (w?.projects ?? []).flatMap((p) => p[kind].map((e) => ({ p, e })));
}

/**
 * Filtre non destructif de la liste complète : recherche sur la référence, le titre et le nom du projet (même
 * triptyque que l'écran « Réunions ») ; `projectId` vide = tous les projets. La liste passée n'est pas modifiée.
 */
export function filterWorkRows(rows: readonly MyWorkRow[], query: string, projectId: string): MyWorkRow[] {
  const q = query.trim().toLocaleLowerCase('fr');
  return rows.filter(
    ({ p, e }) => (projectId === '' || p.project.id === projectId) && (!q || `${e.ref} ${e.title} ${p.project.name}`.toLocaleLowerCase('fr').includes(q)),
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

/** Ligne secondaire d'un élément (projet, puis assignée et échéance ou état) — identique dans l'encart et la liste. */
export function rowMeta(kind: MyWorkListKind, { p, e }: MyWorkRow): string {
  const parts = kind === 'overdue' ? [p.project.name, e.assignee, e.date ? `échéance ${formatDateFr(e.date)}` : null] : [p.project.name, e.stateLabel];
  return parts.filter(Boolean).join(' · ');
}

/** Un seul chargement actif : une relecture plus récente, ou l'écran quitté, arrête le précédent (LIV-20261006-0735-U). */
const generations = loadGenerations();

/** À appeler quand l'écran « Mon travail » est quitté : le chargement en cours cesse d'appeler le noyau. */
export const cancelMyWork = (): void => generations.cancel();

export async function loadMyWork(): Promise<MyWork> {
  const isLatest = generations.start();
  const today = toIsoDate(new Date());
  const weekEnd = addDays(today, 6);
  const rights = await readProjectRights(READS, isLatest);
  const projects = await call('projects.list', { status: ['active'] });
  // Projets lus en parallèle (chargement court : moins de temps exposé à un changement de compte, mesuré,
  // LIV-20261006-0735-U) ; aucun appel d'un chargement dépassé.
  const rows = await Promise.all(projects.map((project) => loadProject(project, rights, today, weekEnd)));
  return { today, weekEnd, projects: rows, activeCount: projects.length };
}

async function loadProject(project: ProjectSummary, rights: ProjectRights, today: string, weekEnd: string): Promise<ProjectWork> {
  let can: (method: string) => boolean;
  try {
    can = await rights.forProject(project.id, project.copy === true);
  } catch (e) {
    if (e instanceof SupersededLoadError) throw e;
    // Un projet devenu illisible ne masque pas les autres projets de l'espace ; signaler les lectures manquantes.
    return { project, overdue: [], decisions: [], meetings: [], proposals: [], skipped: [], failed: [...READS] };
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
  return {
    project,
    overdue: cockpit?.overdue ?? [],
    decisions: cockpit?.pendingDecisions ?? [],
    meetings: meetings.filter((m) => !!m.date && m.date >= today && m.date <= weekEnd && m.category !== 'cancelled'),
    proposals,
    skipped,
    failed,
  };
}
