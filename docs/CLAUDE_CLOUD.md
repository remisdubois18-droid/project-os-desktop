# Utiliser ce dépôt avec Claude Code dans le Cloud

## Prérequis

- Dépôt GitHub accessible à Claude Code Cloud, avec ces documents sur la branche de référence.
- Accès au dépôt via le compte GitHub connecté à Claude et, pour Claude Code Projects, installation de la Claude GitHub App sur ce dépôt.
- Vérifier dans Claude Code Cloud que les outils nécessaires au build de la stack choisie sont disponibles. La stack n'est pas encore décidée.

Références officielles : [Projects](https://code.claude.com/docs/en/claude-projects), [sessions Cloud](https://code.claude.com/docs/en/claude-code-on-the-web).

## Voie recommandée si Projects est disponible

1. Dans `claude.ai/code` ou l'onglet Code de Claude Desktop, créer un **Project** associé à ce dépôt.
2. Ajouter aux instructions permanentes du Project : « Lis `CLAUDE.md` et les documents de `docs/` ; applique le registre des décisions ; ne présume pas que les 42 UC sont codés ; lance des sessions Cloud parallèles seulement après fixation des contrats ; rapporte les preuves. »
3. Envoyer la mission initiale ci-dessous dans la conversation du Project.
4. Faire d'abord une session de diagnostic et de contrats. Examiner son résultat avant de multiplier les sessions d'implémentation.
5. Lancer ensuite environ trois chantiers distincts ; les sessions Cloud travaillent chacune sur leur branche et peuvent continuer PC éteint.
6. Revoir les résultats, résoudre les dépendances et tester l'assemblage. Une branche ou PR n'est pas automatiquement une fonctionnalité terminée.

Projects est en déploiement progressif ; si l'option n'apparaît pas, démarrer des sessions Cloud séparées sur le même dépôt et conserver une session de coordination. Les sessions partagent alors le dépôt, mais leur coordination doit être pilotée explicitement.

## Mission initiale à envoyer au Project

> Lis `README.md`, `CLAUDE.md` et tous les documents de `docs/`. Ce dépôt neuf constitue le cahier des charges de Project OS Desktop ; il ne contient pas encore le code de l'application. Organise la conception et le développement de la cible UC-01 à UC-42 par tranches exécutables. Commence par vérifier les décisions confirmées, instruire les choix de stack sans en inventer, fixer les contrats communs et proposer la première tranche de valeur. Lance ensuite les travaux compatibles en parallèle dans des sessions Cloud distinctes, avec responsables, frontières de fichiers, critères de qualité et preuves. Continue le développement tant que les tâches sont autonomes. Rends visibles les points nécessitant mon arbitrage. Ne prétends jamais que le logiciel entier est réalisé avant démonstration et tests d'intégration.

## Continuité et quota

Les sessions Cloud continuent lorsque le PC est éteint **tant qu'une tâche est en cours**. Elles peuvent s'arrêter à la fin de leur tâche, sur une question, une limite d'usage ou un échec. Le travail parallèle augmente la consommation du forfait. Garder un suivi lisible des tâches terminées, en cours et en attente ; ne pas lancer 42 sessions d'un coup.

