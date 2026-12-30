/**
 * CONTRAT « santé des connexions » (D-1020, D-1023) : méthodes `connectors.health…`, réunies dans `connectors.ts`.
 *
 * - un seul endroit dit, pour chaque connexion de ce poste, sa dernière lecture réussie, sa dernière erreur et ce qu'il y a à faire ;
 * - une connexion surveillée est relue de temps en temps, l'application ouverte : un changement donne un avis, rien n'est appliqué ;
 * - tout est propre au poste ; aucun secret ni aucune valeur lue n'est rendu.
 */
import { z } from 'zod';
import type { HealthState } from '../../connectors/health';
import { idSchema } from './common';

export const CONNECTION_FAMILIES = ['connection', 'agenda', 'mail', 'm365', 'google', 'storage', 'channel'] as const;
/** `connection` : fichier, agenda exporté ou outil ; les autres ont leur région dans la page « Connecteurs ». */
export type ConnectionFamily = (typeof CONNECTION_FAMILIES)[number];

const target = { family: z.enum(CONNECTION_FAMILIES), id: idSchema };

export const connectorsSanteParams = {
  'connectors.health': z.strictObject({ projectId: idSchema.optional() }).optional(),
  /** Lecture ou test demandé par la personne : rien n'est écrit dans l'outil ni dans le projet. */
  'connectors.healthCheck': z.strictObject(target),
  'connectors.healthWatch': z.strictObject({ ...target, watch: z.boolean() }),
  /** Fin du mot de passe ou du jeton, saisie par la personne ; `null` : aucune. */
  'connectors.healthSetEnd': z.strictObject({ ...target, endsOn: z.iso.date().nullable() }),
  /** Avis en cours : connexions surveillées qui ont changé depuis la dernière comparaison, ou que Project OS ne peut plus relire (D-1271). */
  'connectors.healthChanges': z.strictObject({}).optional(),
  /** « J'ai vu » : l'avis part, rien n'est appliqué. */
  'connectors.healthSeen': z.strictObject(target),
} as const;

export interface ConnectionChange {
  family: ConnectionFamily;
  id: string;
  label: string;
  projectId: string;
  projectName: string;
  at: string;
  /** Événements changés ; `null` : un fichier ou un outil dit seulement qu'il a changé. */
  count: number | null;
  /** Ce qui empêche de surveiller cette connexion, à corriger par la personne ; `null` : elle a changé. */
  stopped: string | null;
}

export interface ConnectionHealth {
  family: ConnectionFamily;
  id: string;
  label: string;
  /** Service ou genre, en clair. */
  what: string;
  /** `null` : compte ou dossier commun à tous les projets. */
  projectId: string | null;
  projectName: string | null;
  state: HealthState;
  /** Ce qu'il y a à faire ; `null` : rien. */
  todo: string | null;
  lastOkAt: string | null;
  /** Dernière erreur, gardée même après une réussite. */
  lastError: { at: string; message: string } | null;
  /** Fin annoncée par le fournisseur du compte ; `null` : inconnue. */
  endsAt: string | null;
  /** Fin saisie par la personne (date). */
  endsOn: string | null;
  canCheck: boolean;
  /** Un mot de passe ou un jeton saisi par la personne sert ici : sa fin peut être notée. */
  canEnd: boolean;
  /** `null` : cette connexion ne peut pas être surveillée. */
  watch: boolean | null;
  change: { at: string; count: number | null } | null;
}

export interface ConnectorsSanteResults {
  'connectors.health': ConnectionHealth[];
  'connectors.healthCheck': ConnectionHealth;
  'connectors.healthWatch': ConnectionHealth;
  'connectors.healthSetEnd': ConnectionHealth;
  'connectors.healthChanges': ConnectionChange[];
  'connectors.healthSeen': { seen: boolean };
}
