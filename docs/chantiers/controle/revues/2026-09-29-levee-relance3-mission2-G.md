# Vérification ciblée de levée : relance 3 de la mission 2 du chantier G

- Publication : texte du rapport rendu par le relecteur (agent indépendant de la coordination, en lecture seule), reproduit par la coordination sans modification de fond. Suites données par la coordination en fin de document.

**Date : 2026-09-29.** J'ai travaillé en lecture seule sur le dépôt principal : ni commit, ni push, ni checkout, ni écriture. `git status` est vide au début et à la fin. Mon travail s'est fait dans le worktree jetable `$SP/lev-G`, sur `c3fd00d`, avec un lien vers `wt-ec25/node_modules`. J'ai retiré le lien, puis le worktree (`git worktree remove --force`, puis `git worktree prune`). Les essais n'ont pas été versionnés ; leur copie est dans `$SP/essais-lev-G.test.ts.txt`. Les essais de la revue précédente (`$SP/essais-mc2-G.test.ts.txt`) ont été rejoués tels quels.

**Têtes vérifiées**
- Chantier G (`origin/claude/chantier-g-studio-2`) : **`f5324f8`** au début et à la fin. Commits `d161651` (code et tests), `54c52cd` (fiche), `46b93cc` (fusion de `c3fd00d` par G) et `f5324f8` (fiche : résultats).
- Assemblage (`origin/claude/cool-curie-c6snmd`) : **`c3fd00d`** au début et à la fin.

**Fusion à blanc**
- `$SP/lev-G` = `c3fd00d` + `git merge --no-edit origin/claude/chantier-g-studio-2` : **avance rapide**, puisque G contient déjà `c3fd00d`. 5 fichiers, +251 −31 : `docs/chantiers/G-studio-2.md`, `src/core/packs/{index,insert,remap}.ts`, `tests/unit/packs.test.ts`.
- `git merge-tree --write-tree` de G avec K `117e697`, M `363866c`, N `9af5d95` et L `c48bcf0` : sans conflit.
- Assemblage de la coordination `wt-mc3` `e4680bc` (cinq branches) : son journal est résumé ci-dessous.

## Commandes et résultats exacts

| Commande | Où | Résultat |
|---|---|---|
| `node scripts/controle/check-overlaps.mjs --chantier G` | lev-G | Sortie 0. Assemblage `c3fd00d`. Bloquants nouveaux 0, déjà connus 0, à examiner 0, informations 0. Note : « G : base commune c3fd00d, 4 commit(s) non intégré(s) ». **« Verdict : aucun chevauchement trouvé »**. |
| `npm run typecheck` | lev-G, avant l'ajout des essais | Sortie 0. |
| `node scripts/check-boundaries.mjs` | lev-G | « Frontières d'architecture : conformes. » |
| `npx vitest run tests/unit/packs.test.ts tests/integration/packs.test.ts tests/integration/studio.test.ts tests/unit/migrations-frozen.test.ts tests/integration/extensions.test.ts` | lev-G | **5 fichiers réussis ; 115 tests réussis, 1 ignoré (116)**, 18,1 s. Les deux fichiers de packs comptent 47 tests, contre 38 avant la relance : 9 nouveaux. |
| Mes essais `zz-lev-g3` (E9a, E9b, E9c, E10, E2b, E6 inverse, N1, N1b, N2, N3, E11) | lev-G | **17 tests réussis.** Ce sont des relevés ou des invariants. Journaux : `$SP/lev-G-essais*.log`. |
| Essais de la revue précédente rejoués (19 tests) | lev-G | 18 réussis, 1 en échec : E2, invariant « clé du pack gardée si libre », mis en défaut par `category` → `category_2`. C'est le **changement voulu** par R2-G-3, pas un défaut. E4 (3 000 cas) : 6 008 transitions gardées, 2 403 refusées, 0 refus global, invariant de R1-G-2 respecté. La revue précédente, avec le même générateur, relevait 5 979 gardées. |
| Script de mutations `levG3/mutations.py` sur les tests de G | lev-G | Voir « Mutations ». `git status -- src` propre après chaque mutation. |
| Journal de la coordination `$SP/verify-mc3.log` (terminé) | `wt-mc3` `e4680bc` | **`exit=0`**. Frontières conformes. Vitest : 153 fichiers réussis, 1 ignoré ; 1 806 tests réussis, 7 ignorés. E2E : 71 réussis, 1 ignoré. Sont verts `packs.spec`, `studio.spec` (packs) et `studio-2.spec` (×2). |

## État des constats de la revue précédente

| N° | État | Preuve |
|---|---|---|
| R2-G-1 (réserve) | **levé** | [V] **E9a** : nouveau workflow vers un type qui a `livrable` en texte et `calc` saisi, tous deux sans rapport avec le pack. Trois transitions sont **non ajoutées**, chacune avec une note : celle qui cite `livrable` directement, celle qui le cite dans `non(une parmi(…))`, et celle qui cite `calc`, copie calculée écartée parce que sa formule cite `livrable`. Les deux autres transitions sont gardées. Aucune condition ne cite `livrable` ni `calc`. `issues: []`.<br>**E9b** (compléter) : les trois mêmes transitions sont refusées.<br>**E9c** (formulaire) : quatre copies calculées ne sont pas insérées, chacune avec une note : citation directe, `si` avec `toutes`/`non` imbriqués, `coalesce(livrable…)`, et une chaîne (`double` qui cite `calc`). Seules les formules qui citent `note` restent.<br>**E10**, tirage au hasard : 1 761 formulaires et 1 772 nouveaux workflows, 0 refus. Chaque clé citée par le contenu ajouté vient d'un champ du pack non écarté, de même nature, de même libellé ou de même clé. 324 copies calculées écartées, 493 transitions retirées.<br>Terminaison de la boucle de `planFields` (lecture) : chaque tour qui continue ajoute une clé nouvelle à `dropped`, donc le nombre de tours est borné par le nombre de champs.<br>Mutations MG1, MG2, MG3 et MG8 détectées. Restes : LG3-1 et LG3-3. |
| R2-G-2 | **levé** (note et limite) | [V] **E2b** : la note « plusieurs champs du pack s'appellent « A » » apparaît à la 1re insertion, à la 2e, et aussi en complétant un workflow. L'interversion demeure (`a→a_2`, `a_2→a_2_2`, puis `a_2→a_2`, `a→a_3`, copie `a_3`), mais la fiche la décrit comme une limite. MG6 détectée. |
| R2-G-3 | **levé** | [V] **E6 inverse** : copie `category_2`, aucun champ `category` ajouté, workflow du type inchangé ; la 2e insertion reprend `category_2` sans nouvelle copie.<br>**E6b** : les conditions du pack, même imbriquées (`non`), sont remappées vers `category_2`.<br>**E6c** (compléter, un type avec un vrai `category` de même nature et un type sans) : transition refusée, avec une note, ce qui est prudent.<br>MG5 détectée. |
| R2-G-4 | **levé** | [V] MR4, MR5, MR6, MR9 et MR14 sont chacune détectées par un test de G. |
| R2-G-5 | **levé** | [V] L'entrée de journal est sous « Journal de la mission 2 », la ligne 4 est à jour, la ligne vide est ajoutée. Les en-têtes de `remap.ts`, `insert.ts` et `index.ts` sont corrigés : `newField` et `uniqueFieldKey` ne sont plus cités que pour dire qu'ils ne servent plus. Nouveau reste dans la fiche : LG3-5. |
| R2-G-6, R2-G-7, R2-G-9 | clos par la coordination | Rien à vérifier. |
| R2-G-8 | levé (hors G) | [V] Le journal de la coordination sur les cinq branches se termine avec `exit=0`, `meetings.spec` compris. |

## Nouveaux constats (identifiants LG3-1…)

| N° | Gravité | Constat et preuve | Proposition [P] |
|---|---|---|---|
| LG3-1 | mineur (tests) | [V] Deux variantes réelles de R2-G-1 ne sont **pas détectées** par les tests de G (47 réussis) :<br>– **MG4** : pour un nouveau workflow, seules les références écartées sont comptées, pas les copies calculées écartées ;<br>– **MG9** : la citation n'est cherchée qu'au premier niveau, pas dans `non`, `toutes` ou `une parmi`.<br>Le code livré est correct (E9a, E10). Mes essais détectent les deux mutations (E9a et E10 échouent) : sous MG4, la transition garde `gte calc 1` et teste le champ `calc` sans rapport. | Reprendre E9a (transition sur une copie calculée écartée, citation imbriquée) comme test. |
| LG3-2 | mineur | [V] Le retrait « une transition par ronde, la première en désaccord dans l'ordre du pack » **dépend de l'ordre**. **N1**, scénario du test MR9 :<br>– dans l'ordre du test, `b>c` est gardée ;<br>– dans l'ordre inverse, les deux transitions sont retirées, alors que `b>c` seule est acceptée.<br>**N1b** (3 000 cas, générateur E4) : 38 transitions retirées sur 2 727 auraient pu être gardées avec toutes celles qui l'ont été. Le « retrait trop large » annoncé comme corrigé ne l'est donc qu'en partie. Aucun champ sans rapport n'est jamais testé, et chaque refus est expliqué. | Après la boucle, réessayer une à une les transitions retirées et les regarder si l'accord tient. Sinon, écrire la limite. |
| LG3-3 | mineur | [V] Effet de la correction de R2-G-1 : des **copies que plus rien ne cite** restent.<br>– **E11a** (nouveau workflow) : la seule transition qui citait `note` est retirée (elle citait aussi `livrable`), mais `note` est ajouté au type (« Champs ajoutés : Note (note) »).<br>– **E11b** (formulaire) : `calc` est écarté, mais son entrée `n`, qui n'était placée dans aucune section, est ajoutée. Aucun formulaire n'est créé, et le type reçoit un champ orphelin.<br>C'est contraire au principe « aucune copie inutile » que `completeWorkflow` respecte. | Refaire le plan sur la fermeture des champs encore cités ou placés, après les écarts. |
| LG3-4 | mineur (message) | [V] Une section dont tous les champs sont écartés donne « Section « Liens » non créée : **tous ses champs sont déjà placés** », ce qui est faux (N3). C'est aussi le cas de l'ancien E9c, où la section S n'est pas créée. | Message distinct : « ses champs ne sont pas insérés ». |
| LG3-5 | mineur (fiche) | [V] La limite des lignes 332-333, « une formule qui en dépend rendra alors l'insertion invalide (refusée, erreurs affichées) », est contredite par R2-G-1 : la copie n'est plus insérée, l'insertion n'est pas refusée. La ligne « Un champ réutilisé garde sa définition … » est désormais rattachée à la puce R2-G-3. | Corriger les deux passages. |
| LG3-6 | information | [V] Terminaison et coût. La boucle de `completeWorkflow` fait au plus \|transitions choisies\| + 1 rondes : chaque ronde retire une transition ou s'arrête. Mais il y a maintenant une ronde par transition retirée. **N2** (toutes les transitions en désaccord, charge de 10 à 17) : 20 transitions et 3 types, 21 rondes, 4 ms ; 60 et 5, 61 rondes, 100 ms ; 120 et 10, 121 rondes, 595 ms. Ancien E5b : 524 ms, 105 transitions gardées. La revue précédente relevait 75 à 119 ms, sous une autre charge [H]. Le calcul est refait dans le rendu (`useMemo` de `StudioInsert.tsx`) à chaque choix. | Rien d'urgent. Éventuellement retirer d'un coup les transitions dont le désaccord ne dépend d'aucune autre. |
| LG3-7 | information | [V] « Aucun ajout choisi : le workflow est inchangé. » s'affiche quand des transitions ont été choisies mais toutes refusées (E3, E6c, N1). La formulation date d'avant la relance. | « Aucun ajout fait ». |

## Mutations

Tests rejoués : `tests/unit/packs.test.ts` et `tests/integration/packs.test.ts`. Le témoin MR0 (aucune mutation) est vert : 47 réussis.

| Mutation | Fichier | Résultat |
|---|---|---|
| MR4 : copie suffixée reprise sans contrôle du libellé | `remap.ts` | détectée (test MR4) |
| MR5 : rangs appliqués champ par champ | `remap.ts` | détectée (test MR5) |
| MR6 : ancre `^` du suffixe retirée | `remap.ts` | détectée (test MR6) |
| MR9 : plan appliqué = premier plan, avant les retraits | `insert.ts` | détectée (test MR9) |
| MR14 : pseudo-champ `category` cherché au premier niveau seulement | `insert.ts` | détectée (test MR14) |
| MG1 : filtre des transitions (nouveau workflow) retiré | `insert.ts` | détectée (E9a) |
| MG2 : boucle d'écart des copies calculées retirée | `remap.ts` | détectée (E9c) |
| MG3 : écart non transitif | `remap.ts` | détectée (E9c) |
| MG4 : copie calculée écartée ignorée par le filtre des transitions | `insert.ts` | **non détectée** ; détectée par mes E9a et E10 |
| MG5 : `category` jamais évité | `remap.ts` | détectée |
| MG6 : note des libellés identiques retirée | `insert.ts` | détectée |
| MG7 : retour au retrait de toutes les transitions en désaccord à la fois | `insert.ts` | détectée (test MR9) |
| MG8 : copies écartées ajoutées quand même | `remap.ts` | détectée (E9c) |
| MG9 : filtre des transitions au premier niveau seulement | `insert.ts` | **non détectée** ; détectée par mes E9a et E10 |

**Bilan : MR4, MR5, MR6, MR9 et MR14 sont toutes détectées par les tests de G (5 sur 5). Pour les corrections de la relance 3, 7 mutations sur 9 sont détectées par les tests de G, et 9 sur 9 avec mes essais** (mon témoin est vert : 13 réussis).

## Vérité du compte rendu

- [V] **Fichiers** : les 5 fichiers annoncés sont exacts (`src/core/packs/{remap,insert,index}.ts`, `tests/unit/packs.test.ts`, fiche), tous attribués à G. Aucune migration, aucune dépendance, aucun fichier du Studio ni du noyau.
- [V] **Tests** : les 9 nouveaux tests existent et passent. Leurs scénarios sont ceux décrits.
- [V] « R2-G-1 à R2-G-5 levés » : exact, avec deux restes, LG3-5 dans la fiche et LG3-1 dans les tests.
- [V] « L'essai MR9 a fait apparaître un retrait trop large … une transition retirée par ronde » : c'est une amélioration réelle (E4 : 29 transitions de plus sont gardées), mais le résultat dépend de l'ordre (LG3-2).
- [V] Les mutations annoncées comme détectées le sont bien pour celles que j'ai rejouées. Les variantes MG4 et MG9 ne sont pas couvertes.
- [H] « `npm run verify` vert sur `d1f6784` (146 fichiers, 1 724 tests, 68 parcours e2e) » : non rejoué. Le journal de la coordination sur les cinq branches se termine avec `exit=0`.
- **Limites écrites** : celles de R2-G-1, R2-G-2 et R2-G-3 sont présentes. Ne sont pas écrites : LG3-2 et LG3-3. Une limite est périmée : LG3-5.

## Verdict

**Levée sous réserves.**
- La seule réserve, R2-G-1, est levée, preuves à l'appui : E9a, E9b, E9c, et 3 533 cas tirés au hasard sans aucune citation d'un champ écarté.
- R2-G-2 à R2-G-5 sont levés. MR4, MR5, MR6, MR9 et MR14 sont détectées par les tests de G.
- Les boucles s'arrêtent toujours. La fusion se fait sans conflit, aucun chevauchement n'est trouvé, et le `verify` de la coordination sur les cinq branches se termine avec `exit=0`.

Les réserves sont mineures et aucune n'est bloquante :
- LG3-2 et LG3-3 sont des effets des corrections : le retrait dépend de l'ordre, et des copies deviennent inutiles.
- LG3-1 : deux variantes non testées.
- LG3-4 et LG3-5 : un message et la fiche.
- LG3-6 et LG3-7 sont des informations.

## Suites données par la coordination (2026-09-29)

- **Intégration** : relance 3 de la mission 2 de G (`f5324f8`) fusionnée sur `claude/cool-curie-c6snmd` par le commit
  qui publie cette vérification, avec K, M, N et L ; `npm run verify` sur l'assemblage des cinq branches (K, M, N, L, G) : vitest 1 806 tests réussis, 7 ignorés ; e2e 71 réussis, 1 ignoré ; sortie 0.
- **Relance 4 de G** : LG3-1 (tests MG4, MG9), LG3-2 (retrait dépendant de l'ordre : réessai ou limite), LG3-3 (copies
  que plus rien ne cite), LG3-4, LG3-5 (message, fiche) ; LG3-6, LG3-7 (informations).
