/**
 * Météo affichée : un symbole **et** un mot, jamais la couleur seule (BAO-7, Question 1). Le symbole est dessiné
 * (charte §6) ; un fichier produit garde le caractère de `weatherText`.
 * Pastille commune (passage CH-268, BAO-7 relance 1, R2) : déplacée de `features/reports/Weather.tsx`, qui la réexporte, pour
 * que la colonne « Météo » du portefeuille l'emploie aussi (une seule pastille, CH-12). Le style `.weather-tag*` reste dans
 * `features/reports/reports.css`.
 */
import type { WeatherLevel } from '../../core/contracts/api/reports';
import { WEATHER_DISPLAY } from '../../core/reports';
import { Sign } from './icons';

export function WeatherTag({ level }: { level: WeatherLevel }) {
  const d = WEATHER_DISPLAY[level];
  return (
    <span className={`weather-tag weather-${level}`} data-weather={level}>
      <Sign kind={`weather-${level}`} />{' '}
      <span className="weather-label">{d.label}</span>
    </span>
  );
}
