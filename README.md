# Project OS Desktop — référentiel de conception

Ce dépôt neuf rassemble le contexte nécessaire pour concevoir et développer le futur logiciel desktop de gestion de projets. Il ne contient **pas encore de code applicatif**. Il ne reprend pas automatiquement le code de l'application actuelle de la DSI.

## Point de départ

Le produit visé est un logiciel de projet tout-en-un, installable sur un PC et utilisable localement sans serveur obligatoire. Il fournit des méthodes prêtes à l'emploi pour démarrer vite, et un Studio permettant de définir ses propres données, formulaires, workflows, règles et modèles documentaires. Planning, Kanban, risques, budget, documents, réunions et décisions partagent un même contexte projet. Les extensions et l'IA sont facultatives.

## À lire dans cet ordre

1. [Vision produit](docs/PRODUCT_VISION.md) — problème, utilisateurs, principes et parcours.
2. [Décisions et statut](docs/DECISIONS.md) — choix confirmés, propositions et éléments à arbitrer.
3. [Catalogue des cas d'usage](docs/USE_CASES.md) — UC-01 à UC-42 et critères de vérification.
4. [Garde-fous d'architecture](docs/ARCHITECTURE_GUARDRAILS.md) — invariants et frontières du système.
5. [Stratégie de réalisation](docs/DELIVERY_PLAN.md) — dépendances, travail parallèle et qualité.
6. [Exécution Cloud avec Claude](docs/CLAUDE_CLOUD.md) — lancement et coordination des sessions.

Les consignes toujours applicables aux agents sont dans [CLAUDE.md](CLAUDE.md).

## Statut des informations

Ce référentiel synthétise les choix exprimés dans les échanges de septembre 2026. Il distingue les décisions de produit des exemples et des pistes techniques. Les détails du logiciel actuel, les modèles officiels Exempleville, les licences et les choix de stack doivent être vérifiés sur leurs sources avant toute migration ou intégration. Une ancienne mention dans une conversation ou une archive ne rétablit pas une décision abandonnée.

## Premier résultat attendu

Avant de répartir le codage entre plusieurs sessions, obtenir une application lançable et une première tranche complète : créer un espace local, choisir une méthode simple, créer un projet, créer une action, la consulter dans plusieurs vues, fermer puis rouvrir le logiciel sans perdre les données. Le reste du catalogue demeure la cible globale et se développe par tranches vérifiables.

