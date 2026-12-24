/**
 * CONTRAT DE MODULE « extensions » — responsable : chantier N — Extensions exécutables (UC-38 ; reprise du chantier I,
 * extensions déclaratives). Les méthodes de ce module sont préfixées par `extensions.`. Seul le responsable du module
 * modifie ce fichier.
 *
 * Une extension (format « project-os/extension » v1) est une archive ZIP qui apporte du CONTENU, jamais du code :
 * des méthodes (packs « project-os/method-pack » v1, importés uniquement par `studio.readPack` / `studio.importPack`)
 * et des modèles documentaires génériques (versés dans la bibliothèque de l'espace par `documents.importTemplate`,
 * métadonnées identifiantes retirées). Deux temps : inspection sans écriture, puis installation confirmée par l'utilisateur. Rien n'est
 * jamais retiré automatiquement : désactiver = déprécier les versions de méthode apportées et archiver les modèles
 * (réversible) ; désinstaller = marquer l'extension désinstallée, ses contributions restent avec leur origine.
 *
 * Extensions qui exécutent du code (R-17, R-29 ; lot X2, ADR-N1 à N4 de la fiche du chantier N), ajout additif : le
 * manifeste peut déclarer `execution` (un seul fichier `code/….js`, empreinte comprise) et des permissions du catalogue
 * (`src/core/extensions/permissions.ts`) ; l'archive peut porter une signature (`extension.sig`, Ed25519). Installation
 * sur accord explicite (permissions et portée ; consentement pour une extension non signée) ; exécution uniquement dans
 * un processus isolé par le système et vérifié, sinon échec explicite (`UNSUPPORTED`), jamais de repli ; lecture seule
 * par le courtier, qui passe par l'API ; chaque appel tracé ; retrait et arrêt immédiats.
 */
import { z } from 'zod';
import type { Timestamp } from '../entities';
import type { MethodStatus } from '../method';
import { idSchema, type ModuleApi } from './common';

/**
 * Portée d'un accord d'extension : tout l'espace, un projet, les objets d'un type (éventuellement d'un projet) ou un
 * objet.
 */
export type ExtensionScope =
  | { kind: 'workspace' }
  | { kind: 'project'; projectId: string }
  | { kind: 'type'; typeKey: string; projectId?: string | undefined }
  | { kind: 'object'; objectId: string; projectId?: string | undefined };

export const extensionScopeSchema: z.ZodType<ExtensionScope> = z.union([
  z.strictObject({ kind: z.literal('workspace') }),
  z.strictObject({ kind: z.literal('project'), projectId: idSchema }),
  z.strictObject({ kind: z.literal('type'), typeKey: z.string().trim().min(1).max(120), projectId: idSchema.optional() }),
  z.strictObject({ kind: z.literal('object'), objectId: idSchema }),
]);

const pathSchema = z.string().min(1).max(4096);
const extensionIdSchema = z.string().min(1).max(120);
const reasonSchema = z.string().trim().min(1, 'Indiquez un motif.').max(1000);
const entityIdSchema = z.string().min(1).max(64);
const fingerprintSchema = z.string().regex(/^[0-9a-f]{64}$/, 'Empreinte de clé attendue (64 caractères hexadécimaux).');
/**
 * Accord : permission et portée, dans le modèle de portée UNIQUE du produit (`ExtensionScope`, chantier K, CH-35) :
 * tout l'espace, un projet, un type d'objet (éventuellement d'un projet) ou un objet. Toujours choisie explicitement.
 */
const grantInputSchema = z.strictObject({
  permission: z.string().min(1).max(64),
  scope: extensionScopeSchema,
  /**
   * `network.hosts` : origines accordées, parmi celles que déclare le manifeste (au moins une). Une chaîne vaut
   * `{ origin, local: false }` ; `local: true` (accès au réseau local) seulement pour une origine déclarée « hôte local »
   * (M2-N-1).
   */
  hosts: z
    .array(z.union([z.string().min(1).max(300), z.strictObject({ origin: z.string().min(1).max(300), local: z.boolean().optional() })]))
    .min(1)
    .max(20)
    .optional(),
  /**
   * `schedule` (mission 3) : intervalle des exécutions planifiées, en minutes, borné (`SCHEDULE_MIN_MINUTES` à
   * `SCHEDULE_MAX_MINUTES`). Exécutions seulement pendant que l'application est ouverte.
   */
  schedule: z.strictObject({ everyMinutes: z.number().int().min(15).max(10_080) }).optional(),
});

/**
 * Nature d'une contribution de contenu. Toute autre nature est refusée à l'inspection. `pack` (mission 4, ajout) : pack
 * d'éléments (`project-os/element-pack`), importé par la fonction d'import des packs (G), jamais réécrite ici.
 */
export const EXTENSION_CONTRIBUTION_KINDS = ['method', 'template', 'pack'] as const;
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
  /**
   * Permissions demandées. Extension déclarative : toute permission est refusée. Extension à code : identifiants du
   * catalogue (`data.read` disponible en X2).
   */
  permissions: string[];
  contributions: ExtensionContributionDecl[];
  createdAt: string | null;
  /** Code à exécuter (champ additif, absent d'une extension déclarative) : un seul fichier, isolé à l'exécution. */
  execution?: ExtensionExecution;
  /** Hôtes réseau joints (permission `network.hosts`, mission 2) : origines HTTPS normalisées. */
  network?: ExtensionNetwork;
  /**
   * L'extension relaie la sortie d'un assistant (IA) : déclaré par l'éditeur (EC-53, choix réversible de la coordination
   * sous D-08 ; champ additif). Une telle extension n'obtient jamais « Appliquer sans confirmation » (`data.apply`).
   */
  relaysAiOutput?: true;
}

/** Origine accordée (`network.hosts`) : `local` = accès au réseau local accordé explicitement (M2-N-1). */
export interface ExtensionGrantHost {
  origin: string;
  local: boolean;
}

/** Hôtes déclarés : `local` = hôte du poste ou du réseau local, déclaré explicitement (adresses locales permises). */
export interface ExtensionNetwork {
  hosts: { origin: string; local: boolean }[];
}

/** Code d'une extension : fichier `code/<nom>.js` de l'archive, son empreinte et la version de l'interface utilisée. */
export interface ExtensionExecution {
  entry: string;
  sha256: string;
  api: 1;
}

/** Issue de la vérification de signature : `invalid` est bloquant ; `unsigned` exige un consentement explicite. */
export type ExtensionSignatureStatus = 'valid' | 'invalid' | 'unsigned';

export interface ExtensionSignatureInfo {
  status: ExtensionSignatureStatus;
  /** Nom déclaré par l'éditeur (non certifié) ; `null` sans signature valide. */
  publisher: string | null;
  /** Empreinte SHA-256 de la clé publique (64 hex) : seule identité vérifiée. */
  fingerprint: string | null;
  message: string;
  /**
   * Nom sous lequel cette clé est approuvée dans l'espace (politique de signature, ou clé de l'éditeur du produit), lu au
   * moment de la réponse ; absent si la clé n'y est pas approuvée : « éditeur non reconnu », même signature valide
   * (SEC-N16, D-378). Seule une clé approuvée vaut « éditeur vérifié ».
   */
  approvedName?: string;
}

/** Permission demandée par le manifeste, telle qu'affichée pour l'accord. */
export interface ExtensionPermissionRequest {
  permission: string;
  label: string;
  description: string;
  /** Faux : permission prévue, pas encore disponible (constat bloquant). */
  available: boolean;
  /**
   * Vrai si un accord en vigueur pour cette permission sera repris sans reconfirmation : paquet identique à la version
   * en service, ou signé par la même clé qu'elle. Faux s'il doit être reconduit (`grantsNeedReconfirmation`).
   */
  granted: boolean;
}

/** Poste d'un accord ou d'une exécution, vu du poste qui lit. */
export type ExtensionStation = 'here' | 'other' | 'unknown';

/** Accord d'une permission (explicite, révocable, tracé). */
export interface ExtensionGrant {
  id: string;
  permission: string;
  /** Portée, dans le modèle de K (`ExtensionScope`) ; `null` si l'accord enregistré est illisible (il n'ouvre alors rien). */
  scope: ExtensionScope | null;
  /** Libellé lisible de la portée. */
  scopeText: string;
  /** `network.hosts` : origines accordées, chacune avec l'accès local accordé ou non ; `null` pour les autres permissions. */
  hosts: ExtensionGrantHost[] | null;
  /** `schedule` : intervalle et prochaine échéance (heure du poste) ; `null` pour les autres permissions. */
  schedule: { everyMinutes: number; nextDueAt: Timestamp | null } | null;
  /** Version de l'extension au moment de l'accord. */
  version: string;
  grantedAt: Timestamp;
  grantedBy: string;
  revokedAt: Timestamp | null;
  revokedBy: string | null;
  revokeReason: string | null;
  /** Où l'accord a été donné, vu de ce poste ; `unknown` : enregistré avant que le poste ne soit noté. Un accord ne vaut que sur son poste. */
  station: ExtensionStation;
  /** Vrai s'il est en vigueur ici : non retiré, donné sur ce poste et, pour une planification, sous le profil ouvert. */
  activeHere: boolean;
  /** Vrai s'il est sans effet ici et peut être redonné tel quel (`extensions.grant`, mêmes portée, hôtes et intervalle). */
  toRenew: boolean;
}

/** Politique de signature de l'espace (R-29) : décidée par la personne du poste. */
export interface ExtensionPolicy {
  /**
   * Plafond des accords (R-29), fixé par la personne du poste :
   * `null` = aucun plafond ; sinon chaque accord doit être contenu dans une entrée de même permission (`scopeContains`). Une permission absente de la liste ne peut pas être accordée.
   */
  ceiling: { permission: string; scope: ExtensionScope }[] | null;
  /** Portée lisible de chaque entrée du plafond, dans le même ordre ; vide sans plafond. */
  ceilingTexts: string[];
  requireSignature: boolean;
  /**
   * Éditeurs approuvés (empreintes de clé). Une clé absente de cette liste (et des clés de l'éditeur du produit) n'est
   * jamais « éditeur vérifié » ; quand la signature est exigée ou la liste non vide, elle s'approuve à l'installation,
   * empreinte comparée (SEC-N16, D-378), faute de quoi l'extension ne s'installe ni ne s'exécute.
   */
  approvedPublishers: { fingerprint: string; name: string }[];
  updatedAt: Timestamp | null;
  updatedBy: string | null;
}

/** Contrôle fait sur le processus isolé avant l'envoi du code (ADR-N1). */
export interface IsolationCheck {
  name: string;
  ok: boolean;
  detail: string;
}

export interface IsolationReport {
  platform: string;
  mechanism: string;
  verified: boolean;
  checks: IsolationCheck[];
}

/** Disponibilité de l'environnement isolé sur ce poste, avant toute exécution. */
export interface IsolationStatus {
  available: boolean;
  platform: string;
  mechanism: string | null;
  /** Explication en français (pourquoi l'exécution est possible ou échouera). */
  reason: string;
}

/** Issue d'une exécution : seule `completed` produit un résultat. */
export type ExtensionRunOutcome = 'running' | 'completed' | 'failed' | 'stopped' | 'limit' | 'isolation_unavailable';

export interface ExtensionRunRecord {
  id: string;
  extensionId: string;
  version: string;
  startedAt: Timestamp;
  startedBy: string;
  /** Poste de l'exécution ; `unknown` : enregistrée avant que le poste ne soit noté. */
  station: ExtensionStation;
  /**
   * Lancement : par une personne (`manual`), par la planification accordée (`schedule`) ou depuis un panneau
   * (`panel` : « Afficher », « Actualiser » ou une action) (mission 3).
   */
  trigger: 'manual' | 'schedule' | 'panel';
  endedAt: Timestamp | null;
  outcome: ExtensionRunOutcome;
  message: string;
  /** Appels au courtier acceptés et refusés. */
  calls: number;
  refused: number;
  isolation: IsolationReport | null;
  /**
   * Écritures appliquées SANS confirmation pendant cette exécution (politique `data.apply`), pour l'avertissement au
   * moment des écritures (décision R-36 du propriétaire) ; `null` si rien n'a été appliqué (champ additif).
   */
  appliedWrites: ExtensionAppliedWrites | null;
}

export type ExtensionAppliedWriteKind = 'create' | 'update' | 'transition';

/** Compte rendu des écritures appliquées sans confirmation par une exécution (R-36). */
export interface ExtensionAppliedWrites {
  count: number;
  /** Objets touchés (référence et titre lus par l'interface, comme un lien de panneau). */
  items: {
    itemId: string;
    projectId: string;
    /** Première écriture appliquée à l'objet. */
    kind: ExtensionAppliedWriteKind;
    /** Toutes les écritures appliquées à l'objet, dans l'ordre, sans doublon (LN5-3 ; ajout). */
    kinds: ExtensionAppliedWriteKind[];
  }[];
  /**
   * Origines réseau (`network.hosts`) accordées pendant l'exécution : rappel que ce que l'extension a reçu du réseau,
   * réponse d'un assistant (IA) comprise, n'a pu être appliqué qu'après confirmation explicite (CH-86 : tout accord
   * `network.hosts` actif rend l'application automatique `confirmation_required`). Vide sans accès au réseau.
   */
  networkOrigins: string[];
}

/** Appel au courtier, accepté ou refusé, tel que tracé. */
export interface ExtensionCallRecord {
  runId: string;
  seq: number;
  at: Timestamp;
  capability: string;
  /** Cible lisible (projet, objet, types). */
  target: string;
  allowed: boolean;
  /** Code du refus (`permission`, `scope`, `token`, `unknown_capability`…) ; `null` si accepté. */
  code: string | null;
  message: string;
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
  /** Pack d'éléments (`packs.read`) : clé, version, nom et contenu compté (ajout, mission 4 ; absent ou `null` sinon). */
  pack?: { key: string; version: string; name: string; counts: { workflows: number; forms: number; templates: number } } | null;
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
  /** Signature du paquet (toute extension). */
  signature: ExtensionSignatureInfo;
  /** Code déclaré ; `null` pour une extension déclarative. */
  execution: ExtensionExecution | null;
  /** Permissions demandées, pour l'accord explicite (extension à code). */
  permissionRequests: ExtensionPermissionRequest[];
  /** Vrai si l'installation exige le consentement explicite à une extension non signée (`acceptUnsigned`). */
  requiresUnsignedConsent: boolean;
  /**
   * Vrai si la clé, valide, n'est pas approuvée dans l'espace alors que la politique l'exige (signature exigée, ou liste
   * d'éditeurs approuvés) : l'installation exige `approveKey` égal à son empreinte, comparée par la personne à celle que
   * l'éditeur lui a communiquée ; la clé est alors ajoutée aux éditeurs approuvés, au journal (SEC-N16, D-378).
   */
  requiresKeyApproval: boolean;
  /** Accords en vigueur sur ce poste de l'extension installée (mise à jour ou réinstallation), portée comprise. */
  existingGrants: ExtensionGrant[];
  /**
   * Règle d'identité (R-29) : les accords ne sont repris sans reconfirmation que si le paquet est identique à la version
   * en service, ou si la version en service est signée valide et le paquet signé par la même empreinte de clé. Sinon
   * (paquet non signé, première signature d'une extension installée non signée) : `true`, seuls les accords reconduits
   * explicitement (`keepGrants`) restent en vigueur, les autres sont retirés et tracés. Un paquet sans code retire tous
   * les accords (constat `grants_dropped`).
   */
  grantsNeedReconfirmation: boolean;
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
  /**
   * Pack d'éléments apporté (ajout, mission 4) : clé, version et présence dans la bibliothèque. Un pack n'est ni mis
   * hors service ni retiré par l'extension (la bibliothèque des packs n'a pas de retrait) ; absent ou `null` sinon.
   */
  pack?: { key: string; version: string; exists: boolean } | null;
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
  /** `code` : la version courante déclare du code (exécuté seulement en isolation vérifiée). */
  kind: 'content' | 'code';
  /** Signature de la version courante, telle que vérifiée à son installation. */
  signature: ExtensionSignatureInfo;
  /** Accords sans effet sur ce poste que la personne peut redonner (`ExtensionGrant.toRenew`). */
  grantsToRenew: number;
}

export interface ExtensionDetail extends ExtensionSummary {
  versions: {
    version: string;
    sha256: string;
    installedAt: Timestamp;
    installedBy: string;
    complete: boolean;
    manifest: ExtensionManifest;
    signature: ExtensionSignatureInfo;
  }[];
  contributions: InstalledContribution[];
  /** Accords de permissions, en vigueur et retirés (extension à code). */
  grants: ExtensionGrant[];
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
  'extensions.install': z.strictObject({
    path: pathSchema,
    checksum: z.string().regex(/^[0-9a-f]{64}$/),
    /** Consentement explicite à une extension non signée (marquée « non vérifiée »). */
    acceptUnsigned: z.boolean().optional(),
    /** Approbation de la clé de l'éditeur (`requiresKeyApproval`) : son empreinte exacte, comparée par la personne. */
    approveKey: fingerprintSchema.optional(),
    /** Nom sous lequel la clé est approuvée (choisi par la personne ; par défaut le nom déclaré par le paquet). */
    approveName: z.string().trim().min(1).max(200).optional(),
    /** Accords explicites des permissions demandées, avec leur portée (extension à code). */
    grants: z.array(grantInputSchema).max(20).optional(),
    /** Accords existants reconduits explicitement quand `grantsNeedReconfirmation` est vrai ; les autres sont retirés. */
    keepGrants: z.array(entityIdSchema).max(100).optional(),
  }),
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
  /**
   * Crée un fichier d'extension à partir de méthodes publiées et de modèles de l'espace (partage), à l'emplacement
   * choisi hors de l'espace ; un fichier existant n'est remplacé que si la personne l'a confirmé dans la fenêtre
   * d'enregistrement (`overwrite`, venu de `shell.chooseSaveTarget` ; décision R-41, aide commune `export-target.ts`),
   * de façon atomique ; dossier de destination absent : refus.
   */
  'extensions.create': z.strictObject({
    targetPath: pathSchema,
    overwrite: z.boolean().optional(),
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
  /** Accorde explicitement une permission demandée par la version courante, avec sa portée (tracé). */
  'extensions.grant': z.strictObject({ id: extensionIdSchema, grant: grantInputSchema }),
  /** Retire un accord : les exécutions en cours sont arrêtées et leurs jetons invalidés (tracé). */
  'extensions.revoke': z.strictObject({ id: extensionIdSchema, grantId: entityIdSchema, reason: z.string().trim().max(1000).optional() }),
  /** Exécute le code de l'extension en isolation vérifiée ; sans elle, échec explicite (`UNSUPPORTED`), jamais de repli. */
  'extensions.run': z.strictObject({ id: extensionIdSchema, input: z.strictObject({ projectId: entityIdSchema.optional() }).optional() }),
  /** Arrête les exécutions en cours de l'extension. */
  'extensions.stop': z.strictObject({ id: extensionIdSchema }),
  /** Activité : exécutions et appels au courtier, du plus récent au plus ancien. */
  'extensions.activity': z.strictObject({ id: extensionIdSchema, limit: z.number().int().min(1).max(500).optional() }),
  /** Politique de signature de l'espace. */
  'extensions.policy': z.strictObject({}).optional(),
  'extensions.setPolicy': z.strictObject({
    /** Plafond des accords ; absent = inchangé ; `null` = aucun plafond. */
    ceiling: z.array(z.strictObject({ permission: z.string().min(1).max(64), scope: extensionScopeSchema })).max(100).nullable().optional(),
    requireSignature: z.boolean(),
    approvedPublishers: z.array(z.strictObject({ fingerprint: fingerprintSchema, name: z.string().trim().min(1).max(200) })).max(100),
  }),
  /** Disponibilité de l'environnement isolé sur ce poste (sans rien exécuter). */
  'extensions.isolation': z.strictObject({}).optional(),
  /**
   * Panneaux d'extension d'un emplacement (`ui.panel`, mission 3, ADR-N8) ; chaque
   * description est revérifiée à la lecture (accords, plafond, politique, version, liens).
   */
  'extensions.panels': z.strictObject({ placement: z.enum(['project', 'workspace']), projectId: entityIdSchema.nullable().optional() }),
  /**
   * Action d'une personne sur un panneau : « Afficher » ou « Actualiser » (`action` absente) ou clic d'une action
   * déclarée, sur l'instance affichée (`instanceId`) ; lance une exécution isolée (`trigger: 'panel'`).
   */
  'extensions.panelAction': z.strictObject({
    id: extensionIdSchema,
    placement: z.enum(['project', 'workspace']),
    projectId: entityIdSchema.nullable().optional(),
    instanceId: z.string().min(1).max(64).nullable().optional(),
    action: z.string().min(1).max(40).nullable().optional(),
    /** SEC-D-7 : les champs saisis d'un panneau — un panneau n'en déclare jamais une centaine. */
    values: z
      .record(z.string().max(64), z.string().max(2000))
      .refine((v) => Object.keys(v).length <= 100, 'Trop de valeurs saisies.')
      .optional(),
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
  /** `replaced` : un fichier existant a été remplacé (remplacement confirmé, R-41). */
  'extensions.create': { path: string; sha256: string; bytes: number; manifest: ExtensionManifest; removed: string[]; replaced: boolean };
  'extensions.grant': ExtensionDetail;
  'extensions.revoke': ExtensionDetail;
  /** Exécution terminée (`completed` : `result`) ou arrêtée (`failed`, `stopped`, `limit` : `result` vaut `null`). */
  'extensions.run': { run: ExtensionRunRecord; result: unknown };
  'extensions.stop': { stopped: number };
  'extensions.activity': { runs: ExtensionRunRecord[]; calls: ExtensionCallRecord[] };
  'extensions.policy': ExtensionPolicy;
  'extensions.setPolicy': ExtensionPolicy;
  'extensions.isolation': IsolationStatus;
  'extensions.panels': ExtensionPanelView[];
  'extensions.panelAction': { run: ExtensionRunRecord; panel: ExtensionPanelView | null };
}

/** Emplacement d'un panneau d'extension (points d'extension P3-7). */
export type ExtensionPanelPlacement = 'project' | 'workspace';

/**
 * Panneau d'une extension (ADR-N8) : cadre rendu par l'application (nom, identifiant, éditeur
 * vérifié ou non), description publiée par la dernière exécution terminée lancée depuis ce panneau.
 */
export interface ExtensionPanelView {
  extensionId: string;
  name: string;
  version: string;
  /** Nom d'éditeur approuvé de la clé de signature (SEC-N16), sinon `null` (« éditeur non reconnu » ou « non vérifiée »). */
  verifiedPublisher: string | null;
  placement: ExtensionPanelPlacement;
  projectId: string | null;
  /** Une exécution de l'extension est en cours : actions désactivées. */
  running: boolean;
  /** Instance affichée (à renvoyer avec une action) ; `null` si rien n'est publié. */
  instanceId: string | null;
  /** Description validée (schéma fermé de `src/core/extensions/panel.ts`), ou `null`. */
  description: unknown | null;
  publishedAt: Timestamp | null;
  /** Issue de la dernière exécution lancée depuis ce panneau si elle n'a rien publié. */
  lastIssue: { outcome: ExtensionRunOutcome; message: string } | null;
  /** Origines réseau accordées à l'extension (annonce des champs « remis à l'extension »). */
  networkOrigins: string[];
}

export type ExtensionsApi = ModuleApi<typeof extensionsParams, ExtensionsResults>;
