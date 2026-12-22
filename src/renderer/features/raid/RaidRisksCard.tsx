/**
 * Encart « Risques principaux » du tableau de bord (UC-15, UC-17) : risques ouverts les plus critiques, avec leur
 * niveau écrit, issus du même calcul que le registre (`risks.register`, sélection « ouverts »). Audit US-020 : le bouton mène à la
 * section « Risques » de l'onglet « RAID », seul lieu des risques (l'onglet « Risques » est fusionné dedans).
 */
import type { ChangeNotice } from '../../../core/contracts/entities';
import { useQuery } from '../../api/hooks';
import { call } from '../../api/client';
import { Button, DashboardCard, ErrorBanner, Spinner } from '../../components/ui';
import { useFoldAlerts } from '../../components/fold-alerts';
import type { ProjectContext } from '../types';
import { LevelTag } from './RaidRiskMatrix';
import { plural } from '../../components/text';

const MAX = 5;

export function RaidRisksCard({ ctx }: { ctx: ProjectContext }) {
  const concerns = (n: ChangeNotice[]) => n.some((x) => x.projectId === ctx.project.id);
  // Registre des risques lu par `call` ; réponse vide (`null`) : la carte le dit (D9, D-267).
  const reg = useQuery(() => call('risks.register', { projectId: ctx.project.id, scope: 'open' }), [ctx.project.id], concerns);
  const r = reg.data;
  // V-19 : un risque ouvert au niveau le plus élevé est l'alerte de cet encart.
  const highest = r?.legend.at(-1)?.key ?? null;
  useFoldAlerts('risques', r?.configured && highest !== null ? r.rows.filter((row) => row.level?.key === highest).length : 0, true);
  if (r === null) {
    return (
      <DashboardCard title="Risques principaux" testId="risques">
        <p className="muted small">Votre compte ne lit pas les risques de ce projet.</p>
      </DashboardCard>
    );
  }
  if (!r) {
    return (
      <DashboardCard title="Risques principaux" testId="risques">
        {reg.error ? <ErrorBanner error={reg.error} /> : <Spinner />}
      </DashboardCard>
    );
  }
  if (!r.configured) {
    return (
      <DashboardCard title="Risques principaux" testId="risques">
        <p className="muted small">{r.explanations[0]}</p>
      </DashboardCard>
    );
  }
  const top = r.legend.at(-1)?.key ?? null;
  const atTop = r.rows.filter((row) => top !== null && row.level?.key === top).length;
  const rated = r.rows.filter((row) => row.score !== null);
  const unrated = r.rows.length - rated.length;
  return (
    <DashboardCard title="Risques principaux" count={r.rows.length} tone={atTop > 0 ? 'danger' : undefined} testId="risques">
      {r.rows.length === 0 ? (
        <p className="muted small">Aucun risque ouvert.</p>
      ) : (
        <>
          <ul className="cockpit-list">
            {rated.slice(0, MAX).map((row) => (
              <li key={row.id} className="cockpit-entry" data-item-ref={row.ref}>
                <button type="button" className="link-button" onClick={() => ctx.openItem(row.id)}>
                  <span className="ref">{row.ref}</span> {row.title}
                </button>
                <span className="small">
                  <LevelTag level={row.level} /> <span className="muted">· {r.scoreLabel.toLowerCase()} {row.score}</span>
                  {row.owner && <span className="muted"> · {row.owner}</span>}
                </span>
              </li>
            ))}
          </ul>
          <p className="small muted">
            {atTop > 0 ? `${atTop} au niveau le plus élevé. ` : ''}
            {unrated > 0 ? `${plural(unrated, 'risque sans cotation complète', 'risques sans cotation complète')}.` : ''}
          </p>
        </>
      )}
      <Button size="sm" variant="ghost" onClick={() => ctx.showTab('raid')}>
        Voir la matrice et le registre
      </Button>
    </DashboardCard>
  );
}
