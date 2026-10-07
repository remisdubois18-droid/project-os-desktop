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
Avant une nouvelle mission fonctionnelle ou une intégration, appliquer
`docs/chantiers/controle/PROCEDURE.md` et examiner les branches non intégrées.
Ne fusionner aucune branche automatiquement au seul motif qu'elle contient davantage de fichiers ou de commits.

## Environnement Windows

- Node.js 22.13 minimum, Node.js 24.21.0 utilisé pendant la préparation ; npm 11.19.0.
- Utiliser `npm.cmd` dans PowerShell pour éviter les restrictions d'exécution de `npm.ps1`.
- `DEVIN-PREPARER.cmd` : dépendances exactes, moteur Electron puis construction.
- `DEVIN-LANCER.cmd` : construction et lancement avec un profil et des espaces isolés dans `.git/devin-local/`.
- `DEVIN-VERIFIER.cmd` : suite complète existante (`npm run verify`).
- Electron 44 nécessite ici `node node_modules/electron/install.js` après `npm ci`.
- Certains tests HTTPS nécessitent OpenSSL ; le lanceur ajoute les outils de Git for Windows au PATH de sa session si nécessaire.
- Ne pas réinstaller les dépendances pendant un test, un build ou une application ouverte dans ce clone : Windows peut verrouiller des fichiers natifs.

Les profils et espaces créés par le lanceur sont des données de développement locales, exclues de Git.
Ne jamais utiliser les espaces personnels du propriétaire pour les tests ; ne pas supprimer `.git/devin-local/espaces`.

## Restitution

Exécuter réellement les vérifications et distinguer les tests réussis, échoués, ignorés et non exécutés.
Ne pas masquer un échec en retirant un test ou en désactivant une protection.
La réussite de la construction ou du parcours de base ne vaut pas validation de tous les UC.
Conserver un rapport local des commandes, résultats, corrections et limites.
Ne pas publier sur GitHub, remplacer une installation existante, ou créer une tâche planifiée sans demande explicite.
