/**
 * Encart « Météo du projet » du tableau de bord (BAO-7, UC-15) : météo du dernier point d'avancement (posée par une personne,
 * jamais calculée), date du point, commentaire, lien vers les points. Le texte vient de la règle du noyau `weatherCardText`
 * (Demande BAO-16-R2), que l'export du tableau de bord lit aussi.
 * Relance D-267, constat n1 : `report.latest` rend lui-même `null` quand le projet n'a aucun point. V1 sans comptes ni droits
 * (D-428) : la météo se lit toujours.
 */
import type { ApiResult } from '../../../core/contracts/api';
import { weatherCardText } from '../../../core/reports';
import { useQuery } from '../../api/hooks';
import { Button, DashboardCard, ErrorBanner, Spinner } from '../../components/ui';
import { call } from '../../api/client';
import { useFoldAlerts } from '../../components/fold-alerts';
import type { ProjectContext } from '../types';
import { concernsReports } from './data';
import { WeatherTag } from './Weather';

/** Lecture de l'encart : `read: false` si le compte ne lit pas la météo ; sinon `latest` (`null` : aucun point). */
export type WeatherCardLoad = { read: false } | { read: true; latest: ApiResult<'report.latest'> };

export async function loadWeatherCard(projectId: string): Promise<WeatherCardLoad> {
  return { read: true, latest: await call('report.latest', { projectId }) };
}

export function ReportsCockpitCard({ ctx }: { ctx: ProjectContext }) {
  const projectId = ctx.project.id;
  const q = useQuery(() => loadWeatherCard(projectId), [projectId], concernsReports(projectId));
  const data = q.data;
  const text = !data ? null : weatherCardText(data.read ? (data.latest?.report ?? null) : 'unread');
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
      {data?.read && (
        <Button size="sm" variant="ghost" onClick={() => ctx.showTab('reports')}>
          Points d’avancement
        </Button>
      )}
    </DashboardCard>
  );
}
