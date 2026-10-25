/**
 * Exports de suivi budgétaire fabriqués (P4a, UC-06 et UC-18) : colonnes génériques (n° d'engagement, libellé, budget
 * voté, engagé, mandaté), CSV à point-virgule en Windows-1252, montants « 1 234,56 € » (espace insécable avant le
 * symbole), une cellule vide (engagé de « Licences »). Aucun nom de logiciel financier, aucune règle d'une organisation.
 */
import { writeFileSync } from 'node:fs';
import { encodeWindows1252 } from '../../../src/core/imports';

const NBSP = ' ';
const eur = (s: string) => `${s}${NBSP}€`;

/** Premier export du mois. Totaux attendus : prévu 14 234,56 ; engagé 13 100 (92 % : seuil d’alerte de 90 %) ; réalisé 5 100. */
export const EXPORT_1 = [
  'N° d’engagement;Libellé;Budget voté;Engagé;Mandaté',
  ['EN-001', 'Serveurs', eur('12 000,00'), eur('12 000,00'), eur('4 000,00')].join(';'),
  ['EN-002', 'Licences', eur('1 000,00'), '', eur('0,00')].join(';'),
  ['EN-003', 'Formation', eur('1 234,56'), eur('1 100,00'), eur('1 100,00')].join(';'),
].join('\r\n');

/**
 * Second export, modifié : colonnes dans un autre ordre, une colonne nouvelle (« Observations »), « Serveurs » et
 * « Licences » changent de montants, « Formation » est inchangée, « Maintenance » est nouvelle.
 * Totaux attendus : prévu 15 734,56 ; engagé 14 900 ; réalisé 8 100.
 */
export const EXPORT_2 = [
  'Libellé;N° d’engagement;Budget voté;Mandaté;Engagé;Observations',
  ['Serveurs', 'EN-001', eur('12 000,00'), eur('7 000,00'), eur('12 500,00'), 'Livraison partielle'].join(';'),
  ['Licences', 'EN-002', eur('1 000,00'), eur('0,00'), eur('1 300,00'), ''].join(';'),
  ['Formation', 'EN-003', eur('1 234,56'), eur('1 100,00'), eur('1 100,00'), ''].join(';'),
  ['Maintenance', 'EN-004', eur('1 500,00'), eur('0,00'), eur('0,00'), ''].join(';'),
].join('\r\n');

/** Export dont une colonne enregistrée a disparu (« Mandaté ») : l'application doit la signaler. */
export const EXPORT_MISSING_COLUMN = [
  'N° d’engagement;Libellé;Budget voté;Engagé',
  ['EN-001', 'Serveurs', eur('12 000,00'), eur('12 000,00')].join(';'),
].join('\r\n');

export function writeBudgetCsv(path: string, text: string): void {
  writeFileSync(path, encodeWindows1252(text));
}

/** Destinations choisies à la main pour le premier export (aucune n'est proposée automatiquement sauf le libellé). */
export const BUDGET_TARGETS_BY_HEADER = {
  'N° d’engagement': '',
  Libellé: 'title',
  'Budget voté': 'field:montant_prevu',
  Engagé: 'field:montant_engage',
  Mandaté: 'field:montant_realise',
} as const;
