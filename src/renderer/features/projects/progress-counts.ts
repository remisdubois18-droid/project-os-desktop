/**
 * Nombres de la carte d'un projet (liste des projets, favoris et récents ; constat FUN-N23 de l'audit du 16/12/2026, D-422) : à faire ou
 * en cours, et terminés, parmi les types qui comptent dans l'avancement (`ProjectSummary.work`, règle unique du tableau de bord et du
 * portefeuille) ; un ancien service sans `work` : tous les éléments (`counts`), comme avant.
 */
import type { PortfolioProjectRow } from '../../../core/contracts/api/portfolio';
import type { ProjectSummary } from '../../../core/contracts/entities';

/** Phrase au survol des nombres de la carte. */
export const WORK_COUNTS_TITLE =
  'Comptés comme l’avancement du tableau de bord et du portefeuille : le travail (actions, livrables, jalons et documents, quand la méthode en déclare). Les autres éléments (parties prenantes, marchés, cas de test…) n’y entrent pas.';

export function cardWorkCounts(p: Pick<ProjectSummary, 'counts' | 'work'>): { open: number; done: number } {
  return p.work ? { open: p.work.open, done: p.work.done } : { open: p.counts.todo + p.counts.active, done: p.counts.done };
}

/** Éléments en retard par projet, d'après le portefeuille ; projets actifs seulement : un projet clôturé ou archivé n'alerte plus, quel que soit le filtre. */
export function lateCounts(rows: readonly Pick<PortfolioProjectRow, 'projectId' | 'status' | 'overdue'>[]): ReadonlyMap<string, number> {
  return new Map(rows.flatMap((r) => (r.status === 'active' && r.overdue.applicable ? [[r.projectId, r.overdue.value.length] as const] : [])));
}
