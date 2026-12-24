/** Noms des fichiers d'un dossier de projet : lisibles, jamais deux fois le même, jamais celui d'un fichier déjà présent. */
import { extname } from 'node:path';

/** Forme de comparaison : Windows et macOS ne distinguent ni les majuscules, ni les deux écritures d'une lettre accentuée. */
export const nameKey = (name: string): string => name.normalize('NFC').toLowerCase();

/** `wanted`, ou « nom (2).docx », « nom (3).docx »… `taken` contient des `nameKey`. */
export function freeName(wanted: string, taken: ReadonlySet<string>): string {
  if (!taken.has(nameKey(wanted))) return wanted;
  const ext = extname(wanted);
  const base = wanted.slice(0, wanted.length - ext.length);
  for (let n = 2; ; n++) {
    const name = `${base} (${n})${ext}`;
    if (!taken.has(nameKey(name))) return name;
  }
}

/** « nom.docx », « nom (2).docx »… */
export function isVariant(name: string, wanted: string): boolean {
  const ext = extname(wanted);
  const [key, base, end] = [nameKey(name), nameKey(wanted.slice(0, wanted.length - ext.length)), nameKey(ext)];
  return key === base + end || (key.startsWith(`${base} (`) && key.endsWith(`)${end}`) && /^\d+$/.test(key.slice(base.length + 2, key.length - end.length - 1)));
}

/**
 * Fichiers qu'un éditeur pose à côté d'un document ouvert : Word et Excel (« ~$ » et le nom, amputé de ses premiers signes quand il est
 * long), LibreOffice (« .~lock.nom# »).
 */
export const editorLocksOf = (name: string): string[] => [`~$${name}`, `~$${name.slice(1)}`, `~$${name.slice(2)}`, `.~lock.${name}#`].map(nameKey);
