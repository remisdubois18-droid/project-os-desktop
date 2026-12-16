# Project OS — dossier prêt pour Devin en local

Préparation du 7 octobre 2026.

## Dossier et branche

- Dossier : `C:\Users\Camille\Documents\devin\project-os-desktop`.
- Branche de travail : `devin/preparation-locale`.
- Base : `origin/claude/cool-curie-c6snmd`, commit `fdf2c1a48d722d413906f4acb9329e3b8a8b67d7`.
- Application : Project OS 0.8.0, Electron et React, données locales SQLite.

Le clone est complet. Ses 26 références distantes correspondent au dépôt GitHub contrôlé le 7 octobre.
Les branches et les 2 412 commits de leur historique sont présents.
`main` contient neuf documents de conception ; elle ne contient pas le code applicatif.
La branche de base contient 2 010 fichiers suivis, dont 538 fichiers sous `src/` et 514 sous `tests/`.
La préparation ne fusionne aucun chantier et ne modifie aucun fichier source métier.

## Utilisation immédiate

Les dépendances et le moteur Electron sont installés. Pour lancer l'application, double-cliquer sur
`DEVIN-LANCER.cmd` à la racine du dossier. Le lancement reconstruit le code avant d'ouvrir l'application.

Le lanceur utilise un profil et des espaces de développement séparés :

- `.git/devin-local/profil` : réglages de développement ;
- `.git/devin-local/espaces` : espaces de développement proposés par défaut ;
- `.git/devin-local/cache` : caches des outils.

Ces dossiers restent locaux et ne sont pas suivis par Git. Ne pas les supprimer comme s'ils étaient tous des caches :
`espaces` peut contenir du travail de développement persistant. Le lanceur n'empêche pas d'ouvrir manuellement
un espace ailleurs ; Devin doit utiliser uniquement ses espaces de test et de développement.
Si `PROJECT_OS_USER_DATA` ou `PROJECT_OS_WORKSPACES_DIR` est déjà défini dans le terminal, le lanceur respecte
le chemin explicitement choisi. Sinon, il utilise les chemins isolés ci-dessus.

## Commandes pour l'agent

Depuis la racine du projet, dans PowerShell :

```powershell
git status --short --branch
powershell.exe -NoProfile -ExecutionPolicy Bypass -File tools/devin-local.ps1 -Action Demarrage
```

Préparation reproductible après une nouvelle copie ou un changement de dépendances :

```powershell
powershell.exe -NoProfile -ExecutionPolicy Bypass -File tools/devin-local.ps1 -Action Preparation
```

Elle exécute `npm.cmd ci --no-audit --no-fund`, l'installateur du moteur Electron puis `npm.cmd run build`.
`npm ci` seul n'a pas installé l'exécutable Electron 44 dans l'environnement constaté ; le lanceur exécute donc
explicitement `node node_modules/electron/install.js`.

Le moteur de transcription local (R-34, sherpa-onnx + Whisper small int8) se prépare dans `build/engine/` — dossier
local non suivi — par `npm run fetch:local-stt` (archive officielle GitHub k2-fsa, empreintes sha256 épinglées dans
`scripts/fetch-local-stt.mjs`). Le VAD est un prérequis de `npm run dist:win` ; le modèle (≈ 358 Mio) ne sert qu'au
développement et aux essais du vrai moteur : l'installateur ne le contient plus, le poste le télécharge au premier
usage ou le copie depuis un dossier (D-334). `node scripts/fetch-local-stt.mjs --sans-modele` suffit pour l'installateur
léger (`npm run dist:win`) ; l'installateur complet (`npm run dist:win:complet`, modèle inclus) demande le modèle.
Ne pas préparer pendant que des tests, un build ou l'application du même clone utilisent `node_modules` :
Windows peut verrouiller les composants natifs. Fermer uniquement les processus de ce clone avant de recommencer.
Les lanceurs partagent un verrou local : une préparation, un démarrage et une vérification ne peuvent pas tourner
en même temps par ces lanceurs. Les commandes npm exécutées directement n'utilisent pas ce verrou.

Validation complète :

```powershell
powershell.exe -NoProfile -ExecutionPolicy Bypass -File tools/devin-local.ps1 -Action Verification
```

Elle exécute `npm.cmd run verify`, soit types, frontières d'architecture, contrôle statique des chevauchements,
tests unitaires/intégration puis construction et suite Electron de bout en bout.
Le lanceur ajoute OpenSSL fourni par Git for Windows au PATH de cette session si nécessaire.
Les changements du PATH et des autres variables restent limités au processus du lanceur.
Il ne modifie pas la politique d'exécution permanente de PowerShell.

Parcours de base seul, après un build réussi :

```powershell
node scripts/run-e2e.mjs tranche1 --workers=1 --max-failures=1
```

Utiliser `npm.cmd` dans PowerShell pour contourner les restrictions éventuelles de `npm.ps1`.
Node.js 22.13 minimum ; préparation vérifiée avec Node.js 24.21.0 et npm 11.19.0.

## Documents à lire

Commencer par `AGENTS.md`, `CLAUDE.md`, `README.md` et ce document.
Pour développer : lire les références produit et les garde-fous demandés dans `CLAUDE.md`, puis
`docs/DEVELOPMENT.md`, `docs/ARCHITECTURE.md`, `docs/CONTRACTS.md` et `docs/STATUS.md`.
Avant d'intégrer un chantier : `docs/chantiers/controle/PROCEDURE.md` et le registre des responsabilités.
Pour les parcours Windows complémentaires : `docs/RECETTE_WINDOWS_AGENT.md`,
`docs/RECETTE_WINDOWS_OUTILS.md` et `docs/VERIFICATION_WINDOWS.md`.
Ces documents contiennent aussi des missions anciennes de publication ou de recette nocturne : elles ne sont
pas une demande actuelle de créer une tâche planifiée, de pousser un rapport ou de remplacer une installation.

## Limites et reprise

La préparation du poste ne signifie pas que tous les UC-01 à UC-42 sont terminés.
Les résultats réellement observés sont consignés dans `docs/DEVIN_PREPARATION_RESULTATS.md`.
Les tests ignorés, les fonctions dépendant d'Office/LibreOffice, le matériel et les validations humaines
doivent être signalés explicitement.
Ne pas réimplémenter une fonction sans chercher d'abord sur les branches non intégrées.
Ne pas fusionner toutes les branches en masse, ni réinitialiser le clone pour masquer un problème.
Les fichiers ajoutés pour cette préparation restent non commités pour être examinés par Devin et le propriétaire.
