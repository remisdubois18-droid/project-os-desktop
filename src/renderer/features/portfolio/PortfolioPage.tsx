/**
 * Section d'espace « Portefeuille » (UC-21) : indicateurs consolidés, dépendances entre projets et charge partagée.
 * Tout est recalculé par le backend à partir des projets sources et rechargé après chaque écriture validée.
 */
import { useState } from 'react';
import type { DependencyOverview, PortfolioOverview } from '../../../core/contracts/api/portfolio';
import { call } from '../../api/client';
import { useQuery } from '../../api/hooks';
import { ErrorBanner, Spinner, Tabs } from '../../components/ui';
import { IndicatorsPanel } from './IndicatorsPanel';
import { ExportDependenciesAction } from './ExportDependenciesAction';
import { DependencyTable, Rules, todayIso } from './shared';
import { WorkloadPanel } from './WorkloadPanel';
import { plural } from '../../components/text';
import { RoadmapPanel } from './roadmap/RoadmapPanel';
import { PrioritiesPanel } from './priorities/PrioritiesPanel';
import { ProgramsPanel } from './programs/ProgramsPanel';
import { ArbitrationsPanel } from './arbitrations/ArbitrationsPanel';
import { PortfolioExportButton } from '../../components/print/PortfolioExportButton';
import { PrintButton, PrintHeading } from '../../components/print/PrintButton';
import { sectionAnchorOf, useNavigation } from '../../shell/navigation';
import { isArbitrationAnchor } from '../../../core/decisions';

type PanelKey = 'indicators' | 'dependencies' | 'workload' | 'roadmap' | 'priorities' | 'programs' | 'arbitrations';

function DependenciesPanel({ includeClosed }: { includeClosed: boolean }) {
  const today = todayIso();
  const q = useQuery<DependencyOverview>(() => call('portfolio.dependencies', { today, includeClosed }), [today, includeClosed]);
  if (q.error) return <ErrorBanner error={q.error} />;
  if (!q.data) return <Spinner />;
  const d = q.data;
  return (
    <div className="portfolio-panel">
      <p className="portfolio-summary" data-portfolio="conflits">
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

export function PortfolioPage() {
  // D-332 : arrivée depuis le registre des décisions sur un arbitrage → onglet « Arbitrages », placé sur sa fiche.
  const { route } = useNavigation();
  const [opening] = useState(() => {
    const anchor = sectionAnchorOf(route, 'portfolio');
    return anchor && isArbitrationAnchor(anchor) ? { anchor } : null;
  });
  const [panel, setPanel] = useState<PanelKey>(opening ? 'arbitrations' : 'indicators');
  const [includeClosed, setIncludeClosed] = useState(false);
  const today = todayIso();
  const overview = useQuery<PortfolioOverview>(() => call('portfolio.overview', { today, includeClosed }), [today, includeClosed]);
  // BAO-16 (ajout) : projets affichés par l'onglet « Indicateurs » (recherche et filtres appliqués), pour l'export.
  const [shownIds, setShownIds] = useState<string[] | null>(null);
  return (
    <div className="page portfolio">
      <header className="page-header">
        <div>
          <h1>Portefeuille</h1>
          <p className="muted">Indicateurs recalculés à partir de chaque projet, selon sa méthode. Cliquez une valeur pour ouvrir le projet source.</p>
        </div>
      </header>
      <div className="portfolio-toolbar">
        <input id="portfolio-include-closed" type="checkbox" checked={includeClosed} onChange={(e) => setIncludeClosed(e.target.checked)} />
        <label htmlFor="portfolio-include-closed">Inclure les projets clôturés et archivés</label>
        {panel === 'indicators' && overview.data && (
          <span className="screen-export-bar" data-print-hide="">
            <PortfolioExportButton today={today} includeClosed={includeClosed} projectIds={shownIds} />
            <PrintButton root="portfolio" />
          </span>
        )}
      </div>
      <Tabs
        label="Vues du portefeuille"
        active={panel}
        onChange={setPanel}
        panelClassName="tab-panel"
        tabs={[
          { key: 'indicators', label: 'Indicateurs' },
          { key: 'dependencies', label: 'Dépendances' },
          { key: 'workload', label: 'Charge partagée' },
          { key: 'roadmap', label: 'Feuille de route' },
          { key: 'priorities', label: 'Priorités' },
          // Audit du 2026-12-11 (FUN-03, FUN-08) : programmes et directions, arbitrages enregistrés.
          { key: 'programs', label: 'Programmes' },
          { key: 'arbitrations', label: 'Arbitrages' },
        ]}
      >
        {panel === 'indicators' && (
          <div data-print-root="portfolio">
            <PrintHeading title="Indicateurs du portefeuille" subtitle={`Imprimé le ${today.split('-').reverse().join('/')}`} />
            {overview.error ? <ErrorBanner error={overview.error} /> : overview.data ? <IndicatorsPanel data={overview.data} onShownChange={setShownIds} /> : <Spinner />}
          </div>
        )}
        {panel === 'dependencies' && <DependenciesPanel includeClosed={includeClosed} />}
        {panel === 'workload' && <WorkloadPanel includeClosed={includeClosed} />}
        {panel === 'roadmap' && <RoadmapPanel today={today} includeClosed={includeClosed} onShowDependencies={() => setPanel('dependencies')} />}
        {panel === 'priorities' && <PrioritiesPanel includeClosed={includeClosed} />}
        {panel === 'programs' && (overview.error ? <ErrorBanner error={overview.error} /> : <ProgramsPanel overview={overview.data} />)}
        {panel === 'arbitrations' && <ArbitrationsPanel anchor={opening} />}
      </Tabs>
    </div>
  );
}
