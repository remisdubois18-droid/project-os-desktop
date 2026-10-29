/**
 * CONTRAT DE MODULE « projectfile » — responsable : chantier F1A (fichier du projet ; UC-42 partiel, UC-03 partiel, UC-37).
 * Les méthodes de ce module sont préfixées par `projectfile.`. Seul le responsable du module modifie ce fichier ; le format
 * du fichier est dans `../project-file.ts` et `docs/formats/POSPROJET.md`.
 *
 * - `projectfile.build` : fabrique le fichier d'un projet (en clair, jamais d'écrasement) ; ne modifie rien dans l'espace ;
 * - ni les documents, ni les pièces, ni les enregistrements ne voyagent : ils sont inventoriés et signalés ;
 * - un espace d'équipe ne fabrique ni n'applique : il partage ses projets par les droits et le point de synchronisation.
 */
import { z } from 'zod';
import type { FileLocation, FilePresence, HistoryRelation, ProjectFileReason } from '../project-file';
import { idSchema, type ModuleApi } from './common';

const filePath = z.string().min(1).max(4096);

export interface ProjectFileBuilt {
  /** Chemin absolu du fichier écrit. */
  path: string;
  /** Taille du fichier entier, en octets. */
  size: number;
  /** Code de contrôle (SHA-256) du corps ; celui que `projectfile.apply` exigera. */
  bodySha256: string;
  /** Nombre de lignes reprises, par table. */
  counts: Record<string, number>;
  /** Tête d'historique du projet (dernier événement repris), `null` si le projet n'a aucun événement. */
  head: { eventId: string; at: string } | null;
  events: number;
  /** Avertissements en français (fichiers qui ne sont que sur ce poste…). Jamais un refus. */
  warnings: string[];
  /** Ce qui n'est pas repris, en nombres : liens vers d'autres projets, messagerie, brouillons à texte parlé… */
  notCarried: Record<string, number>;
  /** Nom de fichier proposé (`AAAAMMJJ-<nom>-<8 signes>.posprojet`). */
  suggestedName: string;
}

/** État d'un fichier désigné par le projet, chez le receveur : relevé par existence et taille, jamais par le contenu. */
export type ProjectFileState = 'found' | 'size-differs' | 'missing' | 'unreachable';

export interface ProjectFileInspectedFile {
  table: string;
  name: string;
  itemRef: string | null;
  /** Où le fichier était à l'origine : dans l'espace de l'auteur, ou dans le Dossier des documents partagé. */
  location: FileLocation;
  presentAtOrigin: FilePresence;
  /** État chez le receveur. */
  state: ProjectFileState;
}

export interface ProjectFileAuthor {
  id: string;
  name: string;
  events: number;
}

/** Obstacle : le fichier est valide, mais ne peut pas s'appliquer ici tel quel. */
export interface ProjectFileBlocker {
  reason: ProjectFileReason;
  message: string;
}

export interface ProjectFileInspection {
  path: string;
  size: number;
  /** Code de contrôle du corps : à redonner tel quel à `projectfile.apply` (`expected.bodySha256`). */
  bodySha256: string;
  createdAt: string;
  createdBy: { id: string; name: string };
  origin: { workspaceId: string; workspaceName: string };
  appVersion: string;
  project: { id: string; name: string; code: string; status: string; methodKey: string; methodVersion: string };
  counts: Record<string, number>;
  events: number;
  head: { eventId: string; at: string } | null;
  notCarried: Record<string, number>;
  authors: ProjectFileAuthor[];
  /** Phrases neutres sur des auteurs de même nom ou de même identifiant que le receveur. */
  homonyms: string[];
  method: { key: string; version: string; status: 'present' | 'to-add' };
  files: ProjectFileInspectedFile[];
  documentsFolderSet: boolean;
  deletedItems: number;
  /** Relation entre l'historique du projet ici et celui du fichier ; `absent` : le projet n'existe pas ici. */
  relation: 'absent' | HistoryRelation;
  warnings: string[];
  blockers: ProjectFileBlocker[];
  /** Vrai si aucun obstacle : `projectfile.apply` peut être appelée. */
  canApply: boolean;
}

/** Résultat de l'application : ce qui a été repris, d'où, par qui ; base de la suite (relais, synthèse « pendant votre absence »). */
export interface ProjectFileApplied {
  projectId: string;
  name: string;
  bodySha256: string;
  counts: Record<string, number>;
  events: number;
  /** Tête d'historique reçue (dernier événement du projet dans le fichier). */
  head: { eventId: string; at: string } | null;
  origin: { workspaceId: string; workspaceName: string };
  createdBy: { id: string; name: string };
  /** Auteurs des actions du fichier : leur nom d'origine est conservé. */
  authors: ProjectFileAuthor[];
  /** Vrai si la version de méthode du projet a été ajoutée à cet espace (version publiée d'origine « importée »). */
  methodAdded: boolean;
  /** Liens vers un modèle de document absent ici, vidés. */
  clearedTemplateLinks: number;
  /** Fichiers désignés par le projet, par état chez le receveur. */
  files: Record<ProjectFileState, number>;
  notCarried: Record<string, number>;
  warnings: string[];
}

export const projectfileParams = {
  /**
   * Fabrique le fichier du projet à `filePath` (hors du dossier de l'espace, extension `.posprojet`, jamais d'écrasement).
   * `plain: true` est obligatoire : le fichier est en clair, toute personne qui peut le lire lit tout le projet.
   */
  'projectfile.build': z.strictObject({ projectId: idSchema, filePath, plain: z.boolean().optional() }),
  /**
   * Examine un fichier du projet sans rien écrire : validité (structure, intégrité, sécurité : erreurs), puis ce qui
   * s'appliquerait ici (aperçu et obstacles). Le fichier est une entrée hostile.
   */
  'projectfile.inspect': z.strictObject({ filePath }),
  /**
   * Applique un fichier du projet dans cet espace : le projet est reconstitué avec ses identifiants, ses lignes, son
   * historique et les auteurs d'origine, en une seule transaction ; rien n'est jamais écrasé (un projet déjà présent est
   * refusé). `expected.bodySha256` est celui d'`inspect` : il n'empêche que la substitution du fichier entre l'aperçu et
   * l'application, pas l'application d'un faux fichier jamais inspecté.
   */
  'projectfile.apply': z.strictObject({ filePath, expected: z.strictObject({ bodySha256: z.string().regex(/^[0-9a-f]{64}$/) }) }),
};

export interface ProjectFileResults {
  'projectfile.build': ProjectFileBuilt;
  'projectfile.inspect': ProjectFileInspection;
  'projectfile.apply': ProjectFileApplied;
}

export type ProjectFileApi = ModuleApi<typeof projectfileParams, ProjectFileResults>;
