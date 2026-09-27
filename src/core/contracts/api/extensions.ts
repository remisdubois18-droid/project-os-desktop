/**
 * CONTRAT DE MODULE « extensions » — responsable : Chantier I — Extensions déclaratives (UC-38).
 * Les méthodes de ce module sont préfixées par `extensions.`. Seul le responsable du module modifie ce fichier.
 *
 * Une extension (format « project-os/extension » v1) est une archive ZIP qui apporte du CONTENU, jamais du code :
 * des méthodes (packs « project-os/method-pack » v1, importés uniquement par `studio.readPack` / `studio.importPack`)
 * et des modèles documentaires génériques (versés dans la bibliothèque de l'espace par `documents.importTemplate`,
 * métadonnées identifiantes retirées). Deux temps : inspection sans écriture, puis installation confirmée par l'utilisateur. Rien n'est
 * jamais retiré automatiquement : désactiver = déprécier les versions de méthode apportées et archiver les modèles
 * (réversible) ; désinstaller = marquer l'extension désinstallée, ses contributions restent avec leur origine.
 */
import { z } from 'zod';
import type { Timestamp } from '../entities';
import type { MethodStatus } from '../method';
import { type ModuleApi } from './common';

const pathSchema = z.string().min(1).max(4096);
const extensionIdSchema = z.string().min(1).max(120);
const reasonSchema = z.string().trim().min(1, 'Indiquez un motif.').max(1000);

/** Nature d'une contribution de contenu (v1). Toute autre nature est refusée à l'inspection. */
export const EXTENSION_CONTRIBUTION_KINDS = ['method', 'template'] as const;
export type ExtensionContributionKind = (typeof EXTENSION_CONTRIBUTION_KINDS)[number];

/** Gravité d'un constat d'inspection : `blocking` empêche l'installation. */
export type ExtensionFindingSeverity = 'blocking' | 'warning' | 'info';

export interface ExtensionFinding {
  severity: ExtensionFindingSeverity;
  /** Code stable (ex. `executable`, `checksum`, `compatibility`), pour les tests et l'aide. */
  code: string;
  message: string;
  /** Contribution concernée, le cas échéant. */
  contributionId?: string;
}

/** Contribution déclarée dans le manifeste (après validation). */
export interface ExtensionContributionDecl {
  id: string;
  kind: ExtensionContributionKind;
  /** Chemin du fichier dans l'archive (`methods/…json`, `templates/…docx`). */
  file: string;
  sha256: string;
  /** Nom affiché (modèle : nom du modèle dans la bibliothèque). */
  name: string;
  description: string;
}

/** Manifeste « project-os/extension » v1, lisible par un humain (`extension.json` à la racine de l'archive). */
export interface ExtensionManifest {
  format: 'project-os/extension';
  formatVersion: 1;
  /** Identifiant stable (minuscules, chiffres, « _ » et « . »). */
  id: string;
  name: string;
  /** Version MAJEUR.MINEUR.CORRECTIF. */
  version: string;
  description: string;
  /** Éditeur : texte libre facultatif (aucune identité imposée). */
  publisher: string | null;
  /** Licence : identifiant SPDX facultatif. */
  license: string | null;
  compatibility: {
    /** Version minimale de l'application. */
    minAppVersion: string;
    /** Versions des formats utilisés (ex. `project-os/method-pack` → 1). */
    formats: Record<string, number>;
  };
  /** Permissions demandées : aucune n'existe en v1 ; le champ est affiché. */
  permissions: string[];
  contributions: ExtensionContributionDecl[];
  createdAt: string | null;
}

/** Action prévue pour une contribution à l'installation. */
export type ContributionAction =
  /** Nouvelle contribution ajoutée à l'espace. */
  | 'add'
  /** Déjà présente à l'identique : rien ne change. */
  | 'unchanged'
  /** Refusée (voir les constats bloquants). */
  | 'refused';

export interface InspectedContribution extends ExtensionContributionDecl {
  action: ContributionAction;
  /** Explication en français de `action`. */
  message: string;
  /** Méthode : clé, version, nom et contenu résumé (issus de `studio.readPack`). */
  method: {
    key: string;
    version: string;
    name: string;
    summary: { objectTypes: string[]; workflows: string[]; views: string[]; phases: string[] };
  } | null;
  /** Modèle : emplacements détectés et métadonnées identifiantes qui seront retirées. */
  template: { slots: number; identifying: string[] } | null;
}

/** Situation de l'extension inspectée par rapport à l'espace. */
export type ExtensionInstallMode =
  /** Jamais installée dans cet espace. */
  | 'new'
  /** Version plus récente que la version installée : ses contributions s'ajoutent, rien n'est remplacé. */
  | 'upgrade'
  /** Même version déjà installée : réinstallation sans doublon. */
  | 'reinstall'
  /** Version plus ancienne que la version installée : refusée. */
  | 'downgrade';

export interface ExtensionInspection {
  path: string;
  /** Empreinte SHA-256 du fichier inspecté : l'installation est refusée si le fichier a changé depuis. */
  checksum: string;
  bytes: number;
  /** Manifeste lu ; `null` si l'archive n'en contient pas de lisible. */
  manifest: ExtensionManifest | null;
  mode: ExtensionInstallMode | null;
  /** Version installée dans l'espace, le cas échéant, et état de l'extension. */
  installed: { version: string; state: ExtensionState } | null;
  contributions: InspectedContribution[];
  findings: ExtensionFinding[];
  /** Vrai si aucun constat bloquant : l'installation peut être confirmée. */
  installable: boolean;
}

/** État d'une extension dans l'espace. */
export type ExtensionState = 'active' | 'disabled' | 'uninstalled';

/** État actuel d'une contribution installée, lu dans l'espace (rien n'est déduit ni corrigé). */
export interface InstalledContribution {
  version: string;
  contributionId: string;
  kind: ExtensionContributionKind;
  name: string;
  sha256: string;
  /** `added` : apportée par l'extension ; `identical` : déjà présente à l'identique avant l'installation. */
  outcome: 'added' | 'identical';
  method: { key: string; version: string; status: MethodStatus | 'missing'; projectCount: number } | null;
  template: { templateId: string; name: string; archived: boolean; exists: boolean } | null;
  /** Mise hors service par la désactivation de l'extension (sera remise en service à la réactivation). */
  disabledByExtension: boolean;
}

export interface ExtensionSummary {
  id: string;
  name: string;
  description: string;
  publisher: string | null;
  license: string | null;
  /** Dernière version installée. */
  version: string;
  state: ExtensionState;
  permissions: string[];
  compatibility: ExtensionManifest['compatibility'];
  /** Capacités apportées : nombre de contributions par nature (toutes versions installées). */
  capabilities: Record<ExtensionContributionKind, number>;
  /** Vrai si l'installation de la dernière version a été interrompue (réinstaller pour la compléter). */
  incomplete: boolean;
  installedAt: Timestamp;
  installedBy: string;
  updatedAt: Timestamp;
  stateReason: string | null;
}

export interface ExtensionDetail extends ExtensionSummary {
  versions: { version: string; sha256: string; installedAt: Timestamp; installedBy: string; complete: boolean; manifest: ExtensionManifest }[];
  contributions: InstalledContribution[];
}

/** Origine « extension » d'une contribution, pour l'afficher partout où elle apparaît. */
export interface ContributionOrigin {
  extensionId: string;
  extensionName: string;
  extensionVersion: string;
  state: ExtensionState;
}

export const extensionsParams = {
  /** Lit et vérifie un fichier d'extension sans rien écrire : manifeste, compatibilité, empreintes, contributions. */
  'extensions.inspect': z.strictObject({ path: pathSchema }),
  /** Installe l'extension inspectée (confirmation humaine) ; `checksum` = empreinte vue à l'inspection. */
  'extensions.install': z.strictObject({ path: pathSchema, checksum: z.string().regex(/^[0-9a-f]{64}$/) }),
  'extensions.list': z.strictObject({ includeUninstalled: z.boolean().optional() }).optional(),
  'extensions.get': z.strictObject({ id: extensionIdSchema }),
  /** Met hors service les contributions apportées (dépréciation des méthodes, archivage des modèles), motivé. */
  'extensions.disable': z.strictObject({ id: extensionIdSchema, reason: reasonSchema }),
  /** Remet en service ce que la désactivation avait mis hors service, et seulement cela. */
  'extensions.enable': z.strictObject({ id: extensionIdSchema }),
  /** Marque l'extension désinstallée ; aucune contribution n'est retirée. */
  'extensions.uninstall': z.strictObject({ id: extensionIdSchema, reason: z.string().trim().max(1000).optional() }),
  /** Origine « extension » des méthodes (`clé@version`) et des modèles (identifiant) de l'espace. */
  'extensions.origins': z.strictObject({}).optional(),
  /** Crée un fichier d'extension à partir de méthodes publiées et de modèles de l'espace (partage). */
  'extensions.create': z.strictObject({
    targetPath: pathSchema,
    id: z.string().min(1).max(120),
    name: z.string().trim().min(1, 'Le nom est obligatoire.').max(200),
    version: z.string().min(1).max(32),
    description: z.string().trim().max(2000).optional(),
    publisher: z.string().trim().max(200).optional(),
    license: z.string().trim().max(100).optional(),
    methods: z.array(z.strictObject({ key: z.string().min(1).max(120), version: z.string().min(1).max(32) })).max(50),
    templates: z
      .array(
        z.strictObject({
          templateId: z.string().min(1).max(64),
          /** Retrait des métadonnées identifiantes du fichier (proposé par défaut, R-16 ; ne rend pas le contenu anonyme, EC-33). */
          anonymize: z.boolean(),
        }),
      )
      .max(50),
  }),
} as const;

export interface ExtensionsResults {
  'extensions.inspect': ExtensionInspection;
  'extensions.install': { extension: ExtensionDetail; added: number; unchanged: number };
  'extensions.list': ExtensionSummary[];
  'extensions.get': ExtensionDetail;
  'extensions.disable': ExtensionDetail;
  'extensions.enable': ExtensionDetail;
  'extensions.uninstall': ExtensionDetail;
  'extensions.origins': { methods: Record<string, ContributionOrigin>; templates: Record<string, ContributionOrigin> };
  'extensions.create': { path: string; sha256: string; bytes: number; manifest: ExtensionManifest; removed: string[] };
}

export type ExtensionsApi = ModuleApi<typeof extensionsParams, ExtensionsResults>;
