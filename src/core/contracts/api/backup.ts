/**
 * CONTRAT DE MODULE « backup » — responsable : chantier SAV (UC-03, depuis le 2026-10-23 ; auparavant A, clos) ;
 * schémas et types `backup.audit*` : chantier SEC (Journal, REV-IA-3), par passage.
 * Les méthodes de ce module sont préfixées par `backup.`. Seul le responsable du module modifie ce fichier.
 *
 * - Sauvegarde, inspection, restauration, export lisible (UC-03) ;
 * - journal d'audit de l'espace (UC-37) : méthodes `backup.audit*`, en lecture seule.
 */
import { z } from 'zod';
import type { BackupReason, BackupSummary } from '../../backup/format';
import type { HistoryEvent } from '../entities';
import { idSchema, noParams, type ModuleApi } from './common';

const filePath = z.string().min(1).max(1024);

/** Filtres du journal. `projectId: null` = événements de l'espace hors projet (méthodes, espace…). */
const auditFilters = {
  projectId: idSchema.nullable().optional(),
  /** Types d'élément : genre d'entité (`project`, `link`, `method`…) ou type d'objet `item:<clé>`. */
  elementTypes: z.array(z.string().min(1).max(160)).max(50).optional(),
  actorIds: z.array(z.string().min(1).max(64)).max(50).optional(),
  /** Bornes ISO 8601 : `from` inclus, `to` exclu. */
  from: z.string().min(1).max(40).optional(),
  to: z.string().min(1).max(40).optional(),
  text: z.string().trim().max(200).optional(),
};

/** Mot de passe d'un fichier chiffré POSENC (SEC-01) : jamais capté ni journalisé (`SECRET_PARAM`). */
const backupPassword = z.string().min(8, 'Le mot de passe fait au moins 8 caractères : sans lui le fichier sera illisible, aucune récupération possible.').max(1024);

export const backupParams = {
  /**
   * Crée une archive **chiffrée** (POSENC v1) de l'espace ouvert à l'emplacement choisi
   * (hors du dossier de l'espace). Sauvegarde **manuelle** : `password` est requis par l'interface —
   * sans ce mot de passe le fichier est illisible, aucune récupération possible.
   * L'extension `.posbackup` est réservée aux archives chiffrées : `password` absent avec une
   * destination `*.posbackup` est refusé (`VALIDATION`). `password` absent avec un autre nom :
   * archive **héritée en clair** (`*.zip`), réservée aux instantanés internes produits par
   * l'application elle-même (état servi par un point de synchronisation, archive initiale d'un
   * point — transport interne hors périmètre SEC-01, restauré sans mot de passe sur un autre poste).
   */
  'backup.create': z.strictObject({ destination: filePath, password: backupPassword.optional() }),
  /**
   * Contrôle complet d'une archive sans rien modifier (format, empreintes, base, migrations).
   * `password` exigé pour une archive chiffrée (sinon erreur « mot de passe requis ») ; ignoré pour
   * une archive héritée en clair — une sauvegarde automatique chiffrée se lit par la clé du coffre.
   */
  'backup.inspect': z.strictObject({ path: filePath, password: z.string().min(1).max(1024).optional() }),
  /**
   * Restaure une archive dans un dossier vide ou inexistant ; n'ouvre pas l'espace restauré. Sans `copy` : à
   * l'identique (même identifiant d'espace). Avec `copy` : comme copie (R-14, écart EC-35) — nouvel identifiant,
   * nom distinct (`copy.name`, sinon « <nom> (copie) »), historique conservé et restauration inscrite au journal.
   * `password` exigé pour une archive chiffrée (sinon erreur « mot de passe requis »).
   */
  'backup.restore': z.strictObject({
    path: filePath,
    directory: filePath,
    password: z.string().min(1).max(1024).optional(),
    copy: z.strictObject({ name: z.string().trim().min(1).max(120).optional() }).optional(),
  }),
  /**
   * Export de toutes les données de l'espace ouvert (document JSON `project-os/export` v1), **au choix**
   * (REV-DE-2, chantier SAV) : **chiffré** (POSENC v1 `kind: 'export'`) avec `password`, ou **en clair** avec
   * `plain: true`, que l'interface ne propose qu'après un avertissement confirmé. Exactement l'un des deux :
   * ni l'un ni l'autre, ou les deux, est refusé (`VALIDATION`) — un mot de passe oublié ne produit jamais
   * un fichier en clair.
   * Hors de l'espace ; un fichier existant n'est remplacé que si la personne l'a confirmé dans la fenêtre
   * d'enregistrement (`overwrite`, venu de `shell.chooseSaveTarget` ; décision R-41, aide commune `export-target.ts`),
   * de façon atomique ; dossier de destination absent : refus.
   * `privacy.anonymizeOthers` (EC-61 bis) : les données personnelles des **autres** comptes — identifiants et
   * noms, sections structurées et tables ligne à ligne — sont remplacées par des pseudonymes stables
   * « Personne N » ; le compte exportateur garde son nom. Le document le déclare (`anonymized`, `documentation`).
   * Absent : export complet, inchangé. Sans effet sur `backup.create` (.posbackup toujours complet) ni
   * `backup.auditExportCsv`.
   */
  'backup.exportData': z
    .strictObject({
      destination: filePath,
      password: backupPassword.optional(),
      plain: z.literal(true).optional(),
      overwrite: z.boolean().optional(),
      privacy: z.strictObject({ anonymizeOthers: z.boolean().optional() }).optional(),
    })
    // `.refine` : `.shape` reste lisible (zod 4), mais `.omit`, `.pick` et `.partial` ne s'appliquent plus à ce schéma.
    .refine((p) => (p.password !== undefined) !== (p.plain === true), 'Choisissez un export chiffré (mot de passe) ou en clair, l’un des deux seulement.'),
  /** Sauvegardes automatiques créées avant migration dans l'espace ouvert (plus récentes d'abord). */
  'backup.listAutomatic': noParams,
  /** Progression de l'opération longue en cours (sauvegarde, vérification, restauration, export), ou `null`. */
  'backup.progress': noParams,
  /** Demande l'annulation de l'opération en cours ; rien de partiel n'est conservé. */
  'backup.cancel': noParams,

  /** Journal de l'espace, filtré et paginé (plus récents d'abord). */
  'backup.auditQuery': z.strictObject({
    ...auditFilters,
    limit: z.number().int().min(1).max(200).optional(),
    offset: z.number().int().min(0).optional(),
  }),
  /** Valeurs disponibles pour les filtres du journal. */
  'backup.auditFacets': noParams,
  /**
   * Export CSV **chiffré** (POSENC v1 `kind: 'audit-csv'`, mot de passe obligatoire) de tous les
   * événements correspondant aux filtres, à l'emplacement choisi hors de l'espace ; un fichier
   * existant n'est remplacé que si la personne l'a confirmé dans la fenêtre d'enregistrement (`overwrite`, venu de
   * `shell.chooseSaveTarget` ; décision R-41, aide commune `export-target.ts`), de façon atomique ; dossier de
   * destination absent : refus.
   */
  'backup.auditExportCsv': z.strictObject({ ...auditFilters, destination: filePath, password: backupPassword, overwrite: z.boolean().optional() }),
  /** Contrôle d'intégrité du journal : protections actives et continuité des numéros. */
  'backup.auditIntegrity': noParams,
} as const;

export type BackupOperationKind = 'create' | 'inspect' | 'restore' | 'export';

export interface BackupProgress {
  operation: BackupOperationKind;
  /** Étape en cours, en français (ex. « Copie des fichiers »). */
  phase: string;
  doneBytes: number;
  /** 0 si le volume total n'est pas encore connu. */
  totalBytes: number;
  currentEntry: string | null;
  startedAt: string;
  cancelling: boolean;
}

export interface BackupInfo {
  path: string;
  /** Taille de l'archive en octets. */
  size: number;
  /** Enveloppe POSENC ; `false` : archive ZIP héritée en clair (écrite avant SEC-01). */
  encrypted: boolean;
  createdAt: string;
  createdBy: { id: string; name: string } | null;
  appVersion: string;
  reason: BackupReason;
  workspace: { id: string; name: string; createdAt: string };
  migrations: string[];
  pendingMigrations: string[];
  summary: BackupSummary;
}

export interface BackupInspection extends BackupInfo {
  /** Vrai : toutes les vérifications ont réussi (sinon l'appel échoue avec une erreur explicite). */
  valid: true;
  /** Migrations connues de ce logiciel non encore appliquées dans l'archive (appliquées à l'ouverture). */
  migrationsToApply: string[];
  checks: string[];
}

export interface RestoreResult {
  directory: string;
  /** Espace restauré : pour une copie, son nouvel identifiant et son nom. */
  workspace: { id: string; name: string };
  summary: BackupSummary;
  /** Restauration comme copie : espace d'origine décrit par la sauvegarde ; `null` pour une restauration à l'identique. */
  copiedFrom: { id: string; name: string } | null;
}

export interface ExportResult {
  path: string;
  size: number;
  /** Enveloppe POSENC ; `false` : export en clair choisi après avertissement (`plain`, REV-DE-2). */
  encrypted: boolean;
  /** `tables` : tables reprises ligne à ligne (phases, jalons, références, données des modules ; écart EC-28). */
  counts: { methods: number; projects: number; items: number; links: number; proposals: number; events: number; files: number; tables: number };
  /** `replaced` : un fichier existant a été remplacé (remplacement confirmé, R-41). */
  replaced: boolean;
  /** EC-61 bis : l'export a anonymisé les données personnelles des autres comptes (`privacy.anonymizeOthers`). */
  anonymized: boolean;
}

export interface AutomaticBackup {
  path: string;
  fileName: string;
  size: number;
  createdAt: string;
  appVersion: string;
  pendingMigrations: string[];
  /** Faux si l'archive est illisible (le message est dans `error`). */
  valid: boolean;
  error: string | null;
  /** Enveloppe POSENC ; absent quand l'enveloppe n'a pas pu être reconnue (archive illisible). */
  encrypted?: boolean;
}

export interface AuditEvent extends HistoryEvent {
  /** Libellé lisible de l'élément concerné (ex. `A-3 « Rédiger »`, nom du projet, `clé@version`). */
  subject: string;
  projectName: string | null;
  /** Type d'objet si l'élément est un objet. */
  itemTypeKey: string | null;
}

export interface AuditPage {
  events: AuditEvent[];
  total: number;
  limit: number;
  offset: number;
}

export interface AuditFacets {
  projects: { id: string; name: string }[];
  actors: { id: string; name: string }[];
  /** Valeur de filtre (`project`, `item:action`…) et libellé lisible. */
  elementTypes: { value: string; label: string }[];
  hasWorkspaceEvents: boolean;
}

export interface AuditIntegrity {
  ok: boolean;
  events: number;
  firstSeq: number | null;
  lastSeq: number | null;
  /** Numéros manquants dans la séquence (suppression hors application), hors des lignes propres au poste retirées. */
  missing: number;
  /**
   * Numéros des lignes propres au poste d'origine retirées de cette copie (état initial du point, espace rejoint ;
   * `docs/CONTRACTS.md` §9.1 point 8), gardés sans contenu par K : ni lacune ni anomalie. `0` hors équipe.
   */
  retiredStationEvents: number;
  protections: { noUpdate: boolean; noDelete: boolean };
  messages: string[];
}

export interface BackupResults {
  'backup.create': BackupInfo;
  'backup.inspect': BackupInspection;
  'backup.restore': RestoreResult;
  'backup.exportData': ExportResult;
  'backup.listAutomatic': AutomaticBackup[];
  'backup.progress': BackupProgress | null;
  'backup.cancel': { cancelled: boolean };
  'backup.auditQuery': AuditPage;
  'backup.auditFacets': AuditFacets;
  /** `replaced` : un fichier existant a été remplacé (remplacement confirmé, R-41). Enveloppe POSENC. */
  'backup.auditExportCsv': { path: string; rows: number; replaced: boolean; encrypted: boolean };
  'backup.auditIntegrity': AuditIntegrity;
}

export type BackupApi = ModuleApi<typeof backupParams, BackupResults>;
