# Vérification V9a — suite vitest complète avec OneNote et Access préparés (2026-10-26)

Aucune correction de code. Tout ce qui suit vient de mes propres exécutions dans un conteneur neuf (Ubuntu 24.04, root, Node 22.22.0, JDK 21.0.12).

## SHA vérifié

`76f142c61fbebd2d9c8069c695aa44e043a2ca0f` = tête de `claude/scr-integration` après `git fetch` (identique à `HEAD` de `claude/v9a-vitest-composants`). La fiche était présente.

## Préparation (toutes les étapes ont fonctionné, aucune n'a échoué)

| # | Commande | Résultat | Durée |
|---|---|---|---|
| 1 | `npm ci --ignore-scripts` | réussi | ≈ 10 s |
| 2 | `apt-get update -qq && apt-get install -y -qq bubblewrap` | bubblewrap 0.9.0-1ubuntu0.3 ; `bwrap --version` → 0.9.0 | ≈ 5 s |
| 3 | `rustup toolchain install 1.90.0 --profile minimal` puis `node scripts/one/build.mjs --cargo "$(rustup which --toolchain 1.90.0 cargo)" --rustc "$(rustup which --toolchain 1.90.0 rustc)"` | rustc 1.90.0 ; sortie `build/one/linux-x64`, manifeste : 143 fichiers, binaire 1 056 704 octets, cible qualifiée | ≈ 20 s + ≈ 32 s |
| 4 | `NODE_USE_ENV_PROXY=1 npm run prepare:access` | « Lecteur Access préparé et testé : build/access (Jackcess 5.0.3) » ; seul avertissement : UNDICI-EHPA (expérimental) | ≈ 3 s |
| 5 | `node scripts/ensure-electron.mjs` | binaire téléchargé et prêt | ≈ 3 s |
| 6 | `PROJECT_OS_REQUIRE_ACCESS=1 npx vitest run` (fond, sortie dans un fichier, attendue jusqu'au bout) | voir ci-dessous | 844,9 s (22:59:25 → 23:13:30 UTC) |

ODB réel : non préparé, conformément à la fiche.

## Comptes

| | Fichiers | Essais passés | Échoués | Ignorés | Échecs attendus (`it.fails`) |
|---|---|---|---|---|---|
| V8a (référence de la fiche) | — | 6 876 | 7 | 141 | — |
| V9a (mesuré) | 636 : 632 passés, 1 échoué, 3 ignorés | 6 958 | 1 | 67 | 5 |

Total 7 031 essais. Le chiffre des fichiers et des attendus V8a n'est pas dans la fiche : non comparé.

## Échec (1, connu)

`tests/unit/formats-matrix.test.ts:128` — « chaque case « couverte » est prouvée… » : `expect(missing).toEqual([])` reçoit `[{ file: "tests/integration/imports-odb.test.ts", tag: "formats:odb:import" }]`. C'est l'échec **connu** (ODB réel non préparable ici). Relancé seul (avec `controle-chevauchements-portee`) : même échec, 20 autres essais passés.

Les 6 autres échecs connus de V7/V8 (`documents-one` ×4, `formats-pieces` ×2) **ne se reproduisent plus** avec OneNote construit. Aucun échec nouveau.

`tests/unit/controle-chevauchements-portee.test.ts` : passé dans la suite complète et seul ; pas d'instabilité observée cette fois.

## Essais encore ignorés (67), par motif

Obtenu en relançant avec le reporter JSON les 90 fichiers qui contiennent `skipIf/skip/todo/runIf` (67 ignorés, même total que la suite complète).

- **ODB réel non préparé (25)** : `imports-odb.test.ts` (`describe.skipIf(!realOdbTests)`). Seul motif lié à un composant facultatif encore présent.
- **Windows uniquement (≈ 32)** : `acl-ntfs.test.ts` (17), `workspace-acl.test.ts` (5), `windows-extension-qualification.test.ts` (1, exige aussi `POS_WIN_X4_REPORT_PATH`), `one-component.test.ts` (9 : Job Windows et ensemble sous binaire de test).
- **Mesures de performance désactivées par défaut (7)** : `portfolio-bench` (3), `portfolio-perf` (3), `sec2a-portefeuille-totaux` (1) — `ENABLED` faux.
- **Droits root (2)** : `audit-audio-purge` (1, EACCES inopérant sous root), `sync-magasin-espace` (1, « hors root »).
- **Variable d'environnement absente (1)** : `migrations-frozen` (`MIGRATIONS_FINGERPRINTS_OUT`, écriture d'empreintes).

Le détail par motif a été établi par fichier et par condition ; la somme des comptes par fichier est 67. Je n'ai pas vérifié chaque essai individuellement au-delà de la condition de saut.

## Limites

- Une seule exécution complète ; la suite en sortie contient des messages `git` (« Switched to branch devin/… ») issus de dépôts temporaires de tests, sans effet sur ce dépôt (`git status` propre, branche inchangée).
- Les comptes de fichiers V8a ne figurent pas dans la fiche.
- Aucun typecheck ni lint des frontières exécuté (hors mission).

## Points ouverts

- ODB réel : décision d'ORCH (profil Debian 13 / LibreOffice Base 25.2 / Bubblewrap 0.12.0).
- ORCH reporte les commandes ci-dessus dans `docs/DEVELOPMENT.md` et `docs/formats/COMPOSANTS_FACULTATIFS.md`.
