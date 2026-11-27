/**
 * Météo au portefeuille (BAO-7, étape 3, résultat 12 ; UC-21) — fichier de BAO-7 : colonne « Météo » de « Détails par projet »
 * (`IndicatorsPanel.tsx`, passage CH-259 : en-tête, une cellule, une lecture). Placé dans le module « portfolio » et non dans
 * `features/reports/` (fiche) : les frontières (`scripts/check-boundaries.mjs`) interdisent à un module d'interface d'en
 * importer un autre ; il n'importe donc que le noyau, `api`, `components` et `shell` (Demande BAO-7-D15). La météo d'un projet est celle de son
 * dernier point d'avancement, **posée par une personne** (Question 1) : un projet sans point, ou que le compte ne lit pas,
 * montre « — », jamais un niveau inventé. Symbole et mot : règle du noyau (`WEATHER_DISPLAY`, `weatherText`, comme l'encart).
 *
 * Lecture : une seule, `callIfAllowed('report.latestByProject', { projectIds })` sur les projets affichés (recherche et filtres
 * appliqués), coupés à `REPORT_PROJECTS_MAX` ; relue quand la liste change ou qu'un point change. Sans droit : aucun appel,
 * donc aucun refus inscrit au Journal ; le serveur ne rend de toute façon que les projets que le compte lit, sans dire les autres.
 * L'export du portefeuille ne reprend pas encore cette colonne (demande à BAO-16, plus tard).
 */
import type { ChangeNotice } from '../../../core/contracts/entities';
import { REPORT_PROJECTS_MAX, type ProjectWeather } from '../../../core/contracts/api/reports';
import { formatDateFr } from '../../../core/domain/dates';
import { WEATHER_DISPLAY, weatherText } from '../../../core/reports';
import { useQuery } from '../../api/hooks';
import { callIfAllowed } from '../../components/permissions';
import { useNavigation } from '../../shell/navigation';

/** Valeur d'une cellule sans météo lue (aucun point, projet non lu, lecture en cours). */
export const PORTFOLIO_WEATHER_NONE = '—';
/** Phrase d'un projet au-delà des premiers affichés (borne de `report.latestByProject`). */
export const PORTFOLIO_WEATHER_TOO_MANY = `Météo lue pour les ${REPORT_PROJECTS_MAX.toLocaleString('fr-FR')} premiers projets affichés seulement : affinez la recherche.`;

/** Projets demandés (coupés à la borne) et météo rendue ; `weather: null` : le compte ne lit pas la météo du portefeuille. */
export interface PortfolioWeatherData {
  asked: string[];
  weather: ProjectWeather[] | null;
}

/** Lecture de la météo des projets affichés : coupée à la borne, par `callIfAllowed` seulement ; aucun appel sans projet. */
export async function loadPortfolioWeather(projectIds: readonly string[]): Promise<PortfolioWeatherData> {
  const asked = projectIds.slice(0, REPORT_PROJECTS_MAX);
  if (asked.length === 0) return { asked, weather: [] };
  return { asked, weather: await callIfAllowed('report.latestByProject', { projectIds: asked }) };
}

const concernsWeather = (n: ChangeNotice[]) => n.some((x) => x.entityKind === 'report' || x.entityKind === 'project');

/** Météo des projets affichés, relue quand la liste change (clé des identifiants) ou qu'un point change. */
export function usePortfolioWeather(projectIds: readonly string[]): PortfolioWeatherData | undefined {
  const key = projectIds.join(',');
  return useQuery(() => loadPortfolioWeather(key ? key.split(',') : []), [key], concernsWeather).data;
}

/** Cellule « Météo » d'un projet : niveau et date du dernier point, lien vers ses points d'avancement ; sinon « — ». */
export function PortfolioWeatherCell({ projectId, projectName, data }: { projectId: string; projectName: string; data: PortfolioWeatherData | undefined }) {
  const nav = useNavigation();
  if (data && !data.asked.includes(projectId)) {
    return (
      <td data-portfolio-weather="">
        <span className="muted">{PORTFOLIO_WEATHER_NONE}</span> <span className="muted small">{PORTFOLIO_WEATHER_TOO_MANY}</span>
      </td>
    );
  }
  const w = data?.weather?.find((x) => x.projectId === projectId);
  if (!w) {
    return (
      <td data-portfolio-weather="">
        <span className="muted">{PORTFOLIO_WEATHER_NONE}</span>
      </td>
    );
  }
  const day = formatDateFr(w.reportDate);
  const label = `Météo : ${weatherText(w.weather)}, point du ${day} — ouvrir les points d’avancement du projet ${projectName}`;
  return (
    <td data-portfolio-weather="">
      <button type="button" className="link-button portfolio-link" aria-label={label} title={label} data-portfolio-link="weather" onClick={() => nav.navigate({ kind: 'project', projectId, tab: 'tab:reports' })}>
        <span className={`weather-tag weather-${w.weather}`} data-weather={w.weather}>
          <span className="weather-symbol" aria-hidden="true">
            {WEATHER_DISPLAY[w.weather].symbol}
          </span>{' '}
          <span className="weather-label">{WEATHER_DISPLAY[w.weather].label}</span>
        </span>{' '}
        <span className="muted small">{day}</span>
      </button>
    </td>
  );
}
