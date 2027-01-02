# Project OS

[![Vérifications automatiques](https://github.com/remisdubois18-droid/project-os-desktop/actions/workflows/verifications.yml/badge.svg?branch=main)](https://github.com/remisdubois18-droid/project-os-desktop/actions/workflows/verifications.yml)
[![Parcours d'écran](https://github.com/remisdubois18-droid/project-os-desktop/actions/workflows/parcours-ecran.yml/badge.svg?branch=main)](https://github.com/remisdubois18-droid/project-os-desktop/actions/workflows/parcours-ecran.yml)

Logiciel de bureau de gestion de projets, **local et réservé au chef de projet** : tout tient sur le poste, sans
serveur, sans abonnement ni service obligatoire. Des méthodes prêtes à l'emploi permettent de démarrer vite ; le
Studio permet d'adapter données, formulaires, étapes, règles et modèles de documents. Planning, Kanban, risques,
budget, documents, réunions et décisions partagent le même projet. L'IA (Claude) et les connecteurs sont facultatifs.

## Où en est-on (16 décembre 2026)

- Application Electron complète, version 0.10.15 en préparation (moteur Electron 44.13.3), construite pour Windows
  (installateur NSIS) et Linux. Ce qui change d'une version à l'autre : [docs/guide/NOUVEAUTES.md](docs/guide/NOUVEAUTES.md).
- Recette Windows de décembre jugée bonne par le propriétaire ; la vérification détaillée reste celle de Linux
  (parcours de bout en bout dans l'application assemblée).
- **Travail en équipe, facultatif**, sur la branche `version-2` (D-530 et suivantes) : chacun garde ses projets sur son
  ordinateur, et les projets choisis s'échangent, chiffrés, par un dossier partagé ou un petit serveur. Sans équipe, rien
  ne change. Un projet s'échange aussi par fichier.
- Suites de l'audit du 11 décembre fusionnées (liste dans [docs/STATUS.md](docs/STATUS.md)) ; audit du 16 décembre en
  cours de traitement par chantiers (lot B).

État par cas d'usage : [docs/STATUS.md](docs/STATUS.md). Décisions : [docs/DECISIONS.md](docs/DECISIONS.md).

## Démarrer

```bash
npm ci                # dépendances (Node.js ≥ 22.13)
npm run dev           # construire et lancer l'application
npm run test:rapide   # essais rapides (noyau et interface, quelques minutes)
npm run check         # types, frontières, suite Vitest complète
npm run test:e2e      # parcours de bout en bout dans l'application réelle
npm run prepare:composants  # Java réduit et lecteur Access livrés (à faire avant dist:win)
npm run remise:github # remise : contrôles, puis étiquette v<version> qui fait fabriquer les installateurs par GitHub
npm run dist:win      # secours : installateur Windows fabriqué sur le poste (release/), même étiquette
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

Consignes des agents : [CLAUDE.md](CLAUDE.md) (`AGENTS.md` y renvoie). Fichiers des anciens outils : `docs/archive/`.

L'historique des livraisons de septembre à novembre 2026, les fiches de chantier, le registre des responsabilités, les
revues et la coordination sont **archivés** depuis le 2026-12-15 (US-023) : ils restent dans l'historique Git, au commit
`934b5fc74`. Pour les consulter : `git show 934b5fc74:docs/LIVRAISONS.md`, ou
`git checkout 934b5fc74 -- docs/chantiers` pour remettre un dossier sur le disque.

## Règles qui ne bougent pas

- Fonctions essentielles sans serveur, sans cloud et sans modèle IA.
- Aucune validation officielle ni décision métier prise à la place d'une personne.
- La méthodologie d'une organisation est un pack facultatif, jamais une règle du noyau.
- « Expression de besoin » n'est plus un livrable autonome : son contenu est dans la note de cadrage.

## Licence

Project OS n'est pas un logiciel libre. © 2026 remisdubois18-droid, tous droits réservés : voir [LICENSE](LICENSE). Pouvoir lire ce dépôt ne donne
pas le droit de le copier, de le modifier ou de le redistribuer. Les logiciels libres qu'il emploie gardent chacun leur licence
([docs/DEPENDENCIES.md](docs/DEPENDENCIES.md)).
