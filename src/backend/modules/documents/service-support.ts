/**
 * Documents — constantes, lignes de la base, aides de fichiers et empreintes partagées par les couches du service (`service.ts`, US-053).
 */
import { createHash } from 'node:crypto';
import { closeSync, fstatSync, readSync, realpathSync, statSync, type BigIntStats } from 'node:fs';
import { extname } from 'node:path';
import type { Binding, GenerationReport, TemplateOrigin, TemplateScope, VersionSource } from '../../../core/contracts/api/documents';
import { PosError } from '../../../core/contracts/errors';
import { listItems, type BuiltModel, type DataContext } from '../../../core/documents/sources';
import { portableFileName } from '../../../core/domain/archive-paths';
import { findType } from '../../../core/domain/method-model';
import { openNoFollowSync, READ_NONBLOCK } from '../../util/bounded-file';
import { placeReads, type PlaceReads, type PlaceStat } from '../../util/place';
import type { MountPlace } from '../../workspace/mount-port';
import { parseJson } from '../../util/json';
import type { z } from 'zod';
import { documentsParams } from '../../../core/contracts/api/documents';
import type { ListRestriction } from '../../../core/contracts/api/documents';
import type { StagedFile } from './copy-io';
import { MERGE_REPORT_KEY } from '../../../core/documents/merge-list';

/** Type « document Word sans macros » (le seul que l'éditeur natif réécrit). */
export const NATIVE_DOCUMENT_MAIN = `application/vnd.openxmlformats-officedocument.wordprocessingml.${'document'}` + '.main+xml';
/** D-288 (Doc-G) : extensions modifiées dans Project OS par réécriture ciblée (le DOCX garde l'éditeur par blocs de Doc-A). */
export const NATIVE_OFFICE = new Set(['.pptx', '.xlsx']);
/** Variantes qui ne se modifient pas dans Project OS : macros jamais touchées, modèles et diaporamas gardés pour leur usage. */
export const NATIVE_KEPT: Record<string, string> = {
  '.pptm': 'Une présentation avec macros (.pptm)',
  '.xlsm': 'Un classeur avec macros (.xlsm)',
  '.docm': 'Un document avec macros (.docm)',
  '.potx': 'Un modèle de présentation (.potx)',
  '.xltx': 'Un modèle de classeur (.xltx)',
  '.dotx': 'Un modèle de document (.dotx)',
  '.ppsx': 'Un diaporama (.ppsx)',
};
/** Motif dit pour une version qui ne se modifie pas dans Project OS à cause de son format. */
export function nativeFormatRefusal(fileName: string): string {
  // Présentation ou classeur arrivés sur un chemin réservé au DOCX (impression PDF sans convertisseur, lecture en blocs) : motif juste.
  if (NATIVE_OFFICE.has(extname(fileName).toLowerCase())) return 'cette opération ne vaut que pour un document Word (.docx) ; pour une présentation ou un classeur, utilisez « Exporter en PDF… » (LibreOffice) ou « Exporter une copie… ».';
  const kept = NATIVE_KEPT[extname(fileName).toLowerCase()];
  if (kept) return `${kept} ne se modifie pas dans Project OS. Utilisez « Ouvrir pour modifier » pour ce fichier.`;
  return 'Seuls un document Word (.docx), une présentation PowerPoint (.pptx) et un classeur Excel (.xlsx) se modifient dans Project OS. Utilisez « Ouvrir pour modifier » pour ce fichier.';
}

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
export type SyncMode = 'automatic' | 'explicit' | 'refuse';

/** Le relevé automatique est le seul que la personne n'a pas demandé : `automatic: true`, à l'échelle d'un projet. */
export const syncModeOf = (p: ExternalSyncParams): SyncMode => ('projectId' in p && p.automatic === true ? 'automatic' : 'explicit');

/* ------------------------------------------------------------------ Lignes */

export interface TemplateRow {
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
export interface TemplateVersionRow {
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
export interface DetailsRow {
  document_id: string;
  project_id: string;
  template_id: string | null;
  working_path: string;
  archived_at: string | null;
  archived_by: string | null;
  created_at: string;
  created_by: string;
}
export interface VersionRow {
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
export type RecordCreationParams = z.infer<(typeof documentsParams)['documents.recordCreation']>;
export type RecordVersionParams = z.infer<(typeof documentsParams)['documents.recordVersion']>;
export type RecordedVersion = RecordVersionParams['versions'][number];
export type RecordTemplateParams = z.infer<(typeof documentsParams)['documents.recordTemplate']>;
export type RecordTemplateVersionParams = z.infer<(typeof documentsParams)['documents.recordTemplateVersion']>;
export type RecordedTemplateVersion = RecordTemplateParams['version'];
/**
 * Bornes de la liste des sources de reprise (B4) : 50 projets (un écran de choix reste lisible), 200 documents par projet,
 * 2 000 décisions de lecture par appel (chaque décision traverse le moteur d'accès). Modifiables par les essais seulement.
 */
export const REUSE_SOURCE_LIMITS = { projects: 50, documentsPerProject: 200, decisions: 2000 };

/** Date de suppression d'un projet, si le contrat des projets en porte une (A5) ; sinon `null`. */
export const projectDeletedAt = (project: object): string | null => {
  const v = (project as { deletedAt?: unknown }).deletedAt;
  return typeof v === 'string' && v ? v : null;
};

export type CarryOverParam = NonNullable<z.infer<(typeof documentsParams)['documents.generate']>['carryOver']>;

/**
 * Clé interne du compte rendu rangé avec une version générée sous restriction : identifiants des **lignes écrites** par type
 * (jamais la liste reçue). Relue par la régénération et les écarts ; retirée de toute réponse (`publicReport`), jamais rendue.
 */
export const RESTRICTION_REPORT_KEY = 'bao14RestrictedRows';

/** Restriction rangée dans un compte rendu (JSON de la colonne `report`), ou `null` (absente ou mal formée : aucune). */
export function storedRestriction(report: string | null): ListRestriction[] | null {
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

export const restrictionMap = (r: readonly ListRestriction[] | null | undefined): Map<string, Set<string>> | undefined => (r ? new Map(r.map((x) => [x.typeKey, new Set(x.itemIds)])) : undefined);

/** Identifiants des lignes écrites dans les listes d'un type (ordre des listes du modèle, puis des références ; sans doublon). */
export function writtenIds(bindings: readonly Binding[], ctx: DataContext, typeKey: string): string[] {
  const out = new Set<string>();
  for (const b of bindings) if (b.kind === 'list' && b.typeKey === typeKey && findType(ctx.def, typeKey)) for (const it of listItems(b, ctx)) out.add(it.id);
  return [...out];
}

/** Compte rendu tel que rendu par une réponse : sans la clé interne de la restriction. */
export function publicReport(report: GenerationReport | null): GenerationReport | null {
  if (!report || !(RESTRICTION_REPORT_KEY in report || MERGE_REPORT_KEY in report)) return report;
  // D-345 : les valeurs d'une ligne de liste (publipostage) restent rangées, jamais rendues.
  const { [RESTRICTION_REPORT_KEY]: _kept, [MERGE_REPORT_KEY]: _merged, ...rest } = report as GenerationReport & Record<string, unknown>;
  return rest as GenerationReport;
}

/** Version décidée par le geste local, avant toute écriture : de quoi publier son fichier, écrire sa ligne et la journaliser. */
export interface VersionPlan {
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
export interface ReleveStaging {
  documentId: string;
  staged: StagedFile;
  text: string;
  note: string | null;
}

export type ReferenceValues = BuiltModel['values'];

/* ------------------------------------------------------------------ Aides fichiers */

/** Nom de fichier sûr sur Windows comme sous Linux : règle unique `portableFileName` (noms réservés évités, NOUVEAU-C-1). */
export function safeFileName(name: string, fallback = 'document'): string {
  return portableFileName(name, fallback, 100);
}

/**
 * Longueur au plus du nom tiré de la référence et du titre d'un **nouveau** document (audit du 16/12/2026, DATA-N14, D-420) :
 * le chemin d'une version (`files/documents/<identifiant>/versions/v<N>-<nom>`) reste sous 150 signes dans l'espace, ce qui
 * laisse de la marge sous la limite de 260 signes de Windows pour un dossier d'espace d'environ 90 signes. Un document existant
 * garde son nom (jamais renommé).
 */
export const WORKING_NAME_MAX = 60;

/** Nom de la copie de travail d'un nouveau document (sans l'extension) : référence et titre, raccourcis à `WORKING_NAME_MAX`. */
export function workingFileName(ref: string, title: string): string {
  return portableFileName(`${ref} ${title}`, 'document', WORKING_NAME_MAX);
}

export function fileSize(path: string): number {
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
export const copyReads = (): PlaceReads => placeReads({ realpath: COPY_PLACE.realpath, stat: COPY_PLACE.stat, lstat: COPY_PLACE.lstat, platform: COPY_PLACE.platform });

/**
 * Dossier d'un document refusé parce que c'est un disque monté sans lettre de lecteur non autorisé sur ce poste (D233-DISQUE-SANS-LETTRE) :
 * `place` et `path` (dans l'espace, avec des « / ») sont rendus dans `details.mount` des refus ; `label` est écrit pour une personne.
 */
export interface MountRefusal {
  place: MountPlace;
  path: string;
  label: string;
}

/** Premier dossier du chemin qui n'est pas à sa place (`placeRefusalOf`) : lien, dossier qui mène ailleurs, ou disque monté sans lettre. */
export interface PlaceRefusal {
  /** Chemin absolu du dossier refusé. */
  path: string;
  cause: 'link' | 'elsewhere' | 'unletteredMount';
  /** Seulement pour `unletteredMount` : de quoi lever le refus et le dire. */
  mount: MountRefusal | null;
  dev: bigint;
  ino: bigint;
}

/** Morceau de lecture d'une empreinte : un seul tampon, réutilisé (le service est synchrone, aucune lecture imbriquée). */
export const DIGEST_CHUNK_BYTES = 256 * 1024;
let digestChunk: Buffer | undefined;

export type FileIdentity = Pick<BigIntStats, 'dev' | 'ino' | 'size' | 'mtimeNs' | 'ctimeNs'>;

/** Identité complète d'un fichier : appareil, nœud, taille, dates de modification et de changement en nanosecondes. */
export function identityOf(st: FileIdentity): string {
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
export function isAbsent(e: unknown): boolean {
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
export function readDigest(path: string, size: number): { sha: string | null; stamp: string | null } | 'absent' | 'unreadable' {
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

export const WRITE_FAILURE = 'L’écriture du fichier dans l’espace a échoué (fichier encore ouvert dans un éditeur ?) ; rien n’a été enregistré. Fermez le document puis réessayez.';
