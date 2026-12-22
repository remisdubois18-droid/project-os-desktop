/**
 * Documents reçus de l'extérieur (audit du 16/12/2026, SEC-N17, D-377) : marque « venu d'Internet » de Windows et avis de
 * contenu actif avant l'ouverture d'un document par le logiciel du poste.
 *
 * - À l'import d'un fichier sur ce poste (`importFile`, `importVersion`), la zone de Windows du fichier choisi est relevée
 *   (`readZoneId`) et gardée dans `document_origin_marks` (table propre au poste) ; la plus grande zone relevée est gardée.
 *   Un document produit ici par Project OS (`generate`) reçoit la zone 0 s'il n'a encore aucune ligne, sauf s'il est produit
 *   depuis une version de modèle venue d'Internet (ATQ-02, `template_origin_marks`) : il reçoit alors la zone du modèle.
 * - Un document sans ligne est arrivé autrement (dossier de projet reçu, sauvegarde d'un autre poste, ou import antérieur à
 *   cette règle) : il est traité comme venu d'Internet dès qu'il a une version que Project OS n'a pas produite (importée
 *   ou modifiée hors de l'application), par prudence.
 * - À l'ouverture (`documents.pathToOpen`), le fichier confié au système reçoit la marque si la zone retenue la demande
 *   (Windows seulement ; ailleurs, rien) : Word, Excel et PowerPoint l'ouvrent alors en mode protégé, comme le fichier
 *   d'origine.
 */
import type { Db } from '../../db/sqlite';
import { INTERNET_ZONE, PROTECTED_ZONE_MIN, writeZoneMark, zoneMarkIo, type ZoneMarkIo } from '../../util/zone-mark';
import { closeSync, openSync, readSync } from '../../util/fs';
import { isAbsolute } from 'node:path';
import { PosError } from '../../../core/contracts/errors';
import { isWithinDirectory } from '../../util/paths';
import { ADAPTERS, adapterFor, adapterOf, type DocumentFormatAdapter } from './adapters';
import { isToolCapacityError } from './package';

/** Import d'un fichier sur ce poste : zone relevée (`null` : aucune marque), la plus grande gardée. */
export function noteImportedOrigin(db: Db, documentId: string, zoneId: number | null, at: string): void {
  db.run(
    `INSERT INTO document_origin_marks (document_id, zone_id, recorded_at) VALUES (?, ?, ?)
     ON CONFLICT (document_id) DO UPDATE SET zone_id = MAX(zone_id, excluded.zone_id), recorded_at = excluded.recorded_at`,
    documentId,
    zoneId ?? 0,
    at,
  );
}

/**
 * ATQ-02 (audit du 21/12/2026) : zone relevée sur le fichier d'une version de modèle importée ici (`null` : aucune marque), la
 * plus grande gardée. Une copie d'un modèle de l'espace reprend la zone de la version copiée (`templateZone`).
 */
export function noteTemplateOrigin(db: Db, templateVersionId: string, zoneId: number | null, at: string): void {
  db.run(
    `INSERT INTO template_origin_marks (template_version_id, zone_id, recorded_at) VALUES (?, ?, ?)
     ON CONFLICT (template_version_id) DO UPDATE SET zone_id = MAX(zone_id, excluded.zone_id), recorded_at = excluded.recorded_at`,
    templateVersionId,
    zoneId ?? 0,
    at,
  );
}

/**
 * Zone d'une version de modèle (ATQ-02) : celle relevée sur ce poste ; sans ligne (version importée avant cette règle, ou reçue
 * d'un autre poste), Internet si elle porte du contenu actif (macros, liaisons : accepté à son import « en connaissant
 * l'origine », sans que l'origine soit gardée) et n'est pas un modèle fourni ; sinon 0.
 */
export function templateZone(db: Db, templateVersionId: string): number {
  const row = db.get<{ zone_id: number }>('SELECT zone_id FROM template_origin_marks WHERE template_version_id = ?', templateVersionId);
  if (row) return Number(row.zone_id);
  const v = db.get<{ notices: string | null; origin: string | null }>(
    'SELECT v.notices AS notices, t.origin AS origin FROM document_template_versions v JOIN document_templates t ON t.id = v.template_id WHERE v.id = ?',
    templateVersionId,
  );
  if (!v || v.origin === 'library') return 0;
  let notices: unknown;
  try {
    notices = JSON.parse(v.notices ?? '[]');
  } catch {
    notices = [];
  }
  return Array.isArray(notices) && notices.some((n) => typeof n === 'string' && n.startsWith('Contenu actif : ')) ? INTERNET_ZONE : 0;
}

/**
 * Version produite ici par Project OS : zone 0, seulement si le document n'a encore aucune origine relevée. ATQ-02 : produite
 * depuis une version de modèle venue d'Internet (`templateVersionId`), le document reçoit la zone du modèle — ses macros
 * éventuelles sont celles du modèle, gardées telles quelles : il n'est pas « créé ici ». La plus grande zone est gardée.
 */
export function noteGeneratedOrigin(db: Db, documentId: string, at: string, templateVersionId?: string | null): void {
  const fromTemplate = templateVersionId ? templateZone(db, templateVersionId) : 0;
  if (fromTemplate >= PROTECTED_ZONE_MIN) {
    noteImportedOrigin(db, documentId, fromTemplate, at);
    return;
  }
  // Un document déjà jugé venu d'Internet (reçu sans ligne) ne perd jamais sa marque par une génération locale.
  if (openingZone(db, documentId) >= PROTECTED_ZONE_MIN) return;
  db.run('INSERT OR IGNORE INTO document_origin_marks (document_id, zone_id, recorded_at) VALUES (?, 0, ?)', documentId, at);
}

/** Zone retenue pour l'ouverture : celle relevée sur ce poste, sinon Internet si une version n'a pas été produite ici. */
export function openingZone(db: Db, documentId: string): number {
  const row = db.get<{ zone_id: number }>('SELECT zone_id FROM document_origin_marks WHERE document_id = ?', documentId);
  // ATQ-02 : la zone des modèles qui ont produit ses versions compte aussi — un document généré avant cette règle depuis un
  // modèle reçu (ligne posée à 0, ou aucune ligne) n'est pas « créé ici ».
  const fromTemplates = generatedTemplatesZone(db, documentId);
  if (row) return Math.max(Number(row.zone_id), fromTemplates);
  const foreign = db.get<{ n: number }>("SELECT COUNT(*) AS n FROM document_versions WHERE document_id = ? AND source <> 'generated'", documentId);
  return Math.max(Number(foreign?.n ?? 0) > 0 ? INTERNET_ZONE : 0, fromTemplates);
}

/** Plus grande zone des versions de modèle qui ont produit des versions de ce document (0 si aucune). */
function generatedTemplatesZone(db: Db, documentId: string): number {
  const ids = db.all<{ id: string }>(
    "SELECT DISTINCT template_version_id AS id FROM document_versions WHERE document_id = ? AND source = 'generated' AND template_version_id IS NOT NULL",
    documentId,
  );
  let zone = 0;
  for (const { id } of ids) zone = Math.max(zone, templateZone(db, id));
  return zone;
}

/** Pose la marque sur le fichier à ouvrir quand la zone retenue la demande (Windows seulement). Rend vrai si posée. */
export function markForOpening(db: Db, documentId: string, path: string, io: ZoneMarkIo = zoneMarkIo): boolean {
  const zone = openingZone(db, documentId);
  return zone >= PROTECTED_ZONE_MIN ? writeZoneMark(path, zone, io) : false;
}

/** Messages de contenu actif qui disent un accès hors du poste (modèle ou image liés, liaisons, connexions…). */
const EXTERNAL_ACCESS = /^(Ressource externe|Objet lié|Liaison DDE|Liaison OLE|Connexion de données|Formule qui lit une source externe|Modèle de données|Instance XForms|Formulaire lié|Bibliothèque de macros liée)/;
/** Partie que l'inspection n'a pas pu lire : son contenu actif n'est pas vérifiable. */
const UNVERIFIABLE = /^(Partie illisible|Partie chiffrée)/;

/**
 * Contenu actif d'un fichier de document (macros, liaisons, ressources chargées à l'ouverture), tel que l'inspection des
 * modèles le décrit, sans le préfixe « Contenu actif : ». Format sans inspection (PDF, image, ancien format binaire…) : liste
 * vide. Fichier que l'inspection ne sait pas lire : une seule phrase qui le dit.
 */
export function activeContentOf(path: string): string[] {
  let adapter: DocumentFormatAdapter | null = null;
  try {
    adapter = adapterFor(path);
  } catch {
    adapter = null;
  }
  if (!adapter) {
    // Extension sans inspection (.doc, .xls, .ppt, .xlsb…) : le contenu décide, pas le nom. Word et Excel ouvrent un paquet
    // Office ou un RTF renommé ; seul un vrai conteneur binaire (ou un autre format) reste sans inspection.
    const kind = sniff(path);
    if (kind === 'rtf') adapter = adapterOf('rtf');
    else if (kind === 'zip') {
      for (const a of ADAPTERS) {
        try {
          return a.inspect(path).activeContent;
        } catch {
          /* pas ce format : le suivant */
        }
      }
      return [UNREADABLE];
    } else return [];
  }
  try {
    return adapter.inspect(path).activeContent;
  } catch (e) {
    return [isToolCapacityError(e) ? TOO_LARGE : UNREADABLE];
  }
}

const UNREADABLE = 'Fichier que Project OS n’a pas pu lire : son contenu actif (macros, liaisons) n’est pas vérifiable.';
const TOO_LARGE = 'Fichier trop gros pour l’inspection de Project OS : son contenu actif (macros, liaisons) n’est pas vérifiable.';

/** Nature réelle d'un fichier d'après ses premiers octets. */
function sniff(path: string): 'zip' | 'rtf' | 'other' {
  let fd: number | null = null;
  try {
    fd = openSync(path, 'r');
    const head = Buffer.alloc(5);
    const n = readSync(fd, head, 0, 5, 0);
    if (n >= 4 && head[0] === 0x50 && head[1] === 0x4b) return 'zip';
    if (n >= 5 && head.toString('latin1') === '{\\rtf') return 'rtf';
    return 'other';
  } catch {
    return 'other';
  } finally {
    if (fd !== null) closeSync(fd);
  }
}

/** Vrai si ce message dit un contenu que Project OS n'a pas pu vérifier (et non un accès repéré). */
export const unverifiable = (a: string): boolean => UNVERIFIABLE.test(a) || a === UNREADABLE || a === TOO_LARGE;

/** Vrai si un de ces messages dit un accès hors du poste à l'ouverture, ou un contenu non vérifiable. */
export function reachesOutside(activeContent: readonly string[]): boolean {
  return activeContent.some((a) => EXTERNAL_ACCESS.test(a) || unverifiable(a));
}

/**
 * Pièce reçue (pièce d'une carte, pièce jointe d'une réunion ou de sa copie invitée ; lot G3 de l'audit du 17/12, SEC-N17) :
 * fichier de l'espace ouvert ou du dossier d'un de ses projets seulement (refus sinon). Une pièce n'est jamais produite par Project OS : elle est traitée comme
 * venue d'Internet (zone 3, même prudence qu'un document reçu sans origine relevée) ; la marque est posée sur Windows, et le
 * contenu actif est rendu pour l'avis avant l'ouverture.
 */
export function prepareReceivedFileOpen(roots: string | readonly string[], path: string, io: ZoneMarkIo = zoneMarkIo): { protectedView: boolean; activeContent: string[] } {
  if (!isAbsolute(path) || ![roots].flat().some((root) => isWithinDirectory(root, path, { strict: true }))) {
    throw new PosError('FORBIDDEN', 'Seuls les fichiers de l’espace de travail ouvert peuvent être préparés pour l’ouverture.');
  }
  return { protectedView: writeZoneMark(path, INTERNET_ZONE, io), activeContent: activeContentOf(path) };
}
