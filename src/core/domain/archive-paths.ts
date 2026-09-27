/**
 * Chemin sûr d'une entrée d'archive (CH-29, C-I-10) : règle unique des sauvegardes (`src/core/backup/format.ts`) et
 * des extensions (`src/core/extensions/manifest.ts`), qui y ajoutent leurs propres restrictions. Le chemin est relatif,
 * à séparateur `/`, sans remontée ni segment vide, sans caractère de contrôle ni caractère interdit sous Windows, et
 * chaque segment reste utilisable tel quel sous Windows : ni point ni espace final (retirés par le système, deux noms
 * distincts s'y confondraient), ni nom de périphérique réservé (`CON`, `NUL`, `COM1`…, avec ou sans extension).
 */

/** Noms de périphériques réservés par Windows, avec ou sans extension (`CON`, `nul.txt`, `COM1.docx`…). */
const WINDOWS_RESERVED = /^(con|prn|aux|nul|com[1-9]|lpt[1-9])(\..*)?$/i;

/** Vrai si `segment` est un nom de fichier ou de dossier utilisable tel quel sous Windows, macOS et Linux. */
export function isPortableSegment(segment: string): boolean {
  return segment !== '' && segment !== '.' && segment !== '..' && !/[. ]$/.test(segment) && !WINDOWS_RESERVED.test(segment);
}

/** Vrai si `path` est un chemin d'entrée d'archive sûr, d'au plus `maxLength` caractères. */
export function isSafeArchivePath(path: string, maxLength: number): boolean {
  if (path.length === 0 || path.length > maxLength) return false;
  if (path.startsWith('/') || path.includes('\\') || /[\u0000-\u001f:*?"<>|]/.test(path)) return false;
  return path.split('/').every(isPortableSegment);
}
