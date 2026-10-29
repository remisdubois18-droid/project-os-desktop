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

export const projectfileParams = {
  /**
   * Fabrique le fichier du projet à `filePath` (hors du dossier de l'espace, extension `.posprojet`, jamais d'écrasement).
   * `plain: true` est obligatoire : le fichier est en clair, toute personne qui peut le lire lit tout le projet.
   */
  'projectfile.build': z.strictObject({ projectId: idSchema, filePath, plain: z.boolean().optional() }),
};

export interface ProjectFileResults {
  'projectfile.build': ProjectFileBuilt;
}

export type ProjectFileApi = ModuleApi<typeof projectfileParams, ProjectFileResults>;
