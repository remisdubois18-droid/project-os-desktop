# Vérification ciblée de levée : relance 4 de la mission 2 du chantier G

- Publication : texte du rapport rendu par le relecteur (agent indépendant de la coordination, en lecture seule), reproduit par la coordination sans modification de fond. Suites données par la coordination en fin de document.

**Date : 2026-09-29.** J'ai travaillé en lecture seule sur le dépôt principal : ni commit, ni push, ni checkout, ni écriture ; seuls des `git fetch` ont été faits, et `git status` du dépôt principal est vide au début et à la fin. Le travail s'est fait dans le worktree jetable `$SP/lev5-G` (sur `03da945`, lien vers `$SP/wt-ec25/node_modules`), retiré à la fin (lien supprimé, `git worktree remove --force`, puis `git worktree prune`) ; la cible `wt-ec25/node_modules` est intacte. Les essais n'ont pas été versionnés ; leur copie, avec le script des mutations, est dans `$SP/essais-mc5-G.test.ts.txt`. La vérification de L a tourné en même temps dans un autre worktree (charge de 5 à 14 sur 4 cœurs pendant cette revue).

**Têtes vérifiées**
- Chantier G (`origin/claude/chantier-g-studio-2`) : **`5119883`** au début et à la fin. Commits non intégrés, tous de parent direct `03da945` (avance rapide) :
  - `ccf53f6` (16:13:46Z) : code et tests ;
  - `30b5c02` (16:15:40Z) : fiche (LG3-5, limites LG3-2 et LG3-3, journal, compte rendu) ;
  - `5119883` (16:22:06Z) : fiche, résultats de vérification.
- Assemblage (`origin/claude/cool-curie-c6snmd`) : **`03da945`** au début (tête indiquée par la coordination). Pendant la vérification, il est passé à **`421b544`** (22:20:47Z, décisions R-35 à R-37). Ce commit ne touche que 9 fichiers de documentation de la coordination, aucun fichier de G. `git merge-tree --write-tree 421b544 origin/claude/chantier-g-studio-2` passe sans conflit. Tête à la fin : `421b544`.
- Fusion à blanc : `03da945` + `git merge --no-edit origin/claude/chantier-g-studio-2` donne une **avance rapide** vers `5119883`. Le diff compte 3 fichiers, +205 −24 : `docs/chantiers/G-studio-2.md`, `src/core/packs/insert.ts`, `tests/unit/packs.test.ts`.
- Assemblage d'essai de la coordination : `wt-mc5` `0261250` (22:17:33Z), qui contient G `5119883`, L `f070d49`, K, M et N.

## Commandes et résultats exacts

| Commande | Où | Résultat |
|---|---|---|
| `node scripts/controle/check-overlaps.mjs --chantier G` | lev5-G | Sortie 0, sur l'assemblage `421b544` lu par le script.<br>Bloquants nouveaux 0, déjà connus 0, à examiner 0, informations 0.<br>Note : « G : `5119883`, base commune `03da945`, 3 commit(s) non intégré(s) ».<br>**« Verdict : aucun chevauchement trouvé »**. |
| `npm run typecheck` | lev5-G, avant l'ajout des essais | Sortie 0. |
| `node scripts/check-boundaries.mjs` | lev5-G | « Frontières d'architecture : conformes. » |
| `npx vitest run tests/unit/packs.test.ts tests/integration/packs.test.ts tests/integration/studio.test.ts tests/unit/migrations-frozen.test.ts tests/integration/extensions.test.ts` | lev5-G | **5 fichiers réussis ; 122 tests réussis, 1 ignoré (123)**, 41,6 s. |
| `npx vitest run tests/unit/packs.test.ts tests/integration/packs.test.ts` | lev5-G | **52 tests réussis** (47 avant la relance, 5 nouveaux). |
| Mes essais `zz-lev5-g` : A (formulaire, workflow), B (N1, N1c), C, D (×4) | lev5-G | **9 tests réussis**. Relevés dans `$SP/lev5-G-essais-releves.log`. |
| Essais de la revue précédente (`zz-lev-g3` : E9a, E9b, E9c, E10, E2b, E6, N1, N1b, N2, N3, E11) rejoués tels quels | lev5-G | **17 tests réussis**. Les invariants de E9a, E9c et E10 tiennent. |
| Script de mutations `lev5G/mutations.py` sur les tests de G (22 mutations et un témoin) | lev5-G | Voir « Mutations ». `git status -- src` propre après chacune (23 fois sur 23). |
| MG7 et MG11 rejouées contre mes essais, résultats de N1c comparés à ceux sans mutation | lev5-G | 2 972 cas : **0 différence** pour MG7, pour MG11, et pour le témoin. |
| Journal de la coordination `$SP/mc5-verify.log` (terminé à 22:29:53Z) | `wt-mc5` `0261250` (cinq branches) | **`exit=0`**. Frontières conformes. `--statique` : 0 bloquant, 5 informations (CH-33, CH-08, hors G). Vitest : **155 fichiers réussis, 1 ignoré ; 1 840 tests réussis, 7 ignorés**, 164,1 s. E2E : **72 réussis, 1 ignoré**, 8,9 min. Sont verts `packs.spec`, `studio.spec` (packs) et `studio-2.spec` (×2). |

## État des constats de la revue précédente

| N° | État | Preuve |
|---|---|---|
| LG3-1 | **levé** | [V] Le test « LG3-1 (MG4, MG9) » reprend E9a : une transition `gte calc 1`, où `calc` est une copie calculée écartée ; une autre `non(une parmi(livrable, note))` ; une troisième qui ne cite que `note`. Seule la troisième est gardée, et chaque refus a sa note. **MG4 et MG9 sont maintenant détectées** (1 échec chacune). |
| LG3-2 | **levé** (réessai et limite écrite) | [V] Après le retrait d'une transition par ronde, chaque transition retirée est réessayée une à une ; un nouveau passage a lieu tant qu'une transition revient (`insert.ts`, boucle `changed`). La boucle s'arrête : chaque passage qui continue ajoute une transition, et il y en a un nombre fini.<br>– **N1 rejoué** : `["b>c"]` dans les deux ordres.<br>– **N1c** (2 972 cas, générateur de N1b) : 2 689 transitions retirées. Aucune ne pouvait être ajoutée seule. Aucun résultat ne diffère entre l'ordre direct et l'ordre inverse. Aucun résultat n'est plus petit que le maximum trouvé par force brute.<br>Le test « ne dépend plus de l'ordre » détecte MG10 (réessai supprimé). La fiche écrit la limite (« pas garanti maximal dans tous les cas »). |
| LG3-3 | **levé** | [V] Le plan définitif est refait sur la fermeture des champs encore placés (formulaire) ou encore cités par les transitions gardées (workflow). Les écarts du premier plan restent expliqués.<br>– **A, formulaire** (1 779 cas, dont 715 avec écarts ; les sections ne placent qu'une partie des champs) : **0 copie orpheline**, 0 champ placé perdu, 0 citation sans rapport.<br>– **A, nouveau workflow** (1 762 cas, 647 transitions retirées) : **0 copie orpheline**, 0 clé citée absente du type.<br>– **E11a et E11b rejoués** : aucun champ ajouté. Dans E11b, aucun formulaire n'est créé.<br>MG12, MG13, MG14, MG15 et MG19 sont détectées. Reste LG4-2 (MG20). |
| LG3-4 | **levé** | [V] Une section dont aucun champ n'est inséré donne maintenant « Section « Liens » non créée : ses champs ne sont pas insérés. » (N3, E11b). MG16 et MG17 sont détectées. Cas mixte restant : LG4-1. |
| LG3-5 | **levé** | [V] Fiche, lignes 335-337 : « une copie calculée qui en dépend n'est pas insérée et une transition qui le cite n'est pas ajoutée … l'insertion n'est pas refusée pour autant ». « Un champ réutilisé garde sa définition … » est de nouveau une puce (ligne 357). |
| LG3-6 | information (suivie) | [V] Le coût a environ doublé avec le réessai : voir LG4-3. |
| LG3-7 | **levé** | [V] « Aucun ajout fait : le workflow est inchangé. » Test dédié ; MG18 détectée. |

## Nouveaux constats (identifiants LG4-1…)

Étiquettes : [V] fait vérifié, [H] hypothèse, [P] proposition.

| N° | Gravité | Constat et preuve | Correction proposée [P] |
|---|---|---|---|
| LG4-1 | mineur (message) | [V] Cas d'une section du pack qui contient un champ écarté (`livrable`, type absent) et un champ réutilisé déjà placé (`n`) : on obtient « Section « Liens » non créée : **tous ses champs sont déjà placés**. » C'est faux pour `livrable` (essai D, « section mixte »). La note « Champ « Livrable lié » non inséré … » est bien présente à côté, donc l'utilisateur est informé. | Tester `section.fields` plutôt que `keys` : « ses champs sont déjà placés ou ne sont pas insérés ». |
| LG4-2 | mineur (tests) | [V] **MG20 non détectée**. Si l'on ne reprend pas les écarts du premier plan dans `insertWorkflow` (`skipped: first.skipped` retiré), la note « Champ « Livrable lié » non inséré : le type référencé … n'existe pas » disparaît (essai D, E11a, relevé sous MG20). Il ne reste que la note de la transition. Aucun test de G ne vérifie cette note pour un nouveau workflow. Le côté formulaire (MG19), lui, est détecté. | Ajouter cette note aux attentes du test E11a (LG3-3). |
| LG4-3 | information | [V] **Coût** (essai C, même construction que N2, charge d'environ 12) :<br>– 20 transitions et 3 types : 11 ms ;<br>– 60 et 5 : 244 ms ;<br>– 120 et 10 : **1 282 ms**.<br>La revue précédente relevait 4, 100 et 595 ms. Le calcul est refait dans le rendu (`useMemo` de `StudioInsert.tsx`) à chaque choix. [H] Le cas de 120 transitions toutes en désaccord est rare. | Rien d'urgent (voir LG3-6). |
| LG4-4 | information | [V] **Changement de comportement voulu par LG3-3** : dans un formulaire du pack, un champ ni placé ni cité n'est plus ajouté, et aucune note ne le dit (essai D, « non placé » : `libre` ignoré, notes « Champs ajoutés … : A (a) » seulement). La limite LG3-3 de la fiche le décrit. Les packs produits par le produit ne contiennent pas de tels champs : `elements.ts:37` exporte la fermeture des champs placés. [H] Seul un pack modifié à la main est concerné. | Éventuellement, une note « champ du pack non placé : ignoré ». |

## Mutations

Tests rejoués : `tests/unit/packs.test.ts` et `tests/integration/packs.test.ts`. Le témoin MR0 (aucune mutation) est vert : 52 réussis. `git status -- src` était propre après chaque mutation.

| Mutation | Fichier | Résultat |
|---|---|---|
| MR4 : copie suffixée reprise sans contrôle du libellé | `remap.ts` | détectée (1) |
| MR5 : rangs appliqués champ par champ | `remap.ts` | détectée (1) |
| MR6 : ancre `^` du suffixe retirée | `remap.ts` | détectée (1) |
| MR9b : plan appliqué = plan de toutes les transitions choisies, avant retraits | `insert.ts` | détectée (2 : MR9 et LG3-2) |
| MR14 : pseudo-champ `category` cherché au premier niveau seulement | `insert.ts` | détectée (1) |
| MG1 : filtre des transitions (nouveau workflow) retiré | `insert.ts` | détectée (3) |
| MG2 : boucle d'écart des copies calculées retirée | `remap.ts` | détectée (3) |
| MG4 : copie calculée écartée ignorée par le filtre des transitions (LG3-1) | `insert.ts` | **détectée** (1) |
| MG6 : note des libellés identiques retirée | `insert.ts` | détectée (1) |
| MG7 : toutes les transitions en désaccord retirées d'un coup | `insert.ts` | non détectée ; **aucune différence** de résultat sur les 2 972 cas de N1c (conforme à ce que dit G) |
| MG9 : filtre des transitions au premier niveau seulement (LG3-1) | `insert.ts` | **détectée** (1) |
| MG10 : réessai des transitions retirées supprimé (LG3-2) | `insert.ts` | détectée (1) |
| MG11 : réessai en un seul passage | `insert.ts` | non détectée ; aucune différence sur les 2 972 cas de N1c (mutation équivalente sur ce générateur) |
| MG12 : formulaire, plan définitif sur tous les champs du pack (LG3-3) | `insert.ts` | détectée (1) |
| MG13 : formulaire, champs placés sans suivre les formules (LG3-3) | `insert.ts` | détectée (2) |
| MG14 : workflow, plan définitif sur tous les champs du pack (LG3-3) | `insert.ts` | détectée (1) |
| MG15 : workflow, champs cités lus avant le retrait des transitions (LG3-3) | `insert.ts` | détectée (1) |
| MG16 : « ses champs ne sont pas insérés » pour toute section non créée (LG3-4) | `insert.ts` | détectée (1) |
| MG17 : ancien message pour une section écartée (LG3-4) | `insert.ts` | détectée (1) |
| MG18 : ancien message « Aucun ajout choisi » (LG3-7) | `insert.ts` | détectée (1) |
| MG19 : formulaire, écarts du premier plan non repris | `insert.ts` | détectée (2) |
| MG20 : workflow, écarts du premier plan non repris | `insert.ts` | **non détectée** ; la note de l'écart disparaît (LG4-2) |

**Bilan : 19 mutations détectées sur 22 par les tests de G.** Des trois restantes, MG7 et MG11 n'ont changé aucun résultat sur 2 972 cas ; seule MG20 change un comportement visible (une note) sans être détectée. Pour les corrections de la relance 4 (MG4, MG9, MG10 à MG20), 11 mutations sur 13 sont détectées, soit 11 sur 12 parmi celles qui changent le résultat (MG11 n'en change aucun).

## Vérité du compte rendu

- [V] **Fichiers** : les 3 fichiers annoncés sont exacts (`src/core/packs/insert.ts`, `tests/unit/packs.test.ts`, fiche). Ils sont dans l'attribution de G (`UC13.packs-grain-fin` : `src/core/packs/**`). Il n'y a aucune migration, aucune dépendance nouvelle, aucun fichier du Studio ni du noyau.
- [V] **Tests** : les 5 nouveaux tests existent et passent (52 contre 47). Leurs scénarios sont ceux annoncés.
- [V] « MG4 et MG9 détectées » : exact.
- [V] « Mutations rejouées par script … détectées » : exact pour celles que j'ai rejouées (MG4, MG9, réessai MG10, plan refait MG12 à MG15, messages MG16 à MG18, R2-G-1 MG1 et MG2). Non rejouée : « M9 » (nom non retrouvé) [H].
- [V] « Retirer d'un coup … ne change plus le résultat » : confirmé sur 2 972 cas (MG7 : 0 différence). Ce n'est pas démontré en général [H].
- [V] **Horodatages** : la livraison a été tirée à 16:11:01Z ; `ccf53f6`, à 16:13:46Z, a pour parent `03da945` (16:11:41Z). Le journal de la fiche porte « 16:15 — LIV-20260929-1615-G reçu » : c'est l'heure du commit de fiche `30b5c02`. Il n'y a pas de commit d'accusé séparé avant le travail. C'est sans conséquence.
- [H] « `npm run verify` vert sur la base `03da945` (153 fichiers, 1 813 tests, 71 e2e) » : non rejoué, faute de pouvoir lancer `verify` ici. Une liste par `vitest list` n'a pas donné de compte fiable. Le journal de la coordination sur les cinq branches se termine par `exit=0` (1 840 tests, 72 e2e).
- **Limites écrites** : LG3-2 (non garanti maximal) et LG3-3 (copies limitées aux champs placés ou cités) sont présentes. Ne sont pas écrits : LG4-1 (message du cas mixte) et LG4-4 (champ non placé ignoré sans note).

## Verdict

**Levée.**
- LG3-1 à LG3-5 et LG3-7 sont levés, preuves à l'appui :
  - MG4 et MG9 sont détectées ;
  - l'ordre n'a plus d'effet sur 2 972 cas ;
  - aucune copie orpheline sur 3 541 cas.
- 19 mutations sur 22 sont détectées ; les deux mutations sans effet mesuré sont documentées.
- La fusion est une avance rapide, sans conflit avec `421b544`. Aucun chevauchement n'est trouvé. Le `verify` de la coordination sur les cinq branches se termine par `exit=0`.
- Restent deux points mineurs (LG4-1, message ; LG4-2, test d'une note) et deux informations (LG4-3, LG4-4). Aucun n'empêche l'intégration.

## Suites données par la coordination (2026-09-29)

- **Intégration** : relance 4 de la mission 2 de G (`5119883`) fusionnée sur `claude/cool-curie-c6snmd` par le commit
  qui publie cette vérification, avec K, M, N et L ; `npm run verify` sur l’assemblage final (cinq branches, libellés du journal, version 0.7.0) : vitest 1 840 tests réussis, 7 ignorés (155 fichiers, 1 ignoré) ; e2e 72 réussis, 1 ignoré (bac à sable non root, connu) ; sortie 0.
- **Relance suivante (mineurs)** : LG4-1 (message d'une section mixte), LG4-2 (note de l'écart attendue dans le test
  E11a, mutation MG20), LG4-4 (facultatif : note « champ du pack non placé : ignoré »). LG4-3 : information. Après
  cette relance, si la vérification est propre, la coordination proposera au propriétaire la clôture de la mission 2
  de G (EC-39).
