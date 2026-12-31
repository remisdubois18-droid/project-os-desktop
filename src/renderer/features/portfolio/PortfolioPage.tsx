/**
 * Rubriques du « Portefeuille » (UC-21) : la vue d'ensemble, et les vues communes de `views.ts` (dépendances, charge partagée…).
 * Tout est recalculé par le backend à partir des projets sources et rechargé après chaque écriture validée.
 */
import { useState } from 'react';
import type { DependencyOverview, PortfolioOverview } from '../../../core/contracts/api/portfolio';
import { call } from '../../api/client';
import { useQuery } from '../../api/hooks';
import { MenuButton } from '../../components/Menu';
import { PageActionsSlot, PageExport, PageExportSlot } from '../../components/page-actions';
import { ErrorBanner, Spinner } from '../../components/ui';
import { IndicatorsPanel } from './IndicatorsPanel';
import { ExportDependenciesAction } from './ExportDependenciesAction';
import { DependencyTable, Rules, todayIso } from './shared';
import { BudgetYearsPanel } from './budget/BudgetYearsPanel';
import { WorkloadPanel } from './WorkloadPanel';
import { plural } from '../../components/text';
import { UncountedNotice } from '../../components/UncountedNotice';
import { RoadmapPanel } from './roadmap/RoadmapPanel';
import { ReleasesPanel } from './releases/ReleasesPanel';
import { PrioritiesPanel } from './priorities/PrioritiesPanel';
import { ProgramsPanel } from './programs/ProgramsPanel';
import { SelectionPanel } from './selection/SelectionPanel';
import { ArbitrationsPanel } from './arbitrations/ArbitrationsPanel';
import { PortfolioExportButton } from '../../components/print/PortfolioExportButton';
import { PrintButton, PrintHeading } from '../../components/print/PrintButton';
import { sectionAnchorOf, useNavigation } from '../../shell/navigation';
import { useCreateProject } from '../projects/use-create-project';
import { isArbitrationAnchor } from '../../../core/decisions';
import { PORTFOLIO_VIEWS, portfolioChoices, type PortfolioView, type PortfolioViewKey } from './views';

/**
 * Audit de simplicité du 17/12/2026 (lot S4, D-447) : la vue d'ensemble sert une action, voir quels projets vont mal. Les autres vues
 * sont des rubriques à elles (D-1287), aussi rangées sous « Autres vues ».
 */
export const MAIN_VIEW_LABEL = 'Projets à surveiller';

function DependenciesPanel({ includeClosed }: { includeClosed: boolean }) {
  const today = todayIso();
  const q = useQuery<DependencyOverview>(() => call('portfolio.dependencies', { today, includeClosed }), [today, includeClosed]);
  if (q.error) return <ErrorBanner error={q.error} />;
  if (!q.data) return <Spinner />;
  const d = q.data;
  return (
    <div className="portfolio-panel">
      <UncountedNotice counts={d.unreadable} />
      <p className="portfolio-summary muted" data-portfolio="conflits">
        {plural(d.edges.length, 'dépendance', 'dépendances')}, dont <strong>{d.conflictCount} en conflit</strong>.
      </p>
      {d.edges.length === 0 ? (
        <p className="muted">Aucune dépendance. Ajoutez-en depuis la rubrique « Dépendances » d’un projet.</p>
      ) : (
        <>
          <ExportDependenciesAction today={today} includeClosed={includeClosed} fileName="Dépendances du portefeuille" disabled={false} />
          <DependencyTable edges={d.edges} currentProjectId={null} caption="Dépendances du portefeuille" testId="dependances" />
        </>
      )}
      <Rules rules={d.rules} />
    </div>
  );
}

export function PortfolioPage({ view }: { /** Absent : la vue d'ensemble. */ view?: PortfolioView }) {
  // D-332 : arrivée depuis le registre des décisions sur un arbitrage, placée sur sa fiche.
  const { route, navigate } = useNavigation();
  const [opening] = useState(() => {
    const anchor = sectionAnchorOf(route, 'portfolio-arbitrations');
    return anchor && isArbitrationAnchor(anchor) ? { anchor } : null;
  });
  const [includeClosed, setIncludeClosed] = useState(portfolioChoices.withClosed);
  const show = (next: PortfolioViewKey) => navigate({ kind: 'section', key: `portfolio-${next}` });
  const create = useCreateProject({ quiet: true });
  const today = todayIso();
  const overview = useQuery<PortfolioOverview>(() => call('portfolio.overview', { today, includeClosed }), [today, includeClosed]);
  // BAO-16 (ajout) : projets affichés par « Projets à surveiller » (recherche et filtres appliqués), pour l'export.
  const [shownIds, setShownIds] = useState<string[] | null>(null);
  const [actionsSlot, setActionsSlot] = useState<HTMLElement | null>(null);
  const [exportSlot, setExportSlot] = useState<HTMLElement | null>(null);
  const panel = view?.view ?? 'indicators';
  const closed = (!view || view.withClosed) && (
    <span className="portfolio-closed">
      <input
        id="portfolio-include-closed"
        type="checkbox"
        checked={includeClosed}
        onChange={(e) => {
          portfolioChoices.withClosed = e.target.checked;
          setIncludeClosed(e.target.checked);
        }}
      />
      <label htmlFor="portfolio-include-closed">Inclure les projets clôturés et archivés</label>
    </span>
  );
  return (
    <div className="page portfolio">
      {create.dialog}
      <header className="page-header">
        <div>
          <h1>{view?.label ?? 'Vue d’ensemble du portefeuille'}</h1>
          <p className="muted">{view?.lead ?? 'Les projets qui demandent votre attention. Cliquez une valeur pour ouvrir le projet.'}</p>
        </div>
        <div className="page-header-actions" data-print-hide="">
          <div className="page-actions" ref={setActionsSlot} />
          {(overview.data?.rows.length ?? 0) > 0 && create.button}
          <MenuButton
            label="Autres vues"
            testId="portfolio-other-views"
            floating
            entries={[
              ...(view ? [{ key: 'indicators', label: MAIN_VIEW_LABEL, onSelect: () => navigate({ kind: 'section', key: 'portfolio' }) }] : []),
              ...PORTFOLIO_VIEWS.filter((v) => v !== view).map((v) => ({ key: v.view, label: v.label, onSelect: () => show(v.view) })),
            ]}
          />
          <div className="page-actions page-export" ref={setExportSlot} />
        </div>
      </header>
      {/* Une vue porte déjà son titre en tête de page : ici, il ne sert qu'à la lecture d'écran. */}
      <div className={view && !closed ? 'sr-only' : 'portfolio-toolbar'}>
        <h2 className={view ? 'sr-only' : 'portfolio-view-title'} id="portfolio-view-title">
          {view?.label ?? MAIN_VIEW_LABEL}
        </h2>
        {closed}
      </div>
      <PageActionsSlot value={actionsSlot}>
        <PageExportSlot value={exportSlot}>
          <div className="tab-panel" role="region" aria-labelledby="portfolio-view-title" data-portfolio-view={panel}>
            {/* « Dépendances », « Programmes et objectifs » et « Budget par année » ont leur propre lecture, donc leur propre avis. */}
            {view && panel !== 'dependencies' && panel !== 'programs' && panel !== 'budget' && <UncountedNotice counts={overview.data?.unreadable} />}
            {panel === 'indicators' && (
              <div data-print-root="portfolio">
                <PrintHeading title="Indicateurs du portefeuille" subtitle={`Imprimé le ${today.split('-').reverse().join('/')}`} />
                {overview.data && (
                  <PageExport>
                    <PrintButton root="portfolio" />
                    <PortfolioExportButton today={today} includeClosed={includeClosed} projectIds={shownIds} />
                  </PageExport>
                )}
                <UncountedNotice counts={overview.data?.unreadable} />
                {overview.error ? <ErrorBanner error={overview.error} /> : overview.data ? <IndicatorsPanel data={overview.data} onShownChange={setShownIds} /> : <Spinner />}
              </div>
            )}
            {panel === 'dependencies' && <DependenciesPanel includeClosed={includeClosed} />}
            {panel === 'workload' && <WorkloadPanel includeClosed={includeClosed} />}
            {panel === 'budget' && <BudgetYearsPanel today={today} includeClosed={includeClosed} />}
            {panel === 'roadmap' && <RoadmapPanel today={today} includeClosed={includeClosed} onShowDependencies={() => show('dependencies')} />}
            {panel === 'releases' && <ReleasesPanel today={today} />}
            {panel === 'priorities' && <PrioritiesPanel includeClosed={includeClosed} />}
            {panel === 'programs' && <ProgramsPanel today={today} />}
            {panel === 'selection' && <SelectionPanel today={today} onRecorded={() => show('arbitrations')} onShowPriorities={() => show('priorities')} />}
            {panel === 'arbitrations' && <ArbitrationsPanel anchor={opening} />}
          </div>
        </PageExportSlot>
      </PageActionsSlot>
    </div>
  );
}
