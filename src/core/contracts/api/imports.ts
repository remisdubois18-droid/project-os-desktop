/**
 * CONTRAT DE MODULE « imports » — responsable : Chantier H — Import d'un projet déjà commencé (UC-06).
 * Les méthodes de ce module sont préfixées par `imports.`. Seul le responsable du module modifie ce fichier.
 */
import { type ModuleApi } from './common';

export const importsParams = {} as const;

export interface ImportsResults {}

export type ImportsApi = ModuleApi<typeof importsParams, ImportsResults>;
