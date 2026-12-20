/**
 * Graphique d'avancement du portefeuille (UC-21, BAO-6) : barres horizontales de la part terminée (`row.progress`) des
 * projets affichés, avec la même recherche et les mêmes filtres que la synthèse. Un projet « sans objet » ou sans objet
 * de travail n'a pas de barre (jamais 0) et reste nommé dans le tableau. Aucun montant : les projets peuvent avoir des
 * devises différentes. Un clic sur une barre ouvre le projet ; au clavier, le même lien est dans la synthèse.
 */
import type { PortfolioProjectRow } from '../../../core/contracts/api/portfolio';
import { Chart } from '../../components/chart/Chart';
import type { ChartModel } from '../../components/chart/model';
import { useOpenProject } from './shared';

const projectLabel = (r: PortfolioProjectRow) => `${r.code ? `${r.code} — ` : ''}${r.name}`;
/**
 * Audit du 18/12/2026 (PAR-T12) : sur l'axe du dessin, le code seul quand le projet en a un (« MSG ») — « code — nom » y était coupé
 * (« MSG — Migration de la m… ») ; le nom entier sinon. La description lue et le tableau des données gardent « code — nom ».
 */
export const axisLabel = (r: PortfolioProjectRow) => r.code?.trim() || r.name;

export function progressChartModel(rows: readonly PortfolioProjectRow[]): ChartModel {
  return {
    title: 'Avancement par projet',
    categoryHeader: 'Projet',
    categoryNoun: ['projet', 'projets'],
    categories: rows.map(projectLabel),
    axisLabels: rows.map(axisLabel),
    series: [{ key: 'progress', label: 'Part terminée', tone: 'progress', values: rows.map((r) => (r.progress.applicable && r.progress.value.ratio !== null ? r.progress.value.ratio * 100 : null)) }],
    unit: { kind: 'percent' },
    horizontal: true,
    missing: rows.map((r) => (!r.progress.applicable ? 'Sans objet' : r.progress.value.ratio === null ? 'Aucun objet de travail' : null)),
    notes: rows.map((r) => (r.progress.applicable ? (r.progress.value.counted > 0 ? `${r.progress.value.done} sur ${r.progress.value.counted} terminés` : null) : r.progress.reason.replace(/^\s*(Sans objet|Non applicable)\s*:\s*/i, ''))),
  };
}

/** Vrai quand au moins un projet a commencé (part terminée au-dessus de 0 %) : sinon le graphique n'aurait aucune barre. */
export function anyProgress(rows: readonly PortfolioProjectRow[]): boolean {
  return rows.some((r) => r.progress.applicable && r.progress.value.ratio !== null && r.progress.value.ratio > 0);
}

/**
 * Audit de simplicité (S4, D-447) : pas de graphique quand aucun projet du portefeuille n'a commencé (`all`, toutes les lignes) ;
 * le tableau dit déjà « — » ou 0 %. Une fois montré, il suit la recherche et les filtres (`rows`).
 */
export function ProgressChart({ rows, all = rows }: { rows: readonly PortfolioProjectRow[]; all?: readonly PortfolioProjectRow[] }) {
  const open = useOpenProject();
  if (rows.length === 0 || !anyProgress(all)) return null;
  const model = progressChartModel(rows);
  return (
    <section aria-labelledby="portfolio-avancement-title">
      <h2 id="portfolio-avancement-title">{model.title}</h2>
      <Chart model={model} name="avancement" height={Math.max(140, 48 + rows.length * 30)} onSelect={(i) => rows[i] && open(rows[i].projectId, rows[i].tabs.progress)} />
    </section>
  );
}
