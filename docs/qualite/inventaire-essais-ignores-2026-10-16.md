# Inventaire des essais ignorés — recette Windows hébergée et suite Linux (2026-10-16)

- **Date** : inventaire arrêté le 2026-10-16, rédigé dans la nuit du 16 au 17 octobre 2026 (UTC), corrigé le
  2026-10-17 après relecture.
- **Chantier** : `inventaire-ignores` (coordination), reprise après relecture hostile. Ce document remplace le rapport
  refusé du même chantier ; il n'est relié à aucune décision.
- **Révisions** : code lu à `c1ceb05e` (branche `claude/cool-curie-c6snmd`), contrôles ponctuels à la tête `cbc6e4e1`
  (§12) ; recette Windows lue sur `b50cb240` (run 38973630195) et `644fd500` (run 38980506888) ; suite Linux complète
  sur `b50cb240`, rejeux ciblés sur `c1ceb05e`.
- **Tours** : tour 1 (nuit du 16 au 17) : journaux et mesures Linux. Tour 2 (2026-10-17) : reclassement des 13 essais
  du composant ONE, recette verte de `644fd500`, corrections de la relecture. Seul essai Linux refait au tour 2 :
  `one-component.test.ts` sans composant (§13).
- **Statut** : inventaire. Rien n'est ajouté aux workflows ni aux essais ; les propositions (§10) sont à arbitrer.

Conventions : **[V]** vérifié (journal, API GitHub ou exécution citée) ; **[C]** déduit du code, sans exécution ;
**[H]** hypothèse, non essayée ; **[P]** proposition, non réalisée ; **[O]** point ouvert. « Ignoré » = compté
`skipped` par Vitest.

## 1. Résumé

- **Windows hébergé [V]** : run 38973630195 (`recette-windows.yml`, `b50cb240`, 2026-10-16) : `Tests 1 failed |
  4482 passed | 211 skipped (4694)`, 211 ignorés dans 38 fichiers. Run 38980506888 (`644fd500`, fini le 2026-10-17 à
  00:23Z) : recette **entièrement verte**, `Tests 4485 passed | 211 skipped (4696)`, mêmes 38 fichiers, même nombre
  d'ignorés dans chacun. Répartition (§3) :
  - 11 deviendraient exécutables sur la machine hébergée par une étape de préparation (Chromium 2, mesures 5,
    LibreOffice 4) ;
  - 23 sont déjà exécutés sous `windows-2022` par deux autres workflows manuels (`qualification-one-windows.yml` pour les 22 essais ONE, `qualification-extensions-windows.yml` pour X4) : les 22 essais ONE (13 du composant
    préparé, 9 du binaire de test), **réussis** au run 38795736286 (`one-component.test.ts (25 tests)`,
    `31 passed (31)`), et le rapport X4, **en échec voulu** (run 38873814039) ;
  - 7 attendent qu'on lève une garde d'essai (point HTTPS réel) ;
  - 170 sont ignorés par conception sous Windows (POSIX, Linux seul, ONE et ODB inactifs, flux ACL simulé, IPv6, outil).
- **Linux [V]** : suite complète à `b50cb240` : 4 735 essais, 4 634 réussis, 97 ignorés, 4 échecs (§4.1). Rejeu ciblé
  des 15 fichiers concernés à `c1ceb05e` : les mêmes 97 ignorés, même répartition. Sur ces 97 :
  - 15 ont été exécutés et réussis par un rejeu ciblé : 8 du binaire de test ONE (tour 1, **2 min 13 s**, §4.3),
    5 mesures et 2 essais de compte ordinaire (chantier, 2026-10-16) ;
  - 32 exigent un LibreOffice complet (Writer, Impress, Draw), absent de ce poste ;
  - 25 attendent un runtime ODB qu'aucun script du dépôt ne prépare ;
  - 24 sont propres à Windows et 1 est un outil.
- **Sans exécution vérifiée à `b50cb240` ou après, sur aucune plate-forme ni aucun workflow** : **58** essais
  (32 LibreOffice complet, 25 ODB réel, 1 outil). Des exécutions antérieures sont rapportées pour une partie : 25
  LibreOffice par la PR #1 (2026-10-09, base `fdf2c1a4`), et 25/25 ODB réels par `docs/chantiers/CORR-ODB.md` sur un
  runtime hors dépôt. S'y ajoute **1** essai exécuté qui n'a jamais réussi : le rapport X4 natif. Le rapport refusé en
  annonçait 68, à tort (§5).
- **Pendant humain** : sous Windows, le vrai LibreOffice relève de la recette sur poste réel (étapes F15 à F19 de
  `docs/RECETTE_WINDOWS_AGENT.md`, §6). Seule exécution retrouvée : le 2026-10-05 sur `755e5bf3`, sans LibreOffice
  installé, avec F15, F16, F18 et F19 « OK » et F17 « NON FAIT ». Le vrai LibreOffice n'a donc jamais été
  exercé sous Windows. Office, micro réel et transcription mesurée n'ont aucun essai automatique (recette humaine,
  décision 12B).
- **Hors décompte [V]** : `tests/unit/formats-reels.test.ts` compte `0 test` sous Windows, alors qu'il en exécute 41
  sous Linux (§3.5). Aucun essai Access n'est ignoré sous Windows, car la recette exige le composant
  (`PROJECT_OS_REQUIRE_ACCESS=1`, §7).

## 2. Sources et méthode

| Source | Révision, date | Ce qui a été lu ou exécuté | Statut |
|---|---|---|---|
| Run 38973630195, `recette-windows.yml`, tâche « Contrôles et tests unitaires et d'intégration » (job 117217727163, `windows-2022`) | `b50cb240`, 2026-10-16 22:05–23:01Z | Journal complet (4 808 lignes) ; décompte des lignes `(N tests \| M skipped)` par fichier, codes ANSI retirés ; relu au tour 2 pour la comparaison avec `644fd500` | [V] 38 fichiers, total 211 = résumé de Vitest |
| Même run, jobs e2e 117217727070 (sources) et 117217727216 (application installée) | idem | Journaux complets (422 et 525 lignes) | [V] §8 |
| Run 38980506888, `recette-windows.yml`, job des tests 117240043745 (`windows-2022`) | `644fd500`, 2026-10-16 23:16Z → 2026-10-17 00:23:17Z | État des 4 jobs par l'API ; journal complet du job des tests (4 794 lignes) ; fins de journal des jobs e2e 117240043863 et 117240043994 | [V] 4 jobs réussis ; `Test Files 443 passed \| 8 skipped (451)`, `Tests 4485 passed \| 211 skipped (4696)`, aucun échec ; e2e : §8 |
| Run 38986356989, `recette-windows.yml` | `2a2dde1c`, 2026-10-17 00:26Z | API ; annotations de la tâche « Demande de recette » (job 117258637115) | [V] **non démarré** : « The job was not started because recent account payments have failed or your spending limit needs to be increased » ; tâches Windows `skipped` |
| Run 38795736286, `qualification-one-windows.yml` (job 116631533384) | `43759189`, 2026-10-15 19:39–19:44Z | Journal complet au tour 1, fin du journal relue au tour 2 ; durées des étapes par l'API `actions/runs/38795736286/jobs` | [V] §3.2 |
| Runs 38751269700 et 38777564906 (même workflow) | 2026-10-15 | Durées seulement (API) | [V] 35 min 50 s et 36 min 17 s |
| Run 38873814039, `qualification-extensions-windows.yml` (job 116883959531) | `29936517`, 2026-10-16 08:27Z | Journal complet (431 lignes) | [V] §3.2, §6 |
| Suite Linux complète | `b50cb240`, 2026-10-16 | Exécutée par le chantier (`TMPDIR` sous `/dev/shm`, rapport JSON), refaite à l'identique par la relecture | [V] par deux exécutions ; non relancée ici (§12) |
| Rejeu ciblé Linux, 15 fichiers | `c1ceb05e`, 2026-10-16 23:5xZ | Tour 1, 23 s, rapport JSON | [V] 363 essais, 266 réussis, 97 ignorés, 0 échec |
| Binaire de test ONE sous Linux | `c1ceb05e`, 2026-10-16 23:46–23:49Z | Tour 1 : `build.mjs` puis `test-native.mjs` avec Rust 1.90.0 déjà installé | [V] §4.3 |
| `tests/unit/one-component.test.ts` sous Linux, sans composant ni binaire de test | `cbc6e4e1`, 2026-10-17 00:47Z | Tour 2, reporter détaillé | [V] `3 passed \| 22 skipped (25)` : 13 ignorés dans le bloc du composant préparé, 9 dans celui du binaire de test |
| `tests/unit/formats-reels.test.ts` sous Linux | `c1ceb05e` | Tour 1 | [V] `41 passed (41)` |
| PR #1 et sa branche `origin/devin/1791574159-campagne-complementaire-linux` (`6a2489e8`) | base `fdf2c1a4`, 2026-10-09 | API `pulls/1`, workflow et manifeste lus dans la branche | [V] §9 |
| `rapports/2026-10-05-755e5bf3-journaux/essais-ignores.json` | commit `733be7a0`, branche `origin/claude/recette-windows` (absent de la tête) | Lu et additionné | [V] 69 ignorés dans 15 fichiers |
| `rapports/2026-10-05-755e5bf3-recette-agent.md` | même branche (tête `c7bcfa4b`) | Lignes F15 à F19 (l. 448-452) ; recherche de F15-F19 et de « LibreOffice » dans les rapports `eef4ffcf` et `cfcafd63` | [V] §6 |
| Gardes des essais | `c1ceb05e` | Lecture des `skipIf`, `runIf`, `describe.skipIf`, `context.skip` ; `git diff b50cb240 c1ceb05e -- tests` ne touche aucune garde | [C] |

Lecture des journaux [V] : `gh api …/actions/jobs/<id>/logs` échoue ici, car il refuse la redirection vers l'hôte de
stockage de GitHub ; le téléchargement direct de l'archive est refusé par le mandataire (403). Les journaux ont donc
été lus par l'outil `get_job_logs` du serveur GitHub.

## 3. Windows : les 211 essais ignorés (runs 38973630195 et 38980506888)

Colonne « Linux » : issue dans la suite Linux complète à `b50cb240` (et au rejeu ciblé à `c1ceb05e` pour les fichiers
qui y figurent).

Écarts entre runs [V] :

- 209 ignorés au run 38948936384 (`1ddaf658`), 211 au run 38973630195 (`b50cb240`). Les 2 essais de plus viennent du
  bloc « poste Windows simulé » de `acl-ntfs` (37 → 39). Les 2 essais `icacls` réels ajoutés entre ces deux révisions
  ont tourné et réussi sous Windows : le bloc « icacls réel » compte `(16)` réussis.
- Du run 38973630195 au run 38980506888 (`644fd500`) : mêmes 38 fichiers, même nombre d'ignorés dans chacun
  (comparaison fichier par fichier des deux journaux). Le total passe de 4 694 à 4 696 essais : `acl-ntfs` compte
  `(80 tests | 39 skipped)` au lieu de 79, bloc « icacls réel » toujours `(16)` réussis ; `hosting-verrou-lent.test.ts`
  (1 essai, aucun ignoré) est nouveau.

### 3.1 Exécutables sur la machine hébergée après une étape de préparation (11)

| Famille (nombre) | Fichiers | Garde [C] | Étape possible, téléchargement, coût | Linux |
|---|---|---|---|---|
| Chromium (2) | `integration/documents-print-pdf-chromium` | `describe.skipIf(candidates.length === 0)` : ni l'exécutable de Playwright ni `PLAYWRIGHT_BROWSERS_PATH` (l. 18-19, 34) | `npx playwright install chromium` ; révision fixée par la version verrouillée (Playwright 1.63.0 → Chromium révision 1243, « Chrome for Testing » 153.0.8010.12, `node_modules/playwright-core/browsers.json`) [V] ; aucune empreinte contrôlée par le dépôt ; coût [H] 1 à 2 min | réussis (2) |
| Mesures du portefeuille (5) | `integration/portfolio-perf` (3), `integration/portfolio-bench` (2) | `ENABLED = !!process.env.PORTFOLIO_BENCH` (l. 21 et 39) | variable seule, aucun téléchargement ; Windows non mesuré | ignorés ; 8/8 réussis avec `PORTFOLIO_BENCH=1` (rejeu du chantier, 134 s ; 6 min 24 s pour la relecture, poste chargé) [V] |
| LibreOffice, chemins multi-plates-formes (4) | `unit/formats-conversion` (2), `integration/formats-office-export` (1), `integration/documents-xlsb` (1) | `formats-conversion` : `real` cherché par `locateConverter()` sur toute plate-forme (l. 207), puis `runIf(real !== null)` (l. 212) et `runIf(real?.families.text === true)` (l. 217) ; `formats-office-export` : `context.skip` hors état « disponible » (l. 93) ; `documents-xlsb` : `soffice --version` ou `PROJECT_OS_XLSB_TEST_SOFFICE` (l. 19-21), `it.skipIf(!available)` (l. 80) | LibreOffice absent de l'image `windows-2022` ; installation épinglée à définir (§10) ; coût [H] | 2 réussis (« LibreOffice trouvé », `documents-xlsb`) ; 2 ignorés (LibreOffice incomplet ici) |

### 3.2 Déjà exécutés sous `windows-2022` par d'autres workflows manuels (23)

| Famille (nombre) | Fichiers | Garde [C] | Exécution [V] |
|---|---|---|---|
| Composant ONE natif préparé (13) | `unit/one-component`, bloc « composant ONE natif réellement préparé » | `describe.skipIf(!existsSync(binary))`, `binary` sous `PROJECT_OS_ONE_COMPONENT` ou `build/one/win32-x64` (l. 11-12, 74) ; la recette ne pose ni l'un ni l'autre | Run 38795736286 (`43759189`, 2026-10-15) : `scripts/one/qualify-windows.mjs` lance `test-native.mjs` avec `PROJECT_OS_ONE_COMPONENT` vers le composant Windows préparé (l. 153-154). Journal : `one-component.test.ts (25 tests)`, aucun ignoré. 25 = 3 + 13 + 9 (blocs l. 23, 74 et 169 ; essai Linux du tour 2 sans composant : `3 passed \| 22 skipped (25)`) |
| Binaire de test ONE (9) | `unit/one-component`, bloc « mêmes chemins du moteur avec plafonds réduits, binaire de test séparé » | `describe.skipIf(!testBinary)`, `testBinary = process.env.PROJECT_OS_ONE_TEST_BINARY` (l. 168-169), posé par `scripts/one/test-native.mjs` (l. 25) ; le cas « le Job Windows empêche réellement le descendant du même exécutable » est en plus `skipIf(platform !== 'win32')` (l. 170) | Même run : bloc « binaire de test séparé (9) » réussi, `Tests 31 passed (31)` |
| Rapport X4 natif (1) | `integration/windows-extension-qualification` | `skipIf(platform !== 'win32' \|\| !POS_WIN_X4_REPORT_PATH)` ; variable posée par `scripts/windows/qualify-extensions.ps1` | Run 38873814039 (`29936517`, 2026-10-16) : `9 tests \| 1 failed`, l'essai « WIN-X4 — real Windows report must qualify every required operation (NOT_TESTED blocks) » **échoue comme prévu** : 10 cas `NOT_TESTED:NATIVE_INSTRUMENTATION_NOT_IMPLEMENTED` (`docs/chantiers/CORR-WIN-X4.md`, l. 48 et 128). Test, script et workflow inchangés de `29936517` à `c1ceb05e`. Après, `dfae2b4c` (portage de la PR #11) modifie le script (16 lignes) et le fichier d'essai (+37 lignes) sans toucher la garde [C] ; non rejoué depuis |

Les 22 essais ONE sont exigés par ce workflow [C] : `summarizeNativeTests` refuse un rapport qui n'a pas 31 essais
réussis et 0 ignoré (`qualify-windows.mjs`, l. 93-95), dont 25 dans `one-component.test.ts` (l. 103). Fichiers
d'essai, `scripts/one`, `scripts/components/one` et `.github/workflows/qualification-one-windows.yml` sont inchangés
de `43759189` à `cbc6e4e1` (`git diff --stat` vide) [V]. Le run se termine en échec **par construction** : statut
`{"status":"INCOMPLETE","reasons":["STANDARD_ACCOUNT_NOT_ATTESTED","JOB_REFUSAL_NOT_TESTED"]}` (l. 170). Le script rend
alors 2 (l. 177) [C] ; le journal affiche « Process completed with exit code 1 » [V].

Coût mesuré du workflow ONE (run 38795736286, le dernier) [V] :

| Étape | Durée |
|---|---|
| Run entier (création → fin) | 4 min 25 s |
| Job `diagnose` (`windows-2022`) | 4 min 18 s |
| `npm ci` | 18 s |
| Préparation native (« Verify official toolchain and compile offline sources ») | 3 min 19 s, dont archives Rust téléchargées et vérifiées à « +10s », MSVC à « +13s », composant compilé à « +80s », binaire de test à « +198s » |
| Essais natifs (« Exercise real native limits… ») | 10 s, dont Vitest 7,81 s |

Les 35 minutes citées par le rapport refusé correspondent aux runs 38751269700 (35 min 50 s) et 38777564906
(36 min 17 s) : la liste des membres d'une archive y restait bloquée. Ce blocage est corrigé depuis :
`scripts/one/prepare-windows.ps1` appelle désormais le `tar` de Windows (`System32\tar.exe`) avec un délai borné
(l. 44-55, attente bornée l. 52 ; commentaire l. 40-43). Le « 12 minutes de la première exécution » de la l. 14 du même
script est antérieur à cette correction.

### 3.3 Exécutables après la levée d'une garde (7)

| Fichiers (nombre) | Garde [C] | Origine de la garde [V par `git log -S`] | Linux |
|---|---|---|---|
| `integration/sync-epinglage` (5) | `hasOpenssl` rendu faux sous win32 (l. 32-41), `describe.skipIf(!hasOpenssl)` (l. 117) | chantier K, `3ef43526` (2026-10-02, O-3 épinglage) ; aucune revue citée dans le fichier | réussis (5) |
| `integration/sync-contenus-point` (1, MC41-K-2) | même construction (l. 1008-1019) | chantier K, `b154b8f4` (2026-10-03, MC41-K-2) | réussi (1) |
| `integration/hosting-certificat` (1) | `runnable = hasOpenssl && platform !== 'win32'` (l. 26) | revue **MC44-O-2**, « choix réversible, à revoir » ; « même garde que le test de K (`sync-epinglage.test.ts`) » (l. 21-25) | réussi (1) |

Lever ces gardes demande de vérifier `deploy/point/generer-certificat.sh` avec le `sh` de Git pour Windows et la
résolution de `localhost`. [V] `openssl` est présent sur l'image : dans `hosting.test.ts`, seul l'essai `/proc`
(`skipIf(platform !== 'linux')`, l. 406) est ignoré ; l'essai `skipIf(!hasOpenssl)` (l. 423) a tourné.

### 3.4 Ignorés par conception sous Windows (170)

| Famille (nombre) | Fichiers (nombre) | Garde [C] | Exécutable sous Windows ? | Linux |
|---|---|---|---|---|
| Wrapper ONE avec runner doublé (19) | `unit/documents-one`, bloc « wrapper ONE : composant et protocole avec runner doublé » (l. 175) | `describe.skipIf(platform !== 'linux' \|\| arch !== 'x64')` ; processus et confinement simulés (`runExternal` et `locateOneSandbox` doublés) | non tant que ONE n'est pas activé sous Windows ; activation = décision du propriétaire après une qualification aujourd'hui `INCOMPLETE` | réussis (19) |
| ONE réel, moteur préparé (5) | `integration/documents-one`, bloc « ONE réel : moteur préparé, corpus binaire fictif et API Documents » (l. 35) | même garde Linux x64 | idem | réussis (5) |
| Confinement ONE par Bubblewrap (6) | `unit/one-isolation` (l. 81, 106) | `located` cherché sous Linux x64 seulement (décision 11A) | jamais (Windows passe par un Job) | réussis (6) |
| ODB réel (25) | `integration/imports-odb` | `realOdbTests = platform === 'linux' && !!PROJECT_OS_ODB_TEST_RUNTIME` (`tests/fixtures/imports/odb/runtime.ts`, l. 9-10) | jamais (`PLATFORM_UNSUPPORTED`, `docs/formats/ODB.md` l. 8) | ignorés (§4.2) |
| ODB, runtime synthétique (3) | `unit/imports-odb` | modes POSIX 0o700 que NTFS ne représente pas | jamais | réussis (3) |
| Matrice des formats (1) | `unit/formats-matrix` | `context.skip` : `[formats] Non éprouvé sur win32-x64 : … formats:one:import … formats:one:preview … formats:odb:import` (journal) | jamais tant que ONE et ODB sont inactifs sous Windows | réussi sans objet (liste vide, `formats-matrix.test.ts` l. 137) ; l'essai voisin des preuves (l. 123) échoue faute de preuve ODB (§4.1) |
| LibreOffice cherché sous Linux seulement (31) | `integration/formats-libreoffice` (25), `integration/formats-publisher` (2), `unit/formats-plat` (3), `unit/formats-robustesse-7` (1) | `formats-libreoffice` : limité à Linux par **MC38-L-2** (en-tête l. 12-14), convertisseur cherché sous Linux seulement depuis **MC39-L-2** (l. 42-47) ; `formats-publisher` : `platform === 'linux'` (l. 22) ; `formats-plat` : `/usr/bin/soffice` ou `/usr/lib/libreoffice/program/soffice` (l. 172) ; `formats-robustesse-7` : `/usr/lib/libreoffice/…/Candy.otp` (l. 188) | pas en automatique sans réécrire les gardes ; **pendant humain** : recette sur poste Windows réel, F15 à F19 (§6) | 1 réussi (`Candy.otp`), 30 ignorés ici (LibreOffice incomplet) |
| Flux ACL « poste Windows simulé » (39) | `unit/acl-ntfs` | `describe.skipIf(WIN)` ; sous Windows, le flux réel `icacls` (16 essais) tourne à la place | jamais (doublon du flux réel) | réussis (39) |
| Sémantique POSIX (39) | `integration/sync-magasin-espace` (17 : 10 win32, 6 `!asRoot`, 1 `asRoot \|\| !procSelfIsRootLink`), `integration/backup` (2), `integration/documents-releve-projet` (2), `integration/ouverture-non-bloquante` (3), `integration/audit-audio-purge` (2), `integration/sync-sec-autorite` (1), `integration/workspace-chemin-long` (1), `integration/files-remove-tree-montage-reel` (1), `integration/hosting` (1, `/proc`), `unit/bounded-file` (2), `unit/dist-dossier-perime` (3), `unit/files-remove-tree` (1), `unit/formats-conversion` (1, l. 169), `unit/vault-throttle` (1), `unit/package-odb` (1) | modes, liens, FIFO, `O_NOFOLLOW`, tmpfs, `/proc`, nom non UTF-8, compte root | jamais (le produit ne contrôle pas ces objets sous Windows) | 37 réussis (root) ; les 2 qui exigent un compte ordinaire réussis au rejeu `nobody` du chantier |
| Réseau : IPv6 (1) | `integration/sync-review-m2r2` | `it.skipIf(IPV6)` (l. 181) : la machine hébergée écoute sur `::1` | jamais sur un poste doté d'IPv6 | réussi (ce poste n'a pas d'IPv6) |
| Outil (1) | `unit/migrations-frozen` | `skipIf(!MIGRATIONS_FINGERPRINTS_OUT)` (l. 294) : écrit les empreintes d'une diffusion | jamais en recette (ce n'est pas une vérification) | ignoré |

Total : 11 + 23 + 7 + 170 = 211 [V].

### 3.5 Hors décompte, même job [V]

- Rejeu sous le Node d'Electron (« Read-only removals ») : `8 passed (8)` fichiers, `72 passed | 1 skipped (73)`, aux
  runs 38973630195 et 38980506888 ; l'ignoré est `unit/files-remove-tree` (nom non UTF-8, Linux seulement). Après
  `644fd500`, la liste passe à 13 fichiers (`c1ceb05e` : Access, B1, M3, B3 ;
  `.github/workflows/recette-windows.yml`, l. 183-198 à `cbc6e4e1`). Elle n'a pas encore tourné sous Windows : le run
  38986356989 (`2a2dde1c`) n'a pas démarré (§2).
- `tests/unit/formats-reels.test.ts` : `↓ (0 test)` aux deux runs. `describe.skipIf(REAL.length === 0)` et
  `it.each(REAL)` lisent `/usr/lib/libreoffice/share/template/common` (l. 13, 18, 23-24) : sous Windows la liste est
  vide, donc aucun essai n'est compté, pas même comme ignoré. Sous Linux à `c1ceb05e` : `41 passed (41)`.
- L'échec du run 38973630195 (`hosting.test.ts`, MC11-O-7 : `expected 'running' to be 'failed'`, l. 395) est corrigé
  par `9f123cb5` (« nonce du verrou du point retenu même après un démarrage lent »). **Vérifié sous Windows** au run
  38980506888 (`644fd500`, qui contient ce commit) : `hosting.test.ts (14 tests | 1 skipped)` sans échec ; l'essai
  « arrêt brutal puis pid réattribué : notre verrou mort n'est plus « en marche », arrêt immédiat (MC11-O-7) » réussit
  en 17,9 s ; l'essai voisin de `hosting-verrou-lent.test.ts` (« … même après un démarrage lent ») réussit en 18,6 s.

## 4. Linux : les 97 essais ignorés

### 4.1 Résultats bruts

- **Suite complète à `b50cb240`** (chantier, puis relecture) [V] : 4 735 essais, 4 634 réussis, 97 ignorés, 4 échecs,
  450 fichiers. Trois échecs (`extensions-x3`, `extensions-x3-securite`) viennent du `TMPDIR` placé sous `/dev/shm` :
  le produit refuse un fichier choisi « du système (/proc, /sys, /dev…) ». Rejoués avec un `TMPDIR` hors de `/dev`, ils
  passent : 30/30 (même constat dans `docs/STATUS.md`, l. 17). Le quatrième est l'échec environnemental connu de
  `unit/formats-matrix` : la preuve `formats:odb:import` manque.
- **Rejeu ciblé à `c1ceb05e`** (tour 1) [V] : les 15 fichiers qui portent ces 97 ignorés donnent `363` essais,
  `266` réussis, `97` ignorés et `0` échec, avec la répartition du §4.2. Il a été lancé avec
  `PROJECT_OS_ONE_COMPONENT` pointant vers le composant préparé du poste.
- **Poste** [V] : LibreOffice 24.2.7 **Calc seul** (`dpkg` : `libreoffice-calc` et `libreoffice-core`
  `4:24.2.7-0ubuntu0.24.04.7`, sans Writer, Impress ni Draw) ; OpenSSL 3.0.13 ; Bubblewrap 0.9.0 ; Java 21 ; Rust
  1.94.1 par défaut et **1.90.0 installée par rustup** (dossier `~/.rustup/toolchains/1.90.0-x86_64-unknown-linux-gnu`
  daté du 2026-10-14 20:32 UTC) ; root ; pas d'IPv6 ; 4 processeurs, charge de 4 à 7 pendant les mesures.

### 4.2 Répartition

| Famille (nombre) | Fichiers (nombre) | Garde [C] | Exécutable par | Étape, coût |
|---|---|---|---|---|
| LibreOffice complet (32) | `integration/formats-libreoffice` (25), `integration/formats-publisher` (2), `integration/formats-office-export` (1), `unit/formats-conversion` (1, conversion réelle d'un `.docx`), `unit/formats-plat` (3) | `formats-libreoffice` : `describe.skipIf(!available)`, état « disponible » exigé (l. 50, 94) ; `formats-publisher` : `describe.skipIf(!real?.families.drawing)`, famille dessin (Draw) exigée (l. 139) ; `formats-office-export` : `context.skip` hors état « disponible » (l. 93) ; `formats-conversion` : `runIf(real?.families.text === true)` (l. 217) ; `formats-plat` : la sonde de conversion vers `.fodt` échoue (l. 172-181) | auto Linux, après installation de Writer, Impress et Draw ; **non installé ici** (machine partagée, disque racine à moins de 1 Go libre) | §10 ; tâche `linux-libreoffice` de la PR #1 sur `ubuntu-22.04` (npm ci, apt, essais) : 2 min 51 s et 2 min 36 s (runs 37980760454 et 37980784795, 2026-10-09) [V] |
| Compte ordinaire (2) | `integration/sync-magasin-espace` (1, « hors root »), `integration/audit-audio-purge` (1, EACCES réel) | `skipIf(asRoot \|\| …)`, `skipIf(getuid() === 0)` | auto Linux, **[V]** rejoués sous `nobody` par le chantier : 42 réussis, 6 ignorés (les 6 essais « root » s'ignorent alors) | deux passages, root et compte ordinaire ; quelques secondes |
| Mesures (5) | `integration/portfolio-perf` (3), `integration/portfolio-bench` (2) | `PORTFOLIO_BENCH` absent | auto Linux, **[V]** rejeu du chantier : 8/8 en 134 s | variable seule ; chiffres indicatifs (poste partagé) |
| Binaire de test ONE (8) | `unit/one-component`, bloc « binaire de test séparé », hors cas Job Windows | `PROJECT_OS_ONE_TEST_BINARY` absent | auto Linux, **[V] tour 1** : 8/8 réussis | §4.3 : **2 min 13 s, sans téléchargement** |
| ODB réel (25) | `integration/imports-odb` | `PROJECT_OS_ODB_TEST_RUNTIME` absent | ni automatique ni humain **en l'état** : le runtime Debian 13 (LibreOffice Base 25.2, Python 3.13/pyuno, Java 21, HSQLDB 1.8, Firebird 4.0, Bubblewrap 0.12.0, `docs/formats/ODB.md` l. 3-5) s'installe « séparément » ; **aucun script du dépôt ne le prépare à `c1ceb05e`** (`scripts/odb/` ne contient que `project_os_odb.py`) [V] | chantier `preuve-odb` inscrit au registre, non intégré à `c1ceb05e` |
| Propres à Windows (24) | `unit/acl-ntfs` (16 « icacls réel » + 1 « explication des refus »), `integration/workspace-acl` (5), `unit/one-component` (1, Job Windows), `integration/windows-extension-qualification` (1, X4) | `describe.skipIf(!WIN)`, `skipIf(platform !== 'win32' …)` | jamais sous Linux ; **[V]** les 22 premiers ont tourné dans la recette Windows des runs 38973630195 et 38980506888 (bloc « icacls réel » `(16)` réussi, `workspace-acl.test.ts (5 tests)`) ; Job Windows : run 38795736286 ; X4 : run 38873814039, en échec voulu | — |
| Outil (1) | `unit/migrations-frozen` | `MIGRATIONS_FINGERPRINTS_OUT` absent | jamais (préparation d'une diffusion) | — |

Total : 32 + 2 + 5 + 8 + 25 + 24 + 1 = 97 [V].

### 4.3 Binaire de test ONE sous Linux : commande et durée mesurées (tour 1) [V]

Chaîne : `rustc 1.90.0 (1159e78c4 2025-09-14)` et `cargo 1.90.0 (840b83a10 2025-07-30)`, déjà installées. Le
script exige cette version exacte (`scripts/one/build.mjs`, l. 45 ; `rustVersion: "1.90.0"` dans
`scripts/components/one/manifest-source.json`). Sources Cargo hors ligne, dans le dépôt. Rien n'a été téléchargé.

```sh
T=/root/.rustup/toolchains/1.90.0-x86_64-unknown-linux-gnu/bin
W=<dossier de travail>/work ; O=<dossier de travail>/component
node scripts/one/build.mjs --work "$W" --rustc "$T/rustc" --cargo "$T/cargo" --out "$O"            # 43,7 s
PROJECT_OS_ONE_COMPONENT="$O" node scripts/one/test-native.mjs --work "$W" \
  --rustc "$T/rustc" --cargo "$T/cargo" --report <rapport>.json                                     # 88,9 s
```

- `build.mjs` : composant `linux-x64`, `qualified: true`, binaire de 1 056 704 octets, 143 fichiers.
- `test-native.mjs` enchaîne `cargo test` (1 essai Rust réussi), la construction avec `--features test-probes`, puis
  Vitest : `one-contract.test.ts (6 tests)` et `one-component.test.ts (25 tests | 1 skipped)`, `Tests 30 passed |
  1 skipped (31)`. Les 8 essais du bloc « binaire de test séparé » ont réussi (plafonds `input`, `pages`, `blocks`,
  `text`, `depth`, `nodes`, `output`, et « le noyau arrête le dépassement mémoire et CPU réellement tenté »). L'ignoré
  est le cas Job Windows.
- Total : **2 min 13 s** sur un poste chargé. La relecture avait mesuré 58 s + 74 s = 2 min 12 s. Le dossier de travail
  (399 Mo) a été supprimé après la mesure.

## 5. Vue croisée : automatique, autre workflow, humain, jamais

| Statut au 2026-10-16 | Nombre | Détail |
|---|---:|---|
| Ignorés sous Windows et réussis dans la suite Linux complète | 136 | POSIX (37), ACL simulé (39), wrapper ONE à runner doublé (19), lecteur ONE réel (5), confinement ONE (6), composant ONE (13 ; réussis aussi sous Windows par le workflow ONE, §3.2), HTTPS (7), ODB synthétique (3), Chromium (2), LibreOffice partiel (3 : « trouvé », `documents-xlsb`, `Candy.otp`), IPv6 (1), matrice (1 : réussit sans objet sous Linux, aucune case n'y est « non éprouvée sur cette plate-forme ») |
| Ignorés par défaut sur les deux plates-formes, réussis par un rejeu ciblé Linux | 15 | binaire de test ONE (8, tour 1 ; réussis aussi sous Windows par le workflow ONE), mesures (5), compte ordinaire (2, inclus dans les 39 POSIX de Windows) |
| Exécutés sous Windows seulement | 23 | recette hébergée : `acl-ntfs` réel (16), explication des refus (1), `workspace-acl` (5) ; workflow ONE : Job Windows (1) |
| Exécutés par un autre workflow, jamais réussis | 1 | X4 natif (échec voulu, 10 cas `NOT_TESTED`) |
| Sans exécution vérifiée à `b50cb240` ou après | 58 | LibreOffice complet (32 ; pendant humain F15 à F19 sous Windows), ODB réel (25), outil (1) |
| Contrôles invisibles sous Windows (non comptés) | 41 | `formats-reels.test.ts` : `0 test` sous Windows, 41 réussis sous Linux |

Les cinq premières lignes forment une partition des 233 essais ignorés sur au moins une plate-forme : les 211 de
Windows et les 22 ignorés sous Linux seulement (`acl-ntfs` réel, explication des refus, `workspace-acl`). Total :
136 + 15 + 23 + 1 + 58 = 233. La dernière ligne est hors décompte. Le classement suit l'issue Linux : les 22 essais
ONE réussis sous Windows dans le workflow ONE ne le changent pas.

Correction du rapport refusé : il comptait « 68 jamais exécutés » en y mettant les 9 essais du binaire de test ONE et
le X4. Or les 9 ONE ont réussi sous Windows (run 38795736286) et 8 d'entre eux réussissent sous Linux (§4.3) ; le X4,
lui, est exécuté, mais il échoue. Correction du tour 1 : il rangeait aussi les 13 essais du composant ONE préparé parmi
les essais « à préparer » (24 au lieu de 11) ; ils ont réussi sous `windows-2022` dans le même run (§3.2).
Antériorités rapportées, non revérifiées ici : 25 des 32 LibreOffice ont réussi dans la PR #1 (base `fdf2c1a4`, §9) ;
`docs/chantiers/CORR-ODB.md` (l. 92, 122) annonce une « campagne complète 25/25 » ODB, sur un runtime hors dépôt
(`cache/odb-prototype/product-runtime`, l. 114). Depuis `88be8801`, ni `integration/imports-odb.test.ts`, ni ses
fixtures, ni `odb.ts`, ni `odb-isolation.ts` n'ont changé [V].

## 6. Pendant humain : recette sur un poste Windows réel

- **LibreOffice sous Windows.** Aucun essai automatique n'exerce le vrai LibreOffice sous Windows. Les 4 essais
  multi-plates-formes du §3.1 le feraient sur une machine hébergée équipée. Les 31 essais cherchés sous Linux
  seulement renvoient eux-mêmes à la recette humaine :
  - message de `formats-libreoffice.test.ts`, l. 300 : « Vérification LibreOffice ignorée : essais vus seulement sous
    Linux (poste : …) ; sous Windows, recette F15 à F19. » ;
  - en-tête du même fichier, l. 12-14 ;
  - `docs/formats/CONVERTISSEUR.md`, l. 44-47 : le vrai `cmd.exe`, l'expansion retardée, la page de code et l'arrêt par
    `taskkill` « restent à observer à la recette Windows (section F du prompt, étapes F15 à F19) » ;
  - revue `docs/chantiers/controle/revues/2026-10-03-moment-C-MC39-L.md`, l. 45.
- **Étapes F15 à F19** (`docs/RECETTE_WINDOWS_AGENT.md`, section F « Formats Word, Excel, PowerPoint, LibreOffice et
  exports », l. 403 ; tableau l. 424-428). Ce prompt est confié à un agent sur le PC Windows du propriétaire.
  - F15 : page « Formats pris en charge », état du bloc « Convertisseur facultatif (export PDF, formats binaires
    anciens) » ;
  - F16 : « Exporter en PDF… » sans LibreOffice ;
  - F17 : « Détecter de nouveau », « Aperçu fidèle (PDF) » et export avec LibreOffice. Ce logiciel ne s'installe pas
    sans l'accord du propriétaire ;
  - F18 : « Aperçu du texte » ;
  - F19 : import d'un `.doc` (Word 97-2003).

  Libellés vérifiés dans `src/renderer/features/documents/ExportPdfAction.tsx`, `FormatsPage.tsx`,
  `PreviewFileAction.tsx`, `ExportOfficeAction.tsx` et `src/backend/modules/documents/converter.ts` [V].
- **Seule exécution connue [V]** : recette du 2026-10-05 sur `755e5bf3`, poste du propriétaire, rapport
  `rapports/2026-10-05-755e5bf3-recette-agent.md` de la branche `origin/claude/recette-windows`, l. 448-452 :
  - F15 « OK » : convertisseur « aucun », LibreOffice absent ;
  - F16 « OK » : export PDF refusé faute de convertisseur ;
  - F17 « NON FAIT » : « LibreOffice absent, ni installation ni aperçu fidèle/PDF natif exécutés » ;
  - F18 « OK » ;
  - F19 « OK » : import d'un `.doc` refusé faute de convertisseur.

  Aucun rapport plus récent de cette branche (eef4ffcf, cfcafd63) ne les cite. Le pendant humain des 35 essais
  LibreOffice ignorés sous Windows n'a donc jamais été fait **avec** LibreOffice.
- **Sans essai automatique.** Office (Word, Excel, PowerPoint), micro réel, transcription mesurée, compte standard
  Windows et deux postes relèvent de la recette humaine sous Windows 11, après la qualification de l'installateur
  (décision 12B, `docs/coordination/reponses/REP-20261015-R-53.md`, l. 25). Aucun des 211 ignorés ni des parcours e2e
  ignorés ne les remplace.
- **ONE sous Windows.** La qualification reste `INCOMPLETE` (`STANDARD_ACCOUNT_NOT_ATTESTED`,
  `JOB_REFUSAL_NOT_TESTED`). Le motif est écrit dans `scripts/one/qualify-windows.mjs`, l. 168-169 [C] : « The exact
  AUDIO/COORD standard-account port has not yet been attributed. Do not accept an invented receipt. » ; le refus par un
  Job parent incompatible « requires its separate native recipe and review ». Le travail manque ; la machine n'est pas
  en cause. [V] Une machine hébergée `windows-2022` sait porter un compte standard : `qualify-extensions.ps1` y crée un
  compte local jetable, membre des Utilisateurs, et refuse qu'il soit administrateur (l. 137-142 à `c1ceb05e`,
  l. 151-156 à `cbc6e4e1`) ; au run X4 38873814039, le journal affiche
  `CASE:account_standard:PASS:STANDARD_ACCOUNT_OBSERVED`, puis `userRemoved=True` au nettoyage.

## 7. Access et Java

- **Windows hébergé** [V]. L'étape « Optional Access reader (Java 21 of the image, Jackcess pinned by SHA-256) »
  (`.github/workflows/recette-windows.yml`, l. 126-152) désigne Java 21 par `JAVA_HOME_21_X64`. Elle télécharge
  Jackcess 5.0.3 depuis Maven Central, avec l'empreinte épinglée dans `scripts/prepare-access.mjs` (l. 13-15,
  `e2b74b2b…06b6af`), puis pose `PROJECT_OS_REQUIRE_ACCESS=1` si la préparation réussit (l. 149).
  - Au run 38973630195 : « Lecteur Access préparé et testé : build/access (Jackcess 5.0.3, Java 21+ requis sur le
    poste). », en 7 s environ (22:06:49 → 22:06:56). La variable figure ensuite dans l'environnement de l'étape des
    essais.
  - Avec cette variable, un composant absent fait **échouer** l'essai au lieu de l'ignorer
    (`tests/integration/imports-access.test.ts`, l. 13-24 ; même règle dans `tests/e2e/imports-access.spec.ts` et
    `tests/unit/formats-matrix.test.ts`).
  - Résultat : `integration/imports-access` 32, `imports-access-leftover` 6, `imports-access-cleanup` 7,
    `imports-access-leftover-interne` 7, `unit/imports-access` 17 et `unit/check-package-access` 5 essais, tous
    réussis, **aucun ignoré**. C'est pourquoi aucun des 211 ne concerne Access.
- **Linux**. Java 21 et `build/access` étaient présents pour la suite complète à `b50cb240` (copie du composant
  préparé) : les essais Access y ont tourné.
- **Java ailleurs**. Java 21 fait aussi partie du runtime ODB (HSQLDB), qui n'est pas préparé (§4.2).

## 8. Parcours e2e ignorés sous Windows (run 38973630195) [V]

| Parcours | Sources : 137 réussis, 5 ignorés (16,9 min) | Application installée : 132 réussis, 10 ignorés (14,3 min) | Motif [C] | Couvert ailleurs |
|---|---|---|---|---|
| `documents-one.spec.ts:18` | ignoré | ignoré | ONE qualifié sous Linux x64 seulement | [H] e2e Linux |
| `extensions-host.spec.ts:293` | ignoré | ignoré | Linux, root et `POS_E2E_SANDBOX_USER` | PR #1, tâche `linux-e2e` (2026-10-09) |
| `imports-odb.spec.ts:24` (2) | ignorés | ignorés | Linux et `PROJECT_OS_ODB_TEST_RUNTIME` | nulle part aujourd'hui |
| `vault.spec.ts:89` (empaqueté) | ignoré | réussi | exige l'exécutable empaqueté (CH-93) | tâche « installée » |
| `audit-formats.spec.ts:19`, `documents-pdf.spec.ts:54`, `local-stt.spec.ts:38`, `print-port.spec.ts:53`, `vault.spec.ts:17` et `:160` | réussis | ignorés | aiguillages de développement refusés en empaqueté (CH-88) | tâche « sources » |

Mêmes nombres et même liste qu'au run 38948936384 (`1ddaf658`) et qu'au run 38980506888 (`644fd500` : sources 137
réussis et 5 ignorés en 14,6 min, application installée 132 réussis et 10 ignorés en 16,8 min). Les parcours
`documents-one`, `extensions-host` et `imports-odb` (2) n'ont jamais été joués sous Windows.

## 9. PR #1 : campagne complémentaire Linux

Constat [V] :

- **État.** Pull request ouverte, non fusionnée : « Campagne complémentaire Linux : exécuter les 55 essais ignorés par
  la recette Windows », branche `devin/1791574159-campagne-complementaire-linux` (`6a2489e8`), base `fdf2c1a4`, créée
  le 2026-10-09. Ses fichiers (`.github/workflows/campagne-complementaire.yml`, `scripts/campagne/manifeste.json`,
  `synthese.mjs`, `preuve-pdf-chromium.mjs`) n'existent pas à `c1ceb05e`.
- **Origine des 55.** La PR dit avoir « reconstruit [son manifeste] depuis `essais-ignores.json` de la recette Windows
  du 2026-10-05 ». Ce fichier (`733be7a0`, branche `origin/claude/recette-windows`) recense **69** ignorés dans 15
  fichiers, et non 55 : le rapport refusé l'affirmait sans source. Le manifeste compte bien 55 essais, en six familles :
  LibreOffice 25, stockage 17, épinglage 5, mesures 5, Chromium 2, e2e 1 (`extensions-host.spec.ts`).
  - 52 viennent de `essais-ignores.json` : `formats-libreoffice` (25), `sync-magasin-espace` (17), `sync-epinglage`
    (5), `portfolio-perf` et `portfolio-bench` (5).
  - 3 n'y figurent pas, et la PR les ajoute : les 2 essais Chromium et le parcours e2e.
  - Les 17 autres ignorés de `essais-ignores.json` n'entrent pas dans le manifeste.

  La reprise du même jour sur `eef4ffcf` compte aussi 69 ignorés
  (`docs/qualite/recette-windows-2026-10-05-eef4ffcf-suites.md`, l. 27).
- **Exécutions.** Contrôles du 2026-10-09 : `synthese` réussie dans les runs 37980760454 et 37980784795, ce qui, selon
  la règle du script, vaut 55 essais exécutés et réussis sur `fdf2c1a4` ; `suite-normale-windows` est en échec. Ces
  journaux n'ont pas été relus.
- **Couverture à `b50cb240`** (manifeste confronté au JSON Linux, chantier puis relecture) : 23 essais réussis dans la
  suite, 6 de plus par des rejeux ciblés, 26 restants (25 LibreOffice, 1 e2e). Un titre est périmé : l'essai « image
  liée par HTTP (serveur local) : deux requêtes sans le profil du produit, aucune avec lui » s'appelle maintenant
  « image liée par HTTP : témoin autorisant les liens joignable, aucune requête avec le profil du produit ».
- **Épinglage, à corriger si la PR est reprise.** Le workflow utilise des étiquettes mobiles : `actions/checkout@v4`,
  `actions/setup-node@v4`, `actions/upload-artifact@v4`, `actions/download-artifact@v4` (tâche `synthese`, l. 150),
  et `NODE_VERSION: '24'`. La tâche `suite-normale-windows` tourne sur `runs-on: windows-latest` (l. 168) ; les autres
  tâches nomment `ubuntu-22.04`. Les workflows actuels épinglent chaque action par SHA (`checkout@11bd7190…`,
  `setup-node@49933ea5…`, `upload-artifact@ea165f8d…`) et Node par version exacte. Les installations
  `apt-get install … libreoffice-*`, `poppler-utils`, `xvfb` et `npx playwright install --with-deps chromium` sont
  faites sans version.
- **Déclencheurs.** `pull_request`, et `push` sur `main` et `devin/**` (l. 6-10). Ils lanceraient à chaque poussée la
  tâche Windows facturable `suite-normale-windows`, sans le garde-fou `cost_authorized` des workflows actuels.

Conclusion : la PR #1 n'est pas couverte par la suite Linux actuelle. Elle peut servir de base, à reprendre sur la tête
avec un manifeste régénéré depuis un rapport JSON réel et des actions épinglées.

## 10. Propositions [P] (non réalisées, à arbitrer)

Règle commune : chaque téléchargement a une version exacte et une empreinte écrite dans le dépôt, comme Jackcess
(`scripts/prepare-access.mjs`, l. 14) et la chaîne Rust de Windows (`scripts/one/windows-toolchain.json`). Chaque
action est épinglée par SHA, et l'image d'exécution est nommée par version (`windows-2022`, `ubuntu-24.04`, jamais
`*-latest`). [V] Exemple de dérive : la notice du run 38986356989 annonce que `ubuntu-latest` passera à Ubuntu 26 à
partir du 19 octobre 2026.

**Recette Windows hébergée, tâche « tests »** (`cost_authorized` déjà exigé) :

1. **Chromium** : `npx playwright install chromium`, révision fixée par `package-lock.json` (Playwright 1.63.0 →
   révision 1243) ; +2 essais. [H] Playwright ne vérifie aucune empreinte publiée par le dépôt : à relever si l'on
   exige le même niveau que Jackcess.
2. **Mesures** : `PORTFOLIO_BENCH=1` sur les deux fichiers ; +5 essais, aucun téléchargement. Chiffres indicatifs.
3. **Composant ONE** : rien à ajouter pour couvrir ces essais. Les 13 essais du composant préparé et les 9 du binaire
   de test tournent déjà dans `qualification-one-windows.yml` : 25 sur 25 dans `one-component.test.ts` au run
   38795736286, exigés par `qualify-windows.mjs` (§3.2). Proposition : relancer ce workflow à chaque révision qui
   touche ONE (déclenchement manuel, `cost_authorized` exigé, 4 min 25 s mesurées). Les reprendre dans la recette
   ferait doublon : 3 min 19 s de préparation de plus, sans essai nouveau.
4. **LibreOffice** : MSI officiel `LibreOffice_<version>_Win_x86-64.msi`, version exacte, empreinte SHA-256 relevée
   une fois et écrite dans le dépôt, `msiexec /qn`. À défaut, `choco install libreoffice-fresh --version <x.y.z>`
   ([H] le paquet Chocolatey contrôle l'empreinte de l'installeur qu'il télécharge). Gain : +4 essais au plus ; les 31
   essais « Linux seulement » restent ignorés (MC38-L-2) et gardent F15 à F19 comme pendant humain. Licence
   MPL-2.0 (parties LGPL-3.0+) ; outil d'essai, jamais livré. Coût [H].
5. **Garde win32 des 7 essais HTTPS** : décision de la coordination (§3.3).

Gain des propositions 1, 2 et 4 : +11 essais au plus, soit les 11 du §3.1.

**Machine hébergée Linux** (aucun workflow Linux de tests à `c1ceb05e` ; seule la tâche « Demande de recette » tourne
sur `ubuntu-latest`) :

1. **LibreOffice** : `apt-get install libreoffice-writer=<v> libreoffice-impress=<v> libreoffice-draw=<v>` sur une
   image nommée, puis `dpkg-query -W 'libreoffice-*'` conservé comme preuve ; +32 essais. [H] L'archive Ubuntu ne
   garde que la dernière version de `-updates` : une version exacte casse à la mise à jour suivante. L'alternative est
   d'accepter la version de l'image et de la relever.
2. **Deux passages, compte ordinaire puis root**, pour `sync-magasin-espace`, `audit-audio-purge` et
   `files-remove-tree-montage-reel` ; +2 essais. [H] Sur `ubuntu-24.04`, AppArmor peut bloquer `unshare --user` pour
   un compte ordinaire.
3. **Mesures** : `PORTFOLIO_BENCH=1` ; +5 essais.
4. **Binaire de test ONE** : Rust 1.90.0 exact, par `rustup toolchain install 1.90.0 --profile minimal` ([H] rustup
   contrôle les empreintes du manifeste de canal) ou par une liste d'archives à SHA-256 analogue à
   `windows-toolchain.json`, qui n'existe pas pour Linux ; puis les deux commandes du §4.3 ; +8 essais en 2 min 13 s
   mesurées au tour 1, hors installation de la chaîne.
5. **ODB réel** : attendre le chantier `preuve-odb`, qui prépare le composant d'essai. Sans lui, 25 essais, 2 parcours
   e2e et la preuve `formats:odb:import` restent hors de toute recette automatique.
6. **`extensions-host.spec.ts`** en root avec `POS_E2E_SANDBOX_USER` (tâche `linux-e2e` de la PR #1).
7. Facultatif : un passage sans IPv6 pour « ::1 sans IPv6 » sur une machine hébergée qui a IPv6.

**Signalement** : publier dans le résumé de recette le nombre d'essais de `formats-reels.test.ts` (0 sous Windows, 41
sous Linux).

## 11. Points ouverts [O]

- **Recette sur la tête** : le run 38986356989 (`2a2dde1c`) n'a pas démarré. L'annotation de la tâche « Demande de
  recette » cite un paiement échoué ou un plafond de dépenses à relever sur le compte GitHub. Restent à jouer sous
  Windows : le rejeu Electron à 13 fichiers, `1633b23a`, `a7811a2b`, `c1ceb05e`, et les portages des PR #11, #13 et
  #14 (`dfae2b4c`, `36fd0073`, `2c1716a4`). La facturation relève du propriétaire.
- **Activation du lecteur ONE sous Windows** (essais Linux x64 aujourd'hui : 19 du wrapper à runner doublé, 5 du
  lecteur réel, 6 de confinement ; 1 parcours ; 2 marques de la matrice) : décision du propriétaire, après une
  qualification complète. Il manque l'attestation du compte standard, travail non attribué (`qualify-windows.mjs`,
  l. 168), et le refus par un Job parent incompatible (l. 169).
- **Garde win32 des essais HTTPS** (MC44-O-2 pour `hosting-certificat` ; K pour `sync-epinglage` et
  `sync-contenus-point`) : la garder ou la lever ; un responsable unique est à désigner au registre.
- **Préparation reproductible du runtime ODB** : chantier `preuve-odb`. Sans elle, l'échec environnemental de la
  matrice des formats sous Linux demeure.
- **Étape F17** (vrai LibreOffice sous Windows) : jamais faite. Elle exige l'accord du propriétaire pour installer
  LibreOffice sur son poste, ou une installation épinglée sur la machine hébergée (§10).
- **Sort de la PR #1** : reprise sur la tête, fermeture ou remplacement ; ses actions non épinglées et ses déclencheurs
  facturables sont à revoir.
- **Instrumentation native X4** (10 cas `NOT_TESTED`) : développement à attribuer.
- **Consigne `TMPDIR=/dev/shm/<id>` des chantiers parallèles** : elle fait échouer 3 essais d'extensions, parce que le
  produit refuse `/dev`, comme voulu.
- **Registre** : l'entrée `inventaire-ignores` (« lecture seule, aucun fichier du dépôt ») est à mettre à jour par la
  coordination si ce document est intégré.

## 12. Limites

- Le décompte Windows porte sur `b50cb240` et `644fd500` (identiques fichier par fichier), pas sur `c1ceb05e` ni sur
  la tête `cbc6e4e1`. [C] De `644fd500` à `c1ceb05e`, `git diff -- tests` n'ajoute ni ne retire aucune garde
  (`skipIf`, `runIf`, `context.skip`, `.skip(`) : un décompte identique est attendu à `c1ceb05e` [H], non mesuré.
- Après `c1ceb05e`, `36fd0073` (portage de la PR #13) ajoute trois fichiers d'essai, `formats-excel-contrat`,
  `formats-excel-production` et `formats-excel-supervision`, avec 3 `it.skipIf(WIN)` et 2 `describe.skipIf(!gitOk)`
  [C]. [H] Sous Windows, 3 ignorés de plus sont attendus si `git` est présent. Ces fichiers sont hors de cet
  inventaire.
- Après `c1ceb05e` encore, `2c1716a4` (portage de la PR #14) ajoute 2 essais dans un bloc déjà gardé,
  `describe.skipIf(process.platform === 'win32')` de `tests/unit/dist-dossier-perime.test.ts` (3 essais à `c1ceb05e`,
  5 à la tête), sans nouvelle ligne de garde : la recherche des gardes ajoutées ne le voit pas (relecture du tour 2).
  [H] Sous Windows, 2 ignorés de plus sont attendus dans ce fichier, soit 216 en tout à la tête si `git` est présent.
- La suite Linux complète n'a pas été relancée à `c1ceb05e`, faute d'espace : la partition racine n'avait que 0,5 à
  1 Go libres, pour un poste partagé par d'autres chantiers. Au début du tour 2, elle était pleine (`df` : 0 octet
  disponible), puis un autre processus a vidé une partie de `/tmp`. Seuls les 15 fichiers qui portent des ignorés ont
  été rejoués. Un essai qui ne
  s'ignore que sur un poste particulier, dans un autre fichier, échapperait à ce rejeu.
- Sous Windows, le journal ne nomme les essais ignorés que pour certains blocs (`acl-ntfs`, ONE) et pour les fichiers
  entièrement ignorés. Ailleurs, l'attribution aux gardes vient de la lecture du code ; les nombres concordent fichier
  par fichier avec le journal.
- Le poste Linux est chargé (charge de 4 à 7 sur 4 processeurs), en root, sans IPv6, avec un LibreOffice incomplet :
  ses ignorés et ses durées en dépendent.
- Ne sont pas relus aux tours 1 et 2 : les exécutions antérieures (PR #1, campagne ODB 25/25 de `CORR-ODB.md`,
  « 67 réussis » du chantier L cités par la revue MC39-L, l. 33) et les rejeux `PORTFOLIO_BENCH` et `nobody` du
  chantier. Ces derniers ont été refaits par la relecture.
- Les journaux de GitHub Actions n'ont pas pu être téléchargés par `gh api` ; ils ont été lus par l'outil
  `get_job_logs` (§2).
- Les durées et tailles marquées [H] ne sont pas mesurées ; la facturation Windows de GitHub Actions n'a pas été
  vérifiée.
- Les licences citées sont celles des projets amont, à confirmer sur la version installée au moment d'ajouter
  l'étape. Aucune proposition ne livre un composant avec le produit.

## 13. Commandes exécutées

Tour 1 :

```sh
# API GitHub (gh api) : runs 38973630195, 38795736286, 38873814039, 38980506888 et leurs jobs ; pulls/1 ;
# listes des runs des trois workflows. Journaux : outil get_job_logs (jobs 117217727163, 117217727070,
# 117217727216, 116631533384, 116883959531).
# Décompte Windows : extraction des lignes « (N tests | M skipped) » du journal du job 117217727163, codes ANSI retirés.
# Binaire de test ONE (§4.3) : build.mjs puis test-native.mjs, chaîne 1.90.0, chronométrés par date +%s.%N.
# Rejeu ciblé Linux à c1ceb05e :
TMPDIR=/dev/shm/<id> PROJECT_OS_ONE_COMPONENT=<build/one/linux-x64 du poste> node node_modules/vitest/vitest.mjs run \
  <les 15 fichiers du §4.2> --reporter=json --outputFile=<rapport>.json        # 23 s ; 363 / 266 / 97 / 0
TMPDIR=/dev/shm/<id> node node_modules/vitest/vitest.mjs run tests/unit/formats-reels.test.ts   # 41 passed (41)
git diff --stat 43759189 c1ceb05e -- tests/unit/one-component.test.ts tests/unit/one-contract.test.ts scripts/one scripts/components/one   # vide
git diff b50cb240 c1ceb05e -- tests | grep -E '^[+-].*(skipIf|runIf|context\.skip|\.skip\()'   # aucune ligne
git log -S "if (process.platform === 'win32') return false;" -- tests/integration/sync-epinglage.test.ts tests/integration/sync-contenus-point.test.ts
git show 733be7a0:rapports/2026-10-05-755e5bf3-journaux/essais-ignores.json   # 69 ignorés, 15 fichiers
```

Tour 2 (2026-10-17) :

```sh
# Outils GitHub actions_get, actions_list et get_job_logs : run 38980506888 et ses 4 jobs ; journal complet du job
# 117240043745 ; fins des jobs e2e 117240043863 et 117240043994 ; journal complet du job 117217727163 (comparaison) ;
# fin du job 116631533384 ; journal complet du job 116883959531 ; listes des runs de recette-windows.yml et de
# qualification-one-windows.yml ; run 38986356989 et son job 117258637115.
gh api repos/<dépôt>/actions/jobs/116631533384/logs            # refusé : redirection vers un autre hôte
gh api repos/<dépôt>/check-runs/117258637115/annotations       # job non démarré (paiement ou plafond de dépenses)
# Comparaison fichier par fichier des lignes « (N tests | M skipped) » des jobs 117217727163 et 117240043745 :
# 38 fichiers, mêmes nombres d'ignorés ; acl-ntfs 79 → 80 essais ; hosting-verrou-lent.test.ts nouveau.
TMPDIR=/dev/shm/<id> node node_modules/vitest/vitest.mjs run tests/unit/one-component.test.ts --reporter=verbose
  # sans build/one ni PROJECT_OS_ONE_* : 3 passed | 22 skipped (25)
git diff --stat 43759189 cbc6e4e1 -- tests/unit/one-component.test.ts tests/unit/one-contract.test.ts \
  scripts/one scripts/components/one .github/workflows/qualification-one-windows.yml            # vide
git diff --stat 29936517 c1ceb05e -- tests/integration/windows-extension-qualification.test.ts \
  scripts/windows/qualify-extensions.ps1 .github/workflows/qualification-extensions-windows.yml  # vide
git diff 644fd500 c1ceb05e -- tests | grep -cE '^[+-].*(skipIf|runIf|context\.skip|\.skip\()'      # 0
git diff c1ceb05e cbc6e4e1 -- tests | grep -E '^[+-].*(skipIf|runIf|context\.skip|\.skip\()'       # 5 lignes, formats-excel-*
git show origin/devin/1791574159-campagne-complementaire-linux:scripts/campagne/manifeste.json   # 25+17+5+5+2+1 = 55
git show origin/devin/1791574159-campagne-complementaire-linux:.github/workflows/campagne-complementaire.yml
  # l. 150 download-artifact@v4 ; l. 168 runs-on: windows-latest
```
