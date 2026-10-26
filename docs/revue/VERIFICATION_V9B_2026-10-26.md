# Vérification V9b — e2e dépendant des composants facultatifs (OneNote, Access) — 2026-10-26

Aucune correction de code. Résultats vérifiés = exécutés dans ce conteneur neuf.

## SHA vérifié

`76f142c61fbebd2d9c8069c695aa44e043a2ca0f` = tête de `claude/scr-integration` (`git fetch` puis comparaison ; la fiche V9b était présente).

## Préparation (durées mesurées par `time`)

| Étape | Résultat |
|---|---|
| `npm ci --ignore-scripts` | OK, ~10 s |
| `apt-get install bubblewrap` | OK, ~7 s ; `bwrap --version` = 0.9.0 |
| `rustup toolchain install 1.90.0 --profile minimal` | OK, ~20 s |
| `node scripts/one/build.mjs --cargo … --rustc …` | OK, ~33 s → `build/one/linux-x64` (manifeste sha256 13018e09…375b, binaire 1 056 704 octets, 143 fichiers, cible x86_64-unknown-linux-gnu qualifiée) |
| `java -version` | OpenJDK 21.0.12.1 |
| `NODE_USE_ENV_PROXY=1 npm run prepare:access` | OK, ~3 s → `build/access` (Jackcess 5.0.3, « préparé et testé ») |
| `node scripts/build.mjs` | OK, ~8 s (27 paquets) |
| `node scripts/ensure-electron.mjs` | OK, ~3 s ; Electron téléchargé et prêt, aucun « failed to install correctly » |

## Parcours rejoués (deux passes chacun)

| Spec | Passe 1 | Passe 2 |
|---|---|---|
| `documents-one.spec.ts:18` (ONE réel) | passé (8,7 s) | passé (3,9 s) |
| `imports-access.spec.ts:25` (`PROJECT_OS_REQUIRE_ACCESS=1`) | passé (12,6 s) | passé (12,3 s) |
| `formats.spec.ts:26` (écran des formats, mentionne `accdb`) | passé (6,4 s) | passé (8,2 s) |

Aucun spec instable. L'échec « connu » `documents-one.spec.ts:18` passe désormais : la cause était l'absence du composant, pas autre chose.

## Recherche d'autres specs

`git grep -il` sur `tests/e2e` avec `onenote|bwrap|bubblewrap|jackcess|accdb|\.mdb|project-os-(one|access)|REQUIRE_ACCESS` : seuls `documents-one`, `imports-access`, `imports-odb`, `formats`. `formats.spec.ts` ne fait que vérifier le libellé « couvert F2 » du tableau (ligne 143), sans exercer le composant ; rejoué par prudence. Les termes larges (`one`, `access`, `sandbox`) ramènent des dizaines de specs sans rapport (droits d'accès, option sandbox d'Electron dans `app.ts`) : laissés de côté.

## Ignoré

`imports-odb.spec.ts` (×2) : lancé une fois pour confirmer, « 2 skipped » (ligne 9 : exige `PROJECT_OS_ODB_TEST_RUNTIME`, runtime Base Linux qualifié Debian 13 / LibreOffice Base 25.2 / Bubblewrap 0.12.0, non préparable ici). Aucune tentative d'ODB réel. Non vérifié.

## Limites

- Bubblewrap installé est 0.9.0 (pas 0.12.0) ; seul l'ODB l'exige, et il reste non vérifié.
- Les specs ONE/Access passent avec composants préparés dans ce conteneur ; la vérification ne couvre que Linux x64.
- Rien d'autre que les specs listés n'a été rejoué ; ce rapport ne dit rien du reste de la suite e2e.

## Points ouverts

Aucune demande au coordinateur.
