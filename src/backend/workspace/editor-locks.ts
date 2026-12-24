/** Fichiers de verrou des éditeurs : lus par le dossier du projet (D-485) et par les documents d'un dossier tenu à plusieurs (D-538). */

/** Forme de comparaison : Windows et macOS ne distinguent ni les majuscules, ni les deux écritures d'une lettre accentuée. */
export const nameKey = (name: string): string => name.normalize('NFC').toLowerCase();

/**
 * Fichiers qu'un éditeur pose à côté d'un document ouvert : Word et Excel (« ~$ » et le nom, amputé de ses premiers signes quand il est
 * long), LibreOffice (« .~lock.nom# »).
 */
export const editorLocksOf = (name: string): string[] => [`~$${name}`, `~$${name.slice(1)}`, `~$${name.slice(2)}`, `.~lock.${name}#`].map(nameKey);
