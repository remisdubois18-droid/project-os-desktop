/**
 * Rubrique « Fournisseurs et marchés » du Portefeuille (D-786, D-787 ; UC-18, UC-21) : les marchés, les montants et les alertes de tous les projets
 * actifs, et l'annuaire des fournisseurs. Une fiche s'ouvre dans son projet et se referme ici. L'onglet et les filtres restent en place.
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import { SupplierDirectory } from '../../../core/suppliers';
import { supplierLines } from '../../../core/suppliers/markets';
import { call } from '../../api/client';
import { focusLost } from '../../components/focus-back';
import { SharedHistoryButton } from '../../components/shared-history';
import { plural } from '../../components/text';
import { PageExportSlot } from '../../components/page-actions';
import { Button, ErrorBanner, Spinner, Tabs } from '../../components/ui';
import { useAsked } from '../../components/use-asked';
import { readSupplierAnchor, sectionAnchorOf, useNavigation } from '../../shell/navigation';
import { AlertsList } from './AlertsList';
import { useAllMarkets, useSuppliers } from './data';
import { NO_FILTER, type MarketFilters } from './MarketFilterBar';
import { MarketsList } from './MarketsList';
import { SupplierDialog } from './SupplierDialog';
import { SuppliersList } from './SuppliersList';

type Tab = 'markets' | 'suppliers' | 'alerts';
let remembered: { tab: Tab; filters: MarketFilters } = { tab: 'markets', filters: NO_FILTER };

export function SuppliersPage() {
  const { navigate, route } = useNavigation();
  const markets = useAllMarkets();
  const directory = useSuppliers();
  const [shown, setShown] = useState(remembered);
  const change = (next: Partial<typeof remembered>) => {
    remembered = { ...shown, ...next };
    setShown(remembered);
  };
  const setFilters = (next: Partial<MarketFilters>) => change({ filters: { ...shown.filters, ...next } });
  const [adding, setAdding] = useState(false);

  const projects = markets.data?.projects;
  const cards = directory.data?.suppliers;
  const mayWrite = directory.data?.mayWrite ?? false;
  const known = useMemo(() => new SupplierDirectory(cards ?? []), [cards]);
  const lines = useMemo(() => (projects && cards ? supplierLines(projects, cards) : undefined), [projects, cards]);
  const ready = projects !== undefined && lines !== undefined;
  const alerts = projects?.reduce((n, p) => n + p.markets.alerts.length, 0) ?? 0;

  // Au retour d'une fiche, sa ligne reprend le focus.
  const [back, setBack] = useState(() => sectionAnchorOf(route, 'suppliers'));
  // Fournisseur trouvé par la recherche (D-831), page déjà ouverte ou non : `route` est un objet neuf à chaque geste.
  const asked = useMemo(() => {
    const id = readSupplierAnchor(sectionAnchorOf(route, 'suppliers'));
    return id === null ? null : { id };
  }, [route]);
  const [wanted, setWanted] = useState<{ id: string } | null>(null);
  useAsked(asked, true, (a) => {
    change({ tab: 'suppliers' });
    setWanted(a);
  });
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    if (!ready || back === null) return;
    setBack(null);
    if (!focusLost()) return;
    const line = document.querySelector<HTMLElement>(`.suppliers-page [data-item-id="${CSS.escape(back)}"] .link-button`);
    line?.scrollIntoView({ block: 'center' });
    (line ?? heading.current)?.focus({ preventScroll: true });
  }, [ready, back]);
  const [exportSlot, setExportSlot] = useState<HTMLElement | null>(null);
  const open = (projectId: string, itemId: string) => navigate({ kind: 'project', projectId, itemId, returnTo: 'suppliers' });
  const shared = { projects: projects ?? [], directory: known, lines: lines ?? [], filters: shown.filters, onFilters: setFilters, onOpen: open, back };

  return (
    <div className="page suppliers-page">
      <header className="page-header">
        <div>
          <h1 ref={heading} tabIndex={-1}>
            Fournisseurs et marchés
          </h1>
          <p className="muted">Les marchés de tous vos projets actifs, et les coordonnées de vos fournisseurs.</p>
          {/* À part : la phrase de la page se cache dans une fenêtre basse, pas celle-ci. */}
          {directory.data?.inTeam && <p className="muted">Ce qui s’écrit dans l’annuaire est vu de toute l’équipe.</p>}
        </div>
        <div className="page-header-actions">
          {shown.tab === 'suppliers' && cards && (
            <>
            <SharedHistoryButton title="Journal des fournisseurs" read={() => call('suppliers.history', {})} inTeam={directory.data?.inTeam ?? false} />
            {mayWrite && (
              <Button variant="primary" onClick={() => setAdding(true)}>
                Ajouter un fournisseur…
              </Button>
            )}
            </>
          )}
          <span className="page-export" ref={setExportSlot} />
        </div>
      </header>
      <ErrorBanner error={markets.error ?? directory.error} />
      {markets.data && markets.data.failed.length > 0 && (
        <p className="muted small" role="status">
          {plural(markets.data.failed.length, 'projet n’a pas pu être lu', 'projets n’ont pas pu être lus')} : {markets.data.failed.join(', ')}. {markets.data.failed.length > 1 ? 'Leurs' : 'Ses'} marchés ne sont pas montrés.
        </p>
      )}
      <PageExportSlot value={exportSlot}>
      <Tabs
        label="Fournisseurs et marchés"
        tabs={[
          { key: 'markets', label: 'Marchés' },
          { key: 'suppliers', label: 'Fournisseurs' },
          { key: 'alerts', label: alerts > 0 ? `Alertes (${alerts})` : 'Alertes' },
        ]}
        active={shown.tab}
        onChange={(tab) => {
          setWanted(null);
          change({ tab });
        }}
        panelClassName="tab-panel"
      >
        {!ready ? (
          !markets.error && !directory.error && <Spinner />
        ) : shown.tab === 'markets' ? (
          <MarketsList {...shared} />
        ) : shown.tab === 'alerts' ? (
          <AlertsList {...shared} />
        ) : (
          <SuppliersList cards={cards!} lines={lines} mayWrite={mayWrite} admins={directory.data?.admins ?? []} wanted={wanted} onShown={() => setWanted(null)} onMarkets={(supplier) => change({ tab: 'markets', filters: { ...NO_FILTER, supplier } })} />
        )}
      </Tabs>
      </PageExportSlot>
      {adding && <SupplierDialog card={null} onClose={() => setAdding(false)} />}
    </div>
  );
}
