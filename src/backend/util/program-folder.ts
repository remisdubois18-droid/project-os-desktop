/**
 * Dossier où Project OS est installé (D-1300) : un Espace de travail, un dossier de documents, de projet ou d'équipe n'y a pas sa place.
 * L'installateur d'aujourd'hui ne retire que ses propres fichiers, mais le désinstallateur des versions 0.10.10 et précédentes vidait ce
 * dossier en entier. `null` hors de l'application installée sous Windows (sources, essais, autres systèmes).
 */
import { win32 } from 'node:path';
import { isNetworkPath, realPathOf } from './paths';

const PROGRAM_EXE = 'project os.exe';

export interface ProgramFolderOptions {
  /** Programme en cours (essais). */
  execPath?: string;
  /** Plateforme (essais : Windows simulé sous Linux). */
  platform?: NodeJS.Platform;
  /** Chemin réel de `path`, déjà relevé ailleurs : le dossier, peut-être sur un serveur coupé, n'est alors pas touché ici. */
  real?: string | undefined;
}

export function programFolder(opts: ProgramFolderOptions = {}): string | null {
  const exe = opts.execPath ?? process.execPath;
  return (opts.platform ?? process.platform) === 'win32' && win32.basename(exe).toLowerCase() === PROGRAM_EXE ? win32.dirname(exe) : null;
}

/** Vrai si `path` est le dossier du programme ou s'y trouve ; un lien vers lui est vu comme lui. */
export function isInProgramFolder(path: string, opts: ProgramFolderOptions = {}): boolean {
  const folder = programFolder(opts);
  if (folder === null) return false;
  const forms = (p: string, real?: string) => (process.platform !== 'win32' || isNetworkPath(p, 'win32') ? [p] : [p, real ?? realPathOf(p)]);
  const within = (dir: string, target: string) => {
    const rel = win32.relative(dir.toLowerCase(), target.toLowerCase());
    return rel === '' || (!win32.isAbsolute(rel) && rel !== '..' && !rel.startsWith('..\\'));
  };
  return forms(path, opts.real).some((p) => forms(folder).some((dir) => within(dir, p)));
}
