/**
 * Formats que la visionneuse de l'onglet Documents sait montrer (B1-VISIONNEUSE-DOCUMENTS ; UC-26, UC-27, UC-30 ;
 * D-59) : une seule liste, lue par le backend (`documents.viewVersion`), par l'écran et par les essais.
 * Le genre d'un fichier se décide d'abord sur son nom ici, puis se **contrôle sur les octets** côté backend.
 */
import type { ConverterFamily } from '../contracts/api/documents';

export type ViewKind = 'pdf' | 'image' | 'converted';

/** Images prises en charge (ni `.svg`, ni `.bmp`, ni `.tif`, ni `.heic`). */
export const IMAGE_EXTENSIONS: ReadonlySet<string> = new Set(['.png', '.jpg', '.jpeg', '.gif', '.webp']);

/** Extensions que le convertisseur facultatif sait traiter ; parité gardée avec `converterFamilyOf` par un essai. */
export const CONVERTED_EXTENSIONS: ReadonlySet<string> = new Set([
  '.docx', '.dotx', '.docm', '.dotm', '.odt', '.ott', '.fodt', '.doc', '.dot', '.rtf',
  '.xlsx', '.xltx', '.xlsm', '.xltm', '.ods', '.ots', '.fods', '.xls', '.xlt', '.xlsb',
  '.pptx', '.potx', '.ppsx', '.pptm', '.potm', '.odp', '.otp', '.fodp', '.ppt', '.pot', '.pps',
  '.odg', '.otg', '.fodg', '.vsdx', '.vsd', '.pub',
]);

/** Extension en minuscules, point compris ; vide s'il n'y en a pas (un nom réduit à `.pdf` n'a pas d'extension). */
function extensionOf(fileName: string): string {
  const i = fileName.lastIndexOf('.');
  return i > 0 ? fileName.slice(i).toLowerCase() : '';
}

/** Genre à montrer d'après le nom ; `null` : format non pris en charge par la visionneuse. */
export function viewKindOf(fileName: string): ViewKind | null {
  const ext = extensionOf(fileName);
  if (ext === '.pdf') return 'pdf';
  if (IMAGE_EXTENSIONS.has(ext)) return 'image';
  if (CONVERTED_EXTENSIONS.has(ext)) return 'converted';
  return null;
}

/** Phrase unique quand LibreOffice manque (backend, aide, séance, essais). */
export const LIBREOFFICE_MISSING = 'Pour voir ce fichier dans l’application, installez LibreOffice (gratuit).';

/** Adresse de téléchargement, affichée en texte à copier : l'application n'ouvre jamais de site. */
export const LIBREOFFICE_DOWNLOAD_URL = 'https://www.libreoffice.org/download/download-libreoffice/';

const MODULES: Readonly<Record<ConverterFamily, string>> = {
  text: 'des textes (Writer)',
  spreadsheet: 'des classeurs (Calc)',
  presentation: 'des présentations (Impress)',
  drawing: 'des dessins (Draw)',
};

/** Nom de l'état du convertisseur quand Word, Excel et PowerPoint du poste servent à la place de LibreOffice (D-341). */
export const OFFICE_CONVERTER_NAME = 'Microsoft Office';

/** Phrase quand LibreOffice est installé mais qu'un module manque pour la famille du fichier. */
export function libreOfficeModuleMissing(family: ConverterFamily): string {
  return `LibreOffice est installé, mais il lui manque le module ${MODULES[family]} : réinstallez-le avec l’installation complète.`;
}
