/**
 * CONTRAT DE MODULE « recordings » — responsable : Chantier M — Fournisseurs (UC-30 enregistrement, UC-31 transcription).
 * Les méthodes de ce module sont préfixées par `recordings.`. Seul le responsable du module modifie ce fichier.
 * Décision R-31 : accords distincts avant l'enregistrement et avant tout envoi externe ; réglages de conservation de
 * l'audio et de la transcription séparés, sans durée par défaut ni minimum légal codé ; rien d'enregistré ni d'envoyé
 * par défaut. Sorties d'IA : propositions validées (D-08, RC-01).
 */
import { type ModuleApi } from './common';

export const recordingsParams = {} as const;

export interface RecordingsResults {}

export type RecordingsApi = ModuleApi<typeof recordingsParams, RecordingsResults>;
