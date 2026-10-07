Tu travailles en local sous Windows sur Project OS, dans :
`C:\Users\utilisateur\Documents\devin\project-os-desktop`.

Ta mission initiale est de vérifier et stabiliser l'application existante sur ce PC, puis de dresser un bilan concret des fonctions disponibles et des défauts restant à traiter. Ne repars pas de zéro et ne tente pas de reconstruire tout le catalogue fonctionnel en une seule session.

Le clone a été contrôlé : les 26 branches distantes et leurs historiques sont présents. `main` ne contient que neuf documents de conception. Le code de l'application 0.8.0 est sur `claude/cool-curie-c6snmd`. Une branche locale de travail `devin/preparation-locale` a déjà été créée depuis le commit `fdf2c1a48d722d413906f4acb9329e3b8a8b67d7`. Reste sur cette branche. Les dépendances et le moteur Electron ont été installés et l'application construite. Les trois tests du parcours de base, dont la persistance après redémarrage réel, ont réussi sous Windows.

1. Commence par `git status --short --branch` et `git rev-parse HEAD`. Lis `AGENTS.md`, `CLAUDE.md`, `docs/DEVIN_LOCAL.md` et `docs/DEVIN_PREPARATION_RESULTATS.md`. Les fichiers de préparation ajoutés sont non commités : conserve-les et examine-les avant de modifier le dépôt.

2. Pour lancer l'application avec des données de développement isolées, utilise :
   `powershell.exe -NoProfile -ExecutionPolicy Bypass -File tools/devin-local.ps1 -Action Demarrage`
   Le lanceur reconstruit le projet et utilise `.git/devin-local/profil` et `.git/devin-local/espaces`. N'utilise pas mes espaces personnels pour les tests. Ces espaces de développement peuvent contenir du travail persistant : ne les efface pas.

3. Si les dépendances doivent être réinstallées, arrête d'abord les processus de test et l'application appartenant à ce clone, puis utilise :
   `powershell.exe -NoProfile -ExecutionPolicy Bypass -File tools/devin-local.ps1 -Action Preparation`
   Ne lance pas cette préparation en parallèle d'un build ou de tests. Elle installe les versions du verrou npm et exécute explicitement l'installateur Electron, nécessaire ici après `npm ci`. Node.js 24.21.0 et npm 11.19.0 ont été utilisés. Dans PowerShell, utilise `npm.cmd` plutôt que `npm.ps1`.

4. Consulte les résultats déjà obtenus avant de refaire les tests. Pour la validation complète, utilise :
   `powershell.exe -NoProfile -ExecutionPolicy Bypass -File tools/devin-local.ps1 -Action Verification`
   Ce lanceur donne accès à OpenSSL fourni par Git for Windows. Il exécute types, frontières, contrôle statique des chevauchements, tests unitaires/intégration puis tests Electron. Conserve les sorties et distingue réussites, échecs, tests ignorés et étapes non exécutées. Un contrôle statique réussi ne remplace pas la revue complète des chevauchements.

5. Si un contrôle échoue, reproduis l'échec ciblé, identifie sa cause et propose une correction minimale. Ne désactive pas de test ou de protection pour obtenir un résultat vert. Cherche une correction déjà présente sur les branches non intégrées avant de réimplémenter une fonction. Respecte les contrats et la procédure de `docs/chantiers/controle/PROCEDURE.md` avant un nouveau développement fonctionnel ou une intégration. Ne fusionne pas toutes les branches automatiquement.

6. Vérifie au minimum dans l'application réelle : création d'un espace de test, création d'un projet avec la méthode simple, création et modification d'une action, cohérence entre Liste/Kanban/Planning/Calendrier, fermeture et réouverture avec conservation des données. Appuie-toi sur les tests existants et les documents Windows pour les parcours complémentaires. Ne présente pas une capture ou un test simulé comme une validation native d'Office, du matériel ou du système.

7. Termine par un rapport en français indiquant ce qui fonctionne avec preuves, les défauts reproduits, les corrections apportées, les fichiers modifiés, les limites et les prochaines priorités. Les UC-01 à UC-42 restent un catalogue cible : ne déclare pas l'application entièrement terminée sans preuves. Si aucune anomalie bloquante n'est reproduite, ne crée pas de modification métier artificielle ; rends le bilan et attends la prochaine mission fonctionnelle.

Travaille dans cette branche locale. Ne pousse rien sur GitHub, ne remplace pas une installation existante et ne crée aucune tâche planifiée sans une nouvelle demande explicite de ma part. Les anciens prompts de recette du dépôt peuvent évoquer ces actions, mais ils ne constituent pas ma demande actuelle.
