/**
 * Encart « Marchés et achats » du tableau de bord (UC-15, UC-18, BAO-10) : nombre de marchés ouverts, consommé et alertes,
 * issus du même calcul que l'onglet (`procurement.summary`) ; chiffres par `procurementCockpitFigures` du noyau (même règle que
 * l'export du tableau de bord, demande BAO-16-R3). Lecture par `call` ; réponse vide (`null`) : l'encart le dit.
 */
import { procurementCockpitFigures } from '../../../core/procurement';
import { formatMoney } from '../../../core/finance/format';
import { plural } from '../../components/text';
import { Button, DashboardCard, ErrorBanner, Spinner } from '../../components/ui';
import { useFoldAlerts } from '../../components/fold-alerts';
import type { ProjectContext } from '../types';
import { useProcurement } from './ProcurementTab';

const MAX_ALERTS = 4;
const TITLE = 'Marchés et achats';

export function ProcurementCockpitCard({ ctx }: { ctx: ProjectContext }) {
  const q = useProcurement(ctx);
  const s = q.data;
  const figures = s?.configured && !q.error ? procurementCockpitFigures(s) : null;
  useFoldAlerts('marches', figures?.alertCount ?? 0, figures?.tone === 'danger');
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
  const f = figures ?? procurementCockpitFigures(s);
  const alerts = f.alerts;
  return (
    <DashboardCard title={TITLE} count={f.alertCount || undefined} tone={f.tone ?? undefined} testId="marches">
      <dl className="cockpit-figures">
        <div>
          <dt>Marchés ouverts</dt>
          <dd data-measure="marches-ouverts">{f.openContracts}</dd>
        </div>
        <div>
          <dt>Consommé (marchés ouverts)</dt>
          <dd data-measure="consomme">
            {formatMoney(f.consumed)} {f.currency}
          </dd>
        </div>
        <div>
          <dt>Facturé (marchés ouverts)</dt>
          <dd data-measure="facture">
            {formatMoney(f.invoiced)} {f.currency}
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
