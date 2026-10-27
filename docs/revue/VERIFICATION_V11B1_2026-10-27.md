# Vérification V11b1 — passe e2e complète, fichiers A à L (2026-10-27)

## SHA vérifié
- Tête de `claude/scr-integration` = `8f6bfc242a1ab7660517c564ee7a9bbc00e45231` (`git rev-parse` ; identique à `origin/claude/v11b1-e2e-a-l` au départ).
- La fiche cite `6fe716e4` : le dépôt est plus récent (`8f6bfc2`). Résultat vérifié : `git diff 17696dbf HEAD -- src tests scripts package.json` et `git diff 6fe716e4 HEAD -- ...` sont **vides** (code identique à `17696dbf`).

## Préparation (sorties réelles)
| Étape | Résultat |
|---|---|
| `npm ci --ignore-scripts` | OK, ~11 s |
| `apt-get install bubblewrap` | OK (0.9.0-1ubuntu0.3), ~18 s |
| `rustup toolchain install 1.90.0` + `scripts/one/build.mjs` | OK, ~32 s ; composant OneNote : 143 fichiers, binaire 1 056 704 octets, cible linux-x64 qualifiée |
| `NODE_USE_ENV_PROXY=1 npm run prepare:access` | OK : « Lecteur Access préparé et testé : build/access (Jackcess 5.0.3) » |
| `node scripts/build.mjs` | OK : 27 paquets regroupés |
| `node scripts/ensure-electron.mjs` | OK : « Binaire d'Electron installé et prêt » **après 2 tentatives** (tentative 1/3 échouée, relancée automatiquement ; message d'erreur de la tentative 1 non conservé, seule la fin `diff: 'simple'` a été vue) |

## Commandes de la passe
`node scripts/run-e2e.mjs tests/e2e/<fichier>` pour chacun des 62 fichiers `tests/e2e/[a-l]*.spec.ts`, séquentiellement (`PROJECT_OS_REQUIRE_ACCESS=1` pour `imports-access`). Journaux par fichier conservés hors dépôt.

## Résultats
- **Fichiers : 62, tous code de sortie 0.**
- **Essais : 88 = 85 passés, 3 ignorés, 0 échoué, 0 instable** (aucun « flaky »/retry dans les journaux ; aucune relance nécessaire).
- Essais passés par fichier : 1 pour la plupart ; 2 : access-consequences-reach, connectors-sources, extensions-apply, extensions-x3, extensions, finance, imports-refus ; 3 : connectors, documents, extensions-applied, imports-profils ; 4 : audit-audio-interruption, documents-pieces, imports ; `extensions-host` 1 passé + 1 ignoré ; `imports-odb` 2 ignorés.
- Cibles de la mission : `documents-one.spec.ts:18` **passé** (ONE réel, composant préparé) ; `imports-access.spec.ts` **passé** (1/1, avec `PROJECT_OS_REQUIRE_ACCESS=1`, non ignoré).

## Échecs
Aucun.

## Essais ignorés (motif lu dans le code et le journal)
1. `extensions-host.spec.ts:293` « hôte isolé avec bac à sable réellement actif » : `test.skip` ligne 295, `POS_E2E_SANDBOX_USER non défini ou lancement hors root` (attendu, bac à sable non-root).
2. `imports-odb.spec.ts:24` ×2 : `test.skip` ligne 9, `PROJECT_OS_ODB_TEST_RUNTIME` absent (runtime Linux Base non préparé ; ODB réel non tenté, conformément à la fiche).
- `vault.spec.ts:89` (attendu ignoré) hors périmètre A–L, non exécuté ici.

## Limites
- Seuls les fichiers A–L ont tourné ; M–Z non couverts par cette session.
- Aucun parcours ODB réel ni sandbox non-root vérifié.
- Une seule exécution par fichier (pas de répétition pour mesurer l'instabilité hors échec).
- Première tentative d'installation d'Electron échouée avant succès à la 2e : à ce stade, pas d'échec d'E2E-ELEC, mais la cause de la tentative 1 n'est pas documentée ici.
