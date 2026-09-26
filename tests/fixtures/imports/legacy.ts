/**
 * Fichier d'un « projet déjà commencé » tel qu'un tableur Windows l'exporte : Windows-1252, séparateur point-virgule,
 * dates JJ/MM/AAAA, nombres à virgule, un champ entre guillemets contenant le séparateur, une ligne vide, une date
 * inexistante (erreur attendue) et un statut propre à l'ancien outil (« Suspendue », sans équivalent automatique).
 * Données fictives et génériques.
 */
import { writeFileSync } from 'node:fs';
import { encodeWindows1252 } from '../../../src/core/imports';

export const LEGACY_CSV = [
  'N°;Intitulé;Responsable;Début;Échéance;Priorité;Statut;Charge (j)',
  'T-1;Recenser les besoins;Camille Martin;01/09/2026;15/09/2026;Haute;Terminée;3,5',
  'T-2;Rédiger le cahier des charges;Alex Durand;16/09/2026;30/09/2026;Normale;En cours;5',
  'T-3;"Choisir le prestataire; consulter";Alex Durand;01/10/2026;31/02/2026;Normale;À faire;',
  'T-4;Former les agents;Dominique Leroy;02/11/2026;20/11/2026;Basse;Suspendue;1 234,5',
  '',
  'T-5;Préparer la communication;;;;Normale;À faire;',
].join('\r\n');

export function writeLegacyCsv(path: string): void {
  writeFileSync(path, encodeWindows1252(LEGACY_CSV));
}
