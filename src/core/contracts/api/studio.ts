/**
 * CONTRAT DE MODULE « studio » — responsable : Chantier B — Studio de méthodes (UC-07, UC-08, UC-09, UC-10, UC-12, UC-13).
 * Les méthodes de ce module sont préfixées par `studio.`. Seul le responsable du module modifie ce fichier.
 */
import { type ModuleApi } from './common';

export const studioParams = {} as const;

export interface StudioResults {}

export type StudioApi = ModuleApi<typeof studioParams, StudioResults>;
