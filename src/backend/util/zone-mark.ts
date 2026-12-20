/**
 * Marque « venu d'Internet » de Windows (audit du 16/12/2026, SEC-N17, D-377). Windows écrit, sur un fichier téléchargé
 * ou enregistré depuis un courriel, un flux secondaire NTFS `Zone.Identifier` (`[ZoneTransfer]`, `ZoneId=3` pour
 * Internet). C'est lui qui fait ouvrir Word, Excel et PowerPoint en « mode protégé », bloque les macros de ces fichiers et
 * déclenche le contrôle SmartScreen. Une copie octet par octet (magasin des contenus, copie de travail) ne le reprend pas :
 * ce module le relit sur le fichier d'origine et le repose sur le fichier que l'application confie au système.
 *
 * - Sous un autre système, ou sur un volume sans flux secondaires (FAT, réseau), rien n'est lu ni écrit : `null` / `false`.
 * - Seule la zone est gardée (jamais l'adresse d'origine `HostUrl`/`ReferrerUrl`, qui dirait d'où vient le fichier).
 * - Zones : 0 poste, 1 intranet, 2 sites de confiance, 3 Internet, 4 sites sensibles. Seules 3 et 4 déclenchent le mode
 *   protégé ; la plus grande est gardée.
 *
 * Comportement de Windows et d'Office déduit de leur documentation ; non rejoué sous Windows à cette révision.
 */
import { chmodSync, readFileSync, statSync, writeFileSync } from 'node:fs';

/** Zone d'Internet : la marque posée d'office sur un fichier reçu dont l'origine n'est pas connue. */
export const INTERNET_ZONE = 3;
/** Plus petite zone qui déclenche les protections de Windows et d'Office. */
export const PROTECTED_ZONE_MIN = 3;

const STREAM = ':Zone.Identifier';

/** Accès au disque (remplaçable dans les essais, où le système n'a pas de flux secondaires). */
export interface ZoneMarkIo {
  platform: NodeJS.Platform;
  read(path: string): string;
  write(path: string, text: string): void;
  mode(path: string): number;
  chmod(path: string, mode: number): void;
}

export const zoneMarkIo: ZoneMarkIo = {
  platform: process.platform,
  read: (path) => readFileSync(path, 'utf8'),
  write: (path, text) => writeFileSync(path, text, 'utf8'),
  mode: (path) => statSync(path).mode,
  chmod: (path, mode) => chmodSync(path, mode),
};

/** Zone lue dans le texte d'un flux `Zone.Identifier` (`ZoneId=N`, 0 à 4), `null` si absente ou illisible. */
export function parseZoneId(text: string): number | null {
  const m = /^\s*ZoneId\s*=\s*([0-4])\s*$/im.exec(text);
  return m ? Number(m[1]) : null;
}

/** Zone du fichier d'origine (Windows seulement), `null` s'il n'en porte pas ou hors de Windows. */
export function readZoneId(path: string, io: ZoneMarkIo = zoneMarkIo): number | null {
  if (io.platform !== 'win32') return null;
  try {
    return parseZoneId(io.read(`${path}${STREAM}`));
  } catch {
    return null;
  }
}

/** Vrai si cette zone déclenche les protections de Windows et d'Office (fichier « venu d'Internet »). */
export const isProtectedZone = (zoneId: number | null | undefined): boolean => typeof zoneId === 'number' && zoneId >= PROTECTED_ZONE_MIN;

/**
 * Pose la marque `zoneId` sur `path` (Windows seulement) ; une marque déjà là, de zone égale ou plus grande, est gardée.
 * Un fichier en lecture seule (version figée) est rendu inscriptible le temps de l'écriture, puis remis en lecture seule,
 * sauf `keepMode` (magasin des contenus : jamais de changement de droits sur un fichier posé, revue MC48-K-1).
 * Rend vrai si le fichier porte la marque en sortie. Un échec n'empêche jamais l'ouverture : il est rendu faux.
 */
export function writeZoneMark(path: string, zoneId: number, io: ZoneMarkIo = zoneMarkIo, opts: { keepMode?: boolean } = {}): boolean {
  if (io.platform !== 'win32' || !Number.isInteger(zoneId) || zoneId < 0 || zoneId > 4) return false;
  const present = readZoneId(path, io);
  if (present !== null && present >= zoneId) return true;
  const text = `[ZoneTransfer]\r\nZoneId=${zoneId}\r\n`;
  try {
    io.write(`${path}${STREAM}`, text);
    return true;
  } catch {
    if (opts.keepMode) return false;
    // Lecture seule (attribut de Windows) : rendu inscriptible le temps de l'écriture.
    let mode: number | null = null;
    try {
      mode = io.mode(path) & 0o777;
      io.chmod(path, mode | 0o200);
      io.write(`${path}${STREAM}`, text);
      return true;
    } catch {
      return false;
    } finally {
      if (mode !== null) {
        try {
          io.chmod(path, mode);
        } catch {
          /* attribut non rendu : le fichier reste inscriptible, son contenu est inchangé */
        }
      }
    }
  }
}
