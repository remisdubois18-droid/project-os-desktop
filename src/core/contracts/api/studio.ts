/**
 * CONTRAT DE MODULE « studio » — responsable : Chantier B — Studio de méthodes (UC-07, UC-08, UC-09, UC-10, UC-12, UC-13).
 * Les méthodes de ce module sont préfixées par `studio.`. Seul le responsable du module modifie ce fichier.
 *
 * L'édition des brouillons et la publication passent par l'API du noyau (`methods.*`). Ce module
 * ajoute l'échange de méthodes par fichier (packs « project-os/method-pack » v1, UC-13) :
 * export d'une version publiée vers un fichier choisi, aperçu d'un pack, import sans remplacement
 * silencieux (via `methods.importDefinition`).
 */
import { z } from 'zod';
import type { MethodVersionRecord } from '../entities';
import type { Issue } from '../errors';
import type { MethodDefinition, MethodStatus, MethodOrigin } from '../method';
import type { SimulationFinding } from '../../studio/simulation';
import { type ModuleApi } from './common';

const pathSchema = z.string().min(1).max(1024);

export const studioParams = {
  /** Écrit une version publiée dans un fichier de pack choisi par l'utilisateur. */
  'studio.exportPack': z.strictObject({
    key: z.string().min(1).max(120),
    version: z.string().min(1).max(32),
    path: pathSchema,
    /** Autorise le remplacement d'un fichier existant (confirmé par l'utilisateur). */
    overwrite: z.boolean().optional(),
    /** N'inscrit pas le nom du profil comme auteur de l'export (partage anonyme ; revue C-I-7). */
    anonymous: z.boolean().optional(),
    /**
     * Archive à laquelle ce pack est destiné quand `path` n'est qu'un fichier intermédiaire (création d'une extension) :
     * l'historique de la méthode la cite, avec un résumé lisible, au lieu du seul fichier intermédiaire (revue de la
     * relance 1 de I, NOUVEAU-R-10). L'appelant trace lui-même la réussite ou l'échec de l'archive.
     */
    forArchive: pathSchema.optional(),
  }),
  /** Lit et vérifie un pack, sans rien modifier : aperçu, validation, simulation, conflits. */
  'studio.readPack': z.strictObject({ path: pathSchema }),
  /**
   * Importe le pack lu au préalable. `checksum` est l'empreinte vue dans l'aperçu : si le fichier
   * a changé depuis, l'import est refusé. `targetKey` importe la méthode sous une autre clé.
   */
  'studio.importPack': z.strictObject({
    path: pathSchema,
    checksum: z.string().regex(/^[0-9a-f]{64}$/),
    targetKey: z.string().min(1).max(120).optional(),
  }),
} as const;

/** Situation de la version contenue dans un pack par rapport à l'espace ouvert. */
export type PackInstallState =
  /** Clé et version absentes : l'import ajoute la version. */
  | 'absent'
  /** Même clé, même version, même contenu : l'import ne change rien. */
  | 'identical'
  /** Même clé et même version avec un contenu différent (ou un brouillon) : import refusé sous cette clé. */
  | 'conflict'
  /** Clé réservée aux méthodes fournies : import refusé sous cette clé. */
  | 'reserved';

export interface PackPreview {
  path: string;
  exportedAt: string;
  author: string;
  software: { name: string; version: string };
  checksum: string;
  key: string;
  version: string;
  name: string;
  description: string;
  summary: { objectTypes: string[]; workflows: string[]; views: string[]; phases: string[] };
  /** Erreurs de validation : si non vide, l'import est impossible. */
  issues: Issue[];
  /** Alertes de simulation (informatives). */
  findings: SimulationFinding[];
  install: PackInstallState;
  /** Explication en français de `install`. */
  installMessage: string;
  /** Versions déjà présentes pour la même clé. */
  installedVersions: { version: string; status: MethodStatus; origin: MethodOrigin; checksum: string }[];
  /** Clé proposée pour importer sans conflit (si `install` vaut `conflict` ou `reserved`). */
  suggestedKey: string | null;
  /**
   * Définition contenue dans le pack, seulement s'il est sans erreur (ajout additif, stu-T6, REV-ST-3 d) : l'écran l'importe par
   * `methods.importDefinition` au premier niveau, opération captée et répliquée en équipe (`studio.importPack`, chemin local,
   * reste sur le poste). Facultative par précaution : l'écran sait s'en passer.
   */
  definition?: MethodDefinition;
}

export interface StudioResults {
  'studio.exportPack': { path: string; checksum: string; bytes: number };
  'studio.readPack': PackPreview;
  'studio.importPack': { record: MethodVersionRecord; created: boolean };
}

export type StudioApi = ModuleApi<typeof studioParams, StudioResults>;
