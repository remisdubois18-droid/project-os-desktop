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
import type { MethodChanges } from '../../domain/method-diff';
import type { SignerState } from '../project-signature';
import type { PackCollision } from '../../studio/pack-import';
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
    /**
     * SM-35 : signe le fichier avec la clé de ce poste (la même que celle des fichiers de projet). Facultatif ; refusé pour une
     * méthode au format 1 (enveloppe 1 inchangée). Un logiciel plus ancien refuse ce paramètre (schéma strict).
     */
    sign: z.boolean().optional(),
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

/** SM-35 : ce que l'aperçu montre de la signature d'un fichier de méthode (états de F1B : `mine`, `recognized`, `unknown`, `unsigned`). */
export interface PackSignatureView {
  state: SignerState;
  /** Identifiant court de l'ordinateur signataire ; `null` si le fichier n'est pas signé. */
  short: string | null;
  fingerprint: string | null;
  /** Nom confirmé sur ce poste (`nameConfirmed`) ou nom écrit dans le fichier, non vérifié. */
  name: string;
  nameConfirmed: boolean;
  /** Phrase prête à afficher. */
  sentence: string;
}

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
  /**
   * Fichier de méthode v2 (SM-18, additif, tous facultatifs : un poste ou une extension d'avant ne les lit pas) : version de
   * l'enveloppe, note de version et « À quels projets » du fichier, relation avec une méthode déjà dans l'espace, ce qui change
   * par rapport à la version précédente de la même méthode (`null` : rien à comparer), et mentions « à vérifier » (modèle absent,
   * module inconnu de ce poste). L'identité de la méthode ne sort jamais du serveur.
   */
  envelope?: 1 | 2;
  note?: string;
  appliesTo?: string;
  /** Le fichier porte une origine (identité, filiation, note, « À quels projets ») que la définition seule perdrait : import local. */
  carriesOrigin?: boolean;
  collision?: PackCollision;
  changes?: MethodChanges | null;
  previous?: string | null;
  warnings?: string[];
  /** SM-35 : signature du fichier (ajout). Toujours présent ; un fichier non signé est `unsigned`. */
  signature?: PackSignatureView;
}

export interface StudioResults {
  'studio.exportPack': { path: string; checksum: string; bytes: number; signed?: boolean };
  'studio.readPack': PackPreview;
  'studio.importPack': { record: MethodVersionRecord; created: boolean };
}

export type StudioApi = ModuleApi<typeof studioParams, StudioResults>;
