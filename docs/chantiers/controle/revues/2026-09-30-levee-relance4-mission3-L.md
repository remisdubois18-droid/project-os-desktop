# Vérification ciblée de levée : relance 4 de la mission 3 du chantier L

- Publication : texte du rapport rendu par le relecteur (agent indépendant de la coordination, en lecture seule), reproduit par la coordination sans modification de fond. Suites données par la coordination en fin de document.

**Date : 2026-09-30** (travail fait de 09:40Z à 10:20Z ; le modèle de rapport indiquait 2026-09-29). J'ai travaillé en lecture seule sur le dépôt principal : ni commit, ni push, ni checkout, ni écriture dans ses fichiers. Seul un `git fetch -q origin` a été fait à 09:40Z (références distantes seulement). `git status` du dépôt principal était vide au début et à la fin.

Le travail s'est fait dans le worktree jetable `$SP/lev6-L` (sur `9124e7f`, avec un lien vers `$SP/wt-ec25/node_modules`). À la fin, j'ai supprimé le lien, puis retiré le worktree (`git worktree remove --force`, puis `git worktree prune`) à 10:20Z. La cible `wt-ec25/node_modules` est intacte (260 entrées).

Les essais n'ont pas été versionnés. Leur copie, avec le script des mutations et toutes les mesures, est dans `$SP/essais-mc6-L.test.ts.txt`.

Écriture hors de mon espace, à signaler : de 09:47:03Z à 09:49Z environ, j'ai lancé 3 boucles de calcul `node` pour le passage « sous charge » demandé. [H] Elles ont pu ralentir les essais d'autres relecteurs pendant ces deux minutes. Le `verify` de la coordination était déjà fini (09:42:24Z). Je n'ai supprimé aucun dossier `/tmp/bombe-*`.

La charge a varié de 1,3 à 11,8 sur 4 cœurs, car d'autres relecteurs travaillaient en même temps.

**Têtes vérifiées**
- Chantier L (`origin/claude/chantier-l-formats`) : **`bc1472e`** au début (09:40Z) et à la fin (`git ls-remote`, 10:20Z). Commits non intégrés, sur la base commune `95d065a` :
  - `3a1bd85` (23:59:00Z) : tests, fixture, fiche ;
  - `bc1472e` (23:59:14Z) : compte rendu.
- Assemblage (`origin/claude/cool-curie-c6snmd`) : **`9124e7f`** au début et à la fin.
- Fusion à blanc : `9124e7f` + `git merge --no-edit origin/claude/chantier-l-formats` donne la fusion locale `8f3fb12`, **sans conflit**. Elle touche 4 fichiers (+128 −9) :
  - `docs/chantiers/L-formats.md` ;
  - `tests/fixtures/formats/timing-alloc.ts` (nouveau) ;
  - `tests/unit/formats-mission3-relance2.test.ts` ;
  - `tests/unit/formats-robustesse-8.test.ts`.
- Assemblage d'essai de la coordination : `wt-mc6` `50ac077` (09:38:22Z). Il contient L `bc1472e`, avec K, M, N et G.

## Commandes et résultats exacts

| Commande | Où | Résultat |
|---|---|---|
| `node scripts/controle/check-overlaps.mjs --chantier L` | lev6-L | Sortie 0. Assemblage lu par le script : `9124e7f`. Bloquants nouveaux 0, déjà connus 0, à examiner 0, informations 0.<br>Note : « L : `bc1472e`, base commune `95d065a`, 2 commit(s) non intégré(s) ».<br>**« Verdict : aucun chevauchement trouvé »**. |
| `npm run typecheck` | lev6-L, avant l'ajout des essais | Sortie 0 (8 s). |
| **Passage 1** : `npx vitest run tests/unit/formats-robustesse-8.test.ts tests/unit/formats-robustesse-7.test.ts` | lev6-L, charge de 3,8 à 3,6 | **29 tests réussis sur 29** (40,3 s).<br>Durées des bombes de `-8`, lancement du processus et références compris :<br>– docx : 3,4 s (200 caractères) et 3,8 s (20) ;<br>– odt : 3,5 s et 5,8 s ;<br>– pptx : 3,1 s et **6,7 s**. |
| **Passage 2** : les mêmes fichiers | lev6-L, charge de 2,9 à 5,4 | **29 sur 29** (42,4 s).<br>– docx : 4,0 s et 4,4 s ;<br>– odt : 4,1 s et 7,4 s ;<br>– pptx : 4,2 s et **10,1 s**. |
| **Passage 3, sous charge** : 3 boucles de calcul `node` en parallèle, lancées 20 s avant | lev6-L, charge de 5,6 à 6,6 | **29 sur 29** (50,8 s).<br>– docx : 5,2 s et 5,4 s ;<br>– odt : 5,0 s et 9,3 s ;<br>– pptx : 4,3 s et **11,4 s** ;<br>– bombe de texte : 2,3 s. |
| Copie instrumentée du premier bloc de `-8` (`zz-lev6-l-8instr`) : mêmes assertions, relevé du temps de la bombe, des références d'avant et d'après, du facteur et de la borne | lev6-L, charge de 4,1 à 5,0 | 6 réussis.<br>– Références qui allouent : **97 à 184 ms** (nominal 75), soit des facteurs de **1,43 à 2,45** ;<br>– bombes de 1,4 à 5,0 s ;<br>– bornes de 21,4 à 36,7 s ;<br>– **marge (borne sur durée) de 5,1 à 15,3** ; sans facteur (15 s sur durée), de 3,0 à 10,8 ;<br>– tas de 149 à 220 Mo. |
| La même copie, sous les 3 boucles de calcul | lev6-L, charge de 6,3 à 6,5 | 6 réussis.<br>– Facteurs de **1,80 à 2,32** ;<br>– bombes de 1,6 à 5,6 s ;<br>– bornes de 27,1 à 44,4 s ;<br>– **marge de 5,6 à 26,9** ; sans facteur, de 2,7 à 9,2. |
| `npm run formats:matrice` | lev6-L, après les mutations | 10 tests réussis, sortie 0. `MATRICE.md` a été réécrite à 10:19:13Z, et `git status` est resté vide (hors mon essai non suivi) : **la matrice versionnée est identique à sa régénération**. |
| `npx vitest run` sur les 15 fichiers `tests/unit/formats-*.test.ts` hors `-7` et `-8`, plus `tests/integration/formats-classeurs.test.ts` et `tests/integration/documents-export-vues.test.ts` | lev6-L, charge de 3,5 à 4,8 | **17 fichiers réussis ; 375 tests réussis, 3 ignorés (378)**, 24,6 s. |
| Dossiers `bombe-*` dans `/tmp` (`os.tmpdir()` = `/tmp`) | système | **Avant**, à 09:42Z : 60 dossiers, tous datés du 2026-09-29 entre 22:55:14Z et 23:32:21Z, donc antérieurs aux commits de la relance.<br>**Après**, à 10:19:54Z, au terme de plus de 20 passages de `-8` (3 passages, 4 copies instrumentées, 13 mutations dont des manques de mémoire et des processus arrêtés au délai de 120 s) : **60, liste identique** (`diff` vide).<br>Aucun dossier `formats-robustesse-8-*` ni `zz-lev6-8-*` restant. |
| Mutations (`lev6L/mutations.py`) | lev6-L | Voir « Mutations ». `git status --untracked-files=no` propre après chacune (22 fois sur 22). |
| Journal de la coordination `$SP/mc6-verify.log` (terminé à 09:42:24Z) | `wt-mc6` `50ac077` (cinq branches) | **`exit=1`**. Frontières conformes. `--statique` : 0 bloquant, 5 informations (CH-33, CH-08, hors L).<br>Vitest : **4 fichiers en échec, 151 réussis, 1 ignoré ; 4 tests en échec, 1 864 réussis, 7 ignorés (1 875)**, 181,5 s. Les 4 échecs sont tous « Hook timed out in 10000ms » dans un `beforeEach` (`testEnv()`, `makeApp()`) :<br>– `documents-export-vues` et `formats-classeurs` (fichiers de L) ;<br>– `proposals-kinds` et `risks`.<br>L'E2E n'a pas été lancé, `verify` s'étant arrêté avant.<br>Les deux fichiers de L sont **verts** chez moi (ligne ci-dessus). [H] Échecs dus à la charge (cinq relecteurs et le `verify` en même temps). |

## État des constats de la revue précédente

| N° | État | Preuve |
|---|---|---|
| LL4-1 | **levé** (stabilité) ; voir LL5-1 et LL5-2 | [V] La borne des six bombes vaut `Math.max(scaledBound(15_000), 15_000 * r.factor)`. `r.factor` est mesuré **dans le processus enfant**, juste avant et juste après la bombe, par un travail qui alloue (`timing-alloc.ts` : 100 000 objets, `JSON.stringify` puis `JSON.parse`, aucun import du produit, nominal 75 ms). Le maximum des deux mesures est gardé.<br>Cette référence **suit la charge** : facteurs de 1,43 à 2,45 à la charge 4 à 5, et de 1,80 à 2,32 sous 3 boucles de calcul. La référence FNV restait vers 1.<br>**Trois passages sur trois sont verts, dont un sous charge.** La marge au pire relevé est de 5,1 fois ; même contre la seule borne nominale de 15 s, elle est de 2,7 fois. La revue précédente relevait 1,1 à 1,2 fois.<br>La limite est remise dans la fiche (« la référence qui alloue suppose que la charge touche autant ce travail que la bombe … sous charge, la borne élargie ne détecte plus un ralentissement modéré du produit »).<br>Contrepartie : la sensibilité au temps baisse, et un produit qui garde de la mémoire peut agrandir la borne (LL5-1, LL5-2). |
| LL4-2 | **levé** | [V] L'en-tête de `-8` dit maintenant : « sans le plan, jusqu'à 1,2 Go de RSS selon le cas, mais le texte PPTX de 200 caractères reste sous 384 Mo : ce cas-là ne détecte pas seul le retrait du plan DrawingML, le cas de 20 caractères le détecte ». La fiche (ligne 1198) garde l'ancienne phrase barrée d'une correction explicite.<br>C'est confirmé par R20-8 : seul « pptx 20 » échoue, par manque de mémoire. Plus aucune affirmation « plus de 880 Mo » hors de ces mentions. |
| LL4-3 | information (inchangée) | [V] MF100 n'est toujours pas détectée. MF200 est détectée (tas de 386 Mo pour une borne de 384). |
| LL4-4 | **levé** | [V] Nouveau cas dans `formats-mission3-relance2.test.ts` : `Extension="XML"` accepté ; deux `Default`, le premier fait foi dans les deux ordres, avec un fichier refusé à l'inspection.<br>**ML12 et ML13 sont détectées** (1 échec chacune, ce nouveau test). |
| LL4-5 | **levé** | [V] Le processus enfant fait `rmSync(d, { recursive: true, force: true })`. `spawnSync` reçoit `TMPDIR`, `TMP` et `TEMP` pointés sur le dossier de l'essai, supprimé par `afterAll`.<br>Aucun nouveau `bombe-*` dans `/tmp` au terme de plus de 20 passages, y compris les processus enfants tués par manque de mémoire (R19-8, R20-8, MF200) ou au délai de 120 s (R22-8). Les 60 dossiers présents sont antérieurs à la relance. |
| LL4-6 | information, non traité | [V] La fiche le dit (« LL4-3, LL4-6 : information, non traités »). |
| LL3-8 et noms `_pos.…` | hors relance (recette Windows 0.7.0) | [V] La fiche les range dans ses limites. |

## Nouveaux constats (identifiants LL5-1…)

Étiquettes : [V] fait vérifié, [H] hypothèse, [P] proposition.

| N° | Gravité | Constat et preuve | Correction proposée [P] |
|---|---|---|---|
| LL5-1 | information (sensibilité au temps, compromis choisi par la coordination) | [V] **Ralentissements du plan à l'horloge**, à la charge 7 à 10 : aucun n'est plus détecté par `-8`.<br>– **MS8** (+8 s) : non détectée. Mesures (MS8i) : bombes de 9,7 à 14,3 s, bornes de 23,4 à 31,7 s. MS8 n'aurait pas non plus été détectée contre une borne fixe de 15 s, puisque les bombes ont pris 14,3 s au plus. C'est la vitesse des bombes à cette charge, pas LL4-1, qui l'explique. La revue précédente l'avait détectée à la charge 4, sur 1 cas.<br>– **MS12** (+12 s) : non détectée.<br>– **MS20** (+20 s) : non détectée. Mesures (MS20i) : de 22,0 à 26,6 s, pour des bornes de 27,5 à 38,4 s ; marge de **1,03** pour pptx 20. La revue précédente la détectait sur 6 cas sur 6.<br>[V] **Ralentissement qui suit la charge** (travail qui alloue, ajouté dans le plan) :<br>– **MC8i** (environ 8 s au nominal) : non détectée ; de 15,0 à 21,9 s, pour des bornes de 26,0 à 36,5 s ;<br>– **MC20i** (environ 20 s au nominal) : **détectée 6 fois sur 6** ; de 31,3 à 38,1 s, pour des bornes de 22,0 à 30,6 s.<br>Le retrait du plan reste détecté pour les trois moteurs (R19, R20, R22 ; voir « Mutations »).<br>La fiche écrit la limite, mais sans chiffres (« un ralentissement modéré ») et avec « mutations du plan non rejouées dans cette relance ». | Chiffrer la limite dans la fiche : « à la charge 7 à 10, un ralentissement de 8 à 20 s n'est pas détecté ; un travail d'environ 20 s au nominal l'est ; le retrait du plan est détecté par le manque de mémoire, par la borne relative de `-7` et par le délai de 120 s ». Rien d'autre n'est exigé : l'autre option de la coordination (borne portée à 30 s) aurait eu le même effet. |
| LL5-2 | mineur (essai) | [V] La référence « d'après » est mesurée dans le processus enfant, **dans le tas que laisse le produit**. Un produit qui garde de la mémoire ralentit cette référence et **agrandit la borne**.<br>Mesure (**MO1i** : 1 500 000 petits objets gardés par le plan) sur pptx 20 : référence d'avant 114 ms, **d'après 230 ms** ; facteur 3,07, borne **46,1 s**. Sans cette mutation, les bornes vont de 21,6 à 36,7 s. MO1i elle-même n'est pas détectée (tas de 348 Mo, sous 384).<br>L'en-tête de `timing-alloc.ts` affirme pourtant : « il reste indépendant du produit (aucun import) : une régression du produit ne peut pas agrandir la borne ». C'est vrai pour le code, pas pour l'état du tas. Portée réelle limitée : seule la combinaison d'une fuite et d'un ralentissement serait masquée. | Mesurer la référence d'après hors du tas du produit : un processus neuf lancé juste après, ou dans le processus de l'essai. Ou bien plafonner son effet (par exemple à 1,5 fois la référence d'avant). Corriger la phrase de l'en-tête. |
| LL5-3 | mineur (horodatage) | [V] L'intertitre de la fiche est « 2026-09-30T00:10Z — Relance 4 de la mission 3 : compte rendu ». Or il figure dans le commit `bc1472e`, daté du **2026-09-29 à 23:59:14Z** : l'heure écrite est postérieure de 11 minutes au commit qui la contient.<br>L'accusé « LIV-20260929-2345-L reçu … à 23:43Z » est cohérent avec le tir de la livraison (23:42:19Z). Il est versé dans le commit de travail `3a1bd85` (23:59:00Z), sans accusé séparé : sans conséquence. | Corriger l'heure de l'intertitre (23:59Z ou heure réelle du compte rendu). |
| LL5-4 | information (assemblage) | [V] Le `verify` de la coordination sur l'assemblage d'essai `50ac077` se termine par **`exit=1`**, avec 4 dépassements du délai de 10 s dans un `beforeEach`, dont deux dans des fichiers d'intégration de L. L'E2E n'a pas été lancé.<br>Ces deux fichiers passent chez moi, à la charge 3,5 à 4,8 (lignes ci-dessus). Aucune assertion de L n'échoue. [H] L'origine est la charge. | Relancer `npm run verify` sur l'assemblage quand la machine est moins chargée, avant l'intégration. |

## Mutations

Suites utilisées :
- pour ML0 à ML13 : `tests/unit/formats-mission3-relance2.test.ts`, qui contient les tests LL3-5 et LL4-4 ;
- pour R7-0, R19-7 et R20-7 : `-7` ;
- pour R8-0 à MF200 : `-8` ;
- pour les mutations suffixées `i` : la copie instrumentée du premier bloc de `-8`, dont les assertions sont identiques.

Chaque fichier muté a été restauré, et `git status` était propre après chaque mutation.

| Mutation | Fichier | Résultat |
|---|---|---|
| ML0 : témoin, sans mutation | — | vert : 8 réussis |
| ML10 : `Default` ignoré | `package.ts` | détectée (3) |
| ML11 : premier `Default` rendu aussitôt, avant l'`Override` | `package.ts` | détectée (1) |
| **ML12** : dernier `Default` gardé (LL4-4) | `package.ts` | **détectée** (1 : test LL4-4) ; ne l'était pas à la relance 3 |
| **ML13** : extension du `Default` comparée en respectant la casse (LL4-4) | `package.ts` | **détectée** (1 : test LL4-4) ; ne l'était pas à la relance 3 |
| R7-0 : témoin `-7` | — | vert : 17 réussis |
| R19-7 : plan DOCX retiré | `wordml.ts` | détectée : 12 590 ms pour une borne relative de 7 654 ms |
| R20-7 : plan DrawingML retiré | `drawingml.ts` | détectée : 19 772 ms pour une borne relative de 7 286 ms |
| R8-0 : témoin `-8` | — | vert : 12 réussis (charge 6,5) |
| R19-8 : plan DOCX retiré | `wordml.ts` | détectée (4) : manque de mémoire du processus enfant, bombe de texte en 19 636 ms (borne 5 000 ms), partie modifiée |
| R20-8 : plan DrawingML retiré | `drawingml.ts` | détectée (1 : pptx 20, manque de mémoire) |
| R22-8 : plan ODF retiré | `odf.ts` | détectée (2 : processus enfants arrêtés au délai de 120 s) |
| MS20 : plan ralenti de 20 s (horloge, une fois par processus) | `wordml.ts` (`planRender`) | **non détectée** (charge 10,1) ; voir LL5-1 |
| MS8 : plan ralenti de 8 s | `wordml.ts` | **non détectée** (charge 9,2) ; voir LL5-1 |
| MS12 : plan ralenti de 12 s | `wordml.ts` | **non détectée** (charge 7,4) |
| MF100 : 100 Mo gardés sur le tas | `wordml.ts` | non détectée (LL4-3, inchangé) |
| MF200 : 200 Mo gardés sur le tas | `wordml.ts` | détectée (1 : tas de 386 Mo pour une borne de 384) |
| MS8i, MS20i : comme MS8 et MS20, avec mesures | `wordml.ts` | non détectées (mesures dans LL5-1) |
| MC8i : travail qui alloue, environ 8 s au nominal | `wordml.ts` | non détectée |
| MC20i : travail qui alloue, environ 20 s au nominal | `wordml.ts` | **détectée** (6 sur 6) |
| MO1i : 1 500 000 objets gardés sur le tas | `wordml.ts` | non détectée ; borne agrandie jusqu'à 46,1 s (LL5-2) |

**Bilan.**
- Sur les tests de L : **10 mutations détectées sur 14**. Sont détectées ML10 à ML13, R19-7, R20-7, R19-8, R20-8, R22-8 et MF200. Ne le sont pas MS8, MS12, MS20 et MF100.
- Sur la copie instrumentée : 1 sur 5 (MC20i).
- Les corrections de la relance (ML12, ML13) sont détectées : **2 sur 2**.
- Le retrait du plan reste détecté pour les trois moteurs.

## Vérité du compte rendu

- [V] **Fichiers** : les 4 fichiers du diff sont ceux annoncés (« `timing-alloc.ts` (nouveau), `formats-robustesse-8`, `formats-mission3-relance2`, cette fiche »). Ils sont tous dans l'attribution de L (`tests/fixtures/formats/**`, tests `formats*`, fiche).
  - « Aucun code du produit modifié, aucune migration, dépendances inchangées » : exact (`git diff 9124e7f 8f3fb12` ne touche aucun fichier de `src/`, `package.json` ni migration).
  - Aucun fichier d'un autre responsable n'est touché.
- [V] « LL4-1 … mesurée dans le processus enfant de `-8`, juste avant et juste après la bombe (maximum gardé) ; borne = 15 s × le plus grand des deux ralentissements » : exact dans le code.
- [H] « au repos, facteurs 1,00 à 1,13 (bombes de 1,0 à 3,7 s) » : non reproductible ici, la charge n'est jamais descendue sous 1,3. À la charge 4 à 5, j'ai relevé des facteurs de 1,43 à 2,45 pour des bombes de 1,4 à 5,0 s. C'est cohérent avec « elle la surestime ».
- [V] « LL4-2 … corrigée (en-tête de `-8` et relance 3 de cette fiche) » : exact.
- [V] « LL4-4 … ML12 et ML13 détectées » : exact.
- [V] « LL4-5 … Après le `verify` complet : 0 dossier `bombe-*` dans `/tmp` » : confirmé ici, puisqu'aucun nouveau dossier n'apparaît. Les 60 présents datent d'avant la relance.
- [V] « `npm run formats:matrice` (aucune différence) » : confirmé.
- [H] « `npm run verify` : sortie 0 … 1 841 tests (7 ignorés), e2e 72 » : non rejoué (consigne). 1 841 = 1 840 + le nouveau test LL4-4, ce qui est cohérent. Le `verify` de la coordination sur l'assemblage `50ac077` se termine lui par `exit=1` (LL5-4).
- [V] **Horodatages** : livraison tirée à 23:42:19Z, reçu noté à 23:43Z, travail `3a1bd85` à 23:59:00Z, compte rendu `bc1472e` à 23:59:14Z. Seul l'intertitre « 00:10Z » est incohérent (LL5-3).
- **Limites écrites** : la limite de la référence est remise (réserve LL4-1 respectée) ; la perte de sensibilité est écrite, mais pas chiffrée (LL5-1). LL5-2 n'est pas écrit. LL3-8, `_pos.…` et la conversion LibreOffice y figurent.

## Verdict

**Levée.**
- LL4-1 (réserve) est levé : la référence de temps suit maintenant la charge, et elle est mesurée dans le processus enfant avec un travail qui alloue. Trois passages sur trois sont verts, dont un sous charge, avec une marge d'au moins 5,1 fois. La limite est remise dans la fiche.
- LL4-2, LL4-4 et LL4-5 sont levés : ML12 et ML13 sont détectées, et aucun nouveau `bombe-*` n'apparaît.
- La matrice versionnée est identique à sa régénération, et le retrait du plan reste détecté pour les trois moteurs.
- La fusion se fait sans conflit, aucun chevauchement n'est trouvé, et seuls des fichiers de tests et la fiche changent.

Les nouveaux points sont mineurs (LL5-2, LL5-3) ou d'information (LL5-1, perte de sensibilité acceptée par le choix de la coordination ; LL5-4, `verify` de l'assemblage à relancer). Aucun n'empêche l'intégration, mais l'assemblage doit repasser un `verify` vert.

## Suites données par la coordination (2026-09-30)

- **Intégration** : relance 4 de la mission 3 de L (`bc1472e`) fusionnée sur `claude/cool-curie-c6snmd` par le commit
  qui publie cette vérification, avec K, M, N et G ; `npm run verify` sur l’assemblage des cinq branches (migration `sync.0004_origin_at` figée) : vitest 1 869 tests réussis, 7 ignorés (155 fichiers, 1 ignoré) ; e2e 74 réussis, 1 ignoré (bac à sable non root, connu) ; sortie 0 (un premier passage, lancé pendant les relectures, avait échoué sur 4 délais de préparation de tests hors des chantiers, sans échec d’assertion ; les 4 fichiers passent seuls, 50 sur 50). Matrice identique à sa régénération.
- **LL5-1** : la perte de sensibilité aux ralentissements modérés sous charge est un compromis accepté par la
  coordination (stabilité de `verify`) ; à chiffrer dans la fiche. **Relance suivante (mineurs)** : LL5-1 (limite
  chiffrée), LL5-2 (référence « d'après » hors du tas du produit, ou effet plafonné ; phrase de l'en-tête de
  `timing-alloc.ts` corrigée), LL5-3 (heure de l'intertitre).
