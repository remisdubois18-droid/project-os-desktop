/**
 * Contrat « Google et documents hors du poste » (D-587, UC-39), réuni dans `connectors.ts`.
 *
 * - `connectors.google*` : compte Google de ce poste (Agenda, Drive). Identifiant d'application et code secret saisis par
 *   l'organisation ; jetons et code secret au coffre du poste, jamais rendus.
 * - `connectors.storage*` : dossiers Nextcloud ou WebDAV de ce poste, et gestes communs à eux et à Google Drive
 *   (parcourir, déposer après aperçu et accord sans jamais remplacer, reprendre un fichier sur ce poste).
 */
import { z } from 'zod';
import type { GoogleUses } from '../../connectors/google/config';
import { STORAGE_EXPORT_FORMATS, type StorageEntry } from '../../connectors/storage/files';
import { idSchema, revSchema } from './common';
import type { AccountUse, ConnectorRemoteTest, M365AgendaReading, M365State } from './connectors';

const labelParam = z.string().trim().min(1).max(200);
const dayParam = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const pathParam = z.string().min(1).max(4096);
/** Au moins 4 caractères : un secret plus court ne peut pas être masqué dans un message (`scrubSecrets`). */
const secretParam = z.string().trim().min(4, 'Le mot de passe fait moins de 4 caractères : il ne pourrait pas être masqué dans les messages.').max(4000);
/** Identifiant rendu par le service (Drive partagé, fichier) ou chemin relatif d'un dossier WebDAV. */
const remoteId = z.string().min(1).max(2000).regex(/^[^\u0000-\u001F\u007F]+$/);

/** Emplacement : `google` (Drive d'un compte Google) ou `webdav` (dossier Nextcloud ou WebDAV). */
export const STORAGE_KINDS = ['google', 'webdav'] as const;
export type StorageKind = (typeof STORAGE_KINDS)[number];
const storageRef = { kind: z.enum(STORAGE_KINDS), id: idSchema };
const depositInput = {
  ...storageRef,
  placeId: remoteId,
  folderId: remoteId,
  projectId: idSchema,
  documentId: idSchema,
  /** Version déposée ; par défaut la dernière. */
  versionId: idSchema.optional(),
  /** Nom donné au fichier ; par défaut le titre du document et l'extension de la version. */
  remoteName: z.string().min(1).max(255).optional(),
};

export const connectorsGoogleParams = {
  'connectors.googleAccounts': z.strictObject({ includeArchived: z.boolean().optional() }).optional(),
  'connectors.googleCreate': z.strictObject({
    label: labelParam,
    clientId: z.string().trim().min(1).max(200),
    /** Code secret remis par Google avec un client « application de bureau » ; facultatif. */
    clientSecret: secretParam.optional(),
    uses: z.strictObject({ agenda: z.enum(['none', 'read', 'write']), drive: z.enum(['none', 'own', 'all']) }),
  }),
  /** Remplace le code secret de l'application, gardé au coffre du poste. */
  'connectors.googleSetSecret': z.strictObject({ id: idSchema, clientSecret: secretParam }),
  'connectors.googleArchive': z.strictObject({ id: idSchema, rev: revSchema }),
  /** Ouvre une connexion : rend l'adresse d'autorisation, puis attend le retour sur la boucle locale (5 minutes). */
  'connectors.googleConnect': z.strictObject({ id: idSchema }),
  /** Efface les jetons du poste et demande à Google d'annuler l'accès (`revoked` dit s'il l'a confirmé). */
  'connectors.googleDisconnect': z.strictObject({ id: idSchema }),
  'connectors.googleTest': z.strictObject({ id: idSchema }),
  /** Agendas ouverts à la personne. */
  'connectors.googleCalendars': z.strictObject({ id: idSchema }),
  /** Relevé d'un agenda, écrit dans un fichier `.ics` et proposé par l'agenda entrant (mêmes règles que `connectors.m365Agenda`). */
  'connectors.googleAgenda': z.strictObject({
    id: idSchema,
    calendarId: remoteId,
    projectId: idSchema,
    from: dayParam,
    to: dayParam,
    filePath: pathParam,
    typeKey: z.string().min(1).max(80).optional(),
    includeSensitive: z.boolean().optional(),
  }),

  /** Dossiers Nextcloud ou WebDAV de ce poste. */
  'connectors.storageAccounts': z.strictObject({ includeArchived: z.boolean().optional() }).optional(),
  'connectors.storageCreate': z.strictObject({ label: labelParam, url: z.string().trim().min(1).max(2000), username: z.string().trim().min(1).max(320), appPassword: secretParam }),
  'connectors.storageSetSecret': z.strictObject({ id: idSchema, appPassword: secretParam }),
  'connectors.storageArchive': z.strictObject({ id: idSchema, rev: revSchema }),
  'connectors.storageTest': z.strictObject({ id: idSchema }),
  /** Emplacements où commencer : « Mon Drive », Drive partagés, ou le dossier déclaré. */
  'connectors.storagePlaces': z.strictObject(storageRef),
  'connectors.storageBrowse': z.strictObject({ ...storageRef, placeId: remoteId, folderId: remoteId.optional() }),
  /** Aperçu exact d'un dépôt (rien n'est envoyé) ; l'empreinte est à rendre à `connectors.storageDepositSend`. */
  'connectors.storageDepositPreview': z.strictObject(depositInput),
  'connectors.storageDepositSend': z.strictObject({ ...depositInput, fingerprint: z.string().min(1).max(128), consent: z.literal(true) }),
  /** Reprise d'un fichier, écrit à `targetPath` hors de l'espace ; `format` : export d'un document Google. */
  'connectors.storageFetch': z.strictObject({ ...storageRef, placeId: remoteId, itemId: remoteId, format: z.enum(STORAGE_EXPORT_FORMATS).optional(), targetPath: pathParam, overwrite: z.boolean().optional() }),
} as const;

export interface GoogleAccount {
  id: string;
  label: string;
  clientId: string;
  /** Un code secret d'application est au coffre du poste, pour cet identifiant. */
  hasClientSecret: boolean;
  uses: GoogleUses;
  scopes: string[];
  state: M365State;
  /** Relié sous le profil de ce poste ; sinon il peut seulement être déconnecté ou retiré. */
  mine: boolean;
  username: string | null;
  /** Usages non accordés sur la page de Google (cases décochées), en clair ; vide si tout l'est. */
  missing: string[];
  /** Liaisons qui se servent de ce compte, ou du même accès chez Google. */
  usedBy: AccountUse[];
  pending: { authorizationUrl: string; redirectUri: string; expiresAt: string; opened: boolean } | null;
  lastError: string | null;
  /** Fin annoncée de la connexion ; `null` : inconnue. */
  endsAt: string | null;
  rev: number;
  createdAt: string;
  createdBy: string;
  archivedAt: string | null;
}

export interface GoogleDisconnected extends GoogleAccount {
  /** `true` : Google a confirmé l'annulation ; `false` : seulement effacé de ce poste ; `null` : rien à annuler. */
  revoked: boolean | null;
}

export interface GoogleCalendar {
  id: string;
  label: string;
  writable: boolean;
}

export interface StorageAccount {
  id: string;
  label: string;
  url: string;
  username: string;
  /** `ok` : mot de passe au coffre ; `absent` ; `reenter` : saisi pour une autre adresse ; `locked` : coffre verrouillé. */
  secret: 'ok' | 'absent' | 'reenter' | 'locked';
  mine: boolean;
  rev: number;
  createdAt: string;
  createdBy: string;
  archivedAt: string | null;
}

export interface StoragePlace {
  id: string;
  label: string;
}

export interface StoragePlaces {
  places: StoragePlace[];
  problems: string[];
}

export interface StorageFolder {
  placeId: string;
  folderId: string;
  name: string;
  /** Dossier parent, `null` au départ de l'emplacement. */
  parentId: string | null;
  entries: StorageEntry[];
  /** Un document peut y être déposé. */
  depositable: boolean;
  problems: string[];
}

export interface StorageDepositPreview {
  destination: string;
  from: string;
  folderName: string;
  documentId: string;
  versionId: string;
  version: number;
  latestVersion: number;
  fileName: string;
  size: number;
  sha256: string;
  /** Nom déjà pris dans le dossier : le dépôt sera refusé. */
  nameTaken: boolean;
  fingerprint: string;
}

export interface StorageDeposit {
  fileName: string;
  size: number;
  sha256: string;
  itemId: string | null;
  webUrl: string | null;
  at: string;
  /** Résumé écrit dans l'historique du projet. */
  traced: boolean;
  /** Ce qu'il faut vérifier (serveur qui dit avoir remplacé un fichier), `null` sinon. */
  warning: string | null;
}

export interface StorageFetched {
  filePath: string;
  fileName: string;
  size: number;
  sha256: string;
  replaced: boolean;
}

export interface ConnectorsGoogleResults {
  'connectors.googleAccounts': GoogleAccount[];
  'connectors.googleCreate': GoogleAccount;
  'connectors.googleSetSecret': GoogleAccount;
  'connectors.googleArchive': GoogleAccount;
  'connectors.googleConnect': GoogleAccount;
  'connectors.googleDisconnect': GoogleDisconnected;
  'connectors.googleTest': ConnectorRemoteTest;
  'connectors.googleCalendars': GoogleCalendar[];
  'connectors.googleAgenda': M365AgendaReading;
  'connectors.storageAccounts': StorageAccount[];
  'connectors.storageCreate': StorageAccount;
  'connectors.storageSetSecret': StorageAccount;
  'connectors.storageArchive': StorageAccount;
  'connectors.storageTest': ConnectorRemoteTest;
  'connectors.storagePlaces': StoragePlaces;
  'connectors.storageBrowse': StorageFolder;
  'connectors.storageDepositPreview': StorageDepositPreview;
  'connectors.storageDepositSend': StorageDeposit;
  'connectors.storageFetch': StorageFetched;
}
