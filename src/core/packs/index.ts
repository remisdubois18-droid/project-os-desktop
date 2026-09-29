/**
 * Logique pure des packs d'éléments — responsable : Chantier G — Studio (mission 2, UC-13, EC-39 ; ADR G-2).
 * Réutilisation (D3-8 du moment A des missions 3) : aides du Studio en lecture seule (`workflowFromModel`,
 * `enableForm`, `addSection`, `placeField`, `updateSection`) et validation du brouillon résultant par
 * `validateMethodDefinition` ; aucune seconde validation. Les copies de champs gardent la clé du pack (`remap.ts`) :
 * `newField` / `uniqueFieldKey` ne servent plus, ils normalisaient la clé (revue R1-G-3).
 */
export * from './elements';
export * from './format';
export * from './insert';
export * from './remap';
