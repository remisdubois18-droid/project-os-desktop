# Glossaire des écrans de « Méthodes » (assistant, essai, publication)

- Chantier E1-METHODE-GUIDEE (tranche guidée d'UC-07 sans relations, essai à l'écran d'UC-12, texte de publication et abandon d'UC-13), 2026-10-28. Fichier **séparé** de `GLOSSAIRE.md` : `tests/unit-web/a1-glossaire.test.ts` lit ce dernier depuis le titre « Mots remplacés à l'écran » jusqu'à sa fin ; une table ajoutée après ce titre le ferait échouer (même constat que `GLOSSAIRE_MODELES.md` de B2).
- Statut : **proposé**. Ce sont des choix d'ORCH, réversibles (D-60 (13)) ; **le propriétaire ne les a pas relus**, et **aucune personne n'a jamais essayé les écrans** : la simplicité des questions et des mots est un jugement de lecture, pas une mesure. Les mots « validés (provisoire) » du glossaire d'A1 le sont au même titre.
- Les textes écrits par E vivent à trois endroits : les pages de l'assistant (`CreateMethodWizard.tsx`, `guided-flow.ts`, `core/studio/guided.ts`), l'essai (`TrialPanel.tsx`, `trial-view.ts`) et `mots-methodes.ts` (publication, rappel d'essai, abandon). Un changement de mot est une ligne de l'un de ces fichiers.

## Mots employés dans les écrans nouveaux

| Mot interne | Mot à l'écran | Où | Statut |
|---|---|---|---|
| Studio | Méthodes | titre de l'assistant, renvois | validé (A1, provisoire) |
| workflow | **statuts** (SM-27, Q-MOT [D]) ; la ligne d'A1 de `GLOSSAIRE.md` dit aussi « statuts » (SM-29, réponse à la Demande D1 de SM-27) | « Les statuts », « Modèle de statuts », récapitulatif | validé (A1, provisoire) pour le remplacement de « workflow » ; mot final décidé par Q-MOT |
| clé technique (d'une méthode) | nom court de la méthode : jamais demandé, calculé par le logiciel | page 1 | validé (A1, provisoire) |
| trait | usage (jamais montré : le genre principal reçoit l'usage « action » sans le dire) | — | validé (A1, provisoire) |
| dérogation | exception justifiée | essai : « Passer avec une exception justifiée », « Motif de l'exception justifiée » | validé (A1, provisoire) |
| empreinte, portée | non employés dans les écrans nouveaux | — | validé (A1, provisoire) |
| objet, type d'objet | élément, sorte d'élément | « Sorte d'élément », « Ajouter une carte » | proposé (mot du tableau de U, au-delà de la liste d'A1) |
| type d'un tableau sans statuts | tableau libre (et, proposé par K-LIBRE et M1, « sans statuts » : à trancher) | page 3, onglet des vues, essai | proposé |
| statut (celui d'une carte) / colonne (celle du tableau) | **statut** : ce qui se change dans la fiche ; **colonne** : libre, propre au tableau, ne change jamais le statut ; « déplacer une carte ne change jamais son statut » | essai (« Statut », colonnes), cartes du tableau | décidé (Q-MOT [D], SM-27) ; ancien mot : « étape » (K-LIBRE, M1, 2026-10-30) |
| carte | carte (un élément vu sur un tableau) | essai | proposé |
| brouillon archivé (ex « abandonné ») | Archiver (catalogue), Archiver ce brouillon… (éditeur, essai) ; rien n'est effacé, Brouillons archivés | un seul libellé par lieu, une seule confirmation ; SM-11 | proposé (ARB-I-06, D-64) |
| projet d'essai | Ceci est un projet d'essai : il n'existe qu'à l'écran | « Essayer ma méthode » | proposé |
| mode expert | Réglages avancés (bascule « Schéma \| Réglages avancés » de l'éditeur, « Vue simple » jusqu'à la version 0.10.4 (D-763) ; « Réglages détaillés (mode expert) » jusqu'à la version 0.9.0) | bascule de l'éditeur | proposé (audit du 21/12/2026, ERG-01) |

## Étape, Statut, État (SM-27, Q-MOT [D], ARB-R-07)

Décidés : un mot par chose. Lus par `tests/unit-web/e-methode-mots.test.ts` (garde par balayage des textes affichés de `src`).

| Chose | Mot à l'écran | Jamais | Où |
|---|---|---|---|
| une grande étape d'une méthode (la `phase` du contrat) | **Étape** (« Frise des étapes », « Étapes et jalons », « Fin de l'étape ‹nom› ») | « Phase » | frise, onglet « Étapes » du brouillon, projet, tableau de bord, communications, import, guide |
| l'état d'une carte ou d'un élément (l'`état` d'un `workflow`) | **Statut** (« Les statuts », « Modèle de statuts », « Statuts retenus », « Statuts qui disparaissent ») | « Étape(s) » | éditeur de statuts, fiche, historique, Kanban, packs (« jeu de statuts »), essai |
| la colonne des versions d'une méthode | **État** (« Publiée », « Brouillon », « Archivée ») | « Statut », « Étape » | catalogue du Studio (`StudioPage.tsx`) |
| « Étape ‹n› sur ‹m› », « étape 2 » d'un assistant | **Étape** (autre sens : pas à pas d'un assistant, d'une procédure) | — | assistants, `PromoteWizard.tsx` |

- Restent des identifiants, jamais des mots à l'écran : `phase`, `phaseKey`, `phases`, `current_phase`, `project_phases`, `workflow`, `workflows`, `states`.
- Restent tels quels : les anciennes lignes du Journal (en ajout seul, ARB-R-07), le nom propre d'une méthode fournie (« Méthode par phases », « Étapes contrôlées »), les textes figés des méthodes fournies (Demande D2 de la fiche).
- Statut **décidé** (Q-MOT [D]) pour les trois mots ci-dessus ; les remplacements de détail (« Statuts retenus » à la place de « États retenus », « jeu de statuts » à la place de « jeu d'étapes ») sont des **propositions réversibles** d'ORCH-SM-27, non relues par le propriétaire.

## Mots remplacés à l’écran

Mots ajoutés par E1-METHODE-GUIDEE à ceux d'A1 (`GLOSSAIRE.md`, lignes « validé (provisoire) », appliquées aux écrans de « Méthodes » à l'étape 5). Statut **proposé** : choix d'ORCH réversibles (D-60 (13)), que le propriétaire n'a pas relus. `tests/unit-web/e-methode-mots.test.ts` lit ce tableau.

| Mot ou tournure | Remplacement | Où | Statut |
|---|---|---|---|
| objet, type d’objet | élément, type d’élément | onglets, étiquettes, messages de la validation et de la simulation | proposé (mot du tableau de U, au-delà de la liste d'A1) |
| opérande | valeur 1, valeur 2 | éditeur de formules et ses messages (« valeur comparée », le remplaçant d'A1, ne convient pas aux termes d'une formule) | proposé |
| clé technique d’un type, d’un champ ou d’une option | nom court | infobulles et libellés des champs et des types | proposé (hors liste d'A1) |

## Mots **non** remplacés (limites écrites)

- **Étape 5 faite (relance E-bis)** : l'éditeur habituel, la visionneuse, les dialogues de packs de méthode, la simulation et les messages de la validation et de la simulation disent les mots des deux tableaux ci-dessus (« Statuts », « Types d'éléments », « Nom court », « Usages transverses », « Exception justifiée possible », « valeur 1 », « valeur 2 », « code de contrôle »…). « opérande » devient « valeur 1 », « valeur 2 » (**pas** « valeur comparée », qui ne convient pas aux termes d'une formule). Ce sont des choix d'ORCH réversibles, pas des décisions du propriétaire ; `tests/unit-web/e-methode-mots.test.ts` lit le code et ces deux tableaux.
- **Exception de l'essai de mots** : `starter-items.ts` (« un objet » : type de valeur au sens de la donnée, fichier non attribué). Le message du cas mélangé de la vue Kanban (`method-validation.ts`) a été reformulé par ORCH à l'intégration : « … exige des types qui ont les mêmes statuts ». Le sujet d'une réunion s'appelle « Sujet » dans les méthodes créées par l'assistant (« Objet » dans « Méthode simple » : mot du glossaire, version figée).
- **Les raisons de refus d'un passage rendues par le moteur partagé disent maintenant « élément » et « statuts »** (M1-MOTS-MOTEUR, tranche 1, `workflow.ts` et `conditions.ts`) : l'essai les affiche toujours telles quelles, sans les traduire (aucune seconde règle de texte) ; les anciens textes d'un poste non à jour peuvent encore dire « objet » ou « workflow ».
- « Pack », « jalon », les noms des modules (« Risques », « Budget et charge », « Réunions »), `TRAIT_LABELS`, l'écran de migration, l'aide et les textes figés des méthodes fournies : inchangés (les écrans des packs d'éléments disent « statuts », « nom court », « code de contrôle », « périmètre » depuis M1).

## Phrases

- Assistant « Créer ma méthode » (SM-25, mots reportés par SM-29) : le fil dit « Page ‹n› sur 7 » suivi du titre de la page (« Nom de la méthode », « Les étapes », « Les validations », « Les documents attendus », « Les réunions attendues », « Les niveaux », « Les règles de la méthode ») ; « Préciser davantage » ouvre l’assistant par questions plus détaillé ; « Créer et essayer ma méthode » crée le brouillon et ouvre l’essai (SM-29, Demande D1 de SM-25). Une étape retirée à la page 2 emporte sa validation, ses documents et ses réunions, et l’écran le dit.

- Publication : « La publication est irréversible. Une fois publiée, cette version ne peut plus être modifiée ; pour la faire évoluer, vous créerez une nouvelle version. Vos projets actuels ne changent pas. » (texte d'E11, SM-11 ; relue contre le déclencheur d'immuabilité de `core.0014`).
- Rappel d'essai, jamais bloquant : « Vous n'avez pas encore essayé cette méthode telle qu'elle est maintenant. » avec « Essayer d'abord ».
- Archivage d'un brouillon : « Archiver le brouillon « X » v1.0.0 ? Il quitte la liste des méthodes ; rien n’est effacé : vous pourrez le restaurer depuis « Brouillons archivés ». Les versions publiées ne sont pas touchées. »
- Refus de publier : « Publier est réservé aux administrateurs : demandez à un administrateur de publier cette version. »
- Tableau libre, un seul texte (`FREE_BOARD_MESSAGE`) : « Tableau libre : les colonnes ne sont pas fixées par la méthode, chaque projet crée les siennes ; déplacer une carte ne la termine pas. », suivi, à la page 3 de l'assistant seulement, de « Le tableau de bord ne compte donc ni cartes terminées ni cartes en retard pour ce tableau : ces cartes n'ont pas d'échéance. »
- Essai : « Ceci est un projet d'essai : il n'existe qu'à l'écran. Rien n'est enregistré et aucun projet n'est créé. », « Le tableau de l'essai n'est pas le vrai tableau : pas de glisser, pas d'ordre manuel. », « Pour les alertes de la méthode, voyez l'onglet « Simulation ». »
- Accord du nombre : toujours `plural` (`src/renderer/components/text.ts`), jamais « (s) » dans un texte nouveau (les deux libellés existants « erreur(s) de validation » et « alerte(s) » ne changent pas).

## Limites

- Aucune personne n'a essayé l'assistant ni l'essai ; aucun Windows.
- « Mêmes règles que le logiciel » ne vaut, pour l'essai, que pour les passages, les champs, les contrôles du type et les colonnes libres (essai de parité) ; pas pour les modules, les phases, les droits ni les crochets de transition.
