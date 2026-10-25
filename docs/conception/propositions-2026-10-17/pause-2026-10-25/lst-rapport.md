# uc08-LST — une liste ne rend que ce que le compte lit (UC-08, tranche LST)

## Commit
- `408b7e5c` (détaché, **non poussé**), un seul commit sur `559da466` (tête de `origin/claude/chantier-uc08-visibilite`,
  après uc08-HIST-f `5346048c` et la fusion de la coordination `6e93f0b1`). Rebase sans conflit.
- UC couverts : UC-08, UC-16, UC-21, UC-36 (fiche `uc08-visibilite` v19.3 §3.5, B1 ; R-48 Q-12/13 ; point (8) de
  `REP-20261025-POINT-0344` ; C-37 (a), (b)).

## Fichiers (6 ; +519 / −73)
- `src/backend/modules/access/service.ts` :
  - `filterResult` : cas `items.list` (décision `items.get` par `itemReader` ; raccourci exact : lecteur sans
    condition du projet des lignes) et `links.list` (`filterLinks`, `itemProjects`) ;
  - `maskDependencies` : réduction de l'extrémité non lue d'un autre projet (`replacementEnd`), conflits recalculés
    (`dependencyConflicts`), arêtes retriées, `conflictCount` recompté ; arête sans extrémité en clair : masquée ;
  - texte d'`ACCESS_NOTICES` (aperçu des droits) mis à jour.
- `tests/integration/acces-listes-lecture.test.ts` (nouveau, 7 essais).
- Essais adaptés (annonces P-6) :
  - `acces-fuites-balayage-complet` : C-37 (a), la limite « links.list sans filtre » est levée ; reste écrite la seule
    dépendance vers un autre projet (identifiant seul, R-48), vérifiée compte par compte (Tia [], Dora [actB], Rea []) ;
  - `access-link-ends-mask` (en-tête corrigé, l. 3 et l. 71 de la fiche ; témoin réduit, arête masquée ajoutée) ;
  - `access-portfolio-export` (16 essais MC19 à MC25 : extrémité d'un autre projet réduite et non plus masquée) ;
  - `portfolio-export-vsdx-droits` (2 essais : libellé réduit dans le fichier).
  Relevé réel : `access-masking` (unitaire), `link-ends-portfolio`, `unit-web/portfolio-extremite-masquee` et
  `-remplacement` restent verts sans changement (`masking.ts` n'est pas touché).
- Aucun contrat, aucune migration.

## Écart à la fiche [P]
La réduction est écrite dans `service.ts` (`maskDependencies`), **pas dans `src/core/access/masking.ts`** : le registre
(`REGISTRE_RESPONSABILITES.md`, à `559da466`) n'attribue pas `masking.ts` à LST ; C-31 est sans réponse pour ce
fichier (zone IDENTITE, `src/core/access/**`). `maskDependencyOverview` est appelé sans changement, puis les arêtes
réductibles sont reconstruites dans le service.

## Règle construite
- `items.list` et `documents.exportView` (appel imbriqué) : seulement les éléments lus.
- `links.list` : retire un lien dont une extrémité **du projet demandé** n'est pas lue (celle par laquelle il est
  listé, et l'autre si elle est dans ce projet) ; garde une dépendance vers ou depuis un autre projet, lue ou non :
  identifiants seuls sur le PC, charge D8 (`toEnd`) pour une cible absente. Extrémité de remplacement : lue.
- Raccourci : lecteur sans condition de l'espace ou du projet (exact après le point (8) : condition vérifiée ; la
  mutation « raccourci au projet » prise à la lettre est équivalente).
- Projet demandé : `filterResult` ne reçoit pas les paramètres ; le contexte d'appel est un port réservé aux modules
  (`tests/unit/capture-declarations`, rouge avec un premier essai, abandonné). Il est tiré de la réponse : candidat =
  projet où chaque lien a une extrémité **et** dont le compte peut lister les liens ; un lien n'est gardé que s'il
  l'est pour chaque candidat (exact si candidat unique, jamais plus large).
- Vue des dépendances : extrémité non lue d'un autre projet, sur une arête vue, réduite (référence, titre, état,
  « supprimé » ; ni type, ni dates, ni projet ; `nature: 'replacement'`) ; conflits sans retard ni date ; auteur « — »
  si l'aval n'est pas en clair ; arête sans extrémité en clair, ou extrémité non claire du même projet : masquée.

## Commandes et résultats (sur `408b7e5c`, TMPDIR=/dev/shm/lst/tmp)
- `npm run typecheck` : 0. `npm run lint:boundaries` : conformes. `npm run lint:overlaps` : « aucun chevauchement trouvé ».
- `npx vitest run tests/unit/capture-declarations.test.ts tests/integration/acces-listes-lecture.test.ts` : 12/12.
- Familles ciblées (`acces-*`, `access*`, `items*`, `links*`, `link-*`, `views*`, `export*`, `pil*`, `portfolio*`,
  `copies*`, `masking*`, `history*`, `documents-export*`) : 78 fichiers, 653 passés, 6 ignorés.
- Rouges avant la tranche (code de `6b25b800`) : Tia, Pia, Carla, Léa, Wil et le balayage ; gardes (lecteur de tout,
  lecteur du projet) vertes.
- `node scripts/build.mjs` : 0 ; `node scripts/run-e2e.mjs` sur `documents-export-vues`, `history-amont`,
  `portfolio-export-vsdx`, `portfolio`, `tranche1`, `uc08-copie-regle`, `uc08-lecture-limitee`, `ux-six-familles`,
  `view-columns` : **13/13 passés**.
- Suite complète `npx vitest run --maxWorkers=3` : 6 258 passés, 10 échecs dans 6 fichiers, tous connus
  d'environnement : documents-one (4), extensions-x3-securite (2), extensions-x3 (1), formats-pieces intégration (1)
  et unitaire (1), formats-matrix (1).

## Mutations (appliquées, rouges, retirées ; `service.ts` restauré, vérifié par `cmp`)
Script : `…/scratchpad/lst-mut/run2.py`, sortie : `…/scratchpad/lst-mut/` (5 fichiers d'essais).
- M1a raccourci au projet retiré : 1 rouge (Léa, compteur de décisions).
- M1b raccourci accordé à une permission à règle : 2 (Pia, Carla).
- M1c raccourci décidé par `projects.get` : 2 (Tia, balayage).
- M2 une seule extrémité vérifiée : 4 (Tia, Pia, Carla, balayage).
- M3 `items.list` sans filtre : 2 (Wil, Carla).
- M4a dépendance vers un autre projet retirée (règle v19.2, contraire à R-48) : 4.
- M4b dépendance masquée dans la vue (contraire à R-48) : 19.
- M5 extrémité réduite avec ses dates : 2 (Léa : le conflit « en retard » revient ; access-link-ends-mask).
- M6 premier candidat seul (au lieu de tous) : 1 (Carla, limite (a)).

## Lignes proposées
- Journal des contrats : « 2026-10-25 — uc08-LST (`408b7e5c`) : aucun contrat ni migration ; `links.list` filtré par
  résultat (lève REP-20261009-0940 point 6 pour les liens du projet, C-37 (a)) ; dans `portfolio.dependencies`,
  l'extrémité d'un autre projet d'une arête vue est réduite au lieu d'être masquée (change MC24-K-1 pour ce cas,
  C-37 (b), R-48 Q-12/13) ; forme `nature: 'replacement'` existante. »
- STATUS (UC-08 / UC-21) : « uc08-LST livrée, à intégrer : `items.list`, l'export d'une vue et `links.list` ne rendent
  que ce que le compte lit ; une dépendance vers un projet illisible est montrée par sa référence, son titre et son
  état (R-48) ; limite (a) écrite. »

## Limites et points ouverts
- **(a) [O] Demande à la coordination** : une réponse de `links.list` faite **seulement** de dépendances entre le
  projet demandé et **un seul** autre projet dont le compte peut aussi lister les liens ne dit pas quel projet est
  demandé : les deux décident, et une dépendance n'est gardée que si ses deux extrémités sont lues. La liste est
  plus étroite, jamais plus large. Conséquence : l'avertissement avant suppression d'`ItemEditor` (n5) peut compter
  moins de dépendants d'un autre projet. L'essai Carla fixe ce cas. **Demande : un passage C-3 sur
  `src/backend/modules/access/index.ts`, pour passer `call.params` à `filterResult`** (une ligne, `filterApiResult`
  reçoit déjà `call`) ; le filtre utiliserait alors `params.projectId` et la limite tomberait.
- (b) n5 : l'avertissement ne compte pas les dépendants illisibles du même projet (le nombre serait un oracle).
- (c) Le libellé d'une extrémité réduite reprend celui d'une copie, « hors de la copie détenue » (`dependency-graph.ts`,
  `dependencies.ts`, hors zone), aussi sur le PC qui détient l'objet.
- (d) Une arête masquée garde ses identifiants opaques (MC24-K-1). Ils peuvent coïncider avec une extrémité réduite
  ailleurs (on apprend alors qu'un élément vu a une autre dépendance non vue). C'était déjà possible avant LST par
  `links.list`, qui ne filtrait rien.
- (e) Pas d'essai de charge à 1 500 éléments ; la charge est vérifiée par compteur (aucune décision pour le lecteur
  du projet ni pour le lecteur de tout).
- Points de la fiche non tranchés par cette tranche : C-37 (c) (clause (b) « projet lu » de MC24-K-1) ;
  `baselines.list` `changeId` (§3.5, essai à écrire) ; C-31 pour `masking.ts`.
