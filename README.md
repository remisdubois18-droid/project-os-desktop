# Project OS Desktop — référentiel de conception

Corrections locales de l’audit du candidat `6d2fb072` intégrées le **13 octobre 2026** :
qualification composée Linux sur `88be8801` (4141 tests backend et 136 parcours Electron réussis ; 34 et 2 ignorés),
contre-revue indépendante favorable. Access MDB/ACCDB, agenda ICS entrant manuel
et lecteur ODB limité à Debian 13 amd64 sont intégrés ; les lecteurs facultatifs
annoncent leur disponibilité réelle. Le paquet Linux est construit, inspecté et
testé avec import/annulation et persistance. Détails dans `docs/STATUS.md`.
La matrice conserve 115 opérations couvertes, cinq partielles et trois à faire
(ONE import/aperçu, XLSB export). ONE attend un moteur compatible avec la politique
de licence ; l’accès aux sources officielles SheetJS reste bloqué dans le cloud.
La recette Windows reste à faire et les extensions à code y restent désactivées.
Aucune publication ni validation globale des 42 UC n’est revendiquée.

Ce dépôt rassemble le contexte nécessaire pour concevoir et développer le futur logiciel desktop de gestion de projets. Il ne reprend pas automatiquement le code de l'application actuelle de la DSI.

## État au 2026-09-26

Le dépôt contient désormais le **code de la première tranche** (branche `claude/cool-curie-c6snmd`) : application
Electron lançable, espace de travail local persistant, méthodes « simple » et « vierge », projets, actions, décisions et
réunions en Liste, Kanban, Planning et Calendrier, workflow configurable avec blocages expliqués, historique en ajout
seul. Vérifiée par tests automatisés et parcours de bout en bout avec redémarrage réel sous Linux ; installateur Windows
construit, **exécution sur Windows à vérifier** ([procédure](docs/VERIFICATION_WINDOWS.md)). La stack est une
hypothèse de travail en attente de votre arbitrage ([ADR-0001](docs/ARCHITECTURE_DECISIONS.md)).

```bash
npm ci            # dépendances (Node.js ≥ 22.13)
npm run dev       # construire et lancer l'application
npm run verify    # types, frontières, tests, parcours de bout en bout
npm run dist:win  # installateur Windows (release/)
```

Suivi détaillé : [STATUS.md](docs/STATUS.md) · arbitrages attendus : [ANALYSE.md §5](docs/ANALYSE.md) ·
chantiers parallèles : [docs/chantiers](docs/chantiers/README.md).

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

Documents produits par la réalisation :

7. [Analyse des exigences et dépendances](docs/ANALYSE.md) — dépendances entre UC, découpage, arbitrages attendus.
8. [Architecture](docs/ARCHITECTURE.md) et [registre des décisions d'architecture](docs/ARCHITECTURE_DECISIONS.md).
9. [Contrats communs](docs/CONTRACTS.md) — modèle de données, persistance, méthodes, interfaces, critères de qualité.
10. [Développement](docs/DEVELOPMENT.md), [vérification sur Windows](docs/VERIFICATION_WINDOWS.md), [dépendances et licences](docs/DEPENDENCIES.md).
11. [Suivi UC → preuve](docs/STATUS.md) et [chantiers parallèles](docs/chantiers/README.md).

## Statut des informations

Ce référentiel synthétise les choix exprimés dans les échanges de septembre 2026. Il distingue les décisions de produit des exemples et des pistes techniques. Les détails du logiciel actuel, les modèles officiels Exempleville, les licences et les choix de stack doivent être vérifiés sur leurs sources avant toute migration ou intégration. Une ancienne mention dans une conversation ou une archive ne rétablit pas une décision abandonnée.

## Premier résultat attendu

Avant de répartir le codage entre plusieurs sessions, obtenir une application lançable et une première tranche complète : créer un espace local, choisir une méthode simple, créer un projet, créer une action, la consulter dans plusieurs vues, fermer puis rouvrir le logiciel sans perdre les données. Le reste du catalogue demeure la cible globale et se développe par tranches vérifiables.

