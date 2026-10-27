# V13a — Suite vitest complète sur la tête d'intégration (2026-10-27)

## SHA vérifié

`a65815795265be7c1278154cfeeafcc6217b0917` (tête de `claude/scr-integration` au démarrage, identique à `claude/v13a-vitest`, arbre propre). Conteneur neuf (Linux x64, uid 0). Aucune correction de code.

**Correction de la fiche** : le journal de la fiche annonçait une exécution « sur 86487ca » avec « sync-page-empreinte NOUVEAU ». Je n'ai trouvé aucun rapport correspondant dans l'arbre ; ces lignes n'ont pas été reproduites ici (`sync-page-empreinte.test.ts` passe, voir plus bas) et je les ai remplacées par les résultats réellement constatés.

## Préparation (durée, résultat)

| Étape | Commande | Résultat |
|---|---|---|
| 1 | `npm ci --ignore-scripts` | rc 0, 12 s |
| 2 | `apt-get update -qq && apt-get install -y -qq bubblewrap` | rc 0, 9 s ; bubblewrap 0.9.0 |
| 3 | `rustup toolchain install 1.90.0 --profile minimal` puis `node scripts/one/build.mjs --cargo … --rustc …` | rc 0, 24 s + 38 s ; `build/one/linux-x64` (143 fichiers, binaire 1 056 704 octets, cible qualifiée) |
| 4 | `NODE_USE_ENV_PROXY=1 npm run prepare:access` | rc 0, 3 s ; `build/access` (Jackcess 5.0.3) |
| 5 | `node scripts/build.mjs` ; `node scripts/ensure-electron.mjs` | rc 0, 9 s ; rc 0, 5 s (Electron installé) |
| 6 | `npm run typecheck` ; `npm run lint:boundaries` ; `npm run lint:overlaps` | rc 0 (16 s) ; « conformes » ; « aucun chevauchement trouvé » |
| 7 | `PROJECT_OS_REQUIRE_ACCESS=1 npx vitest run > sortie 2>&1` (tâche de fond, sans redémarrage, non découpée) | rc 1, 1 082 s (15:00:29 → 15:18:31 UTC) |

## Résultat de la suite complète (résumé final lu)

- Fichiers : **684** = 678 passés, **3 échoués**, 3 ignorés.
- Essais : **7 513** = **7 440 passés, 5 échoués, 67 ignorés, 1 échec attendu (`it.fails`)**.

Comparaison à V12a (7 088 passés, 2 échoués, 67 ignorés, 3 attendus) :
- Passés +352 : essais ajoutés par les vagues 39 à 44. Je n'ai pas détaillé fichier par fichier (hypothèse).
- Échoués 2 → 5 : un connu (formats-matrix) + **4 nouveaux** (ci-dessous). Le second échec de V12a n'est pas repris tel quel ; je n'ai pas relu le rapport V12a pour l'apparier.
- Ignorés 67 → 67 : identique en nombre ; motifs ci-dessous.
- `it.fails` 3 → 1 : cohérent avec la fiche (les autres sont devenus des `it`) ; non vérifié ligne à ligne contre V12a.

## Échecs (chacun relancé seul)

| # | Fichier:ligne | Message réel | Statut | Relancé seul |
|---|---|---|---|---|
| 1-2 | `tests/integration/audit-identity-vault.test.ts:30` (cas `os` et `posvault`, « code exigé=false ») | `PosError: Retirer l’exigence de code demande de reconnaître l’avertissement : toute personne qui utilise ce poste pourra ouvrir un compte sans code.` levé par `access.setStationPolicy({ requireCode: false })` | **NOUVEAU** | échoue (2 échoués / 11 passés) : déterministe |
| 3 | `tests/unit-web/assistant-accord.test.ts:46` | reçu `['meeting-actions','project','administration']`, attendu `['meeting-actions','project']` | **NOUVEAU** | échoue (2 / 9 passés) |
| 4 | `tests/unit-web/assistant-accord.test.ts:55` | `expected [ …(3) ] to have a length of 2 but got 3` (cases à cocher) | **NOUVEAU** | idem |
| 5 | `tests/unit/formats-matrix.test.ts:128` | case `formats:odb:import` (fichier `tests/integration/imports-odb.test.ts`) non prouvée | **CONNU** (ODB réel) | échec attendu : `PROJECT_OS_ODB_TEST_RUNTIME` non défini, donc tout `imports-odb` ignoré |

Lecture (hypothèses, non vérifiées par correction) :
- 1-2 : le test appelle `setStationPolicy` sans l'accusé de l'avertissement que le produit exige désormais ; le test semble en retard sur le produit (ou le produit a changé de contrat sans que le test suive). Responsable à désigner.
- 3-4 : l'assistant Administration est maintenant dans le catalogue des assistants intégrés ; le test attend encore seulement Réunion et Projet (livraisons T1a à T7).
- Aucun échec « OneNote ». `tests/unit/controle-chevauchements-portee.test.ts` : passé en suite complète et seul (4/4), aucune instabilité observée cette fois. `tests/unit-web/sync-page-empreinte.test.ts` : passé en suite complète et seul (2/2).

## Essais ignorés, par motif (67, relevés en relançant les fichiers concernés : 67 ignorés, même total)

| Nb | Fichier(s) | Motif réel |
|---|---|---|
| 25 | `imports-odb.test.ts` | `PROJECT_OS_ODB_TEST_RUNTIME` non défini (runtime ODB réel non préparé) |
| 17 | `acl-ntfs.test.ts` | `describe.skipIf(!WIN)` : icacls réel, plate-forme Linux |
| 9 | `one-component.test.ts` | `PROJECT_OS_ONE_TEST_BINARY` non défini (binaire de test à plafonds réduits ; le composant ONE principal est bien préparé et ses essais passent) |
| 7 | `portfolio-bench` (3), `portfolio-perf` (3), `sec2a-portefeuille-totaux` (1) | `PORTFOLIO_BENCH` non défini (mesures facultatives) |
| 5 | `workspace-acl.test.ts` | `skipIf(!WIN)` : Windows seulement |
| 1 | `windows-extension-qualification.test.ts` | Windows et `POS_WIN_X4_REPORT_PATH` requis |
| 1 | `audit-audio-purge.test.ts` | EACCES réel impossible en uid 0 (`getuid() === 0`) |
| 1 | `sync-magasin-espace.test.ts` | variante non-root (`asRoot ||…`), conteneur en root |
| 1 | `migrations-frozen.test.ts` | `MIGRATIONS_FINGERPRINTS_OUT` non défini (préparation de diffusion) |

Attribution du dernier cas de `sync-magasin-espace` et d'`audit-audio-purge` déduite de la condition dans le code ; les 67 sont confirmés par le total.

## `it.fails`

- Actif : `tests/integration/sync-capacites-equipe.test.ts:1031` (L2, volontaire connu) : **1 échec attendu** compté par vitest.
- Autres occurrences de `it.fails` dans `tests/` : uniquement des commentaires ou une chaîne de fixture (`sync-realign-sauvegardes-magasin:410`, `sync-dossier-recuperation:687`, `sync-etat-reduit-fichiers-objets:446`, `documents-replication-deux-postes:292`, `sync-capacites-equipe:38,40`, `formats-matrix:228`, `proof-reporter.mjs:3`). Aucun autre `it.fails` exécuté.

## Limites et points ouverts

- Non exécutés ici : ODB réel, Windows, mesures `PORTFOLIO_BENCH`, binaire ONE de test séparé, e2e (hors mission).
- La suite a tourné en uid 0 : certains essais de permissions sont ignorés.
- **Points ouverts** : (1) qui corrige `audit-identity-vault` (accusé d'avertissement) ; (2) qui met à jour `assistant-accord` pour Administration, ou si le test exprime une règle voulue (Administration absent d'ici une certaine date) ; (3) l'écart avec la ligne de journal initiale de la fiche (« 86487ca ») reste inexpliqué.
- Pas de « vérifié » pour les UC touchés : la suite n'est pas verte (4 échecs nouveaux).
