/** Encart « Déploiement » du tableau de bord (D-780 ; UC-15) : ce qui est fini, l'écart avec le prévu, puis chaque blocage avec sa raison. */
import { curveGap, resolveRolloutConfig, rolloutRows, rolloutTotals } from '../../../core/rollout';
import { toIsoDate } from '../../../core/domain/dates';
import { useFoldAlerts } from '../../components/fold-alerts';
import { MoreRows } from '../../components/more-rows';
import { Button, DashboardCard } from '../../components/ui';
import type { ProjectContext } from '../types';

const TITLE = 'Déploiement';
const MAX_BLOCKED = 4;

export function RolloutCard({ ctx }: { ctx: ProjectContext }) {
  const def = ctx.method.definition;
  const { config } = resolveRolloutConfig(def);
  const today = toIsoDate(new Date());
  const rows = (config?.grids ?? []).flatMap((g) => rolloutRows(def, g, ctx.items, today));
  const t = rolloutTotals(rows);
  const gap = curveGap(rows, null, today);
  const blocked = rows.filter((r) => r.blocked);
  useFoldAlerts('deploiement', t.blocked + t.late, t.blocked > 0);
  if (!config)
    return (
      <DashboardCard title={TITLE} testId="deploiement">
        <p className="muted small">Le réglage du déploiement est à corriger dans la méthode.</p>
      </DashboardCard>
    );
  return (
    <DashboardCard title={TITLE} count={t.blocked || undefined} tone={t.blocked > 0 ? 'danger' : t.late > 0 ? 'warning' : undefined} testId="deploiement" empty={rows.length === 0}>
      <dl className="cockpit-figures">
        <div>
          <dt>Lignes finies</dt>
          <dd data-measure="finies">
            {t.finished} sur {t.total}
          </dd>
        </div>
        <div>
          <dt>Prévues à ce jour</dt>
          <dd data-measure="prevues">{gap.planned}</dd>
        </div>
        <div>
          <dt>En retard</dt>
          <dd data-measure="retard">{t.late}</dd>
        </div>
      </dl>
      {blocked.length === 0 ? (
        <p className="muted small">Aucune ligne bloquée.</p>
      ) : (
        <ul className="cockpit-list">
          <MoreRows
            rows={blocked}
            max={MAX_BLOCKED}
            what="lignes bloquées"
            line={(r) => (
              <li key={r.item.id} className="cockpit-entry">
                <button type="button" className="link-button" onClick={() => ctx.openItem(r.item.id)}>
                  {r.item.title}
                </button>{' '}
                <span className="small">{r.reason ?? 'raison non écrite'}</span>
              </li>
            )}
          />
        </ul>
      )}
      <Button size="sm" variant="ghost" onClick={() => ctx.showTab('rollout')}>
        Voir le déploiement
      </Button>
    </DashboardCard>
  );
}
