/**
 * Composants facultatifs EXIGÉS par la recette Windows hébergée (D-228, suite de D-227 point 3 du propriétaire : « si c'est
 * une fonctionnalité disponible dans l'outil il faut bien la tester »). Une recette ne doit jamais être verte sans avoir
 * réellement éprouvé un composant qu'elle a préparé : l'étape qui l'installe et le contrôle pose la variable dans
 * `GITHUB_ENV` (`.github/workflows/recette-windows.yml`), et chaque essai qui s'ignorerait sans lui passe par ces gardes.
 *
 * - `PROJECT_OS_REQUIRE_LIBREOFFICE=1` : LibreOffice installé par `scripts/windows/installer-libreoffice.ps1` (tâche
 *   « tests »), ou posé pour la seule seconde passe des parcours par `scripts/windows/parcours-libreoffice.mjs`.
 * - `PROJECT_OS_REQUIRE_ONE_WASM=1` : composant OneNote WebAssembly (build/one/win32-x64) vérifié par
 *   `scripts/windows/verifier-composant-one.mjs` (tâche « tests »).
 * - `PROJECT_OS_REQUIRE_ONE=1` (US-025) : lecteur OneNote natif Linux x64 (build/one/linux-x64, sous Bubblewrap), à poser
 *   par toute vérification qui l'a construit (`scripts/one/build.mjs`). Sans elle, un clone propre ignore ses essais avec
 *   leur motif au lieu de les faire échouer.
 *
 * Variable absente ou vide : la présence est rendue telle quelle (l'essai s'ignore avec son motif, comme avant). Variable à
 * « 1 » et composant absent : erreur explicite, levée là où la garde est appelée (au chargement du fichier : le fichier
 * échoue ; dans un essai : l'essai échoue), jamais un essai ignoré. Toute autre valeur est refusée (une variable mal écrite
 * ne doit pas faire croire à une exigence). Aide sans dépendance (modules de Node seulement) : Vitest et Playwright la
 * chargent tels quels.
 */
import { existsSync } from 'node:fs';
import { join, resolve } from 'node:path';

export const EXIGER_LIBREOFFICE = 'PROJECT_OS_REQUIRE_LIBREOFFICE';
export const EXIGER_ONE_WASM = 'PROJECT_OS_REQUIRE_ONE_WASM';
export const EXIGER_ONE = 'PROJECT_OS_REQUIRE_ONE';

type Variable = typeof EXIGER_LIBREOFFICE | typeof EXIGER_ONE_WASM | typeof EXIGER_ONE;
type Environnement = Readonly<Record<string, string | undefined>>;

/** Vrai si la variable vaut « 1 », faux si elle est absente ou vide ; toute autre valeur est une erreur. */
export function composantExige(variable: Variable, env: Environnement = process.env): boolean {
  const valeur = env[variable];
  if (valeur === undefined || valeur === '') return false;
  if (valeur === '1') return true;
  throw new Error(`${variable} vaut « 1 » ou est absente (reçu ${JSON.stringify(valeur.slice(0, 40))}) : exigence illisible, rien n'est ignoré en silence.`);
}

function exiger(variable: Variable, composant: string, present: boolean, detail: string, env: Environnement): boolean {
  if (present || !composantExige(variable, env)) return present;
  throw new Error(`${variable}=1 : ${composant} exigé par la recette mais absent ou incomplet sur ce poste (${detail}). L'essai échoue au lieu de s'ignorer : l'étape qui a préparé le composant a réussi, son absence ici est un défaut.`);
}

/** Garde des essais LibreOffice : `present` tel quel sans exigence ; exigé et absent : erreur. `detail` dit ce qui a été constaté. */
export function exigerLibreOffice(present: boolean, detail: string, env: Environnement = process.env): boolean {
  return exiger(EXIGER_LIBREOFFICE, 'LibreOffice', present, detail, env);
}

/**
 * D-373 (essais unitaires sur le poste de rémis, Windows avec Office 2024 et sans LibreOffice) : sans LibreOffice, le produit
 * retient Word, Excel et PowerPoint du poste (D-341), désignés par un chemin `office:<powershell>`. Les essais « LibreOffice
 * réel » ne visent que LibreOffice : ce chemin ne compte pas comme LibreOffice présent.
 */
export function estLibreOffice(path: string | null | undefined): path is string {
  return !!path && !path.startsWith('office:');
}

/** Garde des essais du composant OneNote WebAssembly : même règle que `exigerLibreOffice`. */
export function exigerComposantOne(present: boolean, detail: string, env: Environnement = process.env): boolean {
  return exiger(EXIGER_ONE_WASM, 'le composant OneNote WebAssembly (build/one/win32-x64)', present, detail, env);
}

/** Garde des essais du lecteur OneNote natif Linux x64 (build/one/linux-x64, Bubblewrap) : même règle que `exigerLibreOffice`. */
export function exigerLecteurOne(present: boolean, detail: string, env: Environnement = process.env): boolean {
  return exiger(EXIGER_ONE, 'le lecteur OneNote natif (build/one/linux-x64, Bubblewrap)', present, detail, env);
}

/** Motif commun des essais OneNote ignorés quand le lecteur n'est pas préparé. */
export const MOTIF_LECTEUR_ONE = 'lecteur OneNote facultatif non préparé sur ce poste (Rust 1.90.0 et Bubblewrap : node scripts/one/build.mjs, voir docs/formats/COMPOSANTS_FACULTATIFS.md)';

/**
 * Lecteur OneNote natif préparé sur ce poste (Linux x64) : `manifest.json` et `project-os-one` là où le produit le cherche
 * hors paquet (`PROJECT_OS_ONE_DIR`, sinon `build/one/linux-x64` du dossier courant, `src/backend/modules/documents/one.ts`).
 * Préparé, ses essais tournent (et échouent s'il est inutilisable, par exemple sans Bubblewrap) ; non préparé, ils
 * s'ignorent avec `MOTIF_LECTEUR_ONE`, sauf sous `PROJECT_OS_REQUIRE_ONE=1` (erreur).
 */
export function lecteurOnePret(env: Environnement = process.env): boolean {
  const dossier = env.PROJECT_OS_ONE_DIR ? resolve(env.PROJECT_OS_ONE_DIR) : join(process.cwd(), 'build', 'one', 'linux-x64');
  const present = existsSync(join(dossier, 'manifest.json')) && existsSync(join(dossier, 'project-os-one'));
  return exigerLecteurOne(present, `manifest.json ou project-os-one absent de ${dossier}`, env);
}
