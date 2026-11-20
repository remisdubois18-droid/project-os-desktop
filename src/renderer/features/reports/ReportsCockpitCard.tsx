/**
 * Encart « Météo du projet » du tableau de bord (BAO-7, UC-15) : météo du dernier point d'avancement (posée par une personne,
 * jamais calculée), date du point, commentaire, lien vers les points. Lecture par `callIfAllowed` : sans droit, rien n'est
 * appelé et l'encart le dit. Le texte vient de la règle du noyau `weatherCardText` (Demande BAO-16-R2), que l'export du
 * tableau de bord lit aussi.
 */
import { weatherCardText } from '../../../core/reports';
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
  const text = weatherCardText(latest?.report ?? null);
  return (
    <DashboardCard title="Météo du projet" testId="meteo">
      {!q.data ? (
        q.error ? <ErrorBanner error={q.error} /> : <Spinner />
      ) : text.kind === 'empty' ? (
        <p className="muted small">{text.lines[0]}</p>
      ) : (
        <div className="weather-card">
          <p className="weather-current">
            <WeatherTag level={text.level} />
          </p>
          <p className="small muted">{text.point}</p>
          {text.note && <p className="small weather-note">{text.note}</p>}
        </div>
      )}
      <Button size="sm" variant="ghost" onClick={() => ctx.showTab('reports')}>
        Points d’avancement
      </Button>
    </DashboardCard>
  );
}
