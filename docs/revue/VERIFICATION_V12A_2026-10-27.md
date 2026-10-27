# Vérification V12a — suite vitest complète sur la tête d'intégration (2026-10-27)

Aucune correction de code. Tout vient de mes exécutions dans un conteneur neuf (Linux, root, Node 22.22.0, Java 21, `soffice` présent).

## SHA vérifié

`86487caca8361ba3bbf0c899f840627f23f1e7b0` (« Vague 38 : décision D-49, fiches V12a/b1/b2… »), tête de `claude/scr-integration` = point de départ de `claude/v12a-vitest`, arbre propre.

## Préparation (résultats mesurés)

| # | Commande | Résultat | Durée |
|---|---|---|---|
| 1 | `npm ci --ignore-scripts` | OK | 10 s |
| 2 | `apt-get install bubblewrap` | bubblewrap 0.9.0 | 6 s |
| 3 | `rustup toolchain install 1.90.0 --profile minimal` puis `node scripts/one/build.mjs --cargo … --rustc …` | OK, `build/one/linux-x64` (143 fichiers, qualifié) | 18 s + 31 s |
| 4 | `NODE_USE_ENV_PROXY=1 npm run prepare:access` | OK, Jackcess 5.0.3, `build/access` | 3 s |
| 5 | `node scripts/build.mjs`, `node scripts/ensure-electron.mjs` | OK ; Electron téléchargé | 7 s + 3 s |
| 6 | `npm run typecheck` / `lint:boundaries` / `lint:overlaps` | tous sortie 0 ; « aucun chevauchement trouvé » | 15 s / 0,3 s / 5 s |
| 7 | `PROJECT_OS_REQUIRE_ACCESS=1 npx vitest run` (une seule passe, sans redémarrage de conteneur, pas de découpage) | voir ci-dessous, sortie 1 | 864,67 s |

## Résultat de la suite complète (résumé final lu)

- Fichiers : 657 = 652 passés, **2 échoués**, 3 ignorés.
- Essais : 7 160 = **7 088 passés**, **2 échoués**, **67 ignorés**, **3 échecs attendus (`it.fails`)**.

Comparaison V9a (636 fichiers ; 6 958 passés, 1 échoué, 67 ignorés, 5 attendus) :

- Passés +130, fichiers +21 : essais ajoutés par les vagues 36–37 (non détaillé essai par essai ; je n'ai pas fait le décompte par branche).
- Ignorés 67 = 67 (même nombre ; répartition ci-dessous, confirmée par une passe ciblée des fichiers concernés : 67).
- Attendus 5 → 3 : `git show 9df4b5c` (COLLAB-S1-ROLES) supprime les `it.fails` **A6** et **RV1** de `sync-capacites-equipe.test.ts` (corrigés, devenus des essais normaux). Restent A2, A3, A5.
- Échoués 1 → 2 : le connu `formats-matrix.test.ts:128` + **un nouveau** (ci-dessous).

## Échecs

| # | Fichier:ligne | Message réel | Statut | Relancé seul |
|---|---|---|---|---|
| 1 | `tests/unit/formats-matrix.test.ts:128` | `expected [ { file: 'tests/integration/imports-odb.test.ts', tag: 'formats:odb:import' } ] to deeply equal []` | **Connu** (seul échec attendu : ODB réel) | non relancé seul (113 s) ; cause confirmée ci-dessous |
| 2 | `tests/unit-web/sync-page-empreinte.test.ts` (essai « écart avec le point, champ de l'empreinte… titulaire non confirmé »), levé à `src/renderer/features/sync/ConflictsSection.tsx:151:59` | `TypeError: call(...).catch is not a function` | **Nouveau** (absent de V9a) | **Échoue de nouveau seul** (1 échoué, 1 passé) : déterministe, pas une instabilité |

Analyse de l'échec 2 (hypothèse étayée, non corrigée) : `ConflictsSection.tsx:151` appelle `call('access.accounts').catch(…)`. Le mock de `call` du test renvoie une valeur synchrone (`[]` pour toute méthode inconnue, cf. test lignes 40-46), donc sans `.catch`. Le dernier commit touchant `ConflictsSection.tsx` et le test est `9df4b5c` (COLLAB-S1-ROLES, vague 37) : le composant a reçu un appel promesse que le mock du test n'a pas suivi. Défaut de test ou de composant à trancher par le responsable de COLLAB-S1-ROLES ; je ne l'ai pas modifié.

Échec 1 : `imports-odb.test.ts` est entièrement ignoré (`realOdbTests` exige `PROJECT_OS_ODB_TEST_RUNTIME`, non défini ; l'ODB réel n'est pas préparé ici), donc la marque `formats:odb:import` n'a pas d'essai passé : c'est exactement l'échec connu attendu.

Échecs « OneNote » : **aucun** (les composants ONE préparés ; pas d'échec OneNote).

`controle-chevauchements-portee.test.ts` : a **passé** dans la suite complète, et seul (1 passé) ; pas d'instabilité observée.

## Essais ignorés (67), groupés par motif

Mesure : passe ciblée de tous les fichiers contenant `skipIf/skip/todo`, 67 ignorés ; motifs lus dans le code des conditions.

| Essais | Fichiers | Motif |
|---|---|---|
| 25 | `integration/imports-odb.test.ts` | composant ODB réel non préparé (`PROJECT_OS_ODB_TEST_RUNTIME` absent) — **lié à un composant** |
| 9 | `unit/one-component.test.ts` | `PROJECT_OS_ONE_TEST_BINARY` non défini (binaire de test séparé, plafonds réduits) et un essai propre à Windows — lié à un composant, **mais le composant ONE principal est préparé** |
| 17 + 5 + 1 | `unit/acl-ntfs.test.ts`, `integration/workspace-acl.test.ts`, `integration/windows-extension-qualification.test.ts` | Windows seulement (`WIN`, `POS_WIN_X4_REPORT_PATH`) |
| 3 + 3 + 1 | `portfolio-bench`, `portfolio-perf`, `sec2a-portefeuille-totaux` | mesures de performance désactivées par défaut (variable d'activation absente) |
| 1 | `unit/migrations-frozen.test.ts` | `MIGRATIONS_FINGERPRINTS_OUT` non défini |
| 1 | `integration/audit-audio-purge.test.ts` | EACCES réel impossible en root (`getuid() === 0`) |
| 1 | `integration/sync-magasin-espace.test.ts` | un essai conditionné (root/uid ou lien `/proc/self`) ; le motif exact de cet essai n'a pas été isolé |

Les ignorés « autres » (Windows, perf, root) ne sont pas des échecs de composant. Je n'ai pas isolé quel essai précis de `one-component` est ignoré par quelle condition (9 au total).

## `it.fails` restants (3, nominatifs)

Tous dans `tests/integration/sync-capacites-equipe.test.ts` : **A5** (l. 994, référence de base/jalon), **A2** (l. 1005, point d'ordre du jour sur deux postes), **A3** (l. 1016, notes générales de réunion sur deux postes). Les trois sont les attendus de la fiche ; aucun autre.

## Limites et points ouverts

- Une seule passe complète ; pas de seconde pour mesurer la stabilité. Les e2e (`tests/e2e`, `tests/qualite`) ne font pas partie de `vitest run` : non exécutés ici.
- ODB réel non préparé (hors fiche) : `formats:odb:import` reste non prouvé.
- **Point ouvert** : `sync-page-empreinte.test.ts` rouge de façon déterministe sur la tête 86487ca, introduit par la vague 37 (COLLAB-S1-ROLES). À confier à son responsable (registre des responsabilités).
- Le détail des +130 essais et du motif des 9 ignorés `one-component` n'est pas fait.
- Je ne conclus pas « tête verte » : 1 échec nouveau réel.
