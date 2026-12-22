// Hors de `workspace/project-folders.ts` : le processus principal s'en sert, et ne doit pas emporter la base de données (D-331).
import { posix, win32 } from 'node:path';

/** Relation de deux dossiers sur leur texte (casse ignorée sous Windows et macOS) : rien n'est lu. */
export function relationOf(a: string, b: string, platform: NodeJS.Platform = process.platform): 'same' | 'inside' | 'contains' | 'apart' {
  const p = platform === 'win32' ? win32 : posix;
  const fold = (path: string) => (platform === 'win32' || platform === 'darwin' ? p.resolve(path).normalize('NFC').toLowerCase() : p.resolve(path));
  const within = (dir: string, target: string) => {
    const rel = p.relative(dir, target);
    return rel === '' || (!p.isAbsolute(rel) && rel !== '..' && !rel.startsWith(`..${p.sep}`));
  };
  const [x, y] = [fold(a), fold(b)];
  if (within(y, x)) return within(x, y) ? 'same' : 'inside';
  return within(x, y) ? 'contains' : 'apart';
}
