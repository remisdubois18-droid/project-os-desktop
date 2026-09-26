/**
 * CONTRAT DE MODULE « documents » — responsable : Chantier D — Documents (UC-23 à UC-28).
 * Les méthodes de ce module sont préfixées par `documents.`. Seul le responsable du module modifie ce fichier.
 */
import { type ModuleApi } from './common';

export const documentsParams = {} as const;

export interface DocumentsResults {}

export type DocumentsApi = ModuleApi<typeof documentsParams, DocumentsResults>;
