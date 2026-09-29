/**
 * Logique pure des packs d'éléments — responsable : Chantier G — Studio (mission 2, UC-13, EC-39 ; ADR G-2).
 * Réutilisation imposée (D3-8 du moment A des missions 3) : aides du Studio en lecture seule (`workflowFromModel`,
 * `uniqueKey`, `uniqueFieldKey`, `newField`, `addSection`, `placeField`) et validation du brouillon résultant par
 * `validateMethodDefinition` ; aucune seconde validation ni seconde logique de copie.
 */
export * from './elements';
export * from './format';
export * from './insert';
export * from './remap';
