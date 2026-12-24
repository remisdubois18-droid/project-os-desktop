/** Où une copie peut aller. */
import { statSync } from 'node:fs';
import { posix, win32 } from 'node:path';

type Stat = (path: string) => unknown;
/** Machine injoignable, selon la panne. Un partage mal écrit n'a pas de code à lui dans Node sous Windows : il rend `UNKNOWN`. */
const UNREACHABLE = new Set(['UNKNOWN', 'ENETUNREACH', 'EHOSTUNREACH', 'EHOSTDOWN', 'ETIMEDOUT', 'ECONNREFUSED']);
/** Lecteur ou dossier partagé introuvable. */
const isAbsent = (root: string, stat: Stat): boolean => {
  try {
    stat(root);
    return false;
  } catch (e) {
    const { code = '' } = e as NodeJS.ErrnoException;
    return code === 'ENOENT' || (root.startsWith('\\\\') && UNREACHABLE.has(code));
  }
};

/** Ce qui empêche de copier les données de `data` dans `target`, deux chemins entiers, à dire tel quel ; `null` : rien. */
export function targetRefusal(data: string, target: string, isWindows = process.platform === 'win32', stat: Stat = statSync): string | null {
  const { isAbsolute, parse, relative, sep } = isWindows ? win32 : posix;
  // Une copie dans les données elles-mêmes se recopierait sans fin. Sous Windows, `d:\equipe` est aussi `D:\Equipe` : `relative` le sait.
  const way = relative(data, target);
  if (way !== '..' && !way.startsWith(`..${sep}`) && !isAbsolute(way)) return 'Choisissez un dossier en dehors des données du serveur.';
  const { root } = parse(target);
  if (!isWindows || !isAbsent(root, stat)) return null;
  if (!/^[a-z]:/i.test(root)) return `Le dossier partagé ${root} est introuvable, ou fermé au compte de cette fenêtre. Vérifiez son adresse.`;
  // Les données ne s'ouvrent que dans une telle fenêtre, et Windows n'y montre pas les lettres données dans la session ordinaire.
  const why = 'Une fenêtre d’administrateur ne montre pas les lecteurs réseau : donnez leur adresse, par exemple \\\\serveur\\partage\\Equipe.';
  return `Le lecteur ${root.slice(0, 2)} est introuvable. ${why}`;
}
