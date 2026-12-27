/**
 * CONTRAT DE MODULE « communications » — responsable : chantier COM-1a (UC-23 à UC-25, UC-32).
 * Les méthodes de ce module sont préfixées par `communications.`. Seul le responsable du module modifie ce fichier.
 *
 * Principes :
 * - une communication est un texte prêt à copier (titre, objet, corps à variables `{{…}}`) ; aucun envoi, aucune
 *   planification, aucune adresse, aucun annuaire ;
 * - les communications standard sont fournies en code (`src/core/communications/library.ts`) : « copier un standard »
 *   crée la communication propre du projet, ensuite modifiable librement ;
 * - `projectId` est nullable en base (communication commune à plusieurs projets, plus tard) ; COM-1a ne crée que des
 *   communications portées par un projet ;
 * - les valeurs (retards, décisions…) sont résolues et mises en forme par le noyau, à l'écran ; ce module ne stocke que
 *   les modèles ;
 * - les modèles de messages (D-624) appartiennent à l'espace : chaque projet en prend une copie, ensuite indépendante ;
 * - la copie dans le presse-papiers est faite par le processus principal (`communications.copy`) : le moteur de rendu
 *   n'a pas la permission du navigateur, et ne doit pas l'avoir.
 */
import { z } from 'zod';
import type { Timestamp } from '../entities';
import { idSchema, revSchema, type ModuleApi } from './common';

/** Bornes des textes : très au-delà de l'usage réel, seule une entrée anormale est refusée. */
export const COMMUNICATION_TITLE_MAX = 200;
export const COMMUNICATION_SUBJECT_MAX = 500;
export const COMMUNICATION_BODY_MAX = 50_000;
/** Taille maximale du texte ou du HTML transmis pour la copie (octets de caractères). */
export const COMMUNICATION_COPY_MAX = 500_000;

export interface CommunicationRecord {
  id: string;
  /** `null` : communication non rattachée à un projet (réservé, aucun écran en COM-1a). */
  projectId: string | null;
  title: string;
  subject: string;
  body: string;
  /** Clé du standard copié, `null` pour une communication créée à la main. */
  standardKey: string | null;
  archived: boolean;
  createdAt: Timestamp;
  createdBy: string;
  updatedAt: Timestamp;
  updatedBy: string;
  rev: number;
}

/** Modèle de message de l'espace, proposé dans tous les projets (D-624). */
export interface MessageTemplate {
  id: string;
  title: string;
  subject: string;
  body: string;
  archived: boolean;
  /** Proposé à toute l'équipe (D-660) ; sinon il reste sur l'ordinateur de son auteur. */
  shared: boolean;
  updatedAt: Timestamp;
  updatedBy: string;
  rev: number;
}

const title = z.string().trim().min(1, 'Le titre est obligatoire.').max(COMMUNICATION_TITLE_MAX);
const subject = z.string().max(COMMUNICATION_SUBJECT_MAX);
const body = z.string().max(COMMUNICATION_BODY_MAX);

export const communicationsParams = {
  /** Communications du projet (les archivées seulement sur demande), les plus récemment modifiées d'abord. */
  'communications.list': z.strictObject({ projectId: idSchema, includeArchived: z.boolean().optional() }),
  'communications.create': z.strictObject({ projectId: idSchema, title, subject, body }),
  /** Copie un standard de la bibliothèque dans le projet. */
  'communications.copyStandard': z.strictObject({ projectId: idSchema, standardKey: z.string().min(1).max(64) }),
  /** Modifie une communication ; `rev` (révision lue) évite d'écraser une modification plus récente. */
  'communications.update': z.strictObject({ projectId: idSchema, id: idSchema, title, subject, body, rev: revSchema.optional() }),
  'communications.archive': z.strictObject({ projectId: idSchema, id: idSchema, archived: z.boolean() }),
  /** Modèles de messages de l'espace, par nom (les archivés seulement sur demande). */
  'communications.listTemplates': z.strictObject({ includeArchived: z.boolean().optional() }),
  'communications.createTemplate': z.strictObject({ title, subject, body }),
  'communications.updateTemplate': z.strictObject({ id: idSchema, title, subject, body, rev: revSchema }),
  'communications.archiveTemplate': z.strictObject({ id: idSchema, archived: z.boolean() }),
  /** Propose à toute l'équipe un modèle resté sur cet ordinateur (D-660). */
  'communications.shareTemplate': z.strictObject({ id: idSchema }),
  /** Copie un modèle de l'espace dans un projet. */
  'communications.copyTemplate': z.strictObject({ projectId: idSchema, templateId: idSchema }),
  /**
   * Place le texte (et, pour le format riche, le HTML) dans le presse-papiers du poste. Réalisée par le processus
   * principal ; indisponible hors de l'application de bureau (`UNSUPPORTED`). Le projet désigne la portée du droit.
   */
  'communications.copy': z.strictObject({
    projectId: idSchema,
    text: z.string().min(1).max(COMMUNICATION_COPY_MAX),
    html: z.string().min(1).max(COMMUNICATION_COPY_MAX).nullable().optional(),
  }),
} as const;

export interface CommunicationsResults {
  'communications.list': CommunicationRecord[];
  'communications.create': CommunicationRecord;
  'communications.copyStandard': CommunicationRecord;
  'communications.update': CommunicationRecord;
  'communications.archive': CommunicationRecord;
  'communications.listTemplates': MessageTemplate[];
  'communications.createTemplate': MessageTemplate;
  'communications.updateTemplate': MessageTemplate;
  'communications.archiveTemplate': MessageTemplate;
  'communications.shareTemplate': MessageTemplate;
  'communications.copyTemplate': CommunicationRecord;
  'communications.copy': { copied: true; withHtml: boolean };
}

export type CommunicationsApi = ModuleApi<typeof communicationsParams, CommunicationsResults>;
