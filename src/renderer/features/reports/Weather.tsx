/** Météo affichée : un symbole **et** un mot, jamais la couleur seule (BAO-7, Question 1). */
import type { WeatherLevel } from '../../../core/contracts/api/reports';
import { WEATHER_DISPLAY } from '../../../core/reports';

export function WeatherTag({ level }: { level: WeatherLevel }) {
  const d = WEATHER_DISPLAY[level];
  return (
    <span className={`weather-tag weather-${level}`} data-weather={level}>
      <span className="weather-symbol" aria-hidden="true">
        {d.symbol}
      </span>{' '}
      <span className="weather-label">{d.label}</span>
    </span>
  );
}
