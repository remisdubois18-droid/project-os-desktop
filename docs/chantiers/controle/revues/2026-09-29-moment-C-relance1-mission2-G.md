# Revue du moment C : relance 1 de la mission 2 du chantier G

- Publication : texte du rapport rendu par le relecteur (agent indépendant de la coordination, en lecture seule),
  reproduit par la coordination sans modification de fond. Suites données par la coordination en fin de document.

- **Date :** 2026-09-29. Relecteur indépendant, en lecture seule.
- **Commits revus :** `33b2842` (code) et `28e79a7` (fiche), sur la branche `origin/claude/chantier-g-studio-2`. Base : `7fae8b0`.
- **Assemblage :** la tête était `9efd5d0` au début de la revue. Elle est passée à `65bb0df` pendant la revue (intégration de la mission 3 de L).
- **Nettoyage :** worktree, arbres fusionnés, sondes et journaux jetables supprimés. Le dépôt principal n'a pas été modifié (`git status` vide). Je n'ai pas touché à `wt-levee-P31` ni à `wt-levee-P36`.

## Verdict

**Intégrable sous réserves (listées) :** deux réserves (R1-G-1 et R1-G-2) et cinq mineurs.

Tous les constats M2-G-1 à M2-G-11 sont levés, dont trois sous réserve. Rien d'existant n'est jamais écrasé. En revanche, les nouvelles règles de reprise de champs créent deux cas rares où une condition est rattachée au mauvais champ, **sans aucun avertissement**.

## Commandes exécutées et résultats (faits vérifiés)

| Commande | Résultat |
|---|---|
| `git diff --stat 7fae8b0 origin/claude/chantier-g-studio-2` | 8 fichiers (+405 −62), tous dans la liste attribuée à G : `src/core/packs/{format,remap,insert,elements}.ts`, `src/backend/modules/packs/service.ts`, `src/renderer/features/packs/StudioInsert.tsx`, `tests/unit/packs.test.ts`, `docs/chantiers/G-studio-2.md` |
| Worktree : `npx vitest run tests/unit/packs.test.ts tests/integration/packs.test.ts` | 2 fichiers, 29 tests réussis |
| Worktree : `npx vitest run` (suite complète) | 132 fichiers réussis + 1 ignoré ; 1 548 tests réussis + 4 ignorés. Le chiffre annoncé par G est exact. |
| `node scripts/controle/check-overlaps.mjs --chantier G` | **« Verdict : aucun chevauchement trouvé »**. 0 bloquant, 0 à examiner, 0 information. Les signalements précédents (`STATUT_CONTRADICTOIRE`, `SYMBOLE_DOUBLE ChecksumFn`) ont disparu. |
| `node scripts/controle/check-overlaps.mjs --statique` | **« Verdict : aucun chevauchement trouvé »**. 5 informations `FICHIER_PARTAGE` (CH-33, CH-08), sans lien avec G. |
| `check-overlaps` sans option (contexte) | Aucun chevauchement. Un « à examiner » : `SYMBOLE_DOUBLE_ASSEMBLAGE ChecksumFn`, présent seulement dans l'assemblage actuel (ancien code de G). Il disparaît à l'intégration : dans l'arbre fusionné, seul `src/core/studio/pack.ts:39` déclare ce type. |
| `git merge-tree --write-tree` avec `9efd5d0` | Arbre `8cbcb65`, **aucun conflit**. L'écart avec l'assemblage correspond exactement aux 8 fichiers de G. |
| `npm run check` sur `8cbcb65` | Types OK, frontières conformes, `lint:overlaps` : aucun chevauchement. Vitest : 132 fichiers réussis, 1 en échec, 1 ignoré ; 1 574 tests réussis, 2 en échec, 4 ignorés. **Code de sortie 1.** |
| Les 2 échecs | Dans `tests/unit/formats-robustesse-7.test.ts` (M2R5-L-6, DOCX et PPTX « en temps borné ») : 39,3 s et 33,8 s pour une borne de 30 s, avec une charge moyenne d'environ 18 sur 4 processeurs (d'autres relecteurs actifs). Relancé seul sur le même arbre : **17/17 réussis**. Aucun fichier de G n'est en cause. |
| `npm run test:e2e` sur `8cbcb65` | **65 réussis, 1 ignoré**, code 0, 4,7 min. `packs.spec`, `studio.spec` (3 parcours) et `studio-2.spec` (2) sont verts. |
| Nouvelle tête `65bb0df` : `git merge-tree` | Arbre `95e3770`, aucun conflit, toujours les 8 mêmes fichiers |
| Sur `95e3770` | `npm run typecheck` : code 0. Vitest (packs unitaires et intégration, `studio.test`, `migrations-frozen`) : 4 fichiers, 62 réussis + 1 ignoré. E2E `packs.spec`, `studio.spec`, `studio-2.spec` : 6 réussis. **`npm run check` et la suite e2e complète n'ont pas été relancés sur `65bb0df`.** |

## Tableau par constat

| Constat | Statut | Preuve | Remarque |
|---|---|---|---|
| M2-G-1 | **levé sous réserve (R1-G-1, R1-G-2, R1-G-3)** | `remap.ts:173` (`newField(…, f.key, …)`), `:141-146` (`previousCopy`) ; `insert.ts:184-218` ; tests `packs.test.ts:324-379` ; mutations MA1, MA2, MB1b, MB2 détectées | Les cas de la revue sont corrigés : clé ≠ libellé gardée, formulaire puis workflow sans doublon, une seule planification. Les nouvelles règles ouvrent R1-G-1 et R1-G-2. |
| M2-G-2 | levé | tests `:339`, `:382`, `:399` ; M3, M4, M5, M9 rejouées et **détectées** | Le test M9 ne couvre que le premier plan (R1-G-2 non couvert) |
| M2-G-3 | levé | `service.ts:193` (`writeFileAtomic`), `:182-185` (`CONFLICT`) ; essais ci-dessous | Rien ne détecte un retour à une écriture non atomique (ME1, ME2) : voir R1-G-5 |
| M2-G-4 | levé | `remap.ts:16-22`, `:79-83` ; test `:423` ; MH1 détectée | Le cas inverse reste ouvert (R1-G-4) |
| M2-G-5 | levé | `remap.ts:120` ; test `:391` ; MC1 détectée | La limite est écrite : deux formules différentes sont réutilisées |
| M2-G-6 | levé | `format.ts:100-104`, `:116-130`, `:241` ; `service.ts:257-265` (copie ré-empreinte) ; essai exhaustif (question 2) | Le test ne couvre que nom, auteur, clé et date (R1-G-5) |
| M2-G-7 | levé | `format.ts:204-212` ; test `:439` ; MF1 détectée | Seuil mesuré sous Vitest : environ 1 054 niveaux. À 1 000 : accepté, insertion valide. À 2 000 et 3 000 : `VALIDATION` « trop imbriqué » |
| M2-G-8 | levé (lecture du code) | `StudioInsert.tsx:151`, `:258-263` | Aucun test ne couvre cet affichage |
| M2-G-9 | **levé sous réserve** | `StudioInsert.tsx:18-22` | Copie locale identique à la table privée du noyau (`conditions.ts:37`), en attendant l'export de cette table (demande 9, coordination). Aucun test. |
| M2-G-10 | levé | `format.ts:190-195` ; test `:447` ; MG1 détectée | — |
| M2-G-11 | **levé sous réserve mineure (R1-G-6)** | Fiche : ligne 4 et limites corrigées ; `ChecksumFn` importé (`format.ts:40`, `:98`) | Journal mal placé et numérotation (R1-G-6) |
| M2-G-12 | écrit comme limite | Fiche, limites de la mission 2 | Aucun code, conformément à la demande |

## Nouveaux constats

**R1-G-1 — réserve. Deux champs du pack peuvent aboutir au même champ cible.**
- Où : `remap.ts:141-146` et `:166-170`. Une copie retrouvée par son suffixe et une reprise par clé identique peuvent désigner le même champ.
- Essai sur la « version suivante » (le cas visé par la relance) : pack `cout` (« Coût », nombre) et `cout_2` (« Cout plafond », nombre) ; la cible a `cout` en texte.
  - 1re insertion : `cout` → `cout_2`, `cout_2` → `cout_2_2`.
  - 2e insertion : `cout` → `cout_2` et `cout_2` → `cout_2`, sans rien ajouter.
- Variante : la condition `lte a, otherField a_2` devient `lte a_2, otherField a_2`, donc toujours vraie. Validation sans problème ; les notes indiquent « Champs réutilisés : Montant, Plafond ».
- Correction proposée : une même cible ne doit être reprise qu'une fois par plan, en préférant le même libellé (clé et libellé identiques, puis copie suffixée de même libellé, puis clé identique non encore prise). Ajouter un test sur deux insertions successives.

**R1-G-2 — réserve (régression de la relance). En complétant un workflow, le plan définitif n'est pas revérifié entre les types.**
- Où : `insert.ts:209-210` (`map = plans[0]!.plan.map`, sans contrôle).
- L'accord entre types est contrôlé sur le premier plan. Si une transition est refusée, ses champs quittent le plan définitif et les suffixes peuvent changer d'un type à l'autre.
- Essai : types TA (`x` texte, `h` texte) et TB (`x_2` texte « Commentaire ») sur le même workflow ; pack `x`, `x_2`, `h`, `calc` (= x+1) ; transitions A→B (`calc`, `h`) et B→C (`x_2 ≥ 10`).
  - A→B est refusée.
  - B→C est ajoutée avec `x_2` : dans TB elle teste « Commentaire », un champ sans rapport.
  - La copie `x_2_2` ajoutée à TB reste inutilisée, et la validation renvoie `issues: []`. Une seconde variante, avec une copie antérieure, donne le même résultat.
- Correction proposée : revérifier l'accord sur le plan définitif et retirer les transitions en désaccord jusqu'à ce que le résultat ne change plus. Ajouter un test.

**R1-G-3 — mineur. Certaines clés du pack ne sont pas gardées même libres.**
- Cause : `newField` → `uniqueFieldKey` → `slugify(…, 40)`. Une clé de plus de 40 caractères est tronquée, `__` est réduit, un `_` final est retiré.
- La version suivante ne retrouve pas ces copies : doublons `…_p_2`, `montant_ht_2`, `budget_2` (essai).
- Portée : les méthodes fournies ont des clés de 23 caractères au plus, sans ces formes (`git grep`).
- Correction proposée : garder `f.key` tel quel (le motif des clés est déjà garanti), avec suffixe `_N` hors clés réservées. Sinon, écrire la limite.

**R1-G-4 — mineur, existait avant la relance. Le pseudo-champ `category` peut changer de sens.**
- Si le pack utilise `category` comme pseudo-champ et que le type cible a un vrai champ `category`, la condition teste désormais le champ réel, sans note (essai : `eq category todo`).
- Correction proposée : l'écrire dans les notes, ou refuser la transition.

**R1-G-5 — mineur, manques de tests.** Ces mutations ne sont pas détectées :
- empreinte sans `version`, sans `description` ou sans `software` (MD1b, MD5b, MD6b) ;
- ancienne empreinte (contenu seul) encore acceptée (MD3) ;
- copie sous une autre clé sans nouvelle empreinte (MD4) ;
- écriture non atomique (ME1, ME2).

Tests proposés :
- boucle sur chaque champ de l'enveloppe ;
- pack à l'ancienne empreinte refusé ;
- export de la copie relu ;
- export `overwrite` sur un fichier protégé : `CONFLICT`, contenu intact, aucun `.project-os-tmp`.

**R1-G-6 — mineur, fiche.**
- Les entrées du journal de la relance sont placées sous « Questions ouvertes » (lignes 333-340) au lieu de « Journal de la mission 2 » (ligne 260).
- La demande 9 est numérotée avant la demande 8 (lignes 122-125).

**R1-G-7 — information. Packs créés avec `66c9be8` (empreinte du contenu seul).**
- Leur ligne `packs_versions` garde l'ancienne empreinte.
- Un fichier exporté par `66c9be8` est désormais refusé comme « modifié après sa création ».
- Le réimport d'un export récent donne « conflit » au lieu de « identique ».
- [hypothèse] Sans effet si aucun espace réel ne contient de tels packs (format non diffusé).

**R1-G-8 — information. `__proto__` dans la table d'un `lookup`.**
- Le fichier est accepté sans détection, mais la clé est retirée à la lecture : elle n'est ni stockée ni utilisée, et `Object.prototype` reste intact.
- `__proto__` à la racine du fichier est refusé.

## Sûreté des données (question 2)

- **Clés :** aucune clé existante n'est écrasée (MA1 détectée ; copie unique sur existant + en attente ; « rien d'existant modifié » vérifié). Restent R1-G-1, R1-G-2 et R1-G-3.
- **Planification unique :** respectée (MB1b détectée), sauf le cas R1-G-2.
- **Nature calculé/saisi :** prise en compte (MC1 détectée).
- **Empreinte de l'enveloppe :** 71 valeurs modifiées une à une → 71 refus ; clé inconnue ajoutée à chacun des 28 objets → 28 refus ; chaque clé retirée → refus. La copie sous une autre clé est ré-empreinte : l'export de la copie est égal à la bibliothèque, sa relecture donne « identique », le réimport est sans effet, et le journal est cohérent.
- **Écriture atomique commune :** essais sur l'export.
  - Sans `overwrite` : `CONFLICT`, fichier intact.
  - Fichier protégé en écriture avec `overwrite` : `CONFLICT` « protégé en écriture », contenu intact.
  - `overwrite` sur un fichier en 600 : droits 600 gardés, fichier relisible.
  - Aucun temporaire laissé ; fichiers voisins `.tmp` et `.part` intacts.
  - Dossier absent : `NOT_FOUND`, rien n'est créé. Chemin qui désigne un dossier : `VALIDATION`.
- **Pack malformé ou hostile :**
  - taille bornée à 1 Mio (vérifiée avant et après lecture) ;
  - profondeur : `VALIDATION` au-delà d'environ 1 054 niveaux ;
  - clés inconnues refusées partout (schémas stricts) ;
  - `__proto__` : voir R1-G-8 ;
  - clé cible invalide : `VALIDATION` (contrat).

## Mutations (question 5)

Chaque mutation est rejouée sur `tests/unit/packs.test.ts` et `tests/integration/packs.test.ts`. Le worktree est restauré après chaque essai.

| Id | Mutation | Détectée |
|---|---|---|
| MA1 | Clé écrasée (copie sous la clé du pack sans contrôle d'unicité) | oui (9 tests, unitaires) |
| MA2 | Retour à la clé tirée du libellé | oui (7) |
| MB1b | Planification double réelle (chaque transition contre les types d'origine) | oui (« planifiés une seule fois ») |
| MB1 | Planification transition par transition sur le brouillon à jour | non : mutation **équivalente** (la reprise des copies rend le même résultat) |
| MB2 | Copie suffixée non retrouvée | oui |
| MC1 | Nature calculé/saisi ignorée | oui |
| MD2b | Empreinte sans l'auteur | oui |
| MD7b | Empreinte du contenu seul (état d'avant) | oui |
| MD1b / MD5b / MD6b | Empreinte sans `software`+`description`+`version` / sans `description` / sans `version` | **non** |
| MD3 | Ancienne empreinte encore admise | **non** |
| MD4 | Copie sous une autre clé sans nouvelle empreinte | **non** |
| ME1 / ME2 | Écriture directe / temporaire + renommage recopié | **non** |
| ME3 | `CONFLICT` sans `overwrite` retiré | oui (intégration) |
| MF1 | `RangeError` non convertie | oui |
| MG1 | `typeKeys` admis | oui |
| MH1 | `category` toujours pseudo-champ | oui |
| M3, M4, M5, M9 | Mutations de la revue précédente | oui (confirme la fiche de G) |

Deux mutations (MD1 et MD2 sans la modification de la construction) ont été écartées : elles faisaient refuser tous les packs et ne testaient rien d'utile.

Bilan : 15 détectées, 7 non détectées, 1 équivalente. Parmi les cinq familles demandées, la clé écrasée, la planification double et la nature ignorée sont détectées. L'empreinte partielle ne l'est que pour l'auteur. L'écriture non atomique ne l'est pas.

## Chevauchements (question 3)

- G n'a modifié que ses fichiers attribués (8 fichiers).
- Il lit sans les modifier : `studio/pack` (type), `util/files` (`writeFileAtomic`), `contracts/method` (type), `studio/editing` (`newField`). Ce sont des réutilisations légitimes.
- Nouvelle copie : `CATEGORY_LABELS` (M2-G-9, demande 9).
- Verdicts exacts : `--chantier G` et `--statique` → « aucun chevauchement trouvé ».

## À faire par la coordination à l'intégration (question 6)

1. Décider du sort de R1-G-1 et R1-G-2 : relance 2 courte, ou intégration avec limites écrites.
2. Journal des contrats (`CONTRACTS.md:319`) : l'empreinte couvre toute l'enveloppe sauf `checksum` ; une copie reçoit une nouvelle empreinte ; `typeKeys` est refusé ; refus « trop imbriqué ». L'ADR G-2 est toujours « proposée » : son acceptation reste à décider.
3. Registre : `UC13.packs-grain-fin` et ligne G (relance 1 intégrée, commit), limites restantes. Inscrire `remap.ts` comme règle unique seulement après R1-G-1 et R1-G-2.
4. `STATUS.md` UC-13 : retirer « réserves en relance… » et écrire les limites restantes.
5. Migrations : aucune nouvelle. `packs.0001_versions` est inchangée et `migrations-frozen` est vert : rien à figer.
6. Libellés du journal : déjà en place (`JournalPage.tsx:30`, `:118` ; `history-text.ts:66`), rien de nouveau.
7. Demande 9 : exporter `CATEGORY_LABELS` depuis `src/core/domain/conditions.ts`, puis faire retirer la copie de G.
8. R1-G-7 : confirmer qu'aucun espace réel ne contient de pack créé avec `66c9be8`.
9. M2-G-12 : transmettre à K pour P3-1 (déjà prévu).
10. `LIVRAISONS.md` : l'accusé de réception de LIV-20260929-1030-G est dans la fiche (ligne 333), à consigner.
11. Hors G : signaler à la coordination et à L que `formats-robustesse-7` échoue sous forte charge (bornes de 30 s).
12. Refaire `npm run verify` complet sur la tête réelle au moment de l'intégration (`65bb0df` n'a eu que des vérifications ciblées).

## Certitude

- **Faits vérifiés :** tout ce qui précède, sauf les points ci-dessous.
- **Hypothèses :**
  - le seuil de profondeur peut être différent dans le processus principal d'Electron ;
  - aucun espace réel n'est concerné par R1-G-7 ;
  - la rareté des configurations R1-G-1 et R1-G-2 est une estimation ;
  - Windows n'a pas été essayé ;
  - l'affichage M2-G-8 et M2-G-9 n'a pas été parcouru à l'écran.
- **Propositions :** les corrections et les gravités sont celles du relecteur. Aucune décision du propriétaire ni de la coordination n'a été prise.

## Suites données par la coordination (2026-09-29)

- **Intégration** : relance 1 de G (`28e79a7`) fusionnée sur `claude/cool-curie-c6snmd` par le commit qui publie cette
  revue, après `npm run verify` complet sur l'assemblage réel (point 12 du relecteur).
- **Relance 2 de la mission 2** : R1-G-1 et R1-G-2 (réserves : une même cible reprise une seule fois par plan ; plan
  définitif revérifié entre les types), R1-G-3 à R1-G-6 (mineurs). R1-G-7 : aucun espace réel ne contient de pack
  créé avec `66c9be8` (format non diffusé, aucun installateur ne l'a porté) : rien à faire. R1-G-8 : information.
- **Demande 9 de G** : `CATEGORY_LABELS` exporté par la coordination depuis `src/core/domain/conditions.ts` ; G retire
  sa copie à la relance 2.
- **M2-G-12** transmis à K (LIV-20260929-1120-K). `formats-robustesse-7` sous forte charge : signalé à L (bornes de
  30 s ; relance 1 de L).
