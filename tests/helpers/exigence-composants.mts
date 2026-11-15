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
 *
 * Variable absente ou vide : la présence est rendue telle quelle (l'essai s'ignore avec son motif, comme avant). Variable à
 * « 1 » et composant absent : erreur explicite, levée là où la garde est appelée (au chargement du fichier : le fichier
 * échoue ; dans un essai : l'essai échoue), jamais un essai ignoré. Toute autre valeur est refusée (une variable mal écrite
 * ne doit pas faire croire à une exigence). Aide sans dépendance (modules de Node seulement) : Vitest et Playwright la
 * chargent tels quels.
 */

export const EXIGER_LIBREOFFICE = 'PROJECT_OS_REQUIRE_LIBREOFFICE';
export const EXIGER_ONE_WASM = 'PROJECT_OS_REQUIRE_ONE_WASM';

type Variable = typeof EXIGER_LIBREOFFICE | typeof EXIGER_ONE_WASM;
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

/** Garde des essais du composant OneNote WebAssembly : même règle que `exigerLibreOffice`. */
export function exigerComposantOne(present: boolean, detail: string, env: Environnement = process.env): boolean {
  return exiger(EXIGER_ONE_WASM, 'le composant OneNote WebAssembly (build/one/win32-x64)', present, detail, env);
}
