/**
 * Textes et graphique de l'onglet « Priorités » (BAO-17, D-259) : rang proposé (« 1er ex aequo »), score en pour cent du
 * score maximal, « Score incomplet (3 critères sur 5 notés) », ordre d'affichage. Pur : aucune valeur recalculée, le
 * serveur a déjà rendu score et rang.
 */
import type { PortfolioCriterion, PortfolioPriorities, PortfolioPriorityRow } from '../../../../core/contracts/api/portfolio';
import type { ChartModel } from '../../../components/chart/model';
import { plural } from '../../../components/text';

export const DECISION_NOTICE = 'Aide à la décision : ce classement ne change rien aux projets.';

export const projectLabel = (r: Pick<PortfolioPriorityRow, 'code' | 'name'>) => `${r.code ? `${r.code} — ` : ''}${r.name}`;

export const DIRECTION_LABEL: Record<PortfolioCriterion['direction'], string> = { higher_better: 'Plus haut = mieux', higher_worse: 'Plus haut = moins bien' };

/** Rang proposé : « 1er », « 2e », avec « ex aequo » pour un rang partagé ; « — » sans rang. */
export function rankText(row: Pick<PortfolioPriorityRow, 'rank' | 'tied'>): string {
  if (row.rank === null) return '—';
  return `${row.rank === 1 ? '1er' : `${row.rank}e`}${row.tied ? ' ex aequo' : ''}`;
}

/** Score dit en toutes lettres (jamais 0 quand il n'y en a pas). */
export function scoreText(row: PortfolioPriorityRow): string {
  switch (row.state) {
    case 'not_read':
      return 'Notes non lues';
    case 'no_criteria':
      return 'Aucun critère';
    case 'incomplete':
      return `Score incomplet (${row.rated} ${row.rated > 1 ? 'critères' : 'critère'} sur ${row.total} ${row.rated > 1 ? 'notés' : 'noté'})`;
    default:
      return row.score === null ? '—' : `${Math.round(row.score)} %`;
  }
}

/** Ordre d'affichage : rang proposé, puis sans rang ; nom à rang égal. */
export function orderedRows(rows: readonly PortfolioPriorityRow[]): PortfolioPriorityRow[] {
  return [...rows].sort((a, b) => (a.rank ?? Number.POSITIVE_INFINITY) - (b.rank ?? Number.POSITIVE_INFINITY) || a.name.localeCompare(b.name, 'fr'));
}

export const activeCriteria = (d: PortfolioPriorities) => d.criteria.filter((c) => c.archivedAt === null);

/** Barres du score, en pour cent du score maximal (unité `percent` de BAO-6). */
export function scoreChartModel(rows: readonly PortfolioPriorityRow[]): ChartModel {
  return {
    title: 'Score de priorité par projet',
    categoryHeader: 'Projet',
    categoryNoun: ['projet', 'projets'],
    categories: rows.map(projectLabel),
    series: [{ key: 'score', label: 'Score (pour cent du score maximal)', tone: 'progress', values: rows.map((r) => r.score) }],
    unit: { kind: 'percent' },
    horizontal: true,
    missing: rows.map((r) => (r.score === null ? scoreText(r) : null)),
    notes: rows.map((r) => (r.rank !== null ? `Rang proposé : ${rankText(r)}` : null)),
  };
}

/**
 * Envoi d'un formulaire : la suite (`onDone`) ne s'exécute qu'en cas de succès ; un refus (nom de critère en double,
 * plafond de 20 critères…) est déjà dit par la bannière de l'écran, la promesse rendue ne rejette donc jamais (sinon :
 * « unhandled rejection » en console).
 */
export function runForm(submit: () => Promise<unknown>, onDone: () => void): Promise<void> {
  return submit().then(onDone, () => undefined);
}

/** Résumé de la ligne : nombre de notes données. */
export const ratedText = (row: PortfolioPriorityRow) => plural(row.rated, 'critère noté', 'critères notés', 'Aucun critère noté');
