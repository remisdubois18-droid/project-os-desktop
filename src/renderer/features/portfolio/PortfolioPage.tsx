/**
 * Section d'espace « Portefeuille » (UC-21) : indicateurs consolidés, dépendances entre projets et charge partagée.
 * Tout est recalculé par le backend à partir des projets sources et rechargé après chaque écriture validée.
 */
import { useState } from 'react';
import type { DependencyOverview, PortfolioOverview } from '../../../core/contracts/api/portfolio';
import { call } from '../../api/client';
import { useQuery } from '../../api/hooks';
import { afterLeaveGuards } from '../../components/leave-guard';
import { Button, ErrorBanner, Spinner } from '../../components/ui';
import { IndicatorsPanel } from './IndicatorsPanel';
import { ExportDependenciesAction } from './ExportDependenciesAction';
import { DependencyTable, Rules, todayIso } from './shared';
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

type PanelKey = 'indicators' | 'dependencies' | 'workload' | 'roadmap' | 'releases' | 'priorities' | 'programs' | 'arbitrations' | 'selection';

/**
 * Audit de simplicité du 17/12/2026 (lot S4, D-447) : la page sert une action, voir quels projets vont mal. Elle s'ouvre
 * sur « Projets à surveiller » ; les autres vues sont rangées sous « Autres vues », une à la fois.
 */
export const MAIN_VIEW_LABEL = 'Projets à surveiller';
export const OTHER_VIEWS: readonly { key: Exclude<PanelKey, 'indicators'>; label: string }[] = [
  { key: 'dependencies', label: 'Dépendances' },
  { key: 'workload', label: 'Charge partagée' },
  { key: 'roadmap', label: 'Feuille de route' },
  // Mises en production et périodes interdites (D-1062 à D-1064).
  { key: 'releases', label: 'Mises en production' },
  { key: 'priorities', label: 'Priorités' },
  // Programmes, objectifs et directions (FUN-03, D-578) ; arbitrages enregistrés (FUN-08).
  { key: 'programs', label: 'Programmes et objectifs' },
  { key: 'selection', label: 'Choix selon le budget' },
  { key: 'arbitrations', label: 'Arbitrages' },
];

/** « Autres vues » : un bouton qui déplie la liste des vues ; choisir une vue referme la liste. */
function OtherViews({ panel, onChoose }: { panel: PanelKey; onChoose: (k: PanelKey) => void }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="portfolio-views" data-print-hide="">
      <Button size="sm" aria-expanded={open} aria-controls="portfolio-other-views" onClick={() => setOpen((v) => !v)} className="portfolio-views-toggle">
        Autres vues
      </Button>
      <ul id="portfolio-other-views" className="portfolio-views-list" hidden={!open} aria-label="Autres vues du portefeuille">
        {OTHER_VIEWS.map((v) => (
          <li key={v.key}>
            <button
              type="button"
              className="link-button"
              aria-current={panel === v.key ? 'page' : undefined}
              onClick={() => {
                setOpen(false);
                onChoose(v.key);
              }}
            >
              {v.label}
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}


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

export function PortfolioPage() {
  // D-332 : arrivée depuis le registre des décisions sur un arbitrage → vue « Arbitrages », placée sur sa fiche.
  const { route } = useNavigation();
  const [opening] = useState(() => {
    const anchor = sectionAnchorOf(route, 'portfolio');
    return anchor && isArbitrationAnchor(anchor) ? { anchor } : null;
  });
  const [panel, setPanel] = useState<PanelKey>(opening ? 'arbitrations' : 'indicators');
  const [includeClosed, setIncludeClosed] = useState(false);
  // Une saisie que l'écran ne peut pas enregistrer (nombre illisible) ne part pas sans question en changeant de vue.
  const show = (next: PanelKey) => afterLeaveGuards(() => setPanel(next));
  const create = useCreateProject({ quiet: true });
  const today = todayIso();
  const overview = useQuery<PortfolioOverview>(() => call('portfolio.overview', { today, includeClosed }), [today, includeClosed]);
  // BAO-16 (ajout) : projets affichés par « Projets à surveiller » (recherche et filtres appliqués), pour l'export.
  const [shownIds, setShownIds] = useState<string[] | null>(null);
  const viewLabel = panel === 'indicators' ? MAIN_VIEW_LABEL : OTHER_VIEWS.find((v) => v.key === panel)!.label;
  return (
    <div className="page portfolio">
      {create.dialog}
      <header className="page-header">
        <div>
          <h1>Vue d’ensemble du portefeuille</h1>
          {/* Dite pour le tableau des projets : une autre vue a sa propre phrase. */}
          {panel === 'indicators' && <p className="muted">Les projets qui demandent votre attention. Cliquez une valeur pour ouvrir le projet.</p>}
        </div>
        {(overview.data?.rows.length ?? 0) > 0 && <div className="page-header-actions">{create.button}</div>}
      </header>
      <div className="portfolio-toolbar">
        {panel !== 'indicators' && (
          <Button size="sm" variant="ghost" onClick={() => show('indicators')} data-print-hide="">
            ← {MAIN_VIEW_LABEL}
          </Button>
        )}
        <h2 className="portfolio-view-title" id="portfolio-view-title">
          {viewLabel}
        </h2>
        <span className="portfolio-toolbar-end">
          {/* L'essai ne porte que sur ce qui reste à décider, un programme sur tous ses projets, une mise en production sur les projets actifs : la case n'y ferait rien. */}
          {panel !== 'selection' && panel !== 'programs' && panel !== 'releases' && (
            <span className="portfolio-closed">
              <input id="portfolio-include-closed" type="checkbox" checked={includeClosed} onChange={(e) => setIncludeClosed(e.target.checked)} />
              <label htmlFor="portfolio-include-closed">Inclure les projets clôturés et archivés</label>
            </span>
          )}
          {panel === 'indicators' && overview.data && (
            <span className="screen-export-bar" data-print-hide="">
              <PortfolioExportButton today={today} includeClosed={includeClosed} projectIds={shownIds} />
              <PrintButton root="portfolio" />
            </span>
          )}
          <OtherViews panel={panel} onChoose={show} />
        </span>
      </div>
      <div className="tab-panel" role="region" aria-labelledby="portfolio-view-title" data-portfolio-view={panel}>
        {/* « Dépendances » et « Programmes et objectifs » ont leur propre lecture, donc leur propre avis. */}
        {panel !== 'indicators' && panel !== 'dependencies' && panel !== 'programs' && <UncountedNotice counts={overview.data?.unreadable} />}
        {panel === 'indicators' && (
          <div data-print-root="portfolio">
            <PrintHeading title="Indicateurs du portefeuille" subtitle={`Imprimé le ${today.split('-').reverse().join('/')}`} />
            <UncountedNotice counts={overview.data?.unreadable} />
            {overview.error ? <ErrorBanner error={overview.error} /> : overview.data ? <IndicatorsPanel data={overview.data} onShownChange={setShownIds} /> : <Spinner />}
          </div>
        )}
        {panel === 'dependencies' && <DependenciesPanel includeClosed={includeClosed} />}
        {panel === 'workload' && <WorkloadPanel includeClosed={includeClosed} />}
        {panel === 'roadmap' && <RoadmapPanel today={today} includeClosed={includeClosed} onShowDependencies={() => show('dependencies')} />}
        {panel === 'releases' && <ReleasesPanel today={today} />}
        {panel === 'priorities' && <PrioritiesPanel includeClosed={includeClosed} />}
        {panel === 'programs' && <ProgramsPanel today={today} />}
        {panel === 'selection' && <SelectionPanel today={today} onRecorded={() => setPanel('arbitrations')} onShowPriorities={() => show('priorities')} />}
        {panel === 'arbitrations' && <ArbitrationsPanel anchor={opening} />}
      </div>
    </div>
  );
}
