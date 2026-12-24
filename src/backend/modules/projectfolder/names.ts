/** Noms des fichiers d'un dossier de projet : lisibles, jamais deux fois le même, jamais celui d'un fichier déjà présent. */
import { extname } from 'node:path';
import { editorLocksOf, nameKey } from '../../workspace/editor-locks';

export { editorLocksOf, nameKey };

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
