/**
 * CONTRAT DE MODULE « packs » — responsable : Chantier G — Studio (mission 2, UC-13, écart EC-39 ; décision R-15).
 * Les méthodes de ce module sont préfixées par `packs.`. Seul le responsable du module modifie ce fichier.
 * Packs d'éléments (workflows, formulaires, références de modèles documentaires) créés, versionnés et partagés par les
 * utilisateurs, sans appartenance obligatoire ; importés par copie, jamais par remplacement ; évolution sans effacer ni
 * imposer. Distinct du pack de méthode (`project-os/method-pack`, `studio.*`, coordination). Un pack ne transporte
 * aucun fichier de modèle : il le référence (D3-8, revue A3-GP-1) ; le transport reste l'extension déclarative (N).
 */
import { type ModuleApi } from './common';

export const packsParams = {} as const;

export interface PacksResults {}

export type PacksApi = ModuleApi<typeof packsParams, PacksResults>;
