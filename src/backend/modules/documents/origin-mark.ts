/**
 * Documents reçus de l'extérieur (audit du 16/12/2026, SEC-N17, D-377) : marque « venu d'Internet » de Windows et avis de
 * contenu actif avant l'ouverture d'un document par le logiciel du poste.
 *
 * - À l'import d'un fichier sur ce poste (`importFile`, `importVersion`), la zone de Windows du fichier choisi est relevée
 *   (`readZoneId`) et gardée dans `document_origin_marks` (table propre au poste) ; la plus grande zone relevée est gardée.
 *   Un document produit ici par Project OS (`generate`) reçoit la zone 0 s'il n'a encore aucune ligne.
 * - Un document sans ligne est arrivé autrement (dossier de projet reçu, sauvegarde d'un autre poste, ou import antérieur à
 *   cette règle) : il est traité comme venu d'Internet dès qu'il a une version que Project OS n'a pas produite (importée
 *   ou modifiée hors de l'application), par prudence.
 * - À l'ouverture (`documents.pathToOpen`), le fichier confié au système reçoit la marque si la zone retenue la demande
 *   (Windows seulement ; ailleurs, rien) : Word, Excel et PowerPoint l'ouvrent alors en mode protégé, comme le fichier
 *   d'origine.
 */
import type { Db } from '../../db/sqlite';
import { INTERNET_ZONE, PROTECTED_ZONE_MIN, writeZoneMark, zoneMarkIo, type ZoneMarkIo } from '../../util/zone-mark';
import { adapterFor } from './adapters';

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

/** Version produite ici par Project OS : zone 0, seulement si le document n'a encore aucune origine relevée. */
export function noteGeneratedOrigin(db: Db, documentId: string, at: string): void {
  db.run('INSERT OR IGNORE INTO document_origin_marks (document_id, zone_id, recorded_at) VALUES (?, 0, ?)', documentId, at);
}

/** Zone retenue pour l'ouverture : celle relevée sur ce poste, sinon Internet si une version n'a pas été produite ici. */
export function openingZone(db: Db, documentId: string): number {
  const row = db.get<{ zone_id: number }>('SELECT zone_id FROM document_origin_marks WHERE document_id = ?', documentId);
  if (row) return Number(row.zone_id);
  const foreign = db.get<{ n: number }>("SELECT COUNT(*) AS n FROM document_versions WHERE document_id = ? AND source <> 'generated'", documentId);
  return Number(foreign?.n ?? 0) > 0 ? INTERNET_ZONE : 0;
}

/** Pose la marque sur le fichier à ouvrir quand la zone retenue la demande (Windows seulement). Rend vrai si posée. */
export function markForOpening(db: Db, documentId: string, path: string, io: ZoneMarkIo = zoneMarkIo): boolean {
  const zone = openingZone(db, documentId);
  return zone >= PROTECTED_ZONE_MIN ? writeZoneMark(path, zone, io) : false;
}

/** Messages de contenu actif qui disent un accès hors du poste (modèle ou image liés, liaisons, connexions…). */
const EXTERNAL_ACCESS = /^(Ressource externe|Liaison DDE|Liaison OLE|Connexion de données|Formule qui lit une source externe|Modèle de données|Instance XForms|Formulaire lié|Bibliothèque de macros liée)/;
/** Partie que l'inspection n'a pas pu lire : son contenu actif n'est pas vérifiable. */
const UNVERIFIABLE = /^(Partie illisible|Partie chiffrée)/;

/**
 * Contenu actif d'un fichier de document (macros, liaisons, ressources chargées à l'ouverture), tel que l'inspection des
 * modèles le décrit, sans le préfixe « Contenu actif : ». Format sans inspection (PDF, image, ancien format binaire…) : liste
 * vide. Fichier que l'inspection ne sait pas lire : une seule phrase qui le dit.
 */
export function activeContentOf(path: string): string[] {
  let adapter;
  try {
    adapter = adapterFor(path);
  } catch {
    return [];
  }
  try {
    return adapter.inspect(path).activeContent;
  } catch {
    return ['Fichier que Project OS n’a pas pu lire : son contenu actif (macros, liaisons) n’est pas vérifiable.'];
  }
}

/** Vrai si un de ces messages dit un accès hors du poste à l'ouverture, ou un contenu non vérifiable. */
export function reachesOutside(activeContent: readonly string[]): boolean {
  return activeContent.some((a) => EXTERNAL_ACCESS.test(a) || UNVERIFIABLE.test(a) || a.startsWith('Fichier que Project OS n’a pas pu lire'));
}
