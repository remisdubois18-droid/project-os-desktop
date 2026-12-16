# Project OS — travail local avec Devin

## Point de départ

Le dossier est un clone complet de `remisdubois18-droid/project-os-desktop`.
La branche locale préparée est `devin/preparation-locale`, créée depuis
`origin/claude/cool-curie-c6snmd` au commit `fdf2c1a48d722d413906f4acb9329e3b8a8b67d7`.
`main` ne contient que neuf documents de conception. Ne repartez pas de `main` pour développer l'application.
Les autres branches et leur historique sont présents ; une fonction peut exister sur une branche non intégrée.

## Instructions et objectif

Lire `CLAUDE.md` puis `docs/DEVIN_LOCAL.md`. Les règles métier et d'architecture existantes restent applicables.
Cette préparation concerne le poste de développement et le lancement local ; elle n'ajoute aucune fonction métier.
Avant un développement ou une décision d'architecture, lire les documents demandés dans `CLAUDE.md`.
Avant une nouvelle mission fonctionnelle ou une intégration, examiner `main` et les PR ouvertes (le registre des
responsabilités et sa procédure sont archivés depuis le 2026-12-15, voir `README.md`).
Ne fusionner aucune branche automatiquement au seul motif qu'elle contient davantage de fichiers ou de commits.

## Environnement Windows

- Node.js 22.13 minimum, Node.js 24.21.0 utilisé pendant la préparation ; npm 11.19.0.
- Utiliser `npm.cmd` dans PowerShell pour éviter les restrictions d'exécution de `npm.ps1`.
- `DEVIN-PREPARER.cmd` : dépendances exactes, moteur Electron puis construction.
- `DEVIN-LANCER.cmd` : construction et lancement avec un profil et des espaces isolés dans `.git/devin-local/`.
- `DEVIN-VERIFIER.cmd` : suite complète existante (`npm run verify`).
- Electron 44 nécessite ici `node node_modules/electron/install.js` après `npm ci`.
- Certains tests HTTPS nécessitent OpenSSL ; le lanceur ajoute les outils de Git for Windows au PATH de sa session si nécessaire.
- Un `npm.cmd run verify` lancé directement (hors `DEVIN-VERIFIER.cmd`) exige le même environnement que le lanceur : sur ce poste
  `$env:PATH = "D:\Git\usr\bin;$env:PATH"` (`openssl`, `unzip`) et `Remove-Item Env:ELECTRON_RUN_AS_NODE` (hérité d'un processus
  Electron, il empêche le démarrage de l'application). Sans cela, trois essais échouent (`spawnSync openssl/unzip ENOENT`) et les e2e
  ne sont pas joués : échec d'environnement, pas du produit.
- Ne pas réinstaller les dépendances pendant un test, un build ou une application ouverte dans ce clone : Windows peut verrouiller des fichiers natifs.

Les profils et espaces créés par le lanceur sont des données de développement locales, exclues de Git.
Ne jamais utiliser les espaces personnels du propriétaire pour les tests ; ne pas supprimer `.git/devin-local/espaces`.

## Relance automatique (hook Stop)

Un hook Devin CLI `Stop` (`.devin/hooks.v1.json` → `.devin/hooks/relance.mjs`) relance la session quand Devin s'arrête.
Il lit `docs/coordination/FILE_ATTENTE.md` (archivé le 2026-12-15 avec `docs/coordination/` : sans ce fichier, aucune relance) : `- [ ]` = lot en attente, `- [x]` = fait, `- [!]` = bloqué (décision humaine requise).
La relance est limitée à 5 passages par session (env `DEVIN_RELANCE_MAX`), compteur dans `.git/devin-local/relance/<session_id>.count`.
Elle s'interrompt aussi dès qu'une ligne `- [!]` existe, ou si le fichier `.git/devin-local/relance/STOP` existe (coupe-circuit manuel).
Avant d'ouvrir un lot : consigner le lot clos dans `SUIVI_LOCAL.md` et cocher sa ligne `- [x]`.

## Restitution

Exécuter réellement les vérifications et distinguer les tests réussis, échoués, ignorés et non exécutés.
Ne pas masquer un échec en retirant un test ou en désactivant une protection.
La réussite de la construction ou du parcours de base ne vaut pas validation de tous les UC.
Conserver un rapport local des commandes, résultats, corrections et limites.
Ne pas publier sur GitHub, remplacer une installation existante, ou créer une tâche planifiée sans demande explicite.
