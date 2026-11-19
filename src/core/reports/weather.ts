/**
 * Météo d'un point d'avancement (BAO-7, UC-15) : niveaux, mots et symboles, validation d'un point. Noyau pur.
 * La météo est **choisie par une personne** : aucune fonction ici ne la calcule (Question 1 de la fiche BAO-7).
 */
import { REPORT_NOTE_MAX, WEATHER_LEVELS, type WeatherLevel } from '../contracts/api/reports';
import { isIsoDate } from '../domain/dates';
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
