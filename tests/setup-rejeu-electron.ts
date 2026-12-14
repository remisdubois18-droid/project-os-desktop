/**
 * Montage propre au rejeu de la recette Windows sous le Node d'Electron (étape « Read-only removals under Electron's
 * Node » de `.github/workflows/recette-windows.yml`, docs/chantiers/CORR-WIN-RETRAITS.md). `vitest.config.mts` ne le
 * charge que si cette étape pose `POS_TEST_REJEU_ELECTRON=1` : jamais dans la suite ordinaire, jamais dans le produit.
 *
 * Pourquoi : sous `ELECTRON_RUN_AS_NODE=1`, Electron ne pose pas `process.defaultApp` (il ne le pose que pour un
 * lancement `electron <chemin>`). `appIsPackaged()` (`src/backend/app/packaged.ts`) rend donc vrai : le produit se croit
 * installé et refuse, à bon droit (CH-79, SEC-A-2), les aiguillages des essais — composant Access de `build/access` ou de
 * PROJECT_OS_ACCESS_DIR (il le cherche dans les ressources d'Electron), convertisseur simulé de PROJECT_OS_CONVERTER.
 * Les essais du lecteur Access, de l'export de modèle (B1) et des conversions (M3) ne pouvaient pas y être rejoués.
 *
 * Effet, et rien d'autre : `process.defaultApp = true` dans le processus de l'essai, la valeur qu'Electron pose pour un
 * lancement de développement (application lancée sur le dépôt, essais de bout en bout). Le produit s'y comporte comme
 * dans cette application, Node d'Electron (libc++) compris. Ni le produit, ni `appIsPackaged`, ni aucune variable
 * d'environnement ne sont modifiés ; la règle du mode installé reste éprouvée par `tests/unit/packaged-env.test.ts`. Les
 * processus fils des essais (convertisseur simulé, passerelle XLSB, Java) ne lisent pas `appIsPackaged`.
 * Hors de portée de ce rejeu : la résolution des composants installés (ressources de l'application), éprouvée par le job
 * « Installateur ».
 *
 * Refus explicites, avant tout essai (jamais un rejeu qui paraîtrait prouver sans le pouvoir) : montage chargé sans la
 * variable, ou hors du Node d'Electron (`process.versions.electron` absent, ou ELECTRON_RUN_AS_NODE différent de 1).
 */
import { fork } from 'node:child_process';
import { EventEmitter } from 'node:events';
import { appIsPackaged } from '../src/backend/app/packaged';
import { registerNodeProcessHost, type NodeChild } from '../src/backend/util/node-process';

const VARIABLE = 'POS_TEST_REJEU_ELECTRON';

if (process.env[VARIABLE] !== '1') {
  throw new Error(`Montage du rejeu sous le Node d’Electron chargé sans ${VARIABLE}=1 : il n’appartient qu’à l’étape de la recette Windows qui pose cette variable.`);
}
if (!process.versions.electron || process.env.ELECTRON_RUN_AS_NODE !== '1') {
  throw new Error(
    `${VARIABLE}=1 hors du Node d’Electron (process.versions.electron : ${process.versions.electron ?? 'absent'} ; ELECTRON_RUN_AS_NODE : ${process.env.ELECTRON_RUN_AS_NODE ?? 'absent'}) : ce rejeu ne prouverait rien. Lancez Vitest par le binaire d’Electron avec ELECTRON_RUN_AS_NODE=1.`,
  );
}
(process as NodeJS.Process & { defaultApp?: boolean }).defaultApp = true;
// Le montage n'a de sens que tant que le produit lit cette valeur : sinon, échec ici plutôt qu'essais refusés plus loin.
if (appIsPackaged()) throw new Error('Montage du rejeu : process.defaultApp posé, mais appIsPackaged() rend encore vrai (règle du produit changée ?).');

// Processus fils des essais (passerelle XLSB, lecteur ONE…) : depuis SEC-02, le produit refuse `child_process.fork` sous
// Electron (il exigerait ELECTRON_RUN_AS_NODE, donc le fusible RunAsNode, coupé dans l'application, qui passe par
// `utilityProcess`). Ce rejeu ne vise que les retraits du processus principal (Node d'Electron, libc++) : les fils y sont
// lancés par le binaire d'Electron des dépendances de développement (fusibles d'origine), avec ELECTRON_RUN_AS_NODE=1, par un
// hôte propre au rejeu installé comme le serait celui de l'application. Le produit installé n'en sait rien (job « Installateur »).
registerNodeProcessHost({
  fork(modulePath, args, options) {
    const child = fork(modulePath, [...args], {
      cwd: options.cwd,
      env: { ...options.env, ELECTRON_RUN_AS_NODE: '1' },
      execArgv: [...(options.execArgv ?? [])],
      stdio: ['ignore', 'pipe', 'pipe', 'ipc'],
    });
    const events = new EventEmitter() as EventEmitter & NodeChild;
    let ended = false;
    child.on('error', (e) => events.emit('error', e));
    child.on('close', (code) => {
      if (ended) return;
      ended = true;
      events.emit('exit', code);
    });
    return Object.assign(events, {
      stdout: child.stdout!,
      stderr: child.stderr!,
      pid: child.pid,
      kill: () => {
        if (child.exitCode === null && child.signalCode === null) child.kill();
      },
    });
  },
});
