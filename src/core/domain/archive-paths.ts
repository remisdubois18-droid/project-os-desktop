/**
 * Chemins d'archive et noms de fichiers (CH-29, C-I-10, revue NOUVEAU-C-1) : règle unique des sauvegardes
 * (`src/core/backup/format.ts`) et des extensions (`src/core/extensions/manifest.ts`), qui y ajoutent leurs propres
 * restrictions, et nom de fichier portable des fichiers que le logiciel écrit dans l'espace.
 * - Chemin sûr (`isSafeArchivePath`) : relatif, à séparateur `/`, sans remontée ni segment vide, sans caractère de
 *   contrôle ni caractère interdit sous Windows, sans point ni espace final de segment (retirés par Windows, deux noms
 *   distincts s'y confondraient). C'est une règle de sécurité, appliquée partout.
 * - Nom réservé par Windows (`windowsReservedSegment`) : `CON`, `NUL`, `COM1`…, avec ou sans extension. Ce n'est pas
 *   une question de sécurité mais d'écriture possible : le refus ne s'applique que là où le fichier ne pourrait pas
 *   être écrit (restauration ou installation sous Windows). Une sauvegarde d'une version antérieure ou faite sur un
 *   autre système n'est jamais refusée en bloc ailleurs (NOUVEAU-C-1).
 * - Nom portable (`portableFileName`, `avoidReservedName`) : les fichiers écrits par le logiciel ne portent jamais de
 *   nom réservé, quel que soit le système.
 */

/**
 * Noms de périphériques réservés par Windows : `CON`, `PRN`, `AUX`, `NUL`, `COM0` à `COM9`, `LPT0` à `LPT9`, avec les
 * chiffres en exposant (`COM¹`, `LPT³`), et les consoles `CONIN$`, `CONOUT$`. Hypothèse (revue NOUVEAU-C-3, source
 * Microsoft non consultable depuis l'environnement de développement) : liste de la page « Naming Files, Paths, and
 * Namespaces » ; à confirmer sur un poste Windows (recette).
 */
const WINDOWS_RESERVED_BASE = /^(con|prn|aux|nul|com[0-9¹²³]|lpt[0-9¹²³]|conin\$|conout\$)$/i;

/**
 * Vrai si Windows traite `segment` comme un périphérique : nom réservé seul ou suivi d'une extension (`nul.txt`,
 * `COM1.tar.gz`), espaces finaux du nom ignorés (`nul .txt`).
 */
export function isWindowsReservedName(segment: string): boolean {
  const dot = segment.indexOf('.');
  const base = (dot < 0 ? segment : segment.slice(0, dot)).replace(/ +$/, '');
  return WINDOWS_RESERVED_BASE.test(base);
}

/** Vrai si `segment` est un nom de fichier ou de dossier utilisable tel quel sous Windows, macOS et Linux. */
export function isPortableSegment(segment: string): boolean {
  return segment !== '' && segment !== '.' && segment !== '..' && !/[. ]$/.test(segment) && !isWindowsReservedName(segment);
}

/**
 * Vrai si `path` est un chemin d'entrée d'archive sûr, d'au plus `maxLength` caractères. Les noms réservés par Windows
 * n'en font pas partie : voir `windowsReservedSegment`, à contrôler là où le fichier serait écrit sous Windows.
 */
export function isSafeArchivePath(path: string, maxLength: number): boolean {
  if (path.length === 0 || path.length > maxLength) return false;
  if (path.startsWith('/') || path.includes('\\') || /[\u0000-\u001f:*?"<>|]/.test(path)) return false;
  return path.split('/').every((s) => s !== '' && s !== '.' && s !== '..' && !/[. ]$/.test(s));
}

/** Premier segment de `path` dont le nom est réservé par Windows, `null` s'il n'y en a pas. */
export function windowsReservedSegment(path: string): string | null {
  return path.split('/').find(isWindowsReservedName) ?? null;
}

/** Nom réservé par Windows rendu utilisable : `_` ajouté au nom avant l'extension (`aux.csv` → `aux_.csv`). */
export function avoidReservedName(name: string): string {
  if (!isWindowsReservedName(name)) return name;
  const dot = name.indexOf('.');
  return dot < 0 ? `${name}_` : `${name.slice(0, dot).replace(/ +$/, '')}_${name.slice(dot)}`;
}

/** Moitié isolée d'une paire UTF-16 (substitut sans son partenaire) : un nom qui en contient n'est pas un texte valide. */
const LONE_SURROGATE = /[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/g;

/**
 * Contrôles C1 (U+0080 à U+009F) et non-caractères (U+FDD0 à U+FDEF, U+xFFFE et U+xFFFF des 17 plans), remplacés par `_` comme les
 * autres caractères refusés (BAO-16-D13, décision de la coordination, FINITIONS-D280 F3). Lu par points de code (`u`) : un
 * non-caractère du plan astral donne un seul `_`.
 */
const C1_AND_NONCHARACTERS = new RegExp(
  `[\\u0080-\\u009F\\uFDD0-\\uFDEF${Array.from({ length: 17 }, (_, plane) => `\\u{${(plane * 0x10000 + 0xfffe).toString(16)}}\\u{${(plane * 0x10000 + 0xffff).toString(16)}}`).join('')}]`,
  'gu',
);

/**
 * ATQ-03 (audit du 21/12/2026) : caractères invisibles qui changent l'ordre d'affichage des lettres (forçages, isolements et marques de sens
 * d'écriture). Même ensemble que les références de fichier (`UNSAFE_FILE_NAME` de `contracts/capture.ts`).
 */
export const DIRECTION_CONTROLS = /[\u200E\u200F\u061C\u202A-\u202E\u2066-\u2069]/u;
const EVERY_DIRECTION_CONTROL = new RegExp(DIRECTION_CONTROLS.source, 'gu');

/** Les `length` premières unités de `s`, sans couper une paire UTF-16 (revue MC50-CO-1). */
function headOf(s: string, length: number): string {
  const end = Math.max(0, length);
  const code = s.charCodeAt(end - 1);
  return s.slice(0, code >= 0xd800 && code <= 0xdbff ? end - 1 : end);
}

/**
 * Nom de fichier portable à partir d'un nom quelconque (nom d'origine d'un fichier, titre) : caractères interdits, contrôles
 * C0, DEL (U+007F, RESTES-D281) et C1, non-caractères et moitiés isolées de paires UTF-16 remplacés par `_`, marques de sens
 * d'écriture retirées (invisibles, elles feraient passer un fichier pour un autre : ATQ-03), blancs
 * regroupés, points et espaces de bord retirés, longueur bornée sans jamais couper une paire (revue MC50-CO-1), nom réservé
 * évité ; `fallback` si rien ne reste. Règle unique des fichiers que le logiciel écrit dans l'espace.
 */
export function portableFileName(name: string, fallback: string, maxLength: number): string {
  const cleaned = name
    .replace(LONE_SURROGATE, '_')
    .replace(/[<>:"/\\|?*\u0000-\u001f\u007f]/g, '_')
    .replace(C1_AND_NONCHARACTERS, '_')
    .replace(EVERY_DIRECTION_CONTROL, '')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/^[.\s]+|[.\s]+$/g, '');
  // Troncature puis nettoyage des bords à nouveau : la coupe ne doit pas laisser de point ni d'espace final.
  const bounded = headOf(cleaned || fallback, maxLength).replace(/[.\s]+$/g, '') || fallback;
  const out = avoidReservedName(bounded);
  // Le `_` d'un nom réservé ne fait pas dépasser la longueur (revue NOUVEAU-D-15) : le nom est raccourci d'un caractère.
  return out.length <= maxLength ? out : avoidReservedName(headOf(bounded, Math.max(1, maxLength - 1)).replace(/[.\s]+$/g, '') || fallback);
}
