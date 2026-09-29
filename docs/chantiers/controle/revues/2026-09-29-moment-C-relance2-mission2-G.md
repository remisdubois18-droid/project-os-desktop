# Revue du moment C : relance 2 de la mission 2 du chantier G

- Publication : ce texte est le rapport rendu par le relecteur, un agent indépendant de la coordination qui a travaillé en lecture seule. La coordination le reproduit sans modification de fond et ajoute ses suites en fin de document.

**Date : 2026-09-29.** J'ai travaillé en lecture seule sur le dépôt principal : aucun commit, aucun push, aucun checkout, aucune écriture. `git status` y est vide à la fin. Le worktree jetable `$SP/rev-G` a été retiré (`git worktree remove --force`, puis `git worktree prune`). J'ai laissé intacts les worktrees des autres relecteurs et ceux de la coordination.

**Têtes vérifiées**
- Branche du chantier : `origin/claude/chantier-g-studio-2` = `b4c367d` au début et à la fin. Elle comprend `2cc82b0` (code et tests), puis `ced3467` et `b4c367d` (fiche).
- Assemblage : base imposée `f18a215`, qui était le `HEAD` local au début. Pendant la revue, la coordination a avancé `origin/claude/cool-curie-c6snmd` et le `HEAD` local jusqu'à `28b9a00`. Ce commit est documentaire : une seule ligne ajoutée à `docs/chantiers/controle/revue-2026-09-29-moment-A-missions3.md`. Tête à la fin : `28b9a00`.

**Fusions à blanc**
- Dans le worktree, sur `f18a215` : `git merge --no-edit origin/claude/chantier-g-studio-2` donne la fusion `2fdecbd`, **sans conflit**, avec 6 fichiers (+332 −67).
- Sur la tête réelle : `git merge-tree --write-tree origin/claude/cool-curie-c6snmd origin/claude/chantier-g-studio-2` donne l'arbre `a73ee2a`, **sans conflit**. L'écart avec l'assemblage porte exactement sur les 6 mêmes fichiers.

## Commandes et résultats exacts

| Commande | Où | Résultat |
|---|---|---|
| `git diff --stat f18a215...origin/claude/chantier-g-studio-2` | dépôt (lecture) | 6 fichiers : `docs/chantiers/G-studio-2.md`, `src/core/packs/insert.ts`, `src/core/packs/remap.ts`, `src/renderer/features/packs/StudioInsert.tsx`, `tests/integration/packs.test.ts`, `tests/unit/packs.test.ts`. Aucune migration. `conditions.ts` et `format.ts` ne sont pas modifiés. |
| `npx vitest run tests/unit/packs.test.ts tests/integration/packs.test.ts` | rev-G | 2 fichiers, **38 tests réussis** (29 avant la relance et 9 nouveaux) |
| `npx vitest run` sur les deux fichiers ci-dessus, `tests/integration/studio.test.ts`, `tests/unit/migrations-frozen.test.ts` et `tests/integration/extensions.test.ts` | rev-G | 5 fichiers, **104 réussis, 1 ignoré** |
| `node scripts/controle/check-overlaps.mjs --chantier G` | rev-G | Assemblage `28b9a00`. 0 bloquant nouveau, 0 bloquant connu, 0 à examiner, 0 information. **« Verdict : aucun chevauchement trouvé »** |
| `npm run typecheck` | rev-G | code 0 |
| `node scripts/check-boundaries.mjs` | rev-G | « Frontières d'architecture : conformes. » |
| `npx vitest run tests/unit/zz-revue-g2.test.ts` (essais du relecteur, copiés dans `$SP/essais-mc2-G.test.ts.txt`) | rev-G | **19 réussis** |
| Mêmes essais sur le code de la relance 1 (`remap.ts` et `insert.ts` de `f18a215`, restaurés ensuite) | rev-G | **6 échecs** et 13 réussites : E1b, E2, E3, E3b, E6 (imbriqué) et E8d échouent. R1-G-1, R1-G-2 et R1-G-4 sont donc reproduits sur l'ancien code et corrigés sur le nouveau. |
| Sonde temporaire (compteur de rondes dans la boucle de `completeWorkflow`, restaurée ensuite, `git status` propre) | rev-G | Au plus **3 rondes** sur 3 000 cas tirés au hasard. 2 rondes sur la grande entrée E5b. |
| Script de 21 mutations (`$SP/revG2/mutations.py`) sur les tests du chantier | rev-G | **16 détectées sur 21** |
| Les 5 mutations non détectées, rejouées sur les essais du relecteur | rev-G | **5 détectées sur 5** |
| `npx playwright test --list` et `find tests -name '*.test.ts'` | rev-G | 67 parcours e2e dans 46 fichiers ; 139 fichiers Vitest. Ces nombres concordent avec « 138 fichiers, 66 parcours » annoncés par G, en comptant un fichier et un parcours ignorés. |
| Journal de la coordination `$SP/verify-mc-1215.log` : `npm run verify` sur l'assemblage des cinq branches (`wt-mc`, `af58459`) | wt-mc | Terminé, **`exit=1`**. Frontières conformes, aucun chevauchement. Vitest : 150 fichiers réussis et 1 ignoré ; 1 751 tests réussis et 7 ignorés. E2E : **69 réussis, 1 ignoré, 1 en échec** (`tests/e2e/meetings.spec.ts:17`, texte « aucun enregistrement audio ni transcription » absent ; voir R2-G-8). `packs.spec`, `studio.spec` (packs) et `studio-2.spec` sont verts. |

## Tableau des constats

**Statut des constats de la revue de la relance 1**

- **R1-G-1 (réserve) : levé.**
  - [V] `remap.ts:175-190` : les rangs sont appliqués à tous les champs du pack à la fois, et `takenTargets` empêche de reprendre deux fois la même cible.
  - [V] Essai E1, par `insertForm` réel :
    - 1re insertion : `cout_2` (« Coût ») et `cout_2_2` (« Cout plafond ») ;
    - 2e insertion : rien n'est ajouté ; la note dit « Champs réutilisés dans « CIBLE » : Coût, Cout plafond ».
  - [V] Essai E1b : la variante `lte a, otherField a_2` donne `a_2` et `a_2_2`, deux champs distincts.
  - [V] Essai E2 : l'injectivité tient sur 5 000 cas tirés au hasard. E1b et E2 échouent sur l'ancien code.
  - Reste un cas mineur (R2-G-2).
- **R1-G-2 (réserve) : levé.**
  - [V] Scénario TA/TB de la revue (E3) : les deux transitions sont refusées avec deux notes. Aucune copie n'est ajoutée et aucun champ « Commentaire » n'est testé.
  - [V] Sur l'ancien code, le même essai donne « Transition B → C ajoutée » avec `x_2` dans TA et `x_2_2` dans TB.
  - [V] Variante avec une copie antérieure (E3b) : même résultat correct.
  - [V] Essai E4, 3 000 cas avec 2 ou 3 types : l'invariant tient. Pour chaque transition ajoutée et chaque type, la clé testée est celle que donne le plan de ce type, le champ a la même nature, et c'est le même libellé ou la même clé. Aucune copie inutile. Bilan : 5 979 transitions gardées, 2 432 refusées, 0 refus global.
  - [V] Terminaison, par lecture de `insert.ts:204-225` :
    - `disagree` ne contient que des clés citées par les transitions gardées, donc toute ronde qui ne s'arrête pas retire au moins une transition ;
    - il y a au plus |transitions choisies| + 1 rondes ;
    - le plan appliqué (`:229-238`) est celui de la dernière ronde, celle qui a été vérifiée.
  - [V] Coût (E5b : 120 transitions, 200 champs, 10 types) : 75 à 119 ms, 2 rondes, 105 transitions gardées, invariant vérifié.
  - [H] Mon tirage au hasard (E4) ne reproduit pas R1-G-2 sur l'ancien code : cette configuration exacte y est trop rare. C'est l'essai ciblé E3 qui la couvre.
- **R1-G-3 (mineur) : levé.** [V] `remap.ts:140-147` et `:192-197` ; test du chantier (clés longues, `__`, `_` final, `state` → `state_2`) ; MR10 et MR11 détectées. Point d'information R2-G-6.
- **R1-G-4 (mineur) : levé.**
  - [V] En complétant, la transition est refusée (`insert.ts:190-194`). Pour un nouveau workflow, une note est ajoutée (`:112-114`).
  - [V] Le pseudo-champ imbriqué dans `not` ou `any` est lui aussi refusé (E6), grâce à `conditionFields`.
  - MR12 et MR13 sont détectées ; MR14 ne l'est pas (R2-G-4).
  - Le cas inverse reste ouvert (R2-G-3).
- **R1-G-5 (mineur) : levé.** [V] Les mutations MR15 à MR21 sont toutes détectées : MD6b, MD5b, MD1b, MD3, MD4, ME1, et ME2 (temporaire et renommage recopiés). Essai E7 : `software.name` seul, `software.version` seul et le contenu font chacun refuser le pack.
- **R1-G-6 (mineur) : partiellement levé.**
  - [V] Les entrées de la relance 1 sont maintenant sous « Journal de la mission 2 » (fiche, lignes 265 à 289), et les demandes 8 et 9 sont dans l'ordre (lignes 122 à 127).
  - Mais la nouvelle entrée de la relance 2 est de nouveau mal placée (R2-G-5).
- **Demande 9 : levée.** [V] `StudioInsert.tsx:10` importe `CATEGORY_LABELS` de `core/domain/conditions` (utilisé ligne 242). La copie locale est retirée. `conditions.ts` n'est pas modifié par G. Les frontières sont conformes.

**Nouveaux constats**

| N° | Gravité | Constat et preuve | Correction proposée [P] |
|---|---|---|---|
| R2-G-1 | **réserve** (existe depuis la mission 2, hors du périmètre de la relance) | Un champ « référence » du pack est écarté parce que le type référencé est absent. S'il est cité, la condition ou la formule garde sa clé telle quelle et teste alors, **sans le dire**, un champ existant sans rapport de même clé. Cause : `remap.ts:168-174` écarte le champ sans l'inscrire au plan, puis `mapKey` (`:24`, `map.get(k) ?? k`) garde la clé. Preuves [V] : **E9a** (`insertWorkflow` vers un type qui a `livrable` en texte « Livrable (texte libre) ») : la condition reste `filled livrable`, `issues: []`, et la note dit seulement « Champ « Livrable lié » non inséré ». **E9c** (`insertForm`) : la copie calculée `si(filled livrable, 1, 0)` teste le champ texte, `issues: []`. **E9b** (compléter) : la transition est bien refusée. E9a et E9c donnent le même résultat sur le code de la relance 1. C'est la même famille que R1-G-1 et R1-G-2 : une condition rattachée au mauvais champ, validation sans problème. | Ne jamais laisser la clé d'un champ écarté dans une condition ou une formule. Pour un nouveau workflow : transition non ajoutée (ou insertion refusée), avec une note. Pour un formulaire : copie calculée qui cite un champ écarté non insérée, avec une note. Ajouter les deux tests. |
| R2-G-2 | mineur | Si deux champs du pack ont le **même libellé**, la reprise n'est pas stable. Essai E2 : 3 cas sur 5 000, tous dans cette situation. Exemple minimal E2b, avec un pack `a` et `a_2` tous deux libellés « A » et une cible où `a` est en texte : la 1re insertion donne `a→a_2` et `a_2→a_2_2` ; la 2e donne `a_2→a_2` et `a→a_3`. Une copie inutile `a_3` est ajoutée, et les deux champs sont intervertis sans note. Le plan reste injectif, donc c'est un reste de R1-G-1 et non une régression : sur l'ancien code, les deux champs aboutissaient au même champ. | Écrire la limite. Ou signaler, voire refuser, à la création du pack, un élément dont deux champs ont le même libellé. Ou ajouter une note quand la reprise se fait entre champs de même libellé. |
| R2-G-3 | mineur (existe depuis M2-G-4 ; cas inverse de R1-G-4) | Un pack apporte un **vrai** champ `category` (formulaire ou workflow) à un type dont les conditions existantes testent la catégorie de l'état. Aucune note n'est ajoutée, et le sens de ces conditions change selon la règle du noyau (`conditions.ts:33` et `:43`). Essai E6, cas inverse [V] : le champ `category` est ajouté, `issues: []`, et aucune note n'en parle. `category` ne fait pas partie de `RESERVED_FIELD_KEYS` (`method.ts:34`). | Dans `freeKey`, suffixer `category` (`category_2`) quand le type cible n'a pas de vrai champ `category`. Ou ajouter une note. Ajouter un test. |
| R2-G-4 | mineur (tests) | Cinq mutations réelles ne sont pas détectées par les tests du chantier : MR4 (contrôle du libellé d'une copie suffixée, la règle qui empêche de reprendre `x_2` « Commentaire »), MR5 (préférence appliquée à tous les champs à la fois), MR6 (ancre `^`), **MR9** (plan appliqué différent du plan vérifié ; le test R1-G-2 du chantier ne couvre que le cas où tout est refusé) et MR14 (pseudo-champ `category` imbriqué). Toutes sont détectées par les essais E8a, E8d, E8b, E8c, E4, E5b et E6. | Reprendre ces essais comme tests du chantier. |
| R2-G-5 | mineur (fiche, commentaires) | Fiche : l'entrée de journal de la relance 2 est ligne 374, en fin de « Compte rendu de la relance 1 », au lieu de « Journal de la mission 2 » (ligne 265) : c'est le même défaut que R1-G-6. La ligne 4 indique encore « relance 1 en cours ». Il manque une ligne vide avant « ## Compte rendu de la relance 1 » (lignes 352-353). Commentaires périmés : `remap.ts:6-8` (« copie sous une clé nouvelle (`newField`, donc `uniqueFieldKey`) »), `insert.ts:3` et `index.ts:4` citent encore `newField` et `uniqueFieldKey`, qui ne sont plus utilisés. | Corriger la fiche et les en-têtes. |
| R2-G-6 | information | Le code de la relance 1 (intégré `eef6c43`) créait les copies avec `newField`. Pour les clés de plus de 40 caractères, avec `__` ou avec un `_` final, ces copies ne sont pas retrouvées par la relance 2 : une nouvelle copie serait faite à l'insertion suivante. Pour les autres clés, le suffixe est le même (`editing.ts:24-30` et `remap.ts:140-147`). [H] Aucun espace réel n'est concerné (même situation que R1-G-7). | À confirmer par la coordination. |
| R2-G-7 | information | Un `name` suivi d'espaces est accepté : le schéma le coupe (`format.ts:87`, `trim()`) avant de contrôler l'empreinte, donc l'enveloppe lue est identique (E7, variante 3). Aucun changement de sens. | Rien. |
| R2-G-8 | information (hors G) | Le `verify` de la coordination sur l'assemblage `af58459` se termine avec `exit=1` : un échec e2e dans `meetings.spec.ts:17` (texte d'enregistrement absent). Les fichiers `recordings` (`src/backend/modules/recordings/**`) sont modifiés par la branche de M. G ne touche à aucun fichier des réunions ni des enregistrements [V]. | Traiter l'échec avec M. Refaire `verify` sur l'assemblage réel avant l'intégration de G. |
| R2-G-9 | information (hors G) | `src/renderer/features/studio/labels.ts:18` (fichier de la coordination) garde sa propre table `CATEGORY_LABELS` (« À faire », avec majuscule), distincte de celle du noyau. | À décider par la coordination. |

## Mutations

Les tests rejoués sont `tests/unit/packs.test.ts` et `tests/integration/packs.test.ts`. Le fichier muté est restauré après chaque essai et `git status` est propre à chaque fois (seul le fichier d'essai non versionné reste présent).

| Mutation | Fichier | Résultat |
|---|---|---|
| MR1 : une même cible peut être reprise plusieurs fois (`takenTargets` ignoré) | `remap.ts` | détectée (1 test) |
| MR2 : clé seule avant la copie suffixée | `remap.ts` | détectée (2) |
| MR3 : rang 1 (clé et libellé) retiré | `remap.ts` | détectée (1) |
| MR4 : copie suffixée retrouvée sans contrôle du libellé | `remap.ts` | **non détectée** ; détectée par E2, E4 et E8a |
| MR5 : rangs appliqués champ par champ | `remap.ts` | **non détectée** ; détectée par E8d |
| MR6 : ancre `^` du suffixe retirée | `remap.ts` | **non détectée** ; détectée par E8b |
| MR7 : pas de revérification (retour à la relance 1) | `insert.ts` | détectée (1) |
| MR8 : désaccord limité aux clés absentes | `insert.ts` | détectée (2) |
| MR9 : plan appliqué = premier plan, avant les retraits | `insert.ts` | **non détectée** ; détectée par E4, E5b et E8c |
| MR10 : clés réservées non évitées | `remap.ts` | détectée |
| MR11 : clé normalisée (troncature, `__`, `_` final) | `remap.ts` | détectée |
| MR12 : refus `category` retiré (compléter) | `insert.ts` | détectée |
| MR13 : note `category` retirée (nouveau workflow) | `insert.ts` | détectée |
| MR14 : pseudo-champ `category` cherché au premier niveau seulement | `insert.ts` | **non détectée** ; détectée par E6 |
| MR15 (MD6b) : empreinte sans `version` | `format.ts` | détectée |
| MR16 (MD5b) : empreinte sans `description` | `format.ts` | détectée |
| MR17 (MD1b) : empreinte sans `software` | `format.ts` | détectée |
| MR18 (MD3) : ancienne empreinte encore admise | `format.ts` | détectée |
| MR19 (MD4) : copie sous une autre clé sans nouvelle empreinte | `service.ts` | détectée (intégration) |
| MR20 (ME1) : écriture directe | `service.ts` | détectée (intégration, fichier protégé) |
| MR21 (ME2) : temporaire et renommage recopiés, sans la règle commune | `service.ts` | détectée (intégration) |

**Bilan : 16 mutations détectées sur 21 par les tests du chantier, 21 sur 21 avec les essais du relecteur.** Je n'ai pas rejoué M1, M3, M4, M5, M8, M9, M2-G-5 ni M10 : ils sont annoncés par G, et M3, M4, M5 et M9 ont été confirmés par la revue précédente.

## Vérité du compte rendu

- **Fichiers annoncés** : exacts [V]. Ce sont les 6 fichiers du diff, tous attribués à G au registre (`src/core/packs/**`, `src/renderer/features/packs/**`, tests du module, fiche). `src/core/domain/conditions.ts` est seulement importé.
- **Tests annoncés** : exacts [V]. Les deux fichiers comptent 38 tests (7 nouveaux en unitaire, 2 en intégration). Les scénarios décrits (deux insertions, `lte a, otherField a_2`, préférence, TA/TB, clés longues, `category`, enveloppe, ancienne empreinte, copie relue, fichier protégé) existent et passent.
- **Mutations annoncées « toutes détectées »** : exact pour toutes celles que j'ai rejouées (voir le tableau). Mais la liste de G ne couvre pas cinq mutations réelles de ses propres règles (R2-G-4).
- **`npm run verify` vert** (base `fa9088a`, 138 fichiers, 1 662 tests, 66 e2e) : je ne l'ai pas relancé, conformément à la consigne. [H] Les nombres concordent avec le dépôt (139 fichiers dont 1 ignoré, 67 parcours dont 1 ignoré).
- **« R1-G-6 levé »** : inexact en partie. La nouvelle entrée de journal est de nouveau mal placée (R2-G-5).
- **Limites écrites** : celles de R1-G-1 et R1-G-2 sont présentes (fiche, lignes 331-336). En revanche, R2-G-1, R2-G-2 et R2-G-3 ne sont pas écrites.
- **Phrase de la fiche** « aucune transition ne teste un champ sans rapport » : elle est vraie dans le cadre où la fiche l'écrit (compléter un workflow partagé), mais fausse pour l'insertion d'un nouveau workflow et pour les formules copiées (R2-G-1).
- **Règles du projet** :
  - aucune migration livrée n'est modifiée (`migrations-frozen` est vert) ;
  - aucune règle métier n'est introduite ;
  - aucune dépendance nouvelle.

## Verdict

**Intégrable sous réserves.**
- R1-G-1 à R1-G-5 et la demande 9 sont levés, avec preuves : les essais échouent sur l'ancien code et passent sur le nouveau ; 21 mutations sur 21 sont détectées avec les essais. R1-G-6 n'est que partiellement levé (R2-G-5).
- La boucle de `completeWorkflow` s'arrête toujours et coûte peu.
- La fusion se fait sans conflit, et aucun chevauchement n'est trouvé.
- Il reste une réserve (R2-G-1) et des mineurs (R2-G-2 à R2-G-5). R2-G-1 existe depuis la mission 2 : une condition ou une formule qui cite un champ « référence » écarté teste un champ sans rapport, sans avertissement.
- Avant l'intégration, `verify` doit repasser au vert sur l'assemblage réel. L'échec actuel (R2-G-8) n'est pas imputable à G.

## Suites données par la coordination (2026-09-29)

- **Intégration** : relance 2 de G (`b4c367d`) fusionnée sur `claude/cool-curie-c6snmd` par le commit qui publie cette
  revue, avec les travaux de K, L et M revus au même moment C, après `npm run verify` complet sur cet assemblage (sans
  N) : vitest 146 fichiers réussis, 1 ignoré ; 1 713 tests réussis, 7 ignorés ; e2e 68 réussis, 1 ignoré ; sortie 0.
  L'échec R2-G-8 venait d'un test de la coordination (demande M-7 de M) : corrigé à cette intégration.
- **Relance 3 de la mission 2** : R2-G-1 (réserve : aucune condition ni formule ne garde la clé d'un champ écarté ;
  nouveau workflow : transition non ajoutée avec note ; formulaire : copie calculée non insérée avec note ; tests) ;
  R2-G-2 (limite écrite ou note), R2-G-3 (vrai champ `category` apporté à un type dont les conditions testent la
  catégorie : suffixe ou note, test), R2-G-4 (essais du relecteur repris comme tests : MR4, MR5, MR6, MR9, MR14),
  R2-G-5 (fiche et commentaires).
- **R2-G-6** : aucune version diffusée ne contient la relance 1 (format non diffusé, aucun installateur ne l'a porté) :
  rien à faire. **R2-G-7** : rien. **R2-G-9** : écart volontaire de la coordination : libellés d'en-tête du Studio
  (majuscule initiale) et libellés intégrés dans une phrase du noyau (minuscule), mêmes mots ; gardés tels quels.
