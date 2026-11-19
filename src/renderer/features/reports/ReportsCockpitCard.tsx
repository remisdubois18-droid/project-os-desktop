/**
 * Encart « Météo du projet » du tableau de bord (BAO-7, UC-15) : météo du dernier point d'avancement (posée par une personne,
 * jamais calculée), date du point, commentaire, lien vers les points. Lecture par `callIfAllowed` : sans droit, rien n'est
 * appelé et l'encart le dit.
 */
import { formatDateFr } from '../../../core/domain/dates';
import { useQuery } from '../../api/hooks';
import { Button, DashboardCard, ErrorBanner, Spinner } from '../../components/ui';
import { callIfAllowed } from '../../components/permissions';
import type { ProjectContext } from '../types';
import { concernsReports } from './data';
import { WeatherTag } from './Weather';

export function ReportsCockpitCard({ ctx }: { ctx: ProjectContext }) {
  const projectId = ctx.project.id;
  const q = useQuery(
    async () => ({ latest: await callIfAllowed('report.latest', { projectId }, projectId) }),
    [projectId],
    concernsReports(projectId),
  );
  const latest = q.data?.latest ?? null;
  return (
    <DashboardCard title="Météo du projet" testId="meteo">
      {!q.data ? (
        q.error ? <ErrorBanner error={q.error} /> : <Spinner />
      ) : !latest ? (
        <p className="muted small">Aucun point d’avancement.</p>
      ) : (
        <div className="weather-card">
          <p className="weather-current">
            <WeatherTag level={latest.report.weather} />
          </p>
          <p className="small muted">Point du {formatDateFr(latest.report.reportDate)} · {latest.report.updatedBy}</p>
          {latest.report.weatherNote && <p className="small weather-note">{latest.report.weatherNote}</p>}
        </div>
      )}
      <Button size="sm" variant="ghost" onClick={() => ctx.showTab('reports')}>
        Points d’avancement
      </Button>
    </DashboardCard>
  );
}
