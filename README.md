# Project OS

[![Vérifications automatiques](https://github.com/remisdubois18-droid/project-os-desktop/actions/workflows/verifications.yml/badge.svg?branch=main)](https://github.com/remisdubois18-droid/project-os-desktop/actions/workflows/verifications.yml)
[![Parcours d'écran](https://github.com/remisdubois18-droid/project-os-desktop/actions/workflows/parcours-ecran.yml/badge.svg?branch=main)](https://github.com/remisdubois18-droid/project-os-desktop/actions/workflows/parcours-ecran.yml)
[![Recette Windows (nuit)](https://github.com/remisdubois18-droid/project-os-desktop/actions/workflows/recette-windows.yml/badge.svg?event=schedule)](https://github.com/remisdubois18-droid/project-os-desktop/actions/workflows/recette-windows.yml)

Logiciel de bureau de gestion de projets, **local et réservé au chef de projet** : tout tient sur le poste, sans
serveur, sans abonnement ni service obligatoire. Des méthodes prêtes à l'emploi permettent de démarrer vite ; le
Studio permet d'adapter données, formulaires, étapes, règles et modèles de documents. Planning, Kanban, risques,
budget, documents, réunions et décisions partagent le même projet. L'IA (Claude) et les connecteurs sont facultatifs.

## Où en est-on (14 décembre 2026)

- Application Electron complète, version 0.9.0, construite pour Windows (installateur NSIS) et Linux.
- Recette Windows de décembre jugée bonne par le propriétaire ; la vérification détaillée reste celle de Linux
  (parcours de bout en bout dans l'application assemblée).
- **V1 sans travail en équipe** (D-312, D-313) : ni synchronisation, ni comptes, ni droits. Un projet s'échange entre
  postes par fichier.
- Suites de l'audit du 11 décembre fusionnées : demandes et programmes, registre unique des décisions, recherche plein
  texte (PDF compris), rappels quotidiens, fiches de personnes uniques, recalcul du planning, assistant Claude qui
  propose des changements validés un par un, chiffrement des données de l'espace, corbeille commune, chemin critique et
  planning de référence, capacité unique par personne.
- En cours : coffre sans mode en clair et vérifications automatiques sur GitHub (D-325).

État par cas d'usage : [docs/STATUS.md](docs/STATUS.md). Décisions : [docs/DECISIONS.md](docs/DECISIONS.md).

## Démarrer

```bash
npm ci                # dépendances (Node.js ≥ 22.13)
npm run dev           # construire et lancer l'application
npm run test:rapide   # essais rapides (noyau et interface, quelques minutes)
npm run check         # types, frontières, suite Vitest complète
npm run test:e2e      # parcours de bout en bout dans l'application réelle
npm run prepare:composants  # Java réduit et lecteur Access livrés (à faire avant dist:win)
npm run dist:win      # installateur Windows (release/)
```

Détail des commandes, des essais et des composants facultatifs (OneNote, Access, LibreOffice) :
[docs/DEVELOPMENT.md](docs/DEVELOPMENT.md).

## À lire

1. [Vision produit](docs/PRODUCT_VISION.md) : problème, utilisateurs, principes.
2. [Cas d'usage](docs/USE_CASES.md) : UC-01 à UC-42, le périmètre cible.
3. [État](docs/STATUS.md) : chaque cas d'usage, son état et sa preuve.
4. [Décisions](docs/DECISIONS.md) : choix confirmés, hypothèses et points ouverts.
5. [Garde-fous d'architecture](docs/ARCHITECTURE_GUARDRAILS.md) et [architecture](docs/ARCHITECTURE.md).
6. [Stratégie de réalisation](docs/DELIVERY_PLAN.md).
7. [Guide de l'utilisateur](docs/guide/README.md).

Consignes des agents : [CLAUDE.md](CLAUDE.md).

L'historique des livraisons de septembre à novembre 2026, les fiches de chantier, le registre des responsabilités, les
revues et la coordination sont **archivés** depuis le 2026-12-15 (US-023) : ils restent dans l'historique Git, au commit
`36ebb85d1`. Pour les consulter : `git show 36ebb85d1:docs/LIVRAISONS.md`, ou
`git checkout 36ebb85d1 -- docs/chantiers` pour remettre un dossier sur le disque.

## Règles qui ne bougent pas

- Fonctions essentielles sans serveur, sans cloud et sans modèle IA.
- Aucune validation officielle ni décision métier prise à la place d'une personne.
- La méthodologie Exempleville est un pack facultatif, jamais une règle du noyau.
- « Expression de besoin » n'est plus un livrable autonome : son contenu est dans la note de cadrage.
