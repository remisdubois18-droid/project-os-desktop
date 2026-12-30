/** Exemple modifiable du « Journal de chantier » (D-1340) : un type neutre, sans statut, aucune règle d'une organisation. */
import type { FieldDef, MethodDefinition, ObjectTypeDef } from '../contracts/method';
import { addExampleType } from '../studio/example-type';
import { SITELOG_MODULE_ID, type SitelogConfig } from './config';

const weather = (key: string, label: string): FieldDef => ({
  key,
  label,
  type: 'enum',
  options: [
    { key: 'soleil', label: 'Soleil' },
    { key: 'nuages', label: 'Nuages' },
    { key: 'brouillard', label: 'Brouillard' },
    { key: 'pluie', label: 'Pluie' },
    { key: 'orage', label: 'Orage' },
    { key: 'vent', label: 'Vent fort' },
    { key: 'neige', label: 'Neige' },
    { key: 'gel', label: 'Gel' },
    { key: 'canicule', label: 'Forte chaleur' },
  ],
});

/** Ni échéance ni responsable : une journée notée n'est pas un travail à faire, elle n'entre ni dans les retards ni dans « Mon travail ». */
export const siteDayType = (): ObjectTypeDef => ({
  key: 'journee_chantier',
  label: 'Journée de chantier',
  pluralLabel: 'Journées de chantier',
  refPrefix: 'JC',
  description: 'Ce qui s’est passé un jour sur le chantier : météo, effectifs, travaux, livraisons et incidents.',
  traits: [],
  fields: [
    { key: 'jour', label: 'Date', type: 'date', required: true },
    weather('meteo_matin', 'Météo du matin'),
    weather('meteo_apres_midi', 'Météo de l’après-midi'),
    { key: 'temperature_basse', label: 'Température la plus basse (°C)', type: 'number', min: -60, max: 60 },
    { key: 'temperature_haute', label: 'Température la plus haute (°C)', type: 'number', min: -60, max: 60 },
    { key: 'heures_perdues', label: 'Heures perdues à cause du temps', type: 'number', min: 0, max: 24, description: 'Durée d’arrêt du chantier ce jour-là. Vide : aucune.' },
    { key: 'effectifs', label: 'Effectifs', type: 'longtext', description: 'Une ligne par entreprise. Exemple : « Maçonnerie : 4 ».' },
    { key: 'travaux', label: 'Travaux du jour', type: 'longtext' },
    { key: 'livraisons', label: 'Livraisons', type: 'longtext', description: 'Une livraison par ligne. Exemple : « 8 h 30, carrelage du premier étage, 40 m² ».' },
    { key: 'incidents', label: 'Incidents', type: 'longtext', description: 'Un incident par ligne : accident, dégât, arrêt, vol.' },
    { key: 'photos', label: 'Photos', type: 'file' },
  ],
  roles: { description: 'travaux' },
});

/** Ajoute l'exemple à une copie de la définition ; un bloc existant est gardé tel quel, aucun type n'est remplacé. */
export function withRecommendedSitelog(def: MethodDefinition): MethodDefinition {
  if (def.modules?.[SITELOG_MODULE_ID] !== undefined) return def;
  const out: MethodDefinition = structuredClone(def);
  const typeKey = addExampleType(out, siteDayType());
  const block: SitelogConfig = {
    typeKey,
    dateField: 'jour',
    morningField: 'meteo_matin',
    afternoonField: 'meteo_apres_midi',
    lowField: 'temperature_basse',
    highField: 'temperature_haute',
    lostHoursField: 'heures_perdues',
    crewField: 'effectifs',
    workField: 'travaux',
    deliveriesField: 'livraisons',
    incidentsField: 'incidents',
    photosField: 'photos',
  };
  out.modules = { ...(out.modules ?? {}), [SITELOG_MODULE_ID]: block };
  return out;
}
