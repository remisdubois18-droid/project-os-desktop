Verdict : approuvée

# Relecture 5 (hostile, architecte et code) de cf-CF1a : finitions `913bed62` et reprise 2 de la fiche `abae1a3a`, 2026-10-24

**Objet.** `git -C …/scratchpad/wt-cf1a log` et diff des deux derniers commits de `cf1a-build` :
- `913bed62` « cf-CF1a, finitions : témoin de seconde synchronisation, R-5 b borné sous charge, comptes rendus » (sur `b25248e4`) ;
- `abae1a3a` « cf-CF1a : fiche corrigée (CF-V, REV-*, restes) » (fiche seule, +992 / −218).

Comptes rendus lus : `…/cf1a/finitions.md`, `…/cf1a/fiche-reprise-2.md`. Défauts d'origine : `…/cf1a/relecture-4.md` (M1, M2, M3) et
`…/cf1a/relecture-fiche.md` (sept défauts). Dans la suite, `…/cf1a/` désigne
`/tmp/claude-0/-home-user-project-os-desktop/4585eaf7-dfb0-5f84-97a6-a485cb19bd67/scratchpad/cf1a/`. Mes sorties sont sous
`…/cf1a/relecture-5-b/` (le dossier `…/cf1a/relecture-5/`, daté du 2026-10-23 16:39-17:07, est celui d'une tentative antérieure
interrompue : je ne m'en suis pas servi).

**Marques.** [V] : vérifié par exécution ou par lecture du texte cité ; [P] : déduit ; [O] : ouvert.

**Le verdict en bref.**
- Rien de bloquant ni de majeur dans les deux commits. Un mineur (M1 ci-dessous : six propriétés écrites de `verificationComplete`
  qu'aucun cas de CF-V ne voit), qui ne contredit aucune affirmation de la fiche et se corrige à la construction de CF-V.
- Ce qui tient [V] :
  - **T1 rouge avec N3** : seul cas rouge sur 56 ; rouge aussi avec une variante de N3 que j'ai écrite ;
  - **R-5 b sous charge** : vert dans tous mes passages (3 sous charge réelle, 3 sous 12 boucles actives, 2 sous 16 ; pire durée
    9,7 s pour un délai de 20 s) ; les deux défauts du pic restent rouges, mesurés trois fois ;
  - **les sept défauts de la relecture de la fiche sont traités** ;
  - **CF-V : chaque cas et chaque sous-cas a un défaut qui le fait échouer** : D1 à D23 rejoués par mon propre script sur le prototype,
    dans ma copie ; 23 rouges, prédiction de la fiche exacte pour les 23 ;
  - **citations** : tableaux de décisions identiques, cellule à cellule, à `docs/DECISIONS.md` et à `REVUE_2026-10-20.md` ; aucune règle
    attribuée au propriétaire qui n'en vienne ;
  - **« Livraisons à intégrer »** exacte (commits, fusions, 31 fichiers, +3 062 / −94, résultats cités) ;
  - `typecheck`, `lint:boundaries`, `lint:overlaps` : code 0.
- **Constat hors des deux commits, à traiter par la coordination de la tranche (§9)** : pendant cette relecture, un autre processus
  (pas le mien) a lancé la suite Vitest complète **dans `wt-cf1a`**, dont `node_modules` est un lien vers le dépôt principal, avec
  `TMPDIR=/dev/shm/cf1a-suite2`. Il a écrit dans `/home/user/project-os-desktop/node_modules/.vite-temp/` et
  `node_modules/.vite/vitest/…/results.json`, contre la règle du §5, point 57 de la fiche et contre la consigne de cette tranche. Sa
  sortie (`…/cf1a/suite-complete-finale.txt`, 10 échecs) ne vaut pas preuve de livraison telle quelle.

---

## 1. T1 rouge avec N3 [V]

Copie `…/cf1a/sonde-rf2` (voir §10), script `…/cf1a/relecture-5-b/scripts/defauts_code.py` (le mien) : remplacement exact, une seule
occurrence exigée, `tsc -p tsconfig.node.json`, Vitest sur `connectors-rest.test.ts` (rapport JSON), rétablissement contrôlé octet pour
octet ; `diff -rq` de `src`, `tests`, `docs`, `scripts` contre `wt-cf1a` vide ensuite.

| Défaut | Changement dans `service.ts` | `tsc` | Résultat |
|---|---|---|---|
| sain | — | — | 56 sur 56 ; T1 (« coupure signalée aussi à une seconde synchronisation ») vert, 143 ms |
| **N3** (relecture 4) | `if (cutWarning && first) warnings.push(cutWarning);` | 0 | **rouge, seul cas rouge sur 56** : T1, « expected [] to deeply equal [ Array(1) ] » |
| N3-liens (inventé ici) | `if (cutWarning && links.length === 0) …` (avertissement tant qu'aucune liaison n'existe) | 0 | **rouge**, T1 seul |
| N3-inverse (contrôle) | `if (cutWarning && !first) …` | 0 | rouge, deux cas de première synchronisation (R-3 « hors de l'empreinte », R-5 c) |

Lecture du cas [V] : il applique une synchronisation sans coupure (`outcome` `applied`), passe une cellule reliée à 12 000 caractères,
exige `b.first === false`, aucun problème, et l'avertissement exact « Source : 1 valeur(s) de plus de 10 000 caractères coupée(s) … ».
`first = !lastApplied` (`service.ts:1097`) : le cas exerce bien une seconde synchronisation. Sorties : `…/relecture-5-b/defauts-code/`.

## 2. R-5 b sous charge [V]

**La forme** (`913bed62`) : `if (peak < 20 * MIB) break;` dans la boucle de trois mesures ; assertion inchangée,
`Math.min(...peaks) < 20 Mio`. L'ensemble des exécutions acceptées est le même qu'avant (« l'une des trois sous le seuil ») : l'arrêt
n'affaiblit pas l'essai [V, lecture]. Sur le code sain, une seule lecture (une seule valeur de pic dans chacune de mes sorties).

**Défauts du pic, rejoués** (mêmes remplacements que la relecture 4 ; `tsc` 0 ; rétablis) :

| Défaut | Pics (Mio) | Résultat |
|---|---|---|
| « corps gardés » | 39,02 ; 44,10 ; 40,09 | rouge, « expected 40920502 to be less than 20971520 » |
| « octets gardés » | 39,03 ; 40,67 ; 39,10 | rouge, « expected 40924410 to be less than 20971520 » |

**Charge** (script `…/relecture-5-b/scripts/charge.sh`, journal `…/relecture-5-b/charge/journal.txt`) :

| Charge | Résultat | R-5 b (pic) : durée, pic |
|---|---|---|
| `connectors-rest` seul, pendant la suite complète de l'autre processus (§9) | 56 sur 56 | 1 850 ms ; 7,92 Mio |
| Charge réelle, 3 passages : les 43 fichiers `connectors*` et `acces-fuites*` (`--maxWorkers=3`) et `connectors-rest` en même temps | **3 fois 589 sur 589 ; 3 fois 56 sur 56** | dans les 43 fichiers : 1 831, 1 330, 1 531 ms (5,01 ; 7,94 ; 8,01 Mio) ; `connectors-rest` en même temps : 1 607, 1 286, 1 316 ms (7,95 ; 2,03 ; 7,95 Mio) |
| 12 boucles `node -e 'for(;;){}'` sur 4 cœurs, 3 passages | **3 fois 56 sur 56** | 6 117, 6 605, 6 223 ms (4,97 ; 5,01 ; 5,01 Mio) |
| 16 boucles, 2 passages | **2 fois 56 sur 56** | 9 743, 9 161 ms (5,02 ; 5,02 Mio) |

Les 43 fichiers sont exactement ceux des finitions (`diff` avec `…/cf1a/finitions/fichiers.txt` vide). Boucles bornées par
`timeout 900`, arrêtées ensuite (aucune restante). Pire durée : 9,7 s sous 16 boucles, soit deux fois de marge sur le délai de 20 s ;
le cas « seconde synchronisation » reste sous 0,5 s partout. Sur cette machine, 12 boucles donnent 6,1 à 6,6 s (les finitions
mesuraient 11,2 s) : la limite [P] de la fiche (« sous une saturation plus forte, le délai peut encore être atteint ») reste
juste et prudente ; je ne l'ai pas atteinte.

## 3. Les sept défauts de la relecture de la fiche [V, lecture de la fiche à `abae1a3a`]

| Défaut (relecture de la finition 3) | Traité ? | Où, et ce que j'ai contrôlé |
|---|---|---|
| **1. CF-V (motif du refus)** | **oui** | §3.3 refait (V-1 à V-5, 21 cas, D1 à D23) ; §3.5 point (4) et en-tête corrigés ; rejeu au §4 ci-dessous : chaque cas a son défaut, D3 rend V-5 (c) rouge, l'assertion `connectorActivatable` de V-5 (b) porte sur `carddav` réel sous `vi.doMock`, avec témoin, et D21 la rend rouge. |
| **2. « met à jour ce qu'il voit »** | **oui** | Plus aucune occurrence de la formule large dans le corps (`grep`, l. 1 à 6698) ; §0 l. 310, §2.16, §2.24 l. 3124 : « ce que sa grille lui permet de modifier, et qu'il voit » ; citation de la préparation exacte (« Pour Carla, si Marc l'ouvre, elle ne met à jour que ses actions, sans rien créer. », `domaine-F-2026-10-20.md:389-390`) ; G-1 sur objets modifiables, sous-cas « vu mais non modifiable » et défaut « mise à jour jugée sur la seule visibilité » ; REV-DR-10 au §1.1 (cellules identiques, §5 ci-dessous) ; liste des autres décisions employées : chaque code REV du corps y figure (relevé de tous les `REV-…` des l. 1 à 4997). |
| **3. REV-IA-1** | **oui** | §2.11 point 16 sépare [D] « laissé le choix », [C] lecture de la coordination « encore à confirmer », [P] secret saisi par l'administrateur (exemple acté « seul Marc saisit le mot de passe du serveur Nextcloud », `domaine-F:365`), [O] saisie déléguée non retenue ; dépendance de CF-RC à la confirmation écrite aux §0, §1.1, §3.3, §3.5, §4, §5 point 55, §7 ; divergence SD citée mot pour mot (`sd` à `b258c5e7`, l. 4696-4697, relu dans le dépôt nu) au §2.11, §2.24 et point 55. |
| **4. Messagerie** | **oui** | « Régler les connexions » limitée à `mailCreate`, `mailArchive`, `mailSetSecret`, `mailTest` (§0, §2.16, G-5, §4) ; lectures et gestes d'usage en [O] au point 54 ; constat du code exact (`access/catalog.ts:396-408`, M-10). |
| **5. Restes** | **oui** | §2.14 : colonne relue au registre de `1e6f63f7` (l. 87, 88, 91, 194, 197, 202, 203, 226, 227, 261 : vérifiées ; `secret-binding.ts` est bien dans les fichiers de `TECH.transport-http`, AP) ; §3.5 : cinq files citées (l. 574, 577-580, relues) ; §3.4 : CF-RC dans `contracts/api/connectors.ts`, `index.ts`, `migrations.ts`, files du registre reprises, `connectors-lecteur-partiel` adapté par CF-G ; §0 : 10,9 à 16,4 et 33,2 à 51,9, reste 29,8 à 46,8, sans CF-RC 32,2 à 50,1 (recalculés : justes ; le tableau du §7 reste celui de la v13 et le dit) ; §2.18 : chaque numéro porte sa tête ; §6 : risque « Double attribution » fermé. |
| **6. M3** | **oui** | En-tête l. 2, §0, « Livraisons à intégrer » (état et limites), §8.12 et §8.13 disent « M3 fait pour la fiche » et l'état de `defauts-injectes.md` et `reprise-3.md` (manquants à la relecture, écrits par `913bed62`) ; les quatre comptes rendus de `913bed62` sont identiques, octet pour octet, à ceux du bloc-notes. |
| **7. Responsables (CTRL-5)** | **oui** | §6 : lignes proposées `UC08.domaine-vu-en-entier` (UC08, variante SEC), `UC39.droits-grille` et `UC39.reglages-equipe` (CF), aux colonnes du registre ; mécanisme commun de réglage d'équipe signalé sans responsable ; point 54 : choix et inscription par la coordination ; registre non écrit par la session. |

Annexes : la dernière (relecture de la finition 3) et celle de la relecture 4 sont identiques, octet pour octet, à
`…/cf1a/relecture-fiche.md` (sha256 `c37ad9fe…`) et à `…/cf1a/relecture-4.md` (`c2a43de3…`).

Les restes que `finitions.md` laissait ouverts (« Bilan des défauts joués », « Stabilité », « À faire … M1 … M2 », « non corrigé »)
sont mis à jour par `abae1a3a` (§3.2 l. 3577-3595 ; « Livraisons à intégrer ») [V].

## 4. CF-V : rejeu des défauts sur le prototype, dans ma copie [V]

**Méthode.** Prototype de la reprise 2 (`…/cf1a/fiche-reprise-2/prototype/`) recopié dans ma copie seulement ; sa base
(`catalog.ts.tete`) est identique à `src/core/connectors/catalog.ts` de `HEAD`, et sa forme est celle du §3.3 (type, `OFFICE_FILE_ENTRIES`,
`ConnectorLabelInput`, ordre et contenu des contrôles de `verificationComplete`, libellé). **Script écrit par moi**
(`…/relecture-5-b/scripts/defauts_cfv.py`) : chaque défaut est écrit d'après la colonne « Ce qu'il change » du tableau du §3.3, avec
mes propres remplacements (pas ceux de `defauts_cfv.py` de la reprise 2) ; pour chacun : `npm run typecheck`, Vitest sur
`connectors-verification.test.ts` et `connectors-policy.test.ts` (rapport JSON), cas rouges comparés à la prédiction de la fiche,
rétablissement contrôlé. Sorties : `…/relecture-5-b/cfv/defauts/`, journal `…/relecture-5-b/cfv-defauts-journal.txt`.

**Sain** : `typecheck` 0 ; 34 sur 34 (21 cas de CF-V et 13 de `connectors-policy`), avant et après.

| Défaut | `typecheck` (erreurs) | Cas rouges constatés | Contre la fiche |
|---|---|---|---|
| D1 `run` non contrôlé | 0 | V-3 (a), (b) | exact |
| D2 date non contrôlée | 0 | V-3 (c), (d) | exact |
| D3 libellé du fournisseur | 0 | V-2, V-4 (b), V-5 (c) | exact |
| D4 fichier Office sans recette | 0 | V-4 (a) | exact |
| D5 état non contrôlé | 0 | V-5 (a), (b) | exact |
| D6 attribut ignoré | 0 | V-2, V-4 (b) | exact |
| D7 attribut sur `webdav` | 0 | V-1 | exact |
| D8 `LOCAL_TESTED_LABEL` ignoré | 0 | V-1, V-4 (a), (c), (d), (e), `connectors-policy` | exact |
| D9 `run` par sa présence | 0 | V-3 (b) | exact |
| D10 date par sa forme | 0 | V-3 (d), V-4 (e) | exact |
| D11 tête non contrôlée | 0 | V-3 (e), (f) | exact |
| D12 longueur de la tête | 0 | V-3 (f) | exact |
| D13 liste d'e2e vide | 0 | V-3 (g) | exact |
| D14 forme des e2e | 0 | V-3 (h) | exact |
| D15 plateforme | 0 | V-3 (i) | exact |
| D16 base | 0 | V-4 (c) | exact |
| D17 auteur de la recette | 0 | V-3 (j), V-4 (d) | exact |
| D18 date de la recette | 0 | V-4 (e) | exact |
| D19 recette pour les seuls fichiers Office | 0 | V-3 (j) | exact |
| D20 recette omise du libellé | 0 | V-4 (b) | exact |
| D21 attribut rend activable | 0 | V-5 (b) | exact |
| D22 identifiant non contrôlé | 0 | V-3 (k) | exact |
| D23 présence non contrôlée | **1 (11 erreurs TS)** | V-1, V-5 (c) | exact |

**Chaque cas a au moins un défaut qui le fait échouer** : V-1 (D7, D8, D23) ; V-2 (D3, D6) ; V-3 (a) à (k) ; V-4 (a) à (e) ; V-5 (a)
à (c), exactement selon la liste du §3.3 (l. 4044-4046). Le motif du refus précédent est levé : V-1 a ses défauts, D3 rend V-5 rouge,
et l'assertion `connectorActivatable` peut échouer (D21, et ma variante E10 ci-dessous).

**Défauts inventés par cette relecture** (même méthode) :

| Id | Défaut | Résultat |
|---|---|---|
| E1 | tête en majuscules acceptée (`/^[0-9a-fA-F]{7,40}$/`) | **vert** |
| E2 | tête sans borne haute (`{7,}`) | **vert** |
| E3 | `some` au lieu de `every` sur les e2e | **vert** |
| E4 | `run` sans ancre de début (`/\d+$/`) | **vert** |
| E5 | date de la recette contrôlée pour les seuls fichiers Office | **vert** |
| E6 | base contrôlée pour les seuls fichiers locaux | rouge, V-4 (c) |
| E7 | état `verified` accepté (seul `designed` refusé) | **vert** |
| E8 | `webdav` retiré de `OFFICE_FILE_ENTRIES` | rouge, V-1, V-4 (a) |
| E9 | tête affichée à la place du numéro d'exécution | rouge, V-2, V-4 (b) |
| E10 | activable si l'attribut est complet, même sur une entrée conçue | rouge, V-5 (b) |

Les verts E1 à E5 et E7 font le mineur M1 (§8). Ils ne contredisent pas la fiche : elle affirme un défaut par cas et un par contrôle,
ce qui est vrai ; elle ne dit pas que chaque propriété écrite de la forme a son cas.

Non rejoué : les neuf fichiers « rejoués » de la reprise 2 (142 sur 142) et l'e2e `providers.spec.ts` (non joué par la reprise 2
non plus, [O] écrit dans la fiche).

## 5. Citations mot pour mot ; aucune règle inventée [V]

Script `…/relecture-5-b/scripts/citations.py` et `citations_s4.py` ; sorties `…/relecture-5-b/citations.txt`, `citations-s4.txt`.
- **Tableaux de décisions du corps** (§1.1 et §4) : 56 lignes comparées, toutes identiques (blancs normalisés) à `docs/DECISIONS.md`
  (D-CF-1 à D-CF-12, D-SD-7, -9, -11, D3 à D8 des assistants, D-UC08-2, Q-CF-A à Q-CF-F, Q-PART, UC08-RO-IMPORT, SEC-3) ; les huit
  lignes REV du §1.1 : question et réponse identiques à `REVUE_2026-10-20.md`, « Réponse courte : X. Lecture : Y. » identique aux deux
  colonnes de `DECISIONS.md` (au point de mise en page près, information I1 de la relecture précédente, dite au §1.1) ; les cinq lignes
  REV du §4 (« Question : « … » Réponse : … ») identiques à `REVUE_2026-10-20.md`. Les seuls « écarts » du script sont les lignes
  d'en-tête des tableaux.
- **Citations « … » ajoutées par `abae1a3a`** (141 distinctes de 12 caractères ou plus) : 101 retrouvées telles quelles dans le dépôt ou
  les comptes rendus ; les 40 autres sont des noms de défauts, des libellés attendus, des messages d'essai, le texte de la fiche
  elle-même et la citation de la fiche SD (non intégrée), que j'ai relue mot pour mot sur `sd` à `b258c5e7`. Aucune n'est attribuée au
  propriétaire sans source.
- **Règles** : chaque conséquence nouvelle de la revue est marquée [P] ou [O] quand elle n'est pas dans les textes (secret saisi par
  l'administrateur, rangement de `testRemote`, de la messagerie, de l'analyse en « Voir », responsables proposés, CF-RC si la lecture
  est confirmée). « « Modifier » par défaut pour l'Administrateur et le Responsable de projet, « Aucun » pour les sept autres » est le
  tableau de départ de `domaine-F-2026-10-20.md`, §6 (relu), cité comme tel. Les fragments « seulement ce qui le concerne » et « sans
  créer ni supprimer » viennent de la question et de la réponse de REV-DR-10 (`REVUE_2026-10-20.md:47`).

## 6. « Livraisons à intégrer », entrée `cf-CF1a` [V, git]

- Commits `4cd5738a..ec0ea5d3` : les huit cités, dans l'ordre, titres concordants ; fusion `3742db53` (« PAUSE (non livré) », parents
  `e6403753` et `ec0ea5d3`), note `31998413`, fusion `1e6f63f7` (parents `31998413`, `976bcdce`).
- `1e6f63f7..HEAD` : `b25248e4`, `913bed62`, `abae1a3a`, titres exacts ; `913bed62` : `connectors-rest.test.ts` +20 / −1, seul fichier
  de code, fiche et quatre comptes rendus.
- Les 31 fichiers : liste exacte, nouveaux et modifiés comme écrits (22 A, 9 M) ; `git diff --stat ec0ea5d3 1e6f63f7 -- <les 31>` vide ;
  `4cd5738a..913bed62` (et `..HEAD`) sur les 31 : +3 062 / −94 ; `4cd5738a..ec0ea5d3` : +3 043 / −94 ; zone CF identique entre
  `bedbb95e` et `4cd5738a`.
- Aucun fichier interdit touché par les deux commits (`docs/CONTRACTS.md`, `docs/STATUS.md`, `docs/chantiers/**`, `docs/DECISIONS.md`,
  `src/core/contracts`, migrations, `src/core/access/catalog.ts`, `package.json` : `git diff --stat HEAD~2 HEAD -- …` vide) ; `src/`
  identique à `1e6f63f7`. Le `.patch` n'est pas appliqué (`grep -c "cfg.spreadsheet.idColumn === ''"` : 0).
- Résultats cités : concordants avec leurs sorties (`finitions/passages-journal.txt` : 3 × 589 ; `rest-sain.txt` ;
  `r5b-sature-node12.txt` : 11 227 ms, 6,45 Mio ; `reprise-2-e2e.txt` : 6 passés ; `reprise-2-electron-somme.txt` : 44.7.0, sommes
  égales ; `npm-run-check.txt` : 8 échecs dans 5 fichiers ; `reprise-3-*` : 135 sur 135, 5 × 511 et 5 × 55).
- « Manière d'intégrer » : juste ; ma P-8 du jour (§7) ne change rien pour elle.

## 7. Contrôles statiques (dans ma copie, à `abae1a3a`) et P-8 du jour [V]

| Commande | Résultat | Sortie |
|---|---|---|
| `npm run typecheck` | code 0 | `…/relecture-5-b/typecheck.txt` |
| `npm run lint:boundaries` | « Frontières d'architecture : conformes. », code 0 | `boundaries.txt` |
| `npm run lint:overlaps` | « aucun chevauchement trouvé », code 0 ; bloquants 0 et 0 ; à examiner 131 | `overlaps.txt` |
| P-8 sur les têtes distantes du jour (`ls-remote`, puis copie dans un dépôt nu à moi, `…/relecture-5-b/p8-r5`, retiré à la fin) | `ap`, `pil`, `sav`, `sd`, `sec`, `stu` ont avancé depuis la reprise 2 (`sd`, `sec`, `stu`, `ap` le 2026-10-24 vers 20:22-20:26) ; coordination toujours à `70102898` ; **aucune** ne touche les 31 fichiers, la fiche, `catalog.ts` ni l'essai de CF-V, ni la zone CF | `p8.txt` |

## 8. Défauts restants

### M1. Mineur (essai partiel, plan de CF-V) : six propriétés écrites de `verificationComplete` qu'aucun cas ne voit

**Constat [V, §4].** La forme du §3.3 (point 5) écrit : tête « de 7 à 40 caractères hexadécimaux minuscules » ; `e2e` dont « chaque
élément » a la forme `tests/e2e/<nom>.spec.ts` ; `run` « fait de chiffres seulement » ; `humanRecipe`, s'il est présent, complet
« quel que soit l'identifiant » (ajout de la reprise 2) ; `d.status === 'simulated'`. Six défauts plausibles laissent les 21 cas verts :
E1 (majuscules), E2 (plus de 40 caractères), E3 (`some`), E4 (`a39000000000` accepté), E5 (date de recette invalide acceptée hors
fichier Office : le libellé afficherait alors « recette humaine du 2026-02-30 »), E7 (état `verified` accepté). Même classe que M1 de
la relecture 4 (un comportement écrit, aucun essai qui le voie).

**Pourquoi mineur.** Le critère (4) tel qu'écrit (un défaut nommé par cas et par contrôle) est rempli ; l'attribut est écrit à la main
par la tranche d'exécution, et aucun de ces écarts ne rend un connecteur activable ni n'affiche « compte réel ».

**Correction attendue, à la construction de CF-V (ou dans la fiche avant).** Ajouter à V-3 cinq sous-cas : tête `ABCDEF1`, tête de 41
caractères, deux e2e dont un mal formé, `run` `a39000000000`, recette de date invalide sur l'entrée réseau d'essai ; et à V-5 une entrée
d'essai `verified` portant l'attribut, libellé « vérifié sur un compte réel » attendu. Nommer E1 à E5 et E7 comme défauts de ces cas.

### Informations

- **I1. Traçabilité de CF-V.** Le prototype (`catalog.diff`, essai de 176 lignes) et les sorties de D1 à D23 ne sont qu'au bloc-notes,
  que la fiche dit non conservé. La fiche décrit la forme en détail et le critère « Terminé » exige le rejeu sur le code construit :
  rien n'est perdu pour la décision, mais une copie du prototype sous `pause-2026-10-20/rapports-agents/` (hors livraison) aiderait la
  tranche. Détails du prototype sans effet : commentaire « D1 à D22 » (23 défauts), import `connectorActivatable` inutilisé.
- **I2. P-8 datée.** La fiche écrit la P-8 du 2026-10-23 ; six branches ont avancé depuis (§7). Ma P-8 du jour ne trouve aucun
  recouvrement ; à refaire au moment A de CF-V et à l'intégration de CF1a.
- **I3. `rapports-agents/finitions.md`** garde sa limite « texte de la fiche hors du périmètre, à l'état d'avant les finitions [O] »,
  levée depuis par `abae1a3a`. C'est un compte rendu daté ; aucune correction demandée.

## 9. Constat hors des deux commits : suite complète lancée dans `wt-cf1a` pendant cette relecture [V]

- À 20:21, un processus qui n'est pas le mien (d'après sa ligne de commande, un shell de Claude Code : `/root/.claude/shell-snapshots/…` ;
  je ne sais pas quel agent) a exécuté
  `cd …/wt-cf1a && TMPDIR=/dev/shm/cf1a-suite2 timeout 3000 npx vitest run --maxWorkers=3 > …/cf1a/suite-complete-finale.txt`.
- `wt-cf1a/node_modules` est un **lien** vers `/home/user/project-os-desktop/node_modules` : ce run a écrit
  `node_modules/.vite-temp/` (date passée à 2026-10-24 20:21:47 ; vide ensuite) et
  `node_modules/.vite/vitest/da39a3ee…/results.json` (2026-10-20 16:29:13 à mon arrivée, **2026-10-24 20:32:04** ensuite) du dépôt
  principal. `git status` du dépôt principal reste vide ; 297 entrées dans `node_modules`. C'est ce que le §5, point 57 de la fiche et
  la consigne de la tranche interdisent.
- `TMPDIR` n'était pas celui de la consigne (`…/cf1a/tmp`).
- Résultat : 5 618 réussis, **10 échecs** dans 6 fichiers : les 8 connus de l'environnement moins Chromium (passé), plus 3 dans
  `extensions-x3-securite.test.ts` (2) et `extensions-x3.test.ts` (1). Rejoués dans ma copie avec le `TMPDIR` de la consigne : **30 sur
  30** (`…/relecture-5-b/extensions-x3-tmpdir-assigne.txt`). Cause probable [P] : un `TMPDIR` sous `/dev`, que ces essais refusent
  (« /proc, /sys, /dev et fichiers non ordinaires refusés »). Aucun échec ne touche les connecteurs.
- **Conséquence** : ce fichier ne peut pas servir de « suite complète » de la livraison telle quelle. À refaire dans une copie dont
  `node_modules` exclut `.vite` et `.vite-temp`, avec `TMPDIR=…/cf1a/tmp`. Je n'ai rien changé aux fichiers de `node_modules` du dépôt
  principal (je ne les ai pas « rétablis » non plus : je n'en ai pas l'état d'avant le contenu).

## 10. Où j'ai travaillé, et nettoyage [V]

- Copie `…/cf1a/sonde-rf2` : un dossier du même nom, reste d'une tentative du 2026-10-23, a été retiré d'abord ; puis `git archive` de
  `HEAD` (`abae1a3a`), `build/sheetjs` recopié, `node_modules` en dossier de 295 liens vers le dépôt principal **sans `.vite` ni
  `.vite-temp`** (Vitest a créé les siens dans la copie : `node_modules/.vite/vitest/…/results.json` de la copie daté de mes passages).
  `TMPDIR=…/cf1a/tmp` pour tout. Aucun Vitest dans `wt-cf1a`, aucun `git worktree add`, aucun `git fetch` dans un dépôt de
  `/home/user/project-os-desktop`.
- Après chaque défaut : contenu d'origine recopié et contrôlé ; après tout : `diff -rq` de `src`, `tests`, `docs`, `scripts` contre
  `wt-cf1a` vide ; puis copie retirée (`rm -rf`, liens compris, sans suivre les liens), ainsi que mon dépôt nu `p8-r5`. Restent
  sous `…/relecture-5-b/` mes scripts et sorties. Mes passages ont laissé 52 dossiers temporaires dans `…/cf1a/tmp` (le `TMPDIR`
  assigné), comme les passages précédents ; je ne les ai pas effacés.
- Aucun processus restant (ni Vitest, ni boucle active).
- `git -C …/wt-cf1a status` : vide, avant et après, à `abae1a3a` ; aucune modification ni commit de ma part. Rien n'est poussé. Le
  `.patch` n'a pas été appliqué.

## 11. Non vérifié [O]

- e2e (`connectors-sources`, `connectors`, `connectors-webdav`, `providers`), suite complète dans une copie conforme, `npm run verify` :
  restent à la livraison (session), puis à l'intégration (coordination). Je n'annonce pas « terminé ».
- Les neuf fichiers rejoués de CF-V et `providers.spec.ts`.
- Le comportement sous Windows.
- Le contenu des fiches des branches avancées depuis la reprise 2 (seuls les chemins sont comparés).
