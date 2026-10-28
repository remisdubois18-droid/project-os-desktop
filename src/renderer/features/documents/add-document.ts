/**
 * Aides pures du geste « Ajouter un document… » (A2-METHODES-DOCUMENT) : titre proposé, anciens formats et garde
 * « fichier programme ». La garde est une garde d'ÉCRAN seulement : `documents.importFile` accepte ces fichiers et le moteur
 * de rendu n'est pas une frontière de confiance (la garde côté service est une demande, pas une fonction de ce fichier).
 */

/** Longueur maximale d'un titre de document (bornée par le contrat de `documents.importFile`). */
export const TITLE_MAX = 500;

/** Copie de `LEGACY_FORMATS` (`backend/modules/documents/conversions.ts`) : l'essai compare les deux listes. */
export const LEGACY_EXTENSIONS: readonly string[] = ['.doc', '.dot', '.xls', '.xlt', '.xlsb', '.ppt', '.pot', '.pps'];

/** Extensions de programmes ou de scripts refusées par la fenêtre (liste fermée, comparée sans tenir compte de la casse). */
export const PROGRAM_EXTENSIONS: readonly string[] = [
  '.exe', '.com', '.msi', '.scr', '.pif', '.cpl', '.dll', '.bat', '.cmd', '.ps1', '.psm1', '.vbs', '.vbe', '.js', '.jse',
  '.wsf', '.wsh', '.hta', '.lnk', '.reg', '.msc', '.jar', '.sh', '.command', '.app', '.desktop', '.appimage',
];

export const ADD_COPY_NOTE = 'Le fichier est copié dans l’espace ; l’original n’est pas modifié.';
export const ADD_LEGACY_NOTE = 'Ce fichier est dans un ancien format : il est converti avant d’être rangé, ce qui demande LibreOffice. Le fichier d’origine n’est pas modifié.';
export const ADD_PROGRAM_REFUSAL = 'Ce fichier est un programme : l’ouvrir le lancerait. Il ne peut pas être ajouté comme document.';

/** Nom du fichier, séparateurs Windows et autres. */
function baseName(path: string): string {
  return path.split(/[\\/]/).pop() ?? '';
}

/** Dernière extension en minuscules (point compris) ; vide pour un nom sans extension ou caché sans autre point. */
function extensionOf(path: string): string {
  const name = baseName(path);
  const dot = name.lastIndexOf('.');
  return dot > 0 ? name.slice(dot).toLowerCase() : '';
}

/** Titre proposé : nom du fichier sans sa dernière extension, sans point initial, 500 signes au plus. */
export function suggestTitle(path: string): string {
  const name = baseName(path);
  const dot = name.lastIndexOf('.');
  const stem = dot > 0 ? name.slice(0, dot) : name;
  return stem.replace(/^\.+/, '').slice(0, TITLE_MAX);
}

export function isLegacyFormat(path: string): boolean {
  return LEGACY_EXTENSIONS.includes(extensionOf(path));
}

export function isProgramFile(path: string): boolean {
  return PROGRAM_EXTENSIONS.includes(extensionOf(path));
}

/** Phrase de refus de la fenêtre pour ce fichier, ou `null` s'il peut être ajouté. */
export function addDocumentRefusal(path: string): string | null {
  return isProgramFile(path) ? ADD_PROGRAM_REFUSAL : null;
}
