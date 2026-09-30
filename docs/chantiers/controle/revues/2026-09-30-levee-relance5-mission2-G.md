# Vérification ciblée de levée : relance 5 de la mission 2 du chantier G

- Publication : texte du rapport rendu par le relecteur (agent indépendant de la coordination, en lecture seule), reproduit par la coordination sans modification de fond. Suites données par la coordination en fin de document.

**Date : 2026-09-30** (worktree créé à 09:51Z ; essais de 10:20Z à 10:25Z, après la vérification de L ; le modèle de rapport indiquait 2026-09-29). J'ai travaillé en lecture seule sur le dépôt principal : ni commit, ni push, ni checkout, ni écriture dans ses fichiers. Seul un `git fetch -q origin` a été fait à 09:40Z. `git status` du dépôt principal était vide au début et à la fin.

Le travail s'est fait dans le worktree jetable `$SP/lev6-G` (sur `9124e7f`, avec un lien vers `$SP/wt-ec25/node_modules`). À la fin, j'ai supprimé le lien, puis retiré le worktree (`git worktree remove --force`, puis `git worktree prune`) à 10:25Z. La cible `wt-ec25/node_modules` est intacte.

Les essais n'ont pas été versionnés. Leur copie, avec le script des mutations et les relevés, est dans `$SP/essais-mc6-G.test.ts.txt`.

**Têtes vérifiées**
- Chantier G (`origin/claude/chantier-g-studio-2`) : **`72b3459`** au début (09:40Z) et à la fin (`git ls-remote`, 10:25Z). Commits non intégrés, sur la base commune `c1e08b1` :
  - `1849483` (23:44:06Z, parent `95d065a`) : code et tests ;
  - `a653154` (23:44:41Z) : fiche ;
  - `0905460` (23:50:55Z) : fusion de `c1e08b1`, commit de la coordination déjà contenu dans `9124e7f` ;
  - `72b3459` (23:50:55Z) : fiche, résultats de vérification.
- Assemblage (`origin/claude/cool-curie-c6snmd`) : **`9124e7f`** au début et à la fin.
- Fusion à blanc : `9124e7f` + `git merge --no-edit origin/claude/chantier-g-studio-2` donne la fusion locale `4af7bc7`, **sans conflit**. Elle touche 3 fichiers (+80 −1) : `docs/chantiers/G-studio-2.md`, `src/core/packs/insert.ts`, `tests/unit/packs.test.ts`.
- Assemblage d'essai de la coordination : `wt-mc6` `50ac077` (09:38:22Z). Il contient G `72b3459`, avec K, L, M et N.

## Commandes et résultats exacts

| Commande | Où | Résultat |
|---|---|---|
| `node scripts/controle/check-overlaps.mjs --chantier G` | lev6-G | Sortie 0. Assemblage lu par le script : `9124e7f`. Bloquants nouveaux 0, déjà connus 0, à examiner 0, informations 0.<br>Note : « G : `72b3459`, base commune `c1e08b1`, 4 commit(s) non intégré(s) ».<br>**« Verdict : aucun chevauchement trouvé »**. |
| `node scripts/check-boundaries.mjs` | lev6-G | « Frontières d'architecture : conformes. » |
| `npm run typecheck` | lev6-G, sans les essais | Sortie 0. |
| `npx vitest run tests/unit/packs.test.ts tests/integration/packs.test.ts tests/integration/studio.test.ts tests/unit/migrations-frozen.test.ts tests/integration/extensions.test.ts` | lev6-G, charge 3,5 | **5 fichiers réussis ; 124 tests réussis, 1 ignoré (125)**, 19,1 s. La revue précédente en comptait 122 réussis et 1 ignoré ; les 2 de plus sont les nouveaux tests LG4-1 et LG4-4. |
| `npx vitest run tests/unit/packs.test.ts tests/integration/packs.test.ts` | lev6-G | **54 tests réussis** (52 à la relance 4). |
| Mes essais `zz-lev6-g` (D, D2 à D4, N1 à N5, E11a, E) et les essais de la revue précédente `zz-lev5-g` (A à D), rejoués tels quels | lev6-G | **20 tests réussis** (11 et 9). Relevés dans `$SP/lev6G/essais-releves*.log`. |
| `node scripts/build.mjs && node scripts/run-e2e.mjs tests/e2e/packs.spec.ts` | lev6-G (fusion `4af7bc7`), Linux | **1 parcours réussi** : « packs d'éléments : créer, exporter, importer dans un autre espace, insérer, modifier, publier, relancer » (6,7 s). |
| Mutations (`lev6G/mutations.py`) sur `tests/unit/packs.test.ts` et `tests/integration/packs.test.ts` | lev6-G | Voir « Mutations ». `git status -- src` propre après chacune (29 fois sur 29, puis 6 fois sur 6 contre mes essais). |
| Journal de la coordination `$SP/mc6-verify.log` (terminé à 09:42:24Z) | `wt-mc6` `50ac077` (cinq branches) | **`exit=1`**. Frontières conformes. `--statique` : 0 bloquant, 5 informations (hors G).<br>Vitest : **4 tests en échec, 1 864 réussis, 7 ignorés** (4 fichiers en échec, 151 réussis, 1 ignoré). Les 4 échecs sont des « Hook timed out in 10000ms » dans des `beforeEach` de `documents-export-vues`, `formats-classeurs`, `proposals-kinds` et `risks`. **Aucun fichier de G.**<br>L'E2E n'a pas été lancé, `verify` s'étant arrêté avant. `packs.spec` est vert chez moi (ligne ci-dessus). |

## État des constats de la revue précédente

| N° | État | Preuve |
|---|---|---|
| LG4-1 | **levé** | [V] `insert.ts` : une section non créée dont une partie des champs n'est pas insérée (`keys.length < section.fields.length`) donne « Section « … » non créée : ses champs sont déjà placés ou ne sont pas insérés. ». Les deux autres messages sont gardés pour les cas purs.<br>**Essai D rejoué** : « Section « Liens » non créée : ses champs sont déjà placés ou ne sont pas insérés. ». On a aussi « Champ « Livrable lié » non inséré : le type référencé « livrable » n'existe pas … » et « Section « Liens » : N reste(nt) dans sa section actuelle. ». Aucun « tous ses champs sont déjà placés ».<br>D2 (cible sans formulaire) : même message. D3 : section tout placée, ancien message ; section tout écartée, « ne sont pas insérés ». D4 : section créée avec le seul champ libre.<br>**E, au hasard** : 1 804 cas et 207 sections non créées (42 mixtes, 98 tout placées, 67 sans champ inséré). **0 message inexact**, chacun comparé à la vérité calculée hors du code.<br>MG21 est détectée par le test LG4-1. |
| LG4-2 | **levé** | [V] Le test E11a attend la note « Champ « Livrable lié » non inséré : le type référencé « livrable » n'existe pas ». **MG20 est détectée** (1 échec : E11a). E11a rejoué dans mes essais : la note est présente. |
| LG4-3 | information (écrite) | [V] Limite ajoutée dans la fiche (« le réessai … double environ le coût … de l'ordre d'une seconde pour 120 transitions »). Essai C rejoué à la charge 3 à 5 : 20 transitions, 5 ms ; 60, 69 ms ; 120 transitions sur 10 types, 577 ms. |
| LG4-4 | **fait** (facultatif) ; voir LG5-1 | [V] Note « Champ « … » du pack non placé dans une section : ignoré. » pour tout champ ni nécessaire (fermeture des champs placés) ni écarté. Test LG4-4 ; **MG24 est détectée**.<br>Mes essais :<br>– N1 : une entrée non placée d'une formule placée est ajoutée, sans note « ignoré » ;<br>– N2 et N3 : un champ écarté n'a que la note de l'écart ;<br>– N4 : l'entrée d'une copie calculée écartée est dite ignorée ;<br>– E : **3 900 notes « ignoré », 0 inexacte, 0 champ du pack sans explication**. |

## Nouveaux constats (identifiants LG5-1…)

Étiquettes : [V] fait vérifié, [H] hypothèse, [P] proposition.

| N° | Gravité | Constat et preuve | Correction proposée [P] |
|---|---|---|---|
| LG5-1 | mineur (tests) | [V] Deux mutations de la note LG4-4 ne sont **pas détectées** par les tests de G (54 réussis) :<br>– **MG25** : la note « ignoré » est aussi donnée pour un champ écarté. Elle contredit alors la note de l'écart (exemple : « Champ « Livrable lié » … ignoré » à côté de « … non inséré ») ;<br>– **MG26** : champs nécessaires sans suivre les formules. Une entrée de formule, pourtant **ajoutée**, est dite « ignorée ».<br>Mes essais les détectent : N1, N2, N3, D et E (755 et 497 notes fausses au hasard). | Compléter le test LG4-4 avec une entrée non placée d'une formule placée (ajoutée, sans note « ignoré ») et un champ écarté non placé (note de l'écart seule). |
| LG5-2 | information | [V] **Asymétrie** : dans `insertWorkflow`, un champ du pack que ne cite aucune transition n'est pas ajouté, et **aucune note** ne le dit (essai N5 : `libre` absent, notes « Workflow … ajouté », « Champs ajoutés … : Note (note) », « Workflow attribué … »). Depuis LG4-4, `insertForm` le dit.<br>Seul un pack modifié à la main est concerné : `elements.ts:27-28` exporte la fermeture des champs cités. | Facultatif : même note pour un workflow, ou limite écrite. |
| LG5-3 | mineur (horodatage) | [V] Le journal porte « 2026-09-29 23:45 — G : **LIV-20260929-2345-G reçu** ». Or le commit de code `1849483` date de 23:44:06Z, 1 min 46 s après le tir de la livraison (23:42:20Z). Le reçu est donc noté après le travail, sans accusé séparé, comme aux relances précédentes. Sans conséquence. | Noter l'heure réelle de réception. |
| LG5-4 | mineur (documentation, utile à la clôture) | [V] La fiche, section « Compte rendu de la mission 2 » (lignes 308-309), dit encore : « Statut : intégré sur la branche `claude/chantier-g-studio-2` … Pas encore intégré dans la coordination ni vérifié sur Windows ». C'est périmé depuis `66c9be8`.<br>Côté coordination : la ligne EC-39 de `ECARTS.md` s'arrête à la relance 3 (« restent : relance 1 (M2-G-1 …) »). | G met à jour le statut de sa fiche. La coordination met à jour EC-39, le registre et `STATUS.md` au moment de la clôture. |
| LG5-5 | information (assemblage) | [V] Le `verify` de la coordination sur `50ac077` se termine par `exit=1`, sur des dépassements de délai de `beforeEach` hors G. L'E2E n'y a pas tourné. | Relancer `npm run verify` sur l'assemblage avant l'intégration et la proposition de clôture. |

## Mutations

Tests rejoués : `tests/unit/packs.test.ts` et `tests/integration/packs.test.ts`. Le témoin MR0 (aucune mutation) est vert : 54 réussis. `git status -- src` était propre après chaque mutation.

| Mutation | Fichier | Résultat |
|---|---|---|
| MR4 : copie suffixée reprise sans contrôle du libellé | `remap.ts` | détectée (1) |
| MR5 : rangs appliqués champ par champ | `remap.ts` | détectée (1) |
| MR6 : ancre `^` du suffixe retirée | `remap.ts` | détectée (1) |
| MR9b : plan des transitions choisies avant retraits | `insert.ts` | détectée (2) |
| MR14 : pseudo-champ `category` au premier niveau seulement | `insert.ts` | détectée (1) |
| MG1 : filtre des transitions (nouveau workflow) retiré | `insert.ts` | détectée (3) |
| MG2 : boucle d'écart des copies calculées retirée | `remap.ts` | détectée (3) |
| MG4 : copie calculée écartée ignorée par le filtre | `insert.ts` | détectée (1) |
| MG6 : note des libellés identiques retirée | `insert.ts` | détectée (1) |
| MG7 : toutes les transitions en désaccord retirées d'un coup | `insert.ts` | non détectée. Mutation équivalente sur les 2 972 cas de N1c (revue précédente) ; la relance 5 ne touche pas ce code. |
| MG9 : filtre des transitions au premier niveau seulement | `insert.ts` | détectée (1) |
| MG10 : réessai supprimé | `insert.ts` | détectée (1) |
| MG11 : réessai en un seul passage | `insert.ts` | non détectée ; équivalente sur N1c (même remarque que MG7) |
| MG12 à MG15 : plans définitifs (LG3-3) | `insert.ts` | détectées (2, 2, 1, 1) |
| MG16, MG17 : messages de section écartée (LG3-4) | `insert.ts` | détectées (2, 1) |
| MG18 : ancien message « Aucun ajout choisi » | `insert.ts` | détectée (1) |
| MG19 : formulaire, écarts du premier plan non repris | `insert.ts` | détectée (2) |
| **MG20** : workflow, écarts du premier plan non repris (LG4-2) | `insert.ts` | **détectée** (1 : E11a) ; ne l'était pas à la relance 4 |
| **MG21** : message mixte retiré, retour à l'ancien (LG4-1) | `insert.ts` | **détectée** (1 : test LG4-1) |
| MG22 : message mixte pour toute section non créée non vide (LG4-1) | `insert.ts` | détectée (1 : intégration, « tous ses champs sont déjà placés ») |
| MG23 : comparaison avec les champs gardés au lieu de `section.fields` (LG4-1) | `insert.ts` | détectée (1 : intégration) |
| **MG24** : note « ignoré » retirée (LG4-4) | `insert.ts` | **détectée** (1 : test LG4-4) |
| **MG25** : note « ignoré » aussi pour un champ écarté (LG4-4) | `insert.ts` | **non détectée** ; détectée par mes essais (4 échecs) : LG5-1 |
| **MG26** : champs nécessaires sans fermeture des formules (LG4-4) | `insert.ts` | **non détectée** ; détectée par mes essais (2 échecs) : LG5-1 |

**Bilan.**
- Sur les tests de G : **24 mutations détectées sur 28**. Des quatre restantes, MG7 et MG11 sont équivalentes sur 2 972 cas.
- Pour les corrections de la relance 5 (MG20 à MG26) : **5 sur 7**, et **7 sur 7 avec mes essais**.
- MG21, MG22, MG24, MG25 et MG26 ont aussi été rejouées contre mes essais : toutes détectées. Le témoin est vert (11 tests).

## Vérité du compte rendu

- [V] **Fichiers** : les 3 fichiers annoncés sont exacts (`src/core/packs/insert.ts`, `tests/unit/packs.test.ts`, fiche). Ils sont dans l'attribution de G (`UC13.packs-grain-fin` : `src/core/packs/**`, `tests/unit/packs*.test.ts`, fiche).
  - La fusion `0905460` n'apporte que des fichiers de la coordination, déjà dans `9124e7f` (diff de la fusion à blanc : 3 fichiers).
  - Aucune migration, aucune dépendance, aucun fichier du Studio ni du noyau.
- [V] Tableau de la relance 5 :
  - « LG4-1 levé … (comparaison avec `section.fields`) » : exact ;
  - « LG4-2 levé … MG20 détectée » : exact ;
  - « LG4-4 fait … test « non placé » » : exact ;
  - « LG4-3 … écrite dans les limites » : exact.
- [V] « Mutations rejouées par script : MG20, message de la section mixte (LG4-1), note du champ non placé (LG4-4) : détectées » : exact (MG20, MG21, MG24). Les variantes MG25 et MG26 ne le sont pas (LG5-1).
- [H] « `npm run verify` vert sur la base `95d065a` (155 fichiers / 1842 tests Vitest, 72 parcours e2e), `npm run licenses` vert » : non rejoué (consigne). 1 842 = 1 840 + 2 nouveaux tests, ce qui est cohérent. Ce résultat figure dans `72b3459`, 6 min 49 s après le commit de code : plausible sur une machine non chargée, non vérifiable ici.
- [V] **Horodatages** : livraison tirée à 23:42:20Z ; code `1849483` à 23:44:06Z ; fiche à 23:44:41Z ; fusion et résultats à 23:50:55Z. Le reçu est noté à 23:45 (LG5-3).
- **Limites écrites** : LG4-1, LG4-3 et LG4-4 sont ajoutées à la limite LG3-3. Ne sont pas écrits : LG5-2 (champ non cité d'un workflow ignoré sans note) et le statut périmé de la fiche (LG5-4).

## Clôture de la mission 2 : éléments pour la proposition

Je ne décide rien : ce qui suit sert à la coordination pour sa proposition, et le propriétaire décide.

**Périmètre de la mission** (moment A, `revue-2026-09-29-moment-A-missions3.md` §7 ; EC-39, R-15 ; registre `UC13.packs-grain-fin`) et preuves :

| Point du §7 | Preuve vérifiée | Ce qui n'est pas vérifié |
|---|---|---|
| 1. Format `project-os/element-pack` (workflows et formulaires avec leurs champs, références de modèles, aucune appartenance, empreinte, taille bornée, lecture sans exécution) | [V] `tests/unit/packs.test.ts` vert (aller-retour, altéré, mal formé, trop gros ; 54 tests avec l'intégration). | — |
| 2. Bibliothèque de l'espace : créer, exporter, inspecter, importer par copie ; version installée à côté ; rien de retiré | [V] `tests/integration/packs.test.ts` vert. [V] E2E `packs.spec.ts` vert sur la fusion à blanc (Linux) : créer, exporter, importer dans un autre espace, insérer, modifier, publier, relancer. | Aucun retrait de version par l'interface (limite et question ouverte de la fiche). |
| 3. Utilisation au Studio : insérer un workflow ou un formulaire, valider le brouillon, rien de silencieux, évolution sans effacer ni imposer | [V] Tests unitaires et d'intégration. [V] Essais au hasard de la revue de la relance 4, rejoués ici, et de cette revue : aucune copie orpheline (3 541 cas), ordre sans effet (2 972 cas), messages de section et notes « ignoré » exacts (1 804 cas). | Limites écrites : LG3-2 (non garanti maximal), R1-G-2, R2-G-2, R2-G-3, M2-G-1, M2-G-5, LG4-3 (coût). |
| 4. Références de modèles : absence signalée, aucun fichier transporté ni créé | [V] Test d'intégration « références de modèles » (dans les 54). | Aller-retour de l'empreinte **par une extension** de N : non testé (hors mission, moment B). |
| Critères : packs de méthode inchangés ; altéré refusé ; aucun remplacement ; e2e ; `verify` ; `licenses` | [V] `studio.test.ts` et `extensions.test.ts` verts (124 tests avec les packs). Altéré refusé : test unitaire. E2E vert. | [H] `verify` et `licenses` : chiffres du chantier seulement. Le `verify` de la coordination sur `50ac077` est à **`exit=1`** (hors G, LG5-5) ; le dernier `verify` vert contenant G est celui de `mc5` (relance 4). |

**Suivi des revues de la mission** :
- mission 2 : intégrable sous réserves ;
- relance 1 : sous réserves ;
- relance 2 : sous réserves ;
- relance 3 : levée sous réserves ;
- relance 4 : levée ;
- **relance 5 : levée** (ce rapport).

Tous les constats de gravité « réserve » ou plus sont levés. Restent des mineurs (LG5-1, LG5-3, LG5-4) et des informations (LG5-2, LG5-5).

**Ce qui reste ouvert** (faits) :
- **Questions ouvertes de la fiche** :
  - retrait d'une version de pack par une action humaine explicite et tracée (non tranché) ;
  - demande 8 : aides de remappage proposées au Studio (proposition sans suite).
  - Les demandes 4 et 5 sont faites : `JournalPage.tsx:136` `element_pack: 'Pack d'éléments'` ; `catalog.ts:198-206` `packs.*`. Les demandes 6 et 7 sont « non demandées ».
- **M2-G-12** : un pack importé n'est pas rejoué par la synchronisation (chemin local). C'est transmis à K, dont la fiche porte « pris en compte dans la conception ». [H] Rien n'est réalisé à ce jour côté synchronisation.
- **Hors mission (moment B)** : transport d'un pack et de ses modèles par une extension déclarative de N ; partage en ligne ; packs d'organisation officiels.
- **Limite de test M10** : le déclencheur d'immutabilité de `packs_versions` n'est pas couvert par une mutation détectée (défense en profondeur, écrit dans la fiche).
- **Documentation à mettre à jour** (LG5-4) : statut de la fiche, ligne EC-39 d'`ECARTS.md`, registre et `STATUS.md`.

**Windows : non vérifié.**
- [V] La recette `docs/VERIFICATION_WINDOWS.md` (0.7.0) ne couvre que l'étape 67 : le menu « Packs d'éléments », avec son titre et les boutons « Importer un pack… » et « Créer un pack… ». Elle mentionne aussi la migration `packs.0001_versions` à l'étape 33.
- Aucune étape n'y crée, n'exporte, n'importe ni n'insère un pack sous Windows. La fiche le dit (« Pas encore … vérifié sur Windows »).

**Éléments pour la proposition** [P] :
- La mission 2 de G peut être **proposée à la clôture** par la coordination, dans la même forme que R-32 : périmètre de la mission seulement, ni validation du chantier ni des cas d'usage, ni diffusion, limites conservées dans `ECARTS.md`.
- Préalables que je suggère :
  - (a) intégrer la relance 5 sur un assemblage dont `npm run verify` est vert, E2E compris ; le `verify` actuel est à `exit=1` sur des délais hors G ;
  - (b) mettre à jour le statut de la fiche (LG5-4).
- LG5-1 et LG5-2 peuvent rester des suites de la prochaine mission, sans bloquer.
- « Windows non vérifié » reste une limite écrite. Si le propriétaire veut une preuve Windows du parcours, il faudrait ajouter à la recette les étapes « créer, exporter, importer, insérer ».

## Verdict

**Levée.**
- LG4-1 et LG4-2 sont levés : MG20 et MG21 sont détectées, l'essai D donne le message exact, et les messages de section sont exacts sur 1 804 cas.
- LG4-4 est fait : les notes « ignoré » sont exactes sur 1 804 cas.
- La fusion se fait sans conflit, aucun chevauchement n'est trouvé, et les tests ciblés ainsi que l'E2E `packs.spec` sont verts.
- Restent des mineurs (LG5-1 : deux mutations de la note LG4-4 non couvertes par les tests de G ; LG5-3, horodatage ; LG5-4, statut de la fiche) et des informations (LG5-2, LG5-5). Aucun n'empêche l'intégration.

## Suites données par la coordination (2026-09-30)

- **Intégration** : relance 5 de la mission 2 de G (`72b3459`) fusionnée sur `claude/cool-curie-c6snmd` par le commit
  qui publie cette vérification, avec K, M, N et L ; `npm run verify` sur l’assemblage des cinq branches (migration `sync.0004_origin_at` figée) : vitest 1 869 tests réussis, 7 ignorés (155 fichiers, 1 ignoré) ; e2e 74 réussis, 1 ignoré (bac à sable non root, connu) ; sortie 0 (un premier passage, lancé pendant les relectures, avait échoué sur 4 délais de préparation de tests hors des chantiers, sans échec d’assertion ; les 4 fichiers passent seuls, 50 sur 50).
- **Clôture de la mission 2** : tous les constats de gravité « réserve » ou plus sont levés ; la coordination **propose
  au propriétaire** la clôture de la mission 2 de G (EC-39), dans la forme de R-32 : périmètre de la mission seulement,
  ni validation du chantier ni des cas d'usage, ni diffusion ; limites conservées (`ECARTS.md`), Windows non vérifié.
  Décision au propriétaire.
- **Suites mineures** (sans bloquer la proposition) : LG5-1 (test LG4-4 complété : MG25, MG26), LG5-3 (heure de
  réception), LG5-4 (statut de la fiche) ; LG5-2 facultatif.
