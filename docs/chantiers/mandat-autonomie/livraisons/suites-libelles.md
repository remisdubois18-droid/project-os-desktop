# Livraison suites-libelles — messages et liens justes, réserves suivies (mandat D-288, vague 8, CH-366)

- Branche `claude/mandat-suites-libelles`, base `5e40bbc290206923873307c606a75af15d54bc79` (consigne
  `docs/chantiers/mandat-autonomie/consignes/suites-libelles.md`, cadrage `v8-inventaire-lots2.md` V8-pv-libelles et § 6,
  `v8-inventaire-reste.md` A8 et A15).
- Décisions appliquées : D-288 ; D-294 et D-295 (réserves, sans règle changée) ; D-289 (poste seul) ; D-291 Q25 (accès limité essayé
  seulement en espace d'équipe simulé) et Q26 (éditions diffusées).
- Historique complet récupéré (`git fetch --unshallow origin` ; `git cat-file -e 990da057^{commit}` réussit). Aucune feuille `.css`
  touchée.
- Données fictives dans tous les essais (Claire Martin, Marie Martin, « Messagerie fictive », « Paie fictive »).
- **Statut : partiel, livré sur la branche, non intégré** (relance 1 faite, consigne `consignes/suites-libelles-relance1.md`,
  révision `a072a5b71` ; relance 2 faite, consigne `consignes/suites-libelles-relance2.md`, révision `c2b323dbd` ; toutes deux
  fusionnées dans la branche ; relance 3 faite, consigne `consignes/suites-libelles-relance3.md`, révision `d3107fb08`). Les sept points sont traités. Restent ouverts : au point 3, l'action, son responsable
  et son échéance dans le PV (P-1, tranche à venir inscrite par la coordination, liée à Q-L2.3-c) ; au point 5, l'annexe illisible, que
  le port des éditions ne distingue pas d'une absence d'édition. « Terminé » attend l'intégration et la vérification sur le produit
  assemblé.

## Ce que le chef de projet peut faire

- Sur la fiche d'une action née d'une réserve, il voit la section **« Éléments reliés »** : la réserve (lien vers sa fiche, avec son
  statut) et la décision « Validé avec réserves » dont elle vient (étape, point ou clôture), avec un lien vers l'historique des
  décisions ; la fiche de la réserve montre l'action en retour.
- Il crée le **procès-verbal de mise en production** par « Créer ce livrable » : la liste des réserves suivies est déjà remplie
  (référence, intitulé, statut), au lieu d'un tableau vide. Il lit aussi des messages et des libellés justes.

## Points, lignes couvertes et preuves

| Point | Ce qui change | Preuves |
|---|---|---|
| 1 « closez-le » | Refus d'un second circuit ouvert : « Un circuit de visa est déjà ouvert sur ce document : utilisez « Clore le circuit » ou « Retirer le circuit » avant d’en ouvrir un autre. » (mots exacts des boutons, `visa-model.ts` l. 39-40). Règle inchangée, rien n'est écrit. | intég. `mandat-suites-libelles-visa` ; unit-web `mandat-suites-libelles-ecrans` (mots des boutons) ; e2e (c), panne par version concurrente ; voisin `mandat-s24a-avis-specialises` (début de phrase) vert |
| 2 libellés du catalogue | `documents.exportNative` : « Exporter un document sans programme tiers (copie à l’identique de tout format, ou PDF) » (la méthode exporte aussi la copie d'origine XLSX, PPTX… : `NATIVE_EXPORT_FORMATS = docx, pdf, original`) ; `meetings.slideDeck` : « Afficher les diapositives d’une pièce jointe (présentation, PDF ou image) » (la méthode ne dérive un PDF que d'une présentation ; un PDF ou une image est lu tel quel). Deux lignes seulement ; groupe, nature et cible inchangés. | unit `mandat-suites-libelles-catalogue` ; voisins `equipe-droits-*` verts (compteurs inchangés) |
| 3 réserves suivies du PV (L2.3-c, A8) | « Créer ce livrable » relie `reserves_suivies` au type réserve suivie de la méthode (`modules.quality.reserves.typeKey`, `resolveQualityConfig`), colonnes par le nom (Réf., Intitulé, Statut), filtre « tous ». L'alias passe avant une liaison par le nom (une méthode du Studio qui aurait aussi un type « Réserves suivies » voit la liste reliée au type réserve de son bloc qualité). Sans type réserve, ou si une colonne ne se relie pas au type réserve (R2) : tableau à remplir, comme avant, jamais un arrêt. Correspondance déjà posée : jamais remplacée. Copie prête (R1) : reprise seulement si ses correspondances valent pour la version de méthode du projet, sinon arrêt nommé sans écriture. | unit `mandat-suites-libelles-pv` (Services 2.3.0, Cycle en V 2.3.0, Méthode par phases 1.4.0 ; Services 2.2.0 ; repli R2 ; correspondance gardée ; rendu RS-1 « Bloquante », RS-2 « Levée ») ; intég. `mandat-suites-libelles-pv` (API réelle : réserves reprises ; bon projet, R6 ; copie prête dans les deux sens, R1) ; e2e (b) ; voisin unit `mandat-doc-b3-livrables` « chaque méthode fournie… sans reste » vert |
| 4 éléments reliés (CH-RD, A8) | Section « Éléments reliés » de la fiche (`ItemEditor.tsx`) : liens `relates` dans les deux sens, chacun avec un lien vers la fiche ; décision d'origine d'une réserve suivie par la règle unique `followedFrom`, lue dans `phases.overview` (étapes et points) et `projects.closureOverview` (clôture, R3), droits lus sans trace d'abord. La décision est un lien (R4) : « Étapes et jalons », ou « Fiche projet » pour une clôture. Section absente sans élément relié ; panne de lecture : « Les éléments reliés n’ont pas pu être lus. Rouvrez la fiche pour réessayer. » | unit-web `mandat-suites-libelles-ecrans` (rouge sur la base) et `mandat-suites-libelles-cloture` (décision de clôture, clic) ; e2e (a), clic sur la décision → `.decision-history` visible ; e2e du RAID et de la Recette verts |
| 5 phrase du portefeuille (suite l3-5c, A15) | Relance 1 (R5) : le **service** (`portfolio.overview`) ajoute à `rules` une phrase quand il n'a pas lu les éditions : droit `report.list` refusé (« Les éditions diffusées des points ne sont pas lues pour X : si un point y a été diffusé, son édition est comptée dans l’« Avancement global » et dans l’avancement de ce projet. », cinq noms au plus), décision du droit en échec (« … n’ont pas pu être vérifiées pour X : … »), module des points absent (« … ne sont pas lues sur ce poste (module des points absent) : … »). L'écran ne garde aucune règle de droit : il montre ces phrases sous les synthèses, hors du repli « Règles de calcul » (préfixe `EDITIONS_NOTE_PREFIX`). Aucun champ de contrat. | intég. `mandat-suites-libelles-portefeuille` (Zoé en espace d'équipe simulé, panne de la décision, port vide ; rouge sur l'ancienne tête) ; unit-web `mandat-suites-libelles-portefeuille` ; voisins portefeuille (50 fichiers, 385 essais) verts ; e2e `mandat-l3-5c-portefeuille` vert |
| 6 guide 04 | Trois exemples en code (`![…](…)` deux fois, `[texte](adresse)`) reformulés en mots, même sens. | `node docs/guide/verifier-guide.mjs` : aucun « lien introuvable » (rc 0) ; 9 essais qui lisent le guide 04 verts |
| 7 Journal de la génération (doc-b3) | Le résumé `documents.generated` ne compte plus les sections « à rédiger » parmi les valeurs absentes : pour la note de cadrage sur Services 2.2.0, « … — 1 valeur absente signalée, 13 sections à rédiger » au lieu de « 14 valeurs absentes signalées ». Détail `missing` inchangé (total). La notification de « Générer » les sépare déjà (`GenerateDialog.tsx` l. 187-191, `6ee797201`). | intég. `mandat-suites-libelles-journal` (rouge sur la base : « 14 valeurs absentes signalées ») ; e2e (b) ; voisins `documents`, `bao14-proces-verbal`, `mandat-doc-b*` verts |

UC : UC-14 (réserves suivies et actions), UC-16 (fiche d'un élément), UC-22 (documents générés), UC-21 (portefeuille, point 5).

### Pannes et accès limité

- Panne par version concurrente (e2e c) : un autre circuit ouvert pendant la saisie ; refus avec les mots des boutons ; `docReview.list`
  identique avant et après.
- Lecture des liens en échec (unit-web) : la phrase, aucune liste.
- Panne de la décision du droit de lire les points (intégration) : « n’ont pas pu être vérifiées » ; port des points vide : phrase du
  poste.
- Copie prête pour une autre version de méthode (intégration) : arrêt nommé, aucune copie écrite.
- Accès limité : la section « Éléments reliés » ne nomme que les éléments déjà lus par la fiche (un élément relié hors de la vue n'est
  jamais nommé, unit-web) ; portefeuille : Zoé (espace d'équipe simulé, sans `report.list`) lit la phrase, aucun refus inscrit
  (intégration). Relevé par la relecture de la coordination, non rejoué ici : la génération du PV est refusée à un compte qui ne lit pas
  les réserves (règle existante de lecture des éléments repris). L'essai « réserve Bloquante dans le rapport d'un point » (A8) reste
  ouvert.

## Changements visibles

| Avant | Après | Raison |
|---|---|---|
| « … : closez-le ou retirez-le avant d’en ouvrir un autre. » | « … : utilisez « Clore le circuit » ou « Retirer le circuit » avant d’en ouvrir un autre. » | « closez » n'est pas une forme correcte ; les mots des boutons guident le geste. |
| Droits : « Exporter un document sans programme tiers (DOCX, PDF) » ; « Dériver le PDF d’une présentation jointe » | voir point 2 | Libellés faux sur ce que fait la méthode. |
| PV de mise en production créé par « Créer ce livrable » sur une méthode à type réserve : « Réserves suivies » vide (« Aucun élément », à remplir) | une ligne par réserve du projet, avec son statut | L2.3-c. Les PV déjà créés gardent leurs correspondances (aucun changement silencieux). |
| « Créer ce livrable » reprenait toujours la première copie prête de la même méthode | Les copies prêtes sont essayées dans l'ordre ; la première dont les correspondances valent pour la version de méthode du projet est reprise, sans arrêt. Aucune ne vaut (exemple : copie prête en 2.3.0, liste reliée aux réserves, projet en 2.2.0) : arrêt nommé « … est déjà prêt pour la version 2.3.0 de la méthode, et ses correspondances ne valent pas pour la version 2.2.0 de ce projet : … Rien n’a été écrit ni généré. Version publiée : ses liens sont figés. Importez une nouvelle version pour les modifier. Dans « Modèles de documents », sur « … » : « Récupérer le fichier… », puis « Nouvelle version » ; reliez ces champs, publiez-la, puis relancez « Créer ce livrable ». » (« importez une nouvelle version » une seule fois) ; un compte sans droit d'écrire les modèles lit, après « Rien n’a été écrit ni généré. », seulement « Seul un compte qui peut modifier les modèles de documents peut en préparer une nouvelle version : demandez-le à un administrateur. » (relance 3 : ni liens figés, ni invitation à importer) (avant la tranche : tableau à remplir, sans arrêt). Sens inverse : une copie valable pour la version du projet est reprise sans arrêt ; une copie préparée avant cette version de Project OS (tableau à remplir, valable pour toute version) est reprise et garde le tableau à remplir : les projets à type réserve n'y voient pas leurs réserves. | R1 des relances 1 et 2, m6, m7. |
| Fiche : aucun élément relié montré | section « Éléments reliés » quand il y en a, aussi sur les fiches du RAID et de la Recette (réserves, actions qui les lèvent) | A8, suite de ch-rd. |
| Portefeuille : rien sur les éditions non lues | phrase du service sous les synthèses (droit refusé, vérification en échec, module des points absent) ; la même phrase paraît aussi dans l'export PDF et Excel du portefeuille, tableau « Règles » (`portfolio-print.ts` l. 100, qui reprend `rules`) | suite de l3-5c ; R5. |
| Journal : « 14 valeurs absentes signalées » | « 1 valeur absente signalée, 13 sections à rédiger » (note de cadrage, Services 2.2.0) | doc-b3. |

## Contrat et migration

Aucun contrat (`src/core/contracts/**` intouché), aucune migration, aucun droit, aucun compteur changé. Rien à ajouter au § 8 de
`docs/CONTRACTS.md`.

## Fichiers modifiés

- `src/backend/modules/docreviews/service.ts` (l. 314, message seul) — point 1.
- `src/core/access/catalog.ts` (l. 357 et 466, libellés seuls) — point 2.
- `src/core/documents/library-deliverables.ts` (en-tête, `LIST_ALIASES`, boucle des listes de `proposeDeliverableBindings`, repli R2) — point 3.
- `src/renderer/features/documents/create-deliverable-steps.ts` (reprise d'une copie prête seulement, `otherVersionMessage`, import de
  `MOTS`) — R1 des relances 1 et 2, m6, m7 (extension d'attribution).
- `src/renderer/features/projects/ItemEditor.tsx` (section « Éléments reliés » : `relatedOf`, `RelatedItemsView`, `RelatedItemsSection`,
  propriété facultative `onShowDecisions(closure)`, lecture de `projects.closureOverview`) — point 4, R3.
- `src/renderer/features/projects/ProjectPage.tsx` (rendu de `<ItemEditor …>`, propriété `onShowDecisions` seulement) — R4 (extension).
- `src/backend/modules/portfolio/service.ts` (l. 604-637 : `readsReports` et les phrases `editionNotes` ; plus la ligne `rules` du
  retour, l. 664 ; relance 2 : `plural` ajouté à l'import existant de `core/domain/text`, l. 28, indispensable pour poser la phrase « dans `rules` » demandée) — R5 (extension).
- `src/renderer/features/portfolio/IndicatorsPanel.tsx` (`EDITIONS_NOTE_PREFIX`, `editionNotesOf`, phrases sous les synthèses) — point 5, R5.
- `docs/guide/07-portefeuille.md` (une phrase après « …avec l’explication. ») — R8.
- `docs/guide/04-projets-vues.md` (trois phrases, liens) — point 6.
- `src/backend/modules/documents/service.ts` (appel `this.record(..., 'generated', ...)` et, pour lui, l'ajout de `isRedactionMissing` à
  l'import existant de `core/documents/sources`) — point 7.
- Essais neufs : `tests/unit/mandat-suites-libelles-catalogue.test.ts`, `tests/unit/mandat-suites-libelles-pv.test.ts`,
  `tests/integration/mandat-suites-libelles-visa.test.ts`, `tests/integration/mandat-suites-libelles-pv.test.ts`,
  `tests/integration/mandat-suites-libelles-journal.test.ts`, `tests/integration/mandat-suites-libelles-portefeuille.test.ts`,
  `tests/unit-web/mandat-suites-libelles-ecrans.test.ts`, `tests/unit-web/mandat-suites-libelles-cloture.test.ts`,
  `tests/unit-web/mandat-suites-libelles-portefeuille.test.ts`, `tests/e2e/mandat-suites-libelles.spec.ts`.
- Cette note.

Aucun essai existant modifié : aucun ne citait les textes changés (recherche `grep` dans `src`, `tests`, `docs/guide`).

## Commandes exécutées et résultats

| Commande | Résultat |
|---|---|
| Rouge sur la base (arbre jetable `git worktree add` à `5e40bbc29`, essais neufs copiés) | catalogue : 2 échecs sur 2 ; visa : 1 sur 1 ; PV unit : 4 échecs sur 6 (les deux verts : méthode sans réserve, correspondance gardée) ; PV intég. : 1 échec sur 2 ; Journal : 2 sur 2 ; écrans : 3 échecs sur 4 (`relatedOf` absent ; le 4e : mots des boutons, déjà justes) ; portefeuille : 3 sur 3 |
| `npx vitest run` voisins § 5 (`mandat-ch-rd*`, `mandat-doc-b*`, `mandat-l3-5c*`, `bao21-*`, `equipe-droits-*`, `documents*`, essais de la tranche ; unit, intégration, unit-web) | 135 fichiers, 1 307 essais verts, 0 échec |
| `npx vitest run tests/unit/` | 790 fichiers verts, 2 sautés ; 11 639 essais verts, 53 sautés, 0 échec |
| `npx vitest run tests/unit-web/` | 522 fichiers, 5 282 essais verts, 0 échec (garde UI-SOMBRE comprise) |
| `npm run typecheck` | rc 0, 0 erreur |
| `npm run lint:boundaries` | « Frontières d’architecture : conformes. » |
| `npm run lint:overlaps` (statique) | « Verdict : aucun chevauchement trouvé » |
| `node docs/guide/verifier-guide.mjs` | rc 0, aucun « lien introuvable » (base : trois, affichés deux fois) |
| `node scripts/build.mjs && PROJECT_OS_REQUIRE_ACCESS=1 node scripts/run-e2e.mjs tests/e2e/mandat-suites-libelles.spec.ts tests/e2e/mandat-ch-rd-reserves.spec.ts tests/e2e/mandat-doc-b3-livrables.spec.ts tests/e2e/mandat-l3-5c-portefeuille.spec.ts tests/e2e/bao21-visa.spec.ts tests/e2e/mandat-s24a-avis-specialises.spec.ts --trace off` | 13 réussis sur 13 |

### Relance 1

| Commande | Résultat |
|---|---|
| `git merge origin/claude/mandat-autonomie-cp` | fusion sans conflit (`b4940a411`) |
| Rouge sur l'ancienne tête `530276d55` (arbre jetable, essais neufs copiés) | PV intég. (R1) : 1 échec sur 5 ; portefeuille intég. (R5) : 3 échecs sur 4 (le vert : poste seul, aucune phrase) |
| R2 et R3 rouges par mutation (le code d'avant la relance) | voir « Mutations » |
| `npx vitest run` voisins § 5 et essais de la tranche | 137 fichiers, 1 317 essais verts |
| Voisins portefeuille (intégration, unit, unit-web : `portfolio*`, `portefeuille*`, `l3-5c*`, `sec-portfolio*`, `acces-fuites*`, plus six écrans) | 50 fichiers (1 sauté), 385 essais verts, 7 sautés |
| Voisins du geste « Créer ce livrable » (`mandat-doc-b2/b3-livrables` intég., essais qui importent `create-deliverable-steps`) | 6 fichiers, 42 essais verts |
| `npx vitest run tests/unit/` | 790 fichiers verts, 2 sautés ; 11 640 essais verts, 53 sautés, 0 échec |
| `npm run typecheck` ; `npm run lint:boundaries` ; `npm run lint:overlaps` | rc 0 ; « conformes » ; « aucun chevauchement trouvé » |
| `node docs/guide/verifier-guide.mjs` (sans `test-results/screens` local, qui ne contient que les captures jouées ici) | rc 0, aucun « lien introuvable » |
| `node scripts/build.mjs && PROJECT_OS_REQUIRE_ACCESS=1 node scripts/run-e2e.mjs` sur `mandat-suites-libelles`, `bao14-recette`, `mandat-ch-rd-m-methodes`, `mandat-ch-rd-reserves`, `mandat-x-q-chaines`, `raid-decisions`, `raid-rappels`, `raid-revue`, `raid`, `sm30-recette-principale`, `mandat-doc-b3-livrables`, `mandat-l3-5c-portefeuille`, `bao21-visa` (`--trace off`) | 49 réussis sur 49 |

### Relance 2

| Commande | Résultat |
|---|---|
| `git merge origin/claude/mandat-autonomie-cp` | fusion sans conflit |
| Rouge sur l'ancienne tête `83f371924` (arbre jetable, essai copié) | PV intég. : 2 échecs sur 6 (message de l'arrêt ; deux copies prêtes, m6) |
| `npx vitest run` voisins § 5 et essais de la tranche | 137 fichiers, 1 318 essais verts (essais de la tranche : 9 fichiers, 31 essais) |
| `npx vitest run tests/unit/` | 790 fichiers verts, 2 sautés ; 11 640 essais verts, 53 sautés, 0 échec |
| `npm run typecheck` ; `npm run lint:boundaries` | rc 0 ; « conformes » |
| `node scripts/build.mjs && PROJECT_OS_REQUIRE_ACCESS=1 node scripts/run-e2e.mjs tests/e2e/mandat-suites-libelles.spec.ts tests/e2e/mandat-doc-b3-livrables.spec.ts --trace off` | 7 réussis sur 7 |

Compte exact des essais des voisins § 5 : 1 307 (tête `530276d55`) → 1 317 (relance 1) → 1 318 (relance 2). Les +10 de la relance 1 se
décomposent en +9 essais de la tranche (PV intég. +3 : R6 et deux R1 ; PV unit +1 : R2 ; clôture unit-web +2 ; portefeuille intég. +4 ;
portefeuille unit-web −1, de 3 à 2) et +1 hors de la tranche, dans un fichier voisin non identifié (vraisemblablement venu de la fusion de
`origin/claude/mandat-autonomie-cp` ; essais de la tranche : 21 → 30 → 31, comptés fichier par fichier). Relance 2 :
+1 (m6 ; le cas m7 est ajouté dans un essai existant).

### Relance 3

| Commande | Résultat |
|---|---|
| `git merge origin/claude/mandat-autonomie-cp` | fusion sans conflit |
| Rouge sur l'ancienne tête `307ba9f7b` (arbre jetable, essai copié) | PV intég. : 1 échec sur 6 (« Importez une nouvelle version » lu par le compte sans droit) |
| `npx vitest run` essais `mandat-suites-libelles*` (unit, intégration, unit-web) | 9 fichiers, 31 essais verts |
| `npm run lint:boundaries` ; typecheck Node et web | « conformes » ; 0 erreur |

Environnement : `build/access` absent (seuls `build/one` et, après `node scripts/build.mjs`, `build/sheetjs`) ; aucun parcours de la tranche
n'emploie Access.

Un premier typecheck a relevé 90 erreurs dans `tests/e2e` : l'essai d'intégration du point 1 importait `visa-model.ts`, qui tire les types
React dans la configuration Node. Corrigé (mots écrits en clair, égalité vérifiée en unit-web) au commit `0ed6573d0…`.

## Mutations (une à la fois, puis restauration)

| Mutation | Essais rouges |
|---|---|
| M1 alias retiré (`reserves_suivies: () => undefined`) | 5 sur 8 (PV unit et intég.) |
| M2 lien entrant ignoré dans `relatedOf` | 1 sur 4 (écrans) |
| M3 décision d'origine sans `followedFrom` (toute décision « avec réserves ») | 1 sur 4 (écrans) |
| M4 portefeuille : « partielle » comptée comme non lue | 1 sur 3 |
| M5 Journal : sections à rédiger comptées 0 | 2 sur 2 |
| M6 message « closez-le » remis | 1 sur 1 |
| M7 libellé `meetings.slideDeck` remis | 1 sur 2 |
| M8 (R1) contrôle de la copie prête retiré (ancienne tête) | 1 sur 5 (PV intég.) |
| M9 (R2) repli de l'alias retiré | 1 sur 7 (PV unit) |
| M10 (R3) décisions de `projects.closureOverview` ignorées | 2 sur 2 (clôture unit-web) |
| M11 (R5) droit refusé non noté | 1 sur 4 (portefeuille intég.) |
| M13 (relance 3) code de la relance 2 (« Importez une nouvelle version » pour tout compte, deux fois pour celui qui a le droit) | 1 sur 6 (PV intég.) |
| M12 (relance 2, R1 et m6) code d'avant (ancienne tête : message « Reliez ces champs sur… », première copie seule) | 2 sur 6 (PV intég.) |

## Commits

- `6703383a36464c57cbe7b195b3b118bb68c699cc` point 1 (message)
- `dab4e1ed89faa76463ab723e8a07f1097b8f117a` point 2 (libellés)
- `fae7fbb019aec504a80b2b29b73d23faf3ec2230` point 3 (réserves suivies du PV)
- `0ed6573d0e31305d813879503a3f8be1c11fa4f3` point 1 (essai d'intégration sans import de l'écran)
- `ad51a1d87bb7fe189e73dcecea20aef38fd026a2` point 4 (éléments reliés)
- `1939cbd8d360b686ab210be97317e42dad530fc5` point 5 (phrase du portefeuille)
- `c9db829673d12548bced882b5b61dfa14f155bfe` point 6 (guide 04)
- `de47f12b627ff30da99214b3809b2125e5da5a75` point 7 (Journal de la génération)
- `f21e001f3a9799660bb78c7716a18848f860ad07` parcours d'écran
- `39f6dda8e78b96b40919cfdaf8dc61af600e128c` reprise après relecture
- `b4940a41193e23adbf34a1650bada489eb0ee449` relance 1 : fusion de `origin/claude/mandat-autonomie-cp`
- `304db869ace189cb4cd0ec840375a8da700d64c6` R1 et R6 (copie prête, bon projet)
- `a96b00ac14b4429a91c7a942444fa00a6251ae44` R2 (repli de l'alias)
- `fa3db92ad76f9e277d07bc2e456e1560bb86269d` R3 (décision de clôture)
- `e2daa3adde8fca40270a6481e0db9cb50e6716aa` R4 (lien vers l'historique des décisions)
- `ba9da1cd9301c366fb37804eceb7920d201b0c23` R5 (service du portefeuille)
- `96b3d332afc734a0f8f993dca3da677cde8180e4` R8 (guide 07)
- `f43fbb87f68bea80b73c4b32b34198b99fd29ca7` relance 2, R1 et m6
- `68234458022b11df906a0ec03c44d72e8305ac4a` relance 2, m3
- `43e1c8b0aadcdf4850528c5ef94f587b564c1099` relance 2, m4
- `33a64dc58522b4b2db2bef9546cc1cbe911e51c9` relance 3, R1 (liens figés seulement pour un compte qui peut écrire les modèles)
- commits de cette note : voir la tête de la branche

## Reprise après relecture indépendante

Relecture par un agent en lecture seule (code et consigne, sans mes conclusions). Retenu et corrigé (`39f6dda8e…`) :
- aide de la décision : l'onglet s'appelle « Étapes et jalons » ; une décision de clôture renvoie à la « Fiche projet » (essai ajouté) ;
- phrase du portefeuille : cinq noms au plus, puis « et N autres projets » (essai ajouté).
Après reprise : unit-web de la tranche et voisins de la fiche et du portefeuille (12 fichiers, 178 essais) verts ; e2e de la tranche
3 sur 3 ; typecheck web 0 erreur.

Non retenu, avec la raison :
- lien cliquable vers la décision : fait à la relance 1 (R4) ;
- action, responsable et échéance dans le PV : demandent les liens dans le contexte de génération (`service.ts`, hors de la partie
  attribuée) → passage P-1 ; statut partiel ;
- droit « partiel » : réglé à la relance 1 (R5), le service dit lui-même ce qu'il n'a pas lu ; l'écran n'a plus de règle de droit ;
- format de date recopié de `originKey` (`reserve-follow.ts`, non attribué) : un formateur exporté par ce fichier serait mieux ; à faire
  par son responsable ;
- droits du portefeuille lus par l'écran : sans objet depuis R5 ;
- panne de `phases.overview` ou de `projects.closureOverview` sur la fiche : la décision n'est alors pas montrée, sans phrase (les
  éléments reliés restent montrés) ; limite ;
- commentaire de `catalog.ts` l. 356 : la consigne limite le fichier à deux lignes ;
- essais du catalogue et des mots des boutons qui recopient les textes : voulu (texte exact figé) ; le lien avec le service est
  prouvé par l'essai d'intégration et l'e2e (c).

## Choix de la session, à confirmer

1. **Point 1** : la phrase cite les deux boutons (« utilisez « Clore le circuit » ou « Retirer le circuit » ») plutôt que « Clôturez ou
   retirez le circuit ouvert » proposé par la consigne : le bouton s'appelle « Clore le circuit », non « Clôturer » ; le début de la
   phrase est gardé (essai s24a).
2. **Point 3** : alias de la liste existante (`LIST_ALIASES`), modèle `generique.pv_mep` inchangé en version 1, plutôt qu'une version 2.
   Réversible en retirant une ligne. Filtre « tous » (réserves ouvertes, bloquantes et levées), comme les autres listes du geste ; le statut
   dit l'état de chaque réserve. Q-L2.3-c (contenu minimal) reste ouverte.
3. **Point 4** : la section n'apparaît que s'il y a un élément relié ou une décision (aucune phrase « aucun élément relié » sur toutes les
   fiches) ; liens `relates` seulement (les dépendances ont déjà leur place). Décision de clôture : lien vers « Fiche projet » (onglet du
   panneau de clôture, `ProjectSheet.tsx`).
4. **Point 5** : les phrases du service sont repérées par l'écran à leur début (`EDITIONS_NOTE_PREFIX`, figé des deux côtés par les
   essais) faute de champ de contrat ; un champ additif serait plus sûr (décision de la coordination).
5. **R1** : aucune copie prête valable pour la version du projet : arrêt (pas de seconde copie faite d'office pour l'autre version) ; le
   geste existant est une nouvelle version du modèle dans « Modèles de documents » (la version publiée a ses liens figés). Une nouvelle
   version reliée aux réserves ne vaut alors plus pour une version de méthode sans type réserve. Si la copie est reliée au tableau à
   remplir, elle vaut pour toutes les versions, mais les projets récents (à type réserve) perdent la liste de leurs réserves.

## Passages demandés à la coordination

- **P-1 (point 3, action, responsable et échéance dans le PV)** — inscrit par la coordination comme tranche à venir, liée à Q-L2.3-c ; non
  fait ici (consigne de la relance 1). Pour mémoire : liens `relates` dans le contexte de génération (`documents/service.ts`,
  `dataContext`), lus sous les droits du compte, colonnes de l'action reliée jamais écrites vers le projet.
- **P-3 (point 5, annexe illisible)** — le port des éditions (`src/core/reports/edition-port.ts`, `editionDocumentIdsOf` de
  `reports/service.ts`) rend une liste vide pour une annexe illisible, comme pour un point sans édition : le portefeuille ne peut pas la
  dire. Proposition : `editionIdsOf` rend aussi le nombre d'annexes illisibles (ajout au port, hors contrat d'API), et le service du
  portefeuille ajoute alors « … n’ont pas pu être lues pour X ». Port, droit refusé et décision en échec : faits (R5).
- P-2 (lien vers la décision) : fait à la relance 1 (R4). P-4 retiré : la notification de « Générer » sépare déjà les sections à rédiger.
- **P-3, reste exact après la relance 2** : seule l'annexe illisible n'est pas dite. Elle demande de changer le port du module des points
  (`src/core/reports/edition-port.ts`, interface `ReportEditions`) et sa lecture (`editionDocumentIdsOf`, `src/backend/modules/reports/service.ts`
  l. 228-232, qui rend une liste vide pour une annexe illisible comme pour un point sans édition). Suite inscrite par la coordination.

## Phrases du guide pour la coordination

- **Guides 05 et 08** : posés par la coordination sur l'assemblage, corrigés par sa relecture (sens inverse : une copie valable pour la
  version du projet est reprise sans arrêt ; une copie préparée avant cette version de Project OS garde le tableau à remplir). Rien à
  écrire dans cette branche. Après la relance 2, la phrase du guide 08 sur l'arrêt peut reprendre le geste exact : nouvelle version du
  modèle (« Récupérer le fichier… », puis « Nouvelle version »), relier, publier.
- **Guide 07** : posé dans cette branche (relance 1, R8), après « …avec l’explication. ».

## Questions pour le propriétaire

Aucune nouvelle. Q-L2.3-c (contenu minimal du PV de mise en production) reste ouverte ; le choix prudent est écrit ci-dessus (choix 2).

## Limites

- Q12 : aucun poste Windows ni fichier Office réel joué.
- Point 3 : action, responsable et échéance absents du PV (P-1, tranche à venir, Q-L2.3-c ouverte).
- Les PV de mise en production déjà créés gardent leur tableau à remplir (aucune reprise : leurs correspondances ne sont jamais
  remplacées). Une copie prête pour une version de méthode ne sert pas l'autre (R1) : arrêt nommé dans un sens ; dans l'autre (copie
  2.2.0 reprise en 2.3.0), le tableau reste à remplir.
- Point 4 : panne de lecture des décisions silencieuse (la décision n'est pas montrée).
- Point 5 : annexe illisible non dite (P-3) ; hors équipe (V1, D-289), seules les phrases « module absent » et « non vérifiées » peuvent
  paraître.
- Équipe : génération du PV refusée à un compte qui ne lit pas les réserves (relevé de la coordination, non rejoué) ; essai « réserve
  Bloquante dans le rapport d'un point » (A8) ouvert.
- Accès limité de la fiche (point 4) prouvé en unit-web seulement ; portefeuille (point 5) en intégration, pas en e2e d'équipe.
- Guides 05 et 08 non modifiés (autres responsables) : phrases ci-dessus.
