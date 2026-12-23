/**
 * Chemins choisis par l'utilisateur, comparés sur le chemin réel (écart EC-32 ; CH-29, revue de la relance 1 de J,
 * NOUVEAU-J-2) : liens symboliques résolus, y compris quand le fichier ou des dossiers intermédiaires n'existent pas
 * encore (ancêtre existant le plus proche) ; casse ignorée sous Windows ; un dossier nommé « ..x » n'est pas un parent.
 * Règle unique pour la sauvegarde, l'ouverture de fichiers et les connecteurs.
 */
import { activeView, isMissingFact, realpathSync } from './fs';
import { basename, dirname, isAbsolute, join, relative, resolve, sep, win32 } from 'node:path';
import { PosError } from '../../core/contracts/errors';

/** Chemin réel de `path`, même s'il n'existe pas encore : l'ancêtre existant le plus proche est résolu. */
/**
 * Chemin réseau Windows (`\\serveur\partage`, `\\?\UNC\…`, `\\.\…`, ou les mêmes avec `/`) : le toucher (lire son chemin
 * réel, savoir si c'est un lien) ouvre une connexion vers ce serveur et peut y envoyer l'empreinte de la session Windows.
 * SEC-N11 (D-425) : un tel chemin n'est jamais touché avant d'avoir été choisi par la personne.
 */
export function isNetworkPath(path: string, platform: NodeJS.Platform = process.platform): boolean {
  return platform === 'win32' && /^[\\/]{2}/.test(path);
}

/**
 * Chemin réseau jugé sur son seul texte (SAP-02, audit du 21/12/2026) : vrai si `target` est **strictement** dans
 * `directory`, tous deux chemins réseau, forme normalisée, casse ignorée. Faux si l'un des deux n'est pas un chemin réseau
 * ou si `target` porte un segment `..`. Rien n'est lu : aucun serveur n'est contacté.
 */
export function networkPathWithin(directory: string, target: string, platform: NodeJS.Platform = process.platform): boolean {
  if (!isNetworkPath(directory, platform) || !isNetworkPath(target, platform)) return false;
  if (target.split(/[\\/]/).includes('..')) return false;
  const rel = win32.relative(win32.normalize(directory).toLowerCase(), win32.normalize(target).toLowerCase());
  return rel !== '' && !win32.isAbsolute(rel) && rel !== '..' && !rel.startsWith('..\\');
}

/**
 * Vrai si `target` est strictement dans l'un des dossiers `roots` (espace ouvert, dossier des documents), sur les chemins
 * réels ; un chemin réseau n'est jamais touché pour en juger (SAP-02) : il n'est comparé, sur son texte, qu'à un dossier
 * réseau. `platform` : pour les tests seulement.
 */
export function isWithinAnyRoot(target: string, roots: readonly (string | null | undefined)[], platform: NodeJS.Platform = process.platform): boolean {
  const dirs = roots.filter((r): r is string => typeof r === 'string' && r !== '');
  if (isNetworkPath(target, platform)) return dirs.some((r) => networkPathWithin(r, target, platform));
  return dirs.some((r) => isWithinDirectory(r, target, { strict: true, platform }));
}

export function realPathOf(path: string): string {
  const absolute = resolve(path);
  const missing: string[] = [];
  let current = absolute;
  for (;;) {
    try {
      const real = realpathSync.native(current);
      return missing.length ? join(real, ...missing.reverse()) : real;
    } catch (e) {
      if (isMissingFact(e)) throw e;
      const parent = dirname(current);
      const view = activeView();
      // Au-dessus d'un dossier partagé tenu par une vue, rien n'est touché : c'est le même serveur, et il ne répond peut-être plus.
      if (parent === current || (view?.holds(current) && !view.holds(parent))) return absolute;
      missing.push(basename(current));
      current = parent;
    }
  }
}

/**
 * Vrai si `target` est dans le dossier `directory` (ou est ce dossier, sauf avec `strict`), sur les chemins réels.
 * `platform` : pour les tests seulement (casse ignorée sous Windows).
 */
export function isWithinDirectory(directory: string, target: string, opts: { strict?: boolean; platform?: NodeJS.Platform } = {}): boolean {
  const fold = (p: string) => ((opts.platform ?? process.platform) === 'win32' ? p.toLowerCase() : p);
  const rel = relative(fold(realPathOf(directory)), fold(realPathOf(target)));
  if (rel === '') return !opts.strict;
  return !isAbsolute(rel) && rel !== '..' && !rel.startsWith(`..${sep}`);
}

/**
 * Chemin de `target` relatif au dossier `directory`, sur les chemins réels, avec la même règle que
 * `isWithinDirectory` (liens résolus, casse ignorée sous Windows, « ..x » n'est pas un parent) ; `null` si `target`
 * est hors du dossier ; `''` pour le dossier lui-même. Séparateur `/` quelle que soit la plateforme. Demandé pour le
 * contrôle d'accès des fichiers ouverts (revue de la relance 2 de K, R2-K-1 : aucune seconde règle).
 * `platform` : pour les tests seulement.
 */
export function relativeWithin(directory: string, target: string, opts: { platform?: NodeJS.Platform } = {}): string | null {
  const win = (opts.platform ?? process.platform) === 'win32';
  const fold = (p: string) => (win ? p.toLowerCase() : p);
  const rel = relative(fold(realPathOf(directory)), fold(realPathOf(target)));
  if (rel === '') return '';
  if (isAbsolute(rel) || rel === '..' || rel.startsWith(`..${sep}`)) return null;
  return rel.split(sep).join('/');
}

/**
 * Chemin complet exigé pour un fichier choisi par l'utilisateur (CH-29 : règle unique des packs de méthode et des
 * extensions) ; `example` illustre le chemin attendu dans le message (ex. `C:\\Dossier\\methode.json`).
 */
export function requireAbsolute(path: string, example: string): string {
  if (!isAbsolute(path)) throw new PosError('VALIDATION', `Indiquez le chemin complet du fichier (par exemple ${example}).`);
  return resolve(path);
}

/**
 * Refus d'une destination d'écriture choisie par l'utilisateur qui se trouve dans un dossier géré par le logiciel
 * (l'espace ouvert) : sauvegardes, exports et comptes rendus s'écrivent **hors** de l'espace ; sinon un export pourrait
 * remplacer la base, une pièce jointe ou un document d'un autre projet (revue de la relance 3 de K, R3-K-2). Chemin
 * réel (EC-32). Sans dossier (aucun espace ouvert), rien n'est refusé.
 */
export function refuseInsideDirectory(directory: string | null | undefined, target: string, what: string): void {
  if (directory && isWithinDirectory(directory, target)) {
    throw new PosError('VALIDATION', `${what} doit se trouver en dehors du dossier de l’Espace de travail ouvert.`, { path: target });
  }
}
