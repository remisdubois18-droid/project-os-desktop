/**
 * Documents rangés hors du poste (D-587) : règles communes à Google Drive et à un dossier WebDAV (Nextcloud). Fonctions
 * pures. Une réponse inattendue n'est jamais devinée : un élément sans nom est écarté et compté.
 */

/** Taille maximale d'un fichier déposé ou repris. */
export const STORAGE_FILE_MAX_BYTES = 50 * 1024 * 1024;
export const STORAGE_FOLDER_MAX_ENTRIES = 2_000;
/** Dossier de départ d'un emplacement. */
export const STORAGE_ROOT = 'root';

export const STORAGE_EXPORT_FORMATS = ['docx', 'xlsx', 'pptx', 'pdf'] as const;
export type StorageExportFormat = (typeof STORAGE_EXPORT_FORMATS)[number];
export const STORAGE_EXPORT_LABELS: Record<StorageExportFormat, string> = { docx: 'Word', xlsx: 'Excel', pptx: 'PowerPoint', pdf: 'PDF' };

export interface StorageEntry {
  id: string;
  name: string;
  folder: boolean;
  size: number | null;
  modifiedAt: string | null;
  webUrl: string | null;
  /** Document qui n'existe qu'en ligne : formats proposés à la reprise, liste vide s'il ne se reprend pas. `null` : fichier ordinaire. */
  exports: StorageExportFormat[] | null;
}

/** Dossiers d'abord, puis fichiers, chacun par nom. */
export function sortStorageEntries(entries: readonly StorageEntry[]): StorageEntry[] {
  return [...entries].sort((a, b) => (a.folder === b.folder ? a.name.localeCompare(b.name, 'fr', { sensitivity: 'base' }) : a.folder ? -1 : 1));
}

const FORBIDDEN = /["*:<>?/\\|\u0000-\u001F\u007F]/;

/** Problèmes d'un nom de fichier à déposer : les règles les plus strictes (Windows), pour qu'il se reprenne partout. */
export function storageNameProblems(name: string): string[] {
  const problems: string[] = [];
  if (!name.trim()) problems.push('Nom de fichier vide.');
  if (name !== name.trim()) problems.push('Le nom ne peut pas commencer ni finir par une espace.');
  if (FORBIDDEN.test(name)) problems.push('Le nom contient un caractère refusé (" * : < > ? / \\ |).');
  if (name.endsWith('.')) problems.push('Le nom ne peut pas finir par un point.');
  if (name.length > 255) problems.push('Nom trop long (255 caractères au plus).');
  return problems;
}

/** Nom proposé pour le dépôt : titre du document et extension du fichier de la version. */
export function storageDepositName(title: string, versionFileName: string): string {
  const ext = /\.[A-Za-z0-9]{1,10}$/.exec(versionFileName)?.[0] ?? '';
  const base = title.replace(new RegExp(FORBIDDEN.source, 'g'), ' ').replace(/\s+/g, ' ').trim().slice(0, 200).replace(/[. ]+$/, '');
  return base && !storageNameProblems(`${base}${ext}`).length ? `${base}${ext}` : versionFileName;
}
