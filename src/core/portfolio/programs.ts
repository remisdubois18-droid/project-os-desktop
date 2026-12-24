/**
 * Regroupements du portefeuille par programme ou par direction (audit du 2026-12-11, FUN-03 / US-031) : calcul pur sur les
 * lignes déjà rendues par `portfolio.overview`, sans lecture nouvelle. Un indicateur « non applicable » d'un projet ne compte
 * pas (jamais 0) : la ligne dit combien de projets ont été comptés pour chaque somme.
 */
import type { Indicator, PortfolioProjectRow } from '../contracts/api/portfolio';
import { foldText } from '../domain/text';

export type PortfolioGrouping = 'program' | 'direction';

/** Clé du groupe des projets sans programme ou sans direction. */
export const NO_GROUP = '';

export interface PortfolioGroupTotal {
  /** Identifiant du programme, ou nom de la direction replié (sans casse ni accents) ; `NO_GROUP` pour les projets non classés. */
  key: string;
  label: string;
  projectIds: string[];
  /** Avancement : éléments terminés et éléments comptés, sur les projets où il s'applique. */
  done: number;
  counted: number;
  /** Part terminée (0 à 1) ; null sans élément compté. */
  ratio: number | null;
  overdue: number;
  blocked: number;
  pendingDecisions: number;
  dependencyConflicts: number;
}

const countOf = (ind: Indicator<unknown[]>): number => (ind.applicable ? ind.value.length : 0);

/** Clé et libellé du groupe d'une ligne. */
export function groupOf(row: PortfolioProjectRow, by: PortfolioGrouping): { key: string; label: string } {
  if (by === 'program') return row.program ? { key: row.program.id, label: row.program.name } : { key: NO_GROUP, label: 'Sans programme' };
  const d = row.direction?.trim();
  return d ? { key: foldText(d), label: d } : { key: NO_GROUP, label: 'Sans direction' };
}

/**
 * Un projet clôturé ou archivé garde son avancement, mais ce qui y reste ouvert n'alerte plus personne.
 * Totaux par groupe : groupes nommés dans l'ordre alphabétique, puis les projets non classés.
 */
export function groupTotals(rows: readonly PortfolioProjectRow[], by: PortfolioGrouping): PortfolioGroupTotal[] {
  const groups = new Map<string, PortfolioGroupTotal>();
  for (const row of rows) {
    const { key, label } = groupOf(row, by);
    const g = groups.get(key) ?? { key, label, projectIds: [], done: 0, counted: 0, ratio: null, overdue: 0, blocked: 0, pendingDecisions: 0, dependencyConflicts: 0 };
    g.projectIds.push(row.projectId);
    if (row.progress.applicable) {
      g.done += row.progress.value.done;
      g.counted += row.progress.value.counted;
    }
    if (row.status === 'active') {
      g.overdue += countOf(row.overdue);
      g.blocked += countOf(row.blocked);
      g.pendingDecisions += countOf(row.pendingDecisions);
      g.dependencyConflicts += row.dependencyConflicts;
    }
    groups.set(key, g);
  }
  const out = [...groups.values()].map((g) => ({ ...g, ratio: g.counted > 0 ? g.done / g.counted : null }));
  return out.sort((a, b) => (a.key === NO_GROUP ? 1 : 0) - (b.key === NO_GROUP ? 1 : 0) || a.label.localeCompare(b.label, 'fr', { sensitivity: 'base' }));
}

/** Filtre d'une ligne par programme et direction : `undefined` = tous ; `NO_GROUP` = non classés. */
export function matchesGroups(row: PortfolioProjectRow, filter: { program?: string | undefined; direction?: string | undefined }): boolean {
  if (filter.program !== undefined && groupOf(row, 'program').key !== filter.program) return false;
  if (filter.direction !== undefined && groupOf(row, 'direction').key !== filter.direction) return false;
  return true;
}
