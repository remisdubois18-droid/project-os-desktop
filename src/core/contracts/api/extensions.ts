/**
 * CONTRAT DE MODULE « extensions » — responsable : Chantier I — Extensions déclaratives (UC-38).
 * Les méthodes de ce module sont préfixées par `extensions.`. Seul le responsable du module modifie ce fichier.
 */
import { type ModuleApi } from './common';

export const extensionsParams = {} as const;

export interface ExtensionsResults {}

export type ExtensionsApi = ModuleApi<typeof extensionsParams, ExtensionsResults>;
