/**
 * Dossier d'espace profond sous Windows (audit du 16/12/2026, DATA-N14, D-420). Les pièces d'un document sont rangées sous
 * `files/documents/<identifiant>/versions/v<N>-<nom>` : jusqu'à environ 150 signes dans l'espace pour un document créé depuis
 * D-420 (nom tiré du titre limité à 60 signes), davantage pour un document plus ancien. Au-delà d'environ 90 signes pour le
 * dossier de l'espace, le chemin complet d'une pièce peut dépasser la limite de 260 signes que gardent l'Explorateur de Windows,
 * Word ou un antivirus : la pièce s'ouvre alors mal hors du logiciel. Avertissement seulement, jamais un refus.
 */

/** Longueur au-delà de laquelle le dossier d'un espace est signalé comme profond (Windows seulement). */
export const DEEP_WORKSPACE_FOLDER = 90;

/** Phrase d'avertissement pour le dossier `directory` sur la plate-forme `platform`, ou `null` s'il n'y a rien à dire. */
export function deepFolderWarning(directory: string, platform: string): string | null {
  const length = directory.trim().length;
  if (platform !== 'win32' || length <= DEEP_WORKSPACE_FOLDER) return null;
  return `Le chemin de ce dossier est long (${length} signes) : certaines pièces des documents rangées dessous pourraient ne pas s’ouvrir dans Word ou dans l’Explorateur de Windows, qui refusent les chemins de plus de 260 signes. Si possible, choisissez un dossier plus proche de la racine du disque (par exemple C:\\ProjectOS).`;
}
