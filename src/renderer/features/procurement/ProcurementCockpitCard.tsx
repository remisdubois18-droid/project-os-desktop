/**
 * Encart « Marchés et achats » du tableau de bord (UC-15, UC-18, BAO-10) : nombre de marchés ouverts, consommé et alertes,
 * issus du même calcul que l'onglet (`procurement.summary`) ; chiffres par `procurementCockpitFigures` du noyau (même règle que
 * l'export du tableau de bord, demande BAO-16-R3).
 */
import { procurementCockpitFigures } from '../../../core/procurement';
import { formatMoney } from '../../../core/finance/format';
import { MoreRows } from '../../components/more-rows';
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
  if (!s.configured) {
    return (
      <DashboardCard title={TITLE} testId="marches">
        <p className="muted small">{s.explanations[0]?.text}</p>
      </DashboardCard>
    );
  }
  const f = figures ?? procurementCockpitFigures(s);
  const alerts = f.alerts;
  // D-1187 : aucun marché, aucune pièce, aucune alerte : rien à montrer encore.
  const nothing = [s.contracts, s.pieces, s.orders, s.invoices, s.receipts, s.equipment, alerts].every((l) => l.length === 0);
  return (
    <DashboardCard title={TITLE} count={f.alertCount || undefined} tone={f.tone ?? undefined} testId="marches" empty={nothing}>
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
        {f.toPay && (
          <div>
            <dt>Factures non payées</dt>
            <dd data-measure="a-payer">
              {f.toPay.count}
              {f.toPay.count > 0 && ` (${formatMoney(f.toPay.amount)} ${f.toPay.currency ?? f.currency})`}
            </dd>
          </div>
        )}
        {f.toReceive !== null && (
          <div>
            <dt>Commandes à recevoir</dt>
            <dd data-measure="a-recevoir">{f.toReceive}</dd>
          </div>
        )}
      </dl>
      {alerts.length === 0 ? (
        <p className="muted small">Aucune alerte sur les marchés et achats.</p>
      ) : (
        <ul className="cockpit-list">
          <MoreRows
            rows={alerts}
            max={MAX_ALERTS}
            what="alertes des marchés"
            line={(a, i) => (
              <li key={i} className={`cockpit-entry ${a.level === 'danger' ? 'text-danger' : ''}`}>
                <button type="button" className="link-button" onClick={() => ctx.openItem(a.itemId)}>
                  {a.message}
                </button>
              </li>
            )}
          />
        </ul>
      )}
      <Button size="sm" variant="ghost" onClick={() => ctx.showTab('procurement')}>
        Voir les marchés et achats
      </Button>
    </DashboardCard>
  );
}
