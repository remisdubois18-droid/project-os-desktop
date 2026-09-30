# Vérification ciblée de levée : suites de la relance 5 de la mission 2 du chantier G (LIV-20260930-1040-G, LIV-20260930-1300-G)

- Publication : texte du rapport rendu par le relecteur (agent indépendant de la coordination, en lecture seule), reproduit par la coordination sans modification de fond. Suites données par la coordination en fin de document.

**Date : 2026-09-30.** Travail fait de 14:10Z à 14:41Z, en lecture seule sur le dépôt principal : ni commit, ni push, ni checkout, ni écriture dans ses fichiers ; aucun `git fetch`. `git status` du dépôt principal était vide à la fin.

Le travail s'est fait dans le même worktree jetable `$SP/lev7-LG` (sur `d8ea387`, avec L fusionné d'abord, puis G). Il a été retiré à 14:41:12Z : lien supprimé, `git worktree remove --force`, puis `git worktree prune`. Un worktree resté d'une tentative interrompue avait été retiré avant de commencer (voir la partie L).

Les essais n'ont pas été versionnés. Leur copie est dans `$SP/essais-mc7-LG.test.ts.txt`.

**Têtes vérifiées**
- Chantier G (`origin/claude/chantier-g-studio-2`) : **`b17f472`** au début (14:10Z) et à la fin (14:41Z), vérifié par `git ls-remote`. Commits non intégrés, sur la base commune `1675b8b` :
  - `5866338` (10:43:03Z) : accusé LIV-20260930-1040-G ;
  - `39d8861` (10:43:48Z) : code et tests ;
  - `12eb961` (10:44:30Z) : fiche ;
  - `c74e415` (10:50:45Z) : fusion de `d551381`, qui contient `dec0a14` : 3 fichiers de documentation de la coordination ;
  - `a0df17f` (10:50:53Z) : résultats de vérification ;
  - `0745169` (12:59:13Z) : fusion de `1675b8b`, qui contient `c35d348` : 10 fichiers de documentation de la coordination ;
  - `b17f472` (12:59:23Z) : accusé LIV-20260930-1300-G.
- Assemblage : **`d8ea387`** au début, **`e9875fa`** à la fin (14:36:45Z). Ce nouveau commit ne touche aucun fichier de G (partie L).
- Fusion à blanc : `904bb9b` (d8ea387 + L) + `git merge --no-edit origin/claude/chantier-g-studio-2` donne `56d78d4`, **sans conflit**. Elle touche 3 fichiers (+66 −3) : `docs/chantiers/G-studio-2.md`, `src/core/packs/insert.ts`, `tests/unit/packs.test.ts`.
- Assemblage d'essai de la coordination : `wt-mc7` `c08f9af`. Il contient G `b17f472` : second parent de `2bcc4d4`.

## Commandes et résultats exacts

| Commande | Où | Résultat |
|---|---|---|
| `git merge --no-edit origin/claude/chantier-g-studio-2` | lev7-LG, après L | Fusion `56d78d4`, sans conflit, 3 fichiers. |
| `node scripts/controle/check-overlaps.mjs --chantier G` | lev7-LG (assemblage lu : `d8ea387`) | Sortie 0. Bloquants nouveaux 0, déjà connus 0, à examiner 0, informations 0.<br>Note : « G : `b17f472`, base commune `1675b8b`, 7 commit(s) non intégré(s) ».<br>**« Verdict : aucun chevauchement trouvé »**. |
| `npm run typecheck` ; `npm run lint:boundaries` | lev7-LG (L et G fusionnés) | Sortie 0. « Frontières d'architecture : conformes. » |
| `npx vitest run tests/unit/packs.test.ts tests/integration/packs.test.ts tests/integration/studio.test.ts tests/unit/migrations-frozen.test.ts tests/integration/extensions.test.ts` | lev7-LG, 14:31Z, charge 10,6 | **5 fichiers réussis ; 127 tests réussis, 1 ignoré (128)**, 30,4 s.<br>La revue précédente en comptait 124 réussis. Les 3 de plus : les 2 nouveaux tests de G, et [H] le figeage de `sync.0004_origin_at` par la coordination (`9514fcb`). |
| `npx vitest run tests/unit/packs.test.ts tests/integration/packs.test.ts` | lev7-LG | **56 tests réussis** (54 à la relance 5, plus LG5-1 et LG5-2). |
| Mes essais `zz-lev7-g-essais` :<br>– W1 à W5 (workflow) ;<br>– E-wf (3 000 tirages, workflow) ;<br>– E formulaire (essai de la revue précédente, rejoué) | lev7-LG | **7 réussis sur 7**.<br>**E-wf** : 1 942 cas, 888 transitions retirées. **5 204 notes « cité par aucune transition gardée : ignoré », 0 inexacte**, comparées à une vérité calculée hors du code d'insertion. 948 champs ne sont cités que par une transition retirée, et chacun est bien dit ignoré. 0 champ du pack sans explication, 0 champ avec les deux notes (écart et « ignoré »), 0 champ dit ignoré mais ajouté.<br>**E formulaire** : 1 804 cas, 3 900 notes « ignoré », 0 inexacte, 0 message de section inexact.<br>Relevés dans `$SP/lev7LG/essais-G.log`. |
| Mutations (`$SP/lev7LG/mutations.py`) contre `packs.test.ts` + `tests/integration/packs.test.ts`, puis contre mes essais | lev7-LG | Voir « Mutations ». `git status --untracked-files=no` propre après chacune (20 sur 20). |
| E2E `packs.spec.ts` | non lancé par moi | Il a tourné dans le `verify` de la coordination sur `c08f9af`, qui contient G `b17f472` : **« ✓ 50 tests/e2e/packs.spec.ts:83:5 › packs d'éléments : créer, exporter, importer dans un autre espace, insérer, modifier, publier, relancer (6.5s) »**. `studio.spec` (packs) est aussi vert. |
| Journal de la coordination `$SP/mc7-verify.log` (fini à 14:12:20Z) | `wt-mc7` `c08f9af` (cinq branches) | **`exit=0`**. Vitest : 156 fichiers réussis, 1 ignoré ; **1 886 tests réussis, 7 ignorés**. E2E : **76 réussis, 1 ignoré**. Frontières conformes ; `--statique` : 0 bloquant. |

## État des constats de la revue précédente

| N° | État | Preuve |
|---|---|---|
| LG5-1 | **levé** | [V] Test « LG5-1 (MG25, MG26) » dans `packs.test.ts`. Il vérifie :<br>– une entrée non placée (`entree`) d'une formule placée (`total`) : ajoutée (`['entree', 'total']`), sans aucune note « ignoré » ;<br>– un champ écarté non placé (`livrable`) : seulement « Champ « Livrable lié » non inséré ».<br>**MG25 et MG26 sont détectées** (1 échec chacune, ce test). Elles ne l'étaient pas à la relance 5. |
| LG5-2 | **fait** (facultatif) ; voir LG6-1 | [V] `insertWorkflow` ajoute « Champ « … » du pack cité par aucune transition gardée : ignoré. » pour tout champ ni nécessaire (fermeture des champs cités par les transitions gardées) ni écarté.<br>Test « LG5-2 » ; limite écrite dans la fiche (« (LG5-2) Nouveau workflow : … ignoré, avec une note … ; un champ écarté n'a que la note de son écart »).<br>Essais W1 à W4 et E-wf : notes exactes, **y compris pour un champ cité seulement par une transition retirée** (W2, et 948 cas au hasard).<br>Sans type (W5) : aucun champ inséré, aucune note « ignoré » ; comportement antérieur, hors LG5-2.<br>Détectées par les tests de G : MG27, MG28, MG31, MG32. Non détectées : **MG29 et MG30** (LG6-1). |
| LG5-3 | **levé** | [V] LIV-20260930-1040-G a été tirée à 10:41:51Z. Le journal porte « 2026-09-30 10:42 (heure réelle, `date -u`) — G : LIV-20260930-1040-G reçu ». L'accusé fait l'objet d'un commit séparé, `5866338` (10:43:03Z), **antérieur** au commit de code `39d8861` (10:43:48Z).<br>[H] « poussé avant le travail » : l'ordre des poussées n'est pas vérifiable d'ici.<br>[V] LIV-20260930-1300-G a été tirée à 12:58:09Z ; reçue « 12:59 », accusé `b17f472` à 12:59:23Z. |
| LG5-4 | **levé** ; voir LG6-2 | [V] Ligne 4 : « relances 1 à 5 intégrées (la dernière par `561a63e`), clôture proposée … ; Windows non vérifié ».<br>Compte rendu de la mission 2 : « **intégré dans la coordination** … ; **Windows non vérifié** ». L'ancienne phrase « Pas encore intégré dans la coordination ni vérifié sur Windows » est retirée. |
| LG5-5 | **levé** (information) | [V] `verify` de la coordination sur `c08f9af` : `exit=0`, E2E compris. |

**« close » dans la fiche** : [V] `grep -n -i "clos\|clôtur"` sur `docs/chantiers/G-studio-2.md` à `b17f472` ne trouve « close » que pour la **mission 1** (lignes 5 et 54, antérieures). Pour la mission 2, on lit seulement « clôture proposée au propriétaire … décision en attente » (ligne 4) et « Clôture … proposée au propriétaire … (R-38) : décision à lui » (ligne 318). **G n'a pas écrit que sa mission 2 est close.**

## Nouveaux constats (identifiants LG6-1…)

| N° | Gravité | Constat et preuve | Correction proposée [P] |
|---|---|---|---|
| LG6-1 | mineur (tests) | [V] Deux mutations de la note LG5-2 ne sont **pas détectées** par les tests de G (56 réussis). Elles sont l'équivalent, côté workflow, de MG26 et d'un cas de LG5-2 :<br>– **MG29** : champs nécessaires sans fermeture des formules. L'entrée d'une formule citée, pourtant **ajoutée**, est dite « ignorée » ;<br>– **MG30** : champs nécessaires calculés sur toutes les transitions du pack, retirées comprises. Un champ cité seulement par une transition retirée n'est plus dit ignoré, et l'omission redevient silencieuse, ce que LG5-2 voulait éviter.<br>Mes essais les détectent : W3 et E-wf pour MG29 ; W2 et E-wf pour MG30. Le code livré est exact (E-wf : 0 note inexacte). | Compléter le test LG5-2 avec une entrée non citée d'une formule citée (ajoutée, sans « ignoré ») et un champ cité seulement par une transition retirée (note « ignoré »). Cela peut être une suite de la prochaine mission. Ce n'est pas une réserve. |
| LG6-2 | information (documentation) | [V] La ligne 4 (« clôture proposée au propriétaire … décision en attente ») et le statut du compte rendu (« décision à lui ») sont **périmés depuis R-38**. Le propriétaire a répondu vers 12:50Z, et le journal de G le note à 12:59. G a eu raison de ne pas écrire « close » (LIV-20260930-1300-G). | À la clôture, la coordination réécrit ces deux endroits (R-38 : « consigner la clôture … dans … la fiche de suivi »). Rien à demander à G. |
| LG6-3 | information (journal) | [V] Deux imprécisions du journal :<br>– « fusion de `c35d348` (documentation seule) » : la fusion `0745169` est celle de **`1675b8b`**. Ce commit est l'enfant de `c35d348` ; il est lui aussi de la documentation seule (10 fichiers) ;<br>– « Les suites LG5-1 à LG5-4 étaient déjà poussées (`c74e415` et suivants …) » : les suites sont dans `5866338`, `39d8861`, `12eb961` et `a0df17f` ; `c74e415` n'est qu'une fusion.<br>Sans conséquence. | Écrire le commit exact à la prochaine entrée du journal. |

## Mutations

Tests rejoués : `tests/unit/packs.test.ts` et `tests/integration/packs.test.ts` ; puis, pour la colonne « essais », mes essais `zz-lev7-g-essais` (W1 à W5, E-wf, E formulaire). Les témoins sont verts : 56 réussis et 7 réussis. `git status --untracked-files=no` était propre après chaque mutation. Toutes les mutations portent sur `src/core/packs/insert.ts`.

| Mutation | Fichier | Résultat : tests de G ; essais |
|---|---|---|
| MG24 : note « ignoré » du formulaire retirée (LG4-4) | `insert.ts` | **détectée** (1 : LG4-4) ; détectée (E formulaire) |
| **MG25** : note « ignoré » du formulaire aussi pour un champ écarté (LG5-1) | `insert.ts` | **détectée** (1 : LG5-1) ; détectée |
| **MG26** : formulaire, champs nécessaires sans fermeture des formules (LG5-1) | `insert.ts` | **détectée** (1 : LG5-1) ; détectée |
| MG27 : note du workflow retirée (LG5-2) | `insert.ts` | **détectée** (1 : LG5-2) ; détectée (5 : W1 à W4, E-wf) |
| MG28 : note du workflow aussi pour un champ écarté | `insert.ts` | **détectée** (1 : LG5-2) ; détectée (2 : W2, E-wf) |
| **MG29** : workflow, champs nécessaires sans fermeture des formules | `insert.ts` | **non détectée** ; détectée (2 : W3, E-wf) — LG6-1 |
| **MG30** : workflow, champs nécessaires calculés sur toutes les transitions du pack, retirées comprises | `insert.ts` | **non détectée** ; détectée (2 : W2, E-wf) — LG6-1 |
| MG31 : note du workflow avec le texte du formulaire (« non placé dans une section ») | `insert.ts` | **détectée** (1 : LG5-2) ; détectée (5) |
| MG32 : MG29 et MG28 combinées | `insert.ts` | **détectée** (1 : LG5-2) ; détectée (3) |

**Bilan.**
- Sur les tests de G : **7 mutations détectées sur 9**.
- Les corrections de LG5-1 (MG25, MG26) : **2 sur 2**.
- La note de LG5-2 (MG27 à MG32, dont la combinaison MG32) : **4 sur 6**, et **6 sur 6 avec mes essais**.
- **Total avec mes essais : 9 sur 9.**

## Vérité du compte rendu

- [V] **Fichiers** : « `src/core/packs/insert.ts`, `tests/unit/packs.test.ts`, cette fiche » : exact (diff de la fusion). Ces fichiers sont dans l'attribution de G (`UC13.packs-grain-fin` : `src/core/packs/**` ; tests `packs*` ; fiche).
  - Les deux fusions n'apportent que de la documentation de la coordination, déjà dans l'assemblage.
  - Aucune migration, aucune dépendance, aucun fichier du Studio ni du noyau.
  - `check-overlaps` : aucun chevauchement.
- [V] Tableau des suites :
  - « LG5-1 levé … MG25 et MG26 détectées » : exact ;
  - « LG5-2 fait … mutation détectée » : exact pour la suppression de la note (MG27). Deux variantes ne le sont pas (LG6-1) ;
  - « LG5-4 levé » : exact ;
  - « LG5-5 information : rien pour G » : exact.
- [V]/[H] « LG5-3 … poussé avant le travail » : l'ordre des commits est vérifié ; l'ordre des poussées ne l'est pas.
- [H] « `npm run verify` vert sur la base `561a63e` (155 fichiers / 1871 tests Vitest, 74 parcours e2e), `npm run licenses` vert » : non rejoué (consigne). 1 871 = 1 869 + 2 nouveaux tests, ce qui est cohérent.
  - Les résultats sont notés 7 min 5 s après le commit de code (`a0df17f`, 10:50:53Z). C'est plausible, mais non vérifiable.
  - Le `verify` de la coordination sur `c08f9af`, qui contient G, se termine lui par `exit=0`.
- [V] **Horodatages** : voir LG5-3. Les heures réelles sont cohérentes avec les tirs, à la minute.
- [V] **Journal** : les deux imprécisions sont relevées en LG6-3.
- **Limites écrites** : LG5-2 est ajoutée aux limites LG3-3, LG4-1, LG4-3 et LG4-4. « Windows non vérifié » figure en ligne 4 et dans le compte rendu. La limite M10 et M2-G-12 restent.

## Clôture de la mission 2 (R-38)

Je ne décide rien : la décision appartient au propriétaire (R-38), et c'est la coordination qui la consigne.

**Condition de R-38** : les suites LG5-1, LG5-3 et LG5-4 (LG5-2 facultatif) doivent être « poussées par G, vérifiées et intégrées par la coordination (moment C, `npm run verify` sur l'assemblage) ».
- **Poussées** : [V] `b17f472` est sur `origin`.
- **Vérifiées** : ce rapport.
  - LG5-1, LG5-3 et LG5-4 sont levés ; LG5-2 est fait, avec une note exacte.
  - Nouveaux constats : un mineur de tests (LG6-1) et deux informations (LG6-2, LG6-3). **Aucune réserve.**
- **Intégrées** : pas encore. Il reste à la coordination :
  - d'intégrer `b17f472` sur `claude/cool-curie-c6snmd`. La tête est maintenant `e9875fa`, dont les fichiers sont disjoints de ceux de G et de L, donc sans conflit possible ;
  - de faire passer `npm run verify` sur l'assemblage intégré. [V] Il est déjà vert (`exit=0`, E2E compris) sur l'assemblage d'essai `c08f9af`, qui contient G `b17f472`.

**Mon avis** : selon moi, **rien ne s'oppose à la clôture** de la mission 2 de G dès que la coordination aura intégré ces commits et obtenu un `verify` vert sur l'assemblage intégré.
- LG6-1 peut rester une suite de la prochaine mission, comme la coordination l'avait fait pour LG5-1.
- Windows reste « non vérifié », limite écrite dans la fiche et dans R-38.
- [V] G n'a pas écrit « close » pour sa mission 2.

## Verdict

**Levée.**
- LG5-1 est levé : MG25 et MG26 sont détectées par le nouveau test.
- LG5-2 est fait : la note est exacte sur 1 942 cas au hasard, y compris les champs cités seulement par une transition retirée, et la limite est écrite.
- LG5-3 et LG5-4 sont levés : heure réelle, accusé en commit séparé, statut à jour, « Windows non vérifié ».
- La fusion se fait sans conflit, aucun chevauchement n'est trouvé, et les tests ciblés sont verts (127 et 56). Le `verify` de la coordination sur l'assemblage des cinq branches se termine par `exit=0`, `packs.spec` compris.
- Restent un mineur (LG6-1 : MG29 et MG30 ne sont pas couvertes par les tests de G) et des informations (LG6-2 : statut périmé depuis R-38, à réécrire par la coordination à la clôture ; LG6-3 : journal). Aucun n'empêche l'intégration ni, selon moi, la clôture prévue par R-38.

## Suites données par la coordination (2026-09-30)

- **Intégration** : suites de la relance 5 de la mission 2 de G (`5866338` à `b17f472`) fusionnées sur
  `claude/cool-curie-c6snmd` par le commit qui publie cette vérification, avec N, L et K ; `npm run verify` sur l’assemblage (N, L, G, K, règle d’automatisation `36cdf33`) : vitest 1 886 tests réussis, 7 ignorés (156 fichiers, 1 ignoré) ; e2e 76 réussis, 1 ignoré (bac à sable non root, connu) ; sortie 0.
- **Clôture de la mission 2 (décision R-38 du propriétaire, `docs/coordination/reponses/REP-20260930-1255-R-38.md`)** :
  la condition est remplie (suites poussées, vérifiées ci-dessus, intégrées, `npm run verify` vert sur l'assemblage).
  **La mission 2 du chantier G est close** par ce commit, dans la forme de R-32 : périmètre de la mission seulement ; ni
  validation finale du chantier ni des cas d'usage ; ni diffusion ; **Windows non vérifié** ; limites gardées dans la
  fiche et dans `ECARTS.md` (EC-39). Statut de la fiche de G réécrit par la coordination (LG6-2), annoncé au journal de la
  fiche (P-6).
- **Suites** : LG6-1 (MG29, MG30 dans les tests de G) et LG6-3 (journal) : à la mission suivante de G (moment A de la
  vague 7, §4 : pack apporté par extension côté packs).
