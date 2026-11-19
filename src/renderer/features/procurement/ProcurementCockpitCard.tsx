/**
 * Encart « Marchés et achats » du tableau de bord (UC-15, UC-18, BAO-10) : nombre de marchés ouverts, consommé et alertes,
 * issus du même calcul que l'onglet (`procurement.summary`). Lecture facultative : `callIfAllowed`, jamais un appel « pour
 * voir » qui inscrirait un refus au Journal ; sans le droit, l'encart le dit sans rien appeler.
 */
import { openContractsTotal } from '../../../core/procurement';
import { formatAmount } from '../../../core/finance/format';
import { plural } from '../../components/text';
import { Button, DashboardCard, ErrorBanner, Spinner } from '../../components/ui';
import type { ProjectContext } from '../types';
import { useProcurement } from './ProcurementTab';

const MAX_ALERTS = 4;
const TITLE = 'Marchés et achats';

export function ProcurementCockpitCard({ ctx }: { ctx: ProjectContext }) {
  const q = useProcurement(ctx);
  const s = q.data;
  if (s === undefined || q.error) {
    return (
      <DashboardCard title={TITLE} testId="marches">
        {q.error ? <ErrorBanner error={q.error} /> : <Spinner />}
      </DashboardCard>
    );
  }
  if (s === null || !s.configured) {
    return (
      <DashboardCard title={TITLE} testId="marches">
        <p className="muted small">{s === null ? 'Lecture des marchés et achats non accordée à votre rôle.' : s.explanations[0]?.text}</p>
      </DashboardCard>
    );
  }
  const alerts = [...s.alerts].sort((a, b) => (a.level === b.level ? 0 : a.level === 'danger' ? -1 : 1));
  const danger = alerts.some((a) => a.level === 'danger');
  const open = s.contracts.filter((c) => c.open);
  const sum = (k: 'consumed' | 'invoiced') => openContractsTotal(s.contracts, k);
  return (
    <DashboardCard title={TITLE} count={alerts.length || undefined} tone={danger ? 'danger' : alerts.length ? 'warning' : undefined} testId="marches">
      <dl className="cockpit-figures">
        <div>
          <dt>Marchés ouverts</dt>
          <dd data-measure="marches-ouverts">{open.length}</dd>
        </div>
        <div>
          <dt>Consommé (marchés ouverts)</dt>
          <dd data-measure="consomme">
            {formatAmount(sum('consumed'))} {s.currency}
          </dd>
        </div>
        <div>
          <dt>Facturé (marchés ouverts)</dt>
          <dd data-measure="facture">
            {formatAmount(sum('invoiced'))} {s.currency}
          </dd>
        </div>
      </dl>
      {alerts.length === 0 ? (
        <p className="muted small">Aucune alerte sur les marchés et achats.</p>
      ) : (
        <ul className="cockpit-list">
          {alerts.slice(0, MAX_ALERTS).map((a, i) => (
            <li key={i} className={`cockpit-entry ${a.level === 'danger' ? 'text-danger' : ''}`}>
              <button type="button" className="link-button" onClick={() => ctx.openItem(a.itemId)}>
                {a.message}
              </button>
            </li>
          ))}
          {alerts.length > MAX_ALERTS && <li className="small muted">… et {plural(alerts.length - MAX_ALERTS, 'autre', 'autres')}</li>}
        </ul>
      )}
      <Button size="sm" variant="ghost" onClick={() => ctx.showTab('procurement')}>
        Voir les marchés et achats
      </Button>
    </DashboardCard>
  );
}
