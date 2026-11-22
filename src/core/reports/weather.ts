/**
 * Météo d'un point d'avancement (BAO-7, UC-15) : niveaux, mots et symboles, validation d'un point. Noyau pur.
 * La météo est **choisie par une personne** : aucune fonction ici ne la calcule (Question 1 de la fiche BAO-7).
 */
import { REPORT_NOTE_MAX, WEATHER_LEVELS, type ProgressReportSummary, type WeatherLevel } from '../contracts/api/reports';
import { formatDateFr, isIsoDate } from '../domain/dates';
import { WORD_HEADING_MARK } from './word';

/** Mot et symbole de chaque niveau : l'écran montre toujours les deux, jamais la couleur seule. */
export const WEATHER_DISPLAY: Readonly<Record<WeatherLevel, { label: string; symbol: string }>> = {
  good: { label: 'Bon', symbol: '☀' },
  watch: { label: 'À surveiller', symbol: '⛅' },
  bad: { label: 'En difficulté', symbol: '⛈' },
};

export const isWeatherLevel = (v: unknown): v is WeatherLevel => typeof v === 'string' && (WEATHER_LEVELS as readonly string[]).includes(v);

/** « ☀ Bon », « ⛅ À surveiller », « ⛈ En difficulté ». */
export function weatherText(level: WeatherLevel): string {
  const d = WEATHER_DISPLAY[level];
  return `${d.symbol} ${d.label}`;
}

/** Phrase de l'encart « Météo du projet » quand le projet n'a aucun point d'avancement. */
export const WEATHER_CARD_EMPTY = 'Aucun point d’avancement.';
/**
 * Phrase de l'encart « Météo du projet » quand le compte ne lit pas la météo (relance D-267, constat n1) : jamais « aucun
 * point », puisque le projet en a peut-être.
 */
export const WEATHER_CARD_UNREAD = 'Votre compte ne lit pas la météo de ce projet.';

/** Ce que l'encart lit du dernier point (`report.latest`) : météo, jour, dernier auteur, commentaire. */
export type WeatherCardSource = Pick<ProgressReportSummary, 'weather' | 'reportDate' | 'updatedBy' | 'weatherNote'>;

/**
 * Texte de l'encart « Météo du projet », ligne par ligne, dans l'ordre de l'écran. Une seule règle (CH-12) pour l'encart
 * du tableau de bord (`ReportsCockpitCard.tsx`) et l'export du tableau de bord (BAO-16, étape E3 ; Demande BAO-16-R2) :
 * `lines` est exactement ce que la personne lit à l'écran.
 */
export type WeatherCardText =
  | { kind: 'empty'; lines: [string] }
  | { kind: 'unread'; lines: [string] }
  | {
      kind: 'point';
      level: WeatherLevel;
      symbol: string;
      label: string;
      /** « ⛅ À surveiller » (`weatherText`). */
      weather: string;
      /** « Point du 19/11/2026 · Camille ». */
      point: string;
      /** Commentaire du point, `null` s'il est vide. */
      note: string | null;
      lines: string[];
    };

/**
 * Entrée : le `report` de `report.latest`, `null` sans point, ou `'unread'` quand le compte ne lit pas la météo. « Non lu »
 * se décide **avant** l'appel, d'après le droit : `report.latest` rend lui-même `null` quand il n'y a aucun point.
 */
export function weatherCardText(report: WeatherCardSource | null | 'unread'): WeatherCardText {
  if (report === 'unread') return { kind: 'unread', lines: [WEATHER_CARD_UNREAD] };
  if (!report) return { kind: 'empty', lines: [WEATHER_CARD_EMPTY] };
  const d = WEATHER_DISPLAY[report.weather];
  const weather = weatherText(report.weather);
  const point = `Point du ${formatDateFr(report.reportDate)} · ${report.updatedBy}`;
  const note = report.weatherNote ? report.weatherNote : null;
  return { kind: 'point', level: report.weather, symbol: d.symbol, label: d.label, weather, point, note, lines: note ? [weather, point, note] : [weather, point] };
}

export interface ReportInput {
  reportDate: string;
  weather: WeatherLevel;
  weatherNote: string;
}

export type ReportInputCheck = { ok: true; value: ReportInput } | { ok: false; field: keyof ReportInput; message: string };

/** Contrôle d'un point saisi : jour réel `AAAA-MM-JJ`, météo connue, commentaire de 2 000 signes au plus (espaces retirés). */
export function validateReportInput(input: ReportInput): ReportInputCheck {
  if (!isIsoDate(input.reportDate)) return { ok: false, field: 'reportDate', message: 'La date du point doit être un jour réel au format AAAA-MM-JJ.' };
  if (!isWeatherLevel(input.weather)) return { ok: false, field: 'weather', message: 'Choisissez une météo : Bon, À surveiller ou En difficulté.' };
  // La marque interne des intertitres du fichier Word (U+E000) est retirée : un commentaire n'en fabrique jamais un.
  const note = typeof input.weatherNote === 'string' ? input.weatherNote.split(WORD_HEADING_MARK).join('').trim() : '';
  if (note.length > REPORT_NOTE_MAX) return { ok: false, field: 'weatherNote', message: `Le commentaire dépasse ${REPORT_NOTE_MAX} signes : raccourcissez-le.` };
  return { ok: true, value: { reportDate: input.reportDate, weather: input.weather, weatherNote: note } };
}
