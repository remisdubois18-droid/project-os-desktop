# Vérification V10 — tête finale après CONN-S3c-2 (2026-10-26)

**SHA vérifié** : `17696dbfcea714a65746c726fcc672eb3120ef71` (= tête de `origin/claude/scr-integration`, fiche V10 présente). Aucune correction de code. Conteneur Cloud neuf, Linux x64.

## Commandes exécutées et résultats (résultats vérifiés)

| Étape | Commande | Résultat |
|---|---|---|
| 1 | `npm ci --ignore-scripts` | réussi |
| 1 | `npm run typecheck` | 0 erreur |
| 1 | `npm run lint:boundaries` | « Frontières d’architecture : conformes » |
| 1 | `node scripts/controle/check-overlaps.mjs --statique` | « aucun chevauchement trouvé » |
| 1 | `node docs/guide/verifier-guide.mjs` | liens et images valides ; 0 écart (119 images, 42 états identiques à STATUS.md, 45 citations, 25 extraits, référence f070a200) |
| 2 | `apt-get install bubblewrap` | bubblewrap 0.9.0 |
| 2 | `rustup toolchain install 1.90.0 --profile minimal` puis `node scripts/one/build.mjs --cargo … --rustc …` | `build/one/linux-x64`, 143 fichiers, binaire 1 056 704 octets, cible qualifiée |
| 2 | `NODE_USE_ENV_PROXY=1 npm run prepare:access` | « Lecteur Access préparé et testé » (Jackcess 5.0.3) |
| 2 | `node scripts/ensure-electron.mjs` | binaire installé (aucun « failed to install correctly ») |
| 3 | `PROJECT_OS_REQUIRE_ACCESS=1 npx vitest run` (fond, fichier, attendu jusqu’à la fin ; durée 930,68 s) | voir ci-dessous |
| 4 | `node scripts/build.mjs` | réussi (27 paquets) |
| 4 | `node scripts/run-e2e.mjs tests/e2e/<fichier>` | voir ci-dessous |

## Vitest complet

- Fichiers : 633 réussis, **1 en échec**, 3 ignorés (637).
- Essais : **6 972 réussis, 1 échec, 67 ignorés, 5 échecs attendus (`it.fails`)** (7 045).
- Référence V9a (tête `76f142c6`) : 6 958 / 1 / 67 / 5. Écart : +14 réussis, imputable aux essais ajoutés par CONN-S3c-2 (hypothèse, non décomposée essai par essai).

### Échec
- **Connu, non nouveau** : `tests/unit/formats-matrix.test.ts:128`, preuve `formats:odb:import` (fichier `tests/integration/imports-odb.test.ts`). Cause : l’ODB réel exige le profil Debian 13 / LibreOffice Base 25.2 / Bubblewrap 0.12.0, non préparable ici (ODB non tenté, conformément à la consigne).
- **Échec nouveau : aucun.** `controle-chevauchements-portee.test.ts` n’a pas échoué sous charge.

## e2e rejoués (tous réussis, exit 0)

| Fichier | Passes | Essais |
|---|---|---|
| connectors-equipe-bandeau | 1 | 1/1 |
| connectors-lignes-signalees | 1 | 1/1 |
| connectors-mail | 1 | 1/1 |
| connectors-rapprochement | 1 | 1/1 |
| connectors-sources | **2** | 2/2 à chaque passe |
| connectors-webdav | 1 | 1/1 |
| connectors | **2** | 3/3 à chaque passe |
| providers-meeting-source | 1 | 1/1 |
| providers | 1 | 1/1 |

Total : 9 fichiers trouvés (6 `connectors*` hors `connectors.spec.ts`/`connectors-sources` comptés dans la liste, 2 `providers*`) ; aucun fichier `sources*` autre que `connectors-sources.spec.ts`. Aucun fichier `provider*` autre que `providers*`.

## Limites

- **ODB réel non prouvé** (25 essais d’intégration, `imports-odb.spec.ts`) : non tenté, profil qualifié indisponible. `formats:odb:import` reste non prouvé.
- `connectors-sources.spec.ts` ne mentionne pas Azure DevOps (grep négatif) : l’écran « Depuis un outil » est exercé et passe, mais le nouveau descripteur n’y est pas parcouru ; sa couverture relève des essais vitest, pas de cet e2e.
- Seuls les e2e demandés ont tourné (pas `documents-one`, `imports-access`, ni le reste de `tests/e2e`). Linux x64 uniquement ; rien sur Windows.
- Les « essais ajoutés par CONN-S3c-2 » expliquant l’écart de +14 n’ont pas été vérifiés individuellement.
