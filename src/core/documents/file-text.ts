/**
 * Texte repris d'un fichier donné par la personne, à relire puis à confier à un assistant (D-1570). Fonctions pures : ce qui se lit, les
 * refus dits, et la mise au propre. Rien n'est gardé ni envoyé ici.
 */
import { stripInvisibleChars } from '../domain/text';
import { DROPPED_TEXT_MAX } from './dropped';

/** Texte repris au plus : la borne de `providers.run` (`assistantInput.text`). */
export const FILE_TEXT_MAX_CHARS = 200_000;
export const FILE_TEXT_MAX_BYTES = 50 * 1024 * 1024;

export const FILE_TEXT_EXTENSIONS = ['.docx', '.docm', '.dotx', '.dotm', '.pdf', '.odt', '.ott', '.fodt', '.rtf', '.pptx', '.pptm', '.ppsx', '.odp', '.txt', '.md', '.eml', '.msg'] as const;

const READS = 'Un fichier Word, PDF, LibreOffice, PowerPoint, un texte ou un courriel se lit ici.';
export const FILE_TEXT_UNKNOWN = `Ce type de fichier ne se lit pas ici. ${READS}`;
export const FILE_TEXT_OLD_WORD = 'Ce document est dans l’ancien format de Word (.doc). Ouvrez-le dans Word ou LibreOffice, enregistrez-le en .docx, puis reprenez-le.';
export const FILE_TEXT_PASSWORD = 'Ce fichier est protégé par un mot de passe : son texte ne peut pas être lu. Enregistrez-en une copie sans mot de passe, ou collez son texte.';
export const FILE_TEXT_SCAN = 'Ce PDF est une image (page scannée) : il ne contient pas de texte à reprendre. Collez ou saisissez le texte.';
export const FILE_TEXT_NONE = 'Ce fichier ne contient aucun texte à reprendre.';
export const FILE_TEXT_UNREADABLE = 'Le texte de ce fichier n’a pas pu être lu. Ouvrez le fichier, copiez son texte, puis collez-le.';
export const FILE_TEXT_TOO_BIG = `Ce fichier dépasse ${FILE_TEXT_MAX_BYTES / 1024 / 1024} Mo : ouvrez-le et collez le passage utile.`;
export const FILE_TEXT_CUT = `Ce fichier est très long : seul son début est repris (${FILE_TEXT_MAX_CHARS.toLocaleString('fr-FR')} caractères au plus).`;
export const FILE_TEXT_MAIL_CUT = `Ce courriel est très long : seul son début est repris (${DROPPED_TEXT_MAX.toLocaleString('fr-FR')} caractères au plus).`;
export const FILE_TEXT_PIECES = 'Les pièces jointes de ce courriel ne sont pas lues : enregistrez-les, puis reprenez-les une à une.';

export interface FileText {
  /** Nom sûr du fichier. */
  fileName: string;
  text: string;
  /** Ce qui manque dans `text` et doit être dit. */
  notes: string[];
}

/** Mots après lesquels une ligne ne peut pas finir une phrase. */
const OPEN_END = /(?:^|\s)(?:le|la|les|un|une|des|de|du|à|au|aux|et|ou|par|pour|avant|après|avec|sans|sur|sous|dans|en|que|qui)$/iu;
/** Une puce (« o »), un rang (« a) », « b. ») ou un tiret ouvre une ligne, il n'en continue pas une. */
const OPENS_ITEM = /^(?:o\s|\p{L}[).]\s|[-–—•·▪*])/u;
/** Signes regardés de part et d'autre d'une fin de ligne : la durée reste proportionnelle au texte, même réuni en une seule ligne. */
const NEAR = 40;
const PHONE = /(?:\+33[ .-]?|0)[1-9](?:[ .-]?\d\d){4}(?!\d)/g;
const ACCOUNT_OPEN = /(?:^|\s)[A-Z]{2}\d\d(?: ?[A-Z0-9]{1,4})*$/;

/** Numéro de téléphone ou de compte coupé par la fin de ligne : il se lit d'un trait. */
function numberGoesOn(end: string, start: string): boolean {
  if (ACCOUNT_OPEN.test(end) && /^[A-Z0-9]{1,4}(?: |$)/.test(start) && /\d/.test(start.split(' ')[0]!)) return true;
  if (!/\d[.-]?$/.test(end) || !/^\d/.test(start)) return false;
  for (const m of `${end} ${start}`.matchAll(PHONE)) if (m.index < end.length && m.index + m[0].length > end.length + 1) return true;
  return false;
}

/**
 * Un PDF coupe ses phrases en fin de ligne. Deux lignes ne sont réunies que si la suite est sûre (minuscule, petit mot en bout de ligne,
 * numéro coupé) : une ligne de tableau ou de liste reste seule. Un trait d'union de fin de ligne est gardé.
 */
export function joinWrappedLines(text: string): string {
  const out: string[] = [];
  let end = '';
  for (const line of text.split('\n').map((l) => l.trim())) {
    const start = line.slice(0, NEAR);
    const goes = end !== '' && line !== '' && !OPENS_ITEM.test(start) && ((!/[.:;!?]$/.test(end) && (/^\p{Ll}/u.test(start) || OPEN_END.test(end))) || numberGoesOn(end, start));
    const glue = !goes ? '\n' : /\p{L}-$/u.test(end) ? '' : ' ';
    out.push(out.length ? glue : '', line);
    end = goes ? `${end}${glue}${line.slice(-NEAR)}`.slice(-NEAR) : line.slice(-NEAR);
  }
  return out.join('');
}

/** Sans signe invisible, sans longues suites de lignes vides, et sous la borne : une coupure tombe en fin de ligne et se dit. */
export function tidyFileText(raw: string): { text: string; cut: boolean } {
  const text = stripInvisibleChars(raw.replace(/\r\n?/g, '\n'), { tab: true, lineBreaks: true })
    .split('\n')
    .map((l) => l.trimEnd())
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
  if (text.length <= FILE_TEXT_MAX_CHARS) return { text, cut: false };
  const head = text.slice(0, FILE_TEXT_MAX_CHARS);
  const at = Math.max(head.lastIndexOf('\n'), head.lastIndexOf(' '));
  return { text: head.slice(0, at > 0 ? at : FILE_TEXT_MAX_CHARS - 1).trimEnd(), cut: true };
}
