/**
 * Java des lecteurs facultatifs Access (Jackcess) et `.mpp` (MPXJ) — D-341, audit US-040 / INT-02.
 *
 * Ordre de recherche : d'abord le runtime Java 21 réduit livré avec le produit (`resources/java` de l'application
 * installée, `build/java/<plateforme>-<arch>` des sources, préparé par `scripts/prepare-java.mjs`), pour que ces formats
 * marchent sans rien installer ; ensuite un Java du poste (JAVA_HOME et PATH en développement seulement — SEC-N12 —, emplacements usuels sous Linux). La version
 * reste contrôlée par chaque lecteur (`-version`, puis une conversion témoin).
 *
 * Application installée : les lecteurs passent par `trustedJava`, qui relit d'abord les fichiers du runtime livré (SAP-09).
 */
import { accessSync, constants, statSync } from 'node:fs';
import { delimiter, isAbsolute, join } from 'node:path';
import { appIsPackaged } from '../app/packaged';
import { isShipped, shippedComponentProblem } from './shipped-files';

const executableName = (): string => (process.platform === 'win32' ? 'java.exe' : 'java');

/** Dossier du runtime livré : `resources/java` (installé) ou `build/java/<plateforme>-<arch>` (sources). */
export function bundledJavaDirectory(): string | null {
  if (appIsPackaged()) {
    const resources = (process as NodeJS.Process & { resourcesPath?: string }).resourcesPath;
    return resources ? join(resources, 'java') : null;
  }
  return join(process.cwd(), 'build', 'java', `${process.platform}-${process.arch}`);
}

function usable(path: string): boolean {
  try {
    if (!isAbsolute(path) || !statSync(path).isFile()) return false;
    accessSync(path, process.platform === 'win32' ? constants.F_OK : constants.X_OK);
    return true;
  } catch {
    return false;
  }
}

/** Java du runtime livré s'il est présent, sinon `null`. */
export function bundledJava(): string | null {
  const dir = bundledJavaDirectory();
  const path = dir ? join(dir, 'bin', executableName()) : null;
  return path && usable(path) ? path : null;
}

/** Java localisé, sans contrôle de ses fichiers : le runtime livré, sinon le premier Java du poste ; `null` s'il n'y en a aucun. */
export function locateJava(): string | null {
  const bundled = bundledJava();
  if (bundled) return bundled;
  const name = executableName();
  // SEC-N12 : application installée, ni JAVA_HOME ni le PATH (pilotables par l'environnement du compte) : seulement le
  // runtime livré, puis les emplacements système usuels ; en développement, JAVA_HOME et le PATH restent consultés.
  const fromEnvironment = appIsPackaged()
    ? []
    : [
        ...(process.env.JAVA_HOME && isAbsolute(process.env.JAVA_HOME) ? [join(process.env.JAVA_HOME, 'bin', name)] : []),
        ...(process.env.PATH ?? '').split(delimiter).filter((d) => d && isAbsolute(d)).map((d) => join(d, name)),
      ];
  const candidates = [...fromEnvironment, ...(process.platform === 'win32' ? [] : ['/usr/bin/java', '/usr/local/bin/java'])];
  return candidates.find(usable) ?? null;
}

/** Java à lancer, ou motif clair de ne pas le lancer (`path` est alors `null`). Les deux à `null` : aucun Java. */
export interface TrustedJava {
  path: string | null;
  problem: string | null;
}

/**
 * Java à lancer par les lecteurs Access et `.mpp` (SAP-09, V-21 de l'audit du 21/12/2026). Dans l'application installée, le
 * runtime livré est relu et comparé aux empreintes de la construction : modifié, incomplet ou complété d'un fichier, il n'est
 * pas lancé, et aucun autre Java n'est pris à sa place. Seule une construction livrée sans Java se rabat sur celui du poste.
 */
export async function trustedJava(): Promise<TrustedJava> {
  if (appIsPackaged() && (isShipped('java') || bundledJava())) {
    const dir = bundledJavaDirectory();
    const problem = dir ? await shippedComponentProblem('java', dir) : 'son dossier est introuvable';
    if (problem) return { path: null, problem: `Le Java livré avec Project OS n’a pas été lancé : ${problem}. Réinstallez Project OS pour le remettre en état.` };
  }
  return { path: locateJava(), problem: null };
}
