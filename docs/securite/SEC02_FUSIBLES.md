# Fusibles Electron fermés (SEC-02)

Constat d'audit du 2026-12-11 (SEC-02, P1) : `RunAsNode` et `EnableNodeCliInspectArguments` étaient actifs dans
l'exécutable installé. N'importe quel programme du poste pouvait donc se servir de « Project OS » comme interpréteur Node
(`ELECTRON_RUN_AS_NODE=1`) ou s'attacher au processus principal par `--inspect` (coffre déverrouillé, jetons).

## Correction (2026-12-11)

- `electron-builder.yml` : `runAsNode: false`, `enableNodeCliInspectArguments: false`,
  `enableEmbeddedAsarIntegrityValidation: true` (Windows : ressource INTEGRITY écrite par electron-builder ; sans effet
  sous Linux), `enableNodeOptionsEnvironmentVariable: false` et `onlyLoadAppFromAsar: true` inchangés.
- Les trois processus séparés qui reposaient sur `ELECTRON_RUN_AS_NODE` passent par un hôte injecté
  (`src/backend/util/node-process.ts`) : `utilityProcess.fork` dans l'application (`src/main/node-process-host.ts`),
  `child_process.fork` sous Node (essais) :
  - transcription locale (`stt-worker`) ;
  - export XLSB (SheetJS) ;
  - lecteur ONE en WebAssembly (Windows) ; son entrée passe par un fichier privé (`input.bin`), un processus utilitaire
    n'ayant pas d'entrée standard.
- Amorce `src/main/node-entry.ts` : un processus utilitaire ne s'arrête pas de lui-même quand son programme a fini
  (relevé : processus toujours vivant 5 s après la fin, aucun `beforeExit`) ; l'amorce charge le module puis termine le
  processus quand il ne reste plus de travail en cours.
- Contrôle au paquetage (`scripts/check-package.mjs`, `EXPECTED_FUSES`) ; paquet de recette (`POS_DIST_RECETTE=1`,
  jamais diffusé) : seul le débogueur reste actif, pour que Playwright lance l'application installée
  (`scripts/windows/verifier-windows.ps1` construit ce paquet).

## Limite acceptée

Un processus utilitaire d'Electron reçoit `execArgv` mais n'applique pas les options de Node (essai du 2026-12-11 sur
Electron 44.10.2 : `process.execArgv` contient `--permission`, mais `process.permission` est absent, la lecture de
`/etc/hostname` réussit et la limite de mémoire n'est pas appliquée). Dans l'application, le confinement de l'export
XLSB et du lecteur ONE repose donc sur : processus séparé, dossier de travail privé, environnement fixé, délai et sorties
bornés ; pour le lecteur ONE, en plus, aucun import du module WebAssembly (il ne peut rien appeler hors de sa mémoire) et
le plafond de mémoire écrit dans le module. Le modèle de permissions de Node reste appliqué sous Node (essais). Le
compromis est assumé : la faille fermée (exécutable détournable par tout programme du poste) est plus grave que la
couche de défense perdue sur deux convertisseurs dont le code est épinglé par empreinte.

## Vérification exécutée (Linux, 2026-12-11)

- `electron-builder --linux dir` puis `@electron/fuses read` : RunAsNode Disabled, EnableNodeCliInspectArguments
  Disabled, EnableEmbeddedAsarIntegrityValidation Enabled, OnlyLoadAppFromAsar Enabled ; `inspectFuses` : aucun écart.
- `ELECTRON_RUN_AS_NODE=1 ./project-os-desktop -e "…writeFileSync('/tmp/prep/pwned')…"` : aucun fichier écrit
  (l'application démarre normalement, le code n'est pas exécuté).
- `./project-os-desktop --inspect=9339` : port 9339 fermé.
- Paquet de recette (copie, débogueur rouvert) lancé par Playwright : e2e `documents-xlsb` (export réel), `documents-one`,
  `correcteur-hors-ligne` verts.
- Sources : e2e `documents-xlsb`, `documents-one`, `c2-transcription`, `local-stt`, `mandat-rd-4g-partielle`,
  `fin-b2-transcription-locale`, `formats` verts ; lecteur ONE WebAssembly lancé par `utilityProcess` (capacités et
  lecture d'un fichier fictif) : codes 0 et 2 attendus.

## Non vérifié

- Windows (recette sur poste réel) : intégrité de `app.asar`, transcription avec le vrai moteur (modèles non
  téléchargeables dans cette session : Hugging Face hors des hôtes permis), lecteur ONE dans l'application installée.
