# Glossaire des écrans de « Méthodes » (assistant, essai, publication)

- Chantier E1-METHODE-GUIDEE (tranche guidée d'UC-07 sans relations, essai à l'écran d'UC-12, texte de publication et abandon d'UC-13), 2026-10-28. Fichier **séparé** de `GLOSSAIRE.md` : `tests/unit-web/a1-glossaire.test.ts` lit ce dernier depuis le titre « Mots remplacés à l'écran » jusqu'à sa fin ; une table ajoutée après ce titre le ferait échouer (même constat que `GLOSSAIRE_MODELES.md` de B2).
- Statut : **proposé**. Ce sont des choix d'ORCH, réversibles (D-60 (13)) ; **le propriétaire ne les a pas relus**, et **aucune personne n'a jamais essayé les écrans** : la simplicité des questions et des mots est un jugement de lecture, pas une mesure. Les mots « validés (provisoire) » du glossaire d'A1 le sont au même titre.
- Les textes écrits par E vivent à trois endroits : les pages de l'assistant (`CreateMethodWizard.tsx`, `guided-flow.ts`, `core/studio/guided.ts`), l'essai (`TrialPanel.tsx`, `trial-view.ts`) et `mots-methodes.ts` (publication, rappel d'essai, abandon). Un changement de mot est une ligne de l'un de ces fichiers.

## Mots employés dans les écrans nouveaux

| Mot interne | Mot à l'écran | Où | Statut |
|---|---|---|---|
| Studio | Méthodes | titre de l'assistant, renvois | validé (A1, provisoire) |
| workflow | étapes | « Les étapes », « Modèle d'étapes », récapitulatif | validé (A1, provisoire) |
| clé technique (d'une méthode) | nom court de la méthode : jamais demandé, calculé par le logiciel | page 1 | validé (A1, provisoire) |
| trait | usage (jamais montré : le genre principal reçoit l'usage « action » sans le dire) | — | validé (A1, provisoire) |
| dérogation | exception justifiée | essai : « Passer avec une exception justifiée », « Motif de l'exception justifiée » | validé (A1, provisoire) |
| empreinte, portée | non employés dans les écrans nouveaux | — | validé (A1, provisoire) |
| objet, type d'objet | élément, sorte d'élément | « Sorte d'élément », « Ajouter une carte » | proposé (mot du tableau de U, au-delà de la liste d'A1) |
| type d'un tableau sans étapes | tableau libre | page 3, onglet des vues, essai | proposé |
| carte | carte (un élément vu sur un tableau) | essai | proposé |
| brouillon abandonné | Abandonner (catalogue), Abandonner ce brouillon (éditeur, essai) | un seul libellé par lieu, une seule confirmation | proposé |
| projet d'essai | Ceci est un projet d'essai : il n'existe qu'à l'écran | « Essayer ma méthode » | proposé |
| mode expert | Réglages détaillés (mode expert) | bandeau de l'éditeur | proposé |

## Mots **non** remplacés (limites écrites)

- L'éditeur habituel garde ses anciens mots (« Workflows », « Types d'objets », « Clé technique », « Usages transverses (traits) », « Dérogation possible », « opérande »…) ; **l'étape 5 du chantier (mots simples dans les écrans existants) n'a pas été entamée** (seuil de coût de la fiche : suite à reprendre, « E-bis »). Les mots à y appliquer : les mots validés d'A1, « objet » → « élément », « opérande » → « valeur 1 », « valeur 2 » (**pas** « valeur comparée », qui ne convient pas aux termes d'une formule), « clé technique » d'un type, d'un champ ou d'une option → « nom court » (proposition hors liste d'A1).
- **Les raisons de refus d'un passage rendues par le moteur partagé gardent leurs mots**, y compris à l'écran de l'essai (`workflow.ts` et `conditions.ts` : « objet », « workflow ») : l'essai les affiche telles quelles, sans les traduire (ce serait une seconde règle de texte). Passe séparée à confier à un responsable unique.
- « Pack », « jalon », les noms des modules (« Risques », « Budget et charge », « Réunions »), `TRAIT_LABELS`, l'écran de migration, les packs d'éléments, l'aide et les textes figés des méthodes fournies : inchangés.

## Phrases

- Publication : « La publication est irréversible. Une fois publiée, cette version ne peut plus être modifiée ni supprimée (on peut seulement la mettre de côté pour qu'elle ne soit plus proposée) ; pour la faire évoluer, vous créerez une nouvelle version. Vos projets actuels ne changent pas. » (relue contre les déclencheurs d'immutabilité de `core/migrations.ts` et `methods.deprecate`).
- Rappel d'essai, jamais bloquant : « Vous n'avez pas encore essayé cette méthode telle qu'elle est maintenant. » avec « Essayer d'abord ».
- Abandon : « Abandonner le brouillon « X » v1.0.0 ? Il sera supprimé définitivement ; les versions publiées ne sont pas touchées. »
- Refus de publier : « Publier est réservé aux administrateurs : demandez à un administrateur de publier cette version. »
- Tableau libre, un seul texte (`FREE_BOARD_MESSAGE`) : « Tableau libre : les colonnes ne sont pas fixées par la méthode, chaque projet crée les siennes ; déplacer une carte ne la termine pas. », suivi, à la page 3 de l'assistant seulement, de « Le tableau de bord ne compte donc ni cartes terminées ni cartes en retard pour ce tableau : ces cartes n'ont pas d'échéance. »
- Essai : « Ceci est un projet d'essai : il n'existe qu'à l'écran. Rien n'est enregistré et aucun projet n'est créé. », « Le tableau de l'essai n'est pas le vrai tableau : pas de glisser, pas d'ordre manuel. », « Pour les alertes de la méthode, voyez l'onglet « Simulation ». »
- Accord du nombre : toujours `plural` (`src/renderer/components/text.ts`), jamais « (s) » dans un texte nouveau (les deux libellés existants « erreur(s) de validation » et « alerte(s) » ne changent pas).

## Limites

- Aucune personne n'a essayé l'assistant ni l'essai ; aucun Windows.
- « Mêmes règles que le logiciel » ne vaut, pour l'essai, que pour les passages, les champs, les contrôles du type et les colonnes libres (essai de parité) ; pas pour les modules, les phases, les droits ni les crochets de transition.
