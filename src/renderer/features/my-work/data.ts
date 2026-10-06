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
import { addDays, toIsoDate } from '../../../core/domain/dates';
import { call } from '../../api/client';
import { loadGenerations, readProjectRights, type ProjectRights } from '../../components/permissions';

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
  const can = await rights.forProject(project.id);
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
