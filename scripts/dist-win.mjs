// Construit l'installateur Windows (NSIS, par utilisateur, sans droits administrateur).
// Sous Windows : aucun prérequis supplémentaire. Sous Linux (sessions Cloud) : Wine 32 et 64 bits est
// nécessaire pour générer le désinstalleur NSIS — voir scripts/cloud/install-wine.sh.
// La séquence (`distWin`) reçoit ses effets en paramètres : son ordre est tenu par un test sans construction
// (`tests/unit/dist-dossier-perime.test.ts`, MC26-COORD-P-13, PKG-1). Elle ne s'exécute que si ce fichier est le point d'entrée.
// L'installateur de la version courante (release/Project-OS-Setup-<version>.exe et son .blockmap) est retiré avant
// electron-builder, puis à toute sortie non nulle après son début (échec, exception ou paquet refusé) : une fois
// electron-builder lancé, il ne reste que s'il a été inspecté et accepté (PKG-1). Échec fermé (issue #8, portage à la
// main de la PR #14) : une exception d'un effet, un résultat sans statut 0 franc (erreur, signal) ou une version de
// package.json inutilisable comme nom de fichier ne valent jamais acceptation ; un retrait qui résiste (installateur
// verrouillé par l'antivirus) n'empêche pas de tenter l'autre fichier, bloque electron-builder s'il a lieu avant, et
// n'est jamais annoncé comme réussi (« ne pas diffuser »).
// L'intérieur de l'installateur est relu ensuite (`check-installer.mjs`, RGL-06) : un module non déclaré le fait retirer.
// La liste des composants livrés (EFC-06, audit du 21/12/2026) est copiée du paquet accepté à côté de l'installateur
// (release/Project-OS-Setup-<version>.cdx.json) ; elle suit son sort : sans elle, l'installateur est retiré aussi.
import { spawnSync } from 'node:child_process';
import { copyFileSync, readFileSync, rmSync } from 'node:fs';
import { isCompleteBuild, isEntryPoint, isRecetteBuild } from './check-package.mjs';
import { COMPONENTS_FILE } from './composants-livres.mjs';
import { DISTRIBUTED_VERSIONS } from './distributed-versions.mjs';
import { CERT_VARIABLE, certificateOf, signingArgs } from './signature-windows.mjs';

export const UNPACKED = 'release/win-unpacked';

/**
 * Forme admise d'une version (SemVer, au plus 160 caractères) : elle entre dans le nom des fichiers retirés de
 * release/ ; une barre, un « .. », une espace ou un saut de ligne n'y entrent jamais (issue #8).
 */
const VERSION = /^(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)(?:-[0-9A-Za-z-]+(?:\.[0-9A-Za-z-]+)*)?(?:\+[0-9A-Za-z-]+(?:\.[0-9A-Za-z-]+)*)?$/;

/** Succès franc d'un processus lancé : statut 0, sans erreur de lancement ni signal (issue #8). */
const passed = (result) => result?.status === 0 && result.error == null && result.signal == null;
/**
 * Code de sortie d'un échec : statut entier positif rendu tel quel — un plantage sous Windows (code NTSTATUS, par
 * exemple 0xC0000005) doit rester lisible dans le journal de la recette ; 1 sinon (interrompu, non lancé, indéfini).
 */
const failureCode = (result) => (Number.isInteger(result?.status) && result.status > 0 ? result.status : 1);
/** Texte d'une exception, gardé dans les messages : code système, chemin (diagnostic d'un verrou EBUSY ou EPERM). */
const detail = (e) => (e instanceof Error ? e.message : String(e));
/** Cause d'un échec d'electron-builder, pour le message. */
const cause = (result) => {
  if (result?.error != null) return `processus interrompu ou non lancé : ${detail(result.error)}`;
  if (result?.signal != null) return `processus interrompu ou non lancé : signal ${result.signal}`;
  return Number.isInteger(result?.status) ? `code ${result.status}` : 'processus interrompu ou non lancé';
};

/**
 * Séquence de `npm run dist:win` ; rend le code de sortie.
 * @param {{
 *   run: (cmd: string, args: string[], env?: NodeJS.ProcessEnv) => { status: number | null, error?: unknown, signal?: string | null },
 *   probe: (cmd: string, args: string[]) => { status: number | null, error?: unknown, signal?: string | null },
 *   rm: typeof rmSync,
 *   copy: (from: string, to: string) => void,
 *   readFile: (path: string) => string,
 *   error: (message: string) => void,
 *   platform: NodeJS.Platform,
 *   env: NodeJS.ProcessEnv,
 * }} fx effets et environnement
 */
export function distWin({ run, probe, rm, copy, readFile, error, platform, env: baseEnv }) {
  // Version lue et contrôlée avant toute construction ou suppression : elle forme le nom des fichiers retirés (issue #8).
  let version;
  try {
    ({ version } = JSON.parse(readFile('package.json')));
  } catch (e) {
    error(`package.json illisible (${detail(e)}) : aucun fichier supprimé, construction NSIS refusée.`);
    return 1;
  }
  if (typeof version !== 'string' || version.length > 160 || !VERSION.test(version)) {
    error(`Version de paquet invalide (${String(JSON.stringify(version)).slice(0, 200)}) : aucun fichier supprimé, construction NSIS refusée.`);
    return 1;
  }
  // Version déjà remise : refus avant toute construction (MC38-K36-6) — monter la version de package.json d'abord.
  if (DISTRIBUTED_VERSIONS.includes(version)) {
    error(`Version ${version} déjà remise sous forme d'installateur : montez la version (package.json) avant de construire.`);
    return 1;
  }
  // Certificat de signature (D-1125) : lu avant toute construction ; sans lui, l'installateur n'est pas signé (cas actuel).
  let certificate;
  try {
    certificate = certificateOf(baseEnv[CERT_VARIABLE]);
  } catch (e) {
    error(`${CERT_VARIABLE} : ${detail(e)} Aucun installateur construit.`);
    return 1;
  }
  if (certificate && platform !== 'win32') {
    error('Signer l’installateur demande Windows, sur le poste où le certificat est disponible : aucun installateur construit.');
    return 1;
  }
  let r;
  try {
    r = run('node', ['scripts/build.mjs']);
  } catch (e) {
    error(`Construction de l’application interrompue par une exception (${detail(e)}) : aucun installateur construit.`);
    return 1;
  }
  if (!passed(r)) return failureCode(r);

  // Installateur complet (D-334, `POS_DIST_COMPLET=1`) : nom distinct, pour ne jamais le confondre avec le léger.
  const variant = isCompleteBuild(baseEnv) ? '-complet' : '';
  const componentsCopy = `release/Project-OS-Setup-${version}${variant}.cdx.json`;
  const installer = [`release/Project-OS-Setup-${version}${variant}.exe`, `release/Project-OS-Setup-${version}${variant}.exe.blockmap`, componentsCopy];
  // Chaque fichier est tenté, même si le précédent résiste (un .exe verrouillé ne doit pas empêcher de retirer son
  // .blockmap) ; chaque refus est signalé avec son exception. Rend `true` si les deux retraits ont réussi (issue #8).
  const removeInstaller = () => {
    let complete = true;
    for (const f of installer) {
      try {
        rm(f, { force: true });
      } catch (e) {
        complete = false;
        error(`Retrait impossible de ${f} : ${detail(e)}`);
      }
    }
    return complete;
  };

  // Sorties d'une construction précédente supprimées avant electron-builder : le contrôle lit le dossier dépaqueté de cette
  // construction (MC26-COORD-P-3), et l'installateur trouvé ensuite dans release/ est celui de cette construction (PKG-1).
  // Un retrait qui résiste refuse electron-builder : un reste d'une construction précédente ne doit jamais passer pour le
  // produit de celle-ci ; le dossier et les deux fichiers sont tous tentés avant le refus (issue #8).
  let unpackedRemoved = true;
  try {
    rm(UNPACKED, { recursive: true, force: true });
  } catch (e) {
    unpackedRemoved = false;
    error(`Retrait impossible de ${UNPACKED} : ${detail(e)}`);
  }
  const previousRemoved = removeInstaller();
  if (!unpackedRemoved || !previousRemoved) {
    error('Nettoyage incomplet des sorties précédentes : construction NSIS refusée ; ne pas diffuser les fichiers résiduels de release/.');
    return 1;
  }

  const env = { ...baseEnv };
  let cmd = 'npx';
  let args = ['electron-builder', '--win', 'nsis', '--publish', 'never'];
  // Paquet de recette (SEC-02, `POS_DIST_RECETTE=1`, jamais diffusé) : débogueur de Node gardé pour Playwright
  // (parcours sur l'application installée) ; RunAsNode reste coupé. L'inspection attend alors ce seul écart.
  if (isRecetteBuild(env)) args.push('-c.electronFuses.enableNodeCliInspectArguments=true');
  if (variant) args.push('-c.nsis.artifactName=Project-OS-Setup-${version}-complet.${ext}');
  args.push(...signingArgs(certificate));
  if (platform !== 'win32') {
    let wine;
    try {
      wine = probe('wine', ['--version']);
    } catch (e) {
      error(`Vérification de Wine interrompue par une exception (${detail(e)}) : electron-builder non lancé.`);
      return 1;
    }
    if (!passed(wine)) {
      error('Wine est introuvable : exécutez « sudo bash scripts/cloud/install-wine.sh » (Linux) ou construisez sous Windows.');
      return 1;
    }
    env.USE_SYSTEM_WINE = 'true';
    env.WINEDEBUG = '-all';
    if (!env.DISPLAY) {
      cmd = 'xvfb-run';
      args = ['-a', 'npx', ...args];
    }
  }

  // electron-builder puis inspection : seul un succès franc des deux accepte l'installateur. Toute autre issue (échec,
  // exception du lancement, résultat douteux, paquet refusé) le retire avant le message, qui ne l'annonce retiré que si
  // les deux retraits ont réussi ; le code d'échec est gardé même si le nettoyage reste incomplet (issue #8).
  let code = 1;
  let reason;
  let uninspected = ` ; ${installer[0]} et son .blockmap, s’ils ont été écrits, ne sont pas conservés car ils n’ont pas été inspectés`;
  let launching = 'le lancement d’electron-builder';
  try {
    r = run(cmd, args, env);
    if (!passed(r)) {
      // electron-builder peut écrire l'installateur puis échouer (ex. : écriture de latest.yml) : non inspecté, il est retiré (PKG-1).
      code = failureCode(r);
      reason = `electron-builder a échoué (${cause(r)})`;
    } else {
      // Inspection du paquet construit (MC25-L-1) : aucun fichier d'essai, racine de app.asar conforme. Paquet refusé :
      // l'installateur produit est retiré, pour qu'il ne soit jamais diffusé (MC26-COORD-P-6).
      launching = 'le lancement de l’inspection';
      r = run('node', ['scripts/check-package.mjs', UNPACKED]);
      uninspected = '';
      reason = 'le paquet a été refusé par l’inspection';
      if (passed(r)) {
        launching = 'le lancement du contrôle de l’installateur';
        r = run('node', ['scripts/check-installer.mjs', installer[0]]);
        reason = 'son contenu a été refusé (module non déclaré, ou fichier illisible)';
      }
      if (passed(r)) {
        launching = 'la copie de la liste des composants';
        copy(`${UNPACKED}/resources/${COMPONENTS_FILE}`, componentsCopy);
        return 0;
      }
      code = failureCode(r);
    }
  } catch (e) {
    // Exception synchrone du lancement (argument refusé par spawnSync…) : un échec, jamais une acceptation.
    reason = `${launching} a levé une exception (${detail(e)})`;
  }
  if (removeInstaller()) error(`Installateur retiré : ${reason}${uninspected}.`);
  else error(`Nettoyage incomplet : ${reason} ; ${installer[0]} ou son .blockmap n’a pas pu être retiré : installateur non accepté, ne pas diffuser les fichiers résiduels.`);
  return code;
}

if (isEntryPoint(import.meta.url)) {
  const run = (cmd, args, env = process.env) => spawnSync(cmd, args, { stdio: 'inherit', env, shell: process.platform === 'win32' });
  process.exit(
    distWin({
      run,
      probe: (cmd, args) => spawnSync(cmd, args, { encoding: 'utf8' }),
      rm: rmSync,
      copy: copyFileSync,
      readFile: (path) => readFileSync(path, 'utf8'),
      error: (message) => console.error(message),
      platform: process.platform,
      env: process.env,
    }),
  );
}
