/**
 * CONTRAT DE MODULE « meetings » — responsable : Chantier C — Réunions et décisions (UC-29, UC-30, UC-32 à UC-35).
 * Les méthodes de ce module sont préfixées par `meetings.`. Seul le responsable du module modifie ce fichier.
 */
import { type ModuleApi } from './common';

export const meetingsParams = {} as const;

export interface MeetingsResults {}

export type MeetingsApi = ModuleApi<typeof meetingsParams, MeetingsResults>;
