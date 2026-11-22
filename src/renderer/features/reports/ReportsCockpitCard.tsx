/**
 * Encart « Météo du projet » du tableau de bord (BAO-7, UC-15) : météo du dernier point d'avancement (posée par une personne,
 * jamais calculée), date du point, commentaire, lien vers les points. Le texte vient de la règle du noyau `weatherCardText`
 * (Demande BAO-16-R2), que l'export du tableau de bord lit aussi.
 * Relance D-267, constat n1 : `report.latest` rend lui-même `null` quand le projet n'a aucun point ; le cas « non lu » se
 * décide donc **avant** l'appel, d'après le droit (`permissionFor`), jamais d'après la valeur rendue. Sans droit, rien n'est
 * appelé (aucun refus inscrit), l'encart dit « non lu » et le lien vers les points n'est pas montré.
 */
import type { ApiResult } from '../../../core/contracts/api';
import { weatherCardText } from '../../../core/reports';
import { useQuery } from '../../api/hooks';
import { Button, DashboardCard, ErrorBanner, Spinner } from '../../components/ui';
import { callIfAllowed, permissionFor } from '../../components/permissions';
import type { ProjectContext } from '../types';
import { concernsReports } from './data';
import { WeatherTag } from './Weather';

/** Lecture de l'encart : `read: false` si le compte ne lit pas la météo ; sinon `latest` (`null` : aucun point). */
export type WeatherCardLoad = { read: false } | { read: true; latest: ApiResult<'report.latest'> };

export async function loadWeatherCard(projectId: string): Promise<WeatherCardLoad> {
  if ((await permissionFor('report.latest', projectId)) !== 'yes') return { read: false };
  return { read: true, latest: await callIfAllowed('report.latest', { projectId }, projectId) };
}

export function ReportsCockpitCard({ ctx }: { ctx: ProjectContext }) {
  const projectId = ctx.project.id;
  const q = useQuery(() => loadWeatherCard(projectId), [projectId], concernsReports(projectId));
  const data = q.data;
  const text = !data ? null : weatherCardText(data.read ? (data.latest?.report ?? null) : 'unread');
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
