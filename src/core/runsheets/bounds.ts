/** Bornes d'une étape de déroulé : elle commence au plus 30 jours après le début, et dure au plus 7 jours. À part de `model.ts`, car le jugement des lots les lit aussi. */
export const RUNSHEET_OFFSET_MAX = 30 * 24 * 60;
export const RUNSHEET_DURATION_MAX = 7 * 24 * 60;
