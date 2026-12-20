/**
 * Encart « Budget » du tableau de bord (UC-15, UC-18) : totaux prévu / engagé / réalisé, enveloppe et alertes de
 * dépassement, issus du même calcul que l'onglet « Budget » (`finance.budget`).
 */
import type { ChangeNotice } from '../../../core/contracts/entities';
import { formatAmount } from '../../../core/finance/format';
import { useQuery } from '../../api/hooks';
import { call } from '../../api/client';
import { Button, DashboardCard, ErrorBanner, Spinner } from '../../components/ui';
import type { ProjectContext } from '../types';
import { plural } from '../../components/text';
import { BudgetCockpitChart } from './BudgetCockpitChart';

const MAX_ALERTS = 4;

export function BudgetCockpitCard({ ctx }: { ctx: ProjectContext }) {
  const concerns = (n: ChangeNotice[]) => n.some((x) => x.projectId === ctx.project.id);
  // Lecture du budget par `call` ; réponse vide (`null`) : la carte le dit.
  const q = useQuery(() => call('finance.budget', { projectId: ctx.project.id }), [ctx.project.id], concerns);
  const s = q.data;
  if (s === null) {
    return (
      <DashboardCard title="Budget" testId="budget">
        <p className="muted small">Votre compte ne lit pas le budget de ce projet.</p>
      </DashboardCard>
    );
  }
  if (!s) {
    return (
      <DashboardCard title="Budget" testId="budget">
        {q.error ? <ErrorBanner error={q.error} /> : <Spinner />}
      </DashboardCard>
    );
  }
  if (!s.configured) {
    return (
      <DashboardCard title="Budget" testId="budget">
        <p className="muted small">{s.explanations[0]?.text}</p>
      </DashboardCard>
    );
  }
  const alerts = [...s.alerts].sort((a, b) => (a.level === b.level ? 0 : a.level === 'danger' ? -1 : 1));
  const danger = alerts.some((a) => a.level === 'danger');
  const amount = (v: number) => `${formatAmount(v)} ${s.currency}`;
  const measures = s.measures.filter((m) => m.available);
  // D2 (PIL-02, D-437 « budget sans ligne ») : sans ligne, sans alerte ni enveloppe, ni totaux à 0 € ni graphique vide ; l'encart est
  // masqué et nommé dans « Rien à signaler ».
  const nothing = s.lines.length === 0 && alerts.length === 0 && !(s.envelope && s.envelope.value !== null);
  return (
    <DashboardCard title="Budget" count={alerts.length || undefined} tone={danger ? 'danger' : alerts.length ? 'warning' : undefined} testId="budget" empty={nothing}>
      <dl className="cockpit-figures">
        {measures.map((m) => (
          <div key={m.key}>
            <dt>{m.label}</dt>
            <dd data-measure={m.key}>{amount(s.totals[m.key])}</dd>
          </div>
        ))}
        {s.envelope && s.envelope.value !== null && (
          <div>
            <dt>{s.envelope.label}</dt>
            <dd data-measure="envelope">{amount(s.envelope.value)}</dd>
          </div>
        )}
      </dl>
      <BudgetCockpitChart summary={s} />
      {alerts.length === 0 ? (
        <p className="muted small">Aucun dépassement ni seuil d’alerte atteint.</p>
      ) : (
        <ul className="cockpit-list">
          {alerts.slice(0, MAX_ALERTS).map((a, i) => (
            <li key={i} className={`cockpit-entry ${a.level === 'danger' ? 'text-danger' : ''}`}>
              {a.itemId ? (
                <button type="button" className="link-button" onClick={() => ctx.openItem(a.itemId!)}>
                  {a.message}
                </button>
              ) : (
                <span>{a.message}</span>
              )}
            </li>
          ))}
          {alerts.length > MAX_ALERTS && <li className="small muted">… et {plural(alerts.length - MAX_ALERTS, 'autre', 'autres')}</li>}
        </ul>
      )}
      <Button size="sm" variant="ghost" onClick={() => ctx.showTab('finance')}>
        Voir le budget détaillé
      </Button>
    </DashboardCard>
  );
}
