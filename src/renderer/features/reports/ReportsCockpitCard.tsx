/**
 * Encart « Météo du projet » du tableau de bord (BAO-7, UC-15) : météo du dernier point d'avancement (posée par une personne,
 * jamais calculée), date du point, commentaire, lien vers les points. Le texte vient de la règle du noyau `weatherCardText`
 * (Demande BAO-16-R2), que l'export du tableau de bord lit aussi.
 * `report.latest` rend `null` quand le projet n'a aucun point.
 */
import { weatherCardText } from '../../../core/reports';
import { useQuery } from '../../api/hooks';
import { Button, DashboardCard, ErrorBanner, Spinner } from '../../components/ui';
import { call } from '../../api/client';
import { useFoldAlerts } from '../../components/fold-alerts';
import type { ProjectContext } from '../types';
import { concernsReports } from './data';
import { WeatherTag } from './Weather';

export function ReportsCockpitCard({ ctx }: { ctx: ProjectContext }) {
  const projectId = ctx.project.id;
  const q = useQuery(() => call('report.latest', { projectId }), [projectId], concernsReports(projectId));
  const text = q.data === undefined ? null : weatherCardText(q.data?.report ?? null);
  // V-19 : une météo « À surveiller » ou « En difficulté » se voit aussi quand l'encart est replié.
  const level = text?.kind === 'point' ? text.level : 'good';
  useFoldAlerts('meteo', level === 'good' ? 0 : 1, level === 'bad');
  return (
    <DashboardCard title="Météo du projet" testId="meteo">
      {!text ? (
        q.error ? <ErrorBanner error={q.error} /> : <Spinner />
      ) : text.kind !== 'point' ? (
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
      {text && (
        <Button size="sm" variant="ghost" onClick={() => ctx.showTab('reports')}>
          Points d’avancement
        </Button>
      )}
    </DashboardCard>
  );
}
