/**
 * Service du module Documents (UC-23 à UC-28).
 * Un document géré est un objet du noyau (trait `document`) : son statut est le workflow du type, écrit par le
 * noyau. Ce service gère les compléments dans les tables `document_*` et les fichiers sous `files/documents/` :
 * - modèles importés, versionnés (versions publiées figées), rattachés à une méthode et à un type de document ;
 * - correspondances explicites emplacement → donnée, validées contre une version de méthode ;
 * - génération (valeurs absentes signalées, jamais inventées), versions jamais remplacées (fichiers en lecture
 *   seule, lignes figées par déclencheurs), copie de travail ouverte avec l'éditeur du poste ;
 * - détection des modifications hors application (empreinte SHA-256) et des divergences avec la donnée de
 *   référence, présentées avec leur provenance ; le report d'une valeur passe par le noyau, sur action humaine.
 * Toute écriture est transactionnelle et tracée dans l'historique (entités `document` et `document_template`).
 */
import { createHash, randomUUID } from 'node:crypto';
import { chmodSync, closeSync, constants, copyFileSync, existsSync, fchmodSync, fstatSync, fsyncSync, linkSync, lstatSync, mkdirSync, mkdtempSync, openSync, readFileSync, readSync, realpathSync, renameSync, rmSync, statSync, unlinkSync, writeFileSync, writeSync, type BigIntStats, type Stats } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, dirname, extname, isAbsolute, join, relative, resolve, sep } from 'node:path';
import type {
  Binding,
  BindingIssue,
  ContentReview,
  BindingValidation,
  Divergence,
  DivergenceReport,
  DocumentDetail,
  DocumentsResults,
  DocumentSummary,
  DocumentVersion,
  GenerationReport,
  SearchHit,
  SourceCatalog,
  LibraryEntry,
  TemplateDetail,
  TemplateOrigin,
  TemplatePreview,
  TemplateScope,
  TemplateSlot,
  TemplateSummary,
  TemplateVersion,
  VersionSource,
  WorkingCopyStatus,
} from '../../../core/contracts/api/documents';
import type { FieldValue, FieldValues, Item, Project, Provenance } from '../../../core/contracts/entities';
import { type Issue, PosError } from '../../../core/contracts/errors';
// SCHEMAS (ajout) : un schéma est validé et écrit en octets par le noyau, jamais par l'écran.
import { DIAGRAM_FILE_EXTENSION, diagramOutline, encodeDiagram } from '../../../core/diagrams';
import { MAX_ONE_INPUT_BYTES } from '../../../core/documents/one';
import { templateServes, type Serving } from '../../../core/documents/template-serving';
import type { FieldDef, MethodDefinition, ObjectTypeDef } from '../../../core/contracts/method';
import {
  buildRenderModel,
  isRedactionMissing,
  listItems,
  parseColumn,
  parseDerivedSource,
  parseDocumentValue,
  parseSource,
  PHASES_LIST,
  sameText,
  sampleRenderModel,
  sourceCatalog,
  validateBindings,
  valueKey,
  type BudgetTotals,
  type BuiltModel,
  type DataContext,
} from '../../../core/documents/sources';
// BAO-13 étape 2 : nombres d'éléments et budget lus par les fonctions uniques du noyau (CH-12), jamais recalculés à part.
import { computeCockpit } from '../../../core/domain/cockpit';
import { reportEditionsOf } from '../../../core/reports/edition-port';
import { editionsOutOfProgress } from '../../../core/reports/edition-progress';
import { resolveFinanceConfig } from '../../../core/finance/config';
import { projectBudget } from '../../../core/finance/project-budget';
import type { ReadControl, RenderReport } from '../../../core/documents/wordml';
import { LIBRARY, libraryTemplate, previewLibrary } from '../../../core/documents/library';
import { toIsoDate } from '../../../core/domain/dates';
import { phaseMilestoneLabel } from '../../../core/domain/phases';
import { compareSemver, maxSemver } from '../../../core/domain/semver';
import { portableFileName } from '../../../core/domain/archive-paths';
import { newId, UUID_PATTERN } from '../../../core/domain/ids';
import { findState, findType, findWorkflow, stateCategory, typesWithTrait } from '../../../core/domain/method-model';
import { copyExportFile, prepareExportTarget } from '../../util/export-target';
import { makeWritable, publishWithoutReplace, runInWorkDirectory, TEMP_SUFFIX, writeFileAtomic } from '../../util/files';
import { sha256 } from '../../util/hash';
import { openNoFollowSync, READ_NONBLOCK, readBoundedFd, readBoundedFile } from '../../util/bounded-file';
import { isPlacePart, placeReads, samePlace, walkPlaceSync, type PlaceReads, type PlaceStat } from '../../util/place';
import { MOUNT_ADVICE, mountLabelOf, mountPermitted, type MountPlace } from '../../workspace/mount-port';
import { parseJson } from '../../util/json';
import type { WorkspaceSession } from '../../workspace/session';
import { ADAPTERS, adapterFor, adapterOf } from './adapters';
import { CONVERTED_PIECES } from './conversions';
import { assertFolderWritable, resolveDocumentPath, whereMissing, type FolderChangeGuard } from './folder';
import { writeLibraryPackage } from './docx';
import { isToolCapacityError, MAX_DOCUMENT_BYTES, previewTooLarge, READ_TOOL_MAX_BYTES, textTooLargeNote } from './package';
// D-288 (Doc-A, ajout) : édition en blocs d'un document Word (lecture du paquet, réécriture de la seule partie principale).
import { checkMainType, encodeLike, invalidPackage, packageBytes, parsePart as parsePackagePart, readEntries as readPackageEntries, type Entry } from './package';
import { applyNativeEdits, nativeApiBlocks, nativeDocumentXml, readNativeBody, type NativeBody } from '../../../core/documents/wordml';
import { nativePrintDocument, printedBy, type PrintDocument } from '../../../core/documents/print-html';
// D-288 (Doc-I, relance 2) : règle unique de refus du PDF natif.
import { nativePdfObstacle, type NativePdfObstacle } from '../../../core/documents/print-html';
import type { XmlDocument } from '../../../core/documents/xml';
import { NATIVE_LIMITS, type NativeDocument, type NativeEditBlock } from '../../../core/contracts/api/documents';

import { MAIN_PART_NAME as NATIVE_MAIN_PART } from '../../../core/documents/wordml-build';
/** Type « document Word sans macros » (le seul que l'éditeur natif réécrit). */
const NATIVE_DOCUMENT_MAIN = `application/vnd.openxmlformats-officedocument.wordprocessingml.${'document'}` + '.main+xml';
import { stripOutboundCopy } from './pptx-outbound';
// D-288 (Doc-G, ajout) : modification ciblée d'une présentation ou d'un classeur reçus (adaptateurs PPTX et XLSX).
import { editNativeSlides, nativePresentationEntries, readNativeSlides } from './pptx';
import { editNativeWorkbook, nativeWorkbookEntries, readNativeWorkbook } from './xlsx';
// D-288 (Doc-I, ajout) : commentaires, révisions, en-têtes et pieds d'un document Word lus par la règle OPC des relations.
import { partHasRevision, readDocxReview, readRunningText, runningReferences } from '../../../core/documents/wordml';
import { relatedPart, relationshipsOf } from './pptx';
import { entryByPartName } from './package';
// D-288 (Doc-F, ajout) : relevé de préservation (empreintes des parties, règle pure du noyau) et original gardé.
import { PackageDigestRefusal, packageDigests } from './package';
import { packageDiff, packageFormatOf } from '../../../core/documents/package-diff';
import { PACKAGE_DIFF_LIMITS, type VersionChanges, type VersionMerge, type VersionOriginal } from '../../../core/contracts/api/documents';
/** D-288 (Doc-G) : extensions modifiées dans Project OS par réécriture ciblée (le DOCX garde l'éditeur par blocs de Doc-A). */
const NATIVE_OFFICE = new Set(['.pptx', '.xlsx']);
/** Variantes qui ne se modifient pas dans Project OS : macros jamais touchées, modèles et diaporamas gardés pour leur usage. */
const NATIVE_KEPT: Record<string, string> = {
  '.pptm': 'Une présentation avec macros (.pptm)',
  '.xlsm': 'Un classeur avec macros (.xlsm)',
  '.docm': 'Un document avec macros (.docm)',
  '.potx': 'Un modèle de présentation (.potx)',
  '.xltx': 'Un modèle de classeur (.xltx)',
  '.dotx': 'Un modèle de document (.dotx)',
  '.ppsx': 'Un diaporama (.ppsx)',
};
/** Motif dit pour une version qui ne se modifie pas dans Project OS à cause de son format. */
function nativeFormatRefusal(fileName: string): string {
  // Présentation ou classeur arrivés sur un chemin réservé au DOCX (impression PDF sans convertisseur, lecture en blocs) : motif juste.
  if (NATIVE_OFFICE.has(extname(fileName).toLowerCase())) return 'cette opération ne vaut que pour un document Word (.docx) ; pour une présentation ou un classeur, utilisez « Exporter en PDF… » (LibreOffice) ou « Exporter une copie… ».';
  const kept = NATIVE_KEPT[extname(fileName).toLowerCase()];
  if (kept) return `${kept} ne se modifie pas dans Project OS. Utilisez « Ouvrir pour modifier » pour ce fichier.`;
  return 'Seuls un document Word (.docx), une présentation PowerPoint (.pptx) et un classeur Excel (.xlsx) se modifient dans Project OS. Utilisez « Ouvrir pour modifier » pour ce fichier.';
}
import { readerFor } from './readers';
import { ONE_TOO_LARGE_NOTE, oneBeyondReader } from './one';
import type { z } from 'zod';
import { DOCUMENT_RECORD_LIMITS, documentsParams } from '../../../core/contracts/api/documents';
import type { FileRef } from '../../../core/contracts/capture';
import { documentsFolderOf } from '../../workspace/integrity';
import { isProgramFile, PROGRAM_IMPORT_REFUSAL } from '../../../core/documents/program-files';
import { keptBindings } from '../../../core/documents/auto-bindings';
// CR-MODELE étape 1 : modèle de compte rendu de réunion (liste de sources fermée, marque déduite C-d, modèle neutre).
import { buildMinutesRenderModel, isMinutesTemplate, minutesDataOf, minutesSourceCatalog, minutesTemplateOutputs, reservedMinutesIssues, validateMinutesBindings, type MinutesOutputFormat } from '../../../core/documents/minutes-sources';
import { libraryBindings } from '../../../core/documents/library-minutes';
import type { MeetingDetail } from '../../../core/contracts/api/meetings';
import { ZipReader, ZipWriter } from '../../util/zip';
import { generationStartValues } from '../../../core/documents/generation-fields';
import { applyCarriedValues, carryOverEventSuffix, carryOverSentence, checkOtherProjectSource, OTHER_PROJECT_NOTE, parseCarryOver, planFields, planSlots, REUSE_LIMITS, slotsAvailability, UNSAVED_SOURCE_NOTE, unsavedCopySentence, isOtherProjectTrace, type CarryOverTrace, type CarryOverValue } from '../../../core/documents/reuse';
import { applyMergedValues, MERGE_REPORT_KEY, mergeNotice, storedMerge, type StoredMerge } from '../../../core/documents/merge-list';
import { normalizeFieldValue } from '../../../core/domain/fields';
import type { ReusePlan, ReuseSourceProject, ReuseSources } from '../../../core/contracts/api/documents';
import type { ListRestriction } from '../../../core/contracts/api/documents';
import { projectWriteRefusal } from '../../../core/domain/project-trash';
import { plural } from '../../../core/domain/text';
import { provideDocumentEvidence } from '../core/phases';
import { CHAIN_LINK_KIND } from '../../../core/raid/treatments';

export const DOCUMENT_ENTITY = 'document';
/**
 * Identifiant qui ne désigne aucun élément : cible non résolue du raccourci « lecteur de tout l'espace » (REGEN). Plus
 * long que tout identifiant valide (`idSchema` : 64 caractères au plus) : aucun élément, copie, invitation ou portée
 * objet ne peut le porter.
 */
export const UNRESOLVED_REFERENCE = 'uc08-regen:aucun-element:identifiant-volontairement-plus-long-que-tout-identifiant-valide';
export const TEMPLATE_ENTITY = 'document_template';

/** Résultat interne de la lecture d’une copie privée par le convertisseur ; jamais fourni par l’API publique. */
export interface ConvertedPieceText { text: string; note: string }

/** Octets capturés avant une lecture asynchrone. Ce contrat reste interne au backend. */
export interface PreparedPieceContent extends ConvertedPieceText {
  bytes: Buffer;
  sha256: string;
  sourceName: string;
}
export interface OneExternalSnapshot {
  documentId: string;
  relativePath: string;
  previousVersionId: string;
  source: { bytes: Buffer; sha256: string; sourceName: string };
}

/** Version enregistrée par le relevé des modifications hors application. */
export interface ExternalChange { documentId: string; ref: string; version: number }

/** Paramètres du relevé (`documents.syncExternal`) : un document (« Relire ») ou tout un projet. */
export type ExternalSyncParams = { projectId: string; automatic?: boolean | undefined } | { documentId: string };

/** Document que le relevé d'un projet n'a pas pu enregistrer, et pourquoi (signalé à la fin du relevé). */
export interface ExternalSyncRefusal { documentId: string; error: PosError }

/**
 * Raison du relevé d'une copie de travail (`syncOne`) :
 * - `automatic` : relevé automatique d'un projet au retour dans l'application, sans demande de la personne ; seule
 *   décision qui admet l'identité réutilisable (une copie dont l'identité n'a pas bougé n'est pas relue). Une copie
 *   illisible ou trop volumineuse est passée sans erreur (la liste la montre modifiée) ;
 * - `explicit` : demande de la personne (« Relire », « Vérifier les fichiers modifiés ») : octets relus ; une copie
 *   illisible est passée (verrou d'un éditeur : relevée une fois lisible), une copie trop volumineuse est signalée ;
 * - `refuse` : conservation avant remplacement ou gel (génération, import d'une version, archivage) : octets relus ; une
 *   copie illisible ou trop volumineuse fait refuser l'opération, rien n'est remplacé ni figé.
 * Copie remplacée par un lien, ou dans un dossier remplacé par un lien (D229-COPIES-SANS-LIEN) : jamais lue ; passée en
 * `automatic`, refusée en `explicit` et `refuse` (`copyReadRefusal`) ; recréée à l'ouverture si seule la copie est un lien
 * (`pathToOpen`). Dossier des versions remplacé par un lien : de même passé ou refusé (`folderLinkRefusal`).
 */
type SyncMode = 'automatic' | 'explicit' | 'refuse';

/** Le relevé automatique est le seul que la personne n'a pas demandé : `automatic: true`, à l'échelle d'un projet. */
const syncModeOf = (p: ExternalSyncParams): SyncMode => ('projectId' in p && p.automatic === true ? 'automatic' : 'explicit');

/* ------------------------------------------------------------------ Lignes */

interface TemplateRow {
  id: string;
  name: string;
  description: string;
  method_key: string;
  type_key: string;
  format: string;
  archived_at: string | null;
  origin: TemplateOrigin;
  origin_ref: string | null;
  scope: TemplateScope;
  created_at: string;
  created_by: string;
  updated_at: string;
  updated_by: string;
}
interface TemplateVersionRow {
  id: string;
  template_id: string;
  version: number;
  status: 'draft' | 'published';
  file_name: string;
  relative_path: string;
  size: number;
  sha256: string;
  slots: string;
  problems: string;
  notices: string;
  bindings: string;
  note: string | null;
  created_at: string;
  created_by: string;
  published_at: string | null;
  published_by: string | null;
  validated_method_version: string | null;
}
interface DetailsRow {
  document_id: string;
  project_id: string;
  template_id: string | null;
  working_path: string;
  archived_at: string | null;
  archived_by: string | null;
  created_at: string;
  created_by: string;
}
interface VersionRow {
  id: string;
  document_id: string;
  version: number;
  source: VersionSource;
  file_name: string;
  relative_path: string;
  size: number;
  sha256: string;
  template_version_id: string | null;
  bindings: string | null;
  reference_values: string | null;
  report: string | null;
  content_text: string;
  state_at_creation: string | null;
  note: string | null;
  created_at: string;
  created_by: string;
  project_id: string | null;
}

/** Paramètres des méthodes « enregistrer » (rejeu seul, DOC-0) : une seule forme pour le geste local et le rejeu. */
type RecordCreationParams = z.infer<(typeof documentsParams)['documents.recordCreation']>;
type RecordVersionParams = z.infer<(typeof documentsParams)['documents.recordVersion']>;
type RecordedVersion = RecordVersionParams['versions'][number];
type RecordTemplateParams = z.infer<(typeof documentsParams)['documents.recordTemplate']>;
type RecordTemplateVersionParams = z.infer<(typeof documentsParams)['documents.recordTemplateVersion']>;
type RecordedTemplateVersion = RecordTemplateParams['version'];
/**
 * Bornes de la liste des sources de reprise (B4) : 50 projets (un écran de choix reste lisible), 200 documents par projet,
 * 2 000 décisions de lecture par appel (chaque décision traverse le moteur d'accès). Modifiables par les essais seulement.
 */
export const REUSE_SOURCE_LIMITS = { projects: 50, documentsPerProject: 200, decisions: 2000 };

/** Date de suppression d'un projet, si le contrat des projets en porte une (A5) ; sinon `null`. */
const projectDeletedAt = (project: object): string | null => {
  const v = (project as { deletedAt?: unknown }).deletedAt;
  return typeof v === 'string' && v ? v : null;
};

type CarryOverParam = NonNullable<z.infer<(typeof documentsParams)['documents.generate']>['carryOver']>;

/**
 * Clé interne du compte rendu rangé avec une version générée sous restriction : identifiants des **lignes écrites** par type
 * (jamais la liste reçue). Relue par la régénération et les écarts ; retirée de toute réponse (`publicReport`), jamais rendue.
 */
export const RESTRICTION_REPORT_KEY = 'bao14RestrictedRows';

/** Restriction rangée dans un compte rendu (JSON de la colonne `report`), ou `null` (absente ou mal formée : aucune). */
function storedRestriction(report: string | null): ListRestriction[] | null {
  const raw = parseJson<Record<string, unknown> | null>(report, null)?.[RESTRICTION_REPORT_KEY];
  if (!Array.isArray(raw)) return null;
  const out: ListRestriction[] = [];
  for (const r of raw as unknown[]) {
    const x = r as { typeKey?: unknown; itemIds?: unknown };
    if (typeof x?.typeKey !== 'string' || !Array.isArray(x.itemIds) || !x.itemIds.every((id) => typeof id === 'string')) return null;
    out.push({ typeKey: x.typeKey, itemIds: x.itemIds as string[] });
  }
  return out;
}

const restrictionMap = (r: readonly ListRestriction[] | null | undefined): Map<string, Set<string>> | undefined => (r ? new Map(r.map((x) => [x.typeKey, new Set(x.itemIds)])) : undefined);

/** Identifiants des lignes écrites dans les listes d'un type (ordre des listes du modèle, puis des références ; sans doublon). */
function writtenIds(bindings: readonly Binding[], ctx: DataContext, typeKey: string): string[] {
  const out = new Set<string>();
  for (const b of bindings) if (b.kind === 'list' && b.typeKey === typeKey && findType(ctx.def, typeKey)) for (const it of listItems(b, ctx)) out.add(it.id);
  return [...out];
}

/** Compte rendu tel que rendu par une réponse : sans la clé interne de la restriction. */
function publicReport(report: GenerationReport | null): GenerationReport | null {
  if (!report || !(RESTRICTION_REPORT_KEY in report || MERGE_REPORT_KEY in report)) return report;
  // D-345 : les valeurs d'une ligne de liste (publipostage) restent rangées, jamais rendues.
  const { [RESTRICTION_REPORT_KEY]: _kept, [MERGE_REPORT_KEY]: _merged, ...rest } = report as GenerationReport & Record<string, unknown>;
  return rest as GenerationReport;
}

/** Version décidée par le geste local, avant toute écriture : de quoi publier son fichier, écrire sa ligne et la journaliser. */
interface VersionPlan {
  id: string;
  number: number;
  source: VersionSource;
  fileName: string;
  relativePath: string;
  /** Taille et empreinte des octets du fichier de version, tels qu'écrits. */
  stored: { size: number; sha256: string };
  /** Octets à publier (origine seulement : au rejeu, le fichier arrive par le magasin des contenus). */
  content: Buffer | StagedFile;
  templateVersionId: string | null;
  bindings: Binding[] | null;
  referenceValues: ReferenceValues | null;
  report: GenerationReport | null;
  text: string;
  state: string | null;
  note: string | null;
}

/** Copie de travail copiée à côté (relevé d'une modification hors application), prête à devenir une version « external ». */
interface ReleveStaging {
  documentId: string;
  staged: StagedFile;
  text: string;
  note: string | null;
}

type ReferenceValues = BuiltModel['values'];

/* ------------------------------------------------------------------ Aides fichiers */

/** Nom de fichier sûr sur Windows comme sous Linux : règle unique `portableFileName` (noms réservés évités, NOUVEAU-C-1). */
export function safeFileName(name: string, fallback = 'document'): string {
  return portableFileName(name, fallback, 100);
}

function fileSize(path: string): number {
  try {
    const st = statSync(path);
    if (!st.isFile()) throw new PosError('VALIDATION', 'Le chemin indiqué n’est pas un fichier.', { path });
    return st.size;
  } catch (e) {
    if (PosError.is(e)) throw e;
    throw new PosError('NOT_FOUND', 'Fichier introuvable ou illisible.', { path });
  }
}

/* ------------------------------------------------------------------ Empreintes des fichiers de l'espace */

/**
 * Réglage de la réutilisation d'une empreinte à l'affichage (réglable pour les essais seulement) : une empreinte n'est
 * mémorisée que si les dates de modification et de changement du fichier précèdent la lecture d'au moins
 * `recentChangeMs` (voir `reusableStamp`). 10 s couvrent le pas d'horloge de NTFS (environ 16 ms), la date de FAT à
 * 2 s près et un faible décalage d'horloge d'un partage réseau (hypothèses, non mesurées sous Windows).
 */
export const DIGEST_REUSE = { recentChangeMs: 10_000 };

/**
 * Relevés du contrôle de place des dossiers d'un document (`copyLink`, D229-COPIES-SANS-LIEN (5)) : chemin réel de Node et
 * plate-forme du processus pour le produit ; un essai les remplace pour jouer une jonction que Node ne voit pas comme un
 * lien (Windows, chemin de volume `\\?\Volume{…}\…`) ou la casse d'un autre système (paramètres, jamais une variable
 * d'environnement).
 */
export const COPY_PLACE: { realpath(path: string): string; platform?: NodeJS.Platform; stat?: (path: string) => PlaceStat; lstat?: (path: string) => PlaceStat } = { realpath: (path) => realpathSync.native(path) };

/**
 * Relevés du contrôle de place des dossiers d'un document (`util/place.ts`, une seule définition du relevé du volume, D233) :
 * ceux de Node, remplacés par ceux de `COPY_PLACE` quand un essai en injecte (chemin réel, volume du parent suivi et du dossier).
 */
const copyReads = (): PlaceReads => placeReads({ realpath: COPY_PLACE.realpath, stat: COPY_PLACE.stat, lstat: COPY_PLACE.lstat, platform: COPY_PLACE.platform });

/**
 * Dossier d'un document refusé parce que c'est un disque monté sans lettre de lecteur non autorisé sur ce poste (D233-DISQUE-SANS-LETTRE) :
 * `place` et `path` (dans l'espace, avec des « / ») sont rendus dans `details.mount` des refus ; `label` est écrit pour une personne.
 */
interface MountRefusal {
  place: MountPlace;
  path: string;
  label: string;
}

/** Premier dossier du chemin qui n'est pas à sa place (`placeRefusalOf`) : lien, dossier qui mène ailleurs, ou disque monté sans lettre. */
interface PlaceRefusal {
  /** Chemin absolu du dossier refusé. */
  path: string;
  cause: 'link' | 'elsewhere' | 'unletteredMount';
  /** Seulement pour `unletteredMount` : de quoi lever le refus et le dire. */
  mount: MountRefusal | null;
  dev: bigint;
  ino: bigint;
}

/** Morceau de lecture d'une empreinte : un seul tampon, réutilisé (le service est synchrone, aucune lecture imbriquée). */
const DIGEST_CHUNK_BYTES = 256 * 1024;
let digestChunk: Buffer | undefined;

type FileIdentity = Pick<BigIntStats, 'dev' | 'ino' | 'size' | 'mtimeNs' | 'ctimeNs'>;

/** Identité complète d'un fichier : appareil, nœud, taille, dates de modification et de changement en nanosecondes. */
function identityOf(st: FileIdentity): string {
  return `${st.dev}:${st.ino}:${st.size}:${st.mtimeNs}:${st.ctimeNs}`;
}

/**
 * Identité sous laquelle l'empreinte d'un fichier peut être resservie à l'affichage, ou `null` quand l'une de ses deux
 * dates n'a pas `recentMs` d'avance sur `startedAtMs` (début de la lecture). Une écriture qui suit dans le même pas
 * d'horloge garde les mêmes dates : l'identité ne la distinguerait pas (sous NTFS, mécanisme retenu par élimination pour
 * l'altération du coffre passée inaperçue sur la recette Windows, 919f0ac9 ; non mesuré). Passé ce délai, toute
 * écriture ou tout changement de métadonnées ordinaire avance au moins la date de changement, que `utimes` ne règle pas
 * (vérifié sous Linux ; sous NTFS, hypothèse non vérifiée : la date de changement suit chaque écriture). Reste
 * indistinguable un fichier altéré sur place, de même taille, dont on remet à dessein les deux dates : c'est pourquoi un
 * contrôle avant usage ne se fie jamais à cette identité.
 */
export function reusableStamp(st: FileIdentity, startedAtMs: number, recentMs = DIGEST_REUSE.recentChangeMs): string | null {
  const limit = BigInt(Math.floor(startedAtMs - recentMs)) * 1_000_000n;
  return st.mtimeNs < limit && st.ctimeNs < limit ? identityOf(st) : null;
}

/** Chemin absent (et non présent mais refusé) : seule raison de tenir un fichier pour disparu. */
function isAbsent(e: unknown): boolean {
  const code = (e as NodeJS.ErrnoException | null)?.code;
  return code === 'ENOENT' || code === 'ENOTDIR';
}

/**
 * Relit en flux les octets qu'un fichier a **maintenant** et les compare à une taille enregistrée : `'absent'` si le
 * chemin n'existe pas ; `'unreadable'` s'il existe mais ne peut être lu jusqu'au bout (droits, verrou ou partage refusé
 * par un éditeur, autre chose qu'un fichier ordinaire, lien : jamais suivi, quel que soit le format, `openNoFollowSync`,
 * D229-COPIES-SANS-LIEN) ; `sha: null` si sa taille diffère (rien n'est lu au-delà : des
 * octets en nombre différent ne peuvent avoir la même empreinte) ; sinon l'empreinte SHA-256 et l'identité réutilisable
 * relevée sur le descripteur, `null` si elle a changé pendant la lecture ou si le fichier vient de changer.
 */
function readDigest(path: string, size: number): { sha: string | null; stamp: string | null } | 'absent' | 'unreadable' {
  const startedAt = Date.now();
  let fd: number;
  try {
    fd = openNoFollowSync(path, READ_NONBLOCK);
  } catch (e) {
    return isAbsent(e) ? 'absent' : 'unreadable';
  }
  try {
    const before = fstatSync(fd, { bigint: true });
    if (!before.isFile()) return 'unreadable';
    const expected = BigInt(size);
    if (before.size !== expected) return { sha: null, stamp: null };
    const hash = createHash('sha256');
    const chunk = (digestChunk ??= Buffer.allocUnsafe(DIGEST_CHUNK_BYTES));
    let total = 0n;
    for (;;) {
      const n = readSync(fd, chunk, 0, chunk.length, null);
      if (n === 0) break;
      total += BigInt(n);
      // Fichier allongé pendant la lecture : autres octets, inutile de lire plus loin.
      if (total > expected) return { sha: null, stamp: null };
      hash.update(chunk.subarray(0, n));
    }
    if (total !== expected) return { sha: null, stamp: null };
    const stamp = reusableStamp(before, startedAt);
    return { sha: hash.digest('hex'), stamp: stamp !== null && stamp === identityOf(fstatSync(fd, { bigint: true })) ? stamp : null };
  } catch {
    return 'unreadable';
  } finally {
    closeSync(fd);
  }
}

const WRITE_FAILURE = 'L’écriture du fichier dans l’espace a échoué (fichier encore ouvert dans un éditeur ?) ; rien n’a été enregistré. Fermez le document puis réessayez.';

/* ------------------------------------------------------------------ Copie en flux des documents (T2b, D-SD-5) */

/** Taille des blocs de la lecture et de l'écriture en flux d'un document (1 Mio). */
export const DOCUMENT_CHUNK_BYTES = 1024 * 1024;
let copyChunk: Buffer | undefined;

/**
 * Lecture et écriture d'un bloc de la copie en flux. Remplaçables par un essai seulement (disque plein simulé, relevé de
 * la mémoire à chaque bloc) ; le produit ne les change jamais.
 */
export const documentCopyIo = {
  read: (fd: number, buffer: Buffer): number => readSync(fd, buffer, 0, buffer.length, null),
  write: (fd: number, buffer: Buffer, length: number): number => writeSync(fd, buffer, 0, length),
};

/** Fichier écrit en flux dans l'espace, pas encore publié : taille et empreinte des octets écrits, calculées au passage. */
interface StagedFile {
  path: string;
  size: number;
  sha256: string;
}

/** D-288 (Doc-F, ajout) : fichier d'origine copié tel quel, avec son nom, en attente d'être gardé avec sa version. */
interface KeptOriginal extends StagedFile {
  fileName: string;
}

/** D-288 (Doc-F, relance 1) : ancre de l'original, portée par l'événement d'import (base, historique en ajout seul). */
interface OriginalAnchor {
  versionId: string;
  fileName: string;
  size: number;
  sha256: string;
}

/** Octets copiés (taille, empreinte), ou source illisible : `absent`, `unreadable`, `longer` (au-delà de `maxBytes`). */
type CopyOutcome = { size: number; sha256: string } | 'absent' | 'unreadable' | 'longer';

const NO_SPACE_CODES = new Set(['ENOSPC', 'EDQUOT']);

function systemCodeOf(e: unknown): string | undefined {
  const code = (e as { code?: unknown } | null)?.code;
  return typeof code === 'string' && code !== '' ? code : undefined;
}

/**
 * Échec d'une écriture dans l'espace pendant une copie : place insuffisante (`ENOSPC`, `EDQUOT`) dite telle quelle, avec
 * ce qui n'a pas été fait (`what`) ; autre échec : message commun d'écriture (fichier ouvert dans un éditeur ?).
 */
function copyWriteFailure(e: unknown, what: string): PosError {
  if (PosError.is(e)) return e;
  const code = systemCodeOf(e);
  if (code && NO_SPACE_CODES.has(code)) {
    return new PosError('INTERNAL', `Place insuffisante sur le disque de l’espace : ${what} ; rien n’a été remplacé. Libérez de la place, puis réessayez.`, { systemCode: code });
  }
  return new PosError('INTERNAL', WRITE_FAILURE, { message: e instanceof Error ? e.message : String(e), ...(code ? { systemCode: code } : {}) });
}

/** Retire un temporaire de la copie en flux s'il existe (jamais un fichier de la personne : nom propre à l'appel). */
function removeTemp(path: string): void {
  try {
    unlinkSync(path);
  } catch {
    /* absent ou déjà publié */
  }
}

/** Nom d'un temporaire propre à un appel, à côté de `target` (ignoré par le réalignement : `TEMP_SUFFIX`). */
const tempBeside = (target: string): string => `${target}.${randomUUID()}${TEMP_SUFFIX}`;

/**
 * Copie **en flux** de `source` vers le fichier neuf `temp` (création exclusive), par blocs de `DOCUMENT_CHUNK_BYTES`,
 * empreinte SHA-256 calculée au passage : le fichier n'est jamais chargé en mémoire, quelle que soit sa taille (D-SD-5 :
 * aucune limite de taille d'un document en usage individuel). La source est lue sur un descripteur (`READ_NONBLOCK`,
 * lien jamais suivi avec `noFollow`) : `absent` si elle n'existe pas ; `unreadable` si elle ne peut être lue jusqu'au
 * bout (droits, verrou d'un éditeur, autre chose qu'un fichier ordinaire) ou change de taille pendant la lecture
 * (éditeur qui enregistre) ; `longer` si elle dépasse `maxBytes` (lecture arrêtée là). Une écriture impossible (place
 * insuffisante, droits) lève un refus explicite (`copyWriteFailure`). Hors d'une copie réussie, `temp` est retiré.
 */
function copyToNewFile(source: string, temp: string, what: string, opts: { noFollow?: boolean; maxBytes?: number } = {}): CopyOutcome {
  let input: number;
  try {
    input = opts.noFollow ? openNoFollowSync(source, READ_NONBLOCK) : openSync(source, READ_NONBLOCK);
  } catch (e) {
    return isAbsent(e) ? 'absent' : 'unreadable';
  }
  try {
    return copyFdToNewFile(input, temp, what, opts.maxBytes === undefined ? {} : { maxBytes: opts.maxBytes });
  } finally {
    closeSync(input);
  }
}

/**
 * Corps de la copie en flux, à partir du descripteur `input` déjà ouvert sur la source (D234-IMPORT-DOCUMENT-SANS-LIEN : découpage
 * de `copyToNewFile`, qui garde l'ouverture et la fermeture ; la source choisie sous une racine est copiée sur le descripteur
 * contrôlé par `withChosenSource`). Ne ferme jamais `input` : l'appelant l'a ouvert, il le ferme. Copie **synchrone**, temporaire
 * créé en exclusif, sans borne (D-SD-5) ; `mode` : droits du temporaire créé, là où la plate-forme les applique (défaut : ceux du
 * processus, comme avant). Mêmes résultats que `copyToNewFile` ; hors d'une copie réussie, `temp` est retiré s'il a été créé ici.
 * Une copie par genre (CH-12) : la copie asynchrone est `copyFileAtomic` (`util/files.ts`) ; aucune des deux n'appelle l'autre.
 */
function copyFdToNewFile(input: number, temp: string, what: string, opts: { maxBytes?: number; mode?: number } = {}): CopyOutcome {
  let output: number | null = null;
  let created = false;
  let complete = false;
  try {
    let before: Stats;
    try {
      before = fstatSync(input);
    } catch {
      return 'unreadable';
    }
    if (!before.isFile()) return 'unreadable';
    try {
      mkdirSync(dirname(temp), { recursive: true });
      output = opts.mode === undefined ? openSync(temp, 'wx') : openSync(temp, 'wx', opts.mode);
      created = true;
    } catch (e) {
      throw copyWriteFailure(e, what);
    }
    const hash = createHash('sha256');
    const chunk = (copyChunk ??= Buffer.allocUnsafe(DOCUMENT_CHUNK_BYTES));
    let total = 0;
    for (;;) {
      let n: number;
      try {
        n = documentCopyIo.read(input, chunk);
      } catch {
        return 'unreadable';
      }
      if (n === 0) break;
      total += n;
      if (opts.maxBytes !== undefined && total > opts.maxBytes) return 'longer';
      // Fichier allongé pendant la lecture : d'autres octets que ceux annoncés, relevé à refaire une fois lisible.
      if (total > before.size) return 'unreadable';
      hash.update(chunk.subarray(0, n));
      try {
        for (let done = 0; done < n; ) done += documentCopyIo.write(output, done === 0 ? chunk : chunk.subarray(done), n - done);
      } catch (e) {
        throw copyWriteFailure(e, what);
      }
    }
    try {
      if (total !== before.size || fstatSync(input).size !== before.size) return 'unreadable';
    } catch {
      return 'unreadable';
    }
    try {
      fsyncSync(output);
      const fd = output;
      output = null;
      closeSync(fd);
    } catch (e) {
      throw copyWriteFailure(e, what);
    }
    complete = true;
    return { size: total, sha256: hash.digest('hex') };
  } finally {
    if (output !== null) {
      try {
        closeSync(output);
      } catch {
        /* le refus déjà levé prime */
      }
    }
    if (created && !complete) removeTemp(temp);
  }
}

/**
 * Publie un fichier écrit en flux comme fichier de version : jamais par-dessus un fichier existant (`CONFLICT`), puis en
 * lecture seule. En cas d'échec, l'appelant retire le temporaire (`StagedFile.path`).
 */
function publishVersionFile(staged: StagedFile, target: string): void {
  try {
    mkdirSync(dirname(target), { recursive: true });
    publishWithoutReplace(staged.path, target);
  } catch (e) {
    if (PosError.is(e) && e.code === 'CONFLICT') throw new PosError('CONFLICT', 'Un fichier de version existe déjà à cet emplacement : rien n’a été remplacé.', { target });
    throw copyWriteFailure(e, 'la version n’a pas été enregistrée');
  }
  chmodSync(target, 0o444);
}

/**
 * Remplace `target` (copie de travail) par le fichier complet `temp`, comme `writeFileAtomic` : protection en écriture
 * levée, droits de la copie gardés, renommage ; la copie reste entière jusqu'au renommage. `temp` est retiré si le
 * remplacement échoue (fichier encore ouvert dans un éditeur ?).
 */
function replaceWithFile(temp: string, target: string): void {
  try {
    if (existsSync(target)) {
      makeWritable(target);
      try {
        chmodSync(temp, statSync(target).mode & 0o7777);
      } catch {
        /* droits par défaut */
      }
    }
    renameSync(temp, target);
  } catch (e) {
    removeTemp(temp);
    throw copyWriteFailure(e, 'la copie de travail n’a pas été remplacée');
  }
}

/**
 * Copie en flux `source` vers le fichier complet `target` (copie de travail), contrôlée contre la taille et l'empreinte
 * attendues avant de remplacer quoi que ce soit : d'autres octets ne sont jamais publiés (`WORKSPACE_INVALID` par
 * `altered`). Source absente ou illisible : `missing(outcome)`.
 */
function copyCheckedTo(
  source: string,
  target: string,
  expected: { size: number; sha256: string },
  what: string,
  refuse: { missing: (outcome: 'absent' | 'unreadable') => PosError; altered: () => PosError },
): void {
  const temp = tempBeside(target);
  const copied = copyToNewFile(source, temp, what, { maxBytes: expected.size });
  if (copied === 'absent' || copied === 'unreadable') throw refuse.missing(copied);
  if (copied === 'longer' || copied.size !== expected.size || copied.sha256 !== expected.sha256) {
    removeTemp(temp);
    throw refuse.altered();
  }
  replaceWithFile(temp, target);
}

/**
 * Note d'une version dont le texte n'a pas été lu parce que le fichier dépasse la capacité de l'outil qui le lirait
 * (lecteur, adaptateur ou conversion) ; `null` pour un format qu'aucun outil ne lit ou un fichier dans la capacité.
 */
function capacityNote(fileName: string, size: number): string | null {
  if (size <= READ_TOOL_MAX_BYTES) return null;
  const ext = extname(fileName).toLowerCase();
  const read = !!readerFor(fileName) || ADAPTERS.some((a) => a.extensions.includes(ext)) || ext in CONVERTED_PIECES;
  return read ? textTooLargeNote() : null;
}

/**
 * Comparaison d'un fichier de l'espace à sa taille et à son empreinte enregistrées. `unreadable` : présent mais illisible,
 * jamais confondu avec `missing` par une décision (une copie qu'on n'a pas pu relire n'est ni remplacée ni figée).
 */
type FileCheck = 'missing' | 'unreadable' | 'same' | 'different';

/**
 * Lecture bornée d'une copie OneNote (`readBoundedFile`, lien jamais suivi). Une erreur système à l'ouverture (copie
 * verrouillée par l'éditeur, déplacée entre le contrôle et la lecture, lien symbolique : EBUSY, ENOENT, ELOOP…) devient
 * un refus propre à ce document : le relevé d'un projet le signale et continue (relecture du correctif du 2026-10-16 :
 * une erreur brute arrêtait encore tout le relevé, « Erreur interne inattendue »). Code système seul en détail.
 */
function readOneCopy(path: string): Buffer {
  try {
    return readBoundedFile(path, MAX_ONE_INPUT_BYTES, 'La copie OneNote', { noFollow: true, checkMtime: true });
  } catch (e) {
    if (PosError.is(e)) {
      // Au-delà de la capacité du lecteur OneNote (16 Mio) : une copie plus grosse prend le chemin « trop gros pour le
      // lecteur » (T2c, D-SD-14 A, `syncOne`), décidé sur sa taille relevée avant cette lecture ; elle n'arrive ici que si
      // elle a grossi entre ce relevé et la lecture. La cause est dite, rien n'est créé, le relevé suivant la prendra.
      // Taille relevée sans suivre les liens (`lstat`) : sous Windows, sans `O_NOFOLLOW`, la lecture suit un lien posé à
      // la place de la copie ; la taille de sa cible ne doit pas être dite comme celle de la copie (relecture des
      // finitions T2c). Un lien garde alors le refus d'origine, « n'est pas un fichier ordinaire ».
      let size = 0;
      try {
        const st = lstatSync(path);
        if (st.isFile()) size = st.size;
      } catch {
        /* message d'origine */
      }
      if (size > MAX_ONE_INPUT_BYTES) {
        throw new PosError(
          'CONFLICT',
          `La copie OneNote a changé pendant sa lecture : elle pèse maintenant ${Math.ceil(size / 1024 / 1024)} Mio, au-delà de la capacité du lecteur OneNote (${MAX_ONE_INPUT_BYTES / 1024 / 1024} Mio). Aucune version n’a été créée ; la copie modifiée reste sur le disque, relancez la vérification.`,
          { size, maxBytes: MAX_ONE_INPUT_BYTES },
        );
      }
      throw e;
    }
    const code = (e as { code?: unknown } | null)?.code;
    throw copyReadRefusal(true, typeof code === 'string' && code !== '' ? code : null);
  }
}

/**
 * Refus d'une copie de travail qui n'a pas pu être lue, avec son code système (`ELOOP` pour une copie remplacée par un
 * lien, D229-COPIES-SANS-LIEN, décision (A) d'ORCH) : texte OneNote d'origine, mot pour mot ; pour les autres formats,
 * même forme avec un libellé neutre qui dit quoi faire (l'ouverture recrée la copie, `pathToOpen`).
 */
function copyReadRefusal(isOne: boolean, code: string | null): PosError {
  const known = code ? ` (${code})` : '';
  return new PosError(
    'CONFLICT',
    isOne
      ? `La copie OneNote n’a pas pu être lue${known} : vérifiez qu’elle est fermée dans l’éditeur du poste et toujours à sa place, puis relancez la vérification. Aucune version n’a été créée.`
      : `La copie de travail n’a pas pu être lue${known} : un lien a pris sa place. Ouvrez le document pour recréer la copie depuis sa dernière version, puis réessayez. Aucune version n’a été créée.`,
    code ? { systemCode: code } : undefined,
  );
}

/**
 * Macros du modèle reprises dans le document produit (M3-L-9, ADR-L3-1 (a)) : information tirée des remarques du
 * contenu actif enregistrées à l'import du modèle (aucune règle nouvelle ; jamais exécutées par le produit).
 */
function macroNotices(templateNotices: string[]): string[] {
  const macros = templateNotices.filter((n) => /^Contenu actif : (Macros|Feuille de macros|Script en ligne)/.test(n)).map((n) => n.replace(/^Contenu actif : /, '').replace(/ : du code .*$/, ''));
  return macros.length ? [`Ce document contient les macros du modèle (${macros.join(' ; ')}) : Project OS ne les exécute jamais ; l’application qui ouvre le fichier peut les exécuter.`] : [];
}

/** Refus d'un fichier programme à l'import (SEC-OUVERTURE-PROGRAMMES) : rien n'est lu, copié ni enregistré. */
function refuseProgramFile(sourcePath: string): void {
  if (isProgramFile(sourcePath)) throw new PosError('VALIDATION', PROGRAM_IMPORT_REFUSAL);
}

/**
 * Retire le lien `link` lui-même, posé à la place de la copie de travail (`unlink` ne suit pas un lien, sous Windows
 * compris ; D229-COPIES-SANS-LIEN). Échec : refus d'écriture commun, rien n'est recréé.
 */
function removeLink(link: string): void {
  try {
    unlinkSync(link);
  } catch (e) {
    throw copyWriteFailure(e, 'la copie de travail n’a pas été recréée');
  }
}

/**
 * Dossier d'un document remplacé par un lien (D229-COPIES-SANS-LIEN, décisions (3) et (4) d'ORCH) : rien n'est écrit à
 * travers lui (relevé, publication d'une version, réception) ni changé (`opening` : ouverture de la copie de travail).
 */
function folderLinkRefusal(link: string, documentDir: string, opening = false, mount: MountRefusal | null = null): PosError {
  const own = link === documentDir;
  if (mount) {
    return new PosError(
      'CONFLICT',
      `${own ? 'Le dossier de ce document' : `Le dossier « ${basename(link)} » de ce document`} est un disque monté sans lettre de lecteur (ou un lien vers un tel disque) : Project OS ne peut pas vérifier où il mène et n’y a rien ${opening ? 'changé' : 'écrit'}. ${MOUNT_ADVICE}, puis réessayez.`,
      { path: link, mount: { place: mount.place, path: mount.path } },
    );
  }
  return new PosError(
    'CONFLICT',
    `${own ? 'Le dossier de ce document' : `Le dossier « ${basename(link)} » de ce document`} a été remplacé par un lien : Project OS ne le suit pas et n’y a rien ${opening ? 'changé' : 'écrit'}. Remettez ${own ? 'le dossier du document' : 'ce dossier'} à sa place, puis réessayez.`,
    { path: link },
  );
}

/** Descripteur gardé du fichier d'une version à publier, et ce qui a empêché de le protéger (`holdTemplateVersionFile`). */
interface HeldVersionFile {
  fd: number | null;
  /** Lien (fichier ou dossier du chemin) : rien protégé. */
  linked: boolean;
  /** Autre nœud à ce chemin, sans lien : rien protégé. */
  changed: boolean;
  /** Fichier à plusieurs noms (lien physique) : rien protégé. */
  named: boolean;
}

/** Historique d'un fichier de version à plusieurs noms qu'un abandon n'a pas retiré (Windows). */
const OTHER_NAME_KEPT = 'un autre nom existe : rien retiré ni changé';

/** Geste local refusé devant un lien dans les modèles : écrire (import, copie, bibliothèque), publier (pas de `chmod`) ou retirer (abandon). */
type TemplateGesture = 'write' | 'publish' | 'remove';

/**
 * Dossier ou fichier d'un modèle remplacé par un lien (D231-MODELES-SANS-LIEN, m7 de la revue de D229-COPIES-SANS-LIEN) :
 * rien n'est écrit à travers lui (import d'une version, copie, bibliothèque), protégé (publication : pas de `chmod`) ni
 * retiré (abandon d'un brouillon). Ne vaut que pour le geste local : une opération reçue n'est jamais refusée (le point fait foi).
 */
function templateLinkRefusal(link: string, root: string, gesture: TemplateGesture = 'write', mount: MountRefusal | null = null): PosError {
  const name = relative(root, link).split(sep).join('/');
  const did = gesture === 'publish' ? 'publié ni changé' : gesture === 'remove' ? 'retiré ni changé' : 'écrit';
  if (mount) {
    return new PosError(
      'CONFLICT',
      `Un dossier des modèles est un disque monté sans lettre de lecteur (ou un lien vers un tel disque) : Project OS ne peut pas vérifier où il mène et n’y a rien ${did}. ${MOUNT_ADVICE}, puis réessayez.`,
      { path: link, mount: { place: mount.place, path: mount.path } },
    );
  }
  const put = gesture === 'write' ? 'dossier ou ce fichier' : gesture === 'remove' ? 'dossier' : 'fichier ou ce dossier';
  return new PosError(
    'CONFLICT',
    `« ${name} », dans les modèles, a été remplacé par un lien : Project OS ne le suit pas et n’y a rien ${did}. Remettez ce ${put} à sa place, puis réessayez.`,
    { path: link },
  );
}

/**
 * Fichier de version de modèle qui a plus d'un nom (lien physique, `nlink` supérieur à 1 ; D231-MODELES-SANS-LIEN, relance 5) :
 * ni un lien symbolique ni un fichier remplacé, un second nom ailleurs sur le disque. Protéger, remplacer ou retirer ce nom
 * par son chemin atteindrait l'autre nom, hors de l'espace : le geste local est refusé (CONFLICT), rien n'est écrit, protégé ni retiré.
 */
function templateOtherNameRefusal(path: string, gesture: 'publish' | 'import' | 'remove'): PosError {
  const did = gesture === 'remove' ? 'n’a rien retiré ni changé' : `ne l’a ni protégé ni ${gesture === 'publish' ? 'publié' : 'importé'}`;
  return new PosError('CONFLICT', `Ce fichier a un autre nom ailleurs sur le disque (lien physique) : Project OS ${did}. Retirez l’autre nom, puis réessayez.`, { path });
}

/** Windows (ou Windows simulé par les essais, `COPY_PLACE.platform`) : un fichier en lecture seule n'y est retiré qu'en perdant l'attribut, commun à tous ses noms. */
function onWindows(): boolean {
  return (COPY_PLACE.platform ?? process.platform) === 'win32';
}

/**
 * Relevé final de la source choisie (`readChosenSource`, D-232) : le chemin (`now`, `lstat` bigint) désigne-t-il encore le nœud ouvert
 * et lu (`held`, `fstat` bigint du descripteur), et en est-il le seul nom ? `names` : un second nom ; `changed` : absent, autre chose
 * qu'un fichier ordinaire, ou autre nœud ; `same` sinon. Même nœud : même numéro ; numéro 0 (système de fichiers qui n'en donne pas) :
 * même taille et même date de modification, le recoupement d'`openNoFollowSync` sous Windows. Volume comparé hors Windows seulement
 * (sous Windows, deux API de relevé : risque de faux refus non éprouvé). Limite écrite : sous une vraie course entre processus, le
 * nombre de noms peut se lire 1 pendant le retrait d'un second nom (constaté sous Linux, ext4) ; Node n'offre ni `openat` ni lecture
 * sûre par descripteur de dossier.
 */
export function chosenNodeVerdict(held: BigIntStats, now: BigIntStats | undefined, windows: boolean): 'same' | 'names' | 'changed' {
  if (now === undefined || !now.isFile()) return 'changed';
  if (now.nlink > 1n) return 'names';
  if (!windows && now.dev !== held.dev) return 'changed';
  const sameNode = held.ino !== 0n ? now.ino === held.ino : now.size === held.size && now.mtimeNs === held.mtimeNs;
  return sameNode ? 'same' : 'changed';
}

/**
 * Raison d'un refus de la lecture contrôlée d'une source choisie (`withChosenSource`) : `tookPlace`, un lien a pris la place du
 * fichier entre la marche et l'ouverture ; `link`, le fichier est un lien ou l'un de ses dossiers est un lien ou n'est pas à sa
 * place ; `names`, le fichier a plus d'un nom ; `changed`, le chemin ne désigne plus le nœud ouvert, ou sa taille ou sa date ont
 * changé pendant l'usage.
 */
export type ChosenSourceRefusal = 'tookPlace' | 'link' | 'names' | 'changed';

/**
 * Usage du descripteur contrôlé par `withChosenSource` : `fd` est ouvert en lecture sur la source, `held` est son relevé d'avant
 * l'usage (`fstat` en `bigint`). `verify()` fait les contrôles d'après (voir `withChosenSource`, étape 6) : un usage qui publie
 * lui-même ce qu'il a lu l'appelle juste avant de publier. Dès son premier appel, qu'elle réussisse ou lève un refus, ces contrôles
 * sont tenus pour faits et ne sont jamais refaits : un usage qui attrape son refus ne garde ni ne publie rien. L'usage ne ferme
 * jamais `fd`. Il peut rendre une promesse : la suite s'enchaîne sur elle.
 */
export type ChosenSourceUse<R> = (fd: number, held: BigIntStats, verify: () => void) => R;

/** Réglages de `withChosenSource`, tous facultatifs ; sans eux, le comportement de la lecture d'un modèle (D-232). */
export interface ChosenSourceOptions<R> {
  /** Erreur de l'ouverture (autre qu'un lien) ou du premier relevé : valeur rendue à la place ; absent, l'erreur est relancée. */
  openFailure?: (e: unknown) => R;
  /** Faux pour une valeur dont rien n'a été gardé (copie qui n'a pas abouti) : elle est rendue sans les contrôles d'après. */
  afterUse?: (value: Awaited<R>) => boolean;
  /** Marche à refaire : premier élément lié du chemin, ou `null`. Défaut : la marche de la source choisie (`chosenSourceLink`). */
  walk?: (path: string) => string | null;
  /** Erreur à lever pour un refus ; `path` est l'élément lié pour `link`, le chemin lu sinon. Défaut : les textes des modèles. */
  refusal?: (why: ChosenSourceRefusal, path: string) => unknown;
}

/** Le chemin est un fichier ordinaire qui a plus d'un nom (`lstat` bigint ; ni lien symbolique ni dossier, dont `nlink` ne compte pas les noms). */
function hasOtherName(path: string): boolean {
  try {
    const st = lstatSync(path, { bigint: true, throwIfNoEntry: false });
    return st !== undefined && st.isFile() && st.nlink > 1n;
  } catch {
    return false;
  }
}

/**
 * Fichier de travail (copie anonymisée, paquet, source de l'espace) remplacé par un lien pendant l'opération : refus CONFLICT,
 * rien n'est lu à travers ni écrit. Tourné sans participe à accorder : « Le paquet… » → « du paquet… », « La copie… » → « de la copie… ».
 */
function linkTookPlace(subject: string): PosError {
  const owner = subject.startsWith('Le ') ? `du ${subject.slice(3)}` : subject.startsWith('La ') ? `de la ${subject.slice(3)}` : `de ${subject.toLowerCase()}`;
  return new PosError('CONFLICT', `Un lien a pris la place ${owner} pendant l’opération : Project OS ne le suit pas et n’a rien écrit. Réessayez.`);
}

/**
 * Source choisie par la personne, sous la racine des documents ou de l'espace, qui est un lien ou dont un dossier est un lien
 * (D231-MODELES-SANS-LIEN, relance 4, décision du propriétaire D-226 point 8) : jamais lue à travers, rien n'est écrit.
 */
function chosenSourceLink(link: string, why: 'link' | 'names' = 'link'): PosError {
  if (why === 'names') {
    return new PosError('CONFLICT', 'Le fichier choisi a un autre nom ailleurs sur le disque (lien physique) : Project OS n’a rien importé. Retirez l’autre nom ou choisissez une copie du fichier, puis réessayez.', { path: link });
  }
  return new PosError(
    'CONFLICT',
    `Le fichier choisi est un lien, ou se trouve dans un dossier qui est un lien (« ${basename(link)} ») : Project OS ne le suit pas et n’a rien importé. Choisissez le fichier à son emplacement réel.`,
    { path: link },
  );
}

/** Ferme un descripteur sans erreur (la fermeture d'une précaution ne fait jamais échouer le geste). */
function closeQuietly(fd: number): void {
  try {
    closeSync(fd);
  } catch {
    /* déjà fermé */
  }
}

/**
 * Source choisie par la personne seulement (`chosenSourceLink`, décision 9 d'ORCH de D233 : hors de la règle à deux signes, lue
 * comme avant). Les dossiers d'un document passent par `placeRefusalOf` (`util/place.ts`, verdict à deux signes).
 * Dossier `dir` sous `root` à sa place (D229-COPIES-SANS-LIEN (5), règle d'`atItsPlace` de `projectfile/shared.ts`) : sous
 * Windows, une jonction vers un chemin de volume (`\\?\Volume{…}\…`) n'est pas vue comme un lien par `lstat` de Node. Son
 * chemin réel doit être celui de `root` suivi du chemin relatif ; à la casse près sous Windows, à la casse et à la forme
 * Unicode près sous macOS (`samePlace`, D-231). Chemin réel qui ne
 * se relève pas : à sa place (jamais un faux refus).
 */
function atItsPlace(root: string, dir: string): boolean {
  let expected: string;
  let actual: string;
  try {
    expected = join(COPY_PLACE.realpath(root), relative(root, dir));
    actual = COPY_PLACE.realpath(dir);
  } catch {
    return true;
  }
  return samePlace(actual, expected, COPY_PLACE.platform ?? process.platform, dir);
}

/** Retire un fichier sans erreur ; un lien (même sans cible) est retiré lui-même, jamais rendu inscriptible (D229-COPIES-SANS-LIEN (1)). */
function removeQuietly(path: string): void {
  try {
    const st = lstatSync(path, { throwIfNoEntry: false });
    if (!st) return;
    if (!st.isSymbolicLink()) makeWritable(path);
    unlinkSync(path);
  } catch {
    /* fichier orphelin : sans conséquence sur les données */
  }
}

const normSearch = (s: string) =>
  s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase();

/* ------------------------------------------------------------------ Service */

/** Date fixe des entrées d'un paquet rendu reproductible (CH-154) : 1980-01-01 00:00, heure locale comme `dosDateTime`. */
const MINUTES_FIXED_DATE = new Date(1980, 0, 1, 0, 0, 0);

/** Réécrit un paquet ZIP rendu avec des dates d'entrées fixes (ordre et entrées stockées gardés) : deux rendus égaux à l'octet. */
function reproducibleZip(raw: Buffer): Buffer {
  const z = ZipReader.fromBytes(raw);
  const w = ZipWriter.inMemory();
  for (const e of z.entries) w.add(e.name, z.read(e), MINUTES_FIXED_DATE, { store: e.method === 0 });
  w.finish();
  return w.bytes();
}

export class DocumentService {
  /**
   * Empreintes resservies (chemin → identité réutilisable, empreinte des octets) à l'**affichage** : la fiche, la liste,
   * la recherche et la colonne « À examiner » ne relisent pas à chaque appel tous les fichiers d'un projet. Une empreinte
   * périmée (identité inchangée malgré une écriture : pas d'horloge NTFS, mise à jour différée des dates ou dates remises
   * à dessein ; hypothèses sous Windows) y fausse l'affichage : marque « intact » d'une version, état de la copie de
   * travail. Une seule décision s'y fie, sans que personne l'ait demandée : le relevé automatique d'un projet au retour
   * dans l'application (`syncOne`, mode `automatic`), qui ne relit pas une copie dont l'identité n'a pas bougé ; une
   * modification ainsi manquée n'est que différée.
   *
   * Toute autre décision relit les octets (`checkFile` sans réutilisation, ou `restoreWorkingCopy`) :
   * - usage d'un fichier : modèle (aperçu, génération, relecture, copie, export), version ouverte, prévisualisée ou
   *   exportée (`pathToOpen`, `versionFile`), version dont les valeurs sont comparées aux données ou y sont reportées
   *   (divergences, UC-28), dernière version recopiée pour recréer une copie de travail absente ;
   * - création d'une version demandée par la personne : « Relire » un document, « Vérifier les fichiers modifiés » d'un
   *   projet, copie OneNote relevée sur une telle demande ;
   * - conservation avant remplacement ou gel : génération, import d'une version, archivage ; une copie présente mais
   *   illisible y est refusée, jamais prise pour absente (le relevé la passe : elle reste sur le disque).
   * Le contrôle précède l'usage par chemin (adaptateur, lecteur, éditeur) : un intervalle résiduel subsiste entre les
   * deux, sauf pour la recréation de la copie de travail, qui écrit les octets contrôlés eux-mêmes. Hors de ce service,
   * la clôture du projet et le passage d'un document à un état « terminé » (validation) ne relèvent pas la copie de
   * travail : une modification non relevée reste sur le disque, hors des versions (point ouvert).
   *
   * Coût mesuré (2026-10-16, poste Linux d'essai, fichiers en mémoire (tmpfs) : calcul SHA-256 seul, sans instructions
   * dédiées, environ 340 Mo/s) : relire un fichier de 20 Mo prend 58 à 68 ms, contre 0,1 ms quand la mémoire est
   * admise ; « Relire » un document de 20 Mo, de même (0,3 ms avant) ; relevé d'un projet de 6 documents de 20 Mo relu
   * en entier, 357 à 370 ms (1,8 ms avant) — mesure faite sur l'ancien relevé au retour ; un clic sur « Vérifier les
   * fichiers modifiés » relit de même chaque copie et devrait coûter autant (déduit, non mesuré), processus principal
   * occupé ; le relevé automatique au retour ne relit que les copies dont l'identité a bougé ou trop récentes
   * pour être mémorisées ; archivage, environ 60 ms de plus ; recréation d'une copie, environ 50 ms de plus. Aucune
   * borne de taille d'un document (D-SD-5) : copies et versions sont lues et écrites en flux (`copyToNewFile`), jamais
   * chargées en mémoire ; le coût croît avec la taille du fichier. Limite, sans traitement propre aux
   * partages réseau : sur un lecteur réseau, chaque décision lit tout le fichier à distance (20 Mo à 100 Mbit/s :
   * environ 1,7 s, calcul non mesuré), et une vérification demandée lit ainsi toutes les copies de travail du projet.
   */
  private readonly digests = new Map<string, { stamp: string; sha: string }>();
  /** Documents dont le relevé d'un projet vient de relire la copie modifiée (voir `vouchForRelease`). */
  private readonly vouched = new Set<string>();

  constructor(private readonly s: WorkspaceSession) {}

  /** `files/documents/…` se résout sous le « Dossier des documents » de ce poste s'il est réglé (P4B), le reste dans l'espace. */
  private abs(relative: string): string {
    return resolveDocumentPath(this.s.db, this.s.info.directory, relative);
  }

  /** Chemin d'un fichier qu'on va écrire : dossier réglé injoignable = écriture refusée, jamais repliée dans l'espace. */
  private absWrite(relative: string): string {
    assertFolderWritable(this.s.db);
    return this.abs(relative);
  }

  /**
   * Compare un fichier à la taille et à l'empreinte enregistrées. Sans `reuse` (toute décision : usage, création d'une
   * version, conservation avant remplacement ou gel), les octets sont toujours relus : jamais la taille et la date
   * seules, qui ne distinguent pas une modification sur place dans le même pas d'horloge (NTFS). Avec `reuse` (affichage,
   * relevé automatique au retour), l'empreinte mémorisée est resservie tant que l'identité complète du fichier n'a pas
   * bougé et qu'elle avait été relevée sur un fichier inchangé depuis `DIGEST_REUSE.recentChangeMs`.
   */
  private checkFile(path: string, expected: { size: number; sha256: string }, reuse: boolean): FileCheck {
    const known = reuse ? this.digests.get(path) : undefined;
    if (known) {
      let st: BigIntStats | null = null;
      try {
        st = statSync(path, { bigint: true });
      } catch {
        /* fichier disparu : relu ci-dessous, donc signalé absent */
      }
      if (st?.isFile() && identityOf(st) === known.stamp) return known.sha === expected.sha256 ? 'same' : 'different';
    }
    const read = readDigest(path, Number(expected.size));
    if (typeof read === 'object' && read.sha && read.stamp) this.digests.set(path, { stamp: read.stamp, sha: read.sha });
    else this.digests.delete(path);
    if (read === 'absent') return 'missing';
    if (read === 'unreadable') return 'unreadable';
    return read.sha === expected.sha256 ? 'same' : 'different';
  }

  /**
   * Recrée la copie de travail `target` depuis le fichier de la version `r`, copié en flux et contrôlé contre sa taille et
   * son empreinte enregistrées **avant** de publier quoi que ce soit : ce sont ces octets-là, et eux seuls, qui deviennent
   * la copie (aucun intervalle entre contrôle et écriture). Absent ou illisible : `NOT_FOUND` ; autres octets :
   * `WORKSPACE_INVALID`, et rien n'est écrit.
   */
  private restoreWorkingCopy(r: VersionRow, target: string, purpose: string): void {
    const path = this.abs(r.relative_path);
    copyCheckedTo(path, target, { size: Number(r.size), sha256: r.sha256 }, `la copie de travail n’a pas été recréée`, {
      missing: (outcome) => new PosError('NOT_FOUND', `Le fichier de la version ${r.version} est ${outcome === 'absent' ? 'introuvable' : 'illisible'} ${whereMissing(this.s.db)} : ${purpose}.`, { path }),
      altered: () => new PosError('WORKSPACE_INVALID', `Le fichier de la version ${r.version} a été altéré sur le disque : il ne correspond plus à son empreinte ; ${purpose}.`, { path }),
    });
    this.setBase(r.document_id, r);
  }

  /**
   * Base de la copie de travail de ce poste (C4, §3.4) : la version dont elle vient. Table propre au poste
   * (`document_working_copies`). Avec un « Dossier des documents » réglé, la copie est commune à tous les postes qui le
   * partagent : la base n'a plus de sens par poste, la comparaison reste faite à la dernière version, comme avant.
   */
  private baseOf(documentId: string): { versionId: string; size: number; sha256: string } | null {
    if (documentsFolderOf(this.s.db) !== null) return null;
    const r = this.s.db.get<{ base_version_id: string; base_sha256: string; base_size: number }>('SELECT base_version_id, base_sha256, base_size FROM document_working_copies WHERE document_id = ?', documentId);
    return r ? { versionId: r.base_version_id, size: Number(r.base_size), sha256: r.base_sha256 } : null;
  }

  private setBase(documentId: string, v: { id: string; size: number; sha256: string }): void {
    this.s.db.run(
      `INSERT INTO document_working_copies (document_id, base_version_id, base_sha256, base_size) VALUES (?, ?, ?, ?)
       ON CONFLICT (document_id) DO UPDATE SET base_version_id = excluded.base_version_id, base_sha256 = excluded.base_sha256, base_size = excluded.base_size`,
      documentId,
      v.id,
      v.sha256,
      Number(v.size),
    );
  }

  /** Ce à quoi la copie de travail se compare : sa base si elle en a une, sinon la dernière version (comportement d'avant). */
  private copyReference(documentId: string, latest: VersionRow): { size: number; sha256: string } {
    const base = this.baseOf(documentId);
    return base ? { size: base.size, sha256: base.sha256 } : latest;
  }

  private record(projectId: string | null, entityKind: string, entityId: string, action: string, summary: string, data: Record<string, unknown> = {}): void {
    this.s.record({ projectId, entityKind, entityId, action: `documents.${action}`, data: { ...data, summary } });
  }

  /* ============================================================ Méthodes et types */

  /**
   * Version de référence d'une méthode : la dernière version en service ; si la méthode a été retirée du catalogue
   * (toutes ses versions dépréciées), la dernière version dépréciée — les projets qui l'utilisent gardent l'usage
   * complet de leurs modèles (import, adaptation, publication).
   */
  private referenceMethodVersion(methodKey: string): string | null {
    const inService = this.s.methods.latestPublished(methodKey);
    if (inService) return inService;
    return maxSemver(this.s.methods.list().filter((m) => m.key === methodKey && m.status === 'deprecated').map((m) => m.version));
  }

  private latestMethodVersion(methodKey: string): string {
    const v = this.referenceMethodVersion(methodKey);
    if (!v) throw new PosError('VALIDATION', `La méthode « ${methodKey} » n’a aucune version publiée.`);
    return v;
  }

  /** Association facultative : `null` si le modèle n'est rattaché à aucune méthode. */
  private association(t: TemplateRow): { methodKey: string; typeKey: string } | null {
    return t.method_key && t.type_key ? { methodKey: t.method_key, typeKey: t.type_key } : null;
  }

  /**
   * SM-19 (STU-5 b, ARB-E-06) : le modèle sert-il ce projet ? Par sa propre méthode, ou, hérité, par une méthode dont celle du projet
   * descend (`derived_from_key`). `null` : sans filiation, le refus d'avant. Une lecture : rien n'est copié ni effacé.
   */
  private serving(t: TemplateRow, project: { methodKey: string }): Serving | null {
    if (!t.method_key) return null;
    return templateServes({ templateMethodKey: t.method_key, projectMethodKey: project.methodKey, ancestors: t.method_key === project.methodKey ? [] : this.s.methods.ancestorsOf(project.methodKey) });
  }

  private requireAssociation(t: TemplateRow, action: string): { methodKey: string; typeKey: string } {
    const a = this.association(t);
    if (!a) {
      throw new PosError('VALIDATION', `Le modèle « ${t.name} » n’est associé à aucune méthode : associez-le à une méthode et à un type de document pour ${action}.`);
    }
    return a;
  }

  private documentType(def: MethodDefinition, typeKey: string): ObjectTypeDef {
    const type = findType(def, typeKey);
    if (!type) throw new PosError('VALIDATION', `Le type « ${typeKey} » n’existe pas dans la méthode ${def.key} ${def.version}.`);
    if (!type.traits.includes('document')) throw new PosError('VALIDATION', `Le type « ${type.label} » n’est pas un type de document (usage « document »).`);
    return type;
  }

  sources(methodKey: string, methodVersion: string | undefined, typeKey: string): SourceCatalog {
    const version = methodVersion ?? this.latestMethodVersion(methodKey);
    const def = this.s.methods.definition(methodKey, version);
    const type = this.documentType(def, typeKey);
    return { methodKey, methodVersion: version, typeKey, ...sourceCatalog(def, type) };
  }

  /**
   * CR-MODELE (point 3) : catalogue d'un modèle de compte rendu — liste fermée ; avec une réunion **déjà lue par l'API sous le
   * compte de l'appel** (`meetings.get`, au module), ses sections et les champs de son type (hors `reference`).
   */
  minutesSources(meeting: MeetingDetail | null): SourceCatalog {
    if (!meeting) return { methodKey: '', methodVersion: '', typeKey: '', ...minutesSourceCatalog() };
    const sections = meeting.minutesVersions[meeting.minutesVersions.length - 1]?.sections ?? meeting.minutesDraft?.sections ?? [];
    return { methodKey: '', methodVersion: '', typeKey: '', ...minutesSourceCatalog({ fields: this.meetingFieldDefs(meeting).fields, sections }) };
  }

  /** Champs du type de la réunion et libellé de son statut, lus dans la méthode du projet (aucun élément du projet). */
  private meetingFieldDefs(meeting: MeetingDetail): { fields: FieldDef[]; stateLabel: string | null; project: Project } {
    const project = this.s.projects.get(meeting.meeting.projectId);
    const def = this.s.projects.methodOf(project);
    const fields = findType(def, meeting.meeting.typeKey)?.fields ?? [];
    const stateLabel = findState(findWorkflow(def, meeting.meeting.typeKey), meeting.meeting.state)?.label ?? meeting.meeting.state ?? null;
    return { fields, stateLabel, project };
  }

  /** Marque déduite (C-d) : correspondances de la dernière version (brouillon s'il existe, sinon publiée). */
  private minutesMarked(t: TemplateRow, versions = this.templateVersions(t.id)): boolean {
    const latest = versions[versions.length - 1];
    return isMinutesTemplate(t.method_key, latest ? parseJson<Binding[]>(latest.bindings, []) : []);
  }

  /* ============================================================ Modèles */

  private templateRow(id: string): TemplateRow {
    const row = this.s.db.get<TemplateRow>('SELECT * FROM document_templates WHERE id = ?', id);
    if (!row) throw new PosError('NOT_FOUND', 'Modèle introuvable.', { id });
    return row;
  }

  private versionRow(id: string): TemplateVersionRow {
    const row = this.s.db.get<TemplateVersionRow>('SELECT * FROM document_template_versions WHERE id = ?', id);
    if (!row) throw new PosError('NOT_FOUND', 'Version de modèle introuvable.', { id });
    return row;
  }

  private templateVersions(templateId: string): TemplateVersionRow[] {
    return this.s.db.all<TemplateVersionRow>('SELECT * FROM document_template_versions WHERE template_id = ? ORDER BY version', templateId);
  }

  private toTemplateVersion(r: TemplateVersionRow): TemplateVersion {
    return {
      id: r.id,
      templateId: r.template_id,
      version: Number(r.version),
      status: r.status,
      fileName: r.file_name,
      relativePath: r.relative_path,
      absolutePath: this.abs(r.relative_path),
      size: Number(r.size),
      sha256: r.sha256,
      slots: parseJson<TemplateSlot[]>(r.slots, []),
      problems: parseJson<string[]>(r.problems, []),
      notices: parseJson<string[]>(r.notices, []),
      bindings: parseJson<Binding[]>(r.bindings, []),
      note: r.note,
      createdAt: r.created_at,
      createdBy: r.created_by,
      publishedAt: r.published_at,
      publishedBy: r.published_by,
      validatedMethodVersion: r.validated_method_version,
    };
  }

  private labels(methodKey: string, typeKey: string): { methodName: string | null; typeLabel: string | null } {
    if (!methodKey) return { methodName: null, typeLabel: null };
    const v = this.referenceMethodVersion(methodKey);
    if (!v) return { methodName: null, typeLabel: null };
    const def = this.s.methods.definition(methodKey, v);
    return { methodName: def.name, typeLabel: findType(def, typeKey)?.label ?? null };
  }

  private toTemplateSummary(r: TemplateRow, versions = this.templateVersions(r.id)): TemplateSummary {
    const published = versions.filter((v) => v.status === 'published').map((v) => Number(v.version));
    const draft = versions.find((v) => v.status === 'draft');
    return {
      id: r.id,
      name: r.name,
      description: r.description,
      methodKey: r.method_key || null,
      typeKey: r.type_key || null,
      ...this.labels(r.method_key, r.type_key),
      origin: r.origin ?? 'imported',
      originRef: r.origin_ref ?? null,
      scope: r.scope ?? 'private',
      shared: this.isShared(),
      catalogNotices: this.catalogNotices(r, versions),
      format: r.format as TemplateSummary['format'],
      archived: r.archived_at !== null,
      publishedVersion: published.length ? Math.max(...published) : null,
      draftVersion: draft ? Number(draft.version) : null,
      ...this.linkedDeliverables(r.id),
      updatedAt: r.updated_at,
    };
  }

  /** SM-19 : documents attendus auxquels ce modèle est rattaché (membre absent s'il n'en sert aucun). */
  private linkedDeliverables(templateId: string): { deliverables?: string[] } {
    const ids = this.s.db.all<{ deliverable_id: string }>('SELECT deliverable_id FROM document_template_links WHERE template_id = ? ORDER BY deliverable_id', templateId).map((r) => r.deliverable_id);
    return ids.length ? { deliverables: ids } : {};
  }

  /**
   * Signaux d'évolution du catalogue, sans effet sur le modèle : méthode retirée, version de méthode plus récente que
   * celle de la publication, modèle fourni retiré ou mis à jour dans la bibliothèque de l'application.
   */
  private catalogNotices(r: TemplateRow, versions: TemplateVersionRow[]): string[] {
    const out: string[] = [];
    if (r.method_key) {
      const inService = this.s.methods.latestPublished(r.method_key);
      const ref = this.referenceMethodVersion(r.method_key);
      if (!inService && ref) out.push(`Méthode ${r.method_key} retirée du catalogue (dépréciée) : le modèle reste conservé et utilisable pour les projets qui l’emploient.`);
      const lastPublished = versions.filter((v) => v.status === 'published').pop();
      if (lastPublished?.validated_method_version && ref && compareSemver(ref, lastPublished.validated_method_version) > 0) {
        out.push(`Publié pour la méthode ${r.method_key} ${lastPublished.validated_method_version} ; la version ${ref} existe : vérifiez les correspondances avant de l’utiliser avec elle.`);
      }
    }
    if (r.origin === 'library' && r.origin_ref) {
      const m = /^(\S+) v(\d+)$/.exec(r.origin_ref);
      const lib = m ? libraryTemplate(m[1]!) : undefined;
      if (m && !lib) out.push('Le modèle fourni d’origine a été retiré de la bibliothèque de l’application : votre copie est conservée telle quelle.');
      else if (m && lib && lib.version > Number(m[2])) out.push(`Une version plus récente du modèle fourni existe (v${lib.version}) : votre copie n’est pas modifiée ; ajoutez la nouvelle si vous le souhaitez.`);
    }
    return out;
  }

  listTemplates(
    opts: { methodKey?: string | undefined; includeArchived?: boolean | undefined; association?: 'all' | 'none' | 'associated' | undefined; scope?: TemplateScope | undefined; projectId?: string | undefined } = {},
  ): TemplateSummary[] {
    if (opts.projectId) return this.templatesServing(opts.projectId, opts);
    return this.s.db
      .all<TemplateRow>('SELECT * FROM document_templates ORDER BY name COLLATE NOCASE, created_at')
      .filter((r) => (!opts.methodKey || r.method_key === opts.methodKey) && (opts.includeArchived || r.archived_at === null))
      .filter((r) => !opts.association || opts.association === 'all' || (opts.association === 'none' ? !r.method_key : !!r.method_key))
      .filter((r) => !opts.scope || (r.scope ?? 'private') === opts.scope)
      .map((r) => this.toTemplateSummary(r));
  }

  /** SM-19 : les modèles qui servent un projet : ceux de sa méthode, puis ceux de ses méthodes d'origine (modèle hérité, ARB-E-06). */
  private templatesServing(projectId: string, opts: { includeArchived?: boolean | undefined; scope?: TemplateScope | undefined }): TemplateSummary[] {
    const project = this.s.projects.get(projectId);
    const own: TemplateSummary[] = [];
    const inherited: TemplateSummary[] = [];
    for (const r of this.s.db.all<TemplateRow>('SELECT * FROM document_templates ORDER BY name COLLATE NOCASE, created_at')) {
      if (!opts.includeArchived && r.archived_at !== null) continue;
      if (opts.scope && (r.scope ?? 'private') !== opts.scope) continue;
      const serving = this.serving(r, project);
      if (!serving) continue;
      const summary = this.toTemplateSummary(r);
      if (serving.kind === 'own') own.push(summary);
      else inherited.push({ ...summary, inheritedFrom: { key: serving.originKey, name: summary.methodName } });
    }
    return [...own, ...inherited];
  }

  /**
   * SM-19 (ARB-R-16) : rattache un modèle à un document attendu d'une méthode, ou retire le lien (`templateId` nul). Le lien est tenu
   * ici, jamais dans la définition. La clé de méthode et la sorte doivent concorder. Ni modèle copié, ni modèle effacé.
   */
  setDeliverableTemplate(p: { methodKey: string; deliverableId: string; templateId: string | null }): { methodKey: string; deliverableId: string; templateId: string | null } {
    const typeKey = this.deliverableTypeKey(p.methodKey, p.deliverableId);
    if (typeKey === null) throw new PosError('VALIDATION', 'Ce document attendu n’existe pas dans cette méthode.');
    this.inOneInstant(() => {
      const before = this.s.db.get<{ template_id: string }>('SELECT template_id FROM document_template_links WHERE method_key = ? AND deliverable_id = ?', p.methodKey, p.deliverableId);
      if (p.templateId === null) {
        if (!before) return;
        this.s.db.run('DELETE FROM document_template_links WHERE method_key = ? AND deliverable_id = ?', p.methodKey, p.deliverableId);
        this.record(null, TEMPLATE_ENTITY, before.template_id, 'template_unlinked', 'Modèle retiré d’un document attendu', { methodKey: p.methodKey, deliverableId: p.deliverableId });
        return;
      }
      const t = this.templateRow(p.templateId);
      if (t.archived_at) throw new PosError('IMMUTABLE', 'Ce modèle est archivé : désarchivez-le pour l’utiliser de nouveau.');
      const a = this.requireAssociation(t, 'le rattacher à un document attendu');
      if (a.methodKey !== p.methodKey) throw new PosError('VALIDATION', 'Ce modèle est associé à une autre méthode que ce document attendu.');
      if (a.typeKey !== typeKey) throw new PosError('VALIDATION', 'Ce modèle est associé à une autre sorte de document que ce document attendu.');
      if (before?.template_id === t.id) return;
      this.s.db.run(
        `INSERT INTO document_template_links (method_key, deliverable_id, template_id, linked_at, linked_by) VALUES (?, ?, ?, ?, ?)
         ON CONFLICT (method_key, deliverable_id) DO UPDATE SET template_id = excluded.template_id, linked_at = excluded.linked_at, linked_by = excluded.linked_by`,
        p.methodKey,
        p.deliverableId,
        t.id,
        this.s.now(),
        this.s.actor.name,
      );
      this.record(null, TEMPLATE_ENTITY, t.id, 'template_linked', `Modèle « ${t.name} » rattaché à un document attendu`, { methodKey: p.methodKey, deliverableId: p.deliverableId });
    });
    return { methodKey: p.methodKey, deliverableId: p.deliverableId, templateId: p.templateId };
  }

  /** Sorte d'un document attendu, lue dans la version la plus récente (brouillon compris) qui le porte ; `null` s'il n'existe nulle part. */
  private deliverableTypeKey(methodKey: string, deliverableId: string): string | null {
    const versions = this.s.methods.list({ includeDrafts: true }).filter((m) => m.key === methodKey);
    for (const v of [...versions].reverse()) {
      const found = (this.s.methods.get(methodKey, v.version).definition.deliverables ?? []).find((d) => d.id === deliverableId);
      if (found) return found.typeKey;
    }
    return null;
  }

  getTemplate(templateId: string): TemplateDetail {
    const r = this.templateRow(templateId);
    const versions = this.templateVersions(r.id);
    return { ...this.toTemplateSummary(r, versions), versions: versions.map((v) => this.toTemplateVersion(v)) };
  }

  /**
   * Copie un fichier modèle dans l'espace (inspection préalable ; le fichier source n'est jamais modifié). Avec
   * `anonymize`, la copie conservée est débarrassée des métadonnées identifiantes (retirées : `removed`).
   *
   * Relance 3 : la source est lue **une seule fois** (tampon) ; ces octets sont écrits dans un dossier de travail privé du
   * système (jamais dans `files/documents/modeles/<id>/`), inspectés là (contrôle du contenu actif EC-31 compris), puis
   * anonymisés à partir de cette copie privée (relue sans suivre de lien). Inspection, taille, empreinte et octets rangés
   * viennent donc de la même lecture, jamais d'une relecture par chemin de la source ou de la cible, qu'un lien ou une autre
   * écriture aurait pu changer. Source de l'espace (`expected`, copie d'un modèle) : lue sans suivre de lien et refusée si son
   * empreinte diffère de celle de sa ligne (CONFLICT, rien n'est écrit) ; source choisie par la personne : le chemin choisi est suivi.
   * Asynchrone : le dossier de travail est retiré par le contrat commun (`runInWorkDirectory`, reprises comprises).
   */
  private async storeTemplateFile(
    sourcePath: string,
    templateId: string,
    version: number,
    opts: {
      anonymize?: boolean | undefined;
      fileName?: string;
      acceptActiveContent?: boolean | undefined;
      privateSource?: boolean;
      /** Source de l'espace : numéro et empreinte de la ligne qui la décrit. */
      expected?: { sha256: string; version: number };
      /** Dernier contrôle de l'appelant, juste avant l'écriture (l'état a pu changer pendant l'attente du dossier de travail). */
      beforeWrite?: () => void;
    } = {},
  ) {
    const adapter = adapterFor(opts.fileName ?? sourcePath);
    // Chemin normalisé une seule fois (`..` résolus sans toucher au disque) : la marche, la taille et la lecture portent sur le même
    // chemin ; « lien/../x » ne se lit plus à travers le lien, que la marche ne voyait pas.
    const chosenPath = resolve(sourcePath);
    // Source choisie sous la racine des documents ou de l'espace : un lien (fichier ou dossier) est refusé avant toute lecture, rien n'est écrit.
    // D234-IMPORT-DOCUMENT-SANS-LIEN : « sous une racine » par le texte ou par le chemin réel du dossier parent (`chosenRootPlace`) ;
    // la marche et la lecture portent sur le chemin contrôlé.
    const chosen = !opts.privateSource && !opts.expected;
    const place = chosen ? this.chosenRootPlace(chosenPath) : null;
    if (place) {
      const link = this.chosenSourceLink(place.controlled);
      if (link !== null) throw chosenSourceLink(link);
    }
    const sourceSize = fileSize(chosenPath);
    const fileName = opts.fileName ?? safeFileName(basename(sourcePath), `modele${adapter.extensions[0]}`);
    const relativePath = `files/documents/modeles/${templateId}/v${version}-${fileName}`;
    const target = this.absWrite(relativePath);
    // D231-MODELES-SANS-LIEN (1) : dossiers du chemin et fichier de la version vus par `lstat` et à leur place, avant toute écriture.
    this.assertTemplatePathInPlace(relativePath);
    const limit = Math.max(MAX_DOCUMENT_BYTES, sourceSize * 2);
    // Lecture unique de la source.
    let source: Buffer;
    if (opts.privateSource) source = this.readNoFollow(chosenPath, limit, 'Le paquet du modèle');
    else if (opts.expected) {
      source = this.readNoFollow(chosenPath, limit, 'Le fichier du modèle');
      if (sha256(source) !== opts.expected.sha256) {
        throw new PosError('CONFLICT', `Le fichier du modèle (version ${opts.expected.version}) a été remplacé pendant la copie : il ne correspond plus à la version enregistrée. Project OS n’a rien écrit. Réessayez.`);
      }
    } else source = place ? this.readChosenSource(place.controlled, limit) : this.readNoFollow(chosenPath, limit, 'Le fichier', false);
    const ext = extname(fileName);
    const { removed, inspection, content } = await this.inPrivateDirectory(async (dir) => {
      // Même nom que la source (les messages d'inspection le citent), dans un sous-dossier : jamais confondue avec la copie de travail.
      mkdirSync(join(dir, 'source'));
      const copy = join(dir, 'source', basename(sourcePath));
      writeFileSync(copy, source);
      const before = adapter.inspect(copy);
      // Écart EC-31 : un contenu actif (jamais exécuté ici) n'entre dans l'espace que sur confirmation explicite.
      if (before.activeContent.length > 0 && !opts.acceptActiveContent) {
        throw new PosError(
          'VALIDATION',
          `Ce fichier contient du contenu actif (${before.activeContent.join(' ; ')}) : confirmez que vous en connaissez l’origine pour l’importer.`,
          { activeContent: before.activeContent },
        );
      }
      if (!opts.anonymize) return { removed: [] as string[], inspection: before, content: source };
      const temp = join(dir, `copie${ext}`);
      const out = adapter.anonymizedCopy(copy, temp);
      // Relevé avant l'inspection (qui suivrait un lien), relecture sans suivre de lien ensuite : un lien posé à la place de la
      // copie est refusé (CONFLICT), jamais inspecté ni lu.
      if (lstatSync(temp).isSymbolicLink()) throw linkTookPlace('La copie anonymisée');
      const inspected = adapter.inspect(temp);
      return { removed: out, inspection: inspected, content: this.readNoFollow(temp, limit, 'La copie anonymisée') };
    });
    // L'attente du dossier de travail a pu laisser changer le dossier ou l'état du modèle : derniers contrôles, puis écriture sans attente.
    this.assertTemplatePathInPlace(relativePath);
    opts.beforeWrite?.();
    // Une cible déjà présente qui a plus d'un nom (lien physique) serait remise en écriture par son chemin : le fichier visé, hors
    // de l'espace, changerait de mode. Refus avant toute écriture.
    if (hasOtherName(target)) throw templateOtherNameRefusal(target, 'import');
    writeFileAtomic(target, content, { readOnly: false, replaceReadOnly: true, failure: WRITE_FAILURE });
    return { adapter, inspection, fileName, relativePath, size: content.length, sha: sha256(content), removed };
  }

  /**
   * Exécute `task` dans un dossier de travail privé du système (jamais dans l'espace) : créé ici, retiré par le contrat
   * commun (`runInWorkDirectory` de `util/files.ts`, reprises bornées sur les refus passagers). Un reste après un succès est
   * tracé au journal du poste (un import n'a aucun canal vers l'écran) ; après une erreur, le contrat joint l'avertissement au message.
   * `work` : genre du travail, qui choisit le préfixe du dossier et le texte de l'avertissement ; `'import'` pour la copie contrôlée
   * d'un document importé (`withChosenSourceCopy`, D234-IMPORT-DOCUMENT-SANS-LIEN), sinon un modèle, comme avant.
   */
  private async inPrivateDirectory<T>(task: (directory: string) => Promise<T>, work: 'modele' | 'import' = 'modele'): Promise<T> {
    const { value, leftover } = await runInWorkDirectory(
      mkdtempSync(join(tmpdir(), work === 'import' ? 'project-os-import-document-' : 'project-os-modele-')),
      task,
      (directory) =>
        work === 'import'
          ? `[documents:nettoyage] Le dossier de travail temporaire de l’import n’a pas pu être supprimé : il contient une copie du fichier importé, supprimez-le (${directory}).`
          : `[documents:nettoyage] Le dossier de travail temporaire du modèle n’a pas pu être supprimé : il contient une copie du modèle, supprimez-le (${directory}).`,
    );
    if (leftover) console.warn(leftover);
    return value;
  }

  /**
   * Relit un fichier de l'import, par défaut sans suivre de lien : un lien posé à sa place est refusé (CONFLICT), jamais lu
   * (`noFollow` faux : source choisie hors des racines de l'espace, le chemin choisi est suivi). Un fichier qui change
   * pendant la lecture est dit comme tel, dans les termes de l'import (le message de `readBoundedFile` parle d'aperçu).
   */
  private readNoFollow(path: string, max: number, subject: string, noFollow = true): Buffer {
    try {
      return readBoundedFile(path, max, subject, noFollow ? { noFollow: true } : {});
    } catch (e) {
      if (noFollow && (e as NodeJS.ErrnoException).code === 'ELOOP') throw linkTookPlace(subject);
      if (PosError.is(e) && e.code === 'UNSUPPORTED' && e.message.includes('a changé pendant la lecture')) {
        throw new PosError('UNSUPPORTED', `${subject} a changé pendant la lecture : rien n’a été importé. Réessayez.`);
      }
      throw e;
    }
  }

  /**
   * Lit la source choisie d'un modèle sous la racine des documents ou de l'espace (chemin contrôlé, `chosenRootPlace`), dans la limite
   * de `max` octets : toute la suite de contrôles est celle de `withChosenSource` (ouverture sans suivre de lien, nombre de noms,
   * marche et relevé avant la lecture, puis après) ; les octets sont lus **sur le descripteur contrôlé** (`readBoundedFd`), jamais
   * par une seconde ouverture du chemin (D-232). Mêmes refus et mêmes textes qu'avant ; depuis D234-IMPORT-DOCUMENT-SANS-LIEN,
   * certains arrivent avant la lecture au lieu d'après. Une erreur d'ouverture autre qu'un lien reste relancée telle quelle.
   */
  private readChosenSource(chosenPath: string, max: number): Buffer {
    return this.withChosenSource(chosenPath, (fd) => {
      try {
        return readBoundedFd(fd, max, 'Le fichier');
      } catch (e) {
        if (PosError.is(e) && e.code === 'UNSUPPORTED' && e.message.includes('a changé pendant la lecture')) {
          throw new PosError('UNSUPPORTED', 'Le fichier a changé pendant la lecture : rien n’a été importé. Réessayez.');
        }
        throw e;
      }
    });
  }

  /**
   * **La seule suite de lecture contrôlée d'une source choisie** sous la racine des documents ou le dossier de l'espace (CH-12, ligne
   * `TECH.lecture-source-choisie` ; D-232, D234-IMPORT-DOCUMENT-SANS-LIEN) : un modèle (`readChosenSource`), un document
   * (`stageChosenSource`), le changement du dossier des documents (`D234-CHANGEMENT-DOSSIER`, étape b). `chosenPath` est le chemin
   * contrôlé (normalisé ; `chosenRootPlace`). La **première marche** reste chez l'appelant, avant toute ouverture. Dans cet ordre :
   * 1. ouverture sans suivre de lien (`openNoFollowSync`) ; un lien posé à la place du fichier : refus `tookPlace` ; autre erreur à
   *    l'ouverture ou au premier relevé : `opts.openFailure(e)` s'il est donné, sinon relancée ;
   * 2. `held`, relevé du descripteur (`fstat` en `bigint`) ; fichier à plus d'un nom : refus `names` (un second nom peut viser un
   *    fichier hors de l'espace, que ni la marche ni l'ouverture sans suivi ne voient) ;
   * 3. **avant tout usage** : marche refaite (refus `link` : un dossier du chemin devenu un lien entre la première marche et
   *    l'ouverture), puis relevé du chemin (`chosenNodeVerdict` : il désigne ce même nœud et en est le seul nom ; sinon refus `names`
   *    ou `changed`). Aucun octet du nœud ouvert n'est lu ni écrit nulle part avant ce verdict ;
   * 4. `use(fd, held, verify)` : l'usage lit **sur ce descripteur**, jamais par une seconde ouverture du chemin ; `verify()` fait les
   *    contrôles de l'étape 6 (usage qui publie lui-même, juste avant de publier). Dès qu'elle a été appelée, **qu'elle ait réussi ou
   *    levé un refus**, ces contrôles sont tenus pour faits : ils ne sont jamais refaits, ni par un second appel (sans effet), ni à
   *    la sortie. Un usage qui attrape le refus de `verify()` ne doit donc rien garder ni publier : la valeur qu'il rend est rendue
   *    telle quelle, sans second refus (décision d'ORCH, D-234 : « faits une fois, jamais refaits ») ;
   * 5. si `opts.afterUse` rend faux pour la valeur rendue, elle est rendue sans les contrôles d'après (rien n'a été gardé) ;
   * 6. sinon, si `verify()` n'a pas été appelée par l'usage : relevé du descripteur (plus d'un nom : refus `names` ; taille ou date de
   *    modification autres que `held` : refus `changed`), marche refaite, relevé du chemin (`chosenNodeVerdict`), marche refaite
   *    encore (un lien remis après la marche précédente). Seul le relevé du chemin dit que le nœud lu est celui du chemin choisi ;
   * 7. fermeture du descripteur, dans tous les cas. Si `use` rend une promesse, les étapes 5 à 7 s'enchaînent sur elle : la même
   *    suite, synchrone ou non.
   * Contrat de l'appelant : les refus et les erreurs des étapes 1 à 3, et toute erreur levée par `use` avant de rendre sa promesse,
   * sont **levés directement** par l'appel, même quand `use` rend une promesse ; seuls ceux des étapes 4 (après le premier `await`)
   * à 6 arrivent par la promesse rendue. Un appelant asynchrone écrit donc `try { await this.withChosenSource(…) } catch …`, jamais
   * `this.withChosenSource(…).catch(…)` seul. `walk` ne rend qu'un chemin (le premier élément lié) ou `null` : la cause précise d'un
   * refus de marche (lien, dossier hors de sa place, autre règle de l'appelant) reste chez l'appelant, qui peut la garder dans sa
   * propre fonction de marche ; `refusal` ne reçoit que `link` et ce chemin.
   * Hors de la règle du disque sans lettre (décision du propriétaire, section D-226, point 17 (d)) : la marche par défaut est celle
   * de la source choisie (`chosenSourceLink`, chemin réel illisible = « à sa place »), jamais `copyLink` ni `refusalOf`.
   * Sous Windows, le volume n'est pas comparé entre le relevé du chemin et celui du descripteur (deux API, risque de faux refus non
   * éprouvé) ; le numéro, si, ou à défaut (numéro 0) la taille et la date. Limites : sous une vraie course entre processus, le nombre
   * de noms peut se lire 1 pendant le retrait d'un second nom (constaté sous Linux, ext4, D-232), et un autre programme du poste peut
   * échanger très vite un dossier du chemin entre la marche d'avant l'usage et l'usage : Node n'offre ni `openat` ni lecture par
   * descripteur de dossier, ces courses sont fermées par les relevés, pas supprimées ; un échange suivi d'un retour du nœud
   * d'origine avant le relevé final ne change pas ce qui est lu (le nœud ouvert, sous la racine) ; au numéro 0, un relevé en retard
   * (cache d'un volume réseau) peut donner un refus « Réessayez », hypothèse non éprouvée. Faux refus possibles d'un cas sain : un
   * nom court 8.3 dans le chemin contrôlé (`atItsPlace` compare la forme longue à la forme courte) ; sous Windows, un fichier en
   * cours d'enregistrement, où l'ouverture émulée lève le refus `tookPlace` après deux écarts de taille ou de date. Rien de cela
   * n'est éprouvé sous Windows avant la troisième recette.
   */
  private withChosenSource<R>(chosenPath: string, use: ChosenSourceUse<R>, opts: ChosenSourceOptions<R> = {}): R {
    const walk = opts.walk ?? ((path: string): string | null => this.chosenSourceLink(path));
    const refusal = (why: ChosenSourceRefusal, path = chosenPath): unknown => {
      if (opts.refusal) return opts.refusal(why, path);
      if (why === 'tookPlace') return linkTookPlace('Le fichier');
      if (why === 'changed') return new PosError('UNSUPPORTED', 'Le fichier a changé pendant la lecture : rien n’a été importé. Réessayez.');
      return chosenSourceLink(path, why);
    };
    let fd: number;
    try {
      fd = openNoFollowSync(chosenPath, READ_NONBLOCK);
    } catch (e) {
      if ((e as NodeJS.ErrnoException).code === 'ELOOP') throw refusal('tookPlace');
      if (opts.openFailure) return opts.openFailure(e);
      throw e;
    }
    let pending = false;
    try {
      let held: BigIntStats;
      try {
        held = fstatSync(fd, { bigint: true });
      } catch (e) {
        if (opts.openFailure) return opts.openFailure(e);
        throw e;
      }
      if (held.isFile() && held.nlink > 1n) throw refusal('names');
      // Un seul nom sur le descripteur ne prouve pas que ce nom est le chemin choisi (second nom d'un fichier hors de l'espace dont le
      // nom de l'espace est retiré juste après l'ouverture), ni que les dossiers du chemin sont restés à leur place (dossier remplacé
      // par un lien entre la marche de l'appelant et l'ouverture) : marche refaite, puis relevé du chemin.
      const placed = (): void => {
        const moved = walk(chosenPath);
        if (moved !== null) throw refusal('link', moved);
        const verdict = chosenNodeVerdict(held, lstatSync(chosenPath, { bigint: true, throwIfNoEntry: false }), onWindows());
        if (verdict !== 'same') throw refusal(verdict);
      };
      placed();
      // Contrôles d'après : tenus pour faits dès leur premier appel, qu'ils passent ou qu'ils lèvent (jamais refaits).
      let verified = false;
      const verify = (): void => {
        if (verified) return;
        verified = true;
        const now = fstatSync(fd, { bigint: true });
        if (now.nlink > 1n) throw refusal('names');
        if (now.size !== held.size || now.mtimeNs !== held.mtimeNs) throw refusal('changed');
        placed();
        const movedAfter = walk(chosenPath);
        if (movedAfter !== null) throw refusal('link', movedAfter);
      };
      const finish = (value: Awaited<R>): Awaited<R> => {
        if (!opts.afterUse || opts.afterUse(value)) verify();
        return value;
      };
      const result = use(fd, held, verify);
      if (typeof (result as { then?: unknown } | null | undefined)?.then === 'function') {
        pending = true;
        return Promise.resolve(result).then(finish).finally(() => closeQuietly(fd)) as R;
      }
      return finish(result as Awaited<R>) as R;
    } finally {
      if (!pending) closeQuietly(fd);
    }
  }

  /**
   * Copie contrôlée d'un document choisi sous une racine (ligne `UC26.import-document-sans-lien`) : `withChosenSource` sur le chemin
   * contrôlé, puis copie **en flux sur le descripteur contrôlé** vers le fichier neuf `temp` (`copyFdToNewFile`, sans borne, D-SD-5 ;
   * temporaire créé en exclusif, droits 0o600 là où la plate-forme les applique). Aucun octet n'est écrit avant le verdict d'avant
   * l'usage. Ouverture impossible (absent, droits, verrou) : `absent` ou `unreadable`, comme `copyToNewFile`, jamais une erreur
   * brute. Un refus d'après la copie (second nom, fichier changé, dossier devenu un lien) retire le temporaire avant d'être levé.
   */
  private stageChosenSource(controlled: string, temp: string, what: string): CopyOutcome {
    let staged = false;
    try {
      return this.withChosenSource<CopyOutcome>(
        controlled,
        (fd) => {
          const copied = copyFdToNewFile(fd, temp, what, { mode: 0o600 });
          staged = typeof copied === 'object';
          return copied;
        },
        { openFailure: (e) => (isAbsent(e) ? 'absent' : 'unreadable'), afterUse: (copied) => typeof copied === 'object' },
      );
    } catch (e) {
      if (staged) removeTemp(temp);
      throw e;
    }
  }

  /**
   * **La seule suite de l'import d'un document choisi sous une racine** (`importedContent`, `withChosenSourceCopy`) : chemin normalisé
   * une fois ; hors des racines (`chosenRootPlace`), `null` : l'appelant garde le chemin d'avant, rien ne change ; sinon marche du
   * chemin contrôlé (un lien : refus avant toute ouverture), taille relevée si `sized` (`fileSize` : absent ou autre chose qu'un
   * fichier), puis copie contrôlée vers `temp()` (`stageChosenSource`). `temp` n'est calculé que sous une racine. Copie qui n'aboutit
   * pas (absent, ouverture impossible, taille changée pendant la copie) : `NOT_FOUND` « Fichier introuvable ou illisible. ».
   */
  private stageChosenImport(sourcePath: string, temp: () => string, sized: boolean): StagedFile | null {
    const place = this.chosenRootPlace(resolve(sourcePath));
    if (place === null) return null;
    const link = this.chosenSourceLink(place.controlled);
    if (link !== null) throw chosenSourceLink(link);
    if (sized) fileSize(place.controlled);
    const path = temp();
    const copied = this.stageChosenSource(place.controlled, path, 'le document n’a pas été importé');
    if (typeof copied !== 'object') throw new PosError('NOT_FOUND', 'Fichier introuvable ou illisible.', { path: sourcePath });
    return { path, ...copied };
  }

  /**
   * Chaînes qui lisent la source d'un document **avant** le service (ancien format converti, publication, OneNote de 16 Mio au
   * plus ; gestionnaires `documents.importFile` et `documents.importVersion`) : hors des racines, `task(sourcePath)`, comme avant ;
   * sous une racine, la source est d'abord copiée, contrôlée (`stageChosenImport`), dans un dossier de travail privé du système, sous
   * le même nom, et `task` ne reçoit que cette copie, retirée ensuite avec son dossier. Un refus ou une copie qui n'aboutit pas ne
   * sont jamais suivis d'un second essai par le chemin choisi : le convertisseur et le lecteur ne sont pas lancés. Limites : sous
   * une racine, une copie de plus, synchrone, dans le processus principal ; une publication plus grosse que la capacité de sa
   * lecture (`READ_TOOL_MAX_BYTES`) est copiée deux fois (copie privée, puis temporaire du service). Les modèles importés dans un
   * ancien format passent aussi par ici (`documents.importTemplate`, `documents.importTemplateVersion`), ainsi que l'inspection d'un
   * fichier avant l'import d'un modèle (`documents.inspectFile`, tous formats) : D235-MODELE-ANCIEN-FORMAT.
   */
  async withChosenSourceCopy<T>(sourcePath: string, task: (path: string) => T | Promise<T>): Promise<T> {
    if (!this.isUnderWorkspaceRoots(sourcePath)) return task(sourcePath);
    return this.inPrivateDirectory(async (directory) => {
      const copy = join(directory, basename(sourcePath));
      // La source n'est plus sous une racine (dossier déplacé entre les deux relevés) : rien n'a été copié, rien n'est lu.
      if (this.stageChosenImport(sourcePath, () => copy, true) === null) throw new PosError('NOT_FOUND', 'Fichier introuvable ou illisible.', { path: sourcePath });
      return task(copy);
    }, 'import');
  }

  /** Racines de l'espace : celle des documents (dossier réglé ou `files/documents`) et le dossier de l'espace lui-même. */
  private workspaceRoots(): string[] {
    return [this.abs('files/documents'), this.s.info.directory];
  }

  /** Le chemin choisi est sous l'une des racines de l'espace, par le texte ou par le chemin réel (`chosenRootPlace`). */
  private isUnderWorkspaceRoots(path: string): boolean {
    return this.chosenRootPlace(path) !== null;
  }

  /**
   * Place d'un fichier choisi sous une racine de l'espace (ligne `TECH.lecture-source-choisie`, D234-IMPORT-DOCUMENT-SANS-LIEN) :
   * la racine, et le chemin **contrôlé**, celui que l'appelant marche, ouvre et relève ; `null` hors des racines.
   * - Par le texte d'abord (chemins normalisés, sans toucher au disque) : le chemin contrôlé est le chemin choisi.
   * - Sinon par le chemin réel (`COPY_PLACE.realpath`) du dossier parent, comparé au chemin réel de chaque racine, à la casse près
   *   sous Windows, à la casse et à la forme Unicode près sous macOS (`samePlace`) : le même dossier atteint par une autre écriture
   *   (dossier réglé par un lien et fichier choisi par le chemin réel, lien hors de la racine qui mène sous elle, nom court) est
   *   tenu pour « sous la racine ». Le chemin contrôlé est alors la racine suivie du chemin relatif réel et du nom du fichier.
   * - Si le dossier parent ne se relève pas sous une racine, la même comparaison est refaite pour chaque dossier au-dessus de lui :
   *   le premier dont le chemin réel est sous une racine donne le chemin contrôlé, suivi des éléments restants du chemin choisi,
   *   tels qu'écrits. Un dossier lié vers l'extérieur, sous une racine atteinte par son chemin réel, reste ainsi dans le chemin
   *   contrôlé, où la marche le refuse.
   * Le dernier élément (le fichier lui-même) n'est jamais résolu : un lien final reste refusé par la marche. Chemin réel illisible :
   * seul le texte compte pour ce dossier. Les liens situés hors des racines restent hors de la règle (le choix de la personne).
   * Limite : ce que le chemin réel n'unifie pas reste « hors de la racine » (sous Windows, peut-être une lettre de lecteur contre
   * un chemin de partage `\\serveur\partage`, ou un lien DFS : non éprouvé).
   */
  private chosenRootPlace(path: string): { root: string; controlled: string } | null {
    const chosen = resolve(path);
    const roots = this.workspaceRoots().map((root) => resolve(root));
    for (const root of roots) {
      const rel = relative(root, chosen);
      if (rel !== '' && rel !== '..' && !rel.startsWith(`..${sep}`) && !isAbsolute(rel)) return { root, controlled: chosen };
    }
    const platform = COPY_PLACE.platform ?? process.platform;
    /** Éléments du chemin réel de `dir`, ou `null` s'il ne se relève pas. */
    const realParts = (dir: string): string[] | null => {
      try {
        const real = COPY_PLACE.realpath(dir);
        return (real.length > 1 && real.endsWith(sep) ? real.slice(0, -1) : real).split(sep);
      } catch {
        return null;
      }
    };
    const realRoots = roots.map((root) => ({ root, parts: realParts(root) }));
    const rest = [basename(chosen)];
    for (let dir = dirname(chosen); ; ) {
      const parts = realParts(dir);
      if (parts) {
        for (const { root, parts: base } of realRoots) {
          if (base && base.length <= parts.length && base.every((part, i) => samePlace(parts[i]!, part, platform))) {
            return { root, controlled: join(root, ...parts.slice(base.length), ...rest) };
          }
        }
      }
      const above = dirname(dir);
      if (above === dir) return null;
      rest.unshift(basename(dir));
      dir = above;
    }
  }

  /**
   * Premier lien sur le chemin choisi, du fichier lui-même aux dossiers sous chaque racine de l'espace où il se trouve
   * (`lstat` de chaque élément, comme `copyLink`, qui ne couvre que la racine des documents ; chaque dossier doit en plus
   * être à sa place, `atItsPlace`, jonction que Node ne voit pas comme un lien) ; `null` sinon. La racine elle-même n'est pas
   * relevée (un dossier réglé peut être un lien ou une jonction, choix de la personne).
   */
  private chosenSourceLink(path: string): string | null {
    for (const root of this.workspaceRoots().map((r) => resolve(r))) {
      const rel = relative(root, resolve(path));
      if (rel === '' || rel === '..' || rel.startsWith(`..${sep}`) || isAbsolute(rel)) continue;
      let cur = root;
      for (const part of rel.split(sep)) {
        cur = join(cur, part);
        let st: Stats;
        try {
          st = lstatSync(cur);
        } catch {
          break; // absent ou illisible : la lecture le dira
        }
        if (st.isSymbolicLink() || (st.isDirectory() && !atItsPlace(root, cur))) return cur;
        if (!st.isDirectory()) break;
      }
    }
    return null;
  }

  private insertTemplate(p: {
    id: string;
    name: string;
    description: string;
    methodKey: string | null;
    typeKey: string | null;
    format: string;
    origin: TemplateOrigin;
    originRef: string | null;
    scope?: TemplateScope;
  }): void {
    const now = this.s.now();
    const who = this.s.actor.name;
    this.s.db.run(
      `INSERT INTO document_templates (id, name, description, method_key, type_key, format, archived_at, origin, origin_ref, scope, created_at, created_by, updated_at, updated_by)
       VALUES (?, ?, ?, ?, ?, ?, NULL, ?, ?, ?, ?, ?, ?, ?)`,
      p.id, p.name, p.description, p.methodKey ?? '', p.typeKey ?? '', p.format, p.origin, p.originRef, p.scope ?? 'private', now, who, now, who,
    );
  }

  /** Contrôle d'une association demandée (méthode existante, type de document) ; retourne le libellé du type. */
  private checkAssociation(methodKey: string, typeKey: string): string {
    const def = this.s.methods.definition(methodKey, this.latestMethodVersion(methodKey));
    return this.documentType(def, typeKey).label;
  }

  async importTemplate(p: {
    sourcePath: string;
    name: string;
    description?: string | undefined;
    methodKey?: string | undefined;
    typeKey?: string | undefined;
    metadata?: 'remove' | 'keep' | undefined;
    library?: boolean | undefined;
    acceptActiveContent?: boolean | undefined;
  }): Promise<TemplateDetail> {
    if (p.methodKey && p.typeKey) this.checkAssociation(p.methodKey, p.typeKey);
    // Identifiants pris par `newEntityId()` (imposés au rejeu, C2) : le modèle d'abord, sa première version ensuite.
    const id = this.s.newEntityId();
    const versionId = this.s.newEntityId();
    // Retrait par défaut des métadonnées identifiantes : conservées seulement sur choix explicite (modèle privé). Le
    // contenu visible n'est pas modifié (contrôle R-16 : l'interface invite à le relire).
    const stored = await this.storeTemplateFile(p.sourcePath, id, 1, { anonymize: p.library || p.metadata !== 'keep', acceptActiveContent: p.acceptActiveContent });
    this.writeNewTemplate(
      {
        templateId: id,
        name: p.name,
        description: p.description ?? '',
        methodKey: p.methodKey ?? null,
        typeKey: p.typeKey ?? null,
        format: stored.adapter.format,
        origin: 'imported',
        originRef: null,
        scope: p.library ? 'library' : 'private',
        ...this.recordedTemplateVersion(versionId, 1, stored, [], null),
      },
      stored,
    );
    return this.getTemplate(id);
  }

  /**
   * Inspection d'un fichier AVANT import (rien n'est écrit) : emplacements, problèmes, et métadonnées identifiantes
   * qui seraient retirées de la copie.
   */
  inspectFile(sourcePath: string): DocumentsResults['documents.inspectFile'] {
    const adapter = adapterFor(sourcePath);
    fileSize(sourcePath);
    const i = adapter.inspect(sourcePath);
    return { format: adapter.format, slots: i.slots, problems: i.problems, notices: i.notices, remarks: i.remarks, identifying: i.identifying, activeContent: i.activeContent, unreadable: i.unreadable, review: i.review };
  }

  /**
   * Aide à la relecture d'un modèle de l'espace (EC-33) : version donnée, ou dernière version publiée du modèle (à
   * défaut la dernière version). Lecture seule.
   */
  reviewTemplate(p: { versionId: string } | { templateId: string }): ContentReview {
    let v: TemplateVersionRow;
    if ('versionId' in p) v = this.versionRow(p.versionId);
    else {
      this.templateRow(p.templateId);
      const versions = this.templateVersions(p.templateId);
      const chosen = [...versions].reverse().find((x) => x.status === 'published') ?? versions[versions.length - 1];
      if (!chosen) throw new PosError('NOT_FOUND', 'Ce modèle n’a aucune version.', { templateId: p.templateId });
      v = chosen;
    }
    return adapterOf(this.templateRow(v.template_id).format).review(this.templateFile(v));
  }

  /* ------------------------------------------------------------ Bibliothèque générique, copie, association */

  library(): LibraryEntry[] {
    return LIBRARY.map((t) => {
      const pv = previewLibrary(t);
      return { key: t.key, version: t.version, name: t.name, description: t.description, slots: pv.slots, paragraphs: pv.paragraphs };
    });
  }

  async addFromLibrary(p: { libraryKey: string; name?: string | undefined }): Promise<TemplateDetail> {
    const lib = libraryTemplate(p.libraryKey);
    if (!lib) throw new PosError('NOT_FOUND', 'Ce modèle ne figure pas (ou plus) dans la bibliothèque de cette version de l’application.', { key: p.libraryKey });
    const id = this.s.newEntityId();
    const versionId = this.s.newEntityId();
    const fileName = safeFileName(`${lib.name}.docx`);
    // Paquet construit dans un dossier de travail privé (jamais sous modeles/<id>) et relu sans suivre de lien.
    const stored = await this.inPrivateDirectory(async (dir) => {
      const built = join(dir, 'bibliotheque.docx');
      writeLibraryPackage(lib, built);
      return this.storeTemplateFile(built, id, 1, { fileName, privateSource: true });
    });
    const name = p.name ?? lib.name;
    this.writeNewTemplate(
      // CR-MODELE : le modèle neutre de compte rendu arrive avec ses correspondances (liste fermée) ; les autres, sans.
      { templateId: id, name, description: lib.description, methodKey: null, typeKey: null, format: stored.adapter.format, origin: 'library', originRef: `${lib.key} v${lib.version}`, scope: 'private', ...this.recordedTemplateVersion(versionId, 1, stored, libraryBindings(lib.key), null) },
      stored,
    );
    return this.getTemplate(id);
  }

  async copyTemplate(p: {
    templateId: string;
    versionId?: string | undefined;
    name: string;
    detach?: boolean | undefined;
    anonymize?: boolean | undefined;
    methodKey?: string | undefined;
    typeKey?: string | undefined;
    library?: boolean | undefined;
  }): Promise<TemplateDetail> {
    const src = this.templateRow(p.templateId);
    const versions = this.templateVersions(src.id);
    const v = p.versionId ? versions.find((x) => x.id === p.versionId) : versions[versions.length - 1];
    if (!v) throw new PosError('NOT_FOUND', 'Version de modèle introuvable.', { versionId: p.versionId });
    const path = this.templateFile(v);
    const source = this.association(src);
    // Rattachement de la copie : autre rattachement demandé, aucun (bibliothèque, détachée) ou celui de l'original.
    const target = p.methodKey && p.typeKey ? { methodKey: p.methodKey, typeKey: p.typeKey } : p.library || p.detach ? null : source;
    if (p.methodKey && p.typeKey) this.checkAssociation(p.methodKey, p.typeKey);
    const sameTarget = !!target && !!source && target.methodKey === source.methodKey && target.typeKey === source.typeKey;
    const id = this.s.newEntityId();
    const versionId = this.s.newEntityId();
    // Copie d'un fichier déjà dans l'espace : son contenu actif éventuel a été accepté à son import (EC-31). Source lue une seule
    // fois, sans suivre de lien, et refusée si ses octets ne portent plus l'empreinte de sa ligne.
    const stored = await this.storeTemplateFile(path, id, 1, { anonymize: p.anonymize || p.library, fileName: v.file_name, acceptActiveContent: true, expected: { sha256: v.sha256, version: Number(v.version) } });
    // Correspondances reprises seulement pour le même rattachement (elles seront revalidées à la publication).
    const bindings = sameTarget ? keptBindings(parseJson<Binding[]>(v.bindings, []), stored.inspection.slots) : [];
    const keep = target;
    this.writeNewTemplate(
      {
        templateId: id,
        name: p.name,
        description: src.description,
        methodKey: keep?.methodKey ?? null,
        typeKey: keep?.typeKey ?? null,
        format: src.format as RecordTemplateParams['format'],
        origin: 'copy',
        originRef: `${src.name} v${v.version}`,
        scope: p.library ? 'library' : 'private',
        ...this.recordedTemplateVersion(versionId, 1, stored, bindings, null),
      },
      stored,
    );
    return this.getTemplate(id);
  }

  associateTemplate(p: { templateId: string; methodKey: string; typeKey: string }): TemplateDetail {
    const typeLabel = this.checkAssociation(p.methodKey, p.typeKey);
    this.inOneInstant(() => {
      const t = this.templateRow(p.templateId);
      if (t.method_key === p.methodKey && t.type_key === p.typeKey) return;
      if (t.scope === 'library') {
        throw new PosError('CONFLICT', 'Un modèle de la bibliothèque générique reste sans rattachement : copiez-le (copie privée) pour l’associer à une méthode.');
      }
      // CR-MODELE (C-d) : un modèle de compte rendu ne se rattache pas à une méthode (ses sources ne lisent que la réunion).
      if (this.minutesMarked(t)) {
        throw new PosError('CONFLICT', 'Ce modèle est un modèle de compte rendu de réunion : il reste sans rattachement. Retirez d’abord ses sources de compte rendu (cr.*, reunion.*, sections) pour l’associer à une méthode.');
      }
      if (this.templateVersions(t.id).some((v) => v.status === 'published')) {
        throw new PosError('CONFLICT', 'Ce modèle a déjà des versions publiées pour une autre association : copiez-le pour l’associer à une autre méthode (l’original et ses documents restent inchangés).');
      }
      // Revue g36 : un lien n'est valable que pour la méthode et la sorte du modèle ; changer son rattachement le retire.
      this.s.db.run('DELETE FROM document_template_links WHERE template_id = ?', t.id);
      this.s.db.run('UPDATE document_templates SET method_key = ?, type_key = ? WHERE id = ?', p.methodKey, p.typeKey, t.id);
      this.touchTemplate(t.id);
      this.record(null, TEMPLATE_ENTITY, t.id, 'template_associated', `Modèle « ${t.name} » associé à la méthode ${p.methodKey} (${typeLabel})`, { methodKey: p.methodKey, typeKey: p.typeKey });
    });
    return this.getTemplate(p.templateId);
  }

  /** Dissociation volontaire (modèle sans version publiée) : le modèle et ses correspondances sont conservés. */
  dissociateTemplate(templateId: string): TemplateDetail {
    this.inOneInstant(() => {
      const t = this.templateRow(templateId);
      if (!this.association(t)) return;
      if (this.templateVersions(t.id).some((v) => v.status === 'published')) {
        throw new PosError('CONFLICT', 'Ce modèle a des versions publiées (des documents peuvent en dépendre) : copiez-le sans rattachement ; l’original reste inchangé.');
      }
      this.s.db.run('DELETE FROM document_template_links WHERE template_id = ?', t.id);
      this.s.db.run(`UPDATE document_templates SET method_key = '', type_key = '' WHERE id = ?`, t.id);
      this.touchTemplate(t.id);
      this.record(null, TEMPLATE_ENTITY, t.id, 'template_dissociated', `Modèle « ${t.name} » dissocié de la méthode ${t.method_key} (conservé sans rattachement)`, { methodKey: t.method_key, typeKey: t.type_key });
    });
    return this.getTemplate(templateId);
  }

  async importTemplateVersion(p: { templateId: string; sourcePath: string; note?: string | undefined; acceptActiveContent?: boolean | undefined }): Promise<TemplateDetail> {
    const t = this.templateRow(p.templateId);
    if (t.archived_at) throw new PosError('IMMUTABLE', 'Ce modèle est archivé : désarchivez-le avant d’en importer une nouvelle version.');
    const versions = this.templateVersions(t.id);
    if (versions.some((v) => v.status === 'draft')) {
      throw new PosError('CONFLICT', 'Une version brouillon de ce modèle existe déjà : publiez-la ou abandonnez-la avant d’en importer une autre.');
    }
    const last = versions[versions.length - 1];
    const next = (last ? Number(last.version) : 0) + 1;
    if (adapterFor(p.sourcePath).format !== t.format) throw new PosError('VALIDATION', 'Le nouveau fichier doit être du même format que le modèle.');
    const versionId = this.s.newEntityId();
    // Le dossier de travail se fait attendre : un autre import a pu numéroter la même version pendant ce temps. Dernier contrôle
    // juste avant l'écriture du fichier (qui porterait sinon le nom de la version de l'autre et en prendrait la place).
    const stored = await this.storeTemplateFile(p.sourcePath, t.id, next, {
      acceptActiveContent: p.acceptActiveContent,
      beforeWrite: () => {
        const now = this.templateVersions(t.id);
        if (now.length !== versions.length || now.some((v) => v.status === 'draft')) {
          throw new PosError('CONFLICT', 'Une version de ce modèle a été enregistrée pendant cet import : rien n’a été écrit. Réessayez.');
        }
      },
    });
    // Reprise des correspondances des emplacements conservés (même nom, même nature) : explicites, visibles.
    const previous = last ? parseJson<Binding[]>(last.bindings, []) : [];
    const kept = keptBindings(previous, stored.inspection.slots);
    const params = documentsParams['documents.recordTemplateVersion'].parse({ templateId: t.id, ...this.recordedTemplateVersion(versionId, next, stored, kept, p.note ?? null) });
    try {
      this.declareRecord('documents.recordTemplateVersion', params);
      this.inOneInstant(() => this.applyTemplateVersionRecord(params, { verifyIds: false, authoritative: true }));
    } catch (e) {
      this.removeTemplateFile(stored.relativePath);
      throw e;
    }
    return this.getTemplate(t.id);
  }

  private touchTemplate(id: string): void {
    this.s.db.run('UPDATE document_templates SET updated_at = ?, updated_by = ? WHERE id = ?', this.s.now(), this.s.actor.name, id);
  }

  updateTemplate(p: { templateId: string; name?: string | undefined; description?: string | undefined; archived?: boolean | undefined }): TemplateDetail {
    this.inOneInstant(() => {
      const t = this.templateRow(p.templateId);
      const changes: string[] = [];
      if (p.name !== undefined && p.name !== t.name) {
        this.s.db.run('UPDATE document_templates SET name = ? WHERE id = ?', p.name, t.id);
        changes.push(`renommé en « ${p.name} »`);
      }
      if (p.description !== undefined && p.description !== t.description) {
        this.s.db.run('UPDATE document_templates SET description = ? WHERE id = ?', p.description, t.id);
        changes.push('description modifiée');
      }
      if (p.archived !== undefined && p.archived !== (t.archived_at !== null)) {
        this.s.db.run('UPDATE document_templates SET archived_at = ? WHERE id = ?', p.archived ? this.s.now() : null, t.id);
        changes.push(p.archived ? 'archivé' : 'désarchivé');
      }
      if (changes.length === 0) return;
      this.touchTemplate(t.id);
      this.record(null, TEMPLATE_ENTITY, t.id, 'template_updated', `Modèle « ${t.name} » ${changes.join(', ')}`);
    });
    return this.getTemplate(p.templateId);
  }

  setBindings(versionId: string, bindings: Binding[]): TemplateVersion {
    return this.inOneInstant(() => {
      const v = this.versionRow(versionId);
      if (v.status !== 'draft') throw new PosError('IMMUTABLE', 'Cette version du modèle est publiée : ses correspondances sont figées. Importez une nouvelle version pour les modifier.');
      const t = this.templateRow(v.template_id);
      this.s.db.run('UPDATE document_template_versions SET bindings = ? WHERE id = ?', JSON.stringify(bindings), v.id);
      this.touchTemplate(t.id);
      this.record(null, TEMPLATE_ENTITY, t.id, 'bindings_updated', `Modèle « ${t.name} » v${v.version} : correspondances enregistrées (${bindings.length})`, { version: Number(v.version) });
      return this.toTemplateVersion(this.versionRow(v.id));
    });
  }

  private issuesFor(v: TemplateVersionRow, t: TemplateRow, def: MethodDefinition): BindingIssue[] {
    const fileProblems: BindingIssue[] = parseJson<string[]>(v.problems, []).map((m) => ({ slot: null, severity: 'error', message: m }));
    const bindings = parseJson<Binding[]>(v.bindings, []);
    // CR-MODELE : sources `cr.*`, `reunion.*` et liste `@cr.sections` interdites dans un modèle rattaché (refus explicite).
    const reserved = reservedMinutesIssues(bindings);
    const ordinary = validateBindings(bindings, parseJson<TemplateSlot[]>(v.slots, []), { def, docTypeKey: this.requireAssociation(t, 'valider ses correspondances').typeKey });
    return [...fileProblems, ...reserved, ...ordinary.filter((i) => !reserved.some((r) => r.slot !== null && r.slot === i.slot))];
  }

  /** CR-MODELE (points 2 et 4) : problèmes d'un modèle de compte rendu contre la liste fermée (fichier, format, sources). */
  private minutesIssuesFor(v: TemplateVersionRow, t: TemplateRow): BindingIssue[] {
    const fileProblems: BindingIssue[] = parseJson<string[]>(v.problems, []).map((m) => ({ slot: null, severity: 'error', message: m }));
    return [...fileProblems, ...validateMinutesBindings(parseJson<Binding[]>(v.bindings, []), parseJson<TemplateSlot[]>(v.slots, []), { format: t.format })];
  }

  validateBindingsOf(versionId: string, methodVersion?: string): BindingValidation {
    const v = this.versionRow(versionId);
    const t = this.templateRow(v.template_id);
    const a = this.association(t);
    if (!a && this.minutesMarked(t)) {
      // CR-MODELE : modèle de compte rendu (marque déduite) → liste fermée, sans méthode.
      const issues = this.minutesIssuesFor(v, t);
      return { versionId, methodKey: '', methodVersion: '', issues, valid: !issues.some((i) => i.severity === 'error') };
    }
    if (!a) {
      // Modèle conservé sans association : rien n'est bloqué, seule la publication attend une association.
      return {
        versionId,
        methodKey: '',
        methodVersion: '',
        issues: [{ slot: null, severity: 'error', message: 'Modèle sans association : associez-le à une méthode et à un type de document pour relier ses emplacements et le publier.' }],
        valid: false,
      };
    }
    const version = methodVersion ?? this.latestMethodVersion(a.methodKey);
    const def = this.s.methods.definition(a.methodKey, version);
    const issues = this.issuesFor(v, t, def);
    return { versionId, methodKey: a.methodKey, methodVersion: version, issues, valid: !issues.some((i) => i.severity === 'error') };
  }

  /** Modèles publiés d'une méthode dont les correspondances ne tiennent plus dans une version (brouillon compris). */
  checkMethodVersion(methodKey: string, version: string): { templateId: string; templateName: string; version: number; issues: BindingIssue[] }[] {
    const def = this.s.methods.definition(methodKey, version);
    const out: { templateId: string; templateName: string; version: number; issues: BindingIssue[] }[] = [];
    for (const t of this.s.db.all<TemplateRow>('SELECT * FROM document_templates WHERE method_key = ? AND archived_at IS NULL ORDER BY name', methodKey)) {
      const published = this.templateVersions(t.id).filter((v) => v.status === 'published');
      const last = published[published.length - 1];
      if (!last) continue;
      out.push({ templateId: t.id, templateName: t.name, version: Number(last.version), issues: this.issuesFor(last, t, def) });
    }
    return out;
  }

  /**
   * Publie un brouillon. Geste local : un lien (même sans cible) à la place du fichier ou d'un dossier de son chemin refuse
   * la publication avant toute inscription ; le descripteur est ouvert sans suivre de lien dans la transaction (ELOOP : refus
   * clair, rien inscrit) et gardé jusqu'au `fchmod` qui suit : aucun intervalle au dernier élément (D231-MODELES-SANS-LIEN).
   * Après l'ouverture, les dossiers du chemin sont revus et le descripteur est recoupé avec le chemin (`holdTemplateVersionFile`) :
   * un dossier devenu lien dans l'intervalle, que l'ouverture a traversé, est refusé (CONFLICT, rien inscrit) ; un fichier qui a
   * plus d'un nom (lien physique) compte comme un lien (relance 4), un autre nœud sans lien est refusé comme « changé pendant la publication ».
   * Rejeu reçu : jamais refusé (le point fait foi, règle de D229-COPIES-SANS-LIEN, revue B1-a) ; le descripteur est ouvert en
   * silence dans la transaction, juste après le relevé, et recoupé de même ; la version est inscrite, rien n'est protégé à
   * travers un lien (fichier ou dossier du chemin, vu au relevé, à l'ouverture ou au recoupement) et l'historique le dit.
   * Fichier absent au rejeu reçu (pas encore posé) : aucun descripteur, aucune protection, sans message.
   */
  publishTemplateVersion(versionId: string, methodVersion?: string): TemplateDetail {
    const received = this.receivedHere();
    const held: HeldVersionFile = { fd: null, linked: false, changed: false, named: false };
    let templateId: string;
    try {
      templateId = this.inOneInstant(() => {
        const v = this.versionRow(versionId);
        if (v.status !== 'draft') throw new PosError('IMMUTABLE', 'Cette version du modèle est déjà publiée.');
        const t = this.templateRow(v.template_id);
        if (t.archived_at) throw new PosError('IMMUTABLE', 'Ce modèle est archivé : désarchivez-le avant de publier.');
        // CR-MODELE (point 2) : un modèle de compte rendu (marque déduite de ce brouillon) se publie sans rattachement.
        const minutes = !this.association(t) && this.minutesMarked(t);
        if (!minutes) this.requireAssociation(t, 'le publier');
        // D231-MODELES-SANS-LIEN (2) : lien (même sans cible) à la place du fichier ou d'un dossier : refus avant toute inscription
        // (geste local) ; reçu : jamais refusé, la protection est seulement omise et l'historique le dit.
        if (received) held.linked = this.copyLink(v.relative_path) !== null;
        else this.assertTemplatePathInPlace(v.relative_path, 'publish');
        if (!held.linked) {
          const opened = this.holdTemplateVersionFile(v.relative_path, received);
          held.fd = opened.fd;
          held.linked = opened.linked;
          held.changed = opened.changed;
          held.named = opened.named;
        }
        const validation = this.validateBindingsOf(v.id, methodVersion);
        const errors = validation.issues.filter((i) => i.severity === 'error');
        if (errors.length) {
          throw new PosError(
            'VALIDATION',
            minutes
              ? `Le modèle de compte rendu ne peut pas être publié : ${plural(errors.length, 'problème', 'problèmes')} au regard de la liste de sources fermée du compte rendu.`
              : `Le modèle ne peut pas être publié : ${plural(errors.length, 'problème', 'problèmes')} de correspondance avec la méthode ${t.method_key} ${validation.methodVersion}.`,
            errors.map<Issue>((i) => ({ path: i.slot ?? undefined, message: i.message })),
          );
        }
        this.s.db.run(
          `UPDATE document_template_versions SET status = 'published', published_at = ?, published_by = ?, validated_method_version = ? WHERE id = ?`,
          this.s.now(),
          this.s.actor.name,
          minutes ? null : validation.methodVersion,
          v.id,
        );
        this.touchTemplate(t.id);
        this.record(
          null,
          TEMPLATE_ENTITY,
          t.id,
          'template_published',
          `Modèle « ${t.name} » : version ${v.version} publiée (${minutes ? 'modèle de compte rendu de réunion' : `méthode ${t.method_key} ${validation.methodVersion}`})${held.linked ? ' ; le fichier ou un dossier de cette version est un lien : Project OS n’y a rien protégé ni changé' : held.named ? ' ; ce fichier a un autre nom ailleurs sur le disque (lien physique) : rien protégé' : held.changed ? ' ; le fichier de cette version a changé pendant la publication : rien protégé' : ''}`,
          { version: Number(v.version), methodVersion: minutes ? null : validation.methodVersion, ...(minutes ? { minutes: true } : {}), ...(held.linked || held.changed || held.named ? { notProtected: true } : {}) },
        );
        return t.id;
      });
    } catch (e) {
      if (held.fd !== null) closeQuietly(held.fd);
      throw e;
    }
    // Jamais de `chmod` à travers un lien : `fchmod` sur le descripteur ouvert sans suivre de lien et recoupé avec le chemin
    // (D231-MODELES-SANS-LIEN (2)), dans les deux contextes.
    if (held.fd !== null) {
      try {
        fchmodSync(held.fd, 0o444);
      } catch {
        /* la protection du fichier est une précaution ; l'empreinte reste contrôlée à l'usage */
      } finally {
        closeQuietly(held.fd);
      }
    }
    return this.getTemplate(templateId);
  }

  /**
   * Ouvre le fichier d'une version de modèle sans suivre de lien (`openNoFollowSync`) puis le recoupe avec son chemin : les
   * dossiers du chemin sont revus (`copyLink`, un dossier remplacé par un lien depuis le relevé est traversé par l'ouverture,
   * qui ne refuse que le dernier élément), le fichier ne doit avoir qu'un nom (`nlink` du descripteur : un lien physique est un
   * fichier ordinaire au relevé, mais protéger ce nom protégerait aussi l'autre, hors de l'espace) et l'identité du descripteur
   * (appareil et numéro de nœud, `fstat`) doit être celle du chemin (`lstat`). Lien : descripteur fermé ; geste local : refus
   * CONFLICT (rien inscrit) ; rejeu reçu : `linked` (aucun `fchmod`, l'historique le dit), jamais un refus. Fichier à plusieurs
   * noms : même traitement avec son propre texte (« a un autre nom ailleurs sur le disque (lien physique) », jamais « remplacé par
   * un lien ») ; rejeu reçu : `named`. Limite : le réalignement (`realign.ts`, hors de la tranche, `carryLinkedTree`) reporte les
   * fichiers des versions par lien physique et peut laisser un second nom dans « .<nom>.realign-ancien » quand il ne peut pas
   * retirer la copie précédente : la publication de ce brouillon est alors refusée tant que cet autre nom existe. Autre nœud à ce chemin sans lien : refus CONFLICT « a changé pendant la publication » ; rejeu reçu : `changed`. Fichier absent
   * ou illisible : aucun descripteur (la protection est une précaution). Limite : sans numéro de nœud fiable (zéro, certains
   * systèmes FAT), seuls le relevé des dossiers et le nombre de noms s'appliquent.
   */
  private holdTemplateVersionFile(relativePath: string, received: boolean): HeldVersionFile {
    const path = this.abs(relativePath);
    const root = this.abs('files/documents');
    let fd: number;
    try {
      fd = openNoFollowSync(path, READ_NONBLOCK);
    } catch (e) {
      if ((e as NodeJS.ErrnoException).code !== 'ELOOP') return { fd: null, linked: false, changed: false, named: false };
      if (!received) throw templateLinkRefusal(path, root, 'publish');
      return { fd: null, linked: true, changed: false, named: false };
    }
    const place = this.placeOfHeld(relativePath, fd);
    if (place === 'in-place') return { fd, linked: false, changed: false, named: false };
    closeQuietly(fd);
    if (!received) {
      if (place === 'changed') {
        throw new PosError('CONFLICT', 'Le fichier de cette version a changé pendant la publication : Project OS n’y a rien protégé ni publié. Réessayez.', { path });
      }
      if (place === 'names') throw templateOtherNameRefusal(path, 'publish');
      const link = this.copyLink(relativePath);
      throw templateLinkRefusal(link ?? path, root, 'publish', this.placeRefusalOf(link));
    }
    return { fd: null, linked: place === 'link', changed: place === 'changed', named: place === 'names' };
  }

  /**
   * Le descripteur ouvert est bien le fichier de ce chemin (`holdTemplateVersionFile`) : `link` si un dossier du chemin est un
   * lien, `names` si le fichier a plus d'un nom (lien physique), `changed` si le chemin désigne un autre nœud (fichier remplacé sans
   * lien), `in-place` sinon. Un relevé impossible ne fait jamais refuser.
   */
  private placeOfHeld(relativePath: string, fd: number): 'in-place' | 'link' | 'names' | 'changed' {
    if (this.copyLink(relativePath) !== null) return 'link';
    try {
      const held = fstatSync(fd, { bigint: true });
      if (held.nlink > 1n) return 'names';
      const placed = lstatSync(this.abs(relativePath), { bigint: true });
      if (held.ino === 0n || placed.ino === 0n) return 'in-place';
      return held.dev === placed.dev && held.ino === placed.ino ? 'in-place' : 'changed';
    } catch {
      return 'in-place';
    }
  }

  /**
   * Abandonne un brouillon. Geste local : un dossier du chemin remplacé par un lien ou une jonction refuse l'abandon, rien
   * n'est supprimé (le retirer rendrait inscriptible puis supprimerait le fichier visé, hors de l'espace) ; un lien à la place
   * du fichier est retiré lui-même. Rejeu reçu : jamais refusé (le point fait foi), la ligne est retirée, le fichier n'est ni
   * retiré ni rendu inscriptible à travers un lien et l'historique le dit.
   */
  discardTemplateDraft(versionId: string): null {
    const v = this.versionRow(versionId);
    const received = this.receivedHere();
    let linkedDir: string | null = null;
    this.inOneInstant(() => {
      if (v.status !== 'draft') throw new PosError('IMMUTABLE', 'Une version publiée ne peut pas être supprimée.');
      const t = this.templateRow(v.template_id);
      linkedDir = this.copyLink(dirname(v.relative_path));
      if (linkedDir !== null && !received) throw templateLinkRefusal(linkedDir, this.abs('files/documents'), 'remove', this.placeRefusalOf(linkedDir));
      // Sous Windows, retirer un fichier à plusieurs noms en retire l'attribut « lecture seule » commun : geste local refusé, rien retiré.
      if (linkedDir === null && !received && onWindows() && hasOtherName(this.abs(v.relative_path))) throw templateOtherNameRefusal(this.abs(v.relative_path), 'remove');
      this.s.db.run('DELETE FROM document_template_versions WHERE id = ?', v.id);
      const remaining = this.templateVersions(t.id).length;
      if (remaining === 0) {
        // Revue g36 : le lien à un document attendu suit le modèle abandonné (le modèle n'existe plus).
        this.s.db.run('DELETE FROM document_template_links WHERE template_id = ?', t.id);
        this.s.db.run('DELETE FROM document_templates WHERE id = ?', t.id);
      }
      else this.touchTemplate(t.id);
      const said = remaining === 0 ? `Modèle « ${t.name} » abandonné avant publication` : `Modèle « ${t.name} » : brouillon v${v.version} abandonné`;
      this.record(null, TEMPLATE_ENTITY, t.id, 'template_draft_discarded', `${said}${linkedDir !== null ? ' ; un dossier de cette version est un lien : Project OS n’y a rien retiré ni changé' : ''}`, {
        version: Number(v.version),
        ...(linkedDir !== null ? { notRemoved: true } : {}),
      });
    });
    const removal = linkedDir === null ? this.removeTemplateFile(v.relative_path) : 'removed';
    if (removal !== 'removed') {
      // Rien retiré, vu seulement au second relevé : un dossier remplacé par un lien depuis l'inscription, ou un fichier à plusieurs
      // noms sous Windows (rejeu reçu, ou autre nom posé depuis le premier relevé) ; l'historique le dit aussi.
      const why = removal === 'folder-link' ? 'un dossier de cette version est devenu un lien pendant l’abandon : Project OS n’y a rien retiré ni changé' : `fichier de cette version : ${OTHER_NAME_KEPT}`;
      this.inOneInstant(() =>
        this.record(null, TEMPLATE_ENTITY, v.template_id, 'template_draft_file_kept', `Modèle : brouillon v${v.version} abandonné ; ${why}`, {
          version: Number(v.version),
          notRemoved: true,
        }),
      );
    }
    return null;
  }

  /**
   * Copie hors de l'espace du fichier d'une version de modèle, anonymisée à la demande (même adaptateur que
   * `copyTemplate`). Destination par l'aide commune des exports (R-41, `util/export-target.ts`) : jamais dans l'espace,
   * remplacement seulement s'il est confirmé (`overwrite`), dossier existant ; copie préparée dans un dossier temporaire
   * privé du système, puis copie atomique vers la cible (aucun fichier voisin de la cible n'est touché).
   *
   * Dossier de travail retiré AVANT de rendre la main par le contrat commun (`runInWorkDirectory`), jamais par un
   * `finally` qui lève (audit du 2026-10-16, B1) :
   * - vérifié sous Linux (exécuté) : la copie « rien à retirer » d'une version publiée (0o444) en reprenait le mode
   *   (`copyFileSync` de `package.ts`, désormais écrite comme un fichier neuf) ;
   * - lu dans les sources, non exécuté sous Windows : le `rmSync` du processus principal (Node d'Electron, lié à libc++)
   *   refuse en EPERM un fichier à l'attribut lecture seule ; déduit (non exécuté sous Windows) : l'export, **déjà
   *   réussi**, était remplacé par cette erreur (création d'extension impossible, retrait des métadonnées coché par défaut).
   * Retrait impossible : l'export réussi est rendu et le dossier resté est tracé au journal du poste (le résultat de
   * l'API n'a pas de champ d'avertissement) ; un refus d'origine garde son code et ses détails, suivi de l'avertissement.
   */
  async exportTemplateFile(p: { versionId: string; targetPath: string; anonymize?: boolean | undefined; overwrite?: boolean | undefined }): Promise<{ path: string; removed: string[]; sha256: string; replaced: boolean }> {
    const v = this.versionRow(p.versionId);
    const t = this.templateRow(v.template_id);
    const source = this.templateFile(v);
    const target = prepareExportTarget(p.targetPath, { workspaceDir: this.s.info.directory, overwrite: p.overwrite, what: 'Le fichier du modèle exporté', example: 'C:\\Users\\vous\\Documents\\modele.docx' });
    const templateLeftover = (directory: string): string => `Le dossier de travail temporaire n’a pas pu être supprimé : il peut contenir une copie du modèle, supprimez-le (${directory}).`;
    const { value, leftover } = await runInWorkDirectory(
      mkdtempSync(join(tmpdir(), 'project-os-modele-')),
      async (dir) => {
        const temp = join(dir, basename(target.path));
        let removed: string[] = [];
        try {
          if (p.anonymize) removed = adapterOf(t.format).anonymizedCopy(source, temp);
          else writeFileSync(temp, readFileSync(source));
          // Modèle de présentation venu d'une présentation générée : la copie qui sort est sans repères (FMT-PPTX2).
          stripOutboundCopy(temp, t.format, 'Export du fichier du modèle');
        } catch (e) {
          if (PosError.is(e)) throw e;
          throw new PosError('INTERNAL', 'Le fichier du modèle n’a pas pu être écrit à cet emplacement.', { message: e instanceof Error ? e.message : String(e) });
        }
        const w = await copyExportFile(temp, target, 'Le fichier du modèle n’a pas pu être écrit à cet emplacement.');
        return { path: w.path, removed, sha256: w.sha256, replaced: w.replaced };
      },
      templateLeftover,
    );
    if (leftover) console.warn(`[documents:nettoyage] Export du fichier du modèle « ${t.name} » réussi (${value.path}) : ${leftover}`);
    return value;
  }

  /** Fichier d'une version de modèle, contrôlé avant tout usage par l'empreinte de ses octets relus. */
  private templateFile(v: TemplateVersionRow): string {
    const path = this.abs(v.relative_path);
    const check = this.checkFile(path, v, false);
    if (check === 'missing' || check === 'unreadable') throw new PosError('NOT_FOUND', `Le fichier du modèle (version ${v.version}) est ${check === 'missing' ? 'introuvable' : 'illisible'} ${whereMissing(this.s.db)}.`, { path });
    if (check !== 'same') throw new PosError('WORKSPACE_INVALID', `Le fichier du modèle (version ${v.version}) a été modifié sur le disque : il ne correspond plus à la version enregistrée.`, { path });
    return path;
  }

  previewTemplate(versionId: string, projectId?: string): TemplatePreview {
    const v = this.versionRow(versionId);
    const t = this.templateRow(v.template_id);
    const adapter = adapterOf(t.format);
    const bindings = parseJson<Binding[]>(v.bindings, []);
    const slots = parseJson<TemplateSlot[]>(v.slots, []);
    if (!projectId) {
      const out = adapter.preview(this.templateFile(v), sampleRenderModel(bindings, slots));
      return { versionId, mode: 'sample', paragraphs: out.paragraphs, report: this.report(t, v, null, out.report, [], {}, []) };
    }
    const project = this.s.projects.get(projectId);
    this.requireAssociation(t, 'le prévisualiser avec les données d’un projet');
    if (!this.serving(t, project)) throw new PosError('VALIDATION', 'Ce modèle n’est pas rattaché à la méthode de ce projet.');
    const def = this.s.projects.methodOf(project);
    const type = this.documentType(def, t.type_key);
    const built = buildRenderModel(keptBindings(bindings, slots), this.dataContext(project, def, type, null, null));
    const out = adapter.preview(this.templateFile(v), built.model);
    return { versionId, mode: 'project', paragraphs: out.paragraphs, report: this.report(t, v, def.version, out.report, validateBindings(bindings, slots, { def, docTypeKey: t.type_key }), built.rows, built.missing) };
  }

  /**
   * CR-MODELE (point 5, service) : aperçu d'une version de modèle de compte rendu (brouillon compris) sur une réunion **déjà
   * lue par l'API sous le compte de l'appel** (`meetings.get`, au module), avec une version **publiée** de son compte rendu
   * (la dernière par défaut). Seules les sources de la liste fermée sont lues ; les problèmes sont rendus dans le rapport.
   */
  previewMinutes(versionId: string, meeting: MeetingDetail, minutesVersion?: number): TemplatePreview {
    const v = this.versionRow(versionId);
    const t = this.templateRow(v.template_id);
    if (this.association(t) || !this.minutesMarked(t)) {
      throw new PosError('VALIDATION', `Le modèle « ${t.name} » n’est pas un modèle de compte rendu de réunion : prévisualisez-le avec les données d’un projet.`);
    }
    const version = this.publishedMinutes(meeting, minutesVersion);
    const built = this.minutesModel(v, meeting, version);
    const out = adapterOf(t.format).preview(this.templateFile(v), built.model);
    return { versionId, mode: 'meeting', paragraphs: out.paragraphs, report: this.report(t, v, null, out.report, this.minutesIssuesFor(v, t), built.rows, built.missing) };
  }

  /** Version publiée du compte rendu d'une réunion lue : celle demandée, ou la dernière ; jamais le brouillon. */
  private publishedMinutes(meeting: MeetingDetail, number?: number): MeetingDetail['minutesVersions'][number] {
    const versions = meeting.minutesVersions;
    const version = number === undefined ? versions[versions.length - 1] : versions.find((x) => x.version === number);
    if (!version) {
      throw new PosError('NOT_FOUND', number === undefined ? 'Le compte rendu de cette réunion n’a aucune version publiée : publiez-le d’abord.' : `La version ${number} du compte rendu n’est pas publiée : publiez le compte rendu avant de l’utiliser.`, { version: number ?? null });
    }
    return version;
  }

  private minutesModel(v: TemplateVersionRow, meeting: MeetingDetail, version: MeetingDetail['minutesVersions'][number]) {
    const m = this.meetingFieldDefs(meeting);
    const data = minutesDataOf(meeting, version, { project: { name: m.project.name, code: m.project.code || null }, fieldDefs: m.fields, stateLabel: m.stateLabel });
    return buildMinutesRenderModel(keptBindings(parseJson<Binding[]>(v.bindings, []), parseJson<TemplateSlot[]>(v.slots, [])), data);
  }

  /**
   * CR-MODELE (point 7, rendu natif) : remplit la **dernière version publiée** d'un modèle de compte rendu avec une version
   * publiée du compte rendu d'une réunion **déjà lue par l'API sous le compte de l'appel**. Contrôles avant toute lecture de
   * données : modèle marqué (C-d), sans rattachement, publié, au format admis (`docx`, `odt` : jamais `docm`), format demandé
   * permis par celui du modèle ; correspondances revalidées contre la liste fermée. Rendu reproductible à l'octet (entrées
   * datées 1980-01-01 comme CH-154, ordre et compression gardés) : l'empreinte du nom de la pièce en dépend. Rien n'est
   * écrit dans l'espace ni enregistré ; la conversion PDF est faite au module (convertisseur facultatif).
   */
  minutesTemplateCheck(templateId: string, format: MinutesOutputFormat): { t: TemplateRow; v: TemplateVersionRow } {
    const t = this.templateRow(templateId);
    if (t.archived_at) throw new PosError('IMMUTABLE', 'Ce modèle est archivé : désarchivez-le pour l’utiliser de nouveau.');
    if (this.association(t) || !this.minutesMarked(t)) {
      throw new PosError('VALIDATION', `Le modèle « ${t.name} » n’est pas un modèle de compte rendu de réunion (sources de la réunion et de sa version publiée seulement).`);
    }
    const outputs = minutesTemplateOutputs(t.format);
    if (!outputs) throw new PosError('VALIDATION', `Le modèle « ${t.name} » est au format « ${t.format} » : un modèle de compte rendu est un document Word (.docx) ou OpenDocument texte (.odt), sans macros.`, { format: t.format });
    if (!outputs.includes(format)) throw new PosError('VALIDATION', `Le modèle « ${t.name} » (${t.format}) donne un fichier ${outputs.join(' ou ').toUpperCase()} : le format « ${format} » n’est pas possible avec lui.`, { format, outputs });
    const published = this.templateVersions(t.id).filter((x) => x.status === 'published');
    const v = published[published.length - 1];
    if (!v) throw new PosError('VALIDATION', `Le modèle « ${t.name} » n’a aucune version publiée : publiez-le avant de l’utiliser.`);
    const errors = this.minutesIssuesFor(v, t).filter((i) => i.severity === 'error');
    if (errors.length) {
      throw new PosError('VALIDATION', `Le modèle « ${t.name} » (version ${v.version}) ne respecte pas la liste de sources fermée du compte rendu.`, errors.map<Issue>((i) => ({ path: i.slot ?? undefined, message: i.message })));
    }
    return { t, v };
  }

  renderMinutesNative(checked: { t: TemplateRow; v: TemplateVersionRow }, meeting: MeetingDetail, number: number): { bytes: Buffer; extension: 'docx' | 'odt'; templateName: string; templateVersion: number; digest: string; report: GenerationReport } {
    const { t, v } = checked;
    const version = this.publishedMinutes(meeting, number);
    const built = this.minutesModel(v, meeting, version);
    const adapter = adapterOf(t.format);
    const extension = t.format as 'docx' | 'odt';
    const dir = mkdtempSync(join(tmpdir(), 'project-os-compte-rendu-'));
    let raw: Buffer;
    let rendered: RenderReport;
    try {
      const out = join(dir, `rendu.${extension}`);
      rendered = adapter.render(this.templateFile(v), built.model, out);
      raw = readFileSync(out);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
    const bytes = reproducibleZip(raw);
    return {
      bytes,
      extension,
      templateName: t.name,
      templateVersion: Number(v.version),
      digest: createHash('sha256').update(bytes).digest('hex').slice(0, 8),
      report: this.report(t, v, null, rendered, [], built.rows, built.missing),
    };
  }

  private report(
    t: TemplateRow | null,
    v: TemplateVersionRow | null,
    methodVersion: string | null,
    rendered: { filled: string[]; missing: { slot: string; rowKey: string | null; column: string | null; label: string }[]; unbound: string[]; leftover?: string[] },
    issues: BindingIssue[],
    rows: Record<string, string[]>,
    missingWithReasons: GenerationReport['missing'],
  ): GenerationReport {
    const missing = rendered.missing.map((m) => ({
      ...m,
      reason:
        missingWithReasons.find((x) => x.slot === m.slot && x.rowKey === m.rowKey && x.column === m.column)?.reason ??
        (rendered.unbound.includes(m.slot) ? 'Emplacement sans correspondance' : 'Valeur absente'),
    }));
    const bindings = v ? parseJson<Binding[]>(v.bindings, []) : [];
    return {
      templateId: t?.id ?? null,
      templateVersion: v ? Number(v.version) : null,
      methodVersion,
      filled: rendered.filled,
      missing,
      issues: [
        ...issues.filter((i) => i.severity === 'error'),
        ...(rendered.leftover ?? []).map<BindingIssue>((x) => ({
          slot: null,
          severity: 'error',
          message: `Emplacement non remplacé, laissé tel quel dans le document : ${x} (lien, révision, champ ou saut de ligne dans le modèle).`,
        })),
      ],
      lists: Object.entries(rows).map(([slot, r]) => ({ slot, label: bindings.find((b) => b.slot === slot)?.label ?? slot, rows: r.length })),
      notices: macroNotices(v ? parseJson<string[]>(v.notices, []) : []),
    };
  }

  /* ============================================================ Données de référence */

  /**
   * Données d'un remplissage. BAO-13 étape 2 (D-274, réponse 6 ; règle des fuites D-267) : les données dérivées sont lues
   * **à la demande** (une seule fois) et **sous les droits du compte de l'appel**, décisions à blanc (`checkServiceWrite`,
   * aucune écriture ni trace), quel que soit l'usage (génération, aperçu avec un projet, écarts, reprise) :
   * - étapes (`phases.overview` sur le projet, lecture synchrone `this.s.phases`) : rangées, étape en cours et son jalon de
   *   sortie, comme les rend `phases.overview` ; méthode sans étape : aucune ;
   * - nombres d'éléments (`computeCockpit` à la date de génération, aucun second calcul) : seulement si le compte lit
   *   **chaque** élément vivant du projet (décisions `items.get`, raccourci par type) ;
   * - totaux du budget (`projectBudget`, la recette unique du module Finance, CH-12) : seulement si le compte a « Lire le
   *   budget » **et** lit sans condition **chaque type de ligne configuré du budget** (décision sur le type entier, jamais
   *   élément par élément) ; sinon `null` : rien n'est repris, sans refus ni trace. Décision par les droits seuls (relance 1,
   *   B1) : aucune ligne existante n'est lue pour décider — un lecteur par objet n'a jamais les totaux, qu'une ligne qu'il
   *   ne lit pas existe ou non. Les pièces d'achat liées n'entrent dans aucun total (`computeBudget`, `extra`).
   * Le refus d'une génération qui reprend des étapes ou des nombres illisibles reste celui d'`assertReadsEveryUsedItem`.
   */
  private dataContext(project: Project, def: MethodDefinition, docType: ObjectTypeDef, doc: Item | null, version: number | null, restrict?: ReadonlyMap<string, ReadonlySet<string>>): DataContext {
    const items = this.s.items.list({ projectId: project.id });
    const date = toIsoDate(new Date(this.s.now()));
    // Décision à blanc (aide commune avec `assertReadsEveryUsedItem`), prise à la demande ; toute erreur : non lu.
    type DryRead = (method: string, target: Parameters<WorkspaceSession['checkServiceWrite']>[0]['target']) => boolean;
    let decide: DryRead | undefined;
    const reads: DryRead = (method, target) => {
      try {
        return (decide ??= this.dryRead(project, doc, `Lecture des données du document ${doc?.ref ?? ''}`.trim()))(method, target);
      } catch {
        return false;
      }
    };
    const typeRead = new Map<string, boolean>();
    // Lecture sans condition de tout le type dans le projet (cible sans objet).
    const readsType = (typeKey: string) => {
      let r = typeRead.get(typeKey);
      if (r === undefined) typeRead.set(typeKey, (r = reads('items.get', { projectId: project.id, typeKey })));
      return r;
    };
    const readsEach = (list: readonly Item[]): boolean =>
      list.every((it) => readsType(it.typeKey) || reads('items.get', { projectId: it.projectId, typeKey: it.typeKey, objectId: it.id, subject: { title: it.title, state: it.state, fields: it.fields } }));
    const once = <T,>(f: () => T): (() => T) => {
      let done = false;
      let value: T;
      return () => {
        if (!done) {
          value = f();
          done = true;
        }
        return value;
      };
    };
    const live = items.filter((it) => !it.deletedAt);
    return {
      def,
      project,
      methodName: def.name,
      doc,
      docType,
      items,
      generation: { date, author: this.s.actor.name, version },
      ...(restrict ? { restrict } : {}),
      ...(def.phases.length > 0
        ? {
            phases: once(() => {
              if (!reads('phases.overview', { projectId: project.id })) return null;
              const ov = this.s.phases.overview(project.id);
              const rows = ov.phases.map((p) => {
                const m = def.phases.find((x) => x.key === p.key);
                return { key: p.key, label: p.label, status: p.status, milestone: phaseMilestoneLabel(p.label, m?.exit?.label), plannedEnd: p.plannedEnd, exitedAt: p.exitedAt };
              });
              return { rows, current: ov.phases.find((p) => p.key === ov.current)?.label ?? null, milestone: ov.milestoneLabel };
            }),
          }
        : {}),
      counts: once(() => {
        if (!readsEach(live)) return null;
        // MANDAT-AUTONOMIE, tranche l3-5c (D-291 Q26) : comptes du tableau de bord, éditions diffusées hors de la méthode retirées — si le
        // compte lit les points du projet (`report.list`, à blanc), comme le tableau de bord ; sinon rien n'est retiré.
        const editions = reportEditionsOf(this.s);
        const ids = editions && reads('report.list', { projectId: project.id }) ? editions.editionIdsOf(project.id) : [];
        const c = computeCockpit(def, items, date, editionsOutOfProgress(def, items, ids));
        return { overdue: c.overdue.length, done: c.progress.reduce((n, p) => n + p.done, 0), open: c.progress.reduce((n, p) => n + p.open, 0) };
      }),
      budget: once((): BudgetTotals | null => {
        if (!reads('finance.budget', { projectId: project.id })) return null;
        // B1 (D-267) : types de ligne pris dans la configuration de la méthode, jamais sur les lignes présentes ; type entier
        // (`readsType`), jamais un repli élément par élément.
        const lineTypes = resolveFinanceConfig(def).config?.budget?.types ?? [];
        if (!lineTypes.every((t) => readsType(t.typeKey))) return null;
        const b = projectBudget(def, items, project.fields);
        if (!b.configured) return { configured: false };
        const words: Record<string, string> = { planned: 'prévu', committed: 'commandé', actual: 'payé' };
        const amounts = b.measures.filter((m) => m.available).map((m) => ({ label: words[m.key] ?? m.label, value: b.totals[m.key] }));
        return { configured: true, currency: b.currency, amounts };
      }),
      // x-e (P-1) : éléments reliés par un lien simple (`relates`, deux sens), lus à la demande sous les droits du compte de l'appel
      // (même décision à blanc que les nombres : type entier, sinon élément par élément) ; ceux qu'il ne lit pas sont comptés, jamais repris.
      related: (() => {
        const ends = once(() => {
          const byItem = new Map<string, string[]>();
          const add = (from: string, to: string) => byItem.set(from, [...(byItem.get(from) ?? []), to]);
          for (const l of this.s.links.list({ projectId: project.id, kind: CHAIN_LINK_KIND })) {
            add(l.fromId, l.toId);
            add(l.toId, l.fromId);
          }
          return byItem;
        });
        return (itemId: string, typeKey: string) => {
          const linked = [...new Set(ends().get(itemId) ?? [])].map((id) => live.find((it) => it.id === id)).filter((it): it is Item => !!it && it.typeKey === typeKey);
          const readable = linked.filter((it) => readsEach([it]));
          return { items: readable, unread: linked.length - readable.length };
        };
      })(),
    };
  }

  /**
   * Décision de lecture « à blanc » pour le compte de l'appel (`checkServiceWrite`, aucune écriture ni trace) : aide privée
   * commune à `dataContext` et à `assertReadsEveryUsedItem` (une seule construction de l'opération). Nature « document » :
   * absente de `ServiceOperationKind` (même construction qu'`applyDivergence`).
   */
  private dryRead(project: Project, doc: Item | null, label: string): (method: string, target: Parameters<WorkspaceSession['checkServiceWrite']>[0]['target']) => boolean {
    type WriteCheck = Parameters<WorkspaceSession['checkServiceWrite']>[0];
    const info = this.s.callInfo();
    const actor = this.s.actor;
    const operation = {
      kind: 'document' as string as WriteCheck['operation']['kind'],
      operationId: info.operationId ?? doc?.id ?? project.id,
      accountId: actor.id,
      accountName: actor.name,
      label,
    };
    return (method, target) => this.s.checkServiceWrite({ operation, action: 'update', method, target }).allowed;
  }

  /**
   * Sources d'une régénération (`documents.generate` avec `documentId`), résolues **sans rien écrire** comme le fait la
   * transaction de `generate` (dernière version publiée du modèle ou version demandée, projet, document), pour décider
   * la lecture de chaque élément repris avant la conservation de la copie de travail (`syncOne`). Toute validation qui
   * échoue rend `null` : la transaction rend alors son propre refus, ou décide elle-même la lecture si elle continue.
   */
  private regenerationSources(p: { projectId: string; templateId: string; documentId: string; templateVersion?: number | undefined }): { bindings: Binding[]; ctx: DataContext } | null {
    try {
      const t = this.templateRow(p.templateId);
      if (t.archived_at) return null;
      this.requireAssociation(t, 'générer un document');
      const published = this.templateVersions(t.id).filter((v) => v.status === 'published');
      const tv = p.templateVersion ? published.find((v) => Number(v.version) === p.templateVersion) : published[published.length - 1];
      if (!tv) return null;
      const project = this.s.projects.get(p.projectId);
      this.s.projects.assertWritable(project);
      if (!this.serving(t, project)) return null;
      const def = this.s.projects.methodOf(project);
      const type = this.documentType(def, t.type_key);
      const c = this.docContext(p.documentId);
      if (c.item.projectId !== project.id || c.item.typeKey !== t.type_key) return null;
      this.assertDocWritable(c);
      return { bindings: keptBindings(parseJson<Binding[]>(tv.bindings, []), parseJson<TemplateSlot[]>(tv.slots, [])), ctx: this.dataContext(project, def, type, c.item, null) };
    } catch (e) {
      if (PosError.is(e)) return null;
      throw e;
    }
  }

  /**
   * UC08-REGEN (REV-DR-8, REV-DO-3 (a)) : « celui qui génère le CDC complet doit tout voir ». Une génération qui remplit
   * un modèle avec les objets du projet n'est permise qu'au compte de l'appel qui **lit chaque élément que le
   * remplissage reprend** — jamais « portée `entire` » (détenir « Lire un projet ») ni « lit tout l'espace ». Éléments
   * repris, déduits des correspondances comme le fait `buildRenderModel` :
   * - la fiche du projet si une correspondance lit `project.*` (`projects.get`) ;
   * - le document si une correspondance lit `doc.*` (`items.get` ; création : l'élément créé dans la transaction) ;
   * - pour chaque liste, **tous** les éléments vivants du type listé, quel que soit le filtre ouverts/terminés (un élément
   *   écarté par le filtre dirait son état par son absence) ;
   * - tout identifiant d'un champ « référence » repris (fiche, document, colonne d'un élément du type listé), que
   *   l'élément soit vivant, supprimé, d'un autre projet ou inconnu (aucun oracle d'existence) : un élément vivant du
   *   projet est rendu « réf. — titre » (`fieldText`) ;
   * - correspondance d'une sorte inconnue (calcul impossible) : la fiche et tous les éléments vivants du projet ;
   * - BAO-13 étape 2 : étapes (`phases.*`, liste `@etapes`) → « Lire les étapes et jalons » (`phases.overview`) ; nombres
   *   d'éléments (`stats.*`) → tous les éléments vivants du projet ; totaux du budget : jamais un refus (voir `dataContext`).
   * Chaque lecture est décidée **à blanc** (`checkServiceWrite`, aucune écriture ni trace) pour le compte de l'appel :
   * même décision qu'un appel direct de cette lecture, permissions dérivées comprises (`authorizeServiceWrite`).
   * Charge : par type listé, une décision sur le type dans le projet (cible sans objet), accordée seulement à une lecture
   * sans condition de tout le type ; sinon une décision par élément. Refus : `FORBIDDEN`, un seul message qui ne nomme ni
   * l'élément illisible, ni son type, ni leur nombre (aucun oracle). Rejeu reçu : sauté (voir le saut ci-dessous). Mode
   * individuel : toute lecture accordée, comportement inchangé.
   */
  private assertReadsEveryUsedItem(bindings: Binding[], ctx: DataContext): void {
    const info = this.s.callInfo();
    // Rejeu reçu : saut par principe, comme les autres modules (`attachmentCheckedHere`) — aujourd'hui sans effet,
    // `documents.*` n'étant ni capté ni rejoué. Il est plus large que la règle d'`access` (`receivedReplayCovers` : seule
    // une portée transmise qui couvre la cible dispense de la décision) ; à revoir si `documents.*` devient répliqué.
    if (info.replayed && info.replaySource === 'received') return;
    const actor = this.s.actor;
    type WriteCheck = Parameters<WorkspaceSession['checkServiceWrite']>[0];
    const reads = this.dryRead(ctx.project, ctx.doc, `Génération du document ${ctx.doc?.ref ?? ''}`.trim());
    const itemTarget = (it: Item): WriteCheck['target'] => ({ projectId: it.projectId, typeKey: it.typeKey, objectId: it.id, subject: { title: it.title, state: it.state, fields: it.fields } });
    const live = ctx.items.filter((it) => !it.deletedAt);
    const byId = new Map(live.map((it) => [it.id, it]));
    let sheet = false;
    let everything = false;
    const types = new Set<string>();
    const designated = new Set<string>();
    const designate = (f: FieldDef | undefined, raw: FieldValue | undefined) => {
      if (f?.type === 'reference' && typeof raw === 'string' && raw !== '') designated.add(raw);
    };
    let usesDoc = false;
    // BAO-13 étape 2 (règle des fuites D-267) : étapes (`phases.*`, liste `@etapes`) → « Lire les étapes et jalons »
    // (`phases.overview`, à blanc) ; nombres (`stats.*`) → chaque élément vivant du projet, comme le cas « tout ». Totaux du
    // budget (`budget.totals`) : jamais refusés — repris seulement pour un compte qui lit tout le budget (`dataContext`),
    // sinon rien, sans refus ni trace (D-274, réponse 6).
    let usesPhases = false;
    let usesCounts = false;
    for (const b of bindings as readonly { kind: string }[]) {
      if (b.kind === 'scalar') {
        const source = (b as Extract<Binding, { kind: 'scalar' }>).source;
        const derived = parseDerivedSource(source);
        if (derived) {
          if (derived.scope === 'phases') usesPhases = true;
          else if (derived.scope === 'stats') usesCounts = true;
          continue;
        }
        const p = parseSource(source);
        if (!p) continue;
        if (p.scope === 'project') {
          sheet = true;
          if ('field' in p) designate(ctx.def.projectFields.find((f) => f.key === p.field), ctx.project.fields[p.field]);
        } else if (p.scope === 'doc' && ctx.doc) {
          usesDoc = true;
          if ('field' in p) designate(ctx.docType.fields.find((f) => f.key === p.field), ctx.doc.fields[p.field]);
        }
      } else if (b.kind === 'list') {
        const lb = b as Extract<Binding, { kind: 'list' }>;
        // Liste réservée des étapes : aucun type de la méthode ne porte cette clé ; jamais sautée sans contrôle.
        if (lb.typeKey === PHASES_LIST) {
          usesPhases = true;
          continue;
        }
        const type = findType(ctx.def, lb.typeKey);
        if (!type) continue;
        types.add(lb.typeKey);
        const refColumns = lb.columns
          .map((c) => parseColumn(c.source))
          .flatMap((pc) => (pc && 'field' in pc ? [type.fields.find((f) => f.key === pc.field)] : []))
          .filter((f): f is FieldDef => f?.type === 'reference');
        if (refColumns.length === 0) continue;
        for (const it of live) if (it.typeKey === lb.typeKey) for (const f of refColumns) designate(f, it.fields[f.key]);
      } else {
        everything = true;
      }
    }
    if (everything) {
      sheet = true;
      for (const it of live) types.add(it.typeKey);
    }
    if (usesCounts) for (const it of live) types.add(it.typeKey);
    const typeRead = new Map<string, boolean>();
    const readsType = (typeKey: string) => {
      let r = typeRead.get(typeKey);
      if (r === undefined) typeRead.set(typeKey, (r = reads('items.get', { projectId: ctx.project.id, typeKey })));
      return r;
    };
    const decided = new Set<string>();
    const readsItem = (it: Item) => {
      if (decided.has(it.id) || readsType(it.typeKey)) return true;
      if (!reads('items.get', itemTarget(it))) return false;
      decided.add(it.id);
      return true;
    };
    // Identifiant brut d'un champ « référence » repris : décidé comme `items.get` sur lui, qu'il désigne un élément vivant
    // du projet (texte rendu « réf. — titre »), supprimé, d'un autre projet ou inconnu (rendu tel quel) — la décision ne
    // dépend que de l'identifiant, jamais du texte rendu (même règle que `filterDivergences`) : accepter la génération
    // pour un élément supprimé et la refuser pour un élément vivant dirait au compte, qui ne le lit pas, s'il existe.
    // Hors des éléments vivants du projet : ligne lue par SQL (comme `checkReferences`, sans la validation complète de
    // `items.get`), décidée comme `items.get` sur elle. Ligne absente ou champs illisibles : cible non résolue, comme
    // `items.get`. Toute erreur pendant la décision : refus, même message unique.
    // Raccourci : un lecteur sans condition de tout l'espace lit tout élément, même introuvable ; il est reconnu par une
    // seule décision sur une cible non résolue (aucune règle, invitation ni copie partielle ne la couvre :
    // `authorizeServiceWrite`, `copyReadGranted`).
    const unresolved = (id: string): WriteCheck['target'] => ({ projectId: null, objectId: id });
    let everyObject: boolean | undefined;
    const readsDesignated = (id: string) => {
      const it = byId.get(id);
      if (it) return readsItem(it);
      if (everyObject === undefined) everyObject = reads('items.get', unresolved(UNRESOLVED_REFERENCE));
      if (everyObject) return true;
      const row = this.s.db.get<{ project_id: string; type_key: string; title: string; state: string | null; fields: string }>(
        'SELECT project_id, type_key, title, state, fields FROM items WHERE id = ?',
        id,
      );
      let target = unresolved(id);
      if (row) {
        try {
          const fields = JSON.parse(row.fields) as unknown;
          if (fields && typeof fields === 'object' && !Array.isArray(fields)) {
            target = { projectId: row.project_id, typeKey: row.type_key, objectId: id, subject: { title: row.title, state: row.state, fields: fields as FieldValues } };
          }
        } catch {
          // Champs illisibles : cible non résolue.
        }
      }
      try {
        return reads('items.get', target);
      } catch {
        // Décision impossible sur un élément altéré (type disparu de la méthode, champs illisibles…) : refus prudent,
        // avec le même message — jamais une autre erreur qui dirait l'état de cet élément.
        return false;
      }
    };
    const unread =
      (usesPhases && !reads('phases.overview', { projectId: ctx.project.id })) ||
      (sheet && !reads('projects.get', { projectId: ctx.project.id })) ||
      (usesDoc && ctx.doc !== null && !readsItem(ctx.doc)) ||
      [...types].some((t) => !readsType(t) && live.some((it) => it.typeKey === t && !readsItem(it))) ||
      [...designated].some((id) => !readsDesignated(id));
    if (unread) {
      throw new PosError(
        'FORBIDDEN',
        `Génération refusée : le modèle reprend des éléments que le compte « ${actor.name} » ne peut pas lire ; celui qui génère un document complet doit pouvoir lire tout ce qu’il reprend. Demandez cette lecture à une personne qui gère les droits de l’espace.`,
        { capability: 'documents.generate', reason: 'generation_unread' },
      );
    }
  }

  /* ============================================================ Documents */

  private details(documentId: string): DetailsRow | undefined {
    return this.s.db.get<DetailsRow>('SELECT * FROM document_details WHERE document_id = ?', documentId);
  }

  private versionRows(documentId: string): VersionRow[] {
    return this.s.db.all<VersionRow>('SELECT * FROM document_versions WHERE document_id = ? ORDER BY version', documentId);
  }

  private docContext(documentId: string): { item: Item; project: Project; def: MethodDefinition; type: ObjectTypeDef; details: DetailsRow | undefined } {
    const item = this.s.items.get(documentId);
    const project = this.s.projects.get(item.projectId);
    const def = this.s.projects.methodOf(project);
    const type = findType(def, item.typeKey);
    const details = this.details(item.id);
    // Un document déjà géré reste accessible (versions, consultation, archivage) même si la méthode a évolué.
    if (!type || (!type.traits.includes('document') && !details)) throw new PosError('VALIDATION', 'Cet élément n’est pas un document géré.');
    return { item, project, def, type, details };
  }

  private assertDocWritable(c: { item: Item; project: Project; details: DetailsRow | undefined }): void {
    this.s.projects.assertWritable(c.project);
    if (c.item.deletedAt) throw new PosError('IMMUTABLE', 'Ce document a été supprimé : restaurez-le avant de le modifier.');
    if (c.details?.archived_at) throw new PosError('IMMUTABLE', 'Ce document est archivé : désarchivez-le avant de le modifier.');
  }

  /**
   * Lien (symbolique, ou jonction sous Windows) à la place de la copie de travail ou du dossier `relativePath`, ou de l'un
   * des dossiers entre la racine des documents (`files/documents` de l'espace, ou le dossier des documents réglé) et lui :
   * chemin de ce lien, `null` sinon (D229-COPIES-SANS-LIEN, décisions (A), (C) et, relance 2, (4) : dossiers où le relevé,
   * une version ou la réception écrivent). Marche de `requireConfinedPath` (`util/files.ts`) : `lstat` de chaque élément
   * sous la racine, arrêt au premier absent, sans la règle POSIX sur les dossiers au-dessus ; chaque dossier doit en plus
   * être à sa place (`atItsPlace`, décision (5) : jonction que Node ne voit pas comme un lien). La racine elle-même n'est
   * pas relevée (un dossier des documents réglé peut être une jonction ou un lecteur associé). Aucun fichier de l'espace
   * n'est légitimement un lien. Limite : un lien posé entre ce relevé et l'usage du chemin est encore traversé pour les
   * dossiers (Node n'offre pas `openat`) ; au dernier élément, les ouvertures refusent le lien d'elles-mêmes
   * (`openNoFollowSync`).
   */
  private copyLink(relativePath: string): string | null {
    const refusal = this.refusalOf(relativePath);
    this.lastRefusal = refusal;
    return refusal?.path ?? null;
  }

  /** Dernier refus rendu par `copyLink` : les gestes qui refusent lisent sa cause (`placeRefusalOf`) juste après l'appel. */
  private lastRefusal: PlaceRefusal | null = null;

  /**
   * Le dossier `link`, que `copyLink` vient de rendre, est-il refusé parce que c'est un disque monté sans lettre non autorisé ?
   * Rend de quoi dire le refus et lever le choix (`details.mount`, libellé tiré de la base, sans identifiant), sinon `null`
   * (lien ou dossier qui mène ailleurs : refus d'origine, jamais levable).
   */
  private placeRefusalOf(link: string | null): MountRefusal | null {
    return link !== null && this.lastRefusal?.path === link ? this.lastRefusal.mount : null;
  }

  /**
   * Marche de `copyLink`, avec la cause (D233-DISQUE-SANS-LETTRE) : le premier dossier du chemin qui n'est pas à sa place,
   * jugé par la marche commune `walkPlaceSync` (`util/place.ts` : relevés et règle de place, une seule définition ; ici sans
   * création) : lien, dossier qui mène ailleurs (refus dur, jamais levable) ou disque monté sans lettre de lecteur
   * (`unletteredMount`, refus que la personne peut lever pour ce dossier, sur ce poste : `mountPermitted`, consulté par la marche
   * pour ce seul verdict). Un dossier refusé est noté dans la mémoire des refus récents, avec son libellé tiré de la base (titre
   * du document, sans identifiant). `candidate` : le chemin (dans l'espace) du dossier dont on demande l'autorisation : il n'est
   * ni consulté ni noté (`mountCandidate`) ; chaque niveau au-dessus doit être à sa place ou déjà autorisé.
   * C'est cet appelant qui décide du verdict `other` (autre chose qu'un dossier à la place d'un niveau) : ce n'est pas un refus de
   * place, `null` comme avant ; l'usage du chemin le dira.
   * Racine des documents au chemin réel illisible (dossier choisi par la personne : lecteur associé, jonction) : depuis le correctif c2
   * de la session 1c (`readPlaceSync`), un dossier **plus bas** dont le chemin réel n'est pas celui du dossier au-dessus suivi de son
   * nom est refusé (`elsewhere`, refus dur) ; avant, rien n'était comparé sous une telle racine. Ce refus est donc plus fort dans ce
   * seul cas ; le premier niveau (dossier d'un document, « modeles ») y reste sans attente, et rien ne change sous une racine lisible.
   * La marche refuse (erreur `EINVAL`) une partie qui n'est pas le nom d'un seul niveau (`isPlacePart`). Les chemins que ce service
   * bâtit n'en ont pas (identifiants, noms fixes, `safeFileName`) ; pour un chemin enregistré qui en aurait une (caractère nul, « \ »),
   * seuls les niveaux au-dessus sont jugés, sans jamais lever. Pour le caractère nul, c'est le relevé d'avant, qui s'arrêtait à ce
   * niveau illisible. Limite, hors Windows seulement : un niveau dont le nom porte « \ » n'est plus jugé, ni ceux du dessous (le
   * service n'écrit jamais un tel nom) ; l'usage du chemin le dira.
   */
  private refusalOf(relativePath: string, candidate?: string): PlaceRefusal | null {
    const root = this.abs('files/documents');
    const rel = relative(root, this.abs(relativePath));
    if (rel === '' || rel === '..' || rel.startsWith(`..${sep}`) || isAbsolute(rel)) return null;
    // Libellé d'un disque monté sans lettre : lu une fois dans la base par niveau, pour la consultation puis pour le refus rendu.
    const mounts = new Map<string, MountRefusal>();
    const mountOf = (level: { rel: string }): MountRefusal => {
      const path = `files/documents/${level.rel}`;
      const known = mounts.get(path);
      if (known) return known;
      const mount: MountRefusal = { place: 'documents', path, label: mountLabelOf(this.s.db, 'documents', path) };
      mounts.set(path, mount);
      return mount;
    };
    const parts = rel.split(sep);
    const unwalkable = parts.findIndex((part) => !isPlacePart(part));
    const found = walkPlaceSync(root, unwalkable === -1 ? parts : parts.slice(0, unwalkable), {
      reads: copyReads(),
      admits: (level) => {
        const mount = mountOf(level);
        if (mount.path === candidate) return false; // niveau demandé à l'autorisation : rendu sans consultation ni note
        return mountPermitted(this.s.db, { place: 'documents', path: mount.path, dev: level.dev, ino: level.ino }, 'documents', mount.label);
      },
    });
    if (found === null || found.cause === 'other') return null;
    const { level } = found;
    if (found.cause !== 'unletteredMount') return { path: level.path, cause: found.cause, mount: null, dev: level.dev, ino: level.ino };
    return { path: level.path, cause: 'unletteredMount', mount: mountOf(level), dev: level.dev, ino: level.ino };
  }

  /**
   * Pour `app/mount-permits.ts` (autoriser un disque monté sans lettre) : le dossier `path` (dans l'espace, `files/documents/…`) est-il
   * un disque monté sans lettre (verdict `unletteredMount`), sans lien ni dossier qui mène ailleurs à aucun niveau, chaque niveau au-dessus
   * étant à sa place ou déjà autorisé ? Rend son volume et son numéro (`bigint`) et son libellé, sinon `null`. Ne crée rien.
   */
  mountCandidate(path: string): { dev: bigint; ino: bigint; label: string } | null {
    const refusal = this.refusalOf(path, path);
    if (!refusal || refusal.cause !== 'unletteredMount' || refusal.mount?.path !== path) return null;
    return { dev: refusal.dev, ino: refusal.ino, label: refusal.mount.label };
  }

  /**
   * Pour `changeFolder` (`folder.ts`, D234-CHANGEMENT-DOSSIER) : ce que le changement du dossier des documents appelle ici, sans
   * rien recopier. `placeInUse` : `refusalOf` réduit à la cause, au chemin et au libellé (sans volume ni numéro) ; elle juge la
   * racine **en usage au moment de l'appel** (l'ancienne pendant le plan et la copie, la nouvelle juste après le changement) et
   * note un disque monté sans lettre refusé. `withSource` : la suite commune `withChosenSource`, avec la marche de l'appelant.
   */
  folderChangeGuard(): FolderChangeGuard {
    return {
      placeInUse: (relativePath) => {
        const refusal = this.refusalOf(relativePath);
        if (refusal === null) return null;
        const path = `files/documents/${relative(this.abs('files/documents'), refusal.path).split(sep).join('/')}`;
        return { cause: refusal.cause, path: refusal.path, label: refusal.mount?.label ?? mountLabelOf(this.s.db, 'documents', path) };
      },
      withSource: (path, walk, use, options = {}) => this.withChosenSource(path, use, { ...options, walk }),
    };
  }

  /**
   * Chemin `relativePath` d'un modèle (`files/documents/modeles/<id>/…`) : aucun de ses éléments sous la racine des documents
   * n'est un lien ni un dossier hors de sa place (`copyLink`, D231-MODELES-SANS-LIEN) ; sinon refus CONFLICT, rien écrit.
   */
  private assertTemplatePathInPlace(relativePath: string, gesture: TemplateGesture = 'write'): void {
    const link = this.copyLink(relativePath);
    if (link) throw templateLinkRefusal(link, this.abs('files/documents'), gesture, this.placeRefusalOf(link));
  }

  /**
   * Retire le fichier d'une version de modèle (échec d'une inscription, abandon) : jamais à travers un dossier du chemin
   * remplacé par un lien ou une jonction (`removeQuietly` ne relève que le dernier élément : il rendrait inscriptible puis
   * supprimerait le fichier visé, hors de l'espace). Un lien à la place du fichier lui-même est retiré lui-même. Hors Windows,
   * le nom est toujours retiré par `unlink` seul, sans remise en écriture (D-232 : retirer un nom n'en demande pas le droit ; un
   * second nom posé entre un relevé et une remise en écriture par chemin changerait le mode de l'autre nom, hors de l'espace).
   * Sous Windows, où retirer un fichier en lecture seule en retire l'attribut, commun à tous ses noms, un fichier qui a plus d'un
   * nom (`lstat` bigint) n'est pas retiré (course entre ce relevé et le retrait : limite écrite). Rend `folder-link` quand un
   * dossier du chemin est un lien (rien retiré), `other-name` quand rien n'a été retiré à cause d'un autre nom, `removed` sinon.
   */
  private removeTemplateFile(relativePath: string): 'removed' | 'folder-link' | 'other-name' {
    if (this.copyLink(dirname(relativePath)) !== null) return 'folder-link';
    const path = this.abs(relativePath);
    if (!onWindows()) {
      // D-232 (ORCH, cinquième revue) : hors Windows, retirer un nom ne demande jamais le droit d'écriture sur le fichier : jamais
      // de remise en écriture par chemin (un second nom posé juste avant changerait le mode de l'autre nom, hors de l'espace).
      try {
        unlinkSync(path);
      } catch {
        /* absent, ou fichier orphelin : sans conséquence sur les données */
      }
      return 'removed';
    }
    if (hasOtherName(path)) return 'other-name';
    removeQuietly(path);
    return 'removed';
  }

  /** Opération de modèle rejouée sur un poste qui la reçoit du point : jamais refusée, le point fait foi (règle de D229, revue B1-a). */
  private receivedHere(): boolean {
    const info = this.s.callInfo();
    return info.replayed && info.replaySource === 'received';
  }

  /** Dossier `relativeDir` du document (ou l'un de ceux au-dessus) remplacé par un lien : refus (`folderLinkRefusal`). */
  private assertFolderInPlace(documentId: string, relativeDir: string, opening = false): void {
    const link = this.copyLink(relativeDir);
    if (link) throw folderLinkRefusal(link, this.abs(`files/documents/${documentId}`), opening, this.placeRefusalOf(link));
  }

  /**
   * État de la copie de travail par rapport à la dernière version. `reuse` : empreinte mémorisée admise (voir
   * `checkFile`) — affichage (fiche, liste, recherche) et relevé automatique au retour (`oneExternalSnapshot` en mode
   * `automatic`) ; sans `reuse` : décision prise sur les octets relus (demande de la personne, conservation). Une copie présente mais illisible est montrée absente (le contrat n'a pas d'autre état) : une décision
   * qui doit l'en distinguer lit `checkFile` (`syncOne`).
   */
  private workingStatus(details: DetailsRow | undefined, latest: VersionRow | undefined, reuse: boolean): WorkingCopyStatus {
    if (!details || !latest) return 'unchanged';
    // Copie remplacée par un lien, ou dans un dossier remplacé par un lien : jamais lue ; recréée à l'ouverture si seule la
    // copie est un lien (sinon l'ouverture est refusée : bandeau alors inexact, limite dite).
    if (this.copyLink(details.working_path)) return 'missing';
    const check = this.checkFile(this.abs(details.working_path), this.copyReference(details.document_id, latest), reuse);
    return check === 'same' ? 'unchanged' : check === 'different' ? 'modified' : 'missing';
  }

  private toVersion(r: VersionRow): DocumentVersion {
    const path = this.abs(r.relative_path);
    return {
      id: r.id,
      documentId: r.document_id,
      version: Number(r.version),
      source: r.source,
      fileName: r.file_name,
      relativePath: r.relative_path,
      absolutePath: path,
      size: Number(r.size),
      sha256: r.sha256,
      templateVersionId: r.template_version_id,
      report: publicReport(parseJson<GenerationReport | null>(r.report, null)),
      stateAtCreation: r.state_at_creation,
      note: r.note,
      createdAt: r.created_at,
      createdBy: r.created_by,
      // Affichage (marque « fichier altéré », boutons) : empreinte mémorisée admise ; ouverture, aperçu et exports
      // passent par `pathToOpen`/`versionFile`, les divergences et la recréation de la copie de travail par un contrôle
      // propre, qui relisent les octets. Aucun code du serveur ne décide sur `intact`.
      intact: this.checkFile(path, r, true) === 'same',
      // D-288 (Doc-F, ajout) : fichier d'origine gardé d'une version importée par conversion.
      ...this.originalField(r.document_id, r.id),
      // D-288 (doc-h2, ajout) : provenance d'une version fusionnée (deux versions de départ, version commune).
      ...this.mergeField(r.document_id, r.id),
    };
  }

  private summary(item: Item, def: MethodDefinition, details: DetailsRow | undefined, versions: VersionRow[]): DocumentSummary {
    const type = findType(def, item.typeKey);
    const latest = versions[versions.length - 1];
    const template = details?.template_id ? this.s.db.get<TemplateRow>('SELECT * FROM document_templates WHERE id = ?', details.template_id) : undefined;
    const category = stateCategory(def, item.typeKey, item.state);
    const validated = category === 'done' ? this.lastValidatedVersion(item, def, versions) : null;
    return {
      item,
      typeLabel: type?.label ?? item.typeKey,
      stateLabel: findState(findWorkflow(def, item.typeKey), item.state)?.label ?? item.state,
      category,
      templateId: details?.template_id ?? null,
      templateName: template?.name ?? null,
      currentVersion: latest ? Number(latest.version) : null,
      archived: !!details?.archived_at,
      workingCopy: this.workingStatus(details, latest, true),
      awaitingReview: validated !== null && latest !== undefined && Number(latest.version) > validated,
      updatedAt: latest && latest.created_at > item.updatedAt ? latest.created_at : item.updatedAt,
    };
  }

  list(projectId: string, includeArchived = false): DocumentSummary[] {
    const project = this.s.projects.get(projectId);
    const def = this.s.projects.methodOf(project);
    const typeKeys = typesWithTrait(def, 'document').map((t) => t.key);
    // Conservation : un document déjà géré reste listé même si son type n'a plus le trait « document ».
    const managed = new Set(this.s.db.all<{ document_id: string }>('SELECT document_id FROM document_details WHERE project_id = ?', projectId).map((r) => r.document_id));
    if (typeKeys.length === 0 && managed.size === 0) return [];
    return this.s.items
      .list({ projectId })
      .filter((i) => typeKeys.includes(i.typeKey) || managed.has(i.id))
      .map((item) => this.summary(item, def, this.details(item.id), this.versionRows(item.id)))
      .filter((d) => includeArchived || !d.archived)
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  }

  get(documentId: string): DocumentDetail {
    const c = this.docContext(documentId);
    const rows = this.versionRows(documentId);
    const base = this.summary(c.item, c.def, c.details, rows);
    return {
      ...base,
      archivedAt: c.details?.archived_at ?? null,
      archivedBy: c.details?.archived_by ?? null,
      workingPath: c.details ? this.abs(c.details.working_path) : null,
      versions: rows.map((r) => this.toVersion(r)),
      lastValidatedVersion: this.lastValidatedVersion(c.item, c.def, rows),
      lastValidatedStateLabel: this.lastValidation(c.item, c.def, rows)?.stateLabel ?? null,
      ...this.staleBase(documentId, base.workingCopy, rows),
    };
  }

  /**
   * Port de lecture de la preuve exigée au jalon (mandat D-288, L2.4-c, L2.4-d ; `provideDocumentEvidence` du noyau) : pour chaque
   * élément cité qui est un document géré, nombre de versions, version courante et version validée, par les mêmes règles que la fiche
   * du document (`get`). Lecture seule : ni copie de travail relue, ni fichier touché ; un élément qui n'est pas un document est absent.
   */
  evidenceFacts(documentIds: readonly string[]): Map<string, { versions: number; currentVersion: number | null; lastValidatedVersion: number | null }> {
    const out = new Map<string, { versions: number; currentVersion: number | null; lastValidatedVersion: number | null }>();
    for (const id of documentIds) {
      let c: ReturnType<DocumentService['docContext']>;
      try {
        c = this.docContext(id);
      } catch (e) {
        if (e instanceof PosError) continue;
        throw e;
      }
      const rows = this.versionRows(id);
      out.set(id, { versions: rows.length, currentVersion: rows.length > 0 ? Number(rows[rows.length - 1]!.version) : null, lastValidatedVersion: this.lastValidatedVersion(c.item, c.def, rows) });
    }
    return out;
  }

  /**
   * Copie de travail **modifiée** qui part d'une version plus ancienne que la dernière (une version est arrivée d'un autre
   * poste depuis) : « votre copie part de la version N ; la version M est arrivée ». Sans objet (champ absent) pour une copie
   * intacte (rafraîchie à l'ouverture) ou qui part de la dernière version.
   */
  private staleBase(documentId: string, status: WorkingCopyStatus, rows: VersionRow[]): { workingCopyBase: { version: number; latestVersion: number } } | Record<string, never> {
    const latest = rows[rows.length - 1];
    const base = status === 'modified' && latest ? this.baseOf(documentId) : null;
    const from = base ? rows.find((r) => r.id === base.versionId) : undefined;
    return from && latest && Number(from.version) < Number(latest.version) ? { workingCopyBase: { version: Number(from.version), latestVersion: Number(latest.version) } } : {};
  }

  /**
   * Version validée : la plus récente version en place lorsque le document est entré dans un état de catégorie
   * « terminé » (d'après l'historique des transitions). Une version validée reste consultable (UC-27).
   */
  private lastValidatedVersion(item: Item, def: MethodDefinition, rows: VersionRow[]): number | null {
    return this.lastValidation(item, def, rows)?.version ?? null;
  }

  /** Dernière validation : version en place au passage à un état de catégorie `done`, et libellé de cet état. */
  private lastValidation(item: Item, def: MethodDefinition, rows: VersionRow[]): { version: number; stateLabel: string } | null {
    const wf = findWorkflow(def, item.typeKey);
    if (!wf || rows.length === 0) return null;
    const doneStates = new Set(wf.states.filter((s) => s.category === 'done').map((s) => s.key));
    const events = this.s.history.list({ entityId: item.id, limit: 100_000 });
    let validated: { version: number; stateLabel: string } | null = null;
    for (const e of events) {
      if (e.action !== 'transitioned') continue;
      const to = e.changes.find((ch) => ch.field === 'state')?.after;
      if (typeof to !== 'string' || !doneStates.has(to)) continue;
      const current = rows.filter((r) => r.created_at <= e.at).pop();
      if (current && (validated === null || Number(current.version) > validated.version)) {
        validated = { version: Number(current.version), stateLabel: wf.states.find((st) => st.key === to)?.label ?? to };
      }
    }
    return validated;
  }

  /** Crée l'objet document (noyau) et ses compléments ; retourne l'objet. */
  private createDocumentItem(
    project: Project,
    type: ObjectTypeDef,
    title: string,
    fields: FieldValues | undefined,
    templateId: string | null,
    extension: string,
    origin?: Provenance,
    /** Nom de la copie de travail imposé (rejeu : celui de l'origine) ; sinon dérivé de la référence et du titre. */
    workingName?: string,
  ): Item {
    const item = this.s.items.create({ projectId: project.id, typeKey: type.key, title, fields: fields ?? {}, ...(origin ? { origin } : {}) });
    const workingPath = `files/documents/${item.id}/${workingName ?? `${safeFileName(`${item.ref} ${title}`)}${extension}`}`;
    this.s.db.run(
      `INSERT INTO document_details (document_id, project_id, template_id, working_path, archived_at, archived_by, created_at, created_by)
       VALUES (?, ?, ?, ?, NULL, NULL, ?, ?)`,
      item.id,
      project.id,
      templateId,
      workingPath,
      this.s.now(),
      this.s.actor.name,
    );
    return item;
  }

  private nextVersion(documentId: string): number {
    const row = this.s.db.get<{ v: number | null }>('SELECT MAX(version) AS v FROM document_versions WHERE document_id = ?', documentId);
    return Number(row?.v ?? 0) + 1;
  }

  private versionPath(details: DetailsRow, version: number): { relativePath: string; fileName: string } {
    const working = basename(details.working_path);
    const fileName = `v${version}-${working}`;
    return { relativePath: `files/documents/${details.document_id}/versions/${fileName}`, fileName };
  }

  private insertVersion(v: {
    id: string;
    documentId: string;
    version: number;
    source: VersionSource;
    fileName: string;
    relativePath: string;
    /** Taille et empreinte des octets du fichier de version, tels qu'écrits. */
    stored: { size: number; sha256: string };
    templateVersionId: string | null;
    bindings: Binding[] | null;
    referenceValues: ReferenceValues | null;
    report: GenerationReport | null;
    text: string;
    state: string | null;
    note: string | null;
    projectId: string;
  }): void {
    this.s.db.run(
      `INSERT INTO document_versions (id, document_id, version, source, file_name, relative_path, size, sha256, template_version_id, bindings, reference_values, report,
        content_text, state_at_creation, note, created_at, created_by, project_id)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      v.id,
      v.documentId,
      v.version,
      v.source,
      v.fileName,
      v.relativePath,
      v.stored.size,
      v.stored.sha256,
      v.templateVersionId,
      v.bindings ? JSON.stringify(v.bindings) : null,
      v.referenceValues ? JSON.stringify(v.referenceValues) : null,
      v.report ? JSON.stringify(v.report) : null,
      v.text,
      v.state,
      v.note,
      this.s.now(),
      this.s.actor.name,
      v.projectId,
    );
  }

  /** Texte d'un fichier reçu d'un autre poste (rejeu, texte trop long pour voyager) ; vide si illisible. */
  textOfReceived(path: string): string {
    try {
      return this.textOf(path);
    } catch {
      return '';
    }
  }

  /**
   * Texte d'un fichier pour la recherche (formats connus) ; vide sinon, y compris au-delà de la capacité de l'outil de
   * lecture (`READ_TOOL_MAX_BYTES`) : le document est accepté sans texte (D-SD-5), la note de version le dit
   * (`capacityNote`). `name` : nom qui choisit le lecteur, quand `path` est une copie sous un nom temporaire (relevé,
   * D229-COPIES-SANS-LIEN (D)) ; la copie est alors lue sous un double de cette extension (lien physique, sinon copie),
   * retiré aussitôt : certains lecteurs choisissent leur lecture d'après l'extension du fichier lu (courriel `.msg`,
   * ODF à plat). Double seulement pour un format qu'un lecteur ou un adaptateur connaît, dans la capacité de lecture
   * (relance 2, décision (6)) ; sinon, ou double impossible : texte vide, comme avant.
   */
  private textOf(path: string, name = path): string {
    if (extname(name).toLowerCase() === '.one') throw new PosError('UNSUPPORTED', 'Le texte OneNote nécessite le lecteur asynchrone. Aucune version sans texte vérifié n’a été créée.');
    let read = path;
    try {
      if (extname(path).toLowerCase() !== extname(name).toLowerCase()) {
        if (!readerFor(name)) adapterFor(name); // format inconnu : refusé ici, texte vide
        if (statSync(path).size > READ_TOOL_MAX_BYTES) return '';
        const double = `${path}${extname(name)}`;
        try {
          linkSync(path, double);
        } catch {
          copyFileSync(path, double, constants.COPYFILE_EXCL);
        }
        read = double;
      }
      // Mission 4 de L (FMT-6) : formats importés comme pièce, lus par un lecteur en lecture seule.
      const reader = readerFor(name);
      if (reader) return reader.paragraphs(read).filter((t) => t.trim() !== '').join('\n');
      return adapterFor(name).read(read).text;
    } catch {
      return '';
    } finally {
      if (read !== path) removeTemp(read);
    }
  }

  /**
   * Aperçu du texte d'une version de document (mission 4 de L) : paragraphes lus par l'adaptateur de son format ou par
   * un lecteur en lecture seule ; format sans lecture : refus expliqué.
   */
  previewFile(
    documentId: string,
    versionId?: string,
    /** Version déjà résolue (`versionFile`) : l'empreinte n'est pas recalculée (MC20-L-9). */
    resolved?: { path: string; version: number; fileName: string },
  ): { version: number; fileName: string; paragraphs: string[] } {
    const v = resolved ?? this.versionFile(documentId, versionId);
    if (extname(v.fileName).toLowerCase() === '.one') throw new PosError('UNSUPPORTED', 'L’aperçu OneNote nécessite le lecteur asynchrone ; aucun texte partiel n’est affiché.');
    const reader = readerFor(v.fileName);
    let adapter;
    if (!reader) {
      try {
        adapter = adapterFor(v.fileName);
      } catch {
        // `.mpp` binaire : non pris en charge par décision (UC-06) ; la conduite est dite, pas seulement l'absence de lecteur.
        if (extname(v.fileName).toLowerCase() === '.mpp') {
          throw new PosError('UNSUPPORTED', `Aperçu indisponible : le format .mpp (Microsoft Project binaire) n’est pas pris en charge. Enregistrez le planning en XML de projet ou en MPX depuis l’outil de planification, puis ajoutez ce fichier (le fichier « ${v.fileName} » est conservé tel quel).`, { fileName: v.fileName });
        }
        throw new PosError('UNSUPPORTED', `Aperçu indisponible : le format de « ${v.fileName} » n’est pas lu par Project OS (voir « Types de fichiers lus »). Ouvrez le fichier dans l’éditeur du poste.`, { fileName: v.fileName });
      }
    }
    // Capacité de l'outil de lecture (D-SD-5 : celle de l'outil, jamais celle du document) : aperçu indisponible, dit
    // avant toute lecture ; le document reste entier.
    if (fileSize(v.path) > READ_TOOL_MAX_BYTES) throw previewTooLarge(v.fileName);
    let paragraphs: string[];
    try {
      paragraphs = reader ? reader.paragraphs(v.path) : adapter!.read(v.path).text.split('\n');
    } catch (e) {
      if (isToolCapacityError(e)) throw previewTooLarge(v.fileName);
      throw e;
    }
    return { version: v.version, fileName: v.fileName, paragraphs };
  }

  /**
   * D-345 : contrôles de `generate` pour un nouveau document, sans rien écrire (lecture d'une liste avant un lot) : modèle non
   * archivé, rattaché, publié et servant la méthode du projet ; projet modifiable. Rend la dernière version publiée.
   */
  checkNewGeneration(projectId: string, templateId: string): { name: string; version: number; slots: TemplateSlot[]; bindings: Binding[] } {
    const t = this.templateRow(templateId);
    if (t.archived_at) throw new PosError('IMMUTABLE', 'Ce modèle est archivé : désarchivez-le pour l’utiliser de nouveau.');
    this.requireAssociation(t, 'générer un document');
    const tv = this.templateVersions(t.id).filter((v) => v.status === 'published').pop();
    if (!tv) throw new PosError('VALIDATION', `Le modèle « ${t.name} » n’a aucune version publiée.`);
    const project = this.s.projects.get(projectId);
    this.s.projects.assertWritable(project);
    if (!this.serving(t, project)) throw new PosError('VALIDATION', `Le modèle « ${t.name} » est rattaché à une autre méthode que celle du projet.`);
    return { name: t.name, version: Number(tv.version), slots: parseJson<TemplateSlot[]>(tv.slots, []), bindings: parseJson<Binding[]>(tv.bindings, []) };
  }

  generate(p: {
    projectId: string;
    templateId: string;
    documentId?: string | undefined;
    title?: string | undefined;
    fields?: FieldValues | undefined;
    templateVersion?: number | undefined;
    carryOver?: CarryOverParam | undefined;
    restrictLists?: ListRestriction[] | undefined;
    /** D-345 (`documents.generateMerged`) : valeurs d'une ligne de liste, nouveau document seulement. */
    merge?: StoredMerge | undefined;
  }): {
    document: DocumentDetail;
    version: DocumentVersion;
    report: GenerationReport;
  } {
    // Trois temps (C3) : *préparer* (lire, copier à côté la modification hors application, empreintes), *déclarer*
    // (`journalUnder`), *écrire en une seule transaction* (relevé éventuel **et** nouvelle version).
    // Une modification hors application non encore enregistrée est conservée d'abord : rien n'est perdu. Décision
    // prise sur les octets relus (jamais une empreinte mémorisée) : la copie de travail va être remplacée ; copie
    // présente mais illisible : génération refusée.
    // UC08-REGEN (tranche REGEN) : la lecture de chaque élément repris est décidée avant toute écriture, donc avant cette
    // conservation (qui peut enregistrer une version) ; sources non résolues ici : décidée dans la transaction.
    // Restriction des listes (BAO-14 étape 4) : toujours un nouveau document ; une régénération reprend la restriction rangée.
    if (p.restrictLists && p.documentId) throw new PosError('VALIDATION', 'Une génération restreinte crée toujours un nouveau document.');
    if (p.merge && p.documentId) throw new PosError('VALIDATION', 'Une génération depuis une liste crée toujours un nouveau document.');
    // Reprise (B3) : décidée et vérifiée avant toute écriture ; le serveur refait le calcul, le client n'envoie que des clés.
    const carry = p.carryOver ? this.prepareCarryOver(p, p.carryOver) : null;
    let readsChecked = false;
    let releve: ReleveStaging | null = null;
    if (p.documentId) {
      const sources = this.regenerationSources(p as typeof p & { documentId: string });
      if (sources) {
        this.assertReadsEveryUsedItem(sources.bindings, sources.ctx);
        readsChecked = true;
      }
      releve = this.prepareReleve(p.documentId, 'refuse');
    }
    const written: string[] = [];
    try {
      const result = this.inOneInstant(() => {
        const t = this.templateRow(p.templateId);
        if (t.archived_at) throw new PosError('IMMUTABLE', 'Ce modèle est archivé : désarchivez-le pour l’utiliser de nouveau.');
        this.requireAssociation(t, 'générer un document');
        const published = this.templateVersions(t.id).filter((v) => v.status === 'published');
        // Projet historique : une version publiée antérieure peut être choisie explicitement.
        const tv = p.templateVersion ? published.find((v) => Number(v.version) === p.templateVersion) : published[published.length - 1];
        if (!tv) {
          throw new PosError('VALIDATION', p.templateVersion ? `Le modèle « ${t.name} » n’a pas de version publiée ${p.templateVersion}.` : `Le modèle « ${t.name} » n’a aucune version publiée.`);
        }
        const project = this.s.projects.get(p.projectId);
        this.s.projects.assertWritable(project);
        if (!this.serving(t, project)) throw new PosError('VALIDATION', `Le modèle « ${t.name} » est rattaché à une autre méthode que celle du projet.`);
        const def = this.s.projects.methodOf(project);
        const type = this.documentType(def, t.type_key);
        const adapter = adapterOf(t.format);
        const templatePath = this.templateFile(tv);

        let item: Item;
        let details: DetailsRow;
        let creating = false;
        if (p.documentId) {
          const c = this.docContext(p.documentId);
          if (c.item.projectId !== project.id) throw new PosError('VALIDATION', 'Ce document appartient à un autre projet.');
          if (c.item.typeKey !== t.type_key) throw new PosError('VALIDATION', 'Ce modèle ne correspond pas au type de ce document.');
          this.assertDocWritable(c);
          item = c.item;
          if (!c.details) {
            // Document créé hors du module : ses compléments sont créés à la première génération.
            this.s.db.run(
              `INSERT INTO document_details (document_id, project_id, template_id, working_path, archived_at, archived_by, created_at, created_by) VALUES (?, ?, ?, ?, NULL, NULL, ?, ?)`,
              item.id, project.id, t.id, `files/documents/${item.id}/${safeFileName(`${item.ref} ${item.title}`)}${adapter.outputExtension}`, this.s.now(), this.s.actor.name,
            );
          } else if (c.details.template_id !== t.id) {
            this.s.db.run('UPDATE document_details SET template_id = ? WHERE document_id = ?', t.id, item.id);
          }
          details = this.details(item.id)!;
        } else {
          item = this.createDocumentItem(project, type, p.title ?? t.name, p.fields, t.id, adapter.outputExtension);
          details = this.details(item.id)!;
          creating = true;
        }

        const plans: VersionPlan[] = [];
        let next = this.nextVersion(item.id);
        // Relevé de la copie modifiée hors application : même transaction, même opération que la nouvelle version.
        if (releve) plans.push(this.planFileVersion(item, details, releve.staged, 'external', releve.text, releve.note, next++));
        const version = next;
        const slots = parseJson<TemplateSlot[]>(tv.slots, []);
        const allBindings = parseJson<Binding[]>(tv.bindings, []);
        const bindings = keptBindings(allBindings, slots);
        // Restriction : reçue (nouveau document) ou rangée avec la dernière version générée (régénération), jamais élargie.
        let restriction: ListRestriction[] | null = p.restrictLists ?? null;
        let restrictedFrom: number | null = null;
        if (!restriction && p.documentId) {
          const last = this.versionRows(item.id).filter((r) => r.source === 'generated').pop();
          restriction = last ? storedRestriction(last.report) : null;
          if (restriction) restrictedFrom = Number(last!.version);
        }
        const ctx = this.dataContext(project, def, type, item, version, restrictionMap(restriction));
        // D-345 : valeurs d'une ligne de liste, reçues (nouveau document) ou rangées avec la dernière version générée (régénération).
        let merge: StoredMerge | null = p.merge ?? null;
        if (merge) {
          const unknown = Object.keys(merge.values).filter((k) => !slots.some((s) => s.kind === 'scalar' && s.slot === k));
          if (unknown.length) throw new PosError('VALIDATION', `Le modèle « ${t.name} » n’a pas d’emplacement simple nommé ${unknown.map((k) => `« ${k} »`).join(', ')}.`);
        } else if (p.documentId) {
          const last = this.versionRows(item.id).filter((r) => r.source === 'generated').pop();
          merge = last ? storedMerge(parseJson<Record<string, unknown> | null>(last.report, null)) : null;
        }
        const linked = buildRenderModel(bindings, ctx);
        const built = merge ? applyMergedValues(linked, slots, merge, bindings) : linked;
        // UC08-REGEN : création (document créé dans cette transaction, annulé avec elle) ou régénération dont les
        // sources n'ont pas été résolues avant la conservation — avant le premier fichier écrit.
        if (!readsChecked) this.assertReadsEveryUsedItem(bindings, ctx);
        const { relativePath, fileName } = this.versionPath(details, version);
        // Dossier des versions (ou du document) remplacé par un lien : refus avant le temporaire (D229-COPIES-SANS-LIEN (4)).
        this.assertFolderInPlace(item.id, dirname(relativePath));
        const target = this.absWrite(relativePath);
        mkdirSync(join(target, '..'), { recursive: true });
        const temp = `${target}.gen`;
        written.push(temp);
        const rendered = adapter.render(templatePath, carry ? applyCarriedValues(built, carry.slotValues).model : built.model, temp);
        const content = readFileSync(temp);
        // Relecture de contrôle : le fichier produit doit être lisible et contenir ses emplacements balisés.
        const readBack = adapter.read(temp);
        removeQuietly(temp);
        const issues = validateBindings(allBindings, slots, { def, docTypeKey: t.type_key });
        const report = this.report(t, tv, def.version, rendered, issues, built.rows, built.missing);
        if (carry) {
          report.carryOver = carry.trace;
          report.notices = [...(report.notices ?? []), carryOverSentence(carry.trace)];
        }
        const mergedSlots = merge ? slots.filter((s) => s.kind === 'scalar' && s.slot in merge!.values).map((s) => s.slot) : [];
        if (merge && mergedSlots.length) report.notices = [...(report.notices ?? []), mergeNotice(merge, mergedSlots)];
        // Rangés : identifiants des lignes écrites, par type restreint (au plus le nombre de lignes du document).
        const kept = restriction ? restriction.map((r) => ({ typeKey: r.typeKey, itemIds: writtenIds(bindings, ctx, r.typeKey) })) : null;
        if (kept) {
          report.restricted = kept.map((r) => ({ typeKey: r.typeKey, label: findType(def, r.typeKey)?.label ?? r.typeKey, rows: r.itemIds.length }));
          const notes: string[] = [];
          if (restrictedFrom !== null) notes.push(`Listes limitées comme à la version ${restrictedFrom} : seuls les éléments alors retenus sont repris.`);
          for (const b of bindings) {
            if (b.kind === 'list' && kept.some((r) => r.typeKey === b.typeKey) && (built.rows[b.slot]?.length ?? 0) === 0) notes.push(`La liste « ${b.label || b.slot} » est limitée et ne contient aucune ligne.`);
          }
          if (notes.length) report.notices = [...(report.notices ?? []), ...notes];
        }
        plans.push({
          id: this.s.newEntityId(),
          number: version,
          source: 'generated',
          fileName,
          relativePath,
          stored: { size: content.length, sha256: sha256(content) },
          content,
          templateVersionId: tv.id,
          bindings,
          referenceValues: built.values,
          report: kept || merge ? ({ ...report, ...(kept ? { [RESTRICTION_REPORT_KEY]: kept } : {}), ...(merge ? { [MERGE_REPORT_KEY]: merge } : {}) } as GenerationReport) : report,
          text: readBack.text,
          state: item.state,
          note: null,
        });
        // Déclarer, puis écrire : relevé éventuel et nouvelle version dans la même transaction.
        if (creating) this.declareCreation(project.id, item, type.key, p.title ?? t.name, p.fields, undefined, t.id, details, plans);
        else this.declareVersions(project.id, item.id, plans);
        for (const plan of plans) this.writeVersion(plan, details, written);
        if (releve) this.record(project.id, DOCUMENT_ENTITY, item.id, 'external_change', `Modification hors application enregistrée comme version ${plans[0]!.number}`, { ref: item.ref, version: plans[0]!.number });
        const versionId = plans[plans.length - 1]!.id;
        const missingCount = report.missing.length;
        this.record(
          project.id,
          DOCUMENT_ENTITY,
          item.id,
          'generated',
          // Tranche suites-libelles (suite de doc-b3) : les sections « à rédiger » sont dites à part, jamais comptées comme valeurs absentes.
          `Version ${version} générée depuis le modèle « ${t.name} » v${tv.version}${(() => {
            const toWrite = report.missing.filter(isRedactionMissing).length;
            const absent = missingCount - toWrite;
            const parts = [absent ? plural(absent, 'valeur absente signalée', 'valeurs absentes signalées') : '', toWrite ? plural(toWrite, 'section à rédiger', 'sections à rédiger') : ''].filter(Boolean);
            return parts.length ? ` — ${parts.join(', ')}` : '';
          })()}${carry ? carryOverEventSuffix(carry.trace) : ''}`,
          { ref: item.ref, version, templateId: t.id, templateVersion: Number(tv.version), missing: missingCount },
        );
        if (this.lastValidatedVersion(item, def, this.versionRows(item.id).filter((r) => r.id !== versionId)) !== null && stateCategory(def, item.typeKey, item.state) === 'done') {
          this.record(project.id, DOCUMENT_ENTITY, item.id, 'new_version_after_validation', `Nouvelle version ${version} créée alors que le document est dans un état terminé : la version validée reste consultable`, {
            version,
          });
        }
        // D4 (BAO-13, D-274 réponse 6) : totaux demandés par le modèle et non repris pour ce compte (droit du compte, jamais l'existence d'une ligne).
        const budgetUnread = bindings.some((b) => b.kind === 'scalar' && parseDerivedSource(b.source)?.scope === 'budget') && ctx.budget?.() === null;
        // D-345 : dossier du document créé, retiré si le lot qui l'a créé est annulé (la ligne disparaît avec la base).
        const createdDir = creating ? dirname(this.abs(details.working_path)) : null;
        return { documentId: item.id, versionId, report, budgetUnread, createdDir };
      });
      if (result.createdDir) {
        const dir = result.createdDir;
        this.s.onBatchAbort(() => rmSync(dir, { recursive: true, force: true }));
      }
      const document = this.get(result.documentId);
      // Phrase dite au seul compte qui génère : sur une copie du compte rendu de la réponse, jamais dans le compte rendu rangé (`plans[].report`).
      const report = result.budgetUnread ? { ...result.report, notices: [...(result.report.notices ?? []), 'Totaux du budget non repris : votre compte ne lit pas tout le budget du projet.'] } : result.report;
      return { document, version: document.versions.find((v) => v.id === result.versionId)!, report };
    } catch (e) {
      // Aucune écriture partielle : fichiers produits retirés si la transaction échoue. La copie de travail
      // d'un document existant n'a pas été touchée avant la transaction (relevé copié à côté seulement).
      for (const f of written) removeQuietly(f);
      throw e;
    } finally {
      if (releve) removeTemp(releve.staged.path);
    }
  }

  /**
   * Contenu d'un document importé : octets préparés par un lecteur asynchrone (`.one`), ou fichier choisi copié **en flux**
   * dans l'espace (`StagedFile`, jamais chargé en mémoire), sans borne de taille (D-SD-5 : aucune limite de taille d'un
   * document en usage individuel). La capacité d'un outil de lecture ne refuse jamais le document : au-delà, son texte
   * est vide et la note de version le dit (`capacityNote`). Un `.one` garde son texte vérifié par le lecteur jusqu'à sa
   * capacité (16 Mio) : de 16 Mio au plus, il n'est accepté qu'avec les octets préparés par le lecteur ; au-delà (D-SD-14 A,
   * T2c), il est copié en flux sans lecteur, sans texte, avec la note de la décision (`ONE_TOO_LARGE_NOTE`), à condition
   * que la taille relevée avant la copie **et** celle des octets copiés dépassent 16 Mio. Des octets préparés de plus de
   * 16 Mio restent refusés : le lecteur ne peut pas les avoir lus. L'appelant retire le fichier copié s'il n'est pas
   * publié (`removeTemp`).
   * D234-IMPORT-DOCUMENT-SANS-LIEN (décision du propriétaire, section D-226, point 16, option (a)) : un fichier choisi sous le
   * dossier des documents ou celui de l'espace, par son chemin ou son chemin réel, est copié sur le descripteur contrôlé, jamais
   * à travers un lien, une jonction hors de sa place ni un second nom (`stageChosenImport`), et son texte de recherche est tiré de
   * la copie écrite. Un fichier choisi ailleurs est copié et lu comme avant, lien compris (point 17 (d) : le choix de la personne).
   */
  private importedContent(sourcePath: string, converted?: ConvertedPieceText | PreparedPieceContent, original?: string): { content: Buffer | StagedFile; text: string; note: string | null; original: KeptOriginal | null } {
    // D-288 (Doc-F, ajout) : fichier d'origine d'un ancien format converti (D-305), copié tel quel avant tout le reste ; retiré
    // par l'appelant (`discard`) s'il n'est pas gardé, et ici si l'import échoue avant de rendre la main.
    const kept = original === undefined ? null : this.stageOriginal(original);
    try {
      return { ...this.importedBody(sourcePath, converted), original: kept };
    } catch (e) {
      if (kept) removeTemp(kept.path);
      throw e;
    }
  }

  private importedBody(sourcePath: string, converted?: ConvertedPieceText | PreparedPieceContent): { content: Buffer | StagedFile; text: string; note: string | null } {
    if (converted && 'bytes' in converted) {
      if (converted.sourceName !== basename(sourcePath) || sha256(converted.bytes) !== converted.sha256) throw new PosError('CONFLICT', 'Les octets préparés du document ne correspondent plus à la lecture. Relancez l’import.');
      if (extname(sourcePath).toLowerCase() === '.one' && converted.bytes.length > MAX_ONE_INPUT_BYTES) {
        throw new PosError(
          'VALIDATION',
          `Le fichier OneNote pèse ${Math.ceil(converted.bytes.length / 1024 / 1024)} Mio, au-delà de la capacité du lecteur OneNote (${MAX_ONE_INPUT_BYTES / 1024 / 1024} Mio) : il ne peut pas être enregistré sans texte vérifié. Aucun document n’a été créé.`,
          { size: converted.bytes.length, maxBytes: MAX_ONE_INPUT_BYTES },
        );
      }
      return { content: converted.bytes, text: converted.text, note: converted.note };
    }
    // Un appel direct ne doit pas contourner le lecteur asynchrone et enregistrer un ONE lisible sans index vérifié : seul
    // un fichier ordinaire de plus de 16 Mio, relevé sans suivre les liens, prend le chemin « trop gros pour le lecteur ».
    const isOne = extname(sourcePath).toLowerCase() === '.one';
    const oneRefusal = () => new PosError('UNSUPPORTED', 'L’import OneNote nécessite le lecteur asynchrone. Aucun document n’a été créé.');
    if (isOne && (converted || !oneBeyondReader(sourcePath))) throw oneRefusal();
    // D234-IMPORT-DOCUMENT-SANS-LIEN : source choisie sous une racine (par le texte ou le chemin réel), copiée sur le descripteur
    // contrôlé, jamais lue à travers un lien ni un second nom (`stageChosenImport`) ; hors des racines (`null`), rien ne change.
    const newTemp = (): string => join(this.absWrite('files/documents'), `.import-${randomUUID()}${TEMP_SUFFIX}`);
    const notRead = () => new PosError('NOT_FOUND', 'Fichier introuvable ou illisible.', { path: sourcePath });
    if (isOne) {
      let staged = this.stageChosenImport(sourcePath, newTemp, false);
      if (staged === null) {
        const temp = newTemp();
        const copied = copyToNewFile(sourcePath, temp, 'le document n’a pas été importé', { noFollow: true });
        if (typeof copied !== 'object') throw notRead();
        staged = { path: temp, ...copied };
      }
      // Fichier remplacé par un plus petit entre le relevé et la copie : il relève du lecteur, refus comme avant.
      if (staged.size <= MAX_ONE_INPUT_BYTES) {
        removeTemp(staged.path);
        throw oneRefusal();
      }
      return { content: staged, text: '', note: ONE_TOO_LARGE_NOTE };
    }
    const controlled = this.stageChosenImport(sourcePath, newTemp, true);
    let staged: StagedFile;
    if (controlled !== null) staged = controlled;
    else {
      fileSize(sourcePath);
      const temp = newTemp();
      const copied = copyToNewFile(sourcePath, temp, 'le document n’a pas été importé');
      if (typeof copied !== 'object') throw notRead();
      staged = { path: temp, ...copied };
    }
    try {
      // Sous une racine, le texte de recherche est tiré de la copie écrite, jamais d'une relecture du chemin choisi (même forme que
      // le relevé d'une copie de travail, `prepareReleve`).
      const text = converted?.text ?? (controlled !== null ? this.textOf(staged.path, sourcePath) : this.textOf(sourcePath));
      return { content: staged, text, note: converted ? converted.note : capacityNote(sourcePath, staged.size) };
    } catch (e) {
      removeTemp(staged.path);
      throw e;
    }
  }

  importFile(p: {
    projectId: string;
    typeKey: string;
    sourcePath: string;
    title: string;
    fields?: FieldValues | undefined;
    origin?: { kind: 'import'; importId: string; sourceLabel: string } | undefined;
    /** Note « Converti depuis… » d'un ancien format (le gestionnaire convertit avant d'appeler), reportée sur la version 1. */
    conversionNote?: string | undefined;
    /** D-288 (Doc-F, ajout) : fichier d'origine d'un ancien format converti, gardé tel quel avec la version 1. */
    original?: string | undefined;
  }, converted?: ConvertedPieceText | PreparedPieceContent): DocumentDetail {
    refuseProgramFile(p.sourcePath);
    const imported = this.importedContent(p.sourcePath, converted, p.original);
    const { content, text } = imported;
    const note = [p.conversionNote, imported.note].filter(Boolean).join('\n') || null;
    const written: string[] = [];
    const undoWorking: (() => void)[] = [];
    const discard: string[] = Buffer.isBuffer(content) ? [] : [content.path];
    if (imported.original) discard.push(imported.original.path);
    try {
      const id = this.inOneInstant(() => {
        const project = this.s.projects.get(p.projectId);
        this.s.projects.assertWritable(project);
        const def = this.s.projects.methodOf(project);
        const type = this.documentType(def, p.typeKey);
        // Provenance facultative (reprise d'un projet existant, chantier H) : enregistrée sur l'objet par le noyau.
        const item = this.createDocumentItem(project, type, p.title, p.fields, null, extname(p.sourcePath).toLowerCase(), p.origin);
        const details = this.details(item.id)!;
        const plan = this.planFileVersion(item, details, content, 'imported', text, note, 1);
        this.declareCreation(project.id, item, type.key, p.title, p.fields, p.origin, null, details, [plan]);
        this.writeVersion(plan, details, written, extname(p.sourcePath).toLowerCase() === '.one' ? { undo: undoWorking, discard } : undefined);
        const anchor = imported.original ? this.keepOriginal(item.id, plan.id, imported.original, written) : null;
        this.record(project.id, DOCUMENT_ENTITY, item.id, 'imported', `Document importé : ${basename(p.sourcePath)} (version 1)`, { ref: item.ref, fileName: basename(p.sourcePath), ...(anchor ? { original: anchor } : {}) });
        return item.id;
      });
      return this.get(id);
    } catch (e) {
      for (const f of written) removeQuietly(f);
      for (const undo of undoWorking.reverse()) undo();
      throw e;
    } finally {
      for (const f of discard) removeTemp(f);
    }
  }

  /**
   * SCHEMAS (ajout, UC-16 et UC-21) : crée un schéma — document du type choisi, version 1 — depuis un contenu **en mémoire**. Même
   * enchaînement qu'`importFile`, sans chemin : le contenu est validé par le noyau (`encodeDiagram` : bornes, forme stricte, structure,
   * taille en octets) **avant toute écriture**, et ce sont les octets écrits par le noyau qui sont rangés, jamais ceux de l'appelant.
   * Texte de recherche : le plan textuel (ni titre ni identifiant de tâche). Se journalise sous `documents.recordCreation`.
   */
  createDiagram(p: { projectId: string; typeKey: string; title: string; fields?: FieldValues | undefined; content: unknown }): DocumentDetail {
    const encoded = encodeDiagram(p.content);
    const content = Buffer.from(encoded.bytes);
    const text = diagramOutline(encoded.model);
    const written: string[] = [];
    try {
      const id = this.inOneInstant(() => {
        const project = this.s.projects.get(p.projectId);
        this.s.projects.assertWritable(project);
        const def = this.s.projects.methodOf(project);
        const type = this.documentType(def, p.typeKey);
        const item = this.createDocumentItem(project, type, p.title, p.fields, null, DIAGRAM_FILE_EXTENSION);
        const details = this.details(item.id)!;
        const plan = this.planFileVersion(item, details, content, 'imported', text, null, 1);
        this.declareCreation(project.id, item, type.key, p.title, p.fields, undefined, null, details, [plan]);
        this.writeVersion(plan, details, written);
        this.record(project.id, DOCUMENT_ENTITY, item.id, 'imported', 'Schéma créé', { ref: item.ref });
        return item.id;
      });
      return this.get(id);
    } catch (e) {
      for (const f of written) removeQuietly(f);
      throw e;
    }
  }

  /**
   * Une seule transaction, à un seul instant (celui de l'opération : lignes identiques à l'octet sur tous les postes,
   * C9) : tout ce qu'écrit un geste de document l'est ici, relevé éventuel de la copie de travail compris (C3).
   */
  private inOneInstant<T>(fn: () => T): T {
    return this.s.atInstant(this.s.now(), () => this.s.tx(fn));
  }

  /**
   * Version décidée avant toute écriture : numéro, chemin (dérivé), identifiant (`newEntityId()`, imposé au rejeu, C2),
   * empreinte. `content` : octets en mémoire, ou fichier déjà copié en flux (`StagedFile`).
   */
  private planFileVersion(item: Item, details: DetailsRow, content: Buffer | StagedFile, source: VersionSource, text: string, note: string | null, number: number): VersionPlan {
    const { relativePath, fileName } = this.versionPath(details, number);
    return {
      id: this.s.newEntityId(),
      number,
      source,
      fileName,
      relativePath,
      stored: Buffer.isBuffer(content) ? { size: content.length, sha256: sha256(content) } : { size: content.size, sha256: content.sha256 },
      content,
      templateVersionId: null,
      bindings: null,
      referenceValues: null,
      report: null,
      text,
      state: item.state,
      note: this.recordableNote(note),
    };
  }

  /**
   * Note de version telle que l'opération « enregistrer » la porte (rognée, bornée à `DOCUMENT_RECORD_LIMITS.note`) : la
   * ligne locale est écrite avec cette même valeur, pour qu'elle soit identique à l'octet sur tous les postes (C9).
   */
  private recordableNote(note: string | null): string | null {
    const trimmed = note?.trim().slice(0, DOCUMENT_RECORD_LIMITS.note).trim();
    return trimmed ? trimmed : null;
  }

  /**
   * Écrit une version décidée : fichier de version, puis copie de travail (sauf relevé `external`, dont la copie est la
   * source) et sa base, puis la ligne. `oneUndo` (import d'un `.one`) : la copie de travail précédente est d'abord
   * copiée en flux à côté d'elle, pour être rétablie si la transaction échoue (`undo`) ; ce double est retiré dans tous
   * les cas par l'appelant (`discard`).
   */
  private writeVersion(plan: VersionPlan, details: DetailsRow, written: string[], oneUndo?: { undo: (() => void)[]; discard: string[] }): void {
    // Rien n'est écrit à travers un lien de dossier (version, copie de travail ; D229-COPIES-SANS-LIEN (4)).
    this.assertFolderInPlace(details.document_id, dirname(plan.relativePath));
    const target = this.absWrite(plan.relativePath);
    const { content, stored } = plan;
    if (Buffer.isBuffer(content)) writeFileAtomic(target, content, { readOnly: true, failure: WRITE_FAILURE });
    else publishVersionFile(content, target);
    written.push(target);
    if (plan.source !== 'external') {
      const workingPath = this.absWrite(details.working_path);
      if (oneUndo) {
        let previous: string | null = null;
        if (existsSync(workingPath)) {
          previous = tempBeside(workingPath);
          oneUndo.discard.push(previous);
          const kept = copyToNewFile(workingPath, previous, 'la copie de travail n’a pas été remplacée', { noFollow: true });
          if (typeof kept !== 'object') throw new PosError('CONFLICT', 'La copie de travail n’a pas pu être relue avant d’être remplacée (fichier verrouillé ou modifié pendant la lecture ?) : rien n’a été remplacé. Réessayez.', { path: workingPath });
        }
        const kept = previous;
        oneUndo.undo.push(() => {
          if (kept) {
            try {
              replaceWithFile(kept, workingPath);
            } catch {
              /* le double reste à côté de la copie jusqu'à son retrait : le refus d'origine prime */
            }
          } else removeQuietly(workingPath);
          this.digests.delete(workingPath);
        });
      }
      if (Buffer.isBuffer(content)) writeFileAtomic(workingPath, content, { readOnly: false, replaceReadOnly: true, failure: WRITE_FAILURE });
      else {
        copyCheckedTo(target, workingPath, stored, 'la copie de travail n’a pas été remplacée', {
          missing: () => new PosError('INTERNAL', WRITE_FAILURE, { path: target }),
          altered: () => new PosError('WORKSPACE_INVALID', 'Le fichier de la nouvelle version a changé sur le disque pendant sa recopie : la copie de travail n’a pas été remplacée.', { path: target }),
        });
      }
      this.digests.delete(workingPath);
    }
    // La copie de travail vient de cette version (relevé : elle en est la source) : c'est sa nouvelle base.
    this.setBase(details.document_id, { id: plan.id, size: stored.size, sha256: stored.sha256 });
    this.insertVersion({
      id: plan.id,
      documentId: details.document_id,
      version: plan.number,
      source: plan.source,
      fileName: plan.fileName,
      relativePath: plan.relativePath,
      stored,
      templateVersionId: plan.templateVersionId,
      bindings: plan.bindings,
      referenceValues: plan.referenceValues,
      report: plan.report,
      text: plan.text,
      state: plan.state,
      note: plan.note,
      projectId: details.project_id,
    });
  }

  /* ------------------------------------------------------------ Réplication : déclarer, rejouer */

  /**
   * Versions décidées → forme de l'opération « enregistrer » : aucun chemin, aucun octet (le contenu est désigné par
   * `fileRefs`, au premier niveau). Texte de recherche > 1 Mio : `null`, recalculé par le récepteur.
   */
  private recordedVersions(plans: readonly VersionPlan[]): { versions: RecordedVersion[]; fileRefs: FileRef[] } {
    const fileRefs: FileRef[] = [];
    const versions = plans.map((v): RecordedVersion => {
      const common = {
        versionId: v.id,
        number: v.number,
        source: v.source,
        fileName: v.fileName,
        templateVersionId: v.templateVersionId,
        bindings: v.bindings,
        referenceValues: v.referenceValues,
        report: v.report as Record<string, unknown> | null,
        text: v.text.length <= DOCUMENT_RECORD_LIMITS.textBytes ? v.text : null,
        stateAtCreation: v.state,
        note: v.note,
      };
      fileRefs.push({ sha256: v.stored.sha256, size: v.stored.size, fileName: v.fileName });
      return { ...common, contentIndex: fileRefs.length - 1 };
    });
    return { versions, fileRefs };
  }

  /**
   * « Journaliser sous » (REP-IMP) : le geste local se journalise sous l'opération « enregistrer » du module, rejouée sur
   * les autres postes. Seul un appel de premier niveau peut le faire ; un service appelé directement (essais, autre
   * module) n'est pas journalisé.
   */
  private declareRecord(method: 'documents.recordCreation' | 'documents.recordVersion' | 'documents.recordTemplate' | 'documents.recordTemplateVersion', params: unknown): void {
    const info = this.s.callInfo();
    if (info.operationId === null || info.depth !== 0 || info.replayed) return;
    this.s.journalUnder(method, params);
  }

  /**
   * Espace partagé avec l'équipe (D-49) : espace d'équipe dont un point est configuré — ce que le journal de synchronisation
   * retient (`journalTransaction` de `sync`). Les modèles de cet espace parviennent aux autres postes ; sinon rien n'est
   * journalisé ni avertissement donné. Même lecture que `imports` (réglages d'accès, point configuré).
   */
  isShared(): boolean {
    // V1 sans travail en équipe (audit du 2026-12-11, D-312) : jamais partagé.
    return false;
  }

  /* ------------------------------------------------------------ Réplication des modèles (DOC-2) */

  /** Mention portée par la copie d'un fichier dont les métadonnées identifiantes ont été retirées (texte unique : l'écran et le rejeu le relisent). */
  private static readonly REMOVED_METADATA_NOTICE = /^Métadonnées identifiantes retirées de cette copie : (.*)\. Le contenu visible \(texte, noms, logos, images\) n’a pas été modifié/s;

  /**
   * Version de modèle décidée → forme de l'opération « enregistrer » : aucun chemin, aucun octet (le contenu est désigné par
   * `fileRefs`). Les textes sont bornés comme le contrat.
   */
  private recordedTemplateVersion(versionId: string, number: number, stored: Awaited<ReturnType<DocumentService['storeTemplateFile']>>, bindings: Binding[], note: string | null): { version: RecordedTemplateVersion; fileRefs: FileRef[] } {
    const clamp = (t: string) => (t.length > 2000 ? t.slice(0, 2000) : t);
    const common = {
      versionId,
      number,
      fileName: stored.fileName,
      slots: stored.inspection.slots as unknown[],
      problems: stored.inspection.problems.map(clamp),
      notices: [
        ...stored.inspection.notices,
        ...(stored.removed.length
          ? [`Métadonnées identifiantes retirées de cette copie : ${stored.removed.join(' ; ')}. Le contenu visible (texte, noms, logos, images) n’a pas été modifié : relisez-le avant de partager le modèle.`]
          : []),
      ].map(clamp),
      bindings,
      note,
    };
    return { version: { ...common, contentIndex: 0 } as RecordedTemplateVersion, fileRefs: [{ sha256: stored.sha, size: stored.size, fileName: stored.fileName }] };
  }

  /**
   * Nouveau modèle (import, bibliothèque, copie) : le geste local décide, **valide les paramètres du contrat**, se journalise
   * sous `documents.recordTemplate` (avant toute transaction), puis écrit par le **même chemin** que le rejeu
   * (`applyTemplateRecord`) à partir des paramètres validés : mêmes lignes, octet pour octet, chez tous les postes. Fichier
   * écrit avant ; retiré si l'écriture échoue.
   */
  private writeNewTemplate(draft: Omit<RecordTemplateParams, 'fileRefs'> & { fileRefs: FileRef[] }, stored: Awaited<ReturnType<DocumentService['storeTemplateFile']>>): void {
    try {
      const params = documentsParams['documents.recordTemplate'].parse({ ...draft, originRef: draft.originRef == null ? null : draft.originRef.slice(0, 200) });
      this.declareRecord('documents.recordTemplate', params);
      this.inOneInstant(() => this.applyTemplateRecord(params, { verifyIds: false }));
    } catch (e) {
      this.removeTemplateFile(stored.relativePath);
      throw e;
    }
  }

  /** Fichier d'une version de modèle reçue : taille et empreinte du contenu désigné, ou de la mention « sans contenu » ; chemin dérivé, jamais reçu. */
  private recordedTemplateFile(templateId: string, v: RecordedTemplateVersion, fileRefs: readonly FileRef[]): { relativePath: string; size: number; sha256: string } {
    const ref = fileRefs[v.contentIndex];
    if (!ref) throw new PosError('VALIDATION', 'Version de modèle sans contenu.', { versionId: v.versionId });
    if (ref.fileName !== v.fileName) throw new PosError('VALIDATION', 'Le contenu désigné ne correspond pas au fichier de la version du modèle.', { versionId: v.versionId });
    return { relativePath: `files/documents/modeles/${templateId}/v${v.number}-${v.fileName}`, size: ref.size, sha256: ref.sha256 };
  }

  private insertRecordedTemplateVersion(templateId: string, v: RecordedTemplateVersion, file: { relativePath: string; size: number; sha256: string }): void {
    this.s.db.run(
      `INSERT INTO document_template_versions (id, template_id, version, status, file_name, relative_path, size, sha256, slots, problems, notices, bindings, note, created_at, created_by)
       VALUES (?, ?, ?, 'draft', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      v.versionId, templateId, v.number, v.fileName, file.relativePath, file.size, file.sha256,
      JSON.stringify(v.slots), JSON.stringify(v.problems), JSON.stringify(v.notices ?? []), JSON.stringify(v.bindings), v.note ?? null,
      this.s.now(), this.s.actor.name,
    );
  }

  /**
   * Écrit un modèle et sa première version (brouillon) : **seul chemin d'écriture**, appelé par le geste local (`verifyIds`
   * faux : identifiants déjà pris, dans l'ordre, avant l'écriture du fichier) et par le rejeu (`verifyIds` vrai : les
   * identifiants imposés doivent être ceux de l'original). Rejeu d'un modèle déjà présent avec le même contenu : sans effet.
   */
  private applyTemplateRecord(p: RecordTemplateParams, opts: { verifyIds: boolean }): { templateId: string; versionId: string } {
    if (opts.verifyIds) {
      const templateId = this.s.newEntityId();
      const versionId = this.s.newEntityId();
      if (templateId !== p.templateId || versionId !== p.version.versionId) throw new PosError('CONFLICT', 'Rejeu divergent : le modèle créé n’a pas l’identifiant de l’original. Rien n’a été appliqué.', { templateId: p.templateId });
    }
    // Le chemin du fichier est dérivé de ces identifiants : seule la forme d'un identifiant créé ici est admise (jamais un segment
    // `..` ni un séparateur reçu d'un autre poste — le contrat ne borne que la longueur).
    if (!UUID_PATTERN.test(p.templateId) || !UUID_PATTERN.test(p.version.versionId)) throw new PosError('VALIDATION', 'Identifiant de modèle ou de version invalide : rien n’a été appliqué.');
    if (p.version.number !== 1) throw new PosError('VALIDATION', 'Un nouveau modèle commence à la version 1.', { templateId: p.templateId });
    const file = this.recordedTemplateFile(p.templateId, p.version, p.fileRefs);
    const known = this.s.db.get<TemplateVersionRow>('SELECT * FROM document_template_versions WHERE id = ?', p.version.versionId);
    if (this.s.db.get('SELECT 1 AS x FROM document_templates WHERE id = ?', p.templateId)) {
      if (known && known.template_id === p.templateId && known.sha256 === file.sha256 && Number(known.size) === file.size) return { templateId: p.templateId, versionId: p.version.versionId };
      throw new PosError('CONFLICT', 'Un modèle de même identifiant existe déjà avec un autre contenu : rien n’a été appliqué.', { templateId: p.templateId });
    }
    this.insertTemplate({
      id: p.templateId,
      name: p.name,
      description: p.description,
      methodKey: p.methodKey,
      typeKey: p.typeKey,
      format: p.format,
      origin: p.origin,
      originRef: p.originRef ?? null,
      scope: p.scope,
    });
    this.insertRecordedTemplateVersion(p.templateId, p.version, file);
    const removed = this.removedMetadataOf(p.version.notices ?? []);
    const where = p.methodKey && p.typeKey ? (this.labels(p.methodKey, p.typeKey).typeLabel ?? p.typeKey) : 'sans association';
    if (p.origin === 'library') {
      const m = /^(\S+) v(\d+)$/.exec(p.originRef ?? '');
      this.record(null, TEMPLATE_ENTITY, p.templateId, 'template_added_from_library', `Modèle « ${p.name} » ajouté depuis la bibliothèque générique (copie propre à l’espace, sans association)`, {
        libraryKey: m?.[1] ?? p.originRef ?? null,
        libraryVersion: m ? Number(m[2]) : null,
      });
    } else if (p.origin === 'copy') {
      const m = /^(.*) v(\d+)$/s.exec(p.originRef ?? '');
      this.record(null, TEMPLATE_ENTITY, p.templateId, 'template_copied', `Modèle « ${p.name} » créé par copie de ${m ? `« ${m[1]} » v${m[2]}` : (p.originRef ?? 'un autre modèle')}${p.methodKey ? '' : ' (sans association)'}${removed.length ? ' — métadonnées identifiantes retirées' : ''}`, {
        originRef: p.originRef ?? null,
        anonymized: removed,
      });
    } else {
      this.record(null, TEMPLATE_ENTITY, p.templateId, 'template_imported', `Modèle « ${p.name} » importé (${where}, ${plural(p.version.slots.length, 'emplacement', 'emplacements')})${removed.length ? ' — métadonnées identifiantes retirées de la copie' : ''}`, {
        name: p.name,
        methodKey: p.methodKey,
        typeKey: p.typeKey,
        fileName: p.version.fileName,
        anonymized: removed,
        activeContent: (p.version.notices ?? []).filter((n) => n.startsWith('Contenu actif : ')).map((n) => n.slice('Contenu actif : '.length)),
      });
    }
    return { templateId: p.templateId, versionId: p.version.versionId };
  }

  private removedMetadataOf(notices: readonly string[]): string[] {
    for (const n of notices) {
      const m = DocumentService.REMOVED_METADATA_NOTICE.exec(n);
      if (m) return m[1]!.split(' ; ');
    }
    return [];
  }

  /**
   * Nouvelle version (brouillon) d'un modèle existant. Au point (rejeu non reçu) et à l'origine, la règle de l'import est
   * refaite : modèle présent et non archivé, aucun brouillon en cours, numéro = suivant. Une version déposée au même numéro
   * par un autre membre est **refusée avec son nom** (le fichier de l'auteur est conservé par la synchronisation) : les
   * versions de modèle ne s'enregistrent qu'en ligne (D-SD-15 B), ce refus n'est qu'un filet.
   */
  private applyTemplateVersionRecord(p: RecordTemplateVersionParams, opts: { verifyIds: boolean; authoritative: boolean }): { templateId: string; versionId: string } {
    if (opts.verifyIds) {
      const versionId = this.s.newEntityId();
      if (versionId !== p.version.versionId) throw new PosError('CONFLICT', 'Rejeu divergent : la version créée n’a pas l’identifiant de l’original. Rien n’a été appliqué.', { versionId: p.version.versionId });
    }
    if (!UUID_PATTERN.test(p.templateId) || !UUID_PATTERN.test(p.version.versionId)) throw new PosError('VALIDATION', 'Identifiant de modèle ou de version invalide : rien n’a été appliqué.');
    const t = this.templateRow(p.templateId);
    const file = this.recordedTemplateFile(p.templateId, p.version, p.fileRefs);
    const same = this.s.db.get<TemplateVersionRow>('SELECT * FROM document_template_versions WHERE id = ?', p.version.versionId);
    if (same) {
      if (same.template_id === p.templateId && same.sha256 === file.sha256 && Number(same.size) === file.size) return { templateId: p.templateId, versionId: p.version.versionId };
      throw new PosError('CONFLICT', 'Une version de modèle de même identifiant existe déjà avec un autre contenu : rien n’a été appliqué.', { versionId: p.version.versionId });
    }
    if (opts.authoritative) {
      if (t.archived_at) throw new PosError('IMMUTABLE', 'Ce modèle est archivé : désarchivez-le avant d’en ajouter une nouvelle version.');
      const versions = this.templateVersions(t.id);
      const taken = versions.find((v) => Number(v.version) === p.version.number);
      if (taken) {
        throw new PosError('CONFLICT', `${taken.created_by} a déjà ajouté la version ${p.version.number} du modèle « ${t.name} » avant vous ; votre fichier est conservé sur votre poste.`, { templateId: t.id, version: p.version.number });
      }
      const draft = versions.find((v) => v.status === 'draft');
      if (draft) throw new PosError('CONFLICT', `Une version brouillon du modèle « ${t.name} » (version ${draft.version}, de ${draft.created_by}) existe déjà : publiez-la ou abandonnez-la avant d’en ajouter une autre ; votre fichier est conservé sur votre poste.`, { templateId: t.id });
      const last = versions[versions.length - 1];
      if (p.version.number !== (last ? Number(last.version) : 0) + 1) throw new PosError('CONFLICT', 'La version indiquée ne suit pas la dernière version du modèle.', { templateId: t.id });
    }
    this.insertRecordedTemplateVersion(t.id, p.version, file);
    this.touchTemplate(t.id);
    this.record(null, TEMPLATE_ENTITY, t.id, 'template_version_imported', `Modèle « ${t.name} » : version ${p.version.number} importée (brouillon)`, { version: p.version.number, fileName: p.version.fileName });
    return { templateId: t.id, versionId: p.version.versionId };
  }

  /** Rejeu de `documents.recordTemplate` : écrit le modèle et sa première version ; le fichier arrive par le magasin des contenus d'espace (passe de réception de `sync`). */
  recordTemplate(p: RecordTemplateParams): { templateId: string; versionId: string } {
    return this.inOneInstant(() => this.applyTemplateRecord(p, { verifyIds: true }));
  }

  /** Rejeu de `documents.recordTemplateVersion` : écrit la nouvelle version (brouillon) ; au point, les règles de l'import sont refaites. */
  recordTemplateVersion(p: RecordTemplateVersionParams): { templateId: string; versionId: string } {
    const authoritative = this.s.callInfo().replaySource !== 'received';
    return this.inOneInstant(() => this.applyTemplateVersionRecord(p, { verifyIds: true, authoritative }));
  }

  /** Nouveau document : objet du noyau (déjà créé), ses compléments et ses versions décidées. */
  private declareCreation(projectId: string, item: Item, typeKey: string, title: string, fields: FieldValues | undefined, origin: Provenance | undefined, templateId: string | null, details: DetailsRow, plans: readonly VersionPlan[]): void {
    const params: RecordCreationParams = {
      projectId,
      documentId: item.id,
      typeKey,
      title,
      ...(fields ? { fields } : {}),
      ...(origin && origin.kind === 'import' ? { origin } : {}),
      templateId,
      workingName: basename(details.working_path),
      ...this.recordedVersions(plans),
    };
    this.declareRecord('documents.recordCreation', params);
  }

  /** Document existant : versions décidées (relevé éventuel puis nouvelle version) et archivage éventuel. */
  private declareVersions(projectId: string, documentId: string, plans: readonly VersionPlan[], archived?: boolean): void {
    const rows = this.versionRows(documentId);
    const params: RecordVersionParams = {
      projectId,
      documentId,
      baseVersionId: rows[rows.length - 1]?.id ?? null,
      ...this.recordedVersions(plans),
      ...(archived !== undefined ? { archived } : {}),
    };
    this.declareRecord('documents.recordVersion', params);
  }

  importVersion(p: { documentId: string; sourcePath: string; note?: string | undefined; original?: string | undefined }, converted?: ConvertedPieceText | PreparedPieceContent): DocumentDetail {
    refuseProgramFile(p.sourcePath);
    const { content, text, note, original } = this.importedContent(p.sourcePath, converted, p.original);
    const written: string[] = [];
    const undoWorking: (() => void)[] = [];
    const discard: string[] = Buffer.isBuffer(content) ? [] : [content.path];
    // D-288 (Doc-F, ajout) : original d'un ancien format converti, gardé avec la version importée (retiré ici s'il ne l'est pas).
    if (original) discard.push(original.path);
    try {
      // Copie de travail remplacée ci-dessous : une modification hors application est conservée d'abord (copiée à côté
      // maintenant, enregistrée dans la même transaction que la version), sur ses octets relus ; copie présente mais
      // illisible : import refusé.
      const releve = this.prepareReleve(p.documentId, 'refuse');
      if (releve) discard.push(releve.staged.path);
      this.inOneInstant(() => {
        const c = this.docContext(p.documentId);
        this.assertDocWritable(c);
        if (!c.details) throw new PosError('VALIDATION', 'Ce document n’a pas encore de fichier : générez-le ou importez-le d’abord.');
        const current = extname(c.details.working_path).toLowerCase();
        if (current && extname(p.sourcePath).toLowerCase() !== current) {
          throw new PosError('VALIDATION', `Le fichier doit avoir la même extension que le document (${current}).`);
        }
        const plans: VersionPlan[] = [];
        let next = this.nextVersion(c.item.id);
        if (releve) plans.push(this.planFileVersion(c.item, c.details, releve.staged, 'external', releve.text, releve.note, next++));
        plans.push(this.planFileVersion(c.item, c.details, content, 'imported', text, [p.note, note].filter(Boolean).join('\n') || null, next));
        this.declareVersions(c.project.id, c.item.id, plans);
        for (const plan of plans) this.writeVersion(plan, c.details, written, plan.source === 'imported' && extname(p.sourcePath).toLowerCase() === '.one' ? { undo: undoWorking, discard } : undefined);
        const anchor = original ? this.keepOriginal(c.item.id, plans[plans.length - 1]!.id, original, written) : null;
        if (releve) this.record(c.project.id, DOCUMENT_ENTITY, c.item.id, 'external_change', `Modification hors application enregistrée comme version ${plans[0]!.number}`, { ref: c.item.ref, version: plans[0]!.number });
        this.record(c.project.id, DOCUMENT_ENTITY, c.item.id, 'version_imported', `Version ${next} importée : ${basename(p.sourcePath)}`, { ref: c.item.ref, version: next, ...(anchor ? { original: anchor } : {}) });
      });
      return this.get(p.documentId);
    } catch (e) {
      for (const f of written) removeQuietly(f);
      for (const undo of undoWorking.reverse()) undo();
      throw e;
    } finally {
      for (const f of discard) removeTemp(f);
    }
  }

  /**
   * SCHEMAS (ajout) : enregistre une nouvelle version d'un schéma depuis un contenu **en mémoire**. Même enchaînement
   * qu'`importVersion` (relevé d'une copie de travail modifiée hors application d'abord, dans la même transaction). `baseVersion` est
   * exigée : si une version plus récente existe, rien n'est écrit (`CONFLICT`). Le contenu est validé par le noyau avant toute écriture.
   */
  saveDiagramVersion(p: { documentId: string; baseVersion: number; content: unknown; note?: string | undefined }): DocumentDetail {
    const encoded = encodeDiagram(p.content);
    const content = Buffer.from(encoded.bytes);
    const text = diagramOutline(encoded.model);
    const written: string[] = [];
    const discard: string[] = [];
    try {
      const releve = this.prepareReleve(p.documentId, 'refuse');
      if (releve) discard.push(releve.staged.path);
      this.inOneInstant(() => {
        const c = this.docContext(p.documentId);
        this.assertDocWritable(c);
        if (!c.details || extname(c.details.working_path).toLowerCase() !== DIAGRAM_FILE_EXTENSION) {
          throw new PosError('VALIDATION', 'Ce document n’est pas un schéma : il ne peut pas recevoir une version de schéma.');
        }
        let next = this.nextVersion(c.item.id);
        const latest = next - 1;
        if (!Number.isInteger(p.baseVersion) || p.baseVersion !== latest) {
          throw new PosError(
            'CONFLICT',
            p.baseVersion < latest
              ? `Ce schéma a déjà une version ${latest}, plus récente que la version ${p.baseVersion} que vous modifiez : rien n’a été enregistré. Rouvrez le schéma pour repartir de la dernière version.`
              : `La version ${p.baseVersion} de ce schéma n’existe pas (dernière version : ${latest}) : rien n’a été enregistré.`,
            { baseVersion: p.baseVersion, latestVersion: latest },
          );
        }
        const plans: VersionPlan[] = [];
        if (releve) plans.push(this.planFileVersion(c.item, c.details, releve.staged, 'external', releve.text, releve.note, next++));
        plans.push(this.planFileVersion(c.item, c.details, content, 'imported', text, p.note ?? null, next));
        this.declareVersions(c.project.id, c.item.id, plans);
        for (const plan of plans) this.writeVersion(plan, c.details, written);
        if (releve) this.record(c.project.id, DOCUMENT_ENTITY, c.item.id, 'external_change', `Modification hors application enregistrée comme version ${plans[0]!.number}`, { ref: c.item.ref, version: plans[0]!.number });
        this.record(c.project.id, DOCUMENT_ENTITY, c.item.id, 'version_imported', `Version ${next} du schéma enregistrée`, { ref: c.item.ref, version: next });
      });
      return this.get(p.documentId);
    } catch (e) {
      for (const f of written) removeQuietly(f);
      throw e;
    } finally {
      for (const f of discard) removeTemp(f);
    }
  }

  /* ============================================================ Édition dans Project OS (D-288, tranche Doc-A, ajout) */

  /**
   * Paquet et corps lus d'une version Word (`.docx`) pour l'éditeur natif : empreinte contrôlée (`versionFile`), taille bornée
   * (`NATIVE_LIMITS.fileBytes`) avant toute lecture, type de la partie principale « document Word ». Un refus est rendu comme
   * raison (`refusal`) : la page montre pourquoi la version n'est pas modifiable ici, sans erreur.
   */
  private nativeSource(documentId: string, versionId?: string): { file: { path: string; version: number; fileName: string; id: string }; package?: { entries: Entry[]; main: Entry; doc: XmlDocument; body: NativeBody }; refusal: string | null } {
    const rows = this.versionRows(documentId);
    const row = versionId ? rows.find((r) => r.id === versionId) : rows[rows.length - 1];
    const v = this.versionFile(documentId, versionId);
    const file = { path: v.path, version: v.version, fileName: v.fileName, id: row!.id };
    if (extname(v.fileName).toLowerCase() !== '.docx') return { file, refusal: nativeFormatRefusal(v.fileName) };
    const size = statSync(v.path).size;
    if (size > NATIVE_LIMITS.fileBytes) return { file, refusal: `Ce document dépasse ${NATIVE_LIMITS.fileBytes / 1024 / 1024} Mio : il se modifie dans l’éditeur du poste (« Ouvrir pour modifier »).` };
    try {
      const invalid = invalidPackage('un document Word (.docx)');
      const entries = readPackageEntries(v.path, invalid, ['[Content_Types].xml', NATIVE_MAIN_PART]);
      checkMainType(entries, NATIVE_MAIN_PART, [NATIVE_DOCUMENT_MAIN], 'un document Word (.docx)', 'document Word sans macros', invalid);
      const main = entries.find((e) => e.name === NATIVE_MAIN_PART)!;
      const doc = parsePackagePart(main, invalid);
      return { file, package: { entries, main, doc, body: readNativeBody(doc) }, refusal: null };
    } catch (e) {
      if (!PosError.is(e)) throw e;
      return { file, refusal: `Ce fichier ne peut pas être lu en blocs : ${e.message}` };
    }
  }

  /**
   * D-288 (Doc-G) : paquet d'une version `.pptx` ou `.xlsx` pour la modification ciblée : empreinte contrôlée (`versionFile`),
   * taille bornée (`NATIVE_LIMITS.fileBytes`) avant toute lecture, type principal « sans macros » exigé par l'adaptateur. Un
   * refus est rendu comme raison (`refusal`), comme pour `nativeSource` (réservée au DOCX).
   */
  private nativeOffice(documentId: string, versionId?: string): { file: { path: string; version: number; fileName: string; id: string }; kind: 'pptx' | 'xlsx'; entries?: Entry[]; refusal: string | null } {
    const rows = this.versionRows(documentId);
    const row = versionId ? rows.find((r) => r.id === versionId) : rows[rows.length - 1];
    const v = this.versionFile(documentId, versionId);
    const file = { path: v.path, version: v.version, fileName: v.fileName, id: row!.id };
    const kind = extname(v.fileName).toLowerCase() === '.pptx' ? 'pptx' : 'xlsx';
    const what = kind === 'pptx' ? 'Cette présentation' : 'Ce classeur';
    if (statSync(v.path).size > NATIVE_LIMITS.fileBytes) return { file, kind, refusal: `${what} dépasse ${NATIVE_LIMITS.fileBytes / 1024 / 1024} Mio : utilisez « Ouvrir pour modifier » (éditeur du poste).` };
    try {
      return { file, kind, entries: kind === 'pptx' ? nativePresentationEntries(v.path) : nativeWorkbookEntries(v.path), refusal: null };
    } catch (e) {
      if (!PosError.is(e)) throw e;
      return { file, kind, refusal: `Ce fichier ne peut pas être modifié dans Project OS : ${e.message} Utilisez « Ouvrir pour modifier ».` };
    }
  }

  /** `documents.readNative` : blocs d'une version (dernière par défaut) ; lecture seule. */
  readNative(p: { documentId: string; versionId?: string | undefined }): NativeDocument {
    const c = this.docContext(p.documentId);
    const latest = this.nextVersion(p.documentId) - 1;
    // D-288 (Doc-G) : présentation ou classeur reçus ; `blocks` vide, diapositives ou feuilles, pertes dites.
    // Extension lue sur la ligne de version (relance 1) : le fichier n'est contrôlé (haché) qu'une fois, par la lecture qui suit.
    const rows = this.versionRows(p.documentId);
    const row = p.versionId ? rows.find((r) => r.id === p.versionId) : rows[rows.length - 1];
    if (row && NATIVE_OFFICE.has(extname(row.file_name).toLowerCase())) {
      const src = this.nativeOffice(p.documentId, p.versionId);
      const head = { documentId: p.documentId, versionId: src.file.id, version: src.file.version, latestVersion: latest, fileName: src.file.fileName, title: c.item.title };
      if (!src.entries) return { ...head, editable: false, refusal: src.refusal, blocks: [] };
      try {
        const read = src.kind === 'pptx' ? readNativeSlides(src.entries) : readNativeWorkbook(src.entries);
        return { ...head, editable: true, refusal: null, blocks: [], ...('slides' in read ? { slides: read.slides } : { sheets: read.sheets }), losses: read.losses };
      } catch (e) {
        if (!PosError.is(e)) throw e;
        return { ...head, editable: false, refusal: `Ce fichier ne peut pas être modifié dans Project OS : ${e.message} Utilisez « Ouvrir pour modifier ».`, blocks: [] };
      }
    }
    const src = this.nativeSource(p.documentId, p.versionId);
    const head = { documentId: p.documentId, versionId: src.file.id, version: src.file.version, latestVersion: latest, fileName: src.file.fileName, title: c.item.title };
    if (!src.package) return { ...head, editable: false, refusal: src.refusal, blocks: [] };
    // D-288 (Doc-I) : commentaires, révisions, en-tête et pied, présents seulement si le fichier en porte ; partie illisible : motif dit.
    let extras: ReturnType<DocumentService['nativeWordExtras']>;
    try {
      extras = this.nativeWordExtras(src.package);
    } catch (e) {
      if (!PosError.is(e)) throw e;
      return { ...head, editable: false, refusal: `Ce fichier ne peut pas être lu en blocs : ${e.message}`, blocks: [] };
    }
    const { runningRevision: _revised, ...shown } = extras as typeof extras & { runningRevision?: true };
    return { ...head, editable: true, refusal: null, blocks: nativeApiBlocks(src.package.body), ...shown };
  }

  /**
   * D-288 (Doc-I, ajout) — annotations et en-tête et pied d'un document Word lu en blocs : commentaires (`word/comments.xml`, par la
   * relation de la partie principale), révisions suivies du corps, en-tête et pied « par défaut » de la dernière section. Champs
   * absents s'il n'y a rien ; partie reliée illisible : refus `VALIDATION` (l'appelant le rend comme motif). Lecture seule.
   */
  private nativeWordExtras(pkg: { entries: Entry[]; body: NativeBody }, only: 'all' | 'running' = 'all'): Partial<NativeDocument> & { runningRevision?: true } {
    const invalid = invalidPackage('un document Word (.docx)');
    // Relance 1 (m3, m5) : toute erreur de lecture d'une partie (y compris une référence de caractère invalide, `RangeError`) devient un
    // refus `VALIDATION` qui nomme la partie ; jamais une erreur interne.
    const named = <T>(label: string, f: () => T): T => {
      try {
        return f();
      } catch (e) {
        const why = e instanceof Error ? e.message : String(e);
        throw new PosError('VALIDATION', `${label} illisible : ${why}`);
      }
    };
    const rels = named('relations du document (word/_rels/document.xml.rels)', () => relationshipsOf(pkg.entries, NATIVE_MAIN_PART, false, invalid));
    const part = (rel: { target: string } | undefined) => {
      if (!rel) return null;
      const name = relatedPart(NATIVE_MAIN_PART, rel.target);
      const entry = entryByPartName(pkg.entries, name);
      return entry ? { name, entry } : null;
    };
    const out: Partial<NativeDocument> & { runningRevision?: true } = {};
    if (only === 'all') {
      const comments = part(rels.find((r) => /\/comments$/.test(r.type)));
      const doc = comments ? named(`partie des commentaires (${comments.name})`, () => parsePackagePart(comments.entry, invalid)) : null;
      const review = named(comments ? `partie des commentaires (${comments.name}) ou repères du corps` : 'repères de révision du corps', () => readDocxReview(pkg.body, doc));
      if (review.comments.length > 0) out.comments = review.comments;
      if (review.revisions.length > 0) out.revisions = review.revisions;
      if (review.omitted.comments > 0 || review.omitted.revisions > 0) out.reviewOmitted = review.omitted;
    }
    const refs = runningReferences(pkg.body);
    for (const [key, id, label] of [['header', refs.header, 'en-tête'], ['footer', refs.footer, 'pied de page']] as const) {
      const found = id === null ? null : part(rels.find((r) => r.id === id && new RegExp(`/${key}$`).test(r.type)));
      if (!found) continue;
      const read = named(`${label} (${found.name})`, () => {
        const doc = parsePackagePart(found.entry, invalid);
        return { revised: partHasRevision(doc), lines: readRunningText(doc) };
      });
      // Une révision dans l'en-tête ou le pied ferait imprimer un état non accepté : l'export refuse, l'écran le dit d'avance.
      if (read.revised) out.runningRevision = true;
      // Relance 3 (R4) : une partie qui porte une révision est rendue même sans texte imprimable (texte supprimé seulement) : l'écran dit
      // alors le refus de l'export par la même règle (`nativePdfObstacle`).
      if (read.lines.length > 0 || read.revised) out[key] = { part: found.name, lines: read.lines, ...(read.revised ? { revised: true as const } : {}) };
    }
    return out;
  }

  /**
   * Relecture R1 : la copie de travail modifiée hors de Project OS (éditeur du poste) pendant la saisie a été relevée comme version
   * `recorded` (opération « Relire » à part, lancée par le gestionnaire avant l'enregistrement) : c'est une version concurrente.
   * Le brouillon n'est pas enregistré par-dessus (il repartirait de la version de départ et la version courante perdrait la
   * modification) : refus `CONFLICT` avec `latestVersion`, qui ouvre la reprise de l'écran (voir la version, enregistrer le
   * brouillon après elle, ou l'abandonner).
   */
  nativeExternalConflict(baseVersion: number, recorded: number): PosError {
    return new PosError(
      'CONFLICT',
      `La copie de travail de ce document a été modifiée hors de Project OS (éditeur du poste) : cette modification vient d’être enregistrée comme version ${recorded}. Votre brouillon n’a pas été enregistré : il est gardé à l’écran ; comparez avec la version ${recorded}, puis enregistrez-le comme version suivante ou abandonnez-le.`,
      { baseVersion, latestVersion: recorded, external: true },
    );
  }

  /**
   * `documents.saveNativeVersion` : modèle de `saveDiagramVersion` (refus `CONFLICT` sur `baseVersion`, une transaction, opération
   * « enregistrer une version »). Une copie de travail modifiée hors application est relevée d'abord par le gestionnaire, comme
   * version à part (`nativeExternalConflict`) ; si elle change encore entre ce relevé et l'enregistrement, rien n'est écrit (refus
   * `CONFLICT`, à réessayer). Le fichier est le paquet de la version de départ dont seule la partie principale est réécrite
   * (`applyNativeEdits`) ; texte de recherche lu par l'adaptateur DOCX.
   */
  saveNativeVersion(p: { documentId: string; baseVersion: number; sourceVersion?: number | undefined; blocks: NativeEditBlock[]; note?: string | undefined; slides?: { part: string; paragraph: number; text: string }[] | undefined; slideOrder?: string[] | undefined; cells?: { sheet: string; ref: string; value: string }[] | undefined; merge?: { other: number; common: number } | undefined }): DocumentDetail {
    const written: string[] = [];
    try {
      // Copie de travail relue (refus si elle est illisible, verrouillée par un éditeur) : elle sera remplacée par la version.
      const releve = this.prepareReleve(p.documentId, 'refuse');
      if (releve) removeTemp(releve.staged.path);
      this.inOneInstant(() => {
        const c = this.docContext(p.documentId);
        this.assertDocWritable(c);
        const ext = c.details ? extname(c.details.working_path).toLowerCase() : '';
        if (!c.details || (ext !== '.docx' && !NATIVE_OFFICE.has(ext))) {
          throw new PosError('VALIDATION', 'Ce document n’est ni un document Word (.docx), ni une présentation PowerPoint (.pptx), ni un classeur Excel (.xlsx) : il ne se modifie pas dans Project OS.');
        }
        // D-288 (Doc-G) : une seule forme de demande par format ; rien n'est écrit sinon.
        if (ext === '.docx' ? p.slides !== undefined || p.slideOrder !== undefined || p.cells !== undefined : p.blocks.length > 0 || (ext === '.pptx' ? p.cells !== undefined : p.slides !== undefined || p.slideOrder !== undefined)) {
          throw new PosError('VALIDATION', `Demande incohérente pour ce ${ext === '.docx' ? 'document Word' : ext === '.pptx' ? 'fichier de présentation' : 'classeur'} : rien n’a été enregistré.`);
        }
        if (releve) {
          throw new PosError('CONFLICT', 'La copie de travail de ce document vient d’être modifiée hors de Project OS (éditeur du poste) : rien n’a été enregistré. Votre brouillon est gardé à l’écran : enregistrez-le de nouveau ; la modification faite hors de Project OS sera d’abord enregistrée comme version à part.', { baseVersion: p.baseVersion });
        }
        const next = this.nextVersion(c.item.id);
        const latest = next - 1;
        if (!Number.isInteger(p.baseVersion) || p.baseVersion !== latest) {
          const by = this.versionRows(c.item.id).find((r) => Number(r.version) === latest)?.created_by;
          throw new PosError(
            'CONFLICT',
            p.baseVersion < latest
              ? `La version ${latest}${by ? ` (ajoutée par ${by})` : ''} est plus récente que la version ${p.baseVersion} que vous modifiez : rien n’a été enregistré. Votre brouillon est gardé à l’écran : comparez avec la version ${latest}, puis enregistrez-le comme version suivante ou abandonnez-le.`
              : `La version ${p.baseVersion} de ce document n’existe pas (dernière version : ${latest}) : rien n’a été enregistré.`,
            { baseVersion: p.baseVersion, latestVersion: latest },
          );
        }
        const sourceNumber = p.sourceVersion ?? p.baseVersion;
        if (sourceNumber > latest) throw new PosError('VALIDATION', `La version de départ ${sourceNumber} n’existe pas : rien n’a été enregistré.`);
        const sourceRow = this.versionRows(c.item.id).find((r) => Number(r.version) === sourceNumber);
        if (!sourceRow) throw new PosError('NOT_FOUND', `La version ${sourceNumber} est introuvable : rien n’a été enregistré.`);
        // D-288 (doc-h2) : provenance d'une fusion de deux versions enregistrées, contrôlée avant toute écriture.
        const merged = p.merge ? this.mergeProvenance(c.item.id, ext, sourceNumber, latest, p.merge) : null;
        let content: Buffer;
        if (ext === '.docx') {
          const src = this.nativeSource(c.item.id, sourceRow.id);
          if (!src.package) throw new PosError('VALIDATION', `${src.refusal ?? 'Cette version ne se modifie pas dans Project OS.'} Rien n’a été enregistré.`);
          const { entries, main, doc, body } = src.package;
          const xml = nativeDocumentXml(doc, body, applyNativeEdits(body, p.blocks));
          content = packageBytes(entries.map((e) => (e === main ? { name: e.name, data: encodeLike(e, xml) } : e)), ['[Content_Types].xml']);
        } else {
          // D-288 (Doc-G) : paquet de la version de départ dont seules les parties touchées sont réécrites (adaptateur).
          if (extname(sourceRow.file_name).toLowerCase() !== ext) throw new PosError('VALIDATION', `La version ${sourceNumber} n’est pas un fichier ${ext} : rien n’a été enregistré.`);
          const src = this.nativeOffice(c.item.id, sourceRow.id);
          if (!src.entries) throw new PosError('VALIDATION', `${src.refusal ?? 'Cette version ne se modifie pas dans Project OS.'} Rien n’a été enregistré.`);
          const edited = ext === '.pptx' ? editNativeSlides(src.entries, p.slides ?? [], p.slideOrder) : editNativeWorkbook(src.entries, p.cells ?? []);
          content = packageBytes(edited, ['[Content_Types].xml']);
        }
        const text = this.nativeText(content, ext);
        const origin = merged
          ? `Fusion dans Project OS des versions ${merged.versions[0]} et ${merged.versions[1]} (version commune ${merged.common})`
          : sourceNumber === latest
            ? 'Modifiée dans Project OS'
            : `Modifiée dans Project OS à partir de la version ${sourceNumber}`;
        const plans: VersionPlan[] = [this.planFileVersion(c.item, c.details, content, 'imported', text, [origin, p.note].filter(Boolean).join(' — '), next)];
        this.declareVersions(c.project.id, c.item.id, plans);
        for (const plan of plans) this.writeVersion(plan, c.details, written);
        // Action d'historique existante (comme `saveDiagramVersion`) : connue du filtrage des lecteurs partiels (relecture R6).
        // doc-h2 : la provenance d'une fusion est portée par cet événement (ajout seul, aucune migration), relue par `mergeField`.
        this.record(c.project.id, DOCUMENT_ENTITY, c.item.id, 'version_imported', merged ? `Version ${next} : ${origin.charAt(0).toLowerCase()}${origin.slice(1)}` : `Version ${next} modifiée dans Project OS`, {
          ref: c.item.ref,
          version: next,
          from: sourceNumber,
          ...(merged ? { merge: { versionId: plans[0]!.id, ...merged } } : {}),
        });
      });
      return this.get(p.documentId);
    } catch (e) {
      for (const f of written) removeQuietly(f);
      throw e;
    }
  }

  /**
   * D-288 (doc-h2) : provenance d'une fusion de deux versions enregistrées (`documents.saveNativeVersion`, `merge`). La version de
   * départ (`source`, gardée à l'octet) et `other` sont deux versions distinctes existantes ; `common` est plus ancienne que les deux ;
   * document Word seulement. Sinon `VALIDATION`, rien n'est écrit.
   */
  private mergeProvenance(documentId: string, ext: string, source: number, latest: number, m: { other: number; common: number }): VersionMerge {
    const refuse = (why: string) => new PosError('VALIDATION', `Fusion impossible : ${why} Rien n’a été enregistré.`, { merge: m });
    if (ext !== '.docx') throw refuse('seules deux versions d’un document Word (.docx) se fusionnent dans Project OS.');
    if (m.other === source) throw refuse(`la version ${source} ne se fusionne pas avec elle-même.`);
    if (m.other > latest) throw refuse(`la version ${m.other} n’existe pas (dernière version : ${latest}).`);
    if (m.common >= Math.min(source, m.other)) throw refuse(`la version commune ${m.common} doit être plus ancienne que les versions ${Math.min(source, m.other)} et ${Math.max(source, m.other)}.`);
    const numbers = new Set(this.versionRows(documentId).map((r) => Number(r.version)));
    for (const n of [m.other, m.common]) if (!numbers.has(n)) throw new PosError('NOT_FOUND', `La version ${n} est introuvable : rien n’a été enregistré.`);
    return { versions: [Math.min(source, m.other), Math.max(source, m.other)], common: m.common };
  }

  /** D-288 (doc-h2) : champ `merged` d'une version (affichage) : provenance lue dans l'événement qui l'a créée, sinon rien. */
  private mergeField(documentId: string, versionId: string): { merged?: VersionMerge } {
    const rows = this.s.db.all<{ data: string | null }>(
      `SELECT data FROM events WHERE entity_id = ? AND action = 'documents.version_imported' AND data LIKE ? ORDER BY seq`,
      documentId,
      `%"versionId":"${versionId}"%`,
    );
    for (const r of rows) {
      const m = parseJson<{ merge?: { versionId?: unknown; versions?: unknown; common?: unknown } } | null>(r.data, null)?.merge;
      if (!m || m.versionId !== versionId) continue;
      const ok = (n: unknown): n is number => typeof n === 'number' && Number.isInteger(n) && n >= 1;
      if (!Array.isArray(m.versions) || m.versions.length !== 2 || !m.versions.every(ok) || !ok(m.common)) return {};
      return { merged: { versions: [m.versions[0]!, m.versions[1]!], common: m.common } };
    }
    return {};
  }

  /**
   * Texte de recherche d'un paquet écrit par l'éditeur natif : lu par l'adaptateur de son format (règle de `textOf`), depuis une
   * copie temporaire qui porte l'extension de la version (D-288, Doc-G : `.docx`, `.pptx` ou `.xlsx`).
   */
  private nativeText(content: Buffer, ext: string): string {
    const dir = mkdtempSync(join(tmpdir(), 'pos-natif-'));
    try {
      const file = join(dir, `version${ext}`);
      writeFileSync(file, content);
      return this.textOf(file);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  }

  /**
   * Version à exporter sans programme tiers (`documents.exportNative`) : fichier contrôlé ; pour le PDF, document imprimable
   * construit depuis ses blocs (refus si un bloc est verrouillé : il ne serait pas imprimé fidèlement).
   */
  nativeExport(documentId: string, versionId: string | undefined, format: 'docx' | 'pdf'): { path: string; version: number; fileName: string; sha256: string; print?: PrintDocument } {
    const c = this.docContext(documentId);
    if (format === 'docx') {
      const v = this.versionFile(documentId, versionId);
      if (extname(v.fileName).toLowerCase() !== '.docx') throw new PosError('UNSUPPORTED', `Export en DOCX : la version ${v.version} n’est pas un document Word (.docx).`);
      return { path: v.path, version: v.version, fileName: v.fileName, sha256: v.sha256 };
    }
    const src = this.nativeSource(documentId, versionId);
    if (!src.package) throw new PosError('UNSUPPORTED', `Export en PDF sans convertisseur : ${src.refusal ?? 'version illisible.'}`);
    // D-288 (Doc-I, relance 2) : règle unique `nativePdfObstacle`, partagée avec l'écran qui dit le refus d'avance.
    const blocks = nativeApiBlocks(src.package.body);
    const refuse = (o: NativePdfObstacle | null) => {
      if (o) throw new PosError('UNSUPPORTED', `Export en PDF sans convertisseur : la version ${src.file.version} ${o.why}. Utilisez « Exporter en PDF… » (LibreOffice), ou ouvrez le document dans l’éditeur du poste.`);
    };
    refuse(nativePdfObstacle(blocks, false));
    // D-288 (Doc-I) : en-tête et pied du document répétés sur chaque page du PDF ; partie reliée illisible : refus dit.
    let running: ReturnType<DocumentService['nativeWordExtras']>;
    try {
      running = this.nativeWordExtras(src.package, 'running');
    } catch (e) {
      if (!PosError.is(e)) throw e;
      throw new PosError('UNSUPPORTED', `Export en PDF sans convertisseur : la version ${src.file.version} a une partie illisible (${e.message}).`);
    }
    refuse(nativePdfObstacle(blocks, !!running.runningRevision));
    const repeated = running.header || running.footer ? { ...(running.header ? { header: running.header.lines } : {}), ...(running.footer ? { footer: running.footer.lines } : {}) } : undefined;
    return { path: src.file.path, version: src.file.version, fileName: src.file.fileName, sha256: '', print: nativePrintDocument(c.item.title, blocks, printedBy(new Date()), repeated) };
  }

  /**
   * *Préparer* le relevé de la copie de travail modifiée hors application (premier des trois temps, C3) : décision prise
   * sur les octets relus, copie en flux à côté des versions, empreinte et texte calculés ; **aucune écriture** dans la base
   * ni sur les versions. `null` si inchangée ou absente. Le temporaire (`staged.path`) est à retirer par l'appelant.
   * La copie se compare à **sa base** (de quelle version elle vient), plus à la dernière version (C4) : une version arrivée
   * d'un autre poste ne fait pas passer une copie intacte pour une modification. Copie OneNote : relue par le lecteur
   * asynchrone (gestionnaire du module) jusqu'à 16 Mio ; au-delà, relevée ici sans lecteur, sans texte, avec la note de la
   * décision (T2c, D-SD-14 A).
   */
  private prepareReleve(documentId: string, mode: SyncMode): ReleveStaging | null {
    const details = this.details(documentId);
    if (!details) return null;
    const rows = this.versionRows(documentId);
    const latest = rows[rows.length - 1];
    if (!latest) return null;
    const workingPath = this.abs(details.working_path);
    // Décision déjà prise à l'instant par le relevé d'un projet (octets relus, `needsRelease`) : la copie à côté, validée
    // par son empreinte ci-dessous, tranche — la copie n'est pas relue une seconde fois.
    const vouched = this.vouched.delete(documentId);
    const isOne = extname(workingPath).toLowerCase() === '.one';
    // Lien à la place de la copie ou d'un dossier au-dessus d'elle (D229-COPIES-SANS-LIEN, décisions (A) et (C)) : jamais
    // lu. Relevé automatique : passé, comme une copie verrouillée ; relevé demandé ou conservation : refusé ; l'ouverture
    // recrée une copie remplacée par un lien (`pathToOpen`).
    const workingLink = this.copyLink(details.working_path);
    if (workingLink) {
      if (mode === 'automatic') return null;
      // Cause « disque monté sans lettre » : le texte de la règle (quoi faire, où) ; sinon le refus d'origine (`copyReadRefusal` inchangée).
      const mount = this.placeRefusalOf(workingLink);
      if (mount) throw folderLinkRefusal(workingLink, this.abs(`files/documents/${details.document_id}`), false, mount);
      throw copyReadRefusal(isOne, 'ELOOP');
    }
    // Dossier où le relevé écrit (`versions/`) remplacé par un lien (décision (4)) : rien n'y est écrit, avant même de
    // relire la copie ; relevé automatique : passé.
    const folderLink = this.copyLink(`files/documents/${details.document_id}/versions`);
    if (folderLink) {
      if (mode === 'automatic') return null;
      throw folderLinkRefusal(folderLink, this.abs(`files/documents/${details.document_id}`), false, this.placeRefusalOf(folderLink));
    }
    const check = vouched ? 'different' : this.checkFile(workingPath, this.copyReference(documentId, latest), mode === 'automatic');
    if (check === 'unreadable' && mode === 'refuse') {
      throw new PosError('INTERNAL', 'La copie de travail est présente mais n’a pas pu être relue (fichier verrouillé par l’éditeur, droits ?) : rien n’a été remplacé ni figé. Fermez-la ou rétablissez sa lecture, puis réessayez.', { path: workingPath });
    }
    if (check !== 'different') return null;
    const oneRefusal = () => new PosError('UNSUPPORTED', 'Cette copie OneNote a changé. Actualisez les documents pour la relire avant de créer une version ; la copie modifiée est conservée.');
    if (isOne && !oneBeyondReader(workingPath)) throw oneRefusal();
    // Copie en flux à côté des versions (même volume : publiée ensuite par lien, sans recopie).
    const temp = this.absWrite(`files/documents/${details.document_id}/versions/.releve-${randomUUID()}${TEMP_SUFFIX}`);
    // Lien jamais suivi, quel que soit le format (D229-COPIES-SANS-LIEN).
    const copied = copyToNewFile(workingPath, temp, 'la modification n’a pas été enregistrée comme version et reste sur le disque', { noFollow: true });
    if (typeof copied !== 'object') {
      // Verrou posé entre le contrôle et la lecture (éditeur qui enregistre), copie disparue ou changée pendant la
      // lecture, lien posé dans l'intervalle : le relevé passe la copie, relevée une fois lisible (un lien y est alors
      // refusé, ci-dessus).
      if (mode !== 'refuse') return null;
      throw new PosError('INTERNAL', 'La copie de travail modifiée n’a pas pu être lue (fichier encore verrouillé par l’éditeur ?). Réessayez après l’avoir fermée.', { path: workingPath });
    }
    const staged: StagedFile = { path: temp, ...copied };
    try {
      // Décision validée par les octets lus : une copie revenue au contenu de la dernière version ne crée pas de version.
      if (staged.sha256 === latest.sha256) {
        this.digests.delete(workingPath);
        removeTemp(temp);
        return null;
      }
      // Copie OneNote revenue à 16 Mio au plus entre le relevé de sa taille et sa copie : elle relève du lecteur.
      if (isOne && staged.size <= MAX_ONE_INPUT_BYTES) throw oneRefusal();
      // Texte lu sur les octets copiés, jamais sur la copie (un lien posé pendant la copie, D229-COPIES-SANS-LIEN (D)).
      const text = isOne ? '' : this.textOf(staged.path, workingPath);
      const note = isOne ? ONE_TOO_LARGE_NOTE : capacityNote(workingPath, staged.size);
      return { documentId, staged, text, note };
    } catch (e) {
      removeTemp(temp);
      throw e;
    }
  }

  /**
   * Enregistre la copie de travail modifiée hors application comme nouvelle version ; `null` si inchangée ou absente.
   * Ce relevé crée une version (« Relire », « Vérifier les fichiers modifiés », retour dans l'application) ; `mode` dit
   * lequel (`SyncMode`). Décision prise sur les octets relus, jamais sur une empreinte mémorisée, sauf en mode
   * `automatic` (relevé d'un projet au retour dans l'application, que personne n'a demandé) : une copie dont l'identité
   * complète n'a pas bougé depuis une lecture faite plus de `DIGEST_REUSE.recentChangeMs` après ses deux dates n'est pas
   * relue (`reusableStamp`). Une modification manquée ainsi (dates remises à dessein) n'est que différée. Copie présente
   * mais illisible (droits, verrou d'un éditeur) : passée par le relevé, refus en mode `refuse`. Aucune borne de taille
   * (D-SD-5) : la copie est copiée en flux (`copyToNewFile`), jamais chargée en mémoire. Une opération « enregistrer une
   * version » (`documents.recordVersion`), une seule transaction.
   */
  private syncOne(documentId: string, mode: SyncMode): ExternalChange | null {
    const prep = this.prepareReleve(documentId, mode);
    if (!prep) return null;
    const written: string[] = [];
    try {
      return this.inOneInstant(() => {
        const c = this.docContext(documentId);
        // Un document archivé, supprimé ou d'un projet clôturé n'accepte pas de nouvelle version : signalé tel quel.
        if (c.item.deletedAt || !c.details || c.details.archived_at || projectWriteRefusal(c.project) !== null || this.s.handedBack(c.project.id)) return null; // F3D : une copie rendue se traite comme un projet clos
        const plan = this.planFileVersion(c.item, c.details, prep.staged, 'external', prep.text, prep.note, this.nextVersion(documentId));
        this.declareVersions(c.project.id, c.item.id, [plan]);
        this.writeVersion(plan, c.details, written);
        this.digests.delete(this.abs(c.details.working_path));
        this.record(c.project.id, DOCUMENT_ENTITY, c.item.id, 'external_change', `Modification hors application enregistrée comme version ${plan.number}`, { ref: c.item.ref, version: plan.number });
        return { documentId, ref: c.item.ref, version: plan.number };
      });
    } catch (e) {
      for (const f of written) removeQuietly(f);
      throw e;
    } finally {
      removeTemp(prep.staged.path);
    }
  }

  /**
   * Vrai si le relevé de ce projet doit créer une version pour ce document (même décision que `prepareReleve`, sans rien
   * copier ni écrire) : le relevé d'un projet n'ouvre une opération que pour les documents modifiés (une opération par
   * document, chacune rejouée sur les autres postes).
   */
  /**
   * Le relevé d'un projet garantit l'avis de `needsRelease` pour l'opération « un document » qu'il lance aussitôt
   * (`vouch`), puis le retire (`false`) : l'avis ne survit jamais à cette opération.
   */
  vouchForRelease(documentId: string, vouch: boolean): void {
    if (vouch) this.vouched.add(documentId);
    else this.vouched.delete(documentId);
  }

  needsRelease(documentId: string, mode: SyncMode): boolean {
    const details = this.details(documentId);
    const rows = this.versionRows(documentId);
    const latest = rows[rows.length - 1];
    if (!details || !latest || details.archived_at) return false;
    // Copie-lien, ou dossier des versions remplacé par un lien : relevé demandé, le document est relevé pour que son refus
    // soit dit (`prepareReleve`) ; automatique, passé.
    if (this.copyLink(details.working_path) || this.copyLink(`files/documents/${documentId}/versions`)) return mode !== 'automatic';
    return this.checkFile(this.abs(details.working_path), this.copyReference(documentId, latest), mode === 'automatic') === 'different';
  }

  /**
   * Relevé des modifications hors application (copies OneNote : gestionnaire du module, lecteur asynchrone). « Relire »
   * un document et « Vérifier les fichiers modifiés » relisent chaque copie en entier ; le relevé automatique au retour
   * dans l'application (`automatic`) ne relit que les copies dont l'identité a bougé ou est trop récente (`syncOne`). Une
   * copie illisible, ou verrouillée pendant sa lecture, est passée sans erreur : le relevé d'un projet ne s'arrête pas
   * sur un document ouvert dans un éditeur qui le verrouille ; un document refusé (copie trop volumineuse, sur demande)
   * ne l'arrête pas non plus, il est signalé à la fin (`externalSyncResult`). `ids` : documents déjà énumérés par
   * l'appelant (`externalSyncIds`), pour ne pas parcourir le projet deux fois.
   */
  syncExternal(p: ExternalSyncParams, ids = this.externalSyncIds(p)): ExternalChange[] {
    const mode = syncModeOf(p);
    const recorded: ExternalChange[] = [];
    const refused: ExternalSyncRefusal[] = [];
    for (const id of ids) {
      try {
        const r = this.syncOne(id, mode);
        if (r) recorded.push(r);
      } catch (e) {
        if (!PosError.is(e)) throw e;
        refused.push({ documentId: id, error: e });
      }
    }
    return this.externalSyncResult(p, recorded, refused);
  }

  /** Relevé d'un document ordinaire dans un relevé qui compte des copies OneNote (gestionnaire) : règle de `syncExternal`. */
  syncExternalDocument(documentId: string, p: ExternalSyncParams): ExternalChange | null {
    return this.syncOne(documentId, syncModeOf(p));
  }

  /**
   * Issue du relevé : les versions enregistrées, ou le refus. « Relire » un document rend le refus de ce document tel
   * quel. Le relevé d'un projet a continué après un document refusé (copie OneNote que le lecteur refuse, copie trop
   * volumineuse sur demande) : il rend alors un seul refus, qui nomme chaque document en cause avec son motif, puis les
   * versions enregistrées pour les autres — rien n'est tu, et ces versions restent (la liste les montre aussi).
   */
  externalSyncResult(p: ExternalSyncParams, recorded: ExternalChange[], refused: ExternalSyncRefusal[]): ExternalChange[] {
    const first = refused[0];
    if (!first) return recorded;
    if ('documentId' in p) throw first.error;
    const label = (id: string) => {
      const item = this.s.items.get(id);
      return `${item.ref} « ${item.title} »`;
    };
    const head = refused.length === 1 ? 'Un document n’a pas été relevé' : `${refused.length} documents n’ont pas été relevés`;
    const reasons = refused.map((r) => `${label(r.documentId)} : ${r.error.message}`).join(' ');
    const kept = recorded.length ? ` Modifications enregistrées pour les autres documents : ${recorded.map((r) => `${r.ref} (version ${r.version})`).join(', ')}.` : '';
    throw new PosError(first.error.code, `${head} — ${reasons}${kept}`, { recorded, refused: refused.map((r) => ({ documentId: r.documentId, code: r.error.code })) });
  }

  /**
   * Documents d'un projet que le relevé parcourt : ceux de `list` qui ont une copie de travail (non archivés ni
   * supprimés), dans le même ordre (le plus récent d'abord), sans calculer leur résumé — `list` contrôlait chaque copie,
   * que le relevé contrôle ensuite lui-même (une copie tout juste enregistrée était ainsi relue trois fois par retour).
   */
  externalSyncIds(p: ExternalSyncParams): string[] {
    if ('documentId' in p) return [p.documentId];
    const rows = this.s.db.all<{ id: string; latest: string | null }>(
      'SELECT d.document_id AS id, (SELECT MAX(v.created_at) FROM document_versions v WHERE v.document_id = d.document_id) AS latest FROM document_details d WHERE d.project_id = ? AND d.archived_at IS NULL',
      p.projectId,
    );
    const latest = new Map(rows.map((r) => [r.id, r.latest]));
    return this.s.items
      .list({ projectId: p.projectId, ids: [...latest.keys()] })
      .map((item) => {
        const at = latest.get(item.id);
        return { id: item.id, updatedAt: at && at > item.updatedAt ? at : item.updatedAt };
      })
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
      .map((d) => d.id);
  }

  isOneDocument(documentId: string): boolean {
    const details = this.details(documentId);
    return !!details && extname(details.working_path).toLowerCase() === '.one';
  }

  /**
   * Copie de travail OneNote au-delà de la capacité du lecteur (taille relevée sans suivre les liens, avant toute
   * lecture ; T2c, D-SD-14 A) : le relevé la prend par le chemin « trop gros pour le lecteur » (`syncOne`), sans lecteur.
   */
  oneCopyBeyondReader(documentId: string): boolean {
    const details = this.details(documentId);
    return !!details && extname(details.working_path).toLowerCase() === '.one' && oneBeyondReader(this.abs(details.working_path));
  }

  /**
   * Capture une copie ONE ; aucun traitement externe ni écriture ici. `p` : relevé qui la demande (« Relire » par défaut) ;
   * seul le relevé automatique au retour admet l'identité réutilisable, comme pour les autres copies (`syncOne`).
   */
  oneExternalSnapshot(documentId: string, p: ExternalSyncParams = { documentId }): OneExternalSnapshot | null {
    const c = this.docContext(documentId);
    if (!c.details || extname(c.details.working_path).toLowerCase() !== '.one') return null;
    if (c.item.deletedAt || c.details.archived_at || projectWriteRefusal(c.project) !== null || this.s.handedBack(c.project.id)) return null; // F3D : se tait, ne lève pas
    const rows = this.versionRows(documentId), latest = rows[rows.length - 1];
    // Relevé qui décide de créer une version : octets relus (hors relevé automatique, sur une identité qui n'a pas bougé) ;
    // les octets capturés sont comparés à la dernière version ci-dessous, puis dans la transaction.
    // Copie-lien (D229-COPIES-SANS-LIEN) : passée au relevé automatique ; sur demande, refus d'origine du lecteur borné
    // (`readOneCopy`, lien jamais suivi : ELOOP), ou le même texte pour un lien de dossier, que l'ouverture suivrait.
    const link = latest ? this.copyLink(c.details.working_path) : null;
    if (link && syncModeOf(p) === 'automatic') return null;
    if (!latest || (!link && this.workingStatus(c.details, latest, syncModeOf(p) === 'automatic') !== 'modified')) return null;
    this.assertDocWritable(c);
    const path = this.abs(c.details.working_path);
    if (link && link !== path) throw copyReadRefusal(true, 'ELOOP');
    const bytes = readOneCopy(path);
    const sha = sha256(bytes);
    // Décision validée par les octets lus : une copie revenue au contenu de la dernière version n'est pas relue.
    if (sha === latest.sha256) {
      this.digests.delete(path);
      return null;
    }
    return { documentId, relativePath: c.details.working_path, previousVersionId: latest.id, source: { bytes, sha256: sha, sourceName: basename(path) } };
  }

  /** Le handler a revalidé session, acteur et droits après lecture ; la transaction revalide la copie/version. */
  syncPreparedOne(snapshot: OneExternalSnapshot, read: PreparedPieceContent): ExternalChange {
    const written: string[] = [];
    try {
      return this.inOneInstant(() => {
        const c = this.docContext(snapshot.documentId);
        this.assertDocWritable(c);
        const rows = this.versionRows(snapshot.documentId), latest = rows[rows.length - 1];
        if (!c.details || c.details.working_path !== snapshot.relativePath || latest?.id !== snapshot.previousVersionId) throw new PosError('CONFLICT', 'La version du document a changé pendant la lecture OneNote. Actualisez les documents.');
        const path = this.abs(c.details.working_path);
        const current = readOneCopy(path);
        if (sha256(current) !== snapshot.source.sha256 || read.sha256 !== snapshot.source.sha256) throw new PosError('CONFLICT', 'La copie OneNote a changé pendant sa lecture. Aucune version n’a été créée ; actualisez les documents.');
        const { content, text } = this.importedContent(path, read);
        const plan = this.planFileVersion(c.item, c.details, content, 'external', text, read.note, this.nextVersion(c.item.id));
        this.declareVersions(c.project.id, c.item.id, [plan]);
        this.writeVersion(plan, c.details, written);
        this.digests.delete(path);
        this.record(c.project.id, DOCUMENT_ENTITY, c.item.id, 'external_change', `Modification hors application enregistrée comme version ${plan.number}`, { ref: c.item.ref, version: plan.number });
        return { documentId: c.item.id, ref: c.item.ref, version: plan.number };
      });
    } catch (e) {
      for (const path of written) removeQuietly(path);
      throw e;
    }
  }

  /* ---------------------------------------------------------------- D-288 (Doc-F, ajout) : relevé, original gardé */

  /** Dossier des originaux gardés d'un document ; manifeste et fichier d'une version (identifiant immuable). */
  private originalPaths(documentId: string, versionId: string): { dir: string; file: (name: string) => string } {
    const dir = `files/documents/${documentId}/originals`;
    // Nom sur le disque court et sûr (`original.<ext>`, extension bornée) : le nom d'origine n'est gardé que dans le manifeste
    // (relecture, point 6 : chemin trop long sous Windows, nom portant « \ »).
    return { dir, file: (name) => `${dir}/${versionId}/original${/^\.[a-z0-9]{1,8}$/i.test(extname(name)) ? extname(name).toLowerCase() : ''}` };
  }

  /**
   * Copie tel quel le fichier d'origine `source` (ancien format, avant conversion) dans un temporaire du dossier des documents :
   * copie en flux, empreinte relevée au passage (même copie que l'import, `copyToNewFile`). Le gestionnaire passe la copie
   * contrôlée qu'il a faite sous une racine, ou le fichier choisi ailleurs (même règle que l'import).
   */
  private stageOriginal(source: string): KeptOriginal {
    const temp = join(this.absWrite('files/documents'), `.original-${randomUUID()}${TEMP_SUFFIX}`);
    const copied = copyToNewFile(source, temp, 'le document n’a pas été importé');
    if (typeof copied !== 'object') throw new PosError('NOT_FOUND', 'Le fichier d’origine est introuvable ou illisible : rien n’a été importé.', { path: source });
    return { path: temp, ...copied, fileName: basename(source) };
  }

  /**
   * Range l'original d'une version, dans la transaction de la version (R-41 : jamais remplacé) : fichier publié en lecture seule
   * sous `originals/<version>/original.<ext>`. Rien n'est écrit à travers un lien de dossier ; le fichier est retiré par l'appelant si
   * la transaction échoue (`written`). Rend l'ancre à porter dans les données de l'événement d'import (relance 1, point 3) : nom
   * d'origine, taille et empreinte, gardés **en base** (historique en ajout seul), jamais sur le disque seul.
   */
  private keepOriginal(documentId: string, versionId: string, original: KeptOriginal, written: string[]): OriginalAnchor {
    const relative = this.originalPaths(documentId, versionId).file(original.fileName);
    this.assertFolderInPlace(documentId, dirname(relative));
    const target = this.absWrite(relative);
    publishVersionFile(original, target);
    written.push(target);
    return { versionId, fileName: original.fileName, size: original.size, sha256: original.sha256 };
  }

  /**
   * Ancre de l'original d'une version, lue dans l'historique (événement `documents.imported` ou `documents.version_imported` du
   * document, données `original`) ; `null` sans ancre valide. Un fichier posé dans le dossier sans événement n'est jamais montré.
   */
  private originalAnchor(documentId: string, versionId: string): OriginalAnchor | null {
    const rows = this.s.db.all<{ data: string | null }>(
      `SELECT data FROM events WHERE entity_id = ? AND action IN ('documents.imported', 'documents.version_imported') AND data LIKE ? ORDER BY seq`,
      documentId,
      `%"versionId":"${versionId}"%`,
    );
    for (const r of rows) {
      const o = parseJson<{ original?: Partial<OriginalAnchor> } | null>(r.data, null)?.original;
      if (!o || o.versionId !== versionId) continue;
      const { fileName, size, sha256: digest } = o;
      if (typeof fileName !== 'string' || !fileName || fileName.length > 255 || /[\\/\u0000]/.test(fileName) || typeof size !== 'number' || typeof digest !== 'string' || !/^[0-9a-f]{64}$/.test(digest)) return null;
      return { versionId, fileName, size, sha256: digest };
    }
    return null;
  }

  /**
   * Original gardé d'une version : ancre lue en base (`originalAnchor`), fichier relevé sans suivre de lien, à la taille ancrée ;
   * `null` sinon. L'empreinte ancrée est contrôlée à l'export, sur les octets relus.
   */
  private keptOriginal(documentId: string, versionId: string): { path: string; fileName: string; size: number; sha256: string } | null {
    const anchor = this.originalAnchor(documentId, versionId);
    if (!anchor) return null;
    const at = this.originalPaths(documentId, versionId);
    if (this.copyLink(at.dir) !== null) return null;
    const relative = at.file(anchor.fileName);
    if (this.copyLink(dirname(relative)) !== null) return null;
    const path = this.abs(relative);
    const f = lstatSync(path, { throwIfNoEntry: false });
    if (!f?.isFile() || f.size !== anchor.size) return null;
    return { path, fileName: anchor.fileName, size: anchor.size, sha256: anchor.sha256 };
  }

  /** Champ `original` d'une version (affichage) : présent seulement si un original est gardé. */
  private originalField(documentId: string, versionId: string): { original?: VersionOriginal } {
    let kept: ReturnType<DocumentService['keptOriginal']>;
    try {
      kept = this.keptOriginal(documentId, versionId);
    } catch {
      // Champ d'affichage seulement : un relevé du disque qui échoue (droits, partage injoignable) ne fait pas échouer la fiche.
      return {};
    }
    return kept ? { original: { fileName: kept.fileName, size: kept.size } } : {};
  }

  /**
   * `documents.versionChanges` : relevé de préservation d'une version par rapport à la précédente (règle `packageDiff` du noyau),
   * et original gardé. Octets des deux versions relus et comparés à leur empreinte (`versionFile`) ; lecture bornée
   * (`PACKAGE_DIFF_LIMITS`, échéance comprise) ; tout refus est rendu comme motif (`available: false`). Rien n'est écrit.
   */
  versionChanges(p: { documentId: string; versionId: string }, now: () => number = Date.now): VersionChanges {
    const rows = this.versionRows(p.documentId);
    this.docContext(p.documentId);
    const index = rows.findIndex((r) => r.id === p.versionId);
    if (index < 0) throw new PosError('NOT_FOUND', 'Version introuvable.', { versionId: p.versionId });
    const row = rows[index]!;
    const previous = index > 0 ? rows[index - 1]! : null;
    const format = packageFormatOf(row.file_name);
    const kept = this.keptOriginal(p.documentId, row.id);
    const base = { documentId: p.documentId, versionId: row.id, version: Number(row.version), previousVersion: previous ? Number(previous.version) : null, format, original: kept ? { fileName: kept.fileName, size: kept.size } : null };
    const refused = (reason: string): VersionChanges => ({ ...base, available: false, reason, categories: [] });
    if (!format) return refused('Le relevé partie par partie ne porte que sur un document Word (.docx), un classeur Excel (.xlsx) ou une présentation PowerPoint (.pptx).');
    if (!previous) return refused('Première version : il n’y a pas de version précédente à comparer.');
    if (packageFormatOf(previous.file_name) !== format) return refused(`La version ${previous.version} n’est pas du même format : rien à comparer partie par partie.`);
    // Taille enregistrée relevée d'abord (relecture, point 1) : un fichier hors borne n'est ni relu ni haché (D-SD-5 : aucune
    // limite d'un document ; la borne est celle du relevé).
    for (const r of [previous, row]) {
      if (Number(r.size) > PACKAGE_DIFF_LIMITS.fileBytes) return refused(`Relevé impossible : version ${r.version} : le fichier dépasse ${PACKAGE_DIFF_LIMITS.fileBytes / 1024 / 1024} Mio, borne du relevé. Rien n’a été lu ; le document est intact.`);
    }
    const deadline = now() + PACKAGE_DIFF_LIMITS.millis;
    const digestsOf = (r: VersionRow) => {
      let file: { path: string };
      try {
        file = this.versionFile(p.documentId, r.id);
      } catch (e) {
        if (!PosError.is(e)) throw e;
        throw new PackageDigestRefusal(`le fichier de la version ${r.version} n’est pas lisible (${e.message})`);
      }
      try {
        return packageDigests(file.path, PACKAGE_DIFF_LIMITS, deadline, now);
      } catch (e) {
        if (e instanceof PackageDigestRefusal) throw new PackageDigestRefusal(`version ${r.version} : ${e.message}`);
        throw e;
      }
    };
    try {
      const before = digestsOf(previous);
      const after = digestsOf(row);
      return { ...base, available: true, reason: null, categories: packageDiff(before, after) };
    } catch (e) {
      if (e instanceof PackageDigestRefusal) return refused(`Relevé impossible : ${e.message}. Rien n’a été lu au-delà ; le document est intact.`);
      throw e;
    }
  }

  /** `documents.exportOriginal` : original gardé d'une version (chemin, nom, empreinte gardée) ; `NOT_FOUND` s'il n'y en a pas. */
  originalFile(documentId: string, versionId: string): { path: string; version: number; fileName: string; sha256: string } {
    const rows = this.versionRows(documentId);
    this.docContext(documentId);
    const row = rows.find((r) => r.id === versionId);
    if (!row) throw new PosError('NOT_FOUND', 'Version introuvable.', { versionId });
    const kept = this.keptOriginal(documentId, row.id);
    if (!kept) throw new PosError('NOT_FOUND', `La version ${row.version} n’a pas de fichier d’origine gardé (elle n’a pas été importée depuis un ancien format, ou l’a été avant que Project OS ne le garde).`, { versionId });
    return { path: kept.path, version: Number(row.version), fileName: kept.fileName, sha256: kept.sha256 };
  }

  /**
   * Fichier d'une version de document (dernière par défaut), contrôlé par son empreinte, pour un export dérivé (PDF,
   * mission 4 de L) : lecture seule, jamais la copie de travail.
   */
  versionFile(documentId: string, versionId?: string): { path: string; version: number; fileName: string; sha256: string } {
    const rows = this.versionRows(documentId);
    this.docContext(documentId);
    const r = versionId ? rows.find((x) => x.id === versionId) : rows[rows.length - 1];
    if (!r) throw new PosError(versionId ? 'NOT_FOUND' : 'VALIDATION', versionId ? 'Version introuvable.' : 'Ce document n’a pas encore de fichier : générez-le ou importez-le d’abord.', { versionId });
    const { path } = this.pathToOpen(documentId, r.id);
    return { path, version: r.version, fileName: r.file_name, sha256: r.sha256 };
  }

  pathToOpen(documentId: string, versionId?: string): { path: string; readOnly: boolean } {
    const c = this.docContext(documentId);
    const rows = this.versionRows(documentId);
    if (versionId) {
      const r = rows.find((x) => x.id === versionId);
      if (!r) throw new PosError('NOT_FOUND', 'Version introuvable.', { versionId });
      const path = this.abs(r.relative_path);
      // Contrôle avant ouverture, aperçu ou export (`versionFile`) : octets relus, jamais une empreinte mémorisée.
      const check = this.checkFile(path, r, false);
      if (check === 'missing' || check === 'unreadable') throw new PosError('NOT_FOUND', `Le fichier de la version ${r.version} est ${check === 'missing' ? 'introuvable' : 'illisible'} ${whereMissing(this.s.db)}.`, { path });
      if (check !== 'same') throw new PosError('WORKSPACE_INVALID', `Le fichier de la version ${r.version} a été altéré sur le disque : il ne correspond plus à son empreinte.`, { path });
      return { path, readOnly: true };
    }
    if (!c.details || rows.length === 0) throw new PosError('VALIDATION', 'Ce document n’a pas encore de fichier : générez-le ou importez-le d’abord.');
    const path = this.abs(c.details.working_path);
    if (c.details.archived_at || c.item.deletedAt || c.project.status !== 'active' || this.s.handedBack(c.project.id)) {
      // Document figé (F3D : copie rendue comprise) : consultation de la dernière version, en lecture seule.
      return this.pathToOpen(documentId, rows[rows.length - 1]!.id);
    }
    const latest = rows[rows.length - 1]!;
    // Dernière version joignable seulement à travers un lien de dossier (dossier du document ou `versions/`,
    // D229-COPIES-SANS-LIEN, décision (3) d'ORCH) : le retirer rendrait toutes les versions introuvables ; ouverture
    // refusée, lien gardé. Limite dite : le bandeau de la copie montrée absente (« recréée à la prochaine ouverture ») est
    // alors inexact.
    this.assertFolderInPlace(documentId, dirname(latest.relative_path), true);
    // Copie seule remplacée par un lien (décision (B)) : traitée comme absente ; le lien lui-même est retiré, jamais ce
    // qu'il vise, puis la copie recréée sans lui : rien n'est lu ni écrit à travers lui.
    const link = this.copyLink(c.details.working_path);
    if (link) removeLink(link);
    if (link || !existsSync(path)) {
      // Copie de travail supprimée hors application : recréée depuis la dernière version (aucune donnée perdue), sur ses
      // octets relus et contrôlés. Des octets altérés recopiés ici deviendraient, au relevé suivant, une version « hors
      // application » en règle.
      this.restoreWorkingCopy(latest, path, 'la copie de travail n’en est pas recréée');
      this.digests.delete(path);
    } else {
      // Version arrivée d'un autre poste (§3.4) : copie **intacte** (octets de sa base) rafraîchie à l'ouverture ; copie
      // **modifiée** gardée telle quelle (son relevé créera une version de base antérieure, jamais une fausse version).
      const base = this.baseOf(documentId);
      if (base && base.versionId !== latest.id && this.checkFile(path, base, false) === 'same') {
        this.restoreWorkingCopy(latest, path, 'la copie de travail n’en est pas rafraîchie');
        this.digests.delete(path);
      }
    }
    return { path, readOnly: false };
  }

  search(projectId: string, query: string, includeArchived = false): SearchHit[] {
    const q = normSearch(query.trim());
    const docs = this.list(projectId, includeArchived);
    if (!q) return docs.map((d) => ({ document: d, matchedIn: [], excerpt: null }));
    const hits: SearchHit[] = [];
    for (const d of docs) {
      const matchedIn: SearchHit['matchedIn'] = [];
      if (normSearch(d.item.title).includes(q)) matchedIn.push('title');
      if (normSearch(d.item.ref).includes(q)) matchedIn.push('ref');
      if (d.stateLabel && normSearch(d.stateLabel).includes(q)) matchedIn.push('state');
      let excerpt: string | null = null;
      const latest = this.s.db.get<{ content_text: string }>('SELECT content_text FROM document_versions WHERE document_id = ? ORDER BY version DESC LIMIT 1', d.item.id);
      const text = latest?.content_text ?? '';
      const at = normSearch(text).indexOf(q);
      if (at >= 0) {
        matchedIn.push('text');
        const start = Math.max(0, at - 60);
        excerpt = `${start > 0 ? '…' : ''}${text.slice(start, at + q.length + 60).replace(/\s+/g, ' ').trim()}${at + q.length + 60 < text.length ? '…' : ''}`;
      }
      if (matchedIn.length) hits.push({ document: d, matchedIn, excerpt });
    }
    return hits;
  }

  /* ------------------------------------------------------------ Rejeu des opérations « enregistrer » (rejeu seul) */

  /**
   * Le chemin des fichiers d'un document est dérivé de son identifiant (`files/documents/<document>/…`) : un identifiant reçu
   * d'un autre poste n'a d'autre forme que celle d'un identifiant créé par l'application (SEC-REPLAY-IDENTIFIANTS). Le contrat
   * le borne déjà (`replayIdSchema`) ; ce contrôle tient aussi pour un appel qui n'a pas passé par lui. Refus avant toute écriture.
   */
  private assertRecordedIds(documentId: string, versions: readonly { versionId: string }[]): void {
    if (!UUID_PATTERN.test(documentId) || versions.some((v) => !UUID_PATTERN.test(v.versionId))) {
      throw new PosError('VALIDATION', 'Identifiant de document ou de version invalide : rien n’a été appliqué.');
    }
  }

  /**
   * Rejeu de `documents.recordCreation` : écrit l'objet du noyau (identifiant imposé), ses compléments puis ses versions,
   * sans rien régénérer. Chemins dérivés ici de champs validés, jamais reçus ; le fichier de chaque version arrive par
   * le magasin des contenus (passe de réception de `sync`). `texts` : textes de recherche recalculés par le gestionnaire
   * pour les versions dont le texte n'a pas voyagé (> 1 Mio).
   */
  recordCreation(p: RecordCreationParams, texts: ReadonlyMap<string, string> = new Map()): { documentId: string } {
    this.assertRecordedIds(p.documentId, p.versions);
    const authoritative = this.s.callInfo().replaySource !== 'received';
    return this.s.tx(() => {
      const project = this.s.projects.get(p.projectId);
      if (authoritative && project.status !== 'active') throw new PosError('CONFLICT', `Le projet « ${project.name} » a été clôturé avant votre document ; votre fichier est conservé.`);
      if (authoritative) this.s.projects.assertWritable(project);
      if (authoritative) this.assertDeclaredSource(project, p.versions);
      const type = this.documentType(this.s.projects.methodOf(project), p.typeKey);
      const templateId = p.templateId && this.s.db.get('SELECT 1 AS x FROM document_templates WHERE id = ?', p.templateId) ? p.templateId : null;
      const item = this.createDocumentItem(project, type, p.title, p.fields, templateId, '', p.origin, p.workingName);
      if (item.id !== p.documentId) throw new PosError('CONFLICT', 'Rejeu divergent : le document créé n’a pas l’identifiant de l’original. Rien n’a été appliqué.', { documentId: p.documentId });
      const details = this.details(item.id)!;
      this.writeRecordedVersions(project, item, details, p.versions, p.fileRefs, texts, true);
      return { documentId: item.id };
    });
  }

  /**
   * Rejeu de `documents.recordVersion` : versions (relevé éventuel puis nouvelle version) d'un document existant, puis son
   * archivage si demandé. Au point (et seulement là : un poste qui reçoit une opération acceptée n'y refait pas les contrôles),
   * la version concurrente est **refusée** (jamais écrasée) : `baseVersionId` doit être la dernière version connue, le
   * document ne doit être ni supprimé, ni archivé, ni d'un projet clôturé. Le refus nomme l'auteur de la version arrivée
   * avant et son numéro ; le fichier de l'auteur est conservé dans son dossier de récupération.
   */
  recordVersion(p: RecordVersionParams, texts: ReadonlyMap<string, string> = new Map()): { documentId: string; versionIds: string[] } {
    this.assertRecordedIds(p.documentId, p.versions);
    const authoritative = this.s.callInfo().replaySource !== 'received';
    const cleanup: string[] = [];
    const out = this.s.tx(() => {
      const c = this.docContext(p.documentId);
      if (c.item.projectId !== p.projectId) throw new PosError('VALIDATION', 'Ce document n’appartient pas au projet indiqué.');
      const rows = this.versionRows(p.documentId);
      const latest = rows[rows.length - 1];
      if (p.versions.length > 0) {
        if (authoritative) {
          this.assertRecordable(c, rows, p);
          this.assertDeclaredSource(c.project, p.versions);
        }
        // Poste dont la copie de travail est antérieure à la base (document d'avant la mise à jour) : la copie vient de la
        // dernière version connue, jamais d'une version qui arrive.
        if (latest && !this.s.db.get('SELECT 1 AS x FROM document_working_copies WHERE document_id = ?', p.documentId)) this.setBase(p.documentId, latest);
      }
      let details = c.details;
      if (!details && p.versions.length > 0) {
        // Document créé hors du module, géré à la première génération (compléments absents ici).
        const first = p.versions[0]!;
        const working = /^v\d+-(.+)$/.exec(first.fileName)?.[1];
        if (!working) throw new PosError('VALIDATION', 'Nom de fichier de version invalide.');
        const template = first.templateVersionId ? this.s.db.get<{ template_id: string }>('SELECT template_id FROM document_template_versions WHERE id = ?', first.templateVersionId) : undefined;
        this.s.db.run(
          `INSERT INTO document_details (document_id, project_id, template_id, working_path, archived_at, archived_by, created_at, created_by) VALUES (?, ?, ?, ?, NULL, NULL, ?, ?)`,
          c.item.id, c.project.id, template?.template_id ?? null, `files/documents/${c.item.id}/${working}`, this.s.now(), this.s.actor.name,
        );
        details = this.details(c.item.id);
      }
      if (!details) throw new PosError('VALIDATION', 'Ce document n’a pas encore de fichier géré.');
      // Opération acceptée par le point (reçue) : ses versions font foi. Une version de ce poste que le point n'a pas
      // retenue (même numéro, refusée ou pas encore envoyée) cède la place, son travail est gardé (§3.5).
      if (!authoritative && p.versions[0]) this.displaceLocalVersions(c.project, c.item, details, p.versions[0].number, new Set(p.versions.map((v) => v.versionId)), cleanup);
      this.writeRecordedVersions(c.project, c.item, details, p.versions, p.fileRefs, texts, false);
      if (p.archived !== undefined && (details.archived_at !== null) !== p.archived) {
        this.s.db.run('UPDATE document_details SET archived_at = ?, archived_by = ? WHERE document_id = ?', p.archived ? this.s.now() : null, p.archived ? this.s.actor.name : null, c.item.id);
        this.record(c.project.id, DOCUMENT_ENTITY, c.item.id, p.archived ? 'archived' : 'unarchived', p.archived ? 'Document archivé (versions conservées)' : 'Document désarchivé', { ref: c.item.ref });
      }
      return { documentId: c.item.id, versionIds: p.versions.map((v) => v.versionId) };
    });
    for (const f of cleanup) removeQuietly(f);
    return out;
  }

  /**
   * Version concurrente de ce poste, **jamais retenue par le point** : elle cède la place à la version du point de même
   * numéro (les versions du point font foi, même ordre partout). Rien n'est perdu : le fichier de chaque version cédée est
   * gardé dans `files/documents/<document>/recovered/` (non servi, propre au poste) et la copie de travail — qui en
   * portait le contenu — reste telle quelle, désormais **modifiée** par rapport à sa base (la version qui précède) : son
   * enregistrement (« Enregistrer comme nouvelle version ») crée la version suivante, sans nouveau dépôt (le contenu est
   * déjà au point). Les versions sont immuables : seul ce chemin lève, le temps de la transaction, le déclencheur
   * d'interdiction de suppression, pour des lignes que le point n'a jamais acceptées. Fichiers d'origine retirés par
   * l'appelant après la validation (`cleanup`).
   */
  private displaceLocalVersions(project: Project, item: Item, details: DetailsRow, fromNumber: number, keepIds: ReadonlySet<string>, cleanup: string[]): void {
    const displaced = this.s.db.all<VersionRow>('SELECT * FROM document_versions WHERE document_id = ? AND version >= ? ORDER BY version', item.id, fromNumber).filter((r) => !keepIds.has(r.id));
    if (displaced.length === 0) return;
    // Le point fait foi (revue des corrections d'ORCH, B1-a) : la réception ne refuse jamais (une opération reçue refusée
    // n'est jamais rejouée, le poste resterait divergent). Un fichier de version douteux — remplacé par un lien (même sans
    // cible), porteur d'autres octets, illisible — ou un dossier du document remplacé par un lien (versions/, recovered/,
    // jonction comprise, D229-COPIES-SANS-LIEN (4) et (5)), ou une destination déjà occupée par un lien : la version cède
    // quand même sa place, mais rien n'en est gardé ; rien n'est lu, copié ni retiré à travers un lien, et l'historique le
    // dit. Le travail du poste reste dans la copie de travail.
    const notKept: number[] = [];
    for (const r of displaced) {
      const versionsLinked = this.copyLink(dirname(r.relative_path)) !== null;
      const recoveredLinked = this.copyLink(`files/documents/${item.id}/recovered`) !== null;
      const from = this.abs(r.relative_path);
      if (versionsLinked) {
        // Fichier derrière un lien de dossier : ni lu, ni retiré (le retirer effacerait la cible hors de l'espace).
        notKept.push(Number(r.version));
        continue;
      }
      const fromStat = lstatSync(from, { throwIfNoEntry: false });
      if (!fromStat) continue;
      if (fromStat.isSymbolicLink() || recoveredLinked) {
        // Lien à la place du fichier de la version : retiré lui-même par l'appelant (removeQuietly ne le suit pas).
        notKept.push(Number(r.version));
        cleanup.push(from);
        continue;
      }
      // Un fichier déjà gardé sous ce nom avec d'autres octets (même numéro cédé une seconde fois) n'est jamais remplacé :
      // le nouveau reçoit un nom distinct (début de son empreinte). Destination relevée sans suivre de lien avant la copie
      // (décision (7)) : un lien, même sans cible (`existsSync` le dit absent), y fait passer la version sans la garder.
      let name = r.file_name;
      let to = this.absWrite(`files/documents/${item.id}/recovered/${name}`);
      mkdirSync(dirname(to), { recursive: true });
      if (existsSync(to) && this.checkFile(to, r, false) !== 'same') {
        name = `${basename(r.file_name, extname(r.file_name))}.${r.sha256.slice(0, 8)}${extname(r.file_name)}`;
        to = this.absWrite(`files/documents/${item.id}/recovered/${name}`);
      }
      const kept = lstatSync(to, { throwIfNoEntry: false });
      if (kept?.isSymbolicLink()) {
        notKept.push(Number(r.version));
        cleanup.push(from);
        continue;
      }
      if (!kept) {
        // Copie sans suivre de lien (`openNoFollowSync`, Windows compris), contrôlée contre la taille et l'empreinte de la
        // version avant d'être publiée sans remplacement : d'autres octets ne sont jamais gardés comme cette version (B1).
        const temp = tempBeside(to);
        const copied = copyToNewFile(from, temp, 'la version cédée n’a pas été gardée', { noFollow: true, maxBytes: r.size });
        if (copied === 'absent') continue;
        if (copied === 'unreadable' || copied === 'longer' || copied.size !== r.size || copied.sha256 !== r.sha256) {
          if (copied !== 'unreadable') removeTemp(temp);
          notKept.push(Number(r.version));
          cleanup.push(from);
          continue;
        }
        try {
          publishWithoutReplace(temp, to);
        } catch {
          // Destination occupée entre le relevé et la publication : le temporaire est retiré, la version n'est pas gardée.
          removeTemp(temp);
          notKept.push(Number(r.version));
          cleanup.push(from);
          continue;
        }
      }
      cleanup.push(from);
      this.keepInRecoveryFolder(project, item, r, `files/documents/${item.id}/recovered/${name}`);
    }
    this.s.db.exec('DROP TRIGGER document_versions_no_delete');
    for (const r of displaced) this.s.db.run('DELETE FROM document_versions WHERE id = ?', r.id);
    this.s.db.exec(`CREATE TRIGGER document_versions_no_delete BEFORE DELETE ON document_versions
      BEGIN SELECT RAISE(ABORT, 'IMMUTABLE: version de document'); END;`);
    const base = this.s.db.get<{ base_version_id: string }>('SELECT base_version_id FROM document_working_copies WHERE document_id = ?', item.id);
    if (base && displaced.some((r) => r.id === base.base_version_id)) {
      // La copie de travail venait d'une version cédée : sa base est la version qui précède.
      const previous = this.versionRows(item.id).pop();
      if (previous) this.setBase(item.id, previous);
      else this.s.db.run('DELETE FROM document_working_copies WHERE document_id = ?', item.id);
    }
    this.digests.delete(this.abs(details.working_path));
    const numbers = displaced.map((r) => Number(r.version));
    this.record(
      project.id,
      DOCUMENT_ENTITY,
      item.id,
      'version_displaced',
      notKept.length === 0
        ? `Votre version ${numbers.join(', ')} n’a pas été retenue : une autre version est arrivée avant la vôtre. Votre fichier est conservé (copie de travail et dossier « recovered » du document) : enregistrez-le comme nouvelle version.`
        : `Votre version ${numbers.join(', ')} n’a pas été retenue : une autre version est arrivée avant la vôtre. Le fichier de la version ${notKept.join(', ')} n’a pas été gardé dans le dossier « recovered » : il avait été remplacé (lien) ou modifié, ou un dossier du document est un lien ; Project OS n’a rien lu, copié ni retiré à travers un lien. Votre travail reste dans la copie de travail : enregistrez-le comme nouvelle version.`,
      { ref: item.ref, versions: numbers, ...(notKept.length ? { notKept } : {}) },
    );
  }

  /**
   * Entrée du dossier de récupération (sorte `document`, DOC-1b) pour une version cédée dont le fichier est gardé sous
   * `recovered/` : écrite dans la transaction de la cession, sans copie du contenu (la ligne de K désigne ce fichier, source
   * unique ; K l'exporte, l'ouvre en lecture et, à « Abandonner », le retire). Choix de la sorte `document` plutôt que
   * `working-copy` : ce qui est gardé est le fichier d'une **version** non retenue, pas la copie de travail du poste (qui
   * reste en place, modifiée, et s'enregistre par « Enregistrer comme version suivante »). Visible du seul compte auteur de la
   * version (retrouvé par son nom) ; sans table de récupération (espace sans synchronisation) ou sans compte retrouvé : rien.
   */
  private keepInRecoveryFolder(project: Project, item: Item, r: VersionRow, relativePath: string): void {
    const db = this.s.db;
    if (!db.get('SELECT 1 AS x FROM sqlite_master WHERE type = ? AND name = ?', 'table', 'sync_recovery_items')) return;
    const account = db.get('SELECT 1 AS x FROM sqlite_master WHERE type = ? AND name = ?', 'table', 'access_accounts')
      ? db.get<{ id: string }>('SELECT id FROM access_accounts WHERE name = ?', r.created_by)
      : undefined;
    if (!account) return;
    const number = Number(r.version);
    const by = this.s.actor.name;
    const payload = {
      method: 'documents.recordVersion',
      at: r.created_at,
      documentId: item.id,
      documentRef: item.ref,
      version: number,
      displacedBy: by,
      message: `Votre version ${number} n’a pas été retenue : ${by} a ajouté la version ${number} avant vous. Votre fichier est conservé ici : enregistrez-le comme version suivante, exportez-le ou abandonnez-le.`,
    };
    db.run(
      `INSERT INTO sync_recovery_items (id, kind, account_id, origin_project_id, entity_kind, entity_id, label, payload, size, sha256, file_path, reason, origin_operation_id, item_key, created_at)
       VALUES (?, 'document', ?, ?, 'item', ?, ?, ?, ?, ?, ?, 'refused', ?, ?, ?)
       ON CONFLICT (origin_operation_id, kind, item_key) DO NOTHING`,
      newId(), account.id, project.id, item.id, basename(relativePath), JSON.stringify(payload), Number(r.size), r.sha256, relativePath, this.s.callInfo().operationId ?? r.id, r.id, this.s.now(),
    );
  }

  /**
   * Source déclarée par une opération rejouée (B4, choix 7). **Seulement là où le serveur fait foi** (origine, point, rejeu
   * local : les appelants ne l'invoquent pas pour une opération reçue du point, que les postes appliquent telle quelle).
   * Une opération dont le compte rendu se déclare repris d'un document d'un autre projet est refusée **en entière** si ce
   * document est présent sur ce nœud et que son auteur ne le lit pas, si le projet déclaré n'est pas le sien, ou si sa
   * méthode n'est pas celle du projet où l'on écrit. Un document absent de ce nœud n'est pas un motif de refus. Menace
   * visée : la cohérence de la trace, pas la confidentialité. Le refus ne nomme rien.
   */
  private assertDeclaredSource(project: Project, versions: readonly RecordedVersion[]): void {
    for (const v of versions) {
      const trace = parseCarryOver(v.report);
      if (!trace || !isOtherProjectTrace(trace)) continue;
      const row = this.s.db.get<{ id: string }>('SELECT id FROM items WHERE id = ?', trace.source.documentId);
      if (!row) continue;
      const refuse = () => new PosError('FORBIDDEN', 'Cette opération déclare une reprise depuis un document que son auteur ne peut pas lire ou qui n’est pas d’une méthode compatible : elle n’a pas été appliquée.');
      const item = this.s.items.get(row.id);
      if (!this.callerReads(item)) throw refuse();
      if (item.projectId !== trace.source.projectId || item.projectId === project.id) throw refuse();
      if (this.s.projects.get(item.projectId).methodKey !== project.methodKey) throw refuse();
    }
  }

  /** Contrôles du point avant d'accepter des versions (voir `recordVersion`) : refus `CONFLICT`, message en français clair. */
  private assertRecordable(c: { item: Item; project: Project; details: DetailsRow | undefined }, rows: VersionRow[], p: RecordVersionParams): void {
    const kept = 'votre fichier est conservé.';
    if (c.item.deletedAt) throw new PosError('CONFLICT', `Ce document a été supprimé avant votre version ; ${kept}`, { documentId: p.documentId });
    if (c.details?.archived_at) {
      const by = c.details.archived_by ? ` par ${c.details.archived_by}` : '';
      throw new PosError('CONFLICT', `Ce document a été archivé${by} avant votre version ; ${kept}`, { documentId: p.documentId });
    }
    if (projectWriteRefusal(c.project) !== null) throw new PosError('CONFLICT', `Le projet « ${c.project.name} » a été clôturé avant votre version ; ${kept}`, { documentId: p.documentId });
    const latest = rows[rows.length - 1];
    if ((latest?.id ?? null) !== p.baseVersionId) {
      const base = rows.find((r) => r.id === p.baseVersionId);
      const ahead = rows.find((r) => Number(r.version) > Number(base?.version ?? 0)) ?? latest;
      const who = ahead?.created_by ? ahead.created_by : 'Un autre membre';
      throw new PosError('CONFLICT', `${who} a ajouté la version ${ahead ? Number(ahead.version) : 1} avant vous ; ${kept}`, { documentId: p.documentId, baseVersionId: p.baseVersionId, latestVersionId: latest?.id ?? null });
    }
    const first = Number(latest?.version ?? 0) + 1;
    p.versions.forEach((v, i) => {
      if (v.number !== first + i) throw new PosError('CONFLICT', `Numéro de version inattendu (${v.number} au lieu de ${first + i}) ; ${kept}`, { documentId: p.documentId });
    });
  }

  /**
   * Lignes des versions reçues (création : `creating`). Identifiants pris par `newEntityId()` dans l'ordre de l'original
   * (imposés au rejeu, C2) ; chemin dérivé de `documentId`, du numéro et du nom de la copie de travail, jamais reçu ; la
   * ligne est écrite avant l'arrivée du fichier, que la synchronisation pose ensuite (« jamais un rejeu sans le contenu »
   * est tenu avant le rejeu par le magasin des contenus). Un modèle ou une version de modèle inconnu de ce poste (les
   * modèles ne sont pas encore répliqués, DOC-2) laisse le lien vide.
   */
  private writeRecordedVersions(project: Project, item: Item, details: DetailsRow, versions: readonly RecordedVersion[], fileRefs: readonly FileRef[], texts: ReadonlyMap<string, string>, creating: boolean): void {
    const working = basename(details.working_path);
    const def = this.s.projects.methodOf(project);
    for (const v of versions) {
      if (v.fileName !== `v${v.number}-${working}`) throw new PosError('VALIDATION', 'Nom de fichier de version invalide : il ne correspond pas à la copie de travail du document.', { versionId: v.versionId });
      const id = this.s.newEntityId();
      if (id !== v.versionId) throw new PosError('CONFLICT', 'Rejeu divergent : la version créée n’a pas l’identifiant de l’original. Rien n’a été appliqué.', { versionId: v.versionId });
      const ref = fileRefs[v.contentIndex];
      if (!ref) throw new PosError('VALIDATION', 'Version sans contenu.', { versionId: v.versionId });
      if (ref.fileName !== v.fileName) throw new PosError('VALIDATION', 'Le contenu désigné ne correspond pas au fichier de la version.', { versionId: v.versionId });
      const stored = { size: ref.size, sha256: ref.sha256 };
      const tv = v.templateVersionId ? this.s.db.get<{ template_id: string }>('SELECT template_id FROM document_template_versions WHERE id = ?', v.templateVersionId) : undefined;
      const rowsBefore = this.versionRows(item.id);
      this.insertVersion({
        id,
        documentId: item.id,
        version: v.number,
        source: v.source,
        fileName: v.fileName,
        relativePath: `files/documents/${item.id}/versions/${v.fileName}`,
        stored,
        templateVersionId: tv ? v.templateVersionId ?? null : null,
        bindings: (v.bindings as Binding[] | null | undefined) ?? null,
        referenceValues: (v.referenceValues as ReferenceValues | null | undefined) ?? null,
        report: (v.report as GenerationReport | null | undefined) ?? null,
        text: v.text ?? texts.get(id) ?? '',
        state: v.stateAtCreation ?? null,
        note: v.note ?? null,
        projectId: details.project_id,
      });
      if (v.source === 'generated') {
        if (tv && details.template_id !== tv.template_id) this.s.db.run('UPDATE document_details SET template_id = ? WHERE document_id = ?', tv.template_id, item.id);
        this.record(project.id, DOCUMENT_ENTITY, item.id, 'generated', `Version ${v.number} générée depuis un modèle${(() => { const t = parseCarryOver(v.report); return t ? carryOverEventSuffix(t) : ''; })()}`, { ref: item.ref, version: v.number });
        if (!creating && this.lastValidatedVersion(item, def, rowsBefore) !== null && stateCategory(def, item.typeKey, item.state) === 'done') {
          this.record(project.id, DOCUMENT_ENTITY, item.id, 'new_version_after_validation', `Nouvelle version ${v.number} créée alors que le document est dans un état terminé : la version validée reste consultable`, { version: v.number });
        }
      } else if (v.source === 'external') {
        this.record(project.id, DOCUMENT_ENTITY, item.id, 'external_change', `Modification hors application enregistrée comme version ${v.number}`, { ref: item.ref, version: v.number });
      } else if (creating) {
        this.record(project.id, DOCUMENT_ENTITY, item.id, 'imported', 'Document importé (version 1)', { ref: item.ref });
      } else {
        this.record(project.id, DOCUMENT_ENTITY, item.id, 'version_imported', `Version ${v.number} importée`, { ref: item.ref, version: v.number });
      }
    }
  }

  /**
   * Archivage (gel du document) : une modification de la copie de travail non encore relevée est d'abord enregistrée
   * comme version, sur ses octets relus ; copie présente mais illisible : archivage refusé. Copie OneNote : non relue ici,
   * quelle que soit sa taille. Jusqu'à 16 Mio, elle n'est relevée que par le lecteur asynchrone (« Relire », retour dans
   * l'application) ; au-delà (T2c, D-SD-14 A), `syncOne` pourrait la relever sans lecteur, mais l'archivage ne le fait pas
   * encore (point ouvert). Limite : une modification OneNote non relevée reste sur le disque, hors des versions.
   */
  setArchived(documentId: string, archived: boolean): DocumentDetail {
    let releve: ReleveStaging | null = null;
    if (archived) {
      const c = this.docContext(documentId);
      this.s.projects.assertWritable(c.project);
      if (c.details && !c.details.archived_at && extname(c.details.working_path).toLowerCase() !== '.one') releve = this.prepareReleve(documentId, 'refuse');
    }
    const written: string[] = [];
    try {
      this.inOneInstant(() => {
        const c = this.docContext(documentId);
        this.s.projects.assertWritable(c.project);
        if (!c.details) {
          throw new PosError('VALIDATION', 'Ce document n’a pas encore de fichier géré : rien à archiver.');
        }
        if ((c.details.archived_at !== null) === archived) return;
        // Relevé éventuel de la copie modifiée, puis archivage : une seule opération « enregistrer une version ».
        const plans: VersionPlan[] = releve ? [this.planFileVersion(c.item, c.details, releve.staged, 'external', releve.text, releve.note, this.nextVersion(c.item.id))] : [];
        this.declareVersions(c.project.id, c.item.id, plans, archived);
        for (const plan of plans) this.writeVersion(plan, c.details, written);
        if (plans[0]) this.record(c.project.id, DOCUMENT_ENTITY, c.item.id, 'external_change', `Modification hors application enregistrée comme version ${plans[0].number}`, { ref: c.item.ref, version: plans[0].number });
        this.s.db.run('UPDATE document_details SET archived_at = ?, archived_by = ? WHERE document_id = ?', archived ? this.s.now() : null, archived ? this.s.actor.name : null, c.item.id);
        this.record(c.project.id, DOCUMENT_ENTITY, c.item.id, archived ? 'archived' : 'unarchived', archived ? 'Document archivé (versions conservées)' : 'Document désarchivé', { ref: c.item.ref });
      });
    } catch (e) {
      for (const f of written) removeQuietly(f);
      throw e;
    } finally {
      if (releve) removeTemp(releve.staged.path);
    }
    return this.get(documentId);
  }

  divergences(documentId: string, versionId?: string): DivergenceReport {
    return this.divergenceReport(documentId, versionId).report;
  }

  /* ============================================================ Reprise des valeurs d'un document (B3) */

  /**
   * Vérifie une demande de reprise avant toute écriture et rend ce qu'elle écrira : les textes d'emplacements lus **par le
   * serveur** dans la version d'origine (jamais ceux du client) et la trace (références et libellés, aucune valeur).
   */
  private prepareCarryOver(p: { projectId: string; templateId: string; templateVersion?: number | undefined; documentId?: string | undefined; fields?: FieldValues | undefined }, c: CarryOverParam): { slotValues: Record<string, string>; trace: CarryOverTrace } {
    const fieldKeys = c.fields ?? [];
    const slotKeys = c.slots ?? [];
    const total = fieldKeys.length + slotKeys.length;
    if (total === 0) throw new PosError('VALIDATION', 'Rien à reprendre : cochez au moins une valeur.');
    if (total > REUSE_LIMITS.values) throw new PosError('VALIDATION', `Une reprise porte au plus ${REUSE_LIMITS.values} valeurs.`);
    if (new Set(fieldKeys).size !== fieldKeys.length || new Set(slotKeys).size !== slotKeys.length) throw new PosError('VALIDATION', 'Une valeur à reprendre est demandée deux fois.');
    if (p.documentId) {
      if (c.fromDocumentId !== p.documentId) throw new PosError('VALIDATION', 'Pour régénérer un document, la version à reprendre est celle de ce même document.');
      if (fieldKeys.length) throw new PosError('VALIDATION', 'Une régénération ne reprend pas de champs : ils sont déjà ceux du document.');
    }
    if (slotKeys.length && !c.fromVersionId) throw new PosError('VALIDATION', 'Pour reprendre des valeurs du fichier, indiquez la version du document d’origine que vous avez vue.');
    const plan = this.reusePlan({ projectId: p.projectId, templateId: p.templateId, templateVersion: p.templateVersion, fromDocumentId: c.fromDocumentId, fromVersionId: c.fromVersionId, documentId: p.documentId });
    // Cas 3 : le plan est déjà décidé (lecture, méthode, document) ; ici seulement la forme de la demande.
    if (plan.mode === 'other_project' && slotKeys.length) throw new PosError('VALIDATION', 'Une reprise depuis un autre projet ne reprend que des champs du document.');
    if (plan.fromVersion === null) throw new PosError('VALIDATION', 'Ce document n’a encore aucune version : rien à reprendre.');
    const stale = 'actualisez la reprise pour voir ce qui peut être repris.';
    const slotValues: Record<string, string> = {};
    const values: CarryOverValue[] = [];
    const t = this.templateRow(p.templateId);
    const type = this.documentType(this.s.projects.methodOf(this.s.projects.get(p.projectId)), t.type_key);
    for (const key of fieldKeys) {
      const line = plan.fields.find((l) => l.key === key && l.carriable);
      const def = type.fields.find((f) => f.key === key);
      if (!line || !def) throw new PosError('VALIDATION', `Un champ à reprendre ne peut pas l’être : ${stale}`);
      const sent = normalizeFieldValue(def, p.fields?.[key]);
      if (sent.issue || JSON.stringify(sent.value) !== JSON.stringify(line.value)) {
        throw new PosError('VALIDATION', `Le champ « ${line.label} » n’a pas la valeur du document d’origine (le document a changé depuis l’affichage de la reprise, ou la valeur a été modifiée) : ${stale}`);
      }
      values.push({ key, label: line.label, kind: 'field' });
    }
    for (const key of slotKeys) {
      const line = plan.slots.find((l) => l.kind === 'slot' && l.key === key && l.carriable);
      if (!line || typeof line.value !== 'string') throw new PosError('VALIDATION', `Une valeur du fichier à reprendre ne peut pas l’être : ${stale}`);
      slotValues[key] = line.value;
      values.push({ key, label: line.label, kind: 'slot' });
    }
    if (plan.mode === 'other_project') {
      // Identifiants lus par le serveur (le client n'a envoyé que `fromDocumentId`), jamais la référence ni le titre.
      const source = this.s.items.get(plan.fromDocumentId);
      return { slotValues, trace: { kind: 'other_project', fromVersion: plan.fromVersion, values: values.map((v) => ({ key: v.key, label: v.label, kind: 'field' as const })), source: { projectId: source.projectId, documentId: source.id } } };
    }
    return { slotValues, trace: { fromRef: plan.fromRef, fromVersion: plan.fromVersion, values } };
  }

  /**
   * Le compte de l'appel lit-il cet élément ? Même décision « à blanc » que `assertReadsEveryUsedItem` (`items.get`, aucune
   * écriture ni trace). Mode individuel : toute lecture accordée.
   */
  private callerReads(it: Item): boolean {
    const info = this.s.callInfo();
    const actor = this.s.actor;
    type WriteCheck = Parameters<WorkspaceSession['checkServiceWrite']>[0];
    const operation = {
      kind: 'document' as string as WriteCheck['operation']['kind'],
      operationId: info.operationId ?? it.id,
      accountId: actor.id,
      accountName: actor.name,
      label: `Plan de reprise des valeurs du document ${it.ref}`,
    };
    return this.s.checkServiceWrite({
      operation,
      action: 'update',
      method: 'items.get',
      target: { projectId: it.projectId, typeKey: it.typeKey, objectId: it.id, subject: { title: it.title, state: it.state, fields: it.fields } },
    }).allowed;
  }

  /**
   * Le compte de l'appel lit-il ce projet ? Même décision « à blanc » que `callerReads`, pour `projects.get` (précédents :
   * `extensions/reads.ts`, `portfolio/reads.ts`). Mode individuel : toute lecture accordée. Une décision qui échoue vaut
   * « non lu », jamais une exception.
   */
  private callerReadsProject(project: Project): boolean {
    const info = this.s.callInfo();
    const actor = this.s.actor;
    type WriteCheck = Parameters<WorkspaceSession['checkServiceWrite']>[0];
    try {
      return this.s.checkServiceWrite({
        operation: { kind: 'document' as string as WriteCheck['operation']['kind'], operationId: info.operationId ?? project.id, accountId: actor.id, accountName: actor.name, label: 'Liste des documents d’autres projets à reprendre' },
        action: 'update',
        method: 'projects.get',
        target: { projectId: project.id },
      }).allowed;
    } catch {
      return false;
    }
  }

  /**
   * Documents d'autres projets de la même méthode que le compte peut reprendre (B4). **Lecture seule.** Filtrée ici, jamais
   * par un oracle : un projet n'est listé, avec son nom, que si le compte lit le projet lui-même et au moins un de ses
   * documents ; seuls les documents lus sont rendus. Ordre : filtrer d'abord (projet lu, document lu), borner ensuite ;
   * `more` ne compte que des éléments lus (sinon c'est un oracle d'existence). Un projet clôturé ou archivé est une source
   * valide. Un compte qui lit un document sans lire son projet ne le voit pas ici (il peut le reprendre par identifiant).
   */
  reuseSources(p: { projectId: string }): ReuseSources {
    const target = this.s.projects.get(p.projectId);
    const lim = REUSE_SOURCE_LIMITS;
    let decisions = 0;
    let partial = false;
    const decide = (f: () => boolean): boolean | null => {
      if (decisions >= lim.decisions) {
        partial = true;
        return null;
      }
      decisions += 1;
      return f();
    };
    const projects: ReuseSourceProject[] = [];
    let more = 0;
    const candidates = this.s.projects
      .list()
      .filter((x) => x.id !== target.id && x.methodKey === target.methodKey && !projectDeletedAt(x))
      .sort((a, b) => (a.updatedAt < b.updatedAt ? 1 : a.updatedAt > b.updatedAt ? -1 : 0));
    for (const candidate of candidates) {
      const readsProject = decide(() => this.callerReadsProject(candidate));
      if (readsProject === null) break;
      if (!readsProject) continue;
      const def = this.s.projects.methodOf(candidate);
      let documents: Item[];
      try {
        documents = this.s.items
          .list({ projectId: candidate.id })
          .filter((it) => !it.deletedAt && (findType(def, it.typeKey)?.traits.includes('document') || this.details(it.id)))
          .sort((a, b) => (a.updatedAt < b.updatedAt ? 1 : a.updatedAt > b.updatedAt ? -1 : 0));
      } catch {
        // Un projet dont les éléments ne se relisent plus n'est pas une source : la liste des autres continue, sans message.
        continue;
      }
      const entry: ReuseSourceProject = { id: candidate.id, name: candidate.name, documents: [], more: 0 };
      const listed = projects.length < lim.projects;
      let found = false;
      for (const it of documents) {
        const reads = decide(() => this.callerReads(it));
        if (reads === null) break;
        if (!reads) continue;
        found = true;
        if (!listed) break;
        if (entry.documents.length < lim.documentsPerProject) entry.documents.push({ id: it.id, ref: it.ref, title: it.title, updatedAt: it.updatedAt });
        else entry.more += 1;
      }
      if (found) {
        if (listed) projects.push(entry);
        else more += 1;
      }
      if (partial) break;
    }
    return { projects, more, partial };
  }

  /**
   * Document d'origine d'une reprise. Aucun oracle : un identifiant inconnu, un document que le compte ne lit pas et un
   * élément qui n'existe pas donnent le même refus. Les refus clairs ne sont dits qu'à qui lit le document. Même projet :
   * ordre de B3 (supprimé, puis type) ; autre projet : pas un document, supprimé, projet supprimé, méthode.
   */
  private reuseSource(documentId: string, target: Project): ReturnType<DocumentService['docContext']> {
    const notFound = () => new PosError('NOT_FOUND', 'Document d’origine introuvable.');
    let item: Item;
    try {
      item = this.s.items.get(documentId);
    } catch (e) {
      throw PosError.is(e) ? notFound() : e;
    }
    if (!this.callerReads(item)) throw notFound();
    if (item.projectId === target.id) {
      if (item.deletedAt) throw new PosError('IMMUTABLE', 'Le document d’origine a été supprimé : restaurez-le pour reprendre ses valeurs.');
      return this.docContext(documentId);
    }
    const c = this.docContext(documentId);
    const refusal = checkOtherProjectSource({ targetMethodKey: target.methodKey, sourceMethodKey: c.project.methodKey, sourceProject: c.project, documentDeleted: Boolean(item.deletedAt) });
    if (refusal) throw new PosError(refusal.code, refusal.message);
    return c;
  }

  /**
   * Plan de reprise : ce qui serait repris du document d'origine pour générer depuis un modèle. **Lecture seule** : rien
   * n'est écrit, ni ligne, ni fichier, ni événement. Mêmes droits que la génération (`assertReadsEveryUsedItem` sur le
   * modèle cible, appelé tel quel) ; la lecture du document d'origine est décidée ici. Les valeurs saisies dans le fichier
   * viennent de `divergenceReport` (une seule relecture, comparateur non copié) ; leur disponibilité est décidée d'après la
   * lignée de la version, jamais d'après le résultat des écarts (une version importée dirait « retiré » partout).
   */
  reusePlan(p: { projectId: string; templateId: string; templateVersion?: number | undefined; fromDocumentId: string; fromVersionId?: string | undefined; documentId?: string | undefined }): ReusePlan {
    const t = this.templateRow(p.templateId);
    if (t.archived_at) throw new PosError('IMMUTABLE', 'Ce modèle est archivé : désarchivez-le pour l’utiliser de nouveau.');
    this.requireAssociation(t, 'générer un document');
    const published = this.templateVersions(t.id).filter((v) => v.status === 'published');
    const tv = p.templateVersion ? published.find((v) => Number(v.version) === p.templateVersion) : published[published.length - 1];
    if (!tv) {
      throw new PosError('VALIDATION', p.templateVersion ? `Le modèle « ${t.name} » n’a pas de version publiée ${p.templateVersion}.` : `Le modèle « ${t.name} » n’a aucune version publiée.`);
    }
    const project = this.s.projects.get(p.projectId);
    if (!this.serving(t, project)) throw new PosError('VALIDATION', `Le modèle « ${t.name} » est rattaché à une autre méthode que celle du projet.`);
    const def = this.s.projects.methodOf(project);
    const type = this.documentType(def, t.type_key);

    const src = this.reuseSource(p.fromDocumentId, project);
    let mode: ReusePlan['mode'];
    if (p.documentId) {
      if (p.documentId !== p.fromDocumentId) throw new PosError('VALIDATION', 'Pour régénérer un document, la version à reprendre est celle de ce même document.');
      if (src.item.projectId !== project.id) throw new PosError('VALIDATION', 'Ce document appartient à un autre projet.');
      if (src.item.typeKey !== t.type_key) throw new PosError('VALIDATION', 'Ce modèle ne correspond pas au type de ce document.');
      this.assertDocWritable(src);
      mode = 'previous';
    } else if (src.item.projectId === project.id) {
      mode = 'project';
    } else {
      mode = 'other_project';
    }
    const bindings = keptBindings(parseJson<Binding[]>(tv.bindings, []), parseJson<TemplateSlot[]>(tv.slots, []));
    // Mêmes droits que la génération : celui qui ne lit pas tout ce que lit le modèle cible n'a pas de plan.
    this.assertReadsEveryUsedItem(bindings, this.dataContext(project, def, type, mode === 'previous' ? src.item : null, null));

    const rows = this.versionRows(src.item.id);
    const row = p.fromVersionId ? rows.find((r) => r.id === p.fromVersionId) : rows[rows.length - 1];
    if (p.fromVersionId && !row) throw new PosError('NOT_FOUND', 'Version introuvable.');
    if (mode === 'other_project') {
      // Champs seulement : on retourne avant toute lecture du fichier de l'autre document (copie de travail, version, emplacements).
      return {
        mode,
        fromDocumentId: src.item.id,
        fromRef: src.item.ref,
        fromVersionId: row?.id ?? null,
        fromVersion: row ? Number(row.version) : null,
        fields: planFields({ target: type.fields, source: src.type.fields, sourceValues: src.item.fields, current: generationStartValues(type.fields) }),
        slots: [],
        notes: [OTHER_PROJECT_NOTE],
      };
    }
    const notes: string[] = [];
    const out: ReusePlan = { mode, fromDocumentId: src.item.id, fromRef: src.item.ref, fromVersionId: row?.id ?? null, fromVersion: row ? Number(row.version) : null, fields: [], slots: [], notes };
    if (mode === 'project') {
      out.fields = planFields({ target: type.fields, source: src.type.fields, sourceValues: src.item.fields, current: generationStartValues(type.fields) });
    }
    if (!row) {
      if (mode === 'previous') throw new PosError('VALIDATION', 'Ce document n’a encore aucune version.');
      notes.push('Ce document n’a encore aucune version : seuls ses champs sont repris.');
      return out;
    }
    // La copie de travail modifiée hors application n'est pas une version : `generate` l'enregistrerait d'abord.
    const latest = rows[rows.length - 1]!;
    if (this.workingStatus(src.details, latest, false) === 'modified') {
      if (mode === 'previous') throw new PosError('VALIDATION', unsavedCopySentence(Number(latest.version) + 1));
      notes.push(UNSAVED_SOURCE_NOTE);
    }
    let readsBack = false;
    try {
      readsBack = adapterFor(row.relative_path).readsBack;
    } catch {
      // Format inconnu de ce poste : valeurs du fichier non relues.
    }
    let availability = slotsAvailability(rows.map((r) => ({ version: Number(r.version), source: r.source })), Number(row.version), readsBack);
    let divergences: Divergence[] = [];
    let sourceBindings: Binding[] = [];
    if (availability.available) {
      const report = this.divergenceReport(src.item.id, row.id).report;
      if (report.unavailable !== null) availability = { available: false, reason: report.unavailable };
      else {
        divergences = report.divergences;
        const base = rows.filter((r) => r.source === 'generated' && Number(r.version) <= Number(row.version)).pop();
        // D-345 : un emplacement rempli par une ligne de liste ne porte pas la donnée du projet : jamais « déjà identique ».
        const merged = storedMerge(parseJson<Record<string, unknown> | null>(base?.report ?? null, null));
        sourceBindings = parseJson<Binding[]>(base?.bindings ?? null, []).filter((b) => !(merged && b.slot in merged.values));
      }
    }
    const slots = planSlots({ targetBindings: bindings, sourceBindings, divergences, availability });
    out.slots = slots.lines;
    notes.push(...slots.notes);
    return out;
  }

  /**
   * Écarts entre une version et les données de référence. Les valeurs sont relues dans le fichier de la version après
   * contrôle de ses octets (jamais une empreinte mémorisée) : une version altérée ou illisible ne fournit aucune valeur à
   * comparer ni à reporter dans les données (`fileRefusal`, levé par `applyDivergence`). Le contrôle précède la lecture
   * par l'adaptateur, qui relit le chemin : même intervalle résiduel que l'aperçu d'une version (`previewFile`).
   */
  private divergenceReport(documentId: string, versionId?: string): { report: DivergenceReport; fileRefusal: PosError | null } {
    const DERIVED_UNAVAILABLE = 'Valeur actuelle indisponible : ce compte ne lit pas cette donnée du projet.';
    const c = this.docContext(documentId);
    const rows = this.versionRows(documentId);
    const target = versionId ? rows.find((r) => r.id === versionId) : rows[rows.length - 1];
    if (!target) {
      if (versionId) throw new PosError('NOT_FOUND', 'Version introuvable.', { versionId });
      return { report: { documentId, versionId: '', version: 0, baseVersion: null, divergences: [], unavailable: 'Ce document n’a encore aucune version.' }, fileRefusal: null };
    }
    const head = { documentId, versionId: target.id, version: Number(target.version) };
    const base = rows.filter((r) => r.source === 'generated' && Number(r.version) <= Number(target.version)).pop();
    if (!base || !base.bindings || !base.reference_values) {
      return { report: { ...head, baseVersion: null, divergences: [], unavailable: 'Cette version n’est pas issue d’un modèle : aucune donnée de référence à comparer.' }, fileRefusal: null };
    }
    const unavailable = (message: string, fileRefusal: PosError | null = null) => ({ report: { ...head, baseVersion: Number(base.version), divergences: [], unavailable: message }, fileRefusal });
    let controls: ReadControl[];
    try {
      const adapter = adapterFor(target.relative_path);
      // Format sans relecture des valeurs générées (mission 2 de L) : dit, jamais des divergences inventées.
      if (!adapter.readsBack) {
        return unavailable(`La relecture des valeurs d’un document ${adapter.outputExtension} n’est pas prise en charge : une présentation ne reçoit aucun repère fiable pour retrouver les valeurs après une modification dans son éditeur, et deviner les valeurs inventerait des écarts. Comparez le document avec les données dans son éditeur, ou régénérez-le depuis le modèle pour reprendre les données actuelles.`);
      }
      const path = this.abs(target.relative_path);
      const check = this.checkFile(path, target, false);
      if (check === 'different') {
        const message = `Le fichier de la version ${target.version} a été altéré sur le disque : il ne correspond plus à son empreinte ; aucune de ses valeurs n’est comparée ni reportée.`;
        return unavailable(message, new PosError('WORKSPACE_INVALID', message, { path }));
      }
      if (check !== 'same') {
        const message = `Le fichier de la version ${target.version} est ${check === 'missing' ? 'introuvable' : 'illisible'} ${whereMissing(this.s.db)} : aucune de ses valeurs n’est comparée ni reportée.`;
        return unavailable(message, new PosError('NOT_FOUND', message, { path }));
      }
      controls = adapter.read(path).controls;
    } catch (e) {
      return unavailable(`Le fichier de la version ${target.version} n’a pas pu être relu : ${e instanceof Error ? e.message : String(e)}`);
    }
    const baseSlots = base.template_version_id ? this.s.db.get<{ slots: string }>('SELECT slots FROM document_template_versions WHERE id = ?', base.template_version_id) : undefined;
    const bindings = baseSlots ? keptBindings(parseJson<Binding[]>(base.bindings, []), parseJson<TemplateSlot[]>(baseSlots.slots, [])) : parseJson<Binding[]>(base.bindings, []);
    const generated = parseJson<ReferenceValues>(base.reference_values, {});
    // Même restriction que la génération de la version de base (BAO-14) : aucun élément hors restriction n'est une ligne « ajoutée ».
    const ctx = this.dataContext(c.project, c.def, c.type, c.item, Number(target.version), restrictionMap(storedRestriction(base.report)));
    const current = buildRenderModel(bindings, ctx);
    // BAO-13 étape 2 (règle des fuites D-267) : étapes, nombres ou totaux du budget que le compte de l'appel ne lit pas
    // (`dataContext` les rend `null`) — aucune valeur actuelle n'est rendue : la valeur de la génération (contenu du
    // document, déjà lu) tient lieu de valeur actuelle pour la comparaison, qui ne garde donc que les changements faits
    // dans le document ; la valeur de référence rendue est vide et dite « indisponible ». Aucune ligne ajoutée ni retirée.
    const withheld = new Set<string>();
    for (const b of bindings) {
      const scope = b.kind === 'list' ? (b.typeKey === PHASES_LIST ? 'phases' : null) : (parseDerivedSource(b.source)?.scope ?? null);
      if (!scope) continue;
      const unread = scope === 'phases' ? ctx.phases?.() === null : scope === 'stats' ? ctx.counts?.() === null : ctx.budget?.() === null;
      if (!unread) continue;
      withheld.add(b.slot);
      const keys = Object.keys(generated).filter((k) => k === b.slot || k.startsWith(`${b.slot}[`));
      for (const k of Object.keys(current.values)) if (k === b.slot || k.startsWith(`${b.slot}[`)) delete current.values[k];
      for (const k of keys) current.values[k] = { ...generated[k]!, provenance: DERIVED_UNAVAILABLE };
      if (b.kind === 'list') current.rows[b.slot] = [...new Set(keys.filter((k) => k !== b.slot).map((k) => k.slice(b.slot.length + 1, k.indexOf(']'))))];
    }
    const divergences = this.compare(c, bindings, generated, current, controls).map((d) => (withheld.has(d.slot) ? { ...d, referenceValue: null, provenance: DERIVED_UNAVAILABLE } : d));
    return { report: { ...head, baseVersion: Number(base.version), divergences, unavailable: null }, fileRefusal: null };
  }

  private compare(
    c: { item: Item; project: Project; def: MethodDefinition; type: ObjectTypeDef },
    bindings: Binding[],
    generated: ReferenceValues,
    current: BuiltModel,
    controls: ReadControl[],
  ): Divergence[] {
    const docValues = new Map<string, (string | null)[]>();
    const docRows = new Map<string, Set<string>>();
    for (const ctl of controls) {
      const p = ctl.parsed;
      const key = p.kind === 'scalar' ? p.slot : p.kind === 'cell' ? valueKey(p.slot, p.rowKey, p.column) : null;
      if (p.kind === 'cell') {
        if (!docRows.has(p.slot)) docRows.set(p.slot, new Set());
        docRows.get(p.slot)!.add(p.rowKey);
      }
      if (key === null) continue;
      if (!docValues.has(key)) docValues.set(key, []);
      docValues.get(key)!.push(ctl.text);
    }
    const out: Divergence[] = [];
    const push = (d: Omit<Divergence, 'applicable' | 'notApplicableReason'>) => {
      const a = this.applicability(c, bindings, d);
      out.push({ ...d, ...a });
    };
    for (const b of bindings) {
      if (b.kind === 'scalar') {
        const gen = generated[b.slot];
        if (!gen) continue;
        const cur = current.values[b.slot];
        const docs = docValues.get(b.slot);
        const base = { key: b.slot, slot: b.slot, rowKey: null, column: null, label: b.label || b.slot, source: b.source };
        if (!docs) {
          push({ ...base, kind: 'removed_from_document', provenance: cur?.provenance ?? gen.provenance, itemId: cur?.itemId ?? null, documentValue: null, referenceValue: cur?.text ?? null, generatedValue: gen.text });
          continue;
        }
        const doc = docs.find((d) => !sameText(d, gen.text)) ?? docs[0]!;
        const kind = this.kindOf(doc, gen.text, cur?.text ?? null);
        if (kind) push({ ...base, kind, provenance: cur?.provenance ?? gen.provenance, itemId: cur?.itemId ?? null, documentValue: doc, referenceValue: cur?.text ?? null, generatedValue: gen.text });
        continue;
      }
      // Listes : lignes générées, lignes actuelles, lignes présentes dans le document.
      const genRows = [...new Set(Object.keys(generated).filter((k) => k.startsWith(`${b.slot}[`)).map((k) => k.slice(b.slot.length + 1, k.indexOf(']'))))];
      const curRows = current.rows[b.slot] ?? [];
      const inDoc = docRows.get(b.slot) ?? new Set<string>();
      const itemOf = (ref: string) => this.s.items.list({ projectId: c.project.id }).find((i) => i.ref === ref && i.typeKey === b.typeKey) ?? null;
      for (const ref of curRows) {
        if (!genRows.includes(ref)) {
          const it = itemOf(ref);
          push({
            key: `${b.slot}[${ref}]`, kind: 'row_added', slot: b.slot, rowKey: ref, column: null, label: `${b.label} — ${ref}${it ? ` « ${it.title} »` : ''}`,
            provenance: `${ref} fait désormais partie de la liste « ${b.label} » du projet`, source: null, itemId: it?.id ?? null, documentValue: null, referenceValue: it?.title ?? ref, generatedValue: null,
          });
        }
      }
      for (const ref of genRows) {
        if (!curRows.includes(ref)) {
          const it = itemOf(ref);
          push({
            key: `${b.slot}[${ref}]`, kind: 'row_removed', slot: b.slot, rowKey: ref, column: null, label: `${b.label} — ${ref}`,
            provenance: it ? `${ref} ne fait plus partie de la liste « ${b.label} » (état ou filtre)` : `${ref} n’existe plus dans le projet`,
            source: null, itemId: it?.id ?? null, documentValue: inDoc.has(ref) ? ref : null, referenceValue: null, generatedValue: ref,
          });
          continue;
        }
        for (const col of b.columns) {
          const key = valueKey(b.slot, ref, col.column);
          const gen = generated[key];
          if (!gen) continue;
          const cur = current.values[key];
          const docs = docValues.get(key);
          const base = { key, slot: b.slot, rowKey: ref, column: col.column, label: cur?.label ?? gen.label, source: col.source };
          if (!docs) {
            push({ ...base, kind: 'removed_from_document', provenance: cur?.provenance ?? gen.provenance, itemId: cur?.itemId ?? gen.itemId, documentValue: null, referenceValue: cur?.text ?? null, generatedValue: gen.text });
            continue;
          }
          const doc = docs.find((d) => !sameText(d, gen.text)) ?? docs[0]!;
          const kind = this.kindOf(doc, gen.text, cur?.text ?? null);
          if (kind) push({ ...base, kind, provenance: cur?.provenance ?? gen.provenance, itemId: cur?.itemId ?? gen.itemId, documentValue: doc, referenceValue: cur?.text ?? null, generatedValue: gen.text });
        }
      }
    }
    return out;
  }

  private kindOf(doc: string | null, gen: string | null, cur: string | null): Divergence['kind'] | null {
    const docChanged = !sameText(doc, gen);
    const dataChanged = !sameText(cur, gen);
    if (!docChanged && !dataChanged) return null;
    if (docChanged && !dataChanged) return 'document_changed';
    if (!docChanged && dataChanged) return 'data_changed';
    return sameText(doc, cur) ? null : 'both_changed';
  }

  /** Cible d'écriture d'une divergence (donnée de référence modifiable), ou raison du refus. */
  private writeTarget(
    c: { item: Item; project: Project; def: MethodDefinition; type: ObjectTypeDef },
    bindings: Binding[],
    d: Pick<Divergence, 'slot' | 'rowKey' | 'column' | 'kind' | 'itemId'>,
  ): { kind: 'project'; attr?: 'name' | 'description'; field?: FieldDef } | { kind: 'item'; itemId: string; title?: true; field?: FieldDef } | { reason: string } {
    if (d.kind !== 'document_changed' && d.kind !== 'both_changed') {
      return { reason: d.kind === 'data_changed' ? 'La donnée de référence a évolué : régénérez le document pour la reprendre.' : 'Écart structurel : régénérez le document ou modifiez la donnée depuis sa fiche.' };
    }
    const b = bindings.find((x) => x.slot === d.slot);
    if (!b) return { reason: 'Correspondance introuvable.' };
    if (b.kind === 'scalar') {
      const p = parseSource(b.source);
      if (!p || p.scope === 'generation') return { reason: 'Donnée de génération : elle ne se modifie pas.' };
      if (p.scope === 'project') {
        if ('field' in p) {
          const f = c.def.projectFields.find((x) => x.key === p.field);
          return f ? { kind: 'project', field: f } : { reason: 'Ce champ n’existe plus dans la méthode du projet.' };
        }
        if (p.attr === 'name' || p.attr === 'description') return { kind: 'project', attr: p.attr };
        return { reason: p.attr === 'method' ? 'La méthode du projet se change par une migration.' : 'Le code du projet se modifie depuis la fiche du projet.' };
      }
      if ('field' in p) {
        const f = c.type.fields.find((x) => x.key === p.field);
        return f ? { kind: 'item', itemId: c.item.id, field: f } : { reason: 'Ce champ n’existe plus dans le type de document.' };
      }
      if (p.attr === 'title') return { kind: 'item', itemId: c.item.id, title: true };
      return { reason: p.attr === 'state' ? 'Le statut se change depuis la fiche.' : 'La référence d’un élément est stable et ne se modifie pas.' };
    }
    const col = b.columns.find((x) => x.column === d.column);
    const type = findType(c.def, b.typeKey);
    if (!col || !type || !d.itemId) return { reason: 'Élément ou colonne introuvable.' };
    const p = parseColumn(col.source);
    if (!p) return { reason: 'Colonne inconnue.' };
    if ('field' in p) {
      const f = type.fields.find((x) => x.key === p.field);
      return f ? { kind: 'item', itemId: d.itemId, field: f } : { reason: 'Ce champ n’existe plus dans la méthode du projet.' };
    }
    if (p.attr === 'title') return { kind: 'item', itemId: d.itemId, title: true };
    return { reason: p.attr === 'state' ? 'Le statut se change depuis la fiche de l’élément.' : 'La référence d’un élément est stable et ne se modifie pas.' };
  }

  private applicability(
    c: { item: Item; project: Project; def: MethodDefinition; type: ObjectTypeDef },
    bindings: Binding[],
    d: Omit<Divergence, 'applicable' | 'notApplicableReason'>,
  ): { applicable: boolean; notApplicableReason: string | null } {
    if (c.project.status !== 'active') return { applicable: false, notApplicableReason: 'Le projet est clôturé ou archivé : ses données ne se modifient plus.' };
    if (this.s.handedBack(c.project.id)) return { applicable: false, notApplicableReason: 'Le projet a été rendu depuis ce poste : ses données ne s’y modifient plus.' };
    const t = this.writeTarget(c, bindings, d);
    if ('reason' in t) return { applicable: false, notApplicableReason: t.reason };
    if (t.field) {
      const parsed = parseDocumentValue(t.field, d.documentValue);
      if ('issue' in parsed) return { applicable: false, notApplicableReason: parsed.issue };
    } else if (d.documentValue === null || d.documentValue.trim() === '') {
      return { applicable: false, notApplicableReason: 'La valeur du document est vide : ce champ est obligatoire.' };
    }
    return { applicable: true, notApplicableReason: null };
  }

  applyDivergence(documentId: string, versionId: string, key: string): { divergences: DivergenceReport; issues: Issue[] } {
    this.s.tx(() => {
      const { report, fileRefusal } = this.divergenceReport(documentId, versionId);
      // Version altérée ou illisible : refus explicite, jamais « écart introuvable » (aucune valeur n'en est reportée).
      if (fileRefusal) throw fileRefusal;
      const c = this.docContext(documentId);
      const rows = this.versionRows(documentId);
      const base = rows.filter((r) => r.source === 'generated' && Number(r.version) <= report.version).pop();
      const bindings = parseJson<Binding[]>(base?.bindings, []);
      // Report hors du document lui-même — fiche du projet (champ, nom, description) ou autre objet listé (chantier
      // `fuites-preparation-divergences`) : l'appel n'est contrôlé que sur le document, et la permission de l'écrire ne
      // vaut pas celle d'écrire le projet ou cet objet. L'écriture du noyau passe donc par la décision d'accès des
      // écritures (`runServiceOperation`, la décision du module `access` : `projects.update` ou `items.update` sur la
      // cible réelle, pour le compte de l'appel, ou son auteur au rejeu) — en mode individuel, toujours accordée. Refus :
      // `FORBIDDEN` lisible, sans nom de projet ni valeurs de la fiche (les détails du noyau portent la fiche entière) ;
      // la transaction est annulée, rien n'est écrit. Le report dans un champ du document lui-même reste couvert par
      // l'écriture du document (comportement inchangé).
      // Nature « document » : absente de `ServiceOperationKind` (contrat de la coordination, point ouvert) ; la décision
      // ne s'en sert que pour le libellé de son message, remplacé ici par celui du module.
      const actor = this.s.actor;
      const operation = {
        kind: 'document' as string as Parameters<WorkspaceSession['runServiceOperation']>[0]['kind'],
        operationId: this.s.callInfo().operationId ?? c.item.id,
        accountId: actor.id,
        accountName: actor.name,
        label: `Report d’un écart du document ${c.item.ref}`,
      };
      // Troisième tour : un élément listé doit être lisible **et** modifiable — même message pour l'une ou l'autre
      // permission manquante, et pour un élément introuvable (aucune existence n'est dite). Quatrième tour : la fiche du
      // projet aussi (« Lire un projet » et « Modifier un projet »), même message.
      const refusal = (where: string, capability: string) =>
        new PosError(
          'FORBIDDEN',
          `Report refusé : cette valeur irait dans ${where}, que le compte « ${actor.name} » ne peut pas à la fois lire et modifier — la permission d’écrire le document ne suffit pas. Demandez cette permission à une personne qui gère les droits de l’espace, ou modifiez la donnée depuis sa fiche.`,
          { capability, reason: 'divergence_target', key },
        );
      // Second tour : ce contrôle passe **avant** l'existence et l'applicabilité de l'écart. Sinon, la réponse (« écart
      // introuvable », « écart structurel », « la donnée a évolué ») dirait à un compte qui ne peut pas modifier un élément
      // listé — et souvent ne le lit pas : `filterResult` en retire les lignes — si cet élément existe et si sa valeur a
      // changé depuis la génération, en essayant des clés. La destination est déduite des correspondances de la
      // génération et de la clé seules (`destination`), décidée « à blanc » (`checkServiceWrite`, aucune écriture)
      // comme un appel direct de `projects.update` ou `items.update` sur elle ; refus : même message pour toute ligne de
      // cet élément, qu'elle existe ou non. L'écriture reste décidée ensuite sur ses valeurs finales (`onBehalf`).
      type WriteCheck = Parameters<WorkspaceSession['checkServiceWrite']>[0];
      // Liaison de la clé, déduite des correspondances de la génération et de la clé seules : correspondance scalaire
      // (`slot`), ou liste et élément listé, désigné par sa référence dans la clé (`liste[REF]` : ligne ;
      // `liste[REF].colonne` : cellule), cherché comme le fait la comparaison (`null` : introuvable).
      const scalar = bindings.find((b): b is Extract<Binding, { kind: 'scalar' }> => b.kind === 'scalar' && b.slot === key) ?? null;
      const listed = ((): { binding: Extract<Binding, { kind: 'list' }>; ref: string; item: Item | null; column: string | null } | null => {
        if (scalar) return null;
        for (const b of bindings) {
          if (b.kind !== 'list' || !key.startsWith(`${b.slot}[`)) continue;
          const end = key.indexOf(']', b.slot.length + 1);
          if (end < 0) continue;
          const ref = key.slice(b.slot.length + 1, end);
          const item = this.s.items.list({ projectId: c.project.id }).find((i) => i.ref === ref && i.typeKey === b.typeKey) ?? null;
          return { binding: b, ref, item, column: key[end + 1] === '.' ? key.slice(end + 2) : null };
        }
        return null;
      })();
      // Destination du report d'une clé : fiche du projet (liaison de portée projet : champ, nom, description, et aussi
      // code et méthode, non reportables) ou élément listé ; élément introuvable : décidé sur le type listé dans le projet
      // (aucune existence n'est dite). `null` : le document lui-même, une donnée de génération, une clé sans
      // correspondance.
      // Troisième tour : un élément listé est aussi décidé en lecture (`items.get`) — sans elle, la réponse (« écart
      // introuvable » contre « écart structurel ») dirait à un compte qui modifie tout le type listé sans le lire qu'un
      // élément illisible existe. Introuvable : lecture décidée sur le type listé dans le projet, sans objet ni valeurs —
      // seule une lecture sans condition de tous les éléments de ce type dans ce projet (type, projet ou espace) la
      // couvre ; ce compte connaît alors l'existence de chacun, et reçoit « écart introuvable » comme avant.
      // Quatrième tour : la fiche du projet est de même décidée en lecture (`projects.get`). Sans elle, un compte qui
      // modifie le projet sans le lire apprenait par la réponse (« écart introuvable », « la donnée a évolué ») ce que
      // vaut la fiche, et pouvait l'essayer en écrivant une valeur devinée dans le document (option prudente : un report
      // dans la fiche exige les deux permissions, comme pour un élément listé ; le compte garde « Modifier un projet »
      // depuis la fiche — point ouvert « écriture sans lecture »).
      const destination: { capability: string; read: string; target: WriteCheck['target']; where: string } | null = scalar
        ? parseSource(scalar.source)?.scope === 'project'
          ? { capability: 'projects.update', read: 'projects.get', target: { projectId: c.project.id }, where: 'la fiche du projet' }
          : null
        : listed && listed.item?.id !== c.item.id
          ? {
              capability: 'items.update',
              read: 'items.get',
              target: listed.item
                ? { projectId: listed.item.projectId, typeKey: listed.item.typeKey, objectId: listed.item.id, subject: { title: listed.item.title, state: listed.item.state, fields: listed.item.fields } }
                : { projectId: c.project.id, typeKey: listed.binding.typeKey },
              where: `l’élément « ${listed.ref} » de la liste « ${listed.binding.label || listed.binding.slot} »`,
            }
          : null;
      if (
        destination &&
        (!this.s.checkServiceWrite({ operation, action: 'update', method: destination.capability, target: destination.target }).allowed ||
          !this.s.checkServiceWrite({ operation, action: 'update', method: destination.read, target: destination.target }).allowed)
      ) {
        throw refusal(destination.where, destination.capability);
      }
      // Quatrième tour : champ « référence » dont la valeur actuelle désigne un élément que le compte ne lit pas. Le texte
      // comparé est « réf. — titre » de cet élément : la réponse (« écart introuvable » si la valeur du document l'égale,
      // « la donnée a évolué », « référence un objet » sinon) dirait son titre à un rédacteur du document, qui pourrait
      // l'essayer en écrivant une valeur devinée dans le document. Même refus, avant l'existence et l'applicabilité de
      // l'écart, quelle que soit la valeur du document. La décision ne dépend que de la valeur brute — l'identifiant
      // désigné par le champ de la fiche (lue : contrôle ci-dessus), du document ou de l'élément listé (lu et modifiable :
      // contrôle ci-dessus) — et des permissions du compte : celle d'un appel direct de `items.get` sur cet élément
      // (décision du module `access`, permissions dérivées comprises ; toujours accordée en mode individuel), jamais du
      // texte rendu (même règle que le filtrage des écarts, `filterResult`). Désigné lisible, ou champ vide : réponses du
      // module, inchangées — dont l'effacement d'une référence vidée dans le document.
      // Élément désigné supprimé : décidé sur sa ligne, comme `items.get`. Identifiant inconnu : cible non résolue, comme
      // `items.get` (seule une lecture de tout l'espace la couvre) — même refus que pour un élément illisible : la réponse
      // ne dit pas lequel existe.
      const designated = ((): { field: FieldDef; id: string } | null => {
        let field: FieldDef | undefined;
        let raw: FieldValue | undefined;
        if (scalar) {
          const p = parseSource(scalar.source);
          if (!p || !('field' in p)) return null;
          if (p.scope === 'project') {
            field = c.def.projectFields.find((f) => f.key === p.field);
            raw = c.project.fields[p.field];
          } else {
            field = c.type.fields.find((f) => f.key === p.field);
            raw = c.item.fields[p.field];
          }
        } else if (listed?.item && listed.column !== null) {
          const col = listed.binding.columns.find((x) => x.column === listed.column);
          const p = col ? parseColumn(col.source) : null;
          if (!p || !('field' in p)) return null;
          field = findType(c.def, listed.binding.typeKey)?.fields.find((f) => f.key === p.field);
          raw = listed.item.fields[p.field];
        }
        return field?.type === 'reference' && typeof raw === 'string' && raw !== '' ? { field, id: raw } : null;
      })();
      if (designated) {
        let found: Item | null = null;
        try {
          found = this.s.items.get(designated.id);
        } catch (e) {
          if (!PosError.is(e) || e.code !== 'NOT_FOUND') throw e;
        }
        const target: WriteCheck['target'] = found
          ? { projectId: found.projectId, typeKey: found.typeKey, objectId: found.id, subject: { title: found.title, state: found.state, fields: found.fields } }
          : { projectId: null, objectId: designated.id };
        if (!this.s.checkServiceWrite({ operation, action: 'update', method: 'items.get', target }).allowed) {
          throw new PosError(
            'FORBIDDEN',
            `Report refusé : « ${designated.field.label} » désigne un élément que le compte « ${actor.name} » ne peut pas lire — sa valeur actuelle n’est ni comparée ni reportée. Modifiez ce champ depuis sa fiche, ou demandez la permission de lire cet élément à une personne qui gère les droits de l’espace.`,
            { capability: 'items.get', reason: 'divergence_reference', key },
          );
        }
      }
      const d = report.divergences.find((x) => x.key === key);
      if (!d) throw new PosError('NOT_FOUND', 'Cet écart n’existe plus (données ou document déjà alignés).', { key });
      if (!d.applicable) throw new PosError('VALIDATION', d.notApplicableReason ?? 'Cette valeur ne peut pas être reportée.');
      const t = this.writeTarget(c, bindings, d);
      if ('reason' in t) throw new PosError('VALIDATION', t.reason);
      let value: FieldValue = d.documentValue;
      if (t.field) {
        const parsed = parseDocumentValue(t.field, d.documentValue);
        if ('issue' in parsed) throw new PosError('VALIDATION', parsed.issue);
        value = parsed.value;
      }
      const onBehalf = (where: string, capability: string, write: () => void) => {
        try {
          this.s.runServiceOperation(operation, write);
        } catch (e) {
          if (!PosError.is(e) || e.code !== 'FORBIDDEN' || (e.details as { operation?: unknown } | null)?.operation !== operation) throw e;
          throw refusal(where, capability);
        }
      };
      if (t.kind === 'project') {
        const project = this.s.projects.get(c.project.id);
        onBehalf('la fiche du projet', 'projects.update', () => {
          if (t.field) this.s.projects.update({ id: project.id, rev: project.rev, fields: { [t.field.key]: value } });
          else if (t.attr === 'name') this.s.projects.update({ id: project.id, rev: project.rev, name: String(value ?? '').trim() });
          else this.s.projects.update({ id: project.id, rev: project.rev, description: String(value ?? '') });
        });
      } else {
        const item = this.s.items.get(t.itemId);
        const write = () => {
          if (t.field) this.s.items.update({ id: item.id, rev: item.rev, fields: { [t.field.key]: value } });
          else this.s.items.update({ id: item.id, rev: item.rev, title: String(value ?? '').trim() });
        };
        if (item.id === c.item.id) write();
        else onBehalf(`l’élément ${item.ref}`, 'items.update', write);
      }
      this.record(c.project.id, DOCUMENT_ENTITY, c.item.id, 'divergence_applied', `Valeur du document v${report.version} reportée dans la donnée de référence : ${d.label} (${d.provenance})`, {
        ref: c.item.ref,
        version: report.version,
        key,
        from: d.referenceValue,
        to: d.documentValue,
      });
    });
    return { divergences: this.divergences(documentId, versionId), issues: [] };
  }
}

/** Service des documents de la session (le même que celui du module : clé « documents »), pour `app/mount-permits.ts`. */
export const documentServiceOf = (session: WorkspaceSession): DocumentService => session.service('documents', (s) => new DocumentService(s));

// Preuve exigée au jalon (mandat D-288, L2.4) : le noyau lit les versions par ce port, sans importer ce module.
provideDocumentEvidence((session) => documentServiceOf(session));
